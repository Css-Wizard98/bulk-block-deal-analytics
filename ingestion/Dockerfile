FROM python:3.11-slim

WORKDIR /app
COPY pyproject.toml ./
COPY src ./src

RUN pip install --no-cache-dir .

# Phase 0 placeholder entrypoint: no backfill/daily logic exists yet
# (see README.md). Real scheduling (cron for the ~10pm IST daily job) is
# Agent 4's job in Phase 1, once Agent 1 has real scripts to call.
CMD ["python", "-c", "import ingestion; print(f'ingestion package placeholder v{ingestion.__version__} — no jobs implemented yet')"]
