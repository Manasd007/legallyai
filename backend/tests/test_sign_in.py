import sys
import time
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import jwt
from fastapi.testclient import TestClient

import main
from config import Settings

SECRET = "test-only-secret-that-is-long-enough"
CLOSED = Settings(supabase_url="http://auth.test", supabase_jwt_secret=SECRET)
OPEN = Settings(supabase_url="", supabase_jwt_secret="")
PUBLIC = {"/api/health", "/api/case"}


class SignIn(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)

    def test_every_other_route_needs_a_token(self):
        routes = [r for r in main.app.routes if r.path.startswith("/api/") and r.path not in PUBLIC]
        self.assertGreater(len(routes), 10)
        with patch("main.get_settings", return_value=CLOSED):
            for route in routes:
                path = route.path.replace("{conversation_id}", "x").replace("{session_id}", "x")
                for headers in ({}, {"Authorization": "Bearer "}, {"Authorization": "Bearer nonsense"}):
                    reply = self.client.request(next(iter(route.methods)), path, headers=headers, json={})
                    self.assertEqual(reply.status_code, 401, (path, headers))

    def test_user_ids(self):
        claims = {"sub": "user-1", "aud": "authenticated", "exp": int(time.time()) + 600}
        with patch("main.get_settings", return_value=CLOSED):
            self.assertEqual(main.get_user_id("Bearer " + jwt.encode(claims, SECRET, "HS256")), "user-1")
        with patch("main.get_settings", return_value=OPEN):
            self.assertEqual(main.get_user_id(None), "dev-user")

    def test_overlong_question_is_refused(self):
        with patch("main.get_settings", return_value=OPEN):
            for path in ("/api/query", "/api/chat", "/api/statutes", "/api/retrieve"):
                self.assertEqual(self.client.post(path, json={"question": "a" * 20_001}).status_code, 413, path)

    def test_other_origins_are_not_allowed(self):
        reply = self.client.get("/api/health", headers={"Origin": "https://elsewhere.example"})
        self.assertEqual(reply.status_code, 200)
        self.assertNotIn("access-control-allow-origin", reply.headers)


if __name__ == "__main__":
    unittest.main()
