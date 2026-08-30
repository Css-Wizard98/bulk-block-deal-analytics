"""One-time historical backfill (PRD §5, §2 G1): "10 years of historical
NSE bulk + block deal data, backfilled once ... capped at ~1 year per
query, so the backfill loops year-by-year."

NSE_API_NOTES.md §1d confirms the ~1-year cap empirically: a requested
`30-08-2025` to `30-08-2026` range actually returned `01-SEP-2025` to
`28-AUG-2026` -- a genuine ~1-year span, not truncated further -- so
~365-day windows are what this loop uses. Whether a *longer* range gets
capped is explicitly untested (NSE_API_NOTES.md §1d), so this script
never requests more than one year at a time regardless.

Primary path (verified, see ingestion.sources' module docstring): for
each yearly window, look for a pre-downloaded historical CSV file at
`{input_dir}/{deal_type}_{year_label}.csv`, in the exact shape confirmed
in NSE_API_NOTES.md §1d. This is the one fetch path with real, saved
proof it produces correct data (`docs/verified/nse_bulk_historical_1yr_sample.csv`,
`nse_block_historical_1yr_sample.csv`).
"""

from __future__ import annotations

import argparse
import logging
from datetime import date, timedelta
from pathlib import Path

from . import db
from .classification import build_default_pipeline
from .config import FPI_SOURCE, get_database_url
from .parsing import DealType, iter_deals
from .sources import local_historical_csv_path

logger = logging.getLogger(__name__)


def year_windows(start: date, end: date) -> list[tuple[date, date]]:
    """Split [start, end] into consecutive ~1-year windows (PRD §5's
    "loops year-by-year"). The last window is truncated to `end`."""
    if start > end:
        raise ValueError(f"start {start} is after end {end}")
    windows: list[tuple[date, date]] = []
    cur = start
    while cur <= end:
        try:
            next_year_start = cur.replace(year=cur.year + 1)
        except ValueError:
            # cur is Feb 29 on a leap year; step to Feb 28 the following year
            next_year_start = cur.replace(year=cur.year + 1, day=28)
        window_end = min(next_year_start - timedelta(days=1), end)
        windows.append((cur, window_end))
        cur = window_end + timedelta(days=1)
    return windows


def year_label(window_start: date, window_end: date) -> str:
    return f"{window_start.isoformat()}_to_{window_end.isoformat()}"


def backfill_window(
    conn,
    input_dir: str | Path,
    deal_type: DealType,
    window_start: date,
    window_end: date,
    pipeline,
) -> db.IngestionStats | None:
    """Run one deal-type/year window. Returns None (and logs a warning,
    recording nothing) if the expected local CSV file isn't present --
    callers doing a real 10-year backfill are expected to have downloaded
    each year's file first (see this module's docstring); a missing file
    is not silently treated as "zero deals that year"."""
    label = year_label(window_start, window_end)
    csv_path = local_historical_csv_path(input_dir, deal_type, label)
    if not csv_path.exists():
        logger.warning(
            "No local historical CSV for %s %s at %s -- skipping this window "
            "(download it first; see ingestion/sources.py docstring).",
            deal_type,
            label,
            csv_path,
        )
        return None

    deals = iter_deals(csv_path, deal_type)
    return db.write_deals(
        conn,
        deals,
        pipeline,
        run_type="backfill",
        target_date_range=f"{deal_type}:{label}",
    )


def run_backfill(
    input_dir: str | Path,
    start_date: date,
    end_date: date,
    dsn: str | None = None,
) -> list[db.IngestionStats]:
    dsn = dsn or get_database_url()
    conn = db.connect(dsn)
    all_stats: list[db.IngestionStats] = []
    try:
        cur = conn.cursor()
        reference_names = db.load_reference_normalized_names(cur, FPI_SOURCE)
        cur.close()
        pipeline = build_default_pipeline(reference_names)

        for window_start, window_end in year_windows(start_date, end_date):
            for deal_type in ("bulk", "block"):
                stats = backfill_window(
                    conn, input_dir, deal_type, window_start, window_end, pipeline
                )
                if stats is not None:
                    logger.info(
                        "%s %s: already_ingested=%s fetched=%d inserted=%d classifications=%s",
                        deal_type,
                        year_label(window_start, window_end),
                        stats.already_ingested,
                        stats.rows_fetched,
                        stats.rows_inserted,
                        stats.classification_counts,
                    )
                    all_stats.append(stats)
    finally:
        conn.close()
    return all_stats


def _parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--input-dir",
        required=True,
        help="Directory containing pre-downloaded historical CSVs, named "
        "{bulk,block}_{YYYY-MM-DD}_to_{YYYY-MM-DD}.csv per window.",
    )
    parser.add_argument("--start-date", required=True, help="YYYY-MM-DD, e.g. 10 years ago")
    parser.add_argument("--end-date", required=True, help="YYYY-MM-DD, e.g. today")
    parser.add_argument("--db-dsn", default=None, help="Defaults to DATABASE_URL env var")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    logging.basicConfig(level=logging.INFO)
    args = _parse_args(argv)
    run_backfill(
        input_dir=args.input_dir,
        start_date=date.fromisoformat(args.start_date),
        end_date=date.fromisoformat(args.end_date),
        dsn=args.db_dsn,
    )


if __name__ == "__main__":
    main()
