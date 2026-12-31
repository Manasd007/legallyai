import json
import re
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

import check_outcomes  # noqa: E402
from ensemble import outcome_bucket  # noqa: E402
from outcomes import correct  # noqa: E402

KINDS = {"allowed": 0, "dismissed": 1, "mixed": 2}
META = ROOT / "data" / "index" / "corpus_meta.parquet"
OUT = ROOT / "frontend" / "public" / "shelf.json"


def main() -> None:
    check_outcomes.main()
    meta = correct(pd.read_parquet(META, columns=["id", "case_name", "citation", "year", "outcome"]))
    cases = meta.drop_duplicates(["case_name", "citation"])
    rows = []
    for case in cases.itertuples():
        *_, volume, first, last = (int(n) for n in re.findall(r"\d+", case.id.split(":")[0]))
        name = re.sub(r"\s+", " ", case.case_name).strip().replace(" versus ", " v. ")
        kind = KINDS.get(outcome_bucket(str(case.outcome)), 3)
        rows.append((int(case.year), volume, first, [name, case.citation, max(1, last - first + 1), kind]))
    rows.sort(key=lambda row: row[:3])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps([row[3] for row in rows], ensure_ascii=False, separators=(",", ":")), encoding="utf8")
    print(f"{len(rows)} judgments, {sum(row[3][2] for row in rows)} pages -> {OUT}")


if __name__ == "__main__":
    main()
