from __future__ import annotations

import json
import logging
import re
from typing import Literal, TypedDict

from authorities import unknown_authorities
from config import get_settings, load_prompt
from ensemble import CLASSIFIER_NO_LEAN_MARGIN, llm_outcome_to_label, outcome_to_label
from llm import LLMBusy, complete
from retrieval import RetrievalResult

log = logging.getLogger("legally.validator")

Verdict = Literal["pass", "revise"]
_VALID_CONF = {"low", "medium", "high"}
_CONF_RANK = {"low": 0, "medium": 1, "high": 2}

_DECISIVE_ROLES = {"ratio", "holding", "issues"}

_WIN_WORDS = ("allow", "set aside", "set-aside", "grant", "quash", "reinstat", "in favour of the appell", "in favour of the petition")
_LOSE_WORDS = ("against the appell", "against the petition", "denied relief")
_PLEA = r"(?:appeals?|petitions?|writs?|suits?|claims?|pleas?|applications?|slps?|challenges?|revisions?|complaints?)"
_LOSE_RE = re.compile(
    rf"\b{_PLEA}\b[^.;]{{0,30}}?\b(?:dismissed|rejected)\b"
    rf"|\b(?:dismiss(?:ed|ing)?|reject(?:ed|ing)?)\s+(?:the\s+|his\s+|her\s+|their\s+|its\s+)?(?:\w+\s+){{0,2}}{_PLEA}\b"
    rf"|\bupheld\s+the\s+(?:dismissal|rejection)\s+of\s+(?:the\s+)?{_PLEA}\b"
)


class Critique(TypedDict):
    verdict: Verdict
    issues: list[str]
    unsupported_claims: list[str]
    max_confidence: str | None
    feedback: str
    checks: dict
    ok: bool
    hard_issues: list[str]
    grounding_issues: list[str]
    reviewer_issues: list[str]
    reviewer_objects: bool
    unknown_authorities: list[str]
    skipped: str | None
    retry_after: float | None


_NO_ISSUE = {"none", "no issues", "no issue", "n/a", "na", "nil", "null"}
_DEFAULT_FEEDBACK = "Check every statement against the cases and remove or qualify anything they do not support."


def _pass(ok: bool = True, skipped: str | None = None, retry_after: float | None = None) -> Critique:
    return {
        "verdict": "pass",
        "issues": [],
        "unsupported_claims": [],
        "max_confidence": None,
        "feedback": "",
        "checks": {},
        "ok": ok,
        "hard_issues": [],
        "grounding_issues": [],
        "reviewer_issues": [],
        "reviewer_objects": False,
        "unknown_authorities": [],
        "skipped": skipped,
        "retry_after": retry_after,
    }


def _texts(value: object) -> list[str]:
    items = value if isinstance(value, list) else [value] if value else []
    cleaned = [_clean(str(x).strip()) for x in items]
    return [x for x in cleaned if x and x.lower().rstrip(".") not in _NO_ISSUE]


def _claimed_direction(text: str) -> int | None:
    t = (text or "").lower()
    win = any(w in t for w in _WIN_WORDS)
    lose = any(w in t for w in _LOSE_WORDS) or bool(_LOSE_RE.search(t))
    if win and not lose:
        return 1
    if lose and not win:
        return 0
    return None


def _match_chunk(cite: dict, result: RetrievalResult):
    def norm(s: str) -> str:
        return re.sub(r"[^a-z0-9]", "", (s or "").lower())

    kc, kn = norm(cite.get("citation", "")), norm(cite.get("case_name", ""))
    for c in result.chunks:
        if (kc and norm(c.citation) == kc) or (kn and norm(c.case_name) == kn):
            return c
    return None


def check_citation_outcomes(cited_cases: list[dict], result: RetrievalResult) -> dict:
    mismatches = []
    for cite in cited_cases or []:
        chunk = _match_chunk(cite, result)
        if chunk is None:
            continue
        real = outcome_to_label(chunk.outcome)
        claimed = _claimed_direction(cite.get("relevance", "") or cite.get("excerpt", ""))
        if real is not None and claimed is not None and real != claimed:
            mismatches.append({
                "case_name": chunk.case_name,
                "citation": chunk.citation,
                "recorded_outcome": chunk.outcome,
                "described_as": "won/allowed" if claimed == 1 else "lost/dismissed",
            })
    return {"ok": not mismatches, "mismatches": mismatches}


def check_evidence_quality(result: RetrievalResult) -> dict:
    roles = [(c.segment_role or "").strip().lower() for c in result.chunks]
    decisive = [r for r in roles if r in _DECISIVE_ROLES]
    return {
        "ok": bool(decisive),
        "decisive_segments": len(decisive),
        "retrieved_segments": len(roles),
        "roles": roles,
    }


def check_ensemble_coherence(
    llm_outcome: str, precedent: dict | None, classifier: dict | None
) -> dict:
    llm = llm_outcome_to_label(llm_outcome)
    if llm is None:
        return {"applicable": False, "agree": None, "conflicts": []}

    conflicts = []
    signals = 0
    if precedent and precedent.get("applicable") and precedent.get("win_probability") is not None:
        signals += 1
        prec_label = 1 if float(precedent["win_probability"]) >= 0.5 else 0
        if prec_label != llm:
            conflicts.append(
                f"the real outcomes of the {precedent.get('n_cases', 0)} closest "
                f"precedents lean {'applicant-wins' if prec_label else 'applicant-loses'}, "
                f"opposite the model's {llm_outcome}"
            )
    clf_p = classifier.get("win_probability") if classifier and classifier.get("available") else None
    if clf_p is not None and abs(float(clf_p) - 0.5) >= CLASSIFIER_NO_LEAN_MARGIN:
        signals += 1
        clf_label = 1 if float(clf_p) >= 0.5 else 0
        if clf_label != llm:
            conflicts.append(
                f"the trained classifier leans {'applicant-wins' if clf_label else 'applicant-loses'}, "
                f"opposite the model's {llm_outcome}"
            )
    return {
        "applicable": signals > 0,
        "agree": (signals > 0 and not conflicts),
        "signals_compared": signals,
        "conflicts": conflicts,
    }


def _cap_confidence(current: str | None, ceiling: str) -> str:
    cur = current if current in _VALID_CONF else "low"
    if _CONF_RANK.get(cur, 0) <= _CONF_RANK[ceiling]:
        return cur
    return ceiling


def _clean(text: str) -> str:
    from textutil import normalize_text

    return normalize_text(text)


def _strip_fences(text: str) -> str:
    t = (text or "").strip()
    if t.startswith("```"):
        t = t.split("```", 2)[1] if "```" in t[3:] else t[3:]
        t = t.removeprefix("json").strip().removesuffix("```").strip()
    return t


def _findings_block(det: dict) -> str:
    lines = []
    co = det.get("citation_outcomes", {})
    if co.get("mismatches"):
        for m in co["mismatches"]:
            lines.append(
                f"- OUTCOME MISMATCH: the draft describes {m['case_name']} as "
                f"{m['described_as']}, but the corpus records it as "
                f"'{m['recorded_outcome']}'. Verify and fix."
            )
    eq = det.get("evidence_quality", {})
    if eq and not eq.get("ok", True):
        lines.append(
            "- WEAK EVIDENCE: no Ratio/Holding segment was retrieved, only "
            f"{eq.get('roles')}. Any firm legal proposition is under-grounded."
        )
    ec = det.get("ensemble_coherence", {})
    if ec.get("conflicts"):
        for c in ec["conflicts"]:
            lines.append(f"- SIGNAL CONFLICT: {c}. The verdict must be hedged accordingly.")
    return "\n".join(lines) if lines else "(no automated red flags)"


def _llm_critique(
    question: str, context_block: str, draft: str, det: dict, writer: str | None = None
) -> Critique:
    if not get_settings().validation_enabled:
        return _pass(ok=False, skipped="check_disabled")
    if not (draft or "").strip():
        return _pass(ok=False, skipped="no_answer")
    user = (
        f"QUESTION:\n{question}\n\n"
        f"RETRIEVED CASES (the only permissible basis):\n{context_block}\n\n"
        f"AUTOMATED LEGAL CHECKS (already run against the corpus metadata):\n"
        f"{_findings_block(det)}\n\n"
        f"DRAFT ANSWER:\n{draft}\n\n"
        "Review the DRAFT now and return the JSON verdict."
    )
    try:
        raw = complete(
            model=get_settings().validator_model,
            system=load_prompt("validator_v1.txt"),
            user=user,
            temperature=0.0,
            json_mode=True,
            max_tokens=1200,
            reasoning_effort="low",
            seed=get_settings().llm_seed,
            avoid=writer,
        )
        data = json.loads(_strip_fences(raw))
        verdict = data.get("verdict")
        if verdict not in ("pass", "revise"):
            log.warning("Validator gave no usable verdict (%r); answer is unverified.", verdict)
            return _pass(ok=False, skipped="check_failed")
        issues = _texts(data.get("issues"))
        conf = data.get("max_confidence")
        if conf not in _VALID_CONF:
            conf = None
        return {
            "verdict": verdict,  # type: ignore[typeddict-item]
            "issues": issues,
            "unsupported_claims": _texts(data.get("unsupported_claims")),
            "max_confidence": conf,
            "feedback": _clean(str(data.get("feedback") or "").strip()),
            "checks": {},
            "ok": True,
            "hard_issues": [],
            "grounding_issues": [],
            "reviewer_issues": list(issues),
            "reviewer_objects": verdict == "revise",
            "unknown_authorities": [],
            "skipped": None,
            "retry_after": None,
        }
    except LLMBusy as e:
        log.warning("Reviewer is busy; answer is unverified: %s", e)
        return _pass(ok=False, skipped="busy", retry_after=e.retry_after)
    except json.JSONDecodeError as e:
        log.warning("Validator invalid JSON; answer is unverified: %s", e)
        return _pass(ok=False, skipped="check_failed")
    except Exception as e:  # noqa: BLE001
        log.warning("Validator call failed; answer is unverified: %s", e)
        return _pass(ok=False, skipped="check_failed")


def review(
    *,
    question: str,
    context_block: str,
    draft: str,
    result: RetrievalResult,
    cited_cases: list[dict] | None = None,
    llm_outcome: str | None = None,
    precedent: dict | None = None,
    classifier: dict | None = None,
    prose: str | None = None,
    user_text: str = "",
    earlier_text: str = "",
    writer: str | None = None,
) -> Critique:
    det = {
        "citation_outcomes": check_citation_outcomes(cited_cases or [], result),
        "evidence_quality": check_evidence_quality(result),
    }
    if llm_outcome is not None:
        det["ensemble_coherence"] = check_ensemble_coherence(llm_outcome, precedent, classifier)

    hard_issues: list[str] = []
    ceiling: str | None = None
    co = det["citation_outcomes"]
    if not co["ok"]:
        for m in co["mismatches"]:
            hard_issues.append(
                f"{m['case_name']} is described as {m['described_as']} but was recorded "
                f"as '{m['recorded_outcome']}'."
            )
    grounding_issues = list(hard_issues)
    unknown = unknown_authorities(
        draft if prose is None else prose,
        "\n".join([context_block, *(f"{c.case_name} {c.citation}" for c in result.chunks), question, user_text]),
        earlier_text,
    )
    if unknown:
        log.warning("Draft names authorities that were not supplied: %s", unknown)
        hard_issues.extend(f"{name} is not among the cases supplied. Remove it." for name in unknown)
    ec = det.get("ensemble_coherence", {})
    if ec.get("conflicts"):
        hard_issues.extend(ec["conflicts"])
        ceiling = "low"
    if not det["evidence_quality"]["ok"]:
        ceiling = _cap_confidence(ceiling or "medium", "medium")

    crit = _llm_critique(question, context_block, draft, det, writer)
    crit["checks"] = det
    crit["hard_issues"] = list(hard_issues)
    crit["grounding_issues"] = grounding_issues
    crit["unknown_authorities"] = unknown

    if hard_issues or crit["reviewer_objects"]:
        reviewer_says = crit["feedback"] or " ".join(crit["reviewer_issues"] + crit["unsupported_claims"])
        crit["issues"] = hard_issues + crit["issues"]
        crit["verdict"] = "revise"
        crit["feedback"] = " ".join([*hard_issues, reviewer_says]).strip() or _DEFAULT_FEEDBACK

    crit["max_confidence"] = ceiling
    return crit


_STATUS_RANK = {"verified": 0, "caution": 1, "unverified": 2}


def no_worse(new: Critique, old: Critique) -> bool:
    return _STATUS_RANK[verification_status(new)["status"]] <= _STATUS_RANK[verification_status(old)["status"]]


def must_withhold(validation: dict) -> bool:
    if validation.get("status") != "unverified":
        return False
    return validation.get("status_reason") == "unknown_authority" or get_settings().validation_fail_closed


def verification_status(c: Critique | None) -> dict:
    if c and c.get("unknown_authorities"):
        return {"status": "unverified", "reason": "unknown_authority", "flagged": []}
    if not c or not c.get("ok"):
        return {"status": "unverified", "reason": (c or {}).get("skipped") or "check_failed", "flagged": []}
    flagged = list(
        dict.fromkeys([*c["grounding_issues"], *c["unsupported_claims"], *c["reviewer_issues"]])
    )
    if flagged or c["reviewer_objects"]:
        return {"status": "caution", "reason": "issues_remain", "flagged": flagged[:5]}
    return {"status": "verified", "reason": None, "flagged": []}


def public_view(c: Critique) -> dict:
    checks = c.get("checks") or {}
    vs = verification_status(c)
    return {
        "validated": True,
        "status": vs["status"],
        "status_reason": vs["reason"],
        "retry_after": c.get("retry_after") if vs["reason"] == "busy" else None,
        "flagged": vs["flagged"],
        "verdict": c["verdict"],
        "revised": False,
        "issue_count": len(c["issues"]),
        "issues": c["issues"][:5],
        "confidence_ceiling": c.get("max_confidence"),
        "checks": {
            "citation_outcomes_ok": (checks.get("citation_outcomes") or {}).get("ok", True),
            "has_decisive_precedent": (checks.get("evidence_quality") or {}).get("ok", True),
            "signals_agree": (checks.get("ensemble_coherence") or {}).get("agree"),
        },
        "critic_ran": c["ok"],
    }
