#!/usr/bin/env bash
#
# Nightly Postgres backup -> S3, per PRD §13:
#   "Backups: Nightly pg_dump pushed to S3 (pennies/month) so data survives
#    even if the EC2 instance/disk is lost."
#
# Runs ON THE EC2 HOST (not inside a container) via `docker compose exec`,
# so it can shell out to `aws s3 cp` using the host's AWS CLI + IAM
# credentials without needing to bake AWS credentials into any Docker image.
# Scheduled via host crontab — see the crontab line + reasoning at the
# bottom of this file and in infra/backup/README.md.
#
# Exit codes: 0 = success, non-zero = failure (so cron mail / a wrapping
# monitor can detect it). Every failure path below writes to stderr, which
# the crontab entry redirects to the same log file as stdout.

set -euo pipefail

# --- Configuration --------------------------------------------------------
# All of these are read from environment variables so this script has no
# hardcoded secrets and can be tested locally against a different bucket/
# container name without editing the script. Set real values in
# /home/ubuntu/bulk-block-deal-analytics/.env (see infra/backup/README.md)
# and `source` it from the crontab line, or export them in the invoking
# shell/crontab directly.

COMPOSE_PROJECT_DIR="${COMPOSE_PROJECT_DIR:-/home/ubuntu/bulk-block-deal-analytics}"
POSTGRES_SERVICE="${POSTGRES_SERVICE:-postgres}"
POSTGRES_USER="${POSTGRES_USER:-bulkblock}"
POSTGRES_DB="${POSTGRES_DB:-bulk_block_deals}"
S3_BUCKET="${S3_BACKUP_BUCKET:?S3_BACKUP_BUCKET env var must be set — e.g. s3://bulk-block-deal-analytics-backups}"
BACKUP_LOCAL_DIR="${BACKUP_LOCAL_DIR:-/home/ubuntu/pg_backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"

timestamp="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
dump_filename="bulk_block_deals_${timestamp}.sql.gz"
local_path="${BACKUP_LOCAL_DIR}/${dump_filename}"

mkdir -p "${BACKUP_LOCAL_DIR}"

echo "[$(date -u +%FT%TZ)] Starting pg_dump for ${POSTGRES_DB} -> ${local_path}"

# `docker compose exec -T` (no TTY) runs pg_dump *inside* the running
# postgres container, using the same Postgres version's own pg_dump binary
# (avoids any host/container pg_dump version-mismatch risk), and streams
# the plain-SQL dump out to the host, compressed with gzip on the way.
if ! docker compose --project-directory "${COMPOSE_PROJECT_DIR}" exec -T "${POSTGRES_SERVICE}" \
    pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" --format=plain --no-owner --no-privileges \
    | gzip -9 > "${local_path}"; then
  echo "[$(date -u +%FT%TZ)] ERROR: pg_dump failed" >&2
  rm -f "${local_path}"
  exit 1
fi

dump_size_bytes=$(stat -c%s "${local_path}" 2>/dev/null || stat -f%z "${local_path}")
if [ "${dump_size_bytes}" -lt 1024 ]; then
  # A real dump of this schema (5 tables + enums) is never under 1KB even
  # empty — a suspiciously tiny file means pg_dump silently produced
  # near-nothing (e.g. wrong DB name, auth failure that still exited 0
  # somehow). Treat as failure rather than uploading a bad backup.
  echo "[$(date -u +%FT%TZ)] ERROR: dump file suspiciously small (${dump_size_bytes} bytes) — not uploading" >&2
  exit 1
fi

echo "[$(date -u +%FT%TZ)] pg_dump OK (${dump_size_bytes} bytes). Uploading to ${S3_BUCKET}/${dump_filename}"

if ! aws s3 cp "${local_path}" "${S3_BUCKET}/${dump_filename}" --only-show-errors; then
  echo "[$(date -u +%FT%TZ)] ERROR: S3 upload failed — local dump retained at ${local_path} for manual retry" >&2
  exit 1
fi

echo "[$(date -u +%FT%TZ)] Upload OK."

# Prune local copies older than RETENTION_DAYS — S3 is the durable copy;
# the local disk copy is just a same-night fallback if the upload step
# above needs a manual retry, not a long-term archive (EBS costs more than
# S3, and PRD §13 is explicit that the EC2 disk is not the durable store).
find "${BACKUP_LOCAL_DIR}" -name 'bulk_block_deals_*.sql.gz' -mtime +"${RETENTION_DAYS}" -delete

echo "[$(date -u +%FT%TZ)] Done."
