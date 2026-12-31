from __future__ import annotations

import logging
import math
import re
import threading
import time
from contextvars import ContextVar

from config import get_settings

log = logging.getLogger("legally.llm")

try:
    import litellm  # type: ignore

    litellm.suppress_debug_info = True
    litellm.drop_params = True
except Exception:  # pragma: no cover
    litellm = None


class LLMError(RuntimeError):
    pass


class LLMBusy(LLMError):
    def __init__(self, message: str, retry_after: float):
        super().__init__(message)
        self.retry_after = retry_after


class LLMTooLarge(LLMError):
    pass


_RETRY_IN = re.compile(r"try again in\s+(?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)(ms|s)\b)?", re.I)
_TOO_LARGE = re.compile(r"request too large|reduce your message size", re.I)
_DEFAULT_PAUSE = 10.0
_SHORT_REPLY = 600
_QWEN_REPLY = 900

_started: ContextVar[float | None] = ContextVar("llm_started", default=None)
_served: ContextVar[str | None] = ContextVar("llm_served", default=None)

_blocked: dict[str, tuple[float, int]] = {}
_lock = threading.Lock()


def start_clock() -> None:
    _started.set(time.monotonic())


def started_at() -> float:
    return _started.get() or time.monotonic()


def served_by() -> str | None:
    return _served.get()


def when(seconds: float) -> str:
    if seconds <= 60:
        return "a minute"
    if seconds < 5400:
        return f"{math.ceil(seconds / 60)} minutes"
    return f"{math.ceil(seconds / 3600)} hours"


def _rate_limit_wait(err: Exception) -> float | None:
    text = str(err)
    if _TOO_LARGE.search(text):
        return None
    if getattr(err, "status_code", None) != 429 and "rate limit" not in text.lower():
        return None
    m = _RETRY_IN.search(text)
    if m and any(m.group(i) for i in (1, 2, 3)):
        secs = float(m.group(3) or 0)
        if (m.group(4) or "").lower() == "ms":
            secs /= 1000
        return float(m.group(1) or 0) * 3600 + float(m.group(2) or 0) * 60 + secs
    headers = getattr(err, "litellm_response_headers", None) or {}
    try:
        return float(headers.get("retry-after"))
    except (TypeError, ValueError):
        return _DEFAULT_PAUSE


def _block(target: str, wait: float, err: Exception, size: int) -> None:
    by_tokens = "tokens per minute" in str(err).lower()
    with _lock:
        _blocked[target] = (time.monotonic() + wait, size if by_tokens else 0)


def _blocked_for(target: str, size: int) -> float:
    with _lock:
        until, smallest = _blocked.get(target, (0.0, 0))
    return max(0.0, until - time.monotonic()) if size >= smallest else 0.0


def _api_key_for(model: str) -> dict:
    s = get_settings()
    if model.startswith("groq/"):
        return {"api_key": s.groq_api_key}
    if model.startswith("gemini/"):
        return {"api_key": s.google_api_key}
    if model.startswith("openrouter/"):
        return {"api_key": s.openrouter_api_key}
    return {}


def _target_for(model: str) -> tuple[str, dict]:
    s = get_settings()
    if s.conduit_base_url:
        conduit_model = (
            s.conduit_model_map.get(model)
            or s.conduit_model_map.get(model.split("/", 1)[0])
            or s.conduit_default_model
        )
        return (
            f"openai/{conduit_model}",
            {"api_base": s.conduit_base_url, "api_key": s.conduit_api_key},
        )
    return model, _api_key_for(model)


def complete(
    *,
    model: str,
    system: str | None,
    user: str,
    temperature: float = 0.2,
    json_mode: bool = False,
    max_tokens: int | None = None,
    reasoning_effort: str | None = None,
    seed: int | None = None,
    max_wait: float | None = None,
    avoid: str | None = None,
) -> str:
    if litellm is None:
        raise LLMError(
            "litellm is not installed. `pip install litellm` to enable LLM calls."
        )

    messages = []
    if system:
        messages.append({"role": "system", "content": system})
    messages.append({"role": "user", "content": user})

    kwargs: dict = {
        "temperature": temperature,
        "num_retries": 0,
        "max_retries": 0,
        "timeout": get_settings().llm_timeout_seconds,
    }
    if max_tokens:
        kwargs["max_tokens"] = max_tokens
    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}
    if reasoning_effort:
        kwargs["reasoning_effort"] = reasoning_effort
    if seed is not None:
        kwargs["seed"] = seed

    candidates = _candidates(model, avoid, max_tokens)
    size = sum(len(m["content"]) for m in messages)
    give_up_at = _give_up_at(max_wait)
    failures: dict[str, Exception] = {}

    while True:
        waits: list[float] = []
        for candidate in candidates:
            if candidate in failures:
                continue
            target = _target_for(candidate)[0]
            wait = _blocked_for(target, size)
            if not wait:
                result = _try_once(candidate, model, candidate != model, messages, kwargs, size)
                if _is_transient(result):
                    result = _try_once(candidate, model, candidate != model, messages, kwargs, size)
                if isinstance(result, str):
                    _served.set(candidate)
                    return result
                limited = _rate_limit_wait(result)
                if limited is None:
                    failures[candidate] = result
                    continue
                wait = limited + 0.5
                _block(target, wait, result, size)
            waits.append(wait)
        too_large = next((e for e in failures.values() if _TOO_LARGE.search(str(e))), None)
        if too_large:
            raise LLMTooLarge(f"The request does not fit the limit: {too_large}")
        if not waits:
            raise LLMError(f"All LLM providers failed; last error: {list(failures.values())[-1]}")
        pause = min(waits)
        if time.monotonic() + pause > give_up_at:
            raise LLMBusy(f"All models are at their limit for another {pause:.0f} s", pause)
        log.warning("All models rate-limited; waiting %.1f s", pause)
        time.sleep(pause)


def _candidates(model: str, avoid: str | None, max_tokens: int | None) -> list[str]:
    s = get_settings()
    names = [model, s.fallback_model, s.reasoning_model]
    if max_tokens and max_tokens <= _SHORT_REPLY:
        names.append(s.validator_model)
    by_target: dict[str, str] = {}
    for name in names:
        by_target.setdefault(_target_for(name)[0], name)
    if avoid and len(by_target) > 1:
        by_target.pop(_target_for(avoid)[0], None)
    return list(by_target.values())


def _give_up_at(max_wait: float | None) -> float:
    now = time.monotonic()
    limit = (_started.get() or now) + get_settings().llm_max_wait_seconds
    return limit if max_wait is None else min(limit, now + max_wait)


def _is_transient(result: str | Exception) -> bool:
    return isinstance(
        result, (litellm.APIConnectionError, litellm.InternalServerError, litellm.ServiceUnavailableError)
    )


def _tuned(candidate: str, kwargs: dict) -> dict:
    if "qwen" not in candidate:
        return kwargs
    tuned = {**kwargs, "max_tokens": min(kwargs.get("max_tokens", _QWEN_REPLY), _QWEN_REPLY)}
    if "reasoning_effort" in kwargs:
        tuned["reasoning_effort"] = "none"
    return tuned


def _try_once(
    candidate: str,
    model: str,
    is_fallback: bool,
    messages: list[dict],
    kwargs: dict,
    approx_prompt: int,
) -> str | Exception:
    target, target_kwargs = _target_for(candidate)
    start = time.perf_counter()
    try:
        resp = litellm.completion(
            model=target,
            messages=messages,
            **target_kwargs,
            **_tuned(candidate, kwargs),
        )
        dur = (time.perf_counter() - start) * 1000
        usage = _usage(resp)
        log.info(
            "LLM %s%s ok in %.0f ms (prompt=%s completion=%s total=%s, ~%d chars in)",
            candidate,
            " [FALLBACK]" if is_fallback else "",
            dur,
            usage.get("prompt_tokens", "?"),
            usage.get("completion_tokens", "?"),
            usage.get("total_tokens", "?"),
            approx_prompt,
        )
        if is_fallback:
            log.warning("Served via fallback model %s (primary %s failed)", candidate, model)
        return resp["choices"][0]["message"]["content"] or LLMError(f"{candidate} sent an empty reply")
    except Exception as e:  # noqa: BLE001
        dur = (time.perf_counter() - start) * 1000
        log.warning(
            "LLM call failed on %s (via %s) after %.0f ms: %s", candidate, target, dur, e
        )
        return e


def _usage(resp: object) -> dict:
    try:
        usage = resp.get("usage") if isinstance(resp, dict) else getattr(resp, "usage", None)
        if usage is None:
            return {}
        if not isinstance(usage, dict):
            usage = getattr(usage, "model_dump", lambda: dict(usage))()
        return usage or {}
    except Exception:  # noqa: BLE001
        return {}
