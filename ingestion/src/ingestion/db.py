"""Postgres writer (PRD §8) against the locked schema in
infra/db/migrations/0001_init.sql.

Only plain, long-stable psycopg2 DB-API calls are used here (connect /
cursor / execute / fetchone / executemany) -- no exotic psycopg2 helpers
whose signature would need separate verification per Rule R2.

This module intentionally does not import `ingestion.parsing` or
`ingestion.classification` -- it only knows about `ParsedDeal`-shaped
data and `ClassificationResult`-shaped data, passed in by the orchestrator
(`write_deals`) below, keeping the DB layer testable in isolation.
"""

from __future__ import annotations

import logging
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import TYPE_CHECKING

import psycopg2
import psycopg2.extensions

from .classification import ClassificationPipeline
from .normalize import normalize_name

if TYPE_CHECKING:
    from .parsing import ParsedDeal

logger = logging.getLogger(__name__)


def connect(dsn: str) -> psycopg2.extensions.connection:
    return psycopg2.connect(dsn)


# ---------------------------------------------------------------------
# stocks (PRD §8 "stocks")
# ---------------------------------------------------------------------


def upsert_stock(
    cur: psycopg2.extensions.cursor, symbol: str, security_name: str, first_seen_date
) -> int:
    """Insert a stock row, or update `security_name` / widen
    `first_seen_date` to the earliest date seen so far if the symbol
    already exists. `security_name` is intentionally always overwritten
    with the latest-seen value (NSE occasionally revises a company's
    display name; `symbol` is the stable identity key, matching
    `stocks.symbol TEXT UNIQUE` in the locked schema)."""
    cur.execute(
        """
        INSERT INTO stocks (symbol, security_name, first_seen_date)
        VALUES (%s, %s, %s)
        ON CONFLICT (symbol) DO UPDATE
            SET security_name = EXCLUDED.security_name,
                first_seen_date = LEAST(stocks.first_seen_date, EXCLUDED.first_seen_date),
                updated_at = now()
        RETURNING id
        """,
        (symbol, security_name, first_seen_date),
    )
    return cur.fetchone()[0]


# ---------------------------------------------------------------------
# investors (PRD §8 "investors")
# ---------------------------------------------------------------------


def upsert_investor(
    cur: psycopg2.extensions.cursor,
    normalized_name: str,
    raw_name: str,
    classification: str,
    classification_method: str,
    classification_confidence=None,
) -> int:
    """Insert an investor row, keyed on `normalized_name` (PRD §7: exact
    normalized-name identity). `raw_name` and classification fields are
    only set on first insert -- on conflict they are left as originally
    resolved, since re-running ingestion for a name already classified
    should not silently reclassify it (a `'manual'`-method reclassification
    is the only intended way to change an existing investor's
    classification, per PRD §6's "reviewed/reclassified manually later")."""
    cur.execute(
        """
        INSERT INTO investors
            (normalized_name, raw_name, classification,
             classification_method, classification_confidence)
        VALUES (%s, %s, %s, %s, %s)
        ON CONFLICT (normalized_name) DO UPDATE
            SET updated_at = now()
        RETURNING id
        """,
        (
            normalized_name,
            raw_name,
            classification,
            classification_method,
            classification_confidence,
        ),
    )
    return cur.fetchone()[0]


# ---------------------------------------------------------------------
# deals (PRD §8 "deals")
# ---------------------------------------------------------------------


def insert_deal(
    cur: psycopg2.extensions.cursor,
    deal_date,
    stock_id: int,
    investor_id: int,
    deal_type: str,
    side: str,
    quantity: int,
    price,
    remarks: str | None,
) -> int:
    cur.execute(
        """
        INSERT INTO deals
            (deal_date, stock_id, investor_id, deal_type, side, quantity, price, remarks)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
        RETURNING id
        """,
        (deal_date, stock_id, investor_id, deal_type, side, quantity, price, remarks),
    )
    return cur.fetchone()[0]


# ---------------------------------------------------------------------
# ingestion_runs (PRD §8 "ingestion_runs")
# ---------------------------------------------------------------------


def start_ingestion_run(
    cur: psycopg2.extensions.cursor, run_type: str, target_date_range: str
) -> int:
    cur.execute(
        """
        INSERT INTO ingestion_runs
            (run_type, started_at, target_date_range, rows_fetched, rows_inserted, status)
        VALUES (%s, %s, %s, 0, 0, 'partial')
        RETURNING id
        """,
        (run_type, datetime.now(UTC), target_date_range),
    )
    return cur.fetchone()[0]


def has_successful_run(
    cur: psycopg2.extensions.cursor, run_type: str, target_date_range: str
) -> bool:
    """True if an `ingestion_runs` row already recorded a successful
    ingestion for this exact `(run_type, target_date_range)`.

    This -- not a per-row dedup check -- is how `write_deals()` enforces
    idempotency across repeated runs. A per-row "does this exact
    (deal_date, stock, investor, side, quantity, price) already exist?"
    check was tried and rejected: real NSE data genuinely contains
    distinct disclosed line items that are identical across every one of
    those fields (confirmed in `nse_bulk_historical_1yr_sample.csv`: e.g.
    "EQUITY INTELLIGENCE INDIA PRIVATE LIMITED" buying exactly 4,000,000
    GEOJITFSL shares at exactly 68.00 is disclosed as two separate rows
    on 2025-12-15; two similar cases exist elsewhere in that file, and one
    in `nse_block_historical_1yr_sample.csv`). A per-row value-equality
    check would silently drop the second, genuinely-distinct disclosure.
    Since the locked schema has no column that would disambiguate two
    such rows (no source row/sequence number), row-level dedup cannot be
    done correctly against this schema -- see Agent 1's proposed-schema-
    change note in the final report. Run-level idempotency (skip
    reprocessing a `target_date_range` that already succeeded) is what's
    actually safe: it relies on the caller using a stable, consistent
    `target_date_range` label for repeated attempts at the same real date
    range (which `backfill.py`/`daily.py` already do)."""
    cur.execute(
        "SELECT 1 FROM ingestion_runs WHERE run_type = %s AND target_date_range = %s "
        "AND status = 'success' LIMIT 1",
        (run_type, target_date_range),
    )
    return cur.fetchone() is not None


def finish_ingestion_run(
    cur: psycopg2.extensions.cursor,
    run_id: int,
    rows_fetched: int,
    rows_inserted: int,
    status: str,
    error_detail: str | None = None,
) -> None:
    cur.execute(
        """
        UPDATE ingestion_runs
        SET finished_at = %s, rows_fetched = %s, rows_inserted = %s, status = %s, error_detail = %s
        WHERE id = %s
        """,
        (datetime.now(UTC), rows_fetched, rows_inserted, status, error_detail, run_id),
    )


# ---------------------------------------------------------------------
# institutional_reference_cache (PRD §8) -- SEBI FPI reference list
# ---------------------------------------------------------------------


def refresh_reference_cache(
    cur: psycopg2.extensions.cursor, source: str, names: Iterable[str]
) -> int:
    """Replace all cached names for `source` with `names` (PRD §8:
    "refreshed periodically ... alongside the daily ingestion job").
    Returns the number of names written."""
    names_list = list(names)
    cur.execute("DELETE FROM institutional_reference_cache WHERE source = %s", (source,))
    fetched_at = datetime.now(UTC)
    cur.executemany(
        "INSERT INTO institutional_reference_cache (source, name, fetched_at) VALUES (%s, %s, %s)",
        [(source, name, fetched_at) for name in names_list],
    )
    return len(names_list)


def load_reference_normalized_names(cur: psycopg2.extensions.cursor, source: str) -> set[str]:
    """Load the cached FPI reference list, normalized the same way
    investor client names are (PRD §7's normalization policy), for use by
    `classification.FpiReferenceListStep`."""
    cur.execute("SELECT name FROM institutional_reference_cache WHERE source = %s", (source,))
    return {normalize_name(row[0]) for row in cur.fetchall()}


# ---------------------------------------------------------------------
# Orchestration: parse -> classify (once per unique normalized name) -> write
# ---------------------------------------------------------------------


@dataclass
class IngestionStats:
    rows_fetched: int = 0
    rows_inserted: int = 0
    unique_investors_seen: int = 0
    classification_counts: dict[str, int] | None = None
    already_ingested: bool = False  # True if this call was a no-op (see has_successful_run)

    def __post_init__(self):
        if self.classification_counts is None:
            self.classification_counts = {}


def write_deals(
    conn: psycopg2.extensions.connection,
    deals: Iterable[ParsedDeal],
    pipeline: ClassificationPipeline,
    run_type: str,
    target_date_range: str,
) -> IngestionStats:
    """Write a stream of `ParsedDeal`s into the locked schema.

    Classification is run at most once per unique normalized client name
    per call (PRD §6: "run once per unique (normalized) name -- not per
    transaction"), via the `investor_cache` dict below, rather than once
    per row.

    Idempotency: if `(run_type, target_date_range)` already has a
    'success' row in `ingestion_runs`, this call is a no-op (returns
    immediately with `IngestionStats(already_ingested=True)`, without
    even consuming `deals`) -- see `has_successful_run()`'s docstring for
    why this is done at the run level rather than per-row. Callers must
    use a stable, consistent `target_date_range` label for repeated
    attempts at the same real date range for this to work (both
    `backfill.py` and `daily.py` do).

    Records one `ingestion_runs` row per call that actually runs,
    matching PRD §8's "target_date_range | text | e.g. the day, or the
    year, being fetched" -- callers doing a year-by-year backfill should
    call this once per year (one row per year); the daily job calls it
    once per day.
    """
    cur = conn.cursor()
    if has_successful_run(cur, run_type, target_date_range):
        cur.close()
        logger.info(
            "Skipping %s %s -- already has a successful ingestion_runs row",
            run_type,
            target_date_range,
        )
        return IngestionStats(already_ingested=True)

    stats = IngestionStats()
    # normalized_name -> (investor_id, classification)
    investor_cache: dict[str, tuple[int, str]] = {}
    # symbol -> stock_id, to avoid a redundant upsert per row for the same symbol
    stock_cache: dict[str, int] = {}

    run_id = start_ingestion_run(cur, run_type, target_date_range)
    conn.commit()

    try:
        for deal in deals:
            stats.rows_fetched += 1

            stock_id = stock_cache.get(deal.symbol)
            if stock_id is None:
                stock_id = upsert_stock(cur, deal.symbol, deal.security_name, deal.deal_date)
                stock_cache[deal.symbol] = stock_id

            normalized = normalize_name(deal.client_name_raw)
            cached_investor = investor_cache.get(normalized)
            if cached_investor is None:
                result = pipeline.classify(normalized)
                investor_id = upsert_investor(
                    cur,
                    normalized,
                    deal.client_name_raw,
                    result.classification,
                    result.method,
                )
                investor_cache[normalized] = (investor_id, result.classification)
                stats.unique_investors_seen += 1
                stats.classification_counts[result.classification] = (
                    stats.classification_counts.get(result.classification, 0) + 1
                )
            else:
                investor_id, _classification = cached_investor

            # Unconditional insert -- see has_successful_run()'s docstring
            # for why per-row dedup is NOT done here: real NSE data can
            # legitimately contain two distinct disclosures that are
            # identical across every column this table has.
            insert_deal(
                cur,
                deal.deal_date,
                stock_id,
                investor_id,
                deal.deal_type,
                deal.side,
                deal.quantity,
                deal.price,
                deal.remarks,
            )
            stats.rows_inserted += 1

        conn.commit()
        finish_ingestion_run(
            cur, run_id, stats.rows_fetched, stats.rows_inserted, status="success"
        )
        conn.commit()
    except Exception as exc:
        conn.rollback()
        cur2 = conn.cursor()
        finish_ingestion_run(
            cur2,
            run_id,
            stats.rows_fetched,
            stats.rows_inserted,
            status="failed",
            error_detail=str(exc),
        )
        conn.commit()
        raise
    finally:
        cur.close()

    return stats
