from __future__ import annotations

import os

os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")
os.environ.setdefault("TRANSFORMERS_VERBOSITY", "error")
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")

import hashlib
import logging
import math
import threading
import time
import uuid

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as FrameworkHTTPException

import cache
import case_view as case_view_mod
import classifier as classifier_mod
import db
import doc_analyze as doc_analyze_mod
import doc_extract as doc_extract_mod
import doc_store as doc_store_mod
import ensemble as ensemble_mod
import legal_qa as legal_qa_mod
import parallel
import predict as predict_mod
import reformulate as reformulate_mod
import retrieval as retrieval_mod
import router as router_mod
import statute_finder as statute_finder_mod
import validator as validator_mod
import verify as verify_mod
from config import get_settings, load_prompt
from llm import LLMBusy, LLMError, complete, start_clock, started_at, when
from logging_setup import log_stage, new_request_id, setup_logging
from textutil import normalize_query

setup_logging()
log = logging.getLogger("legally.main")

ANSWER_CACHE_VERSION = "v8"


def _answer_cache_key(question: str, party_role: str | None = None) -> str:
    role = ensemble_mod.normalize_role(party_role)
    return f"{ANSWER_CACHE_VERSION}|{get_settings().corpus_revision}|{role}|{normalize_query(question)}"

app = FastAPI(title="Legally AI", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().allowed_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def log_requests(request: Request, call_next):
    rid = new_request_id()
    start_clock()
    start = time.perf_counter()
    client = request.client.host if request.client else "-"
    log.info(">> %s %s from %s", request.method, request.url.path, client)
    try:
        response = await call_next(request)
    except Exception:
        dur = (time.perf_counter() - start) * 1000
        log.exception("<< %s %s failed after %.0f ms", request.method, request.url.path, dur)
        raise
    dur = (time.perf_counter() - start) * 1000
    log.info(
        "<< %s %s %s in %.0f ms", request.method, request.url.path, response.status_code, dur
    )
    response.headers["X-Request-ID"] = rid
    return response


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    log.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "Something went wrong on our end. Please try again."},
    )


@app.exception_handler(LLMError)
async def model_error_handler(request: Request, exc: LLMError) -> JSONResponse:
    if isinstance(exc, LLMBusy):
        log.warning("Busy on %s %s: %s", request.method, request.url.path, exc)
        return JSONResponse(
            status_code=503,
            content={
                "detail": "More is being asked than this service can handle right now. "
                f"Try again in about {when(exc.retry_after)}."
            },
            headers={"Retry-After": str(math.ceil(exc.retry_after))},
        )
    log.error("No model could answer %s %s: %s", request.method, request.url.path, exc)
    return JSONResponse(
        status_code=503, content={"detail": "An answer could not be written just now. Please try again in a minute."}
    )


@app.exception_handler(FileNotFoundError)
async def missing_file_handler(request: Request, exc: FileNotFoundError) -> JSONResponse:
    log.error("Missing file on %s %s: %s", request.method, request.url.path, exc)
    return JSONResponse(
        status_code=503,
        content={"detail": "The judgments can’t be reached right now. Please try again in a few minutes."},
    )


@app.exception_handler(db.StoreError)
async def store_error_handler(request: Request, exc: db.StoreError) -> JSONResponse:
    log.error("Saved matters unavailable on %s %s: %s: %s", request.method, request.url.path, exc, exc.__cause__)
    return JSONResponse(
        status_code=503,
        content={"detail": "Your saved matters can’t be reached right now. Please try again in a minute."},
    )


@app.exception_handler(RequestValidationError)
async def invalid_request_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    problems = [(e.get("loc"), e.get("type")) for e in exc.errors()]
    log.warning("Invalid request on %s %s: %s", request.method, request.url.path, problems)
    return JSONResponse(
        status_code=422,
        content={"detail": "That couldn’t be read. Please refresh the page and try again."},
    )


@app.exception_handler(FrameworkHTTPException)
async def http_error_handler(request: Request, exc: FrameworkHTTPException) -> JSONResponse:
    detail = exc.detail
    if not isinstance(exc, HTTPException):
        log.warning("Refused %s %s: %s %s", request.method, request.url.path, exc.status_code, detail)
        detail = "That couldn’t be done. Please refresh the page and try again."
    return JSONResponse(status_code=exc.status_code, content={"detail": detail}, headers=exc.headers)


@app.on_event("startup")
def _warmup_models() -> None:
    def _load() -> None:
        try:
            retrieval_mod._load_index()
            from embeddings import _load_model

            _load_model()
            log.info("Warmup complete: FAISS index + embedding model ready.")
            try:
                import lexical
                import rerank

                lexical._build()
                rerank._load()
                log.info("Warmup complete: BM25 index + cross-encoder reranker ready.")
            except Exception as e:  # noqa: BLE001
                log.warning("Hybrid/rerank warmup failed (non-fatal): %s", e)
            classifier_mod._load()
            log.info("Warmup complete: outcome classifier ready.")
            try:
                probe = "termination of service without notice or inquiry"
                retrieval_mod.retrieve(probe, probe)
                classifier_mod.predict_win(probe)
                log.info("Warmup complete: first-inference costs absorbed.")
            except Exception as e:  # noqa: BLE001
                log.warning("Warmup probe failed (non-fatal): %s", e)
        except FileNotFoundError as e:
            log.warning("Warmup skipped (index not built): %s", e)
        except Exception as e:  # noqa: BLE001
            log.warning("Warmup failed (non-fatal): %s", e)

    threading.Thread(target=_load, name="model-warmup", daemon=True).start()


import functools


@functools.lru_cache(maxsize=1)
def _jwks_client():
    import jwt

    url = get_settings().supabase_url.rstrip("/") + "/auth/v1/.well-known/jwks.json"
    return jwt.PyJWKClient(url)


def _sign_in_configured() -> bool:
    s = get_settings()
    return bool(s.supabase_url or s.supabase_jwt_secret)


def _check_length(text: str) -> None:
    limit = get_settings().max_question_chars
    if len(text) > limit:
        raise HTTPException(
            status_code=413,
            detail=f"That is too long to read in one go. Please keep it under {limit:,} characters.",
        )


def get_user_id(authorization: str | None = Header(default=None)) -> str:
    token = (authorization or "").removeprefix("Bearer ").strip()
    if not token:
        if _sign_in_configured():
            raise HTTPException(status_code=401, detail="Please sign in first.")
        return "dev-user"
    import jwt

    try:
        alg = jwt.get_unverified_header(token).get("alg", "")
        if alg in ("ES256", "RS256", "EdDSA"):
            signing_key = _jwks_client().get_signing_key_from_jwt(token).key
            claims = jwt.decode(token, signing_key, algorithms=[alg], audience="authenticated", leeway=60)
        elif alg == "HS256" and get_settings().supabase_jwt_secret:
            claims = jwt.decode(
                token,
                get_settings().supabase_jwt_secret,
                algorithms=["HS256"],
                audience="authenticated",
                leeway=60,
            )
        else:
            log.error("Rejecting token: alg %r cannot be verified (is SUPABASE_JWT_SECRET set?)", alg)
            raise HTTPException(status_code=401, detail="Your session could not be verified. Please sign in again.")
    except HTTPException:
        raise
    except jwt.PyJWKClientConnectionError as e:
        log.error("Could not reach the sign-in key server: %s", e)
        raise HTTPException(status_code=503, detail="Sign-in could not be checked right now. Please try again shortly.")
    except Exception as e:  # noqa: BLE001
        log.warning("Rejecting invalid token: %s", e)
        raise HTTPException(status_code=401, detail="Your session has expired. Please sign in again.")
    sub = claims.get("sub")
    if not sub:
        raise HTTPException(status_code=401, detail="Your session could not be verified. Please sign in again.")
    return sub


def _unsaved_key(user_id: str, save_id: str) -> str:
    return f"unsaved|{user_id}|{save_id}"


def _deleted_key(user_id: str, session_id: str | None) -> str:
    return f"deleted|{user_id}|{session_id}"


def _save_turn(*, begun: float | None = None, **turn) -> dict:
    begun = begun or started_at()
    case_id = turn.get("case_id")
    deleted = cache.get(_deleted_key(turn["user_id"], turn.get("session_id")))
    if deleted and begun <= deleted["at"]:
        if case_id:
            db.delete_case(user_id=turn["user_id"], case_id=case_id)
        return {"conversation_id": None, "saved": True}
    turn.setdefault("turn_id", str(uuid.uuid4()))
    if turn.get("payload"):
        turn["payload"] = {**turn["payload"]}
    try:
        return {"conversation_id": db.record_turn(**turn), "saved": True}
    except db.StoreError as e:
        log.error("Turn not saved: %s: %s", e, e.__cause__)
        if case_id:
            db.delete_case(user_id=turn["user_id"], case_id=case_id)
        save_id = uuid.uuid4().hex
        kept = {**turn, "begun": begun, "case_id": None, "conversation_id": e.conversation_id}
        cache.set(_unsaved_key(turn["user_id"], save_id), kept)
        return {"conversation_id": e.conversation_id, "saved": False, "save_id": save_id}


_MAX_TITLE = 120


class TitleBody(BaseModel):
    title: str


class SaveBody(BaseModel):
    save_id: str


class QueryBody(BaseModel):
    question: str
    conversation_id: str | None = None
    session_id: str | None = None
    party_role: str | None = None
    follow_up: bool = False


class DocChatBody(BaseModel):
    doc_id: str
    question: str
    conversation_id: str | None = None
    session_id: str | None = None


class DocTermBody(BaseModel):
    doc_id: str
    term: str


class ChatTurn(BaseModel):
    role: str
    content: str


class ChatBody(BaseModel):
    question: str
    history: list[ChatTurn] = []
    conversation_id: str | None = None
    session_id: str | None = None


class CaseBody(BaseModel):
    citation: str = ""
    case_name: str = ""
    highlight_id: str = ""


class VoiceCallBody(BaseModel):
    question: str
    summary: str
    citations: list[str] = []
    spoken: str | None = None
    tool: str = "assistant"
    conversation_id: str | None = None
    session_id: str | None = None


@app.get("/api/health")
def health() -> dict:
    s = get_settings()
    return {"status": "ok", "corpus": s.corpus_date_range, "backend": s.vector_backend}


@app.post("/api/doc/analyze")
async def doc_analyze_route(
    file: UploadFile = File(...),
    session_id: str | None = Form(None),
    user_id: str = Depends(get_user_id),
) -> dict:
    s = get_settings()
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="This file is empty. Please choose another one.")
    if len(data) > s.doc_max_upload_bytes:
        mb = s.doc_max_upload_bytes // (1024 * 1024)
        raise HTTPException(status_code=413, detail=f"That file is over {mb} MB. Please attach a smaller one.")

    try:
        extract_key = f"extract|{file.filename or ''}|{hashlib.sha256(data).hexdigest()}"
        kept = cache.pop(extract_key)
        if kept:
            text, extract_meta = kept["text"], kept["meta"]
        else:
            text, extract_meta = await run_in_threadpool(
                doc_extract_mod.extract_text, file.filename or "", data
            )
    except doc_extract_mod.ExtractionError as e:
        raise HTTPException(status_code=400, detail=str(e))

    if len(text.strip()) < 100:
        raise HTTPException(
            status_code=422,
            detail="Couldn't read enough text from this file. If it's a photo or scan, "
            "make sure the document is clear and well-lit.",
        )

    report = extract_meta.get("page_report")
    missing = doc_extract_mod.missing_pages(report)
    total = (report or {}).get("total_pages", 0)
    try:
        analysis = await run_in_threadpool(doc_analyze_mod.analyze, text, missing, total)
    except LLMBusy:
        cache.set(extract_key, {"text": text, "meta": extract_meta})
        raise
    doc_id = doc_store_mod.put(file.filename or "document", text, analysis, missing, total, owner=user_id, session_id=session_id)
    filename = file.filename or "document"
    response = {
        "doc_id": doc_id,
        "filename": filename,
        "char_count": len(text),
        "ocr": extract_meta.get("ocr", False),
        "ocr_quality": extract_meta.get("ocr_quality"),
        "page_report": report,
        **analysis,
        "disclaimer": s.disclaimer,
    }
    saved = await run_in_threadpool(
        _save_turn,
        user_id=user_id,
        conversation_id=None,
        tool="documents",
        user_text=f"Uploaded document: {filename}",
        assistant_text=analysis.get("summary") or f"Analyzed {filename}.",
        payload={**response, "document": db.document_for_saving(text, missing, total)},
        title=filename,
        session_id=session_id,
        turn_id=doc_id,
    )
    return {**response, **saved, "document_saved": saved["saved"]}


def _document(doc_id: str, user_id: str, session_id: str | None = None) -> dict:
    doc = doc_store_mod.get(doc_id, user_id)
    if doc:
        return doc
    saved = db.get_document(user_id=user_id, doc_id=doc_id)
    if not saved:
        raise HTTPException(
            status_code=404,
            detail="This document is no longer held here. Please attach it again.",
        )
    doc_store_mod.put(
        saved["filename"],
        saved["text"],
        {},
        saved["missing_pages"],
        saved["total_pages"],
        owner=user_id,
        session_id=session_id or saved["session_id"],
        doc_id=doc_id,
    )
    return doc_store_mod.get(doc_id, user_id)


@app.post("/api/doc/chat")
def doc_chat_route(body: DocChatBody, user_id: str = Depends(get_user_id)) -> dict:
    _check_length(body.question)
    doc = _document(body.doc_id, user_id, body.session_id)
    answer = doc_analyze_mod.chat(doc, body.question, doc["history"])
    doc_store_mod.append_turn(body.doc_id, "user", body.question)
    doc_store_mod.append_turn(body.doc_id, "assistant", answer)
    saved = _save_turn(
        user_id=user_id,
        conversation_id=body.conversation_id,
        tool="documents",
        user_text=body.question,
        assistant_text=answer,
        session_id=body.session_id,
    )
    return {"answer": answer, **saved, "disclaimer": get_settings().disclaimer}


@app.post("/api/doc/term")
def doc_term_route(body: DocTermBody, user_id: str = Depends(get_user_id)) -> dict:
    _check_length(body.term)
    doc = _document(body.doc_id, user_id)
    explanation = doc_analyze_mod.explain_term(doc, body.term)
    return {"term": body.term, "explanation": explanation}


@app.post("/api/case")
def case_route(body: CaseBody) -> dict:
    case = case_view_mod.get_case(
        citation=body.citation, case_name=body.case_name, highlight_id=body.highlight_id
    )
    if case is None:
        raise HTTPException(status_code=404, detail="This judgment couldn’t be found among the ones held here.")
    return case


@app.post("/api/chat")
def legal_chat_route(body: ChatBody, user_id: str = Depends(get_user_id)) -> dict:
    _check_length(body.question)
    limit = get_settings().max_question_chars
    history = [{"role": t.role, "content": t.content[:limit]} for t in body.history[-12:]]
    result = legal_qa_mod.answer(body.question, history)
    saved = _save_turn(
        user_id=user_id,
        conversation_id=body.conversation_id,
        tool="assistant",
        user_text=body.question,
        assistant_text=result.get("answer", ""),
        payload=result,
        session_id=body.session_id,
    )
    return {**result, **saved, "disclaimer": get_settings().disclaimer}


@app.post("/api/statutes")
def statutes_route(body: QueryBody, user_id: str = Depends(get_user_id)) -> dict:
    _check_length(body.question)
    result = statute_finder_mod.find(body.question)
    saved = _save_turn(
        user_id=user_id,
        conversation_id=body.conversation_id,
        tool="statutes",
        user_text=body.question,
        assistant_text=result.get("summary") or "Identified governing Acts and sections.",
        payload=result,
        session_id=body.session_id,
    )
    return {**result, **saved, "disclaimer": get_settings().disclaimer}


@app.post("/api/voice/record")
def voice_record_route(body: VoiceCallBody, user_id: str = Depends(get_user_id)) -> dict:
    tool = body.tool if body.tool in ("assistant", "predict", "statutes") else "assistant"
    payload = {"source": "voice", "voice_citations": body.citations}
    if body.spoken is not None:
        payload["spoken"] = body.spoken
    saved = _save_turn(
        user_id=user_id,
        conversation_id=body.conversation_id,
        tool=tool,
        user_text=body.question or "Voice consultation",
        assistant_text=body.summary,
        payload=payload,
        session_id=body.session_id,
    )
    return saved


@app.post("/api/save")
def save_again_route(body: SaveBody, user_id: str = Depends(get_user_id)) -> dict:
    turn = cache.pop(_unsaved_key(user_id, body.save_id))
    return _save_turn(**turn) if turn else {"saved": False}


@app.post("/api/retrieve")
def retrieve_only(body: QueryBody, _: str = Depends(get_user_id)) -> dict:
    _check_length(body.question)
    reformulated = reformulate_mod.reformulate(body.question)
    result = retrieval_mod.retrieve(reformulated, body.question)
    return {
        "reformulated_query": reformulated,
        "max_similarity": round(result.max_similarity, 4),
        "max_rerank": None if result.max_rerank is None else round(result.max_rerank, 4),
        "weak_retrieval": result.weak,
        "precedent_vote": ensemble_mod.precedent_vote(result),
        "chunks": [c.to_dict() for c in result.chunks],
    }


@app.post("/api/nearby")
def nearby_route(body: QueryBody, _: str = Depends(get_user_id)) -> dict:
    text = body.question.strip()[:800]
    if not text:
        return {"citations": []}
    citations = retrieval_mod.nearby(text, 6)
    if citations is None:
        raise HTTPException(status_code=503, detail="The closest judgments can’t be ranked right now.")
    return {"citations": citations}


def _top_of(pool: "retrieval_mod.RetrievalResult", k: int) -> "retrieval_mod.RetrievalResult":
    chunks = pool.chunks[:k]
    return retrieval_mod.RetrievalResult(
        chunks=chunks, max_similarity=max((c.similarity_score for c in chunks), default=0.0)
    )


def compute_legal_prediction(question: str, party_role: str | None = None) -> tuple[dict, dict]:
    s = get_settings()
    log.info("Legal prediction pipeline start (parallel=%s)", s.parallel_signals)

    with log_stage(log, "reformulate"):
        reformulated = reformulate_mod.reformulate(question)

    clf_text = f"{question}\n\n{reformulated}".strip()
    pool_k = max(s.top_k, s.standing_pool_k)
    if s.parallel_signals:
        with log_stage(log, "retrieve+classifier (parallel)") as st:
            out = parallel.run_parallel(
                {
                    "retrieve": lambda: retrieval_mod.retrieve(reformulated, question, top_k=pool_k),
                    "classifier": lambda: classifier_mod.predict_win(clf_text),
                }
            )
            pool, clf = out["retrieve"], out["classifier"]
            result = _top_of(pool, s.top_k)
            st["chunks"] = len(result.chunks)
    else:
        with log_stage(log, "retrieve") as st:
            pool = retrieval_mod.retrieve(reformulated, question, top_k=pool_k)
            result = _top_of(pool, s.top_k)
            st["chunks"] = len(result.chunks)
        with log_stage(log, "classifier"):
            clf = classifier_mod.predict_win(clf_text)

    with log_stage(log, "precedent_vote"):
        precedent = ensemble_mod.precedent_vote(result)

    with log_stage(log, "predict_validated"):
        prediction, validation = predict_mod.predict_validated(
            reformulated,
            question,
            result,
            precedent=precedent,
            classifier=clf,
            party_role=party_role,
        )
    prediction["_model_version"] = predict_mod.MODEL_VERSION
    vstatus = validation.get("status") or "unverified"
    sources_only = validator_mod.must_withhold(validation)

    with log_stage(log, "verify"):
        prediction = verify_mod.verify(prediction, result)
    if prediction["verification"].get("hedged") and vstatus == "verified":
        vstatus = "caution"
        validation = {
            **validation,
            "status": "caution",
            "status_reason": prediction["verification"].get("hedge_reason") or "issues_remain",
            "flagged": [
                "The analysis did not rely on any retrieved judgment, so its conclusions could not be checked against case law."
                if prediction["verification"].get("hedge_reason") == "no_citations"
                else "No closely matching judgments were found, so the analysis could not be checked against case law."
            ],
        }

    if vstatus == "caution" and prediction.get("confidence") == "high":
        prediction["confidence"] = "medium"
        validation = {**validation, "confidence_capped_to": "medium"}

    with log_stage(log, "ensemble.combine") as st:
        combined = ensemble_mod.combine(
            precedent=precedent,
            llm_outcome=prediction["likely_outcome"],
            classifier=clf,
            llm_confidence=prediction.get("confidence"),
        )
        st["outcome"] = prediction.get("likely_outcome")
        st["confidence"] = prediction.get("confidence")
    prediction_signals = {
        "precedent_vote": precedent,
        "llm_forecast": {
            "likely_outcome": prediction["likely_outcome"],
            "label": ensemble_mod.llm_outcome_to_label(prediction["likely_outcome"]),
        },
        "classifier": clf,
        **combined,
    }

    if prediction["verification"].get("hedged"):
        prediction_signals["confidence"] = "low"

    _CONF_RANK = {"low": 0, "medium": 1, "high": 2}
    _reconciled = min(
        prediction_signals["confidence"],
        prediction.get("confidence", "low"),
        key=lambda c: _CONF_RANK.get(c, 0),
    )
    prediction["confidence"] = _reconciled
    prediction_signals["confidence"] = _reconciled

    _llm_label = ensemble_mod.llm_outcome_to_label(prediction["likely_outcome"])
    _final_label = prediction_signals.get("final_label")
    _hedged = prediction["verification"].get("hedged")
    _contradicts = (
        _llm_label is not None and _final_label is not None and _llm_label != _final_label
    )
    if _hedged or prediction_signals.get("final_win_probability") is None or _contradicts:
        prediction_signals["final_win_probability"] = None
        prediction_signals["final_label"] = None
        if _contradicts and not _hedged:
            prediction_signals["note"] = (
                "The written analysis and the analogous decided cases point in "
                "different directions, so no single percentage is shown; treat this "
                "as genuinely uncertain."
            )

    with log_stage(log, "ensemble.standing") as st:
        standing = ensemble_mod.standing(
            pool=pool,
            question=question,
            party_role=party_role,
            classifier=clf,
            llm_outcome=prediction["likely_outcome"],
            hedged=bool(_hedged) or vstatus == "unverified",
        )
        st["lean"] = standing["lean"]
        st["analogues"] = standing["counts"]["analogues"]

    response = {
        "category": "legal",
        "situation_summary": prediction["situation_summary"],
        "likely_outcome": prediction["likely_outcome"],
        "confidence": prediction["confidence"],
        "standing": standing,
        "prediction_signals": prediction_signals,
        "reasoning": prediction["reasoning"],
        "key_factors": prediction.get("key_factors", []),
        "what_would_strengthen": prediction.get("what_would_strengthen", []),
        "cited_cases": prediction["cited_cases"],
        "verification": prediction["verification"],
        "validation": validation,
        "verification_status": vstatus,
        "sources_only": sources_only,
        "disclaimer": s.disclaimer,
    }
    if sources_only:
        response.update({
            "situation_summary": "",
            "likely_outcome": "Uncertain",
            "confidence": "low",
            "reasoning": "",
            "key_factors": [],
            "what_would_strengthen": [],
            "cited_cases": [],
            "sources": verify_mod.source_passages(result),
            "notice": verify_mod.sources_only_notice(
                validation.get("status_reason"), validation.get("retry_after")
            ),
        })
    return response, prediction


@app.post("/api/query")
def query(body: QueryBody, user_id: str = Depends(get_user_id)) -> dict:
    s = get_settings()
    question = body.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Please write something first.")
    _check_length(question)

    route = router_mod.classify(question)
    category = route["category"]

    if body.follow_up and category != "legal":
        return {"category": category, "follow_up": True, "conversation_id": body.conversation_id}

    if category == "not_legal":
        return {
            "category": "not_legal",
            "conversation_id": body.conversation_id,
            "message": (
                "Hi! I'm Legally AI, and I help with Indian legal matters. Tell me what "
                "happened, ask a legal question, or attach a document and I'll take a look."
            ),
        }

    if category == "general_legal":
        gl_key = "general|" + _answer_cache_key(question)
        gl = cache.get(gl_key)
        if not gl:
            try:
                answer = complete(
                    model=s.reasoning_model,
                    system=load_prompt("general_legal_v2.txt"),
                    user=question,
                    temperature=0.0,
                    max_tokens=1000,
                    reasoning_effort="low",
                    seed=s.llm_seed,
                ).strip()
                gl = {"category": "general_legal", "answer": answer, "disclaimer": s.disclaimer}
                cache.set(gl_key, gl)
            except LLMBusy:
                raise
            except Exception as e:  # noqa: BLE001
                log.error("general_legal answer failed: %s", e)
                gl = {
                    "category": "general_legal",
                    "answer": "I'm unable to answer that right now. Please try again shortly.",
                    "disclaimer": s.disclaimer,
                }
        saved = _save_turn(
            user_id=user_id,
            conversation_id=body.conversation_id,
            tool="predict",
            user_text=question,
            assistant_text=gl["answer"],
            payload=gl,
            session_id=body.session_id,
        )
        return {**gl, **saved}

    cache_key = _answer_cache_key(question, body.party_role)
    cached = cache.get(cache_key)
    if cached:
        case_id = db.persist_query(
            user_id=user_id,
            raw_text=question,
            prediction={**cached, "_model_version": predict_mod.MODEL_VERSION},
        )
        response = {**cached, "case_id": case_id}
        saved = _save_turn(
            user_id=user_id,
            conversation_id=body.conversation_id,
            tool="predict",
            user_text=question,
            assistant_text=response.get("situation_summary") or response.get("notice", ""),
            payload=response,
            case_id=case_id,
            session_id=body.session_id,
        )
        return {**response, **saved}

    response, prediction = compute_legal_prediction(question, party_role=body.party_role)

    case_id = db.persist_query(user_id=user_id, raw_text=question, prediction=prediction)
    if response.get("verification_status") != "unverified":
        cache.set(cache_key, {k: v for k, v in response.items() if k != "case_id"})
    response["case_id"] = case_id
    saved = _save_turn(
        user_id=user_id,
        conversation_id=body.conversation_id,
        tool="predict",
        user_text=question,
        assistant_text=response["situation_summary"] or response.get("notice", ""),
        payload=response,
        case_id=case_id,
        session_id=body.session_id,
    )
    return {**response, **saved}


@app.get("/api/sessions")
def sessions(user_id: str = Depends(get_user_id)) -> dict:
    return {"sessions": db.list_sessions(user_id)}


@app.get("/api/sessions/{session_id}")
def session_detail(session_id: str, user_id: str = Depends(get_user_id)) -> dict:
    sess = db.get_session(user_id=user_id, session_id=session_id)
    if sess is None:
        raise _no_matter()
    return sess


def _no_matter() -> HTTPException:
    return HTTPException(status_code=404, detail="This matter couldn’t be found in your account.")


@app.patch("/api/sessions/{session_id}")
def rename_session_route(session_id: str, body: TitleBody, user_id: str = Depends(get_user_id)) -> dict:
    title = " ".join(body.title.replace("\x00", "").split())
    if not title:
        raise HTTPException(status_code=400, detail="Please write a name first.")
    if len(title) > _MAX_TITLE:
        raise HTTPException(status_code=400, detail=f"Please keep the name under {_MAX_TITLE} characters.")
    if not db.rename_session(user_id=user_id, session_id=session_id, title=title):
        raise _no_matter()
    return {"title": title}


@app.delete("/api/sessions/{session_id}")
def delete_session_route(session_id: str, user_id: str = Depends(get_user_id)) -> dict:
    key = _deleted_key(user_id, session_id)
    cache.set(key, {"at": time.monotonic()})
    try:
        found = db.delete_session(user_id=user_id, session_id=session_id)
    except db.StoreError:
        cache.pop(key)
        raise
    if not found:
        cache.pop(key)
        raise _no_matter()
    doc_store_mod.forget(user_id, session_id)
    return {"deleted": True}
