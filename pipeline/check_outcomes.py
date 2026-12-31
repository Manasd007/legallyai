from __future__ import annotations

import re
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from ensemble import ALLOWED, DISMISSED, MIXED, outcome_bucket  # noqa: E402
from outcomes import correct, fixes  # noqa: E402

META = ROOT / "data" / "index" / "corpus_meta.parquet"
TAIL_CHARS = 1500

_KIND = r"(?:appeals?|petitions?|applications?|slps?|suits?|matters?|cases?)"
_BEFORE = (
    r"(?:(?:civil|criminal|special leave|writ|review|transfer|contempt|curative|cross|leave|connected|other"
    r"|original|and|the|all|both)[ \t]+){0,5}"
)
_RESULT = r"(?:partly[ -]allowed|partially allowed|allowed in part|allowed|dismissed|disposed)"
_CLOSING = re.compile(
    rf"(?im)(?:^|:|[a-z]\s{{2,}}|\n)\s*({_BEFORE}{_KIND}\s+{_RESULT}\b[^\n]{{0,60}})$"
)
_RESULTS = re.compile(_RESULT, re.I)
_SUMMARY = re.compile(r"Result of the case:(.{0,200}?)(?:†|Headnotes|$)", re.S)
_SENT_BACK = re.compile(r"remit|remand", re.I)


def _tail(text: str) -> str:
    return re.sub(r"[\x00-\x08]", "", text[-TAIL_CHARS:])


def closing_lines(text: str) -> list[str]:
    return [" ".join(line.split()) for line in _CLOSING.findall(_tail(text))]


def _bucket(result: str) -> str | None:
    result = result.lower()
    if "part" in result:
        return MIXED
    if "dismiss" in result:
        return DISMISSED
    return ALLOWED if "allow" in result else None


def stated_result(text: str) -> str | None:
    lines = closing_lines(text) + _SUMMARY.findall(_tail(text))
    if any(_SENT_BACK.search(line) for line in lines):
        return None
    stated = {_bucket(result) for line in lines for result in _RESULTS.findall(line)}
    return stated.pop() if len(stated) == 1 else None


def judgments(meta: pd.DataFrame) -> pd.DataFrame:
    order = meta["id"].str.rsplit(":", n=1).str[1].astype(int)
    grouped = meta.assign(order=order).sort_values("order").groupby("citation", sort=False)
    return grouped.agg(outcome=("outcome", "first"), text=("chunk_text", "\n\n".join)).reset_index()


def problems(meta: pd.DataFrame) -> tuple[list[str], int, int]:
    found, read, blank = [], 0, 0
    cases = judgments(meta)
    for case in cases.itertuples():
        stated = stated_result(case.text)
        if stated is None:
            continue
        read += 1
        label = outcome_bucket(case.outcome)
        if label is None:
            blank += 1
        elif label != stated:
            found.append(f'{case.citation}: labelled "{case.outcome}", ends "{closing_lines(case.text)[-1]}"')
    texts = dict(zip(cases["citation"], cases["text"]))
    for citation, fix in fixes().items():
        if citation not in texts:
            found.append(f"{citation}: corrected, but not in the library")
        elif fix["ends"] not in closing_lines(texts[citation]):
            found.append(f'{citation}: corrected, but does not end "{fix["ends"]}"')
    return found, read, blank


def main() -> None:
    found, read, blank = problems(correct(pd.read_parquet(META)))
    print(f"{read} judgments state one clear result; {blank} of them have no usable label")
    if found:
        raise SystemExit("\n".join(["These labels need checking against the judgment:", *found]))
    print("No label contradicts its judgment")


if __name__ == "__main__":
    main()
