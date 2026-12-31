import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import legal_qa
from authorities import names_judgment
from retrieval import RetrievalResult, RetrievedChunk
from test_answer_checks import PASS, Script

RAMESH = ("RAMESH KUMAR & ORS. versus THE STATE OF PUNJAB", "[2018] 4 S.C.R. 779")
TAX = ("COMMISSIONER OF INCOME TAX, MUMBAI versus ZENITH MILLS LTD.", "[2019] 2 S.C.R. 15")
BANK = ("PUNJAB NATIONAL BANK versus ASHA DEVI", "[2020] 1 S.C.R. 4")
FOREST = ("T.N. GODAVARMAN THIRUMULPAD versus UNION OF INDIA & ORS.", "[2016] 5 S.C.R. 90")


def found(*cases) -> RetrievalResult:
    chunks = [
        RetrievedChunk(
            case_name=name,
            citation=citation,
            court="Supreme Court of India",
            year=2018,
            outcome="allowed",
            segment_role="Ratio",
            chunk_text="An inquiry is required.",
            similarity_score=0.9 - i / 10,
            chunk_id=f"c{i}:1",
            rerank_score=5.0,
        )
        for i, (name, citation) in enumerate(cases)
    ]
    return RetrievalResult(chunks=chunks, max_similarity=0.9)


class Named(unittest.TestCase):
    def test_names_and_citations_count(self):
        for text, case in (
            ("In Ramesh Kumar v. State of Punjab, notice was required.", RAMESH),
            ("Notice was required ([2018] 4 SCR 779).", RAMESH),
            ("The Ramesh Kumar case turned on notice.", RAMESH),
            ("In Ramesh Kumar, the Court asked for notice.", RAMESH),
            ("In Commissioner of Income Tax v. Zenith Mills, reasons were needed.", TAX),
            ("The Zenith Mills decision needed reasons.", TAX),
            ("In Asha Devi, the Court set the sale aside.", BANK),
            ("Godavarman Thirumulpad concerned forests.", FOREST),
        ):
            self.assertTrue(names_judgment(text, *case), text)

    def test_ordinary_words_do_not_count(self):
        for text, case in (
            ("The law in Punjab asks for notice.", RAMESH),
            ("Kumar was dismissed, and Ramesh was his manager.", RAMESH),
            ("The Commissioner may reopen an income tax return.", TAX),
            ("A borrower of the Punjab National Bank gets notice.", BANK),
            ("Tenants in Tamil Nadu get notice.", FOREST),
            ("See [2018] 4 S.C.R. 77.", RAMESH),
            ("See [2018] 4 S.C.R. 7790.", RAMESH),
            ("", RAMESH),
        ):
            self.assertFalse(names_judgment(text, *case), text)

    def test_a_shared_party_does_not_count(self):
        for text in ("In Mohan Lal v. State of Punjab, bail was refused.", "In Ramesh Kumar v. State of Haryana, bail was refused."):
            self.assertFalse(names_judgment(text, *RAMESH), text)

    def test_missing_details_do_not_break_it(self):
        self.assertFalse(names_judgment("In Ramesh Kumar, notice was required.", None, None))


class Answer(unittest.TestCase):
    def ask(self, draft, review=PASS):
        with (
            patch("legal_qa.complete", Script(draft)),
            patch("validator.complete", Script(review)),
            patch("legal_qa.reformulate_mod.reformulate", side_effect=lambda q: q),
            patch("legal_qa.retrieval_mod.retrieve", return_value=found(RAMESH, TAX, BANK)),
            patch("legal_qa._format_context", return_value="\n".join(f"{n} {c}" for n, c in (RAMESH, TAX, BANK))),
        ):
            out = legal_qa._grounded("Was my dismissal valid?", [])
        return out, [c["referenced"] for c in out["cited_cases"]]

    def test_only_the_named_judgment_is_marked(self):
        self.assertEqual(self.ask("In Ramesh Kumar v. State of Punjab, notice was required.")[1], [True, False, False])

    def test_an_answer_that_names_none_marks_none(self):
        out, marks = self.ask("There isn't a case directly on dismissal in Punjab, by a bank or by an income tax commissioner.")
        self.assertFalse(out["sources_only"])
        self.assertEqual(marks, [False, False, False])

    def test_a_withheld_answer_marks_none(self):
        out, marks = self.ask("In Ramesh Kumar v. State of Punjab, notice was required.", {"issues": []})
        self.assertTrue(out["sources_only"])
        self.assertEqual(marks, [False, False, False])


if __name__ == "__main__":
    unittest.main()
