from __future__ import annotations

import logging
import re
import time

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


_RETRY_IN = re.compile(r"try again in\s+(?:(\d+)m(?!s))?([\d.]+)(ms|s)\b", re.I)


def _rate_limit_wait(err: Exception) -> float | None:
    text = str(err)
    if "rate limit" not in text.lower() and "429" not in text:
        return None
    m = _RETRY_IN.search(text)
    if not m:
        return None
    value = float(m.group(2))
    secs = value / 1000 if m.group(3).lower() == "ms" else value
    return float(m.group(1) or 0) * 60 + secs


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
        "num_retries": 2,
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

    s = get_settings()
    candidates = list(dict.fromkeys([model, s.fallback_model]))
    last_err: Exception | None = None
    approx_prompt = sum(len(m["content"]) for m in messages)

    for round_no in range(2):
        waits: list[float | None] = []
        for attempt, candidate in enumerate(candidates):
            result = _try_once(candidate, model, attempt > 0, messages, kwargs, approx_prompt)
            if isinstance(result, str):
                return result
            last_err = result
            waits.append(_rate_limit_wait(result))
        known = [w for w in waits if w is not None]
        if round_no or len(known) != len(waits) or min(known) > s.llm_rate_limit_wait_seconds:
            break
        pause = min(known) + 0.5
        log.warning("All models rate-limited; waiting %.1f s before one retry", pause)
        time.sleep(pause)

    raise LLMError(f"All LLM providers failed; last error: {last_err}")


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
            **kwargs,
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
        return resp["choices"][0]["message"]["content"]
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
