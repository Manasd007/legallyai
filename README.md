# Legally AI

**A precedent-grounded legal assistant for Indian law.** Describe a legal situation in plain
words - or upload a contract, notice, or court order - and see how similar Supreme Court
appeals ended, with **every cited judgment matched against the indexed corpus** and open to
read at the passage the answer used.

> Research/educational tool, not legal advice.

---

## Features

### ⚖️ Case assessment
Describe what happened and see how similar appeals ended: how many were allowed, dismissed or
ended in between, read for your side of the case. Below the count come **which facts help or
hurt you**, what would strengthen the case, and the judgments themselves. No win percentage is
shown, and when too few judgments match or the signals disagree, it gives no outlook and says why.

### 🔍 Citations you can open
AI tools are known for inventing case law. Here, every case the model cites is matched against
the retrieved judgments, and anything that can't be matched is removed. One click opens the
**full judgment at the passage the answer relied on**.

### ✅ A second model checks the answer
Assessments and case-law answers are compared with their sources by a different model before
they are shown. If it finds problems, the answer is rewritten once and checked again. If the
check can't run, the written answer is held back and only the judgments are shown. Statute
lists, document readings, voice calls and general explanations are not checked this way, and
the interface says so.

### 📄 Document analysis with OCR
Upload a PDF, DOCX, image, or scan. Scans are read on the server by a local OCR model
(Devanagari and Latin script), with a vision LLM as the fallback for pages it can't read well.
Pages that couldn't be read are named. The analyzer returns where you stand, deadlines with
urgency levels, amounts, obligations, risks, recommended actions, and a **plain-English
glossary** of the legal words found in the document. Then ask questions about it - answers are
grounded only in its text and cite the specific clause.

### 💬 Legal Q&A with cited answers
Conversational RAG over the case-law corpus. Follow-up questions carry context, judgments the
answer cites are listed apart from ones the search only turned up, and a per-turn intake
classifier keeps greetings and meta-questions from triggering retrieval.

### 📚 Statute finder
From a plain-language situation to the governing Acts and sections - each explained in
everyday language and linked to real judgments that applied it. The model is forbidden from
fabricating section numbers: it prefers provisions that appear in the retrieved cases.

### 🎙 Talk to it instead of typing
A mic button in the composer opens a real-time voice conversation in Hindi, English or
Hinglish - interruptible, grounded in the same judgments, answering out loud. Hang up and
the written summary with citations lands in the chat you were already having, so the
matter carries straight on in text.

### 🗂 One workspace, one matter
The three tools share a session: describe your situation once and it follows you across
tabs. Voice is a fourth way into the same matter, not a separate silo. Matters are saved
per user (Supabase auth + Postgres with row-level security) and can be reopened, renamed
or deleted.

### 📖 A library you can browse
The home page draws all 2,000 judgments as law reports on a shelf, coloured by how each appeal
ended. Anyone can search them by name, year or citation and read them without signing in.

---

## The outlook method (the interesting part)

Never ship a bare LLM guess. The outlook comes from **three signals looked at separately**:

| Signal | What it is |
|---|---|
| **Similar appeals** | The recorded outcomes of the closest retrieved judgments, counted for the user's side |
| **Trained classifier** | InLegalBERT fine-tuned on PredEx (10.9k labeled Indian judgments); only its direction is used |
| **Written analysis** | A grounded reasoning pass over the retrieved judgments - allowed to abstain |

The count sets the direction. An outlook needs at least 5 comparable judgments, and a lean needs
65% of the decided ones to point the same way; anything closer is called mixed. If either of the
other two signals points against the count, or the analysis couldn't be checked, no outlook is
given and the reason is stated.

**Classifier evaluation** (held-out PredEx test split, n=1,217): accuracy **0.610**,
macro-F1 **0.605** - at the ceiling of the realistic band for a 512-token encoder on this
benchmark, and independently confirmed by a cross-dataset retrain on NyayaAnumana. That is too
weak to show as a percentage, which is why it can only confirm or block an outlook.

---

## Architecture

Two phases, so the runtime stays free-tier friendly:

```
BUILD TIME (offline, GPU)                      RUNTIME (CPU + free API tiers)
─────────────────────────                      ──────────────────────────────
AWS Open Data SC judgments                     Next.js frontend (Vercel)
  → PDF text extraction                          → /api/* proxied to FastAPI
  → role-aware chunking                        FastAPI backend
    (Facts/Issues/Ratio/Holding)                 → intake router → reformulate
  → InLegalBERT embeddings                       → FAISS + BM25 retrieval → rerank
  → FAISS index (88,988 vectors)                 → write → second model checks
  → classifier fine-tune (PredEx)                → Supabase (auth + history)
  → artifacts pushed to HF Hub  ────────────►    artifacts pulled on startup
```

- **Corpus:** 2,000 Indian Supreme Court judgments (2015–2024, CC-BY-4.0), chunked into
  88,988 role-tagged passages. Ratio/Holding segments are up-weighted - they carry the
  decided outcome.
- **Retrieval** is hybrid: InLegalBERT vectors and BM25 are fused by reciprocal rank, then a
  cross-encoder reranks the top 40 passages and supporting passages are added per case.
- **Outcome labels** come from the source metadata. `pipeline/check_outcomes.py` compares them with
  each judgment's own closing line; the 18 it found wrong are corrected in
  `backend/outcome_fixes.json`, applied when the index loads.
- **Artifacts on Hugging Face Hub**, version-pinned: the backend downloads the index and
  classifier on first boot ([corpus index](https://huggingface.co/datasets/ManasDubey/legally-ai-corpus-index) ·
  [classifier](https://huggingface.co/ManasDubey/legally-ai-predex-classifier)). Corpus
  expansion is a one-env-var bump (`CORPUS_REVISION=v2`), no code change.
- **LLM routing** through LiteLLM: a small Groq model for the router/reformulator, a larger
  one for grounded reasoning, and a third that reviews drafts it never wrote. All model IDs
  live in env config - free tiers change, logic doesn't.
- **Rate limits** are handled per model: a full model hands over to the next, all steps of a
  question share one waiting time (`LLM_MAX_WAIT_SECONDS`), and a retry reuses a finished draft.
- **Prompt-injection defense** on uploads: untrusted-document delimiters with sanitization,
  a server-side injection heuristic, and prompts that treat document text as inert data.
- **Voice is a third process**, not a third module. A fully streaming Pipecat pipeline -
  `mic → Deepgram Nova-3 STT → transcript repair → Silero VAD + Hinglish-adaptive endpointing
  → Groq gpt-oss-20b (tool: legal_search → POST /api/retrieve) → Edge TTS → speaker` - runs a
  real-time, interruptible conversation in Hindi, English or Hinglish under a **≤800 ms P50 /
  ≤1200 ms P95 end-to-end** budget, with per-turn P50/P95 telemetry. Those deadlines mean it
  can't share a core with FAISS + InLegalBERT, and its sticky WebRTC connections don't fit the
  backend's stateless horizontal scaling. It calls `/api/retrieve` rather than `/api/chat` -
  retrieval returns raw chunks with no nested LLM call, so the voice model composes the spoken
  answer itself instead of paying a second round-trip mid-sentence. On hang-up it posts a
  written summary with verified citations to `/api/voice/record`, which files it into the tab's
  thread so the matter continues in text.

---

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, Tailwind; the shelves are plain canvas and WebGL2 |
| Backend | FastAPI, LiteLLM (Groq by default), FAISS, BM25, cross-encoder reranker, PyMuPDF, RapidOCR |
| Voice | Pipecat streaming pipeline over aiortc/WebRTC · Deepgram Nova-3 STT (multilingual) · Silero VAD + Hinglish-adaptive endpointing · legal-term transcript repair · Groq gpt-oss-20b · Edge TTS (`hi-IN-SwaraNeural`, native Hindi) |
| ML | InLegalBERT embeddings (768-d) + PredEx-fine-tuned classifier (PyTorch/Transformers) |
| Data | Supabase (Auth + Postgres + RLS), Hugging Face Hub for artifacts |
| Pipeline | boto3 (AWS Open Data), Colab notebooks for GPU builds |

## API surface

| Endpoint | Purpose |
|---|---|
| `POST /api/query` | Full assessment: route → reformulate → retrieve → write → check |
| `POST /api/chat` | Conversational case-law Q&A (per-turn intake: smalltalk / general / grounded) |
| `POST /api/statutes` | Governing Acts & sections for a situation |
| `POST /api/doc/analyze` | Upload + extract (OCR fallback) + advisory breakdown |
| `POST /api/doc/chat` · `/api/doc/term` | Document-grounded chat and term explanations |
| `POST /api/case` | Full judgment reconstruction with the cited passage flagged |
| `POST /api/retrieve` | Raw reformulate + retrieve, no prediction - the seam the voice service calls |
| `POST /api/nearby` | The closest judgments while the user is still typing (no LLM call) |
| `POST /api/voice/record` | File a finished voice call into the session's Q&A thread |
| `POST /api/save` | Save a turn again after the first attempt failed |
| `GET /api/sessions` · `GET/PATCH/DELETE /api/sessions/{id}` | List, reopen, rename or delete the user's matters |
| `GET /api/health` | Readiness |

The voice service runs its own API on port 7860 (`POST /api/offer` for WebRTC signalling,
`WS /ws/events/{session}` for live transcript, `POST /api/summary/{session}` for the post-call
summary, plus `GET /api/health` and `GET /api/metrics` for readiness and P50/P95 latency). The
browser reaches it directly - Next.js rewrites don't proxy WebSockets.

---

## Run it locally

**Backend** (Python 3.11):
```bash
cd backend
python -m venv .venv && .venv/Scripts/activate    # Linux/mac: source .venv/bin/activate
pip install -r requirements.txt
cp ../.env.example .env                           # add GROQ_API_KEY; Supabase optional locally
uvicorn main:app --port 8000
```
Without local index files, set `HF_NAMESPACE=ManasDubey` in `.env` and the backend pulls the
corpus index + classifier from the Hub on startup. Auth is skipped locally when Supabase
isn't configured; once `SUPABASE_URL` is set, every route except `/api/health` and `/api/case`
returns 401 without a valid sign-in token.

**Frontend:**
```bash
cd frontend
npm install
cp .env.local.example .env.local                  # Supabase public keys (optional locally)
npm run dev
```

**Voice** (optional - the mic button hides itself if `NEXT_PUBLIC_VOICE_URL` is unset):
```bash
cd voice
python -m venv .venv && .venv/Scripts/pip install -r requirements.txt
cp .env.example .env                              # DEEPGRAM_API_KEY + GROQ_API_KEY
.venv/Scripts/python -m uvicorn server.main:app --port 7860
```
Runs as its own process on purpose: WebRTC needs sticky, long-lived connections and
real-time CPU, while the backend is stateless and already holds FAISS + InLegalBERT in
memory. It reaches the backend over `RAG_BASE_URL`, passing on the caller's sign-in token,
and needs the frontend origin in `ALLOWED_ORIGINS`.

**Tests:**
```bash
cd backend && python -m unittest discover -s tests
cd voice && python -m unittest discover -s tests
cd frontend && npm run typecheck && npm run build
```

**Rebuilding the shelf** (after the index changes; stops if a label contradicts its judgment):
```bash
python pipeline/build_shelf.py
```

## Repository layout

```
backend/     FastAPI app - retrieval, ensemble, verification, docs, Q&A, statutes
  prompts/   versioned prompt templates (system/user split, grounding rules)
  tests/     backend tests, run against an in-memory store
frontend/    Next.js app - landing page + tabbed workspace
voice/       Legally AI Voice - real-time Hinglish voice agent (Pipecat/WebRTC), own process
pipeline/    offline: corpus download, chunk/embed/index, outcome check, shelf data, classifier training + eval
sql/         Supabase schema (row-level security)
huggingface/ README cards for the hosted artifacts
samples/     sample legal documents for trying the document analyzer
```

## Data & attribution

- Judgments from the [Indian Supreme Court Judgments](https://registry.opendata.aws/indian-supreme-court-judgments/)
  AWS Open Data collection (Open Justice India, **CC-BY-4.0**).
- [InLegalBERT](https://huggingface.co/law-ai/InLegalBERT) (MIT) ·
  [PredEx](https://huggingface.co/datasets/L-NLProc/PredEx) (Apache-2.0, [paper](https://arxiv.org/abs/2406.04136)).
- Hosted artifacts: corpus index (CC-BY-4.0) · classifier (Apache-2.0).
