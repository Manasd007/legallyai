from __future__ import annotations

import hashlib
import time

from config import get_settings

_store: dict[str, tuple[float, dict]] = {}
MAX_ENTRIES = 500


def _key(reformulated_query: str) -> str:
    return hashlib.sha256(reformulated_query.strip().lower().encode()).hexdigest()


def get(reformulated_query: str) -> dict | None:
    entry = _store.get(_key(reformulated_query))
    if not entry:
        return None
    ts, value = entry
    if time.time() - ts > get_settings().cache_ttl_seconds:
        _store.pop(_key(reformulated_query), None)
        return None
    return value


def _prune(now: float) -> None:
    ttl = get_settings().cache_ttl_seconds
    for k in [k for k, (ts, _) in _store.items() if now - ts > ttl]:
        _store.pop(k, None)
    while len(_store) >= MAX_ENTRIES:
        _store.pop(next(iter(_store)))


def set(reformulated_query: str, value: dict) -> None:
    now = time.time()
    _prune(now)
    _store.pop(_key(reformulated_query), None)
    _store[_key(reformulated_query)] = (now, value)


def pop(reformulated_query: str) -> dict | None:
    value = get(reformulated_query)
    _store.pop(_key(reformulated_query), None)
    return value


def clear() -> None:
    _store.clear()
