# ─────────────────────────────────────────────────────────────────────────────
# My-Starzy-Github- — Docker Image
# Multi-stage build for minimal production image
# ─────────────────────────────────────────────────────────────────────────────

FROM python:3.11-slim AS base

# System dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# ── Install Python dependencies ───────────────────────────────────────────────
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# ── Copy application code ─────────────────────────────────────────────────────
COPY . .

# ── Create data directories ───────────────────────────────────────────────────
RUN mkdir -p data/checkpoints data/cache data/exports

# ── Environment defaults ──────────────────────────────────────────────────────
ENV PORT=8080
ENV HOST=0.0.0.0
ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1

# ── Health check ──────────────────────────────────────────────────────────────
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:${PORT}/api/health || exit 1

# ── Expose port ───────────────────────────────────────────────────────────────
EXPOSE 8080

# ── Start server ──────────────────────────────────────────────────────────────
CMD ["python", "run.py"]
