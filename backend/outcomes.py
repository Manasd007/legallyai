from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

FIXES_FILE = Path(__file__).with_name("outcome_fixes.json")


@lru_cache
def fixes() -> dict[str, dict[str, str]]:
    return json.loads(FIXES_FILE.read_text(encoding="utf-8"))


def correct(meta):
    right = meta["citation"].map({citation: fix["outcome"] for citation, fix in fixes().items()})
    meta["outcome"] = right.fillna(meta["outcome"])
    return meta
