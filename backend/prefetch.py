from __future__ import annotations

import logging
import sys
import time

logging.basicConfig(level=logging.INFO, format="prefetch: %(message)s")
log = logging.getLogger("prefetch")


def main() -> int:
    from config import get_settings

    s = get_settings()
    if not s.corpus_repo:
        log.warning("HF_NAMESPACE / CORPUS_REPO not set at build time; skipping prefetch.")
        return 0

    import classifier
    import embeddings
    import lexical
    import rerank
    import retrieval

    steps = [
        ("FAISS index + chunk metadata", retrieval._load_index),
        ("embedding model", embeddings._load_model),
        ("BM25 index", lexical._build),
        ("cross-encoder reranker", rerank._load),
        ("outcome classifier", classifier._load),
    ]
    for name, fn in steps:
        t0 = time.perf_counter()
        try:
            ok = fn() is not None
            log.info("%-30s %s in %.1fs", name, "ready" if ok else "unavailable", time.perf_counter() - t0)
        except Exception as e:  # noqa: BLE001
            log.warning("%-30s FAILED (%s); will load at runtime instead", name, e)
    return 0


if __name__ == "__main__":
    sys.exit(main())
