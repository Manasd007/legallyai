from __future__ import annotations

import hashlib
import itertools
import logging
import math
import os
import re
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from model_loading import load_once

log = logging.getLogger("legally.lexical")

_TOKEN = re.compile(r"[a-z0-9]+")
K1, B, EPSILON = 1.5, 0.75, 0.25
_FORMAT = "bm25-okapi-v1"


def tokenize(text: str) -> list[str]:
    return _TOKEN.findall((text or "").lower())


@dataclass
class _Index:
    vocab: dict[str, int]
    idf: np.ndarray
    offsets: np.ndarray
    docs: np.ndarray
    tfs: np.ndarray
    doc_len: np.ndarray
    avgdl: float
    n: int

    def get_scores(self, query_tokens: list[str]) -> np.ndarray:
        score = np.zeros(self.n)
        for q in query_tokens:
            t = self.vocab.get(q)
            if t is None:
                continue
            idf = float(self.idf[t]) or 0
            lo, hi = self.offsets[t], self.offsets[t + 1]
            d = self.docs[lo:hi]
            f = self.tfs[lo:hi]
            dl = self.doc_len[d]
            score[d] += idf * (f * (K1 + 1) / (f + K1 * (1 - B + B * dl / self.avgdl)))
        return score


def _texts() -> list[str]:
    from retrieval import _load_index

    _, meta = _load_index()
    return [str(t or "") for t in meta["chunk_text"].tolist()]


def _fingerprint(texts: list[str]) -> str:
    h = hashlib.blake2b(digest_size=16)
    h.update(_FORMAT.encode())
    h.update(str(len(texts)).encode())
    for t in texts:
        h.update(t.encode("utf-8", "surrogatepass"))
        h.update(b"\x00")
    return h.hexdigest()


def _cache_dir() -> Path:
    candidates = []
    if os.environ.get("BM25_CACHE_DIR"):
        candidates.append(Path(os.environ["BM25_CACHE_DIR"]))
    candidates.append(Path(__file__).resolve().parent.parent / "data" / "cache")
    candidates.append(Path(tempfile.gettempdir()) / "legally-cache")
    for c in candidates:
        try:
            c.mkdir(parents=True, exist_ok=True)
            probe = c / ".write-test"
            probe.write_text("ok")
            probe.unlink()
            return c
        except OSError:
            continue
    return Path(tempfile.gettempdir())


def _build_arrays(texts: list[str]) -> _Index:
    import pandas as pd

    findall = _TOKEN.findall
    toks = [findall(t.lower()) for t in texts]
    doc_len = np.fromiter((len(x) for x in toks), dtype=np.int64, count=len(toks))
    n = len(texts)

    flat = np.fromiter(itertools.chain.from_iterable(toks), dtype=object, count=int(doc_len.sum()))
    del toks
    doc_of_tok = np.repeat(np.arange(n, dtype=np.int64), doc_len)
    codes, uniques = pd.factorize(flat, sort=False)
    del flat
    V = len(uniques)

    key = doc_of_tok * V + codes.astype(np.int64)
    ukey, tf = np.unique(key, return_counts=True)
    post_doc = ukey // V
    post_term = ukey % V
    order = np.argsort(post_term, kind="stable")
    docs = post_doc[order].astype(np.int32)
    tfs = tf[order].astype(np.float64)
    df = np.bincount(post_term, minlength=V)
    offsets = np.zeros(V + 1, dtype=np.int64)
    np.cumsum(df, out=offsets[1:])

    idf = np.empty(V, dtype=np.float64)
    idf_sum = 0.0
    negative = []
    for t in range(V):
        freq = int(df[t])
        v = math.log(n - freq + 0.5) - math.log(freq + 0.5)
        idf[t] = v
        idf_sum += v
        if v < 0:
            negative.append(t)
    eps = EPSILON * (idf_sum / V)
    if negative:
        idf[np.array(negative)] = eps

    avgdl = int(doc_len.sum()) / n
    vocab = {str(w): i for i, w in enumerate(uniques)}
    return _Index(vocab, idf, offsets, docs, tfs, doc_len, avgdl, n)


def _save(ix: _Index, path: Path, fp: str) -> None:
    tmp = path.with_name(path.stem + ".tmp.npz")
    words = np.array(sorted(ix.vocab, key=ix.vocab.__getitem__), dtype=str)
    np.savez(
        tmp,
        fingerprint=np.array(fp),
        words=words,
        idf=ix.idf,
        offsets=ix.offsets,
        docs=ix.docs,
        tfs=ix.tfs.astype(np.uint16) if ix.tfs.max(initial=0) < 65535 else ix.tfs,
        doc_len=ix.doc_len,
        avgdl=np.array(ix.avgdl),
    )
    os.replace(tmp, path)


def _load(path: Path, fp: str) -> _Index | None:
    try:
        with np.load(path, allow_pickle=False) as z:
            if str(z["fingerprint"]) != fp:
                return None
            words = z["words"]
            return _Index(
                vocab={str(w): i for i, w in enumerate(words.tolist())},
                idf=z["idf"],
                offsets=z["offsets"],
                docs=z["docs"],
                tfs=z["tfs"].astype(np.float64),
                doc_len=z["doc_len"],
                avgdl=float(z["avgdl"]),
                n=len(z["doc_len"]),
            )
    except (OSError, KeyError, ValueError) as e:
        log.warning("BM25 cache unreadable (%s); rebuilding.", e)
        return None


@load_once
def _build() -> tuple[_Index, int]:
    t0 = time.perf_counter()
    texts = _texts()
    fp = _fingerprint(texts)
    path = _cache_dir() / f"bm25_{fp}.npz"
    if path.exists():
        ix = _load(path, fp)
        if ix is not None:
            log.info("Loaded BM25 index from cache (%d chunks) in %.1fs.", ix.n, time.perf_counter() - t0)
            return ix, ix.n
    ix = _build_arrays(texts)
    log.info("Built BM25 lexical index over %d chunks in %.1fs.", ix.n, time.perf_counter() - t0)
    try:
        _save(ix, path, fp)
        for old in path.parent.glob("bm25_*.npz"):
            if old != path:
                old.unlink(missing_ok=True)
    except OSError as e:
        log.warning("Could not cache BM25 index to %s (%s); will rebuild next boot.", path, e)
    return ix, ix.n


def search(query: str, top_n: int) -> list[tuple[int, float]]:
    try:
        toks = tokenize(query)
        if not toks:
            return []
        ix, n = _build()
        scores = ix.get_scores(toks)
        k = min(top_n, n)
        nz = np.flatnonzero(scores > 0.0)
        top = nz[np.argsort(-scores[nz], kind="stable")][:k]
        return [(int(i), float(scores[i])) for i in top]
    except Exception as e:  # noqa: BLE001
        log.warning("BM25 search failed (%s); dense-only for this query.", e)
        return []
