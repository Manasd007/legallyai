from __future__ import annotations

import logging
import logging.handlers
import os
import sys
import time
import uuid
from contextlib import contextmanager
from contextvars import ContextVar
from typing import Iterator

_request_id: ContextVar[str] = ContextVar("request_id", default="-")

_CONFIGURED = False


def new_request_id() -> str:
    rid = uuid.uuid4().hex[:8]
    _request_id.set(rid)
    return rid


class _RequestIdFilter(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:  # noqa: A003
        record.request_id = _request_id.get()
        return True


def setup_logging() -> None:
    global _CONFIGURED
    if _CONFIGURED:
        return

    level = os.getenv("LOG_LEVEL", "INFO").upper()
    fmt = os.getenv(
        "LOG_FORMAT",
        "%(asctime)s %(levelname)-7s [%(request_id)s] %(name)s: %(message)s",
    )
    datefmt = "%Y-%m-%d %H:%M:%S"
    formatter = logging.Formatter(fmt, datefmt=datefmt)
    id_filter = _RequestIdFilter()

    root = logging.getLogger()
    root.setLevel(level)
    for h in list(root.handlers):
        root.removeHandler(h)

    stream = logging.StreamHandler(sys.stdout)
    stream.setFormatter(formatter)
    stream.addFilter(id_filter)
    root.addHandler(stream)

    log_file = os.getenv("LOG_FILE", "").strip()
    if log_file:
        file_handler = logging.handlers.RotatingFileHandler(
            log_file, maxBytes=5 * 1024 * 1024, backupCount=3, encoding="utf-8"
        )
        file_handler.setFormatter(formatter)
        file_handler.addFilter(id_filter)
        root.addHandler(file_handler)

    third = os.getenv("LOG_LEVEL_THIRDPARTY", "WARNING").upper()
    for noisy in ("httpx", "httpcore", "LiteLLM", "litellm", "urllib3", "uvicorn.access"):
        logging.getLogger(noisy).setLevel(third)

    _CONFIGURED = True
    logging.getLogger("legally.logging").info(
        "Logging configured (level=%s, file=%s)", level, log_file or "off"
    )


@contextmanager
def log_stage(log: logging.Logger, name: str, level: int = logging.INFO) -> Iterator[dict]:
    extra: dict = {}
    start = time.perf_counter()
    try:
        yield extra
    except Exception:
        dur = (time.perf_counter() - start) * 1000
        log.error("[FAIL] %s after %.0f ms%s", name, dur, _fmt_extra(extra))
        raise
    else:
        dur = (time.perf_counter() - start) * 1000
        log.log(level, "[OK] %s in %.0f ms%s", name, dur, _fmt_extra(extra))


def _fmt_extra(extra: dict) -> str:
    if not extra:
        return ""
    return " (" + ", ".join(f"{k}={v}" for k, v in extra.items()) + ")"
