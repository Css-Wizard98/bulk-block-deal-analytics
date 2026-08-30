"""Daily ingestion job (PRD §2 G2: "Ingest new bulk + block deal data
automatically every day (~10pm IST)"; PRD §5: "Daily source | Same NSE
API/endpoints, queried for the current day's data").

Uses the confirmed daily CSV URLs from `ingestion.sources`
(`archives.nseindia.com/content/equities/{bulk,block}.csv`), which is the
one fetch path in this whole ingestion service backed by real,
successfully-fetched sample data (`docs/verified/nse_bulk_sample.csv`,
`nse_block_sample.csv`) rather than an experimental/unverified endpoint.
"""

from __future__ import annotations

import argparse
import logging
import tempfile
from datetime import date
from pathlib import Path

from . import db
from .classification import build_default_pipeline
from .config import FPI_SOURCE, get_database_url
from .parsing import iter_deals
from .sources import fetch_daily_csv

logger = logging.getLogger(__name__)


def run_daily(dsn: str | None = None, tmp_dir: str | Path | None = None) -> list[db.IngestionStats]:
    dsn = dsn or get_database_url()
    conn = db.connect(dsn)
    all_stats: list[db.IngestionStats] = []
    try:
        cur = conn.cursor()
        reference_names = db.load_reference_normalized_names(cur, FPI_SOURCE)
        cur.close()
        pipeline = build_default_pipeline(reference_names)

        with tempfile.TemporaryDirectory(dir=tmp_dir) as tmp:
            tmp_path = Path(tmp)
            for deal_type in ("bulk", "block"):
                csv_path = tmp_path / f"{deal_type}_daily.csv"
                try:
                    fetch_daily_csv(deal_type, csv_path)
                except Exception:
                    logger.exception("Failed to fetch daily %s deals", deal_type)
                    continue

                deals = iter_deals(csv_path, deal_type)
                today_label = date.today().isoformat()
                stats = db.write_deals(
                    conn,
                    deals,
                    pipeline,
                    run_type="daily",
                    target_date_range=f"{deal_type}:{today_label}",
                )
                logger.info(
                    "daily %s: already_ingested=%s fetched=%d inserted=%d classifications=%s",
                    deal_type,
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
    parser.add_argument("--db-dsn", default=None, help="Defaults to DATABASE_URL env var")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    logging.basicConfig(level=logging.INFO)
    args = _parse_args(argv)
    run_daily(dsn=args.db_dsn)


if __name__ == "__main__":
    main()
