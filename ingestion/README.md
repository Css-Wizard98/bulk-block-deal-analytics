# Ingestion Service

Python service that owns NSE data acquisition and HNI/institutional
classification for the Bulk/Block Deal Analytics Platform.

This is a Track B (Phase 0) placeholder. The real implementation is built
in Phase 1 by Agent 1, against:
- the fixtures/notes saved by Track A (`/docs/verified/`), and
- the locked schema at `/infra/db/migrations/0001_init.sql`.

## Future responsibilities (PRD §5, §6, §7, §9)

- **Backfill script** — one-time ingestion of 10 years of historical NSE
  bulk + block deal data, looped year-by-year (the historical API is
  capped at ~1 year per query per PRD §5).
- **Daily fetch script** — ongoing ingestion of the current day's bulk +
  block deal data, run nightly at ~10pm IST (PRD §2 G2).
- **Classification pipeline** — a layered, pluggable chain that resolves
  each distinct normalized `Client Name` to a classification (PRD §6):
  1. Keyword rules (institutional markers; distinct HUF/proprietorship
     tags).
  2. Reference-list match against a cached SEBI FPI registry snapshot
     (`institutional_reference_cache` table).
  3. Residual `ambiguous` bucket — retained, never dropped, for later
     manual or AI-assisted review.
- **Postgres writer** — inserts/upserts `stocks`, `investors`, `deals`
  rows, and records every run (backfill or daily) in `ingestion_runs`
  for observability (PRD §8).
- **Reference cache refresh** — periodic (e.g. monthly) refresh of
  `institutional_reference_cache` from the SEBI FPI source.

## Non-goals here in Phase 0

No NSE calls, no classification logic, and no DB writes are implemented
yet — this package is a placeholder structure plus lint/format tooling
only. Do not add speculative logic ahead of Phase 1; the real fields and
NSE response shapes come from Track A's saved fixtures, not from memory.
