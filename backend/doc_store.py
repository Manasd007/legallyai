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


def put(
    filename: str,
    text: str,
    analysis: dict,
    missing_pages: list[int] | None = None,
    total_pages: int = 0,
    *,
    owner: str,
    session_id: str | None = None,
    doc_id: str | None = None,
) -> str:
    _prune(time.time())
    doc_id = doc_id or uuid.uuid4().hex
    _docs[doc_id] = {
        "id": doc_id,
        "owner": owner,
        "session_id": session_id,
        "filename": filename,
        "text": text,
        "char_count": len(text),
        "analysis": analysis,
        "missing_pages": missing_pages or [],
        "total_pages": total_pages,
        "history": [],
        "created": time.time(),
    }
    return doc_id


def get(doc_id: str, owner: str) -> dict | None:
    entry = _docs.get(doc_id)
    if not entry or entry["owner"] != owner:
        return None
    if time.time() - entry["created"] > get_settings().doc_ttl_seconds:
        _docs.pop(doc_id, None)
        return None
    return entry


def forget(owner: str, session_id: str) -> None:
    for key in [k for k, d in _docs.items() if (d["owner"], d["session_id"]) == (owner, session_id)]:
        _docs.pop(key, None)


def append_turn(doc_id: str, role: str, content: str) -> None:
    entry = _docs.get(doc_id)
    if entry:
        entry["history"].append({"role": role, "content": content})
        del entry["history"][:-MAX_HISTORY]
