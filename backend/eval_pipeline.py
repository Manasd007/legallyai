from __future__ import annotations

import argparse
import collections
import os
import random
import re

os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")

import ensemble as ensemble_mod
import retrieval as retrieval_mod
from config import get_settings

_QUERY_ROLES = ("Facts", "Issues", "Body", "Arguments")
_LINK_QUERY_ROLES = ("Facts", "Issues")

_CITATION_MARK = re.compile(
    r"S\.?\s?C\.?\s?R\b|\bSCC\b|\bAIR\b|\bSCALE\b|\bv\.|\bvs\b|\bversus\b|\(supra\)",
    re.I,
)
_SCR_CITE = re.compile(r"[\[\(](\d{4})[\]\)]\s*\(?(\d+)\)?\s*S\.?\s?C\.?\s?R\.?\s*(\d+)")
_VS = re.compile(r"\b(?:v|vs|versus)\b\.?", re.I)
_YEAR = re.compile(r"\b(19\d{2}|20\d{2})\b")
_PARTY_NOISE = {"anr", "ors", "others", "another", "etc", "m", "s"}
_GENERIC_FIRST = {
    "state", "union", "government", "govt", "commissioner", "central", "directorate",
    "registrar", "chief", "secretary", "district", "municipal", "new", "india",
}


def _prefix(chunk_id: str) -> str:
    return chunk_id.rsplit(":", 1)[0] if ":" in chunk_id else chunk_id


def _words(s: str) -> list[str]:
    s = re.sub(r"\(.*?\)", " ", s)
    return [w for w in re.sub(r"[^a-z ]", " ", s.lower()).split() if w not in _PARTY_NOISE]


def _scr_key(citation: str) -> tuple[str, str, str] | None:
    m = re.search(r"(\d{4})\D+?(\d+)\s*S\.?\s?C\.?\s?R\.?\s*(\d+)", str(citation))
    return m.groups() if m else None


def _cases(meta) -> dict[str, dict]:
    cases: dict[str, dict] = {}
    for i, cid in enumerate(meta["id"].astype(str).tolist()):
        p = _prefix(cid)
        if p not in cases:
            row = meta.iloc[i]
            cases[p] = {
                "rows": [],
                "name": str(row.get("case_name", "")),
                "citation": str(row.get("citation", "")),
                "year": int(row["year"]) if str(row.get("year", "")).isdigit() else None,
                "outcome": str(row.get("outcome", "")),
            }
        cases[p]["rows"].append(i)
    return cases


def citation_links(meta, cases: dict[str, dict] | None = None, with_evidence: bool = False):
    cases = cases or _cases(meta)
    text = {p: " ".join(str(meta.iloc[r].get("chunk_text", "")) for r in c["rows"]) for p, c in cases.items()}
    by_scr = {k: p for p, c in cases.items() if (k := _scr_key(c["citation"]))}

    by_resp: dict[tuple, list] = collections.defaultdict(list)
    for p, c in cases.items():
        parts = re.split(r"\s+versus\s+", c["name"], maxsplit=1, flags=re.I)
        if len(parts) != 2:
            continue
        aw, bw = _words(parts[0]), _words(parts[1])
        if len(aw) < 2 or not bw:
            continue
        generic = aw[0] in _GENERIC_FIRST or aw[:2] == ["the", "state"]
        need_b = 3 if generic else 2
        if len(bw) < need_b:
            continue
        by_resp[tuple(bw[:2])].append((p, aw[:4], bw[:need_b]))
    name_count = collections.Counter(
        (tuple(aw), tuple(bw)) for lst in by_resp.values() for _, aw, bw in lst
    )

    def older(tgt: str, src: str) -> bool:
        ty, sy = cases[tgt]["year"], cases[src]["year"]
        return ty is not None and sy is not None and ty <= sy

    links: dict[str, set] = collections.defaultdict(set)
    evidence: list[tuple[str, str, str]] = []
    for src, t in text.items():
        own = _scr_key(cases[src]["citation"])
        for m in _SCR_CITE.finditer(t):
            if "REPORTS" in t[max(0, m.start() - 30): m.start()].upper():
                continue
            if own and m.groups()[:2] == own[:2]:
                continue
            tgt = by_scr.get(m.groups())
            if tgt and tgt != src and older(tgt, src) and tgt not in links[src]:
                links[src].add(tgt)
                evidence.append((src, tgt, t[max(0, m.start() - 60): m.end() + 20]))
        for m in _VS.finditer(t):
            after = _words(t[m.end(): m.end() + 80])
            cands = by_resp.get(tuple(after[:2]))
            if not cands:
                continue
            before = _words(t[max(0, m.start() - 120): m.start()])
            hits = [
                p for p, aw, bw in cands
                if p != src and after[: len(bw)] == bw and before[-len(aw):] == aw and older(p, src)
            ]
            if not hits:
                continue
            years = {int(y) for y in _YEAR.findall(t[m.end(): m.end() + 90])}
            if years:
                hits = [p for p in hits if any(abs(cases[p]["year"] - y) <= 1 for y in years)]
            else:
                hits = [
                    p for p, aw, bw in cands
                    if p in hits and name_count[(tuple(aw), tuple(bw))] == 1
                ]
            if len(hits) == 1 and hits[0] not in links[src]:
                links[src].add(hits[0])
                evidence.append((src, hits[0], t[max(0, m.start() - 60): m.end() + 90]))
    links = {k: v for k, v in links.items() if v}
    return (links, evidence) if with_evidence else links


def build_link_gold(meta, cases: dict, links: dict, n: int | None, seed: int = 13) -> list[dict]:
    gold = []
    for src, cited in links.items():
        rows = [
            r for r in cases[src]["rows"]
            if str(meta.iloc[r].get("segment_role", "")) in _LINK_QUERY_ROLES
        ]
        clean = []
        for r in rows:
            t = " ".join(str(meta.iloc[r].get("chunk_text", "")).split())
            if len(t) >= 200 and not _CITATION_MARK.search(t):
                clean.append(t)
        if not clean:
            continue
        gold.append({"query": max(clean, key=len)[:1500], "source": src, "relevant": set(cited)})
    random.Random(seed).shuffle(gold)
    return gold if not n else gold[:n]


def build_outcome_gold(meta, n: int, seed: int = 13) -> list[dict]:
    by_case: dict[str, list[int]] = {}
    for i, cid in enumerate(meta["id"].astype(str).tolist()):
        by_case.setdefault(_prefix(cid), []).append(i)

    gold = []
    for prefix, rows in by_case.items():
        if len(rows) < 2:
            continue
        label = ensemble_mod.outcome_to_label(str(meta.iloc[rows[0]].get("outcome", "")))
        if label is None:
            continue
        cand = [r for r in rows if str(meta.iloc[r].get("segment_role", "")) in _QUERY_ROLES] or rows
        qrow = max(cand, key=lambda r: len(str(meta.iloc[r].get("chunk_text", ""))))
        text = str(meta.iloc[qrow].get("chunk_text", "")).strip()
        if len(text) < 120:
            continue
        gold.append({"query": text[:1500], "target": prefix, "label": label, "qrow": qrow})

    random.Random(seed).shuffle(gold)
    return gold[:n]


def _set_variant(mode: str, rerank: bool) -> None:
    s = get_settings()
    s.retrieval_mode = mode
    s.rerank_enabled = rerank
    retrieval_mod.rerank._load.cache_clear()


def _ranked_cases(query: str, exclude: str, k: int, pool: int) -> list[str]:
    res = retrieval_mod.retrieve(query, query, top_k=pool)
    out: list[str] = []
    for c in res.chunks:
        p = _prefix(c.chunk_id)
        if p != exclude and p not in out:
            out.append(p)
        if len(out) >= k:
            break
    return out


def eval_retrieval(gold: list[dict], variants: dict[str, tuple[str, bool]], k: int = 10, pool: int = 40) -> dict:
    n_rel = sum(len(g["relevant"]) for g in gold)
    print(
        f"\n=== Retrieval: cited-precedent search ({len(gold)} queries, {n_rel} citation links; "
        f"the query's own judgment excluded) ==="
    )
    print("  Hit@k = a cited judgment in the top k; Recall@10 = share of cited judgments found; MRR@10")
    results = {}
    for name, (mode, rr) in variants.items():
        _set_variant(mode, rr)
        hit5 = hit10 = 0
        rec = mrr = 0.0
        for g in gold:
            ranked = _ranked_cases(g["query"], g["source"], k, pool)
            ranks = [i for i, p in enumerate(ranked) if p in g["relevant"]]
            if ranks:
                hit5 += ranks[0] < 5
                hit10 += 1
                mrr += 1.0 / (ranks[0] + 1)
            rec += len(ranks) / len(g["relevant"])
        nq = len(gold)
        results[name] = {"hit5": hit5 / nq, "hit10": hit10 / nq, "recall10": rec / nq, "mrr10": mrr / nq}
        r = results[name]
        print(
            f"  {name:16} Hit@5={r['hit5']:.3f}  Hit@10={r['hit10']:.3f}  "
            f"Recall@10={r['recall10']:.3f}  MRR@10={r['mrr10']:.3f}"
        )
    return results


def eval_outcome(meta, gold: list[dict], top_k: int = 15, keep: int = 5) -> None:
    _set_variant("hybrid", True)
    applicable = 0
    cm = {0: {0: 0, 1: 0}, 1: {0: 0, 1: 0}}
    for g in gold:
        res = retrieval_mod.retrieve(g["query"], g["query"], top_k=top_k)
        res.chunks = [c for c in res.chunks if _prefix(c.chunk_id) != g["target"]][:keep]
        vote = ensemble_mod.precedent_vote(res)
        if vote.get("win_probability") is None:
            continue
        applicable += 1
        pred = 1 if vote["win_probability"] >= 0.5 else 0
        cm[g["label"]][pred] += 1

    print("\n=== Outcome prediction (leave-one-case-out, precedent vote) ===")
    if not applicable:
        print("  no scorable cases")
        return
    tp, fn = cm[1][1], cm[1][0]
    tn, fp = cm[0][0], cm[0][1]
    acc = (tp + tn) / applicable
    pos, neg = tp + fn, tn + fp
    baseline = max(pos, neg) / applicable
    rec_win = tp / pos if pos else 0.0
    rec_lose = tn / neg if neg else 0.0
    bal_acc = (rec_win + rec_lose) / 2
    print(f"  cases scored: {applicable}/{len(gold)}  (won={pos}, lost={neg})")
    print(f"  confusion  won->won={tp} won->lost={fn} | lost->lost={tn} lost->won={fp}")
    print(f"  accuracy={acc:.3f}  (majority-class baseline={baseline:.3f})")
    print(f"  recall  won={rec_win:.3f}  lost={rec_lose:.3f}  |  balanced-acc={bal_acc:.3f}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--n", type=int, default=40, help="cases sampled for the outcome eval")
    ap.add_argument("--n-retrieval", type=int, default=200, help="queries for the retrieval eval (0 = all)")
    ap.add_argument("--audit", type=int, default=0, help="print N random citation links to spot-check")
    ap.add_argument("--skip-outcome", action="store_true")
    ap.add_argument("--only-outcome", action="store_true", help="skip the retrieval comparison")
    args = ap.parse_args()

    _, meta = retrieval_mod._load_index()
    retrieval_mod.lexical._build()

    if not args.only_outcome:
        cases = _cases(meta)
        links, evidence = citation_links(meta, cases, with_evidence=True)
        print(
            f"Citation links: {sum(map(len, links.values()))} between corpus judgments "
            f"({len(links)} of {len(cases)} judgments cite at least one other)"
        )
        if args.audit:
            for src, tgt, snip in random.Random(7).sample(evidence, min(args.audit, len(evidence))):
                print(f"  - {cases[src]['name'][:50]}  ->  {cases[tgt]['name'][:60]}")
                print(f"      ...{' '.join(snip.split())}")
        gold = build_link_gold(meta, cases, links, args.n_retrieval or None)
        eval_retrieval(gold, {
            "dense-only": ("dense", False),
            "hybrid": ("hybrid", False),
            "hybrid+rerank": ("hybrid", True),
        })

    if not args.skip_outcome:
        ogold = build_outcome_gold(meta, args.n)
        print(f"\nOutcome gold set: {len(ogold)} decided cases "
              f"({sum(g['label'] for g in ogold)} won / {sum(1 for g in ogold if g['label'] == 0)} lost)")
        eval_outcome(meta, ogold)


if __name__ == "__main__":
    main()
