import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import legal_qa
import predict
import validator
from authorities import unknown_authorities
from retrieval import RetrievalResult, RetrievedChunk

REAL = "Ramesh Kumar v. State of Punjab [2018] 4 S.C.R. 779"
INVENTED = "Sharma v. Fictional Mills [2031] 99 S.C.R. 1"
PASS = {"verdict": "pass", "issues": [], "unsupported_claims": [], "feedback": ""}
OBJECTS = {
    "verdict": "revise",
    "issues": ["rests on a weak analogy"],
    "unsupported_claims": [],
    "feedback": "Qualify the analogy.",
}


def found() -> RetrievalResult:
    chunk = RetrievedChunk(
        case_name="RAMESH KUMAR & ORS. versus THE STATE OF PUNJAB",
        citation="[2018] 4 S.C.R. 779",
        court="Supreme Court of India",
        year=2018,
        outcome="allowed",
        segment_role="Ratio",
        chunk_text="An inquiry is required. See Maneka Gandhi vs. Union of India, AIR 1978 SC 597.",
        similarity_score=0.9,
        chunk_id="c1:1",
        rerank_score=5.0,
    )
    return RetrievalResult(chunks=[chunk], max_similarity=0.9)


class Script:
    def __init__(self, *replies):
        self.replies = list(replies)
        self.prompts = []

    def __call__(self, **kwargs):
        self.prompts.append(kwargs["user"])
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply if isinstance(reply, str) else json.dumps(reply)


class NameCheck(unittest.TestCase):
    known = "RAMESH KUMAR & ORS. versus THE STATE OF PUNJAB [2018] 4 S.C.R. 779\n" + found().chunks[0].chunk_text

    def test_supplied_names_pass(self):
        for text in (
            f"In {REAL}, the appeal was allowed.",
            "However, Ramesh Kumar v. State of Punjab turned on notice.",
            "Kumar vs. State of Punjab's holding applies.",
            "Maneka Gandhi v. Union of India, AIR 1978 SC 597, requires fairness.",
            "This is a dispute of employer versus employee.",
        ):
            self.assertEqual(unknown_authorities(text, self.known), [], text)

    def test_invented_names_and_citations_are_caught(self):
        self.assertEqual(
            unknown_authorities(f"As held in {INVENTED}, it fails.", self.known),
            ["Sharma v. Fictional Mills", "[2031] 99 S.C.R. 1"],
        )
        self.assertTrue(unknown_authorities("See Ramesh Kumar v. State of Haryana.", self.known))
        self.assertTrue(unknown_authorities("See [2018] 4 S.C.R. 77.", self.known))

    def test_earlier_answer_counts_only_if_in_the_library(self):
        library = ([(["asha"], ["verma"])], frozenset())
        with patch("authorities._library", return_value=library):
            self.assertEqual(unknown_authorities("Asha v. Verma", self.known, "Asha v. Verma"), [])
            self.assertTrue(unknown_authorities(INVENTED, self.known, INVENTED))


class Verdict(unittest.TestCase):
    def review(self, reply, draft="An inquiry is required."):
        with patch("validator.complete", Script(reply)):
            return validator.review(question="q", context_block=NameCheck.known, draft=draft, result=found())

    def test_objection_is_not_a_pass(self):
        crit = self.review(OBJECTS)
        self.assertEqual(crit["verdict"], "revise")
        view = validator.public_view(crit)
        self.assertEqual((view["status"], view["flagged"]), ("caution", ["rests on a weak analogy"]))

    def test_missing_verdict_is_unverified(self):
        for reply in ({"issues": []}, {**PASS, "verdict": "fine"}, []):
            self.assertEqual(validator.public_view(self.review(reply))["status"], "unverified")

    def test_clean_pass_is_verified(self):
        self.assertEqual(validator.public_view(self.review(PASS))["status"], "verified")
        self.assertEqual(validator.public_view(self.review({**PASS, "issues": ["None"]}))["status"], "verified")

    def test_invented_case_is_withheld_whatever_the_reviewer_says(self):
        view = validator.public_view(self.review(PASS, f"See {INVENTED}."))
        self.assertEqual((view["status"], view["status_reason"]), ("unverified", "unknown_authority"))
        self.assertTrue(validator.must_withhold(view))


class Research(unittest.TestCase):
    def ask(self, drafts, reviews):
        self.writer, self.reviewer = Script(*drafts), Script(*reviews)
        with (
            patch("legal_qa.complete", self.writer),
            patch("validator.complete", self.reviewer),
            patch("legal_qa.reformulate_mod.reformulate", side_effect=lambda q: q),
            patch("legal_qa.retrieval_mod.retrieve", return_value=found()),
            patch("legal_qa._format_context", return_value=NameCheck.known),
        ):
            return legal_qa._grounded("Was my dismissal valid?", [])

    def test_rewrite_removes_the_invented_case(self):
        out = self.ask([f"See {INVENTED}.", f"See {REAL}."], [OBJECTS, PASS])
        self.assertEqual((out["verification_status"], out["answer"]), ("verified", f"See {REAL}."))
        self.assertTrue(out["validation"]["revised"])
        self.assertIn("Sharma v. Fictional Mills", self.writer.prompts[1])

    def test_answer_is_held_back_if_the_name_survives(self):
        out = self.ask([f"See {INVENTED}.", f"Again {INVENTED}."], [OBJECTS, PASS])
        self.assertTrue(out["sources_only"])
        self.assertNotIn("Fictional", out["answer"])

    def test_remaining_objection_is_shown_as_partly_checked(self):
        out = self.ask([f"See {REAL}.", f"See {REAL} again."], [OBJECTS, OBJECTS])
        self.assertEqual(out["verification_status"], "caution")
        self.assertEqual(out["validation"]["flagged"], ["rests on a weak analogy"])

    def test_first_draft_is_kept_if_the_second_review_cannot_run(self):
        out = self.ask([f"See {REAL}.", "Changed."], [OBJECTS, RuntimeError("rate limit")])
        self.assertEqual((out["verification_status"], out["answer"]), ("caution", f"See {REAL}."))


class Assessment(unittest.TestCase):
    def draft(self, reasoning):
        return {
            "situation_summary": "A dismissal.",
            "likely_outcome": "Granted",
            "confidence": "medium",
            "reasoning": reasoning,
            "cited_cases": [
                {"case_name": "Ramesh Kumar v. State of Punjab", "citation": "[2018] 4 S.C.R. 779", "relevance": "Allowed."}
            ],
        }

    def run_it(self, drafts, reviews):
        with (
            patch("predict.complete", Script(*map(self.draft, drafts))),
            patch("validator.complete", Script(*reviews)),
            patch("predict._format_context", return_value=NameCheck.known),
        ):
            return predict.predict_validated("q", "q", found())

    def test_invented_case_in_the_reasoning(self):
        prediction, view = self.run_it([f"See {INVENTED}.", f"See {REAL}."], [OBJECTS, PASS])
        self.assertEqual((view["status"], prediction["reasoning"]), ("verified", f"See {REAL}."))
        _, view = self.run_it([f"See {INVENTED}."] * 2, [PASS, PASS])
        self.assertTrue(validator.must_withhold(view))


if __name__ == "__main__":
    unittest.main()
