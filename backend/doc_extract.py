from __future__ import annotations

import io
import logging

log = logging.getLogger("legally.extract")

UNSUPPORTED = "This type of file can’t be read here. Please attach a PDF, a photo, a Word (.docx) file or a text file."


class ExtractionError(Exception):
    pass


IMAGE_EXTS = (".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff", ".gif")


def _looks_like_image(name: str, data: bytes) -> bool:
    if name.endswith(IMAGE_EXTS):
        return True
    return (
        _is_tiff(data)
        or data[:3] == b"\xff\xd8\xff"
        or data[:8] == b"\x89PNG\r\n\x1a\n"
        or data[:4] == b"RIFF"
        or data[:2] in (b"BM",)
    )


def _photo_opens(data: bytes) -> bool:
    from PIL import Image

    try:
        with Image.open(io.BytesIO(data)) as photo:
            photo.load()
        return True
    except Exception as e:  # noqa: BLE001
        log.warning("Could not open a photo: %s", e)
        return False


def _frames(data: bytes) -> int:
    try:
        import fitz

        with fitz.open(stream=data, filetype="tiff") as doc:
            return len(doc)
    except Exception:  # noqa: BLE001
        return 1


def _is_tiff(data: bytes) -> bool:
    return data[:4] in (b"II*\x00", b"MM\x00*")


SCANNED_PAGE_MAX_CHARS = 100


def _scanned_pages(data: bytes) -> tuple[list[int], int]:
    try:
        import fitz

        found = []
        with fitz.open(stream=data, filetype="pdf") as doc:
            for number, page in enumerate(doc, 1):
                if len(page.get_text().strip()) >= SCANNED_PAGE_MAX_CHARS:
                    continue
                size = abs(page.rect) or 1
                shown = (abs(fitz.Rect(i["bbox"]) & page.rect) for i in page.get_image_info())
                if sum(shown) >= size / 2:
                    found.append(number)
            return found, len(doc)
    except Exception:  # noqa: BLE001
        return [], 0


def missing_pages(report: dict | None) -> list[int]:
    if not report:
        return []
    keys = ("failed_pages", "skipped_pages", "empty_pages")
    return sorted({n for key in keys for n in report.get(key) or []})


def _mime_for(name: str) -> str:
    n = name.lower()
    if n.endswith((".jpg", ".jpeg")):
        return "image/jpeg"
    if n.endswith(".webp"):
        return "image/webp"
    return "image/png"


def extract_text(filename: str, data: bytes) -> tuple[str, dict]:
    name = (filename or "").lower()
    meta = {"ocr": False}

    paged = _is_tiff(data) and _frames(data) > 1
    if _looks_like_image(name, data) and (paged or _photo_opens(data)):
        import ocr

        if paged:
            result = ocr.ocr_pdf(data, "tiff")
            meta["page_report"] = result.page_report()
        else:
            result = ocr.ocr_image(data, _mime_for(name))
        meta["ocr"] = True
        meta["ocr_quality"] = result.summary()
        return result.text, meta

    if name.endswith(IMAGE_EXTS):
        raise ExtractionError(
            "This photo couldn’t be opened. The file may be damaged. "
            "Please take the photo again, or attach another copy."
        )

    if name.endswith(".pdf") or data[:5] == b"%PDF-":
        text = _pdf(data)
        from config import get_settings

        scanned, total = _scanned_pages(data)
        if len(text.strip()) < get_settings().ocr_min_chars or (scanned and len(scanned) == total):
            import ocr

            result = ocr.ocr_pdf(data)
            if len(result.text.strip()) > len(text.strip()):
                meta["ocr"] = True
                meta["ocr_quality"] = result.summary()
                meta["page_report"] = result.page_report()
                return result.text, meta
        if scanned:
            meta["page_report"] = {
                "total_pages": total,
                "pages_read": total - len(scanned),
                "failed_pages": scanned,
                "skipped_pages": [],
                "empty_pages": [],
            }
        return text, meta

    if name.endswith(".docx") or data[:2] == b"PK":
        try:
            return _docx(data), meta
        except Exception as e:  # noqa: BLE001
            log.warning("Could not read a Word document: %s", e)
            if not name.endswith(".docx"):
                raise ExtractionError(UNSUPPORTED)
            raise ExtractionError(
                "This Word document couldn’t be opened. It may be damaged or locked with a password. "
                "Please save an unlocked copy and attach that."
            )

    if name.endswith((".txt", ".md", ".text")):
        return data.decode("utf-8", errors="ignore").strip(), meta

    try:
        return data.decode("utf-8").strip(), meta
    except Exception:  # noqa: BLE001
        raise ExtractionError(UNSUPPORTED)


def _pdf(data: bytes) -> str:
    try:
        import fitz

        with fitz.open(stream=data, filetype="pdf") as doc:
            return "\n".join(page.get_text() for page in doc).strip()
    except Exception:  # noqa: BLE001
        try:
            from pypdf import PdfReader

            reader = PdfReader(io.BytesIO(data))
            return "\n".join((p.extract_text() or "") for p in reader.pages).strip()
        except Exception as e:  # noqa: BLE001
            log.warning("Could not read a PDF: %s", e)
            raise ExtractionError(
                "This PDF couldn’t be opened. It may be damaged or locked with a password. "
                "Please save an unlocked copy and attach that."
            )


def _docx(data: bytes) -> str:
    from docx import Document

    document = Document(io.BytesIO(data))
    parts = [p.text for p in document.paragraphs if p.text.strip()]
    for table in document.tables:
        for row in table.rows:
            cells = [c.text.strip() for c in row.cells if c.text.strip()]
            if cells:
                parts.append(" | ".join(cells))
    return "\n".join(parts).strip()
