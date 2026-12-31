import io
import re
import sys
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import fitz
from docx import Document
from fastapi.testclient import TestClient
from PIL import Image

import doc_extract
import main
import ocr
from config import Settings

OPEN = Settings(supabase_url="", supabase_jwt_secret="")
RAW = re.compile(
    r"zip|decrypt|EOF|stream|faiss|corpus|pipeline|HF_|traceback|errno|\w+Error\b|Not Found|Not Allowed|field required|[\\/{}\[\]_]",
    re.I,
)
LOST = FileNotFoundError("FAISS artifact not found locally (data/x.faiss). Set HF_NAMESPACE / CORPUS_REPO")


def locked_pdf() -> bytes:
    with fitz.open() as doc:
        doc.new_page().insert_text((50, 50), "Secret terms of the lease")
        return doc.tobytes(encryption=fitz.PDF_ENCRYPT_AES_256, owner_pw="owner", user_pw="user")


def spreadsheet() -> bytes:
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as z:
        z.writestr("xl/workbook.xml", "<workbook/>")
    return out.getvalue()


def photo(kind: str) -> bytes:
    out = io.BytesIO()
    Image.effect_noise((400, 300), 60).convert("RGB").save(out, kind)
    return out.getvalue()


class PlainErrors(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app, raise_server_exceptions=False)
        for target, value in (("main.get_settings", OPEN), ("main.db.record_turn", None)):
            patcher = patch(target, return_value=value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def check(self, reply, status, says):
        self.assertEqual(reply.status_code, status, reply.text)
        detail = reply.json()["detail"]
        self.assertIsInstance(detail, str)
        self.assertIn(says, detail)
        self.assertIsNone(RAW.search(detail.replace("(.docx)", "")), detail)

    def upload(self, name, data):
        return self.client.post("/api/doc/analyze", files={"file": (name, data)})

    def test_files_that_cannot_be_opened(self):
        for name, data, says in (
            ("lease.docx", b"not a word file at all", "Word document couldn’t be opened"),
            ("lease.docx", b"PK\x03\x04broken", "Word document couldn’t be opened"),
            ("lease.pdf", b"%PDF-1.7 broken", "PDF couldn’t be opened"),
            ("lease.pdf", locked_pdf(), "locked with a password"),
            ("accounts.xlsx", spreadsheet(), "type of file can’t be read"),
            ("lease.doc", b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1", "type of file can’t be read"),
            ("lease.txt", b"", "file is empty"),
        ):
            with self.subTest(name=name, data=data[:12]):
                self.check(self.upload(name, data), 400, says)

    def test_damaged_photos(self):
        for name, data in (
            ("notice.png", b"\x89PNG\r\n\x1a\nbroken"),
            ("notice.png", photo("PNG")[:2000]),
            ("notice.jpg", photo("JPEG")[:2000]),
            ("notice.tiff", b"II*\x00broken"),
            ("notice.webp", b"RIFFbroken"),
            ("notice.jpg", b"not a photo"),
        ):
            with self.subTest(name=name, data=data[:12]), patch("ocr._ocr_page") as read:
                self.check(self.upload(name, data), 400, "photo couldn’t be opened")
                read.assert_not_called()

    def test_good_photos_are_still_read(self):
        page = ocr.OcrPage(page=1, text="The rent is due on the fifth day of the month. " * 5, engine="local")
        for kind in ("PNG", "JPEG", "WEBP", "BMP", "TIFF", "GIF"):
            with self.subTest(kind), patch("ocr._ocr_page", return_value=page):
                text, meta = doc_extract.extract_text(f"notice.{kind.lower()}", photo(kind))
                self.assertEqual((text, meta["ocr"]), (page.text.strip(), True))

    def test_a_fault_while_reading_is_not_blamed_on_the_photo(self):
        with patch("ocr._ocr_page", side_effect=RuntimeError("model missing")):
            self.check(self.upload("notice.png", photo("PNG")), 500, "on our end")

    def test_text_that_starts_like_a_photo(self):
        text = "BMW refused to replace the car within the warranty period. " * 4
        self.assertEqual(doc_extract.extract_text("facts.txt", text.encode()), (text.strip(), {"ocr": False}))

    def test_voice_transcript_is_marked(self):
        call = {"question": "Q", "summary": "You: Q", "citations": []}
        for spoken in (None, "", "I paid the rent"):
            self.client.post("/api/voice/record", json={**call, "spoken": spoken})
            payload = main.db.record_turn.call_args.kwargs["payload"]
            self.assertEqual(payload.get("spoken"), spoken)
            self.assertEqual("spoken" in payload, spoken is not None)

    def test_file_over_the_limit(self):
        self.check(self.upload("lease.txt", b"a" * (OPEN.doc_max_upload_bytes + 1)), 413, "over 10 MB")

    def test_a_good_word_file_still_opens(self):
        document = Document()
        document.add_paragraph("The tenant shall pay the rent by the fifth day of every month. " * 5)
        out = io.BytesIO()
        document.save(out)
        with patch("main.doc_analyze_mod.analyze", return_value={"summary": "A lease."}):
            reply = self.upload("lease.docx", out.getvalue())
        self.assertEqual((reply.status_code, reply.json()["summary"]), (200, "A lease."))

    def test_missing_judgments(self):
        question = {"question": "My landlord kept the deposit"}
        for path, body, target in (
            ("/api/case", {"citation": "x"}, "main.case_view_mod.get_case"),
            ("/api/chat", question, "main.legal_qa_mod.answer"),
            ("/api/statutes", question, "main.statute_finder_mod.find"),
            ("/api/nearby", question, "main.retrieval_mod.nearby"),
            ("/api/retrieve", question, "main.retrieval_mod.retrieve"),
            ("/api/query", question, "main.compute_legal_prediction"),
        ):
            with (
                self.subTest(path),
                patch(target, side_effect=LOST),
                patch("main.reformulate_mod.reformulate", return_value="q"),
                patch("main.router_mod.classify", return_value={"category": "legal"}),
                patch("main.cache.get", return_value=None),
            ):
                self.check(self.client.post(path, json=body), 503, "judgments can’t be reached")

    def test_crash_and_malformed_requests(self):
        with patch("main.legal_qa_mod.answer", side_effect=TypeError("'NoneType' object is not subscriptable")):
            self.check(self.client.post("/api/chat", json={"question": "q"}), 500, "Something went wrong")
        self.check(self.client.post("/api/chat", json={}), 422, "refresh the page")
        self.check(self.client.post("/api/chat", content=b"{oops"), 422, "refresh the page")
        self.check(self.client.get("/api/nowhere"), 404, "refresh the page")
        self.check(self.client.get("/api/chat"), 405, "refresh the page")
        self.check(self.client.post("/api/query", json={"question": " "}), 400, "write something")

    def test_things_that_are_gone(self):
        with patch("main.case_view_mod.get_case", return_value=None):
            self.check(self.client.post("/api/case", json={"citation": "x"}), 404, "judgment couldn’t be found")
        for path in ("/api/doc/chat", "/api/doc/term"):
            self.check(self.client.post(path, json={"doc_id": "gone", "question": "q", "term": "t"}), 404, "attach it again")
        with patch("main.db.get_session", return_value=None):
            self.check(self.client.get("/api/sessions/x"), 404, "matter couldn’t be found")


if __name__ == "__main__":
    unittest.main()
