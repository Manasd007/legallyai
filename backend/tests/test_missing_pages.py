import io
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import fitz
from fastapi.testclient import TestClient
from PIL import Image

import doc_analyze
import doc_extract
import main
import ocr
from config import Settings

WORDS = "The tenant shall pay the rent by the fifth day of every month without fail. " * 4
OPEN = Settings(supabase_url="", supabase_jwt_secret="")


def picture() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (300, 420), "lightgrey").save(out, "PNG")
    return out.getvalue()


def pdf(*pages: str) -> bytes:
    with fitz.open() as doc:
        for kind in pages:
            page = doc.new_page()
            if kind in ("scan", "stamped"):
                page.insert_image(page.rect, stream=picture())
            if kind == "stamped":
                page.insert_text((50, 800), "Scanned with a phone application")
            if kind == "logo":
                page.insert_image(fitz.Rect(20, 20, 90, 90), stream=picture())
            if kind == "typed":
                page.insert_textbox(fitz.Rect(50, 50, 550, 700), WORDS)
        return doc.tobytes()


def reader(img, mime, page):
    if page == 3:
        raise RuntimeError("unreadable")
    return ocr.OcrPage(page=page, text="" if page == 5 else f"Text of page {page}. {WORDS}", engine="local")


@patch("ocr._ocr_page", side_effect=reader)
class MissingPages(unittest.TestCase):
    def test_long_scan_names_what_was_not_read(self, _):
        text, meta = doc_extract.extract_text("notice.pdf", pdf(*["scan"] * 10))
        self.assertIn("Text of page 8", text)
        self.assertEqual(
            meta["page_report"],
            {"total_pages": 10, "pages_read": 6, "failed_pages": [3], "skipped_pages": [9, 10], "empty_pages": [5]},
        )
        self.assertEqual(doc_extract.missing_pages(meta["page_report"]), [3, 5, 9, 10])

    def test_fully_read_scan_reports_nothing_missing(self, _):
        _, meta = doc_extract.extract_text("notice.pdf", pdf("scan", "scan"))
        self.assertEqual(doc_extract.missing_pages(meta["page_report"]), [])

    def test_page_that_cannot_be_drawn_does_not_stop_the_rest(self, _):
        draw = fitz.Page.get_pixmap
        with patch.object(
            fitz.Page, "get_pixmap", autospec=True,
            side_effect=lambda page, **kw: draw(page, **kw) if page.number else 1 / 0,
        ):
            result = ocr.ocr_pdf(pdf("scan", "scan"))
        self.assertEqual(result.page_report()["failed_pages"], [1])
        self.assertEqual(result.page_report()["pages_read"], 1)

    def test_scanned_page_inside_a_typed_file(self, read):
        text, meta = doc_extract.extract_text("deed.pdf", pdf("typed", "scan", "logo", "typed"))
        read.assert_not_called()
        self.assertFalse(meta["ocr"])
        self.assertEqual(doc_extract.missing_pages(meta["page_report"]), [2])

    def test_typed_file_has_no_report(self, _):
        self.assertNotIn("page_report", doc_extract.extract_text("deed.pdf", pdf("typed", "typed"))[1])

    def test_stamp_on_every_scanned_page_does_not_hide_the_scan(self, _):
        text, meta = doc_extract.extract_text("notice.pdf", pdf(*["stamped"] * 8))
        self.assertTrue(meta["ocr"])
        self.assertIn("Text of page 8", text)

    def test_every_page_of_a_tiff_is_read(self, _):
        frames = [Image.new("RGB", (200, 280), c) for c in ("white", "grey", "white", "grey")]
        out = io.BytesIO()
        frames[0].save(out, "TIFF", save_all=True, append_images=frames[1:])
        text, meta = doc_extract.extract_text("notice.tiff", out.getvalue())
        self.assertIn("Text of page 4", text)
        self.assertEqual(meta["page_report"]["total_pages"], 4)
        self.assertEqual(meta["page_report"]["failed_pages"], [3])

    def test_the_reply_and_later_questions_know_about_the_gap(self, _):
        prompts = []

        def model(**kwargs):
            prompts.append(kwargs["user"])
            return json.dumps({"title": "Notice", "summary": "A notice."})

        client = TestClient(main.app)
        with (
            patch("main.get_settings", return_value=OPEN),
            patch("main.db.record_turn", return_value="c1"),
            patch.object(doc_analyze, "complete", side_effect=model),
        ):
            files = {"file": ("notice.pdf", pdf(*["scan"] * 10), "application/pdf")}
            sent = client.post("/api/doc/analyze", files=files).json()
            client.post("/api/doc/chat", json={"doc_id": sent["doc_id"], "question": "Is there a deadline?"})
        self.assertEqual(sent["page_report"]["skipped_pages"], [9, 10])
        self.assertEqual(len(prompts), 2)
        for prompt in prompts:
            self.assertIn("has 10 pages, and no text was read from these: 3, 5, 9, 10.", prompt)


class FirstMessage(unittest.TestCase):
    def ask(self, category, **extra):
        with (
            patch("main.get_settings", return_value=OPEN),
            patch("main.router_mod.classify", return_value={"category": category, "topic": None}),
            patch("main.complete", return_value="A tort is a civil wrong.") as model,
            patch("main.cache.get", return_value=None),
            patch("main.cache.set"),
            patch("main.db.record_turn", return_value="c1") as saved,
        ):
            reply = TestClient(main.app).post("/api/query", json={"question": "What is a tort?", **extra}).json()
        return reply, model, saved

    def test_general_question_after_a_general_answer_goes_to_the_conversation(self):
        for category in ("general_legal", "not_legal"):
            reply, model, saved = self.ask(category, follow_up=True, conversation_id="c1")
            self.assertEqual(reply, {"category": category, "follow_up": True, "conversation_id": "c1"})
            model.assert_not_called()
            saved.assert_not_called()

    def test_first_general_question_is_answered(self):
        reply, _, saved = self.ask("general_legal")
        self.assertEqual(reply["answer"], "A tort is a civil wrong.")
        self.assertNotIn("follow_up", reply)
        saved.assert_called_once()


if __name__ == "__main__":
    unittest.main()
