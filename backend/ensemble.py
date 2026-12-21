from __future__ import annotations

import logging
from functools import lru_cache

from config import get_settings
from retrieval import RetrievalResult

log = logging.getLogger("legally.ensemble")

ALLOWED, DISMISSED, MIXED = "allowed", "dismissed", "mixed"


CLASSIFIER_NO_LEAN_MARGIN = 0.1

def outcome_bucket(outcome: str) -> str | None:
    o = (outcome or "").lower()
    if not o or "unknown" in o or "refer" in o or "adjourn" in o or "ia disposed" in o:
        return None
    if "partly" in o or "part allowed" in o or "remit" in o or "remand" in o or "modified" in o:
        return MIXED
    if "dismiss" in o or "rejected" in o:
        return DISMISSED
    if "allow" in o or "set aside" in o:
        return ALLOWED
    if "disposed" in o or "direction" in o:
        return MIXED
    return None


def outcome_to_label(outcome: str) -> int | None:
    b = outcome_bucket(outcome)
    return 1 if b == ALLOWED else 0 if b == DISMISSED else None


def llm_outcome_to_label(likely_outcome: str) -> int | None:
    return {"Granted": 1, "Dismissed": 0}.get(likely_outcome)


def precedent_vote(result: RetrievalResult) -> dict:
    s = get_settings()
    by_case: dict[str, object] = {}
    for c in result.chunks:
        key = (c.citation or c.case_name).strip()
        if not key:
            continue
        if key not in by_case or c.similarity_score > by_case[key].similarity_score:
            by_case[key] = c

    decided = []
    for c in by_case.values():
        label = outcome_to_label(c.outcome)
        if label is not None:
            decided.append((c, label))

    n = len(decided)
    if n == 0:
        return {
            "applicable": False,
            "win_probability": None,
            "n_cases": 0,
            "won": 0,
            "lost": 0,
            "cases": [],
        }

    wsum = sum(c.similarity_score for c, _ in decided) or float(n)
    win_p = sum(c.similarity_score * lbl for c, lbl in decided) / wsum
    won = sum(1 for _, l in decided if l == 1)
    return {
        "applicable": n >= s.min_precedents_for_vote,
        "win_probability": round(win_p, 3),
        "n_cases": n,
        "won": won,
        "lost": n - won,
        "cases": [
            {
                "case_name": c.case_name,
                "citation": c.citation,
                "outcome": c.outcome,
                "label": lbl,
                "similarity": round(c.similarity_score, 3),
            }
            for c, lbl in decided
        ],
    }


def _confidence(n_signals: int, agree: bool, final_prob: float | None, precedent: dict) -> str:
    if n_signals == 0 or not agree:
        return "low"
    decisive = final_prob is not None and abs(final_prob - 0.5) >= 0.15
    strong_precedent = bool(precedent.get("applicable")) and precedent.get("n_cases", 0) >= 3
    if n_signals >= 3 and decisive and strong_precedent:
        return "high"
    if n_signals >= 2:
        return "medium"
    return "low"


def combine(
    *,
    precedent: dict,
    llm_outcome: str,
    classifier: dict | None,
    llm_confidence: str | None = None,
) -> dict:
    grounded: list[tuple[float, float]] = []
    labels: list[int] = []
    used: list[str] = []

    if precedent.get("applicable") and precedent.get("win_probability") is not None:
        p = float(precedent["win_probability"])
        grounded.append((p, float(min(precedent.get("n_cases", 0), 5) or 1)))
        labels.append(1 if p >= 0.5 else 0)
        used.append("precedent_vote")

    llm_label = llm_outcome_to_label(llm_outcome)
    if llm_label is not None:
        labels.append(llm_label)
        used.append("llm_forecast")

    if classifier and classifier.get("available") and classifier.get("win_probability") is not None:
        cp = float(classifier["win_probability"])
        grounded.append((cp, 2.0))
        labels.append(1 if cp >= 0.5 else 0)
        used.append("classifier")

    n = len(labels)
    if not grounded:
        return {
            "final_win_probability": None,
            "final_label": None,
            "agreement": "insufficient" if n else "none",
            "confidence": "low",
            "signals_used": used,
            "note": (
                "No decided analogous precedent or classifier signal was available, "
                "so no percentage is shown; the notes below rest on the written "
                "analysis alone and should be treated as tentative."
            ),
        }

    wsum = sum(w for _, w in grounded)
    final_prob = round(sum(pr * w for pr, w in grounded) / wsum, 3)
    final_label = 1 if final_prob >= 0.5 else 0

    agree = len(set(labels)) == 1
    agreement = "single" if n == 1 else ("high" if agree else "mixed")

    note = None
    if llm_label is None:
        note = (
            "The written analysis did not commit to a win/lose verdict; the figure "
            "reflects how analogous past cases were decided, not a predicted verdict."
        )
    elif not agree:
        note = (
            "The independent signals do not fully agree, so confidence is held low "
            "and the estimate should be read with caution."
        )

    return {
        "final_win_probability": final_prob,
        "final_label": final_label,
        "agreement": agreement,
        "confidence": _confidence(n, agree, final_prob, precedent),
        "signals_used": used,
        "note": note,
    }


PARTY_ROLES = {"filer", "respondent", "unknown"}

FAVOURABLE, UNFAVOURABLE, LEAN_MIXED, UNCLEAR = "favourable", "unfavourable", "mixed", "unclear"


def normalize_role(role: str | None) -> str:
    r = (role or "").strip().lower()
    return r if r in PARTY_ROLES else "unknown"


@lru_cache
def corpus_base_rate() -> dict | None:
    try:
        from retrieval import _load_index

        _, meta = _load_index()
        cases = meta.drop_duplicates(subset=["case_name", "citation"])
        buckets = [outcome_bucket(str(o)) for o in cases["outcome"].tolist()]
        allowed = sum(1 for b in buckets if b == ALLOWED)
        dismissed = sum(1 for b in buckets if b == DISMISSED)
        mixed = sum(1 for b in buckets if b == MIXED)
        decided = allowed + dismissed
        if not decided:
            return None
        return {
            "n_cases": int(len(cases)),
            "allowed": allowed,
            "dismissed": dismissed,
            "mixed": mixed,
            "filer_won_share": round(allowed / decided, 3),
        }
    except Exception as e:  # noqa: BLE001
        log.warning("Could not compute corpus base rate: %s", e)
        return None


def _analogues(pool: RetrievalResult) -> tuple[list, int]:
    s = get_settings()
    best: dict[str, object] = {}
    for c in pool.chunks:
        key = (c.citation or c.case_name).strip()
        if not key:
            continue
        cur = best.get(key)
        score = c.rerank_score if c.rerank_score is not None else c.similarity_score
        cur_score = None if cur is None else (
            cur.rerank_score if cur.rerank_score is not None else cur.similarity_score
        )
        if cur is None or score > cur_score:
            best[key] = c
    cases = list(best.values())
    if any(c.rerank_score is not None for c in cases):
        kept = [c for c in cases if c.rerank_score is not None and c.rerank_score >= s.standing_min_rerank]
        kept.sort(key=lambda c: c.rerank_score, reverse=True)
    else:
        kept = [c for c in cases if c.similarity_score >= s.similarity_threshold]
        kept.sort(key=lambda c: c.similarity_score, reverse=True)
    return kept, len(cases)


def _side(bucket: str, role: str) -> str:
    if bucket == MIXED:
        return "mixed"
    filer_won = bucket == ALLOWED
    if role == "respondent":
        return "against" if filer_won else "favour"
    return "favour" if filer_won else "against"


def _direction_from_filer_label(label: int | None, role: str) -> str | None:
    if label is None:
        return None
    filer_won = label == 1
    if role == "respondent":
        filer_won = not filer_won
    return "favour" if filer_won else "against"


def standing(
    *,
    pool: RetrievalResult,
    question: str,
    party_role: str | None,
    classifier: dict | None,
    llm_outcome: str | None,
    hedged: bool = False,
) -> dict:
    s = get_settings()
    role = normalize_role(party_role)
    frame_role = "filer" if role == "unknown" else role

    kept, pool_cases = _analogues(pool)
    case_rows = []
    counts = {"favour": 0, "against": 0, "mixed": 0}
    filer_counts = {ALLOWED: 0, DISMISSED: 0, MIXED: 0}
    for c in kept:
        b = outcome_bucket(c.outcome)
        if b is None:
            continue
        side = _side(b, frame_role)
        counts[side] += 1
        filer_counts[b] += 1
        case_rows.append({
            "case_name": c.case_name,
            "citation": c.citation,
            "year": c.year,
            "outcome": c.outcome,
            "bucket": b,
            "for_user": side,
            "relevance": round(float(c.rerank_score), 2) if c.rerank_score is not None else None,
        })
    n_analogues = len(case_rows)
    decided = counts["favour"] + counts["against"]

    precedent_dir: str | None = None
    if decided:
        share = counts["favour"] / decided
        if share >= s.standing_lean_share:
            precedent_dir = "favour"
        elif share <= 1 - s.standing_lean_share:
            precedent_dir = "against"
        else:
            precedent_dir = "split"

    clf_dir: str | None = None
    if classifier and classifier.get("available") and classifier.get("win_probability") is not None:
        p = float(classifier["win_probability"])
        if abs(p - 0.5) >= CLASSIFIER_NO_LEAN_MARGIN:
            clf_dir = _direction_from_filer_label(1 if p >= 0.5 else 0, frame_role)

    llm_dir = _direction_from_filer_label(llm_outcome_to_label(llm_outcome or ""), frame_role)

    reasons: list[dict] = []
    words = len((question or "").split())
    if words < s.standing_min_words:
        reasons.append({
            "code": "thin_facts",
            "text": "The facts provided are too brief to match reliably against comparable judgments.",
        })
    if n_analogues < s.standing_min_analogues:
        reasons.append({
            "code": "few_analogues",
            "text": (
                f"Only {n_analogues} comparable Supreme Court "
                f"{'judgment was' if n_analogues == 1 else 'judgments were'} found; at least "
                f"{s.standing_min_analogues} are required to form an outlook."
            ),
        })
    elif decided < 3:
        reasons.append({
            "code": "few_decided",
            "text": "Most comparable judgments ended in partial or procedural outcomes and do not indicate a direction.",
        })
    if hedged:
        reasons.append({
            "code": "unverified",
            "text": "Parts of the analysis could not be verified against the retrieved judgments.",
        })
    committed = [d for d in (clf_dir, llm_dir) if d]
    if precedent_dir in ("favour", "against") and any(d != precedent_dir for d in committed):
        reasons.append({
            "code": "signals_disagree",
            "text": "Precedent and the other signals point in different directions.",
        })
    elif precedent_dir in (None, "split") and len(set(committed)) > 1:
        reasons.append({
            "code": "signals_disagree",
            "text": "The signals point in different directions.",
        })

    if reasons:
        lean = UNCLEAR
    elif counts["mixed"] >= decided or precedent_dir == "split":
        lean = LEAN_MIXED
    elif precedent_dir == "favour":
        lean = FAVOURABLE
    else:
        lean = UNFAVOURABLE

    return {
        "lean": lean,
        "party_role": role,
        "assumed_role": role == "unknown",
        "counts": {**counts, "analogues": n_analogues, "pool_cases": pool_cases},
        "filer_counts": filer_counts,
        "cases": case_rows,
        "abstain_reasons": reasons,
        "signals": {"past_cases": precedent_dir, "trained_model": clf_dir, "analysis": llm_dir},
        "base_rate": corpus_base_rate(),
        "gates": {
            "min_analogues": s.standing_min_analogues,
            "min_rerank": s.standing_min_rerank,
            "lean_share": s.standing_lean_share,
        },
    }
