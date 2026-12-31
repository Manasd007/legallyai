import asyncio
import json
import sys
import unittest
import uuid
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastapi.testclient import TestClient

import cache
import doc_analyze
import doc_store
import main
from config import Settings
from fake_store import Store

SESSION = "22222222-2222-4222-8222-222222222222"
OPEN = Settings(supabase_url="", supabase_jwt_secret="")
LETTER = "The employer dismissed the worker on 3 March without any inquiry. " * 4
ANALYSIS = {"summary": "A dismissal letter", "your_position": "Dismissed without an inquiry"}


class Documents(unittest.TestCase):
    def setUp(self):
        cache.clear()
        doc_store._docs.clear()
        self.user = "user-a"
        self.store = Store()
        self.asked = []
        self.client = TestClient(main.app, raise_server_exceptions=False)
        main.app.dependency_overrides[main.get_user_id] = lambda: self.user
        self.addCleanup(main.app.dependency_overrides.clear)
        self.addCleanup(cache.clear)
        self.addCleanup(doc_store._docs.clear)

        def chat(doc, question, history):
            self.asked.append(doc)
            return "From the document"

        for target, settings in (
            ("main.get_settings", {"return_value": OPEN}),
            ("main.db._client", {"return_value": self.store}),
            ("main.doc_analyze_mod.analyze", {"return_value": ANALYSIS}),
            ("main.doc_analyze_mod.chat", {"side_effect": chat}),
            ("main.doc_analyze_mod.explain_term", {"return_value": "In plain words"}),
        ):
            patcher = patch(target, **settings)
            patcher.start()
            self.addCleanup(patcher.stop)

    def upload(self, text=LETTER, name="letter.txt"):
        reply = self.client.post(
            "/api/doc/analyze", files={"file": (name, text.encode("utf-8"))}, data={"session_id": SESSION}
        )
        self.assertEqual(reply.status_code, 200)
        return reply.json()

    def ask(self, doc_id):
        return self.client.post("/api/doc/chat", json={"doc_id": doc_id, "question": "When?", "session_id": SESSION})

    def test_saving_an_upload_does_not_hold_up_other_requests(self):
        blocked = []
        record = main.db.record_turn

        def watched(**turn):
            try:
                asyncio.get_running_loop()
                blocked.append(True)
            except RuntimeError:
                blocked.append(False)
            return record(**turn)

        with patch("main.db.record_turn", side_effect=watched):
            self.assertTrue(self.upload()["saved"])
        self.assertEqual(blocked, [False])

    def test_a_document_outlives_a_restart(self):
        doc_id = self.upload()["doc_id"]
        doc_store._docs.clear()
        self.assertEqual(self.ask(doc_id).json()["answer"], "From the document")
        self.assertEqual(self.asked[0]["text"].strip(), LETTER.strip())
        self.assertEqual(self.asked[0]["filename"], "letter.txt")
        doc_store._docs.clear()
        self.assertEqual(self.client.post("/api/doc/term", json={"doc_id": doc_id, "term": "inquiry"}).status_code, 200)

    def test_missing_pages_outlive_a_restart(self):
        report = {"total_pages": 5, "pages": []}
        with patch("main.doc_extract_mod.extract_text", return_value=(LETTER, {"page_report": report})), patch(
            "main.doc_extract_mod.missing_pages", return_value=[2, 4]
        ):
            doc_id = self.upload()["doc_id"]
        doc_store._docs.clear()
        self.ask(doc_id)
        self.assertEqual((self.asked[0]["missing_pages"], self.asked[0]["total_pages"]), ([2, 4], 5))

    def test_no_one_else_can_ask_about_it(self):
        doc_id = self.upload()["doc_id"]
        self.user = "user-b"
        self.assertEqual(self.ask(doc_id).status_code, 404)
        doc_store._docs.clear()
        self.assertEqual(self.ask(doc_id).status_code, 404)
        self.assertEqual(self.client.post("/api/doc/term", json={"doc_id": doc_id, "term": "x"}).status_code, 404)
        self.assertEqual(self.asked, [])

    def test_the_whole_text_is_not_sent_with_the_matter(self):
        reply = self.upload()
        self.assertNotIn("document", reply)
        self.assertTrue(reply["document_saved"])
        loaded = self.client.get(f"/api/sessions/{SESSION}")
        self.assertEqual(loaded.status_code, 200)
        self.assertNotIn(LETTER.strip()[:60], json.dumps(loaded.json()))
        self.assertIn('"document_saved": true', json.dumps(loaded.json()))

    def test_characters_the_database_refuses_are_left_out(self):
        kept = main.db.document_for_saving("a\x00b\ud800c", [], 0)
        self.assertEqual(kept["text"], "abc")

    def test_a_matter_saved_without_its_document(self):
        doc_id = self.upload()["doc_id"]
        for message in self.store.rows["messages"].values():
            if message["payload"]:
                del message["payload"]["document"]
        doc_store._docs.clear()
        reply = self.ask(doc_id)
        self.assertEqual(reply.status_code, 404)
        self.assertIn("attach it again", reply.json()["detail"])
        self.assertNotIn("document_saved", json.dumps(self.client.get(f"/api/sessions/{SESSION}").json()))

    def test_unknown_documents_and_a_database_that_is_down(self):
        for doc_id in ("nonsense", uuid.uuid4().hex):
            self.assertEqual(self.ask(doc_id).status_code, 404)
        doc_id = self.upload()["doc_id"]
        doc_store._docs.clear()
        self.store.broken = {"*"}
        self.assertEqual(self.ask(doc_id).status_code, 503)

    def test_a_failed_save_keeps_the_document_for_saving_again(self):
        self.store.broken = {"*"}
        reply = self.upload()
        self.assertEqual((reply["saved"], reply["document_saved"]), (False, False))
        self.store.broken = set()
        self.assertTrue(self.client.post("/api/save", json={"save_id": reply["save_id"]}).json()["saved"])
        doc_store._docs.clear()
        self.assertEqual(self.ask(reply["doc_id"]).status_code, 200)

    def test_a_failed_reading_says_so(self):
        self.assertTrue(doc_analyze._fallback(False, False)["failed"])
        self.assertNotIn("failed", doc_analyze._normalize({}, False, False))


if __name__ == "__main__":
    unittest.main()
