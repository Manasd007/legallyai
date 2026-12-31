import json
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient

import cache
import doc_analyze
import legal_qa
import llm
import main
import predict
import statute_finder
import test_answer_checks as checks

BIG, SMALL, REVIEWER = "groq/openai/gpt-oss-120b", "groq/openai/gpt-oss-20b", "groq/qwen/qwen3.8-27b"


def limited(wait="20s", kind="tokens per minute (TPM)"):
    return RuntimeError(f"Rate limit reached for model on {kind}: Limit 8000. Please try again in {wait}. Need more?")


class Provider:
    def __init__(self, **replies):
        self.now = 1000.0
        self.calls = []
        self.sleeps = []
        self.replies = {BIG: replies.get("big"), SMALL: replies.get("small"), REVIEWER: replies.get("reviewer")}

    def completion(self, *, model, **kwargs):
        self.calls.append((model, kwargs))
        reply = self.replies[model]
        if isinstance(reply, list):
            reply = reply.pop(0) if len(reply) > 1 else reply[0]
        if isinstance(reply, Exception):
            raise reply
        return {"choices": [{"message": {"content": reply}}]}

    def sleep(self, seconds):
        self.sleeps.append(seconds)
        self.now += seconds

    def models(self):
        return [model for model, _ in self.calls]


class ModelCalls(unittest.TestCase):
    def use(self, **replies):
        provider = Provider(**replies)
        settings = SimpleNamespace(
            fallback_model=SMALL,
            reasoning_model=BIG,
            validator_model=REVIEWER,
            conduit_base_url="",
            groq_api_key="k",
            llm_timeout_seconds=60,
            llm_max_wait_seconds=75,
        )
        clock = SimpleNamespace(monotonic=lambda: provider.now, perf_counter=lambda: provider.now, sleep=provider.sleep)
        llm._blocked.clear()
        self.addCleanup(llm._blocked.clear)
        for p in (
            patch("llm.time", clock),
            patch("llm.get_settings", lambda: settings),
            patch.object(llm.litellm, "completion", provider.completion),
        ):
            p.start()
            self.addCleanup(p.stop)
        token = llm._started.set(None)
        self.addCleanup(llm._started.reset, token)
        return provider

    def ask(self, model=BIG, user="question", **kwargs):
        return llm.complete(**{"max_tokens": 500, **kwargs}, model=model, system=None, user=user, reasoning_effort="low")

    def test_a_full_model_hands_over_without_waiting(self):
        provider = self.use(big=limited(), small="answer")
        self.assertEqual(self.ask(), "answer")
        self.assertEqual((provider.models(), provider.sleeps), ([BIG, SMALL], []))
        self.assertEqual(llm.served_by(), SMALL)

    def test_a_full_model_is_not_asked_again_until_its_time(self):
        provider = self.use(big=[limited(), "from the big model"], small="answer")
        self.ask()
        self.ask()
        self.assertEqual(provider.models(), [BIG, SMALL, SMALL])
        provider.now += 21
        self.assertEqual(self.ask(), "from the big model")

    def test_a_small_request_still_goes_through_after_a_large_one_did_not(self):
        provider = self.use(big=[limited(), "short answer"], small="answer")
        self.ask(user="long " * 500)
        self.assertEqual(self.ask(user="hi"), "short answer")
        self.ask(user="long " * 500)
        self.assertEqual(provider.models(), [BIG, SMALL, BIG, SMALL])

    def test_a_request_limit_stops_small_requests_too(self):
        provider = self.use(big=limited(kind="requests per minute (RPM)"), small="answer")
        self.ask(user="long " * 500)
        self.ask(user="hi")
        self.assertEqual(provider.models(), [BIG, SMALL, SMALL])

    def test_it_waits_as_long_as_the_provider_asks(self):
        provider = self.use(big=[limited("30s"), "answer"], small=limited("40s"), reviewer=limited("50s"))
        self.assertEqual(self.ask(), "answer")
        self.assertEqual(provider.sleeps, [30.5])

    def test_a_daily_limit_is_reported_and_not_waited_for(self):
        full = limited("14m24s", "requests per day (RPD)")
        provider = self.use(big=full, small=full, reviewer=full)
        with self.assertRaises(llm.LLMBusy) as caught:
            self.ask()
        self.assertEqual(provider.sleeps, [])
        self.assertAlmostEqual(caught.exception.retry_after, 864.5, places=1)

    def test_all_steps_of_one_question_share_one_waiting_time(self):
        provider = self.use(big=limited("40s"), small=limited("40s"), reviewer=limited("40s"))
        llm.start_clock()
        with self.assertRaises(llm.LLMBusy):
            self.ask()
        self.assertEqual(provider.sleeps, [40.5])
        with self.assertRaises(llm.LLMBusy):
            self.ask()
        self.assertEqual(provider.sleeps, [40.5])

    def test_the_reviewer_is_never_the_writer(self):
        provider = self.use(big="b", small="s", reviewer=limited())
        self.ask(model=REVIEWER, avoid=SMALL)
        self.assertEqual(provider.models(), [REVIEWER, BIG])
        self.ask(model=REVIEWER, avoid=BIG)
        self.assertEqual(provider.models()[2:], [SMALL])

    def test_the_reviewer_model_gets_its_own_settings(self):
        provider = self.use(big="b", reviewer="r")
        self.ask(max_tokens=1200)
        self.ask(model=REVIEWER, max_tokens=1200)
        sent = [(kw["reasoning_effort"], kw["max_tokens"]) for _, kw in provider.calls]
        self.assertEqual(sent, [("low", 1200), ("none", 900)])

    def test_the_reviewer_model_never_writes_long_answers(self):
        provider = self.use(big=limited("40s"), small=limited("40s"), reviewer="cut short")
        with self.assertRaises(llm.LLMBusy):
            self.ask(max_tokens=2400, max_wait=10)
        self.assertEqual(provider.models(), [BIG, SMALL])
        self.assertEqual(self.ask(), "cut short")

    def test_a_request_that_can_never_fit_is_not_waited_for(self):
        big = RuntimeError("Request too large for model on tokens per minute (TPM): Limit 8000, Requested 9000")
        provider = self.use(big=big, small=big, reviewer=big)
        with self.assertRaises(llm.LLMTooLarge):
            self.ask()
        self.assertEqual(provider.sleeps, [])

    def test_waiting_times_are_read_correctly(self):
        for text, seconds in (("500ms", 0.5), ("9.06s", 9.06), ("14m24s", 864), ("1h2m3.5s", 3723.5), ("2h", 7200)):
            self.assertAlmostEqual(llm._rate_limit_wait(limited(text)), seconds)
        for seconds, words in ((5, "a minute"), (61, "2 minutes"), (864, "15 minutes"), (7200, "2 hours")):
            self.assertEqual(llm.when(seconds), words)


class BusyAnswers(unittest.TestCase):
    def setUp(self):
        cache.clear()
        self.addCleanup(cache.clear)

    def chat(self, drafts, reviews):
        self.writer, self.reviewer = checks.Script(*drafts), checks.Script(*reviews)
        with (
            patch("legal_qa.chat_intake_mod.classify", return_value="case_law"),
            patch("legal_qa.complete", self.writer),
            patch("legal_qa.served_by", return_value=BIG),
            patch("validator.complete", self.reviewer),
            patch("legal_qa.reformulate_mod.reformulate", side_effect=lambda q: q),
            patch("legal_qa.retrieval_mod.retrieve", return_value=checks.found()),
            patch("legal_qa._format_context", return_value=checks.NameCheck.known),
        ):
            return legal_qa.answer("Was I entitled to an inquiry?", [])

    def test_a_second_try_repeats_only_the_check(self):
        draft = f"In {checks.REAL}, an inquiry was required."
        first = self.chat([draft], [llm.LLMBusy("full", 70)])
        self.assertTrue(first["sources_only"])
        self.assertEqual(first["validation"]["status_reason"], "busy")
        self.assertIn("Try again in about 2 minutes", first["answer"])
        self.assertNotIn("inquiry was required", first["answer"])
        second = self.chat([], [checks.PASS])
        self.assertEqual((second["answer"], second["verification_status"]), (draft, "verified"))

    def test_no_model_free_to_write(self):
        reply = self.chat([llm.LLMBusy("full", 7200)], [])
        self.assertTrue(reply["sources_only"])
        self.assertIn("2 hours", reply["answer"])

    def test_assessment_keeps_its_draft_for_the_next_try(self):
        draft = json.dumps({"likely_outcome": "Granted", "confidence": "medium", "reasoning": "An inquiry is required."})

        def run(drafts, reviews):
            with (
                patch("predict.complete", checks.Script(*drafts)),
                patch("predict.served_by", return_value=BIG),
                patch("validator.complete", checks.Script(*reviews)),
                patch("predict._format_context", return_value=checks.NameCheck.known),
            ):
                return predict.predict_validated("q", "q", checks.found())

        _, first = run([draft], [llm.LLMBusy("full", 30)])
        self.assertEqual((first["status"], first["status_reason"]), ("unverified", "busy"))
        prediction, second = run([], [checks.PASS])
        self.assertEqual((prediction["reasoning"], second["status"]), ("An inquiry is required.", "verified"))

    def test_statutes_and_documents_say_busy_instead_of_finding_nothing(self):
        full = checks.Script(*[llm.LLMBusy("full", 30)] * 2)
        with (
            patch("statute_finder.complete", full),
            patch("statute_finder.reformulate_mod.reformulate", side_effect=lambda q: q),
            patch("statute_finder.retrieval_mod.retrieve", return_value=checks.found()),
            self.assertRaises(llm.LLMBusy),
        ):
            statute_finder.find("My cheque bounced")
        with patch("doc_analyze.complete", full), self.assertRaises(llm.LLMBusy):
            doc_analyze.analyze("A sale deed. " * 20)

    def test_a_long_document_is_read_in_part_and_says_so(self):
        seen = []

        def fits_15000(**kwargs):
            seen.append(len(kwargs["user"]))
            if len(kwargs["user"]) > 15000:
                raise llm.LLMTooLarge("too large")
            return json.dumps({"summary": "A sale deed."}) if kwargs.get("json_mode") else "On 4 March."

        text = "The buyer pays the seller. " * 1000
        with patch("doc_analyze.complete", fits_15000):
            analysis = doc_analyze.analyze(text)
            self.assertEqual((analysis["summary"], analysis["truncated"]), ("A sale deed.", True))
            self.assertEqual(len(seen), 3)
            self.assertEqual(doc_analyze.chat({"text": text}, "When does the buyer pay?", []), "On 4 March.")

    def test_the_site_gets_a_plain_message(self):
        main.app.dependency_overrides[main.get_user_id] = lambda: "someone"
        self.addCleanup(main.app.dependency_overrides.clear)
        with patch("main.statute_finder_mod.find", side_effect=llm.LLMBusy("full", 864)):
            res = TestClient(main.app).post("/api/statutes", json={"question": "My cheque bounced"})
        self.assertEqual((res.status_code, res.headers["Retry-After"]), (503, "864"))
        self.assertEqual(
            res.json()["detail"],
            "More is being asked than this service can handle right now. Try again in about 15 minutes.",
        )

    def test_a_scan_is_not_read_again_on_the_next_try(self):
        main.app.dependency_overrides[main.get_user_id] = lambda: "someone"
        self.addCleanup(main.app.dependency_overrides.clear)
        analysis = doc_analyze._fallback(False, False)
        with (
            patch("main.doc_extract_mod.extract_text", return_value=("A sale deed. " * 20, {"ocr": True})) as read,
            patch("main.doc_analyze_mod.analyze", side_effect=[llm.LLMBusy("full", 30), analysis]),
            patch("main.db.record_turn", return_value=None),
        ):
            client = TestClient(main.app)
            codes = [
                client.post("/api/doc/analyze", files={"file": ("deed.pdf", b"scan")}).status_code for _ in range(2)
            ]
        self.assertEqual((codes, read.call_count), ([503, 200], 1))


if __name__ == "__main__":
    unittest.main()
