from __future__ import annotations

import base64
import logging
import threading
from dataclasses import dataclass, field

from config import get_settings

log = logging.getLogger("legally.ocr")

OCR_PROMPT = (
    "You are an OCR engine. Transcribe ALL text visible in this image of a document, "
    "exactly as written — including handwriting. Preserve line breaks, headings, "
    "clause/section numbers, and tables (as plain text). Do NOT summarize, translate, "
    "explain, or add anything that is not in the image. Output only the transcribed "
    "text. If a word is genuinely illegible, write [illegible]."
)

TRANSLATE_SYSTEM = (
    "You translate legal documents into English. If the text is already in English, "
    "return it unchanged. Otherwise translate it faithfully into clear English, "
    "preserving legal terms, names, dates, section/clause numbers, and structure. "
    "Do NOT summarize, add commentary, or omit anything. Output only the text."
)

MAX_FLAGGED_LINES = 20


@dataclass
class OcrLine:
    page: int
    text: str
    confidence: float | None
    bbox: list[list[float]] | None = None


@dataclass
class OcrPage:
    page: int
    text: str
    engine: str
    confidence: float | None = None
    lines: list[OcrLine] = field(default_factory=list)
    note: str = ""


@dataclass
class OcrResult:
    pages: list[OcrPage]
    translated: bool = False
    text: str = ""
    total_pages: int = 1
    failed_pages: list[int] = field(default_factory=list)

    def page_report(self) -> dict:
        empty = [p.page for p in self.pages if not p.text.strip()]
        tried = {p.page for p in self.pages} | set(self.failed_pages)
        return {
            "total_pages": self.total_pages,
            "pages_read": len(self.pages) - len(empty),
            "failed_pages": self.failed_pages,
            "skipped_pages": [n for n in range(1, self.total_pages + 1) if n not in tried],
            "empty_pages": empty,
        }

    def summary(self) -> dict:
        s = get_settings()
        confs = [p.confidence for p in self.pages if p.confidence is not None]
        flagged = [
            {"page": ln.page, "text": ln.text, "confidence": round(ln.confidence, 2)}
            for p in self.pages
            if p.engine == "local"
            for ln in p.lines
            if ln.confidence is not None and ln.confidence < s.ocr_line_review_confidence
        ]
        return {
            "engines": sorted({p.engine for p in self.pages}),
            "pages": len(self.pages),
            "mean_confidence": round(sum(confs) / len(confs), 3) if confs else None,
            "low_confidence_lines": flagged[:MAX_FLAGGED_LINES],
            "low_confidence_count": len(flagged),
            "translated": self.translated,
        }


_engine = None
_engine_lock = threading.Lock()


def _local_engine():
    global _engine
    if _engine is None:
        with _engine_lock:
            if _engine is None:
                from rapidocr import LangRec, ModelType, OCRVersion, RapidOCR

                s = get_settings()
                _engine = RapidOCR(
                    params={
                        "Global.log_level": "error",
                        "Global.text_score": s.ocr_local_min_line_score,
                        "Global.use_cls": False,
                        "Det.limit_type": "max",
                        "Det.limit_side_len": 960,
                        "Det.box_thresh": 0.4,
                        "Rec.lang_type": LangRec(s.ocr_local_lang),
                        "Rec.ocr_version": OCRVersion.PPOCRV5,
                        "Rec.model_type": ModelType.MOBILE,
                    }
                )
    return _engine


def warm() -> None:
    import numpy as np

    _local_engine()(np.full((64, 256, 3), 255, dtype=np.uint8))


def _local_page(img: bytes, page: int) -> OcrPage:
    eng = _local_engine()
    with _engine_lock:
        res = eng(img)
    txts = list(res.txts or [])
    scores = [float(x) for x in (res.scores or [])]
    boxes = res.boxes if res.boxes is not None else [None] * len(txts)
    lines = [
        OcrLine(
            page=page,
            text=t,
            confidence=sc,
            bbox=[[round(float(x), 1), round(float(y), 1)] for x, y in b] if b is not None else None,
        )
        for t, sc, b in zip(txts, scores, boxes)
    ]
    mean = sum(scores) / len(scores) if scores else None
    return OcrPage(page=page, text="\n".join(txts).strip(), engine="local", confidence=mean, lines=lines)


def _weak(p: OcrPage) -> bool:
    s = get_settings()
    return (
        p.confidence is None
        or p.confidence < s.ocr_fallback_confidence
        or len(p.text.strip()) < 20
    )


def _data_url(img: bytes, mime: str) -> str:
    return f"data:{mime};base64," + base64.b64encode(img).decode("ascii")


def _vision_page(img: bytes, mime: str, page: int) -> OcrPage:
    import litellm

    s = get_settings()
    resp = litellm.completion(
        model=s.vision_model,
        api_key=s.groq_api_key if s.vision_model.startswith("groq/") else None,
        temperature=0,
        max_tokens=2000,
        num_retries=1,
        messages=[
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": OCR_PROMPT},
                    {"type": "image_url", "image_url": {"url": _data_url(img, mime)}},
                ],
            }
        ],
    )
    text = (resp["choices"][0]["message"]["content"] or "").strip()
    return OcrPage(page=page, text=text, engine="vision_llm")


def _gcv_page(img: bytes, page: int) -> OcrPage:
    from google.cloud import vision

    s = get_settings()
    client = vision.ImageAnnotatorClient()
    image = vision.Image(content=img)
    ctx = (
        vision.ImageContext(language_hints=s.ocr_language_hints)
        if s.ocr_language_hints
        else None
    )
    resp = client.document_text_detection(image=image, image_context=ctx)
    if resp.error.message:
        raise RuntimeError(f"Google Vision error: {resp.error.message}")
    return OcrPage(page=page, text=(resp.full_text_annotation.text or "").strip(), engine="google_vision")


def _ocr_page(img: bytes, mime: str, page: int) -> OcrPage:
    s = get_settings()
    backend = s.ocr_backend

    if backend == "google_vision":
        return _gcv_page(img, page)

    if backend == "vision_llm" and s.vision_model:
        try:
            p = _vision_page(img, mime, page)
            if p.text:
                return p
        except Exception as e:  # noqa: BLE001
            log.warning("Vision OCR failed on page %d, using local engine: %s", page, e)
        return _local_page(img, page)

    try:
        local = _local_page(img, page)
    except ImportError:
        log.error("rapidocr is not installed; falling back to the vision model for OCR")
        if not s.vision_model:
            raise
        return _vision_page(img, mime, page)

    if not _weak(local) or not s.vision_model:
        return local
    try:
        hosted = _vision_page(img, mime, page)
    except Exception as e:  # noqa: BLE001
        log.warning("Vision fallback failed on page %d, keeping local text: %s", page, e)
        local.note = "low_confidence_no_fallback"
        return local
    if not hosted.text:
        return local
    hosted.note = f"local_confidence={local.confidence:.2f}" if local.confidence is not None else "local_empty"
    return hosted


def _translate_to_english(text: str) -> str:
    if not text.strip():
        return text
    from llm import complete

    s = get_settings()
    try:
        out = complete(
            model=s.ocr_translate_model,
            system=TRANSLATE_SYSTEM,
            user=text,
            temperature=0,
            max_tokens=4000,
        )
        return (out or "").strip() or text
    except Exception as e:  # noqa: BLE001
        log.warning("OCR translate step failed, keeping original text: %s", e)
        return text


def _needs_translation(text: str) -> bool:
    letters = [c for c in text if c.isalpha()]
    if not letters:
        return False
    non_latin = sum(1 for c in letters if ord(c) > 0x024F)
    return non_latin / len(letters) >= 0.05


def _finish(pages: list[OcrPage]) -> OcrResult:
    s = get_settings()
    text = "\n\n".join(p.text for p in pages if p.text).strip()
    result = OcrResult(pages=pages, text=text)
    if s.ocr_translate and text and _needs_translation(text):
        translated = _translate_to_english(text)
        result.translated = translated != text
        result.text = translated
    log.info("OCR done: %s", {k: v for k, v in result.summary().items() if k != "low_confidence_lines"})
    return result


def ocr_image(img: bytes, mime: str = "image/png") -> OcrResult:
    return _finish([_ocr_page(img, mime, 1)])


def ocr_pdf(data: bytes, filetype: str = "pdf") -> OcrResult:
    import fitz

    s = get_settings()
    pages: list[OcrPage] = []
    failed: list[int] = []
    with fitz.open(stream=data, filetype=filetype) as doc:
        total = len(doc)
        for i in range(min(total, s.ocr_max_pages)):
            try:
                png = doc[i].get_pixmap(dpi=s.ocr_render_dpi).tobytes("png")
                pages.append(_ocr_page(png, "image/png", i + 1))
            except Exception as e:  # noqa: BLE001
                log.warning("OCR failed on page %d: %s", i + 1, e)
                failed.append(i + 1)
    result = _finish(pages)
    result.total_pages = total
    result.failed_pages = failed
    return result
