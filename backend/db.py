from __future__ import annotations

import logging
import re
import uuid
from functools import lru_cache

from config import get_settings

log = logging.getLogger("legally.db")

_MAX_DOCUMENT_CHARS = 500_000


class StoreError(Exception):
    def __init__(self, action: str, conversation_id: str | None = None):
        super().__init__(action)
        self.conversation_id = conversation_id


def _is_uuid(value: str) -> bool:
    try:
        uuid.UUID(value)
        return True
    except ValueError:
        return False


@lru_cache
def _client():
    from supabase import create_client

    s = get_settings()
    if not s.supabase_url or not s.supabase_service_key:
        raise RuntimeError("Supabase not configured (SUPABASE_URL / SERVICE_KEY).")
    return create_client(s.supabase_url, s.supabase_service_key)


def _slim_payload(payload: dict | None) -> dict | None:
    if not isinstance(payload, dict):
        return payload
    try:
        import copy

        p = copy.deepcopy(payload)

        def _strip(c: dict) -> dict:
            if isinstance(c, dict):
                c.pop("excerpt", None)
                src = c.get("source")
                if isinstance(src, dict):
                    src.pop("excerpt", None)
            return c

        if isinstance(p.get("cited_cases"), list):
            p["cited_cases"] = [_strip(c) for c in p["cited_cases"]]
        return p
    except Exception as e:  # noqa: BLE001
        log.warning("payload slim failed (%s); storing as-is.", e)
        return payload


def persist_query(*, user_id: str, raw_text: str, prediction: dict, title: str | None = None) -> str | None:
    try:
        sb = _client()
        case = (
            sb.table("cases")
            .insert({"user_id": user_id, "raw_text": raw_text, "title": title})
            .execute()
        )
        case_id = case.data[0]["id"]

        pred = (
            sb.table("predictions")
            .insert(
                {
                    "case_id": case_id,
                    "likely_outcome": prediction.get("likely_outcome", "Uncertain"),
                    "confidence": prediction.get("confidence", "low"),
                    "model_version": prediction.get("_model_version", "gemini-rag-v1"),
                }
            )
            .execute()
        )
        prediction_id = pred.data[0]["id"]

        verification = prediction.get("verification", {})
        slim = _slim_payload({"cited_cases": prediction.get("cited_cases", [])})
        sb.table("explanations").insert(
            {
                "prediction_id": prediction_id,
                "summary_text": prediction.get("situation_summary", ""),
                "reasoning": prediction.get("reasoning", ""),
                "cited_cases": (slim or {}).get("cited_cases", []),
                "retrieved_ids": verification.get("retrieved_ids", []),
                "method": prediction.get("_model_version", "gemini-rag-v1"),
            }
        ).execute()
        return case_id
    except Exception as e:  # noqa: BLE001
        log.error("persist_query failed: %s", e)
        return None


def _title_from(text: str, limit: int = 60) -> str:
    t = " ".join((text or "").split())
    return (t[: limit - 1] + "…") if len(t) > limit else (t or "Untitled")


_TITLE_SYSTEM = (
    "You write ultra-short titles for the sidebar of a legal help app. "
    "Given the user's message, reply with a 4-5 word title in Title Case that "
    "names the specific legal issue. No quotes, no ending punctuation, and no "
    "filler words like 'Case', 'Question', or 'Legal'. "
    "Examples: 'Delayed Tax Reassessment Notice', 'Wrongful Dismissal After 12 Years', "
    "'Specific Performance Suit Appeal'. Reply with ONLY the title."
)


def _clean_title(raw: str, max_words: int = 6, max_chars: int = 48) -> str:
    t = " ".join((raw or "").split())
    t = t.strip("\"'“”‘’ ")
    t = re.sub(r"^(title|session)\s*[:\-]\s*", "", t, flags=re.IGNORECASE)
    t = t.rstrip(" .,:;—-")
    words = t.split()
    if len(words) > max_words:
        t = " ".join(words[:max_words])
    return t[:max_chars].rstrip() if len(t) > max_chars else t


def _smart_title(text: str) -> str:
    cleaned = " ".join((text or "").split())
    if not cleaned:
        return "Untitled"
    if len(cleaned) <= 40:
        return cleaned
    try:
        from llm import complete

        title = _clean_title(
            complete(
                model=get_settings().router_model,
                system=_TITLE_SYSTEM,
                user=cleaned[:600],
                temperature=0.0,
                max_tokens=512,
                reasoning_effort="low",
                max_wait=0,
            )
        )
        return title or _title_from(cleaned)
    except Exception as e:  # noqa: BLE001
        log.warning("smart title failed, using fallback: %s", e)
        return _title_from(cleaned)


def document_for_saving(text: str, missing_pages: list[int], total_pages: int) -> dict:
    clean = text[:_MAX_DOCUMENT_CHARS].replace("\x00", "").encode("utf-8", "ignore").decode("utf-8")
    return {"text": clean, "missing_pages": missing_pages, "total_pages": total_pages}


def _without_documents(messages: list[dict]) -> list[dict]:
    for message in messages:
        payload = message.get("payload")
        if isinstance(payload, dict) and payload.pop("document", None):
            payload["document_saved"] = True
    return messages


def get_document(*, user_id: str, doc_id: str) -> dict | None:
    if not _is_uuid(doc_id):
        return None
    try:
        sb = _client()
        found = (
            sb.table("messages")
            .select("payload, conversation_id")
            .eq("id", str(uuid.uuid5(uuid.UUID(doc_id), "assistant")))
            .execute()
            .data
        )
        if not found:
            return None
        payload = found[0].get("payload") or {}
        owned = (
            sb.table("conversations")
            .select("id, session_id")
            .eq("id", found[0]["conversation_id"])
            .eq("user_id", user_id)
            .execute()
            .data
        )
        document = payload.get("document")
        if not owned or not document:
            return None
        return {
            **document,
            "filename": payload.get("filename") or "document",
            "session_id": owned[0].get("session_id") or owned[0]["id"],
        }
    except Exception as e:  # noqa: BLE001
        raise StoreError("get_document failed") from e


def record_turn(
    *,
    user_id: str,
    conversation_id: str | None,
    tool: str,
    user_text: str,
    assistant_text: str,
    payload: dict | None = None,
    case_id: str | None = None,
    title: str | None = None,
    session_id: str | None = None,
    turn_id: str | None = None,
) -> str:
    kept = conversation_id
    turn = uuid.UUID(turn_id) if turn_id else uuid.uuid4()
    try:
        sb = _client()
        if conversation_id:
            owned = (
                sb.table("conversations")
                .select("id")
                .eq("id", conversation_id)
                .eq("user_id", user_id)
                .execute()
            )
            if not owned.data:
                log.warning("record_turn: conversation %s not owned by %s, starting a new one", conversation_id, user_id)
                conversation_id = kept = None
        if not conversation_id:
            conv = (
                sb.table("conversations")
                .insert(
                    {
                        "user_id": user_id,
                        "tool": tool,
                        "session_id": session_id,
                        "title": title or _smart_title(user_text),
                    }
                )
                .execute()
            )
            conversation_id = kept = conv.data[0]["id"]

        rows = [
            {
                "id": str(uuid.uuid5(turn, "user")),
                "conversation_id": conversation_id,
                "role": "user",
                "content": user_text,
                "payload": None,
                "case_id": None,
            },
            {
                "id": str(uuid.uuid5(turn, "assistant")),
                "conversation_id": conversation_id,
                "role": "assistant",
                "content": assistant_text,
                "payload": _slim_payload(payload),
                "case_id": case_id,
            },
        ]
        sb.table("messages").upsert(rows).execute()
    except Exception as e:  # noqa: BLE001
        raise StoreError("record_turn failed", kept) from e

    try:
        from datetime import datetime, timezone

        sb.table("conversations").update(
            {"updated_at": datetime.now(timezone.utc).isoformat()}
        ).eq("id", conversation_id).execute()
    except Exception as e:  # noqa: BLE001
        log.warning("record_turn: the turn was saved but its date was not updated: %s", e)
    return conversation_id


def list_sessions(user_id: str) -> list[dict]:
    try:
        rows = (
            _client()
            .table("conversations")
            .select("id, tool, title, session_id, created_at, updated_at")
            .eq("user_id", user_id)
            .order("updated_at", desc=True)
            .limit(300)
            .execute()
            .data
        )
    except Exception as e:  # noqa: BLE001
        raise StoreError("list_sessions failed") from e

    groups: dict[str, dict] = {}
    for r in rows:
        key = r.get("session_id") or r["id"]
        g = groups.get(key)
        if g is None:
            groups[key] = {
                "session_id": key,
                "title": r.get("title") or "Untitled",
                "title_at": r.get("created_at") or "",
                "updated_at": r.get("updated_at") or "",
                "tools": {r["tool"]},
                "conversation_count": 1,
            }
            continue
        g["conversation_count"] += 1
        g["tools"].add(r["tool"])
        if (r.get("updated_at") or "") > g["updated_at"]:
            g["updated_at"] = r["updated_at"]
        if (r.get("created_at") or "") < g["title_at"]:
            g["title"] = r.get("title") or g["title"]
            g["title_at"] = r.get("created_at") or g["title_at"]

    out = [
        {
            "session_id": g["session_id"],
            "title": g["title"],
            "updated_at": g["updated_at"],
            "tools": sorted(g["tools"]),
            "conversation_count": g["conversation_count"],
        }
        for g in groups.values()
    ]
    out.sort(key=lambda g: g["updated_at"], reverse=True)
    return out


def get_session(*, user_id: str, session_id: str) -> dict | None:
    if not _is_uuid(session_id):
        return None
    try:
        sb = _client()
        convs = (
            sb.table("conversations")
            .select("id, tool, title, session_id, created_at")
            .eq("user_id", user_id)
            .eq("session_id", session_id)
            .order("created_at")
            .execute()
            .data
        )
        if not convs:
            one = (
                sb.table("conversations")
                .select("id, tool, title, session_id, created_at")
                .eq("user_id", user_id)
                .eq("id", session_id)
                .execute()
                .data
            )
            if not one:
                return None
            convs = one

        conversations = []
        for c in convs:
            messages = (
                sb.table("messages")
                .select("id, role, content, payload, case_id, created_at")
                .eq("conversation_id", c["id"])
                .order("created_at")
                .execute()
                .data
            )
            conversations.append({**c, "messages": _without_documents(messages)})

        title = conversations[0].get("title") or "Untitled"
        return {"session_id": session_id, "title": title, "conversations": conversations}
    except Exception as e:  # noqa: BLE001
        raise StoreError("get_session failed") from e


def _conversation_ids(sb, user_id: str, session_id: str) -> list[str]:
    for column in ("session_id", "id"):
        rows = sb.table("conversations").select("id").eq("user_id", user_id).eq(column, session_id).execute().data
        if rows:
            return [row["id"] for row in rows]
    return []


def rename_session(*, user_id: str, session_id: str, title: str) -> bool:
    if not _is_uuid(session_id):
        return False
    try:
        sb = _client()
        ids = _conversation_ids(sb, user_id, session_id)
        if ids:
            sb.table("conversations").update({"title": title}).eq("user_id", user_id).in_("id", ids).execute()
        return bool(ids)
    except Exception as e:  # noqa: BLE001
        raise StoreError("rename_session failed") from e


def delete_session(*, user_id: str, session_id: str) -> bool:
    if not _is_uuid(session_id):
        return False
    try:
        sb = _client()
        ids = _conversation_ids(sb, user_id, session_id)
        if not ids:
            return False
        rows = sb.table("messages").select("case_id").in_("conversation_id", ids).execute().data
        cases = sorted({row["case_id"] for row in rows if row.get("case_id")})
        for i in range(0, len(cases), 100):
            sb.table("cases").delete().eq("user_id", user_id).in_("id", cases[i : i + 100]).execute()
        sb.table("messages").delete().in_("conversation_id", ids).execute()
        sb.table("conversations").delete().eq("user_id", user_id).in_("id", ids).execute()
        return True
    except Exception as e:  # noqa: BLE001
        raise StoreError("delete_session failed") from e


def delete_case(*, user_id: str, case_id: str) -> None:
    try:
        _client().table("cases").delete().eq("user_id", user_id).eq("id", case_id).execute()
    except Exception as e:  # noqa: BLE001
        log.warning("A case record without its matter could not be removed: %s", e)
