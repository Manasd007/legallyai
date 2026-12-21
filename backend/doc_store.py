from __future__ import annotations

import time
import uuid

from config import get_settings

_docs: dict[str, dict] = {}
MAX_DOCS = 200
MAX_HISTORY = 40


def _prune(now: float) -> None:
    ttl = get_settings().doc_ttl_seconds
    for k in [k for k, d in _docs.items() if now - d["created"] > ttl]:
        _docs.pop(k, None)
    while len(_docs) >= MAX_DOCS:
        _docs.pop(next(iter(_docs)))


def put(filename: str, text: str, analysis: dict) -> str:
    _prune(time.time())
    doc_id = uuid.uuid4().hex
    _docs[doc_id] = {
        "id": doc_id,
        "filename": filename,
        "text": text,
        "char_count": len(text),
        "analysis": analysis,
        "history": [],
        "created": time.time(),
    }
    return doc_id


def get(doc_id: str) -> dict | None:
    entry = _docs.get(doc_id)
    if not entry:
        return None
    if time.time() - entry["created"] > get_settings().doc_ttl_seconds:
        _docs.pop(doc_id, None)
        return None
    return entry


def append_turn(doc_id: str, role: str, content: str) -> None:
    entry = _docs.get(doc_id)
    if entry:
        entry["history"].append({"role": role, "content": content})
        del entry["history"][:-MAX_HISTORY]
