import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(ROOT / "backend"), str(ROOT / "pipeline")]

import pandas as pd

import check_outcomes
import outcomes
from ensemble import ALLOWED, DISMISSED, MIXED, outcome_bucket

EUREKA = "[2018] 4 S.C.R. 779"


def library(citation, outcome, ending):
    return pd.DataFrame(
        [
            {"id": "a:0", "citation": citation, "outcome": outcome, "chunk_text": "The appeal is allowed, they said."},
            {"id": "a:1", "citation": citation, "outcome": outcome, "chunk_text": ending},
        ]
    )


class Corrections(unittest.TestCase):
    def test_wrong_label_is_replaced_and_others_are_kept(self):
        meta = pd.concat(
            [
                library(EUREKA, "Appeal(s) allowed (Granted)", "Appeals dismissed."),
                library("[2031] 1 S.C.R. 1", "Appeal(s) allowed (Granted)", "Appeal allowed."),
            ]
        )
        fixed = outcomes.correct(meta).groupby("citation")["outcome"].unique()
        self.assertEqual(list(fixed[EUREKA]), ["Dismissed (Dismissed)"])
        self.assertEqual(list(fixed["[2031] 1 S.C.R. 1"]), ["Appeal(s) allowed (Granted)"])

    def test_every_correction_agrees_with_the_line_it_quotes(self):
        for citation, fix in outcomes.fixes().items():
            stated = check_outcomes.stated_result("\n" + fix["ends"])
            self.assertEqual(outcome_bucket(fix["outcome"]), stated, citation)


class StatedResult(unittest.TestCase):
    def test_closing_line_is_read(self):
        for ending, result in (
            ("The appeals fail.\nNidhi Jain\n   Appeals dismissed.", DISMISSED),
            ("Devika Gujral   Appeal partly allowed.\nE", MIXED),
            ("Result of the case: \x07Appeals allowed.\n†Headnotes prepared by: Nidhi Jain", ALLOWED),
            ("Headnotes prepared by: Appeal partly allowed.\nAnkit Gyan", MIXED),
        ):
            self.assertEqual(check_outcomes.stated_result(ending), result, ending)

    def test_unclear_endings_are_left_alone(self):
        for ending in (
            "Result of the case: \x07Appeals partly allowed.\nSpecial Leave Petition dismissed.\n†Headnotes",
            "Appeals allowed and Writ Petition dismissed.",
            "Appeals allowed & matter remitted back to High Court.",
            "Appeals disposed of.",
            "Matter referred to larger bench.",
        ):
            self.assertIsNone(check_outcomes.stated_result(ending), ending)

    def test_a_contradiction_is_reported(self):
        found, read, blank = check_outcomes.problems(
            library("[2031] 1 S.C.R. 1", "Appeal(s) allowed (Granted)", "Nidhi Jain\nAppeal dismissed.")
        )
        self.assertIn('[2031] 1 S.C.R. 1: labelled "Appeal(s) allowed (Granted)", ends "Appeal dismissed."', found)
        self.assertEqual((read, blank), (1, 0))


if __name__ == "__main__":
    unittest.main()
