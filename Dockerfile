FROM python:3.11-slim

RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -m -u 1000 user
USER user
ENV HOME=/home/user \
    PATH=/home/user/.local/bin:$PATH \
    HF_HOME=/home/user/.cache/huggingface \
    BM25_CACHE_DIR=/home/user/.cache/legally \
    KMP_DUPLICATE_LIB_OK=TRUE

WORKDIR /app

COPY --chown=user backend/requirements.txt .
RUN pip install --no-cache-dir --user torch --index-url https://download.pytorch.org/whl/cpu \
    && pip install --no-cache-dir --user -r requirements.txt

COPY --chown=user backend/ .

RUN python -c "import ocr; ocr.warm()"
ARG HF_NAMESPACE=""
RUN python prefetch.py

EXPOSE 7860

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "7860"]
