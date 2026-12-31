import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx

from server import summary

SAID = [{"role": "user", "content": "My landlord kept the deposit"}]
CASE = "RAMESH KUMAR [2018] 4 S.C.R. 779"
STATE = SimpleNamespace(retrievals=[SimpleNamespace(query="deposit", n_cases=1, weak=False, top_citations=[CASE])])


def settings(key="key"):
    return SimpleNamespace(groq_api_key=key, summary_model="m", groq_reasoning_effort="low")


class Summary(unittest.IsolatedAsyncioTestCase):
    async def write(self, reply, key="key"):
        client = httpx.AsyncClient(transport=httpx.MockTransport(lambda request: reply))
        with (
            patch.object(summary, "get_settings", return_value=settings(key)),
            patch.object(summary.httpx, "AsyncClient", return_value=client),
        ):
            return await summary.build_summary(SAID, STATE)

    async def test_a_written_summary(self):
        reply = httpx.Response(200, json={"choices": [{"message": {"content": " A summary. "}}]})
        self.assertEqual(await self.write(reply), {"summary": "A summary.", "citations": [CASE]})

    async def test_a_failure_is_not_sent_as_a_summary(self):
        nothing = {"summary": "", "citations": [CASE]}
        self.assertEqual(await self.write(httpx.Response(429)), nothing)
        self.assertEqual(await self.write(httpx.Response(200, json={})), nothing)
        self.assertEqual(await self.write(httpx.Response(200), key=""), nothing)


if __name__ == "__main__":
    unittest.main()
