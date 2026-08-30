# Ingestion Service

Python service that owns NSE data acquisition and HNI/institutional
classification for the Bulk/Block Deal Analytics Platform (PRD §5, §6,
§7, §9; Execution Plan §5 "Agent 1").

## Layout

- `src/ingestion/normalize.py` -- name/header/number normalization shared
  by parsing and classification (PRD §7's exact-normalized-name policy).
- `src/ingestion/parsing.py` -- `iter_deals(path, deal_type)`: one CSV
  parser that handles all four real source shapes confirmed in
  `docs/verified/NSE_API_NOTES.md` (daily bulk, daily block, historical
  bulk, historical block), including the BOM/quoting/header-padding/
  comma-grouping quirks documented there.
- `src/ingestion/classification/` -- the layered, pluggable pipeline
  (PRD §6): `keyword.py` (step 1), `fpi_list.py` (step 2), `pipeline.py`
  (chain runner + step 3's `ambiguous` residual). `build_default_pipeline()`
  in `__init__.py` assembles the v1 chain; a future AI-assisted step (PRD
  NG4/§12) is just one more `ClassificationStep` inserted into that list.
- `src/ingestion/db.py` -- Postgres writer against the locked schema
  (`infra/db/migrations/0001_init.sql`): `stocks`/`investors` upserts,
  app-level idempotent `deals` inserts, `ingestion_runs` bookkeeping,
  `institutional_reference_cache` read/refresh, and the `write_deals()`
  orchestrator that ties parsing + classification + writing together.
- `src/ingestion/sources.py` -- network fetch layer. The daily bulk/block
  CSV URLs are **confirmed** (NSE_API_NOTES.md §1a/§1b). The historical/
  backfill fetch mechanism is **not** independently confirmed by Track A
  (NSE_API_NOTES.md §1c/§1d/§2b document two different, not-cross-verified
  candidates) -- see this module's docstring for the full explanation and
  why `backfill.py`'s primary path consumes pre-downloaded local CSV files
  instead of guessing a live endpoint.
- `src/ingestion/backfill.py` -- one-time year-by-year historical backfill
  (PRD §5, §2 G1). `year_windows()` splits an overall date range into
  ~1-year windows (the cap NSE_API_NOTES.md §1d empirically confirms).
- `src/ingestion/daily.py` -- daily fetch job (PRD §2 G2), using the
  confirmed daily CSV URLs.
- `src/ingestion/reference_cache.py` -- loads SEBI FPI names into
  `institutional_reference_cache` from a `sebi_fpi_sample.json`-shaped
  file. Does **not** implement a live SEBI scraper -- NSE_API_NOTES.md
  §2d documents that a real, complete scrape was never achieved in
  verification (only a partial, tool-summarized 10-row extract), so a
  real scraper would need its own ground-truth verification pass first
  (flagged in the Agent 1 report as follow-up work, not invented here).

## Console scripts (after `pip install .` / `pip install -e .`)

- `ingestion-backfill --input-dir DIR --start-date YYYY-MM-DD --end-date YYYY-MM-DD [--db-dsn DSN]`
- `ingestion-daily [--db-dsn DSN]`
- `ingestion-refresh-fpi-cache --sample-json PATH [--db-dsn DSN]`

`--db-dsn` defaults to the `DATABASE_URL` env var (matching the name
already used by the repo's `docker-compose.yml` `ingestion` service).

## Tests

```
pip install -e .[dev]
pytest tests/test_parsing.py tests/test_classification.py -v   # no DB needed
```

The DB integration test (`tests/test_db_integration.py`) requires a real,
disposable Postgres and is skipped unless `INGESTION_TEST_DB_DSN` is set
-- see that file's module docstring for the exact `docker run` / `psql`
commands. It **never** touches the main `bulk_block_deals` DB or port
5432.

## Known gaps / flagged uncertainty (see Agent 1's final report for detail)

- The historical/backfill NSE fetch mechanism is unconfirmed (see
  `sources.py`'s docstring) -- `backfill.py` is built to consume
  pre-downloaded yearly CSV files as its verified primary path.
- PRD §6's 3-step pipeline description never actually produces the
  `individual` classification value; this implementation reserves
  `individual` for a future `'manual'`-method reclassification and uses
  `ambiguous`/`unresolved` as the automated residual. Flagged as an
  interpretation of a real PRD ambiguity, not invented fact -- see
  `classification/pipeline.py`'s module docstring.
- PRD §6's "sole proprietorships (PROPRIETOR, generic trading-name
  patterns)" is only half-implemented: the concrete `PROPRIETOR` marker
  is there; "generic trading-name patterns" is undefined in the PRD and
  has no real fixture example, so it's intentionally not guessed at.
- A real SEBI FPI registry scraper (the ~11,700-name list) is not
  implemented -- only a loader for an already-fetched name list.
