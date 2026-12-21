from __future__ import annotations

import logging

import httpx

from server.config import get_settings
from server.llm.dialog_state import DialogState
from server.llm.prompts import SUMMARY_SYSTEM_PROMPT

log = logging.getLogger("legallyai.voice.summary")

GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions"


async def build_summary(transcript: list[dict], state: DialogState) -> dict:
    citations: list[str] = []
    for rec in state.retrievals:
        for c in rec.top_citations:
            if c and c not in citations:
                citations.append(c)

    if not transcript:
        return {"summary": "", "citations": citations}

    s = get_settings()
    if not s.groq_api_key:
        return {
            "summary": "(Summary unavailable: GROQ_API_KEY not configured.)",
            "citations": citations,
        }

    convo = "\n".join(f"{m['role'].upper()}: {m['content']}" for m in transcript)
    retrieval_notes = "\n".join(
        f"- search \"{r.query}\": {r.n_cases} cases"
        + (" (weak retrieval)" if r.weak else "")
        + (f" — {'; '.join(c for c in r.top_citations if c)}" if r.top_citations else "")
        for r in state.retrievals
    ) or "(no retrievals were made)"

    user_msg = (
        f"CONVERSATION TRANSCRIPT:\n{convo}\n\n"
        f"RETRIEVAL RECORDS (only permissible source of citations):\n{retrieval_notes}\n\n"
        "Write the post-call summary."
    )

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                GROQ_CHAT_URL,
                headers={"Authorization": f"Bearer {s.groq_api_key}"},
                json={
                    "model": s.summary_model,
                    "messages": [
                        {"role": "system", "content": SUMMARY_SYSTEM_PROMPT},
                        {"role": "user", "content": user_msg},
                    ],
                    "temperature": 0.3,
                    "max_tokens": 1500,
                    **({"reasoning_effort": "low"} if s.groq_reasoning_effort else {}),
                },
            )
            resp.raise_for_status()
            text = resp.json()["choices"][0]["message"]["content"].strip()
    except Exception as e:  # noqa: BLE001
        log.error("Summary generation failed: %s", e)
        text = (
            "The written summary for this call could not be generated. "
            "Run a full case assessment below for a written analysis of the facts."
        )

    return {"summary": text, "citations": citations}
