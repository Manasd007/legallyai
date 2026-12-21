from __future__ import annotations

import functools
import threading
from typing import Callable, TypeVar

T = TypeVar("T")

LOAD_LOCK = threading.RLock()

_UNSET = object()


def load_once(fn: Callable[[], T]) -> Callable[[], T]:
    box: list[object] = [_UNSET]

    @functools.wraps(fn)
    def wrapper() -> T:
        value = box[0]
        if value is not _UNSET:
            return value  # type: ignore[return-value]
        with LOAD_LOCK:
            if box[0] is _UNSET:
                box[0] = fn()
            return box[0]  # type: ignore[return-value]

    def cache_clear() -> None:
        with LOAD_LOCK:
            box[0] = _UNSET

    wrapper.cache_clear = cache_clear  # type: ignore[attr-defined]
    return wrapper
