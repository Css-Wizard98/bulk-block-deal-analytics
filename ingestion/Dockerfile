FROM python:3.11-slim

WORKDIR /app
COPY pyproject.toml ./
COPY src ./src

RUN pip install --no-cache-dir .

# Real entrypoint: the daily fetch job (PRD §2 G2, ~10pm IST). Scheduling
# itself (the actual crontab entry) is Agent 4's job (Phase 1) -- this
# image just needs to run `ingestion-daily` when invoked. The one-time
# backfill (`ingestion-backfill`) and the periodic FPI reference-cache
# refresh (`ingestion-refresh-fpi-cache`) are run ad hoc / on their own
# schedule, not as this image's default CMD, since they're not "every
# container start" jobs.
CMD ["ingestion-daily"]
