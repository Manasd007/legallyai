import sys
import unittest
import uuid
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from fastapi.testclient import TestClient

import cache
import main
from config import Settings
from fake_store import Store

SESSION = "11111111-1111-4111-8111-111111111111"
OPEN = Settings(supabase_url="", supabase_jwt_secret="")


class Saving(unittest.TestCase):
    def setUp(self):
        cache.clear()
        self.user = "user-a"
        self.store = Store()
        self.client = TestClient(main.app, raise_server_exceptions=False)
        main.app.dependency_overrides[main.get_user_id] = lambda: self.user
        self.addCleanup(main.app.dependency_overrides.clear)
        self.addCleanup(cache.clear)
        for target, value in (
            ("main.get_settings", OPEN),
            ("main.db._client", self.store),
            ("main.legal_qa_mod.answer", {"answer": "An answer", "mode": "case_law"}),
        ):
            patcher = patch(target, return_value=value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def ask(self, question="May he keep the deposit?", conversation_id=None):
        body = {"question": question, "session_id": SESSION, "conversation_id": conversation_id}
        reply = self.client.post("/api/chat", json=body)
        self.assertEqual((reply.status_code, reply.json()["answer"]), (200, "An answer"))
        return reply.json()

    def save(self, save_id):
        return self.client.post("/api/save", json={"save_id": save_id}).json()

    def messages(self):
        return [(m["role"], m["content"]) for m in self.store.rows.get("messages", {}).values()]

    def test_a_saved_answer(self):
        reply = self.ask()
        self.assertTrue(reply["saved"])
        self.assertNotIn("save_id", reply)
        self.assertEqual(self.messages(), [("user", "May he keep the deposit?"), ("assistant", "An answer")])
        self.assertEqual(self.client.get("/api/sessions").json()["sessions"][0]["session_id"], SESSION)
        self.assertEqual(len(self.client.get(f"/api/sessions/{SESSION}").json()["conversations"][0]["messages"]), 2)

    def test_a_failed_save_is_reported_and_can_be_repeated(self):
        self.store.broken = {"*"}
        reply = self.ask()
        self.assertEqual((reply["saved"], reply["conversation_id"]), (False, None))
        again = self.save(reply["save_id"])
        self.assertFalse(again["saved"])
        self.assertNotEqual(again["save_id"], reply["save_id"])
        self.store.broken = set()
        self.assertTrue(self.save(again["save_id"])["saved"])
        self.assertEqual(len(self.messages()), 2)
        self.assertEqual(self.save(again["save_id"]), {"saved": False})

    def test_half_a_save_is_not_called_saved(self):
        self.store.broken = {("messages", "upsert")}
        reply = self.ask()
        self.assertFalse(reply["saved"])
        self.store.broken = set()
        self.assertEqual(self.save(reply["save_id"])["conversation_id"], reply["conversation_id"])
        self.assertEqual((len(self.store.rows["conversations"]), len(self.messages())), (1, 2))

    def test_saving_twice_does_not_repeat_the_messages(self):
        self.store.after_write = {("messages", "upsert")}
        reply = self.ask()
        self.assertFalse(reply["saved"])
        self.store.after_write = set()
        self.assertTrue(self.save(reply["save_id"])["saved"])
        self.assertEqual(len(self.messages()), 2)

    def test_a_date_that_was_not_updated_is_still_a_save(self):
        self.store.broken = {("conversations", "update")}
        self.assertTrue(self.ask()["saved"])

    def test_someone_elses_unsaved_work_stays_private(self):
        self.store.broken = {"*"}
        save_id = self.ask()["save_id"]
        self.store.broken = set()
        self.user = "user-b"
        self.assertEqual(self.save(save_id), {"saved": False})
        self.assertEqual(self.messages(), [])
        self.user = "user-a"
        self.assertTrue(self.save(save_id)["saved"])

    def test_a_conversation_of_another_user_is_never_written_to(self):
        theirs = self.ask()["conversation_id"]
        self.user = "user-b"
        mine = self.ask("Mine", theirs)
        self.assertTrue(mine["saved"])
        self.assertNotEqual(mine["conversation_id"], theirs)
        self.assertEqual(self.store.rows["conversations"][mine["conversation_id"]]["user_id"], "user-b")

    def test_failed_loads_are_not_empty_lists(self):
        self.ask()
        self.store.broken = {"*"}
        for path in ("sessions", f"sessions/{SESSION}"):
            reply = self.client.get(f"/api/{path}")
            self.assertEqual(reply.status_code, 503, path)
            self.assertIn("can’t be reached right now", reply.json()["detail"])

    def test_empty_and_unknown_are_not_failures(self):
        self.assertEqual(self.client.get("/api/sessions").json(), {"sessions": []})
        for wanted in ("not-an-id", str(uuid.uuid4())):
            for kind in ("sessions", "conversations"):
                self.assertEqual(self.client.get(f"/api/{kind}/{wanted}").status_code, 404)


if __name__ == "__main__":
    unittest.main()
