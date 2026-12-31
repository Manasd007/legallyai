import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from server.llm.transcript_repair import repair
from server.telemetry.turns import TurnLog, TurnRecord, load_records


class Records(unittest.TestCase):
    def test_what_was_said_is_not_written_down(self):
        with tempfile.TemporaryDirectory() as folder:
            TurnLog(folder).append(
                TurnRecord(session_id="call", turn_index=1, user_text="SAID", agent_text="ANSWERED", tool_query="SEARCHED", e2e_ms=900)
            )
            written = "".join(p.read_text(encoding="utf-8") for p in Path(folder).iterdir())
            self.assertEqual(json.loads(written)["e2e_ms"], 900)
            self.assertEqual(load_records(folder)[0]["turn_index"], 1)
        for word in ("SAID", "ANSWERED", "SEARCHED"):
            self.assertNotIn(word, written)

    def test_a_repaired_transcript_is_not_logged(self):
        with self.assertLogs("legallyai.voice", level="INFO") as logs:
            repair("my secret is under section four twenty")
        self.assertNotIn("secret", " ".join(logs.output))


if __name__ == "__main__":
    unittest.main()
