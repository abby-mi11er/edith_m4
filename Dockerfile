FROM python:3.13-slim

WORKDIR /app

# System dependencies for PDF extraction + health checks
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    poppler-utils \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY server/ server/
COPY edith/ edith/
COPY pipelines/ pipelines/
COPY chroma_index.py .

# Expose API port
EXPOSE 8000

# Health check — curl is more reliable than Python in slim containers
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD curl -f http://localhost:8000/api/status || exit 1

# Run with uvicorn (production settings)
CMD ["python", "-m", "uvicorn", "server.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
