from __future__ import annotations

import logging
import re

from config import get_settings
from llm import when
from retrieval import RetrievalResult

log = logging.getLogger("legally.verify")

WEAK_RETRIEVAL_MESSAGE = (
    "I couldn't find closely matching precedents for this situation in the "
    "corpus, so I can't offer a confident, well-grounded prediction. Treat the "
    "notes below as tentative and consult a qualified advocate."
)

NO_CITATIONS_MESSAGE = (
    "The analysis below does not rest on any specific retrieved judgment, so it could "
    "not be checked against case law and no outcome is forecast. Treat it as general "
    "guidance and review the comparable judgments listed."
)


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


def _best_chunk_for(cite: dict, result: RetrievalResult):
    key_c = _norm(cite.get("citation", ""))
    key_n = _norm(cite.get("case_name", ""))

    def best_of(chunks):
        return max(chunks, key=lambda c: c.similarity_score, default=None)

    by_citation = [c for c in result.chunks if key_c and _norm(c.citation) == key_c]
    if by_citation:
        return best_of(by_citation)
    return best_of([c for c in result.chunks if key_n and _norm(c.case_name) == key_n])


SOURCES_ONLY_NOTICES = {
    "check_failed": (
        "The analysis could not be verified against its sources, so it has been withheld. "
        "The most relevant Supreme Court judgments are shown below, with passages quoted "
        "verbatim. Retry in a minute."
    ),
    "unknown_authority": (
        "The analysis named a judgment that is not among the ones found, so it has been withheld. "
        "The most relevant Supreme Court judgments are shown below, with passages quoted verbatim. "
        "Retry in a minute."
    ),
    "no_answer": (
        "An analysis could not be generated at this time. The most relevant Supreme Court "
        "judgments are shown below, with passages quoted verbatim. Retry in a minute."
    ),
    "busy": (
        "More is being asked than this service can handle right now, so the written analysis "
        "could not be finished and checked. The most relevant Supreme Court judgments are shown "
        "below, with passages quoted verbatim. Try again in about {when}."
    ),
    "check_disabled": (
        "Verification is disabled on this server, so the analysis has been withheld. The "
        "most relevant Supreme Court judgments are shown below, with passages quoted verbatim."
    ),
}


def sources_only_notice(reason: str | None, retry_after: float | None = None) -> str:
    notice = SOURCES_ONLY_NOTICES.get(reason or "", SOURCES_ONLY_NOTICES["check_failed"])
    return notice.replace("{when}", when(retry_after or 0))


def source_passages(result: RetrievalResult, limit: int = 5) -> list[dict]:
    from textutil import clean_excerpt

    seen: dict[str, dict] = {}
    for c in result.chunks:
        key = _norm(c.citation) or _norm(c.case_name)
        if not key or key in seen:
            continue
        excerpt = clean_excerpt(c.chunk_text)
        seen[key] = {
            "case_name": c.case_name,
            "citation": c.citation,
            "court": c.court,
            "year": c.year,
            "outcome": c.outcome,
            "segment_role": c.segment_role,
            "excerpt": excerpt[:900] + ("…" if len(excerpt) > 900 else ""),
            "chunk_id": c.chunk_id,
        }
        if len(seen) >= limit:
            break
    return list(seen.values())


def verify(prediction: dict, result: RetrievalResult) -> dict:
    s = get_settings()
    kept, stripped = [], []
    for cite in prediction.get("cited_cases", []):
        chunk = _best_chunk_for(cite, result)
        if chunk is None:
            stripped.append(cite)
            log.warning("Stripped unverified citation: %s", cite)
            continue
        from textutil import clean_excerpt

        enriched = dict(cite)
        if _norm(cite.get("citation", "")) != _norm(chunk.citation):
            enriched["citation_corrected_from"] = cite.get("citation", "")
            log.warning("Corrected citation %r -> %r", cite.get("citation"), chunk.citation)
        enriched["case_name"] = chunk.case_name
        enriched["citation"] = chunk.citation
        excerpt = clean_excerpt(chunk.chunk_text)
        enriched["source"] = {
            "court": chunk.court,
            "year": chunk.year,
            "outcome": chunk.outcome,
            "segment_role": chunk.segment_role,
            "excerpt": excerpt[:900] + ("…" if len(excerpt) > 900 else ""),
            "similarity": round(chunk.similarity_score, 3),
            "chunk_id": chunk.chunk_id,
        }
        kept.append(enriched)

    out = dict(prediction)
    out["cited_cases"] = kept

    weak = result.weak
    hedged = False
    if weak or not kept:
        out["likely_outcome"] = "Uncertain"
        out["confidence"] = "low"
        lead = WEAK_RETRIEVAL_MESSAGE if weak else NO_CITATIONS_MESSAGE
        out["reasoning"] = lead + (("\n\n" + out["reasoning"]) if out.get("reasoning") else "")
        hedged = True

    out["verification"] = {
        "max_similarity": round(result.max_similarity, 4),
        "threshold": s.similarity_threshold,
        "weak_retrieval": weak,
        "stripped_citations": stripped,
        "verified_count": len(kept),
        "fabricated_count": len(stripped),
        "hedged": hedged,
        "hedge_reason": ("weak_retrieval" if weak else "no_citations") if hedged else None,
        "retrieved_ids": [c.chunk_id for c in result.chunks],
    }
    return out
