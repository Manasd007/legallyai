import sys
import time
import unittest
import uuid
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastapi.testclient import TestClient

import cache
import doc_store
import main
from config import Settings
from fake_store import Store

ONE = "33333333-3333-4333-8333-333333333333"
TWO = "44444444-4444-4444-8444-444444444444"
OPEN = Settings(supabase_url="", supabase_jwt_secret="")
LETTER = b"The employer dismissed the worker on 3 March without any inquiry. " * 4


class Matters(unittest.TestCase):
    def setUp(self):
        cache.clear()
        doc_store._docs.clear()
        self.user = "user-a"
        self.store = Store()
        self.during = lambda: None
        self.client = TestClient(main.app, raise_server_exceptions=False)
        main.app.dependency_overrides[main.get_user_id] = lambda: self.user
        self.addCleanup(main.app.dependency_overrides.clear)
        self.addCleanup(cache.clear)
        self.addCleanup(doc_store._docs.clear)

        def answer(question, history):
            self.during()
            return {"answer": "An answer", "mode": "case_law"}

        def predict(question, party_role=None):
            self.during()
            return {"category": "legal", "situation_summary": "A summary"}, {}

        for target, settings in (
            ("main.get_settings", {"return_value": OPEN}),
            ("main.db._client", {"return_value": self.store}),
            ("main.db._smart_title", {"side_effect": lambda text: text}),
            ("main.legal_qa_mod.answer", {"side_effect": answer}),
            ("main.router_mod.classify", {"return_value": {"category": "legal", "topic": None}}),
            ("main.compute_legal_prediction", {"side_effect": predict}),
            ("main.doc_analyze_mod.analyze", {"return_value": {"summary": "A letter"}}),
        ):
            patcher = patch(target, **settings)
            patcher.start()
            self.addCleanup(patcher.stop)

    def post(self, path, question, session_id=ONE):
        reply = self.client.post(f"/api/{path}", json={"question": question, "session_id": session_id})
        self.assertEqual(reply.status_code, 200)
        return reply.json()

    def fill(self, session_id=ONE):
        self.post("chat", f"Asked in {session_id}", session_id)
        self.post("query", f"Facts of {session_id}", session_id)
        files = {"file": ("letter.txt", LETTER)}
        return self.client.post("/api/doc/analyze", files=files, data={"session_id": session_id}).json()["doc_id"]

    def rename(self, title, session_id=ONE):
        return self.client.patch(f"/api/sessions/{session_id}", json={"title": title})

    def delete(self, session_id=ONE):
        return self.client.delete(f"/api/sessions/{session_id}")

    def titles(self):
        return {s["session_id"]: s["title"] for s in self.client.get("/api/sessions").json()["sessions"]}

    def rows(self, table):
        return list(self.store.rows.get(table, {}).values())

    def test_a_new_name(self):
        self.fill()
        self.fill(TWO)
        self.assertEqual(self.rename("  My   landlord\n case ").json(), {"title": "My landlord case"})
        self.assertEqual(self.titles(), {ONE: "My landlord case", TWO: f"Asked in {TWO}"})
        self.assertEqual(self.client.get(f"/api/sessions/{ONE}").json()["title"], "My landlord case")
        self.post("chat", "More", ONE)
        self.assertEqual(self.titles()[ONE], "My landlord case")

    def test_names_that_are_refused(self):
        self.fill()
        for title in ("", "   ", "a" * 121):
            self.assertEqual(self.rename(title).status_code, 400)
        self.assertEqual(self.titles()[ONE], f"Asked in {ONE}")

    def test_deleting_removes_everything_in_it_and_nothing_else(self):
        self.fill()
        self.fill(TWO)
        before = {table: len(self.rows(table)) for table in ("conversations", "messages", "cases")}
        self.assertEqual(before["cases"], 2)
        self.assertEqual(self.delete().json(), {"deleted": True})
        for table, count in before.items():
            self.assertEqual(len(self.rows(table)), count // 2, table)
        self.assertNotIn(ONE, repr(self.store.rows["messages"]) + repr(self.store.rows["cases"]))
        self.assertEqual(self.client.get(f"/api/sessions/{ONE}").status_code, 404)
        self.assertEqual(list(self.titles()), [TWO])

    def test_a_deleted_document_is_forgotten(self):
        doc_id, other = self.fill(), self.fill(TWO)
        self.delete()
        self.assertEqual(list(doc_store._docs), [other])
        reply = self.client.post("/api/doc/term", json={"doc_id": doc_id, "term": "inquiry"})
        self.assertEqual(reply.status_code, 404)

    def test_other_people_cannot_rename_or_delete(self):
        self.fill()
        self.user = "user-b"
        self.assertEqual((self.rename("Mine now").status_code, self.delete().status_code), (404, 404))
        self.user = "user-a"
        self.assertEqual(self.titles(), {ONE: f"Asked in {ONE}"})
        self.assertEqual(len(doc_store._docs), 1)

    def test_unknown_matters(self):
        for wanted in ("nonsense", str(uuid.uuid4())):
            self.assertEqual((self.rename("Name", wanted).status_code, self.delete(wanted).status_code), (404, 404))

    def test_an_older_matter_without_a_session(self):
        self.post("chat", "An old one")
        row = self.rows("conversations")[0]
        row["session_id"] = None
        self.assertEqual(self.rename("Renamed", row["id"]).status_code, 200)
        self.assertEqual(self.titles(), {row["id"]: "Renamed"})
        self.assertEqual(self.delete(row["id"]).status_code, 200)
        self.assertEqual((self.rows("conversations"), self.rows("messages")), ([], []))

    def test_an_answer_that_arrives_late_does_not_bring_it_back(self):
        for path in ("chat", "query"):
            time.sleep(0.05)
            self.fill()
            self.during = self.delete
            reply = self.post(path, "Still being written")
            self.during = lambda: None
            self.assertTrue(reply["saved"])
            self.assertEqual((self.rows("conversations"), self.rows("messages"), self.rows("cases")), ([], [], []))

    def test_asking_again_after_deleting_starts_afresh(self):
        self.fill()
        self.delete()
        time.sleep(0.05)
        self.post("chat", "Something new")
        self.assertEqual(self.titles(), {ONE: "Something new"})

    def test_unsaved_work_of_a_deleted_matter_stays_gone(self):
        self.fill()
        self.store.broken = {("messages", "upsert")}
        save_id = self.post("chat", "Not saved")["save_id"]
        self.store.broken = set()
        self.delete()
        self.assertEqual(self.client.post("/api/save", json={"save_id": save_id}).status_code, 200)
        self.assertEqual(self.rows("messages"), [])

    def test_a_failed_save_leaves_no_hidden_copy_of_the_facts(self):
        self.store.broken = {("messages", "upsert")}
        reply = self.post("query", "Private facts")
        self.assertEqual((reply["saved"], self.rows("cases")), (False, []))
        self.store.broken = set()
        self.assertTrue(self.client.post("/api/save", json={"save_id": reply["save_id"]}).json()["saved"])
        self.assertEqual(len(self.rows("messages")), 2)

    def test_a_failed_delete_says_so_and_can_be_repeated(self):
        self.fill()
        self.store.broken = {("conversations", "delete")}
        self.assertEqual(self.delete().status_code, 503)
        self.assertEqual(list(self.titles()), [ONE])
        self.store.broken = set()
        self.assertEqual(self.delete().status_code, 200)
        self.assertEqual(self.titles(), {})


if __name__ == "__main__":
    unittest.main()
