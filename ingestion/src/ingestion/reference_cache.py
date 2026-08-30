"""Refresh `institutional_reference_cache` (PRD §8) from a SEBI FPI name
list.

NSE_API_NOTES.md §2d / §1c is explicit that a real, complete, byte-verified
scrape of SEBI's FPI registry was NOT achieved in verification -- only a
partial, tool-summarized 10-of-25-rows extract
(`docs/verified/sebi_fpi_sample.json`), and direct network access to
`sebi.gov.in` was independently confirmed blocked at the verification
sandbox's proxy. This module therefore does NOT implement a live SEBI
scraper (that would mean guessing the real scrape mechanism -- pagination,
ViewState/session tokens for the ASP.NET grid, robots.txt handling --
none of which NSE_API_NOTES.md actually confirms). It implements exactly
what IS confirmed: loading a list of FPI names (from a JSON file in the
`sebi_fpi_sample.json` shape) into `institutional_reference_cache`.

A real, complete SEBI FPI scraper (the ~11,700-name registry, PRD §6) is
flagged in the Agent 1 report as follow-up work requiring its own
ground-truth verification pass (per NSE_API_NOTES.md §2d's own
recommendation), not invented here.
"""

from __future__ import annotations

import argparse
import json
import logging
from pathlib import Path

from . import db
from .config import FPI_SOURCE, get_database_url

logger = logging.getLogger(__name__)


def load_names_from_sample_json(path: str | Path) -> list[str]:
    """Extract FPI names from a JSON file in the confirmed
    `sebi_fpi_sample.json` shape (`data_rows_observed: [{"Name": ..., ...}, ...]`
    -- field name confirmed verbatim in docs/verified/sebi_fpi_sample.json)."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    rows = data.get("data_rows_observed", [])
    names = [row["Name"] for row in rows if row.get("Name")]
    return names


def refresh_from_sample_json(path: str | Path, dsn: str | None = None) -> int:
    dsn = dsn or get_database_url()
    names = load_names_from_sample_json(path)
    conn = db.connect(dsn)
    try:
        cur = conn.cursor()
        count = db.refresh_reference_cache(cur, FPI_SOURCE, names)
        conn.commit()
        cur.close()
    finally:
        conn.close()
    logger.info("Refreshed %s reference cache with %d names from %s", FPI_SOURCE, count, path)
    return count


def _parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--sample-json", required=True, help="Path to a sebi_fpi_sample.json-shaped file"
    )
    parser.add_argument("--db-dsn", default=None, help="Defaults to DATABASE_URL env var")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    logging.basicConfig(level=logging.INFO)
    args = _parse_args(argv)
    refresh_from_sample_json(args.sample_json, dsn=args.db_dsn)


if __name__ == "__main__":
    main()
