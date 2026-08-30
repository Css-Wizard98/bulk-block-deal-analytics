"""Network fetch layer for NSE deal data.

Split deliberately from `ingestion.parsing` (which only ever deals with an
already-open file/text stream) so the parser can be tested against local
fixture files with zero network dependency, and so the *confirmed* fetch
path (daily CSVs, below) is not entangled with the *unconfirmed* one
(historical range fetch, below).

============================================================================
CONFIRMED vs UNCONFIRMED, read before touching this file (Rule R1/R6)
============================================================================
CONFIRMED (docs/verified/NSE_API_NOTES.md §1a/§1b): the daily bulk/block
CSV URLs below are exactly what the installed `nsepython` package's own
`get_bulkdeals()` / `get_blockdeals()` source does
(`pd.read_csv("https://archives.nseindia.com/content/equities/{bulk,block}.csv")`,
confirmed via `inspect.getsource()`, not memory), and real sample content
from both was actually fetched and saved as
`docs/verified/nse_bulk_sample.csv` / `nse_block_sample.csv`.

UNCONFIRMED (NSE_API_NOTES.md §1c, §1d, §2b): there are TWO different,
NOT-cross-verified candidate mechanisms for the historical/backfill fetch,
and NSE_API_NOTES.md is explicit that it does not know which one (or
whether both) the real production ingestion should use:
  (a) `nsepython.nse_largedeals_historical(from_date, to_date, mode=...)`,
      which (per its own source, read via inspect.getsource) builds
      `https://www.nseindia.com/api/historical/{bulk-deals|block-deals}?from=...&to=...`
      and expects a JSON payload with a top-level `data` key. This was
      NEVER successfully executed against real data in the verification
      sandbox -- every attempt got NSE's own region-block page back (see
      NSE_API_NOTES.md §2b), so its real JSON row-field-name shape is
      UNKNOWN. Calling this blind, in production, is a real (flagged, not
      silently accepted) risk: if it starts working from real
      infrastructure, `_adapt_nse_largedeals_historical_row()` below WILL
      NEED its field-name mapping filled in from that real observed JSON,
      not from a guess written now.
  (b) The mechanism that actually, verifiably produced real 1-year data
      (`docs/verified/nse_bulk_historical_1yr_sample.csv`,
      `nse_block_historical_1yr_sample.csv`, 26,337 + 2,275 real rows) --
      NSE's own historical-report CSV download flow, fetched from the
      user's own network. NSE_API_NOTES.md is explicit that "the exact
      page/flow used is not independently confirmed by this session" --
      i.e. there is no confirmed URL for this path either, only a
      confirmed *output shape* (the quoted/BOM/comma-grouped CSV that
      `ingestion.parsing.iter_deals` already parses correctly).

Given that, this module does NOT hardcode a guessed historical-fetch URL.
`fetch_historical_year_nsepython()` below calls the real installed
library function (so it uses a verified *signature*, per Rule R2) but is
clearly marked experimental, and `backfill.py`'s primary, verified path
is to consume already-downloaded CSV files (mechanism (b) above) named by
year, which is the one path with actual proof it produces the right data
shape end-to-end.
"""

from __future__ import annotations

import logging
import urllib.request
from pathlib import Path

logger = logging.getLogger(__name__)

# NSE_API_NOTES.md §1a / §1b -- confirmed verbatim, matches the installed
# nsepython package's own get_bulkdeals()/get_blockdeals() source.
DAILY_BULK_CSV_URL = "https://archives.nseindia.com/content/equities/bulk.csv"
DAILY_BLOCK_CSV_URL = "https://archives.nseindia.com/content/equities/block.csv"


def fetch_daily_csv(deal_type: str, dest_path: str | Path) -> Path:
    """Download today's daily bulk or block deal CSV to `dest_path`.

    Matches nsepython's own confirmed fetch behavior: a plain unauthenticated
    GET, no custom headers -- `get_bulkdeals()`'s installed source is
    literally `pd.read_csv(url)` with no session/header setup, so no
    anti-bot handling is invented here that the real library itself
    doesn't do for this specific endpoint.
    """
    if deal_type == "bulk":
        url = DAILY_BULK_CSV_URL
    elif deal_type == "block":
        url = DAILY_BLOCK_CSV_URL
    else:
        raise ValueError(f"deal_type must be 'bulk' or 'block', got {deal_type!r}")

    dest_path = Path(dest_path)
    logger.info("Fetching daily %s deals from %s", deal_type, url)
    with urllib.request.urlopen(url, timeout=30) as resp:  # noqa: S310 - confirmed static NSE CSV endpoint
        data = resp.read()
    dest_path.write_bytes(data)
    return dest_path


def local_historical_csv_path(input_dir: str | Path, deal_type: str, year_label: str) -> Path:
    """Where `backfill.py` looks for a pre-downloaded historical CSV for
    one year/range (mechanism (b) in this module's docstring -- the one
    path with real, confirmed output). Expected filename:
    `{deal_type}_{year_label}.csv`, e.g. `bulk_2025.csv`. The file is
    expected to be in the exact quoted/BOM/comma-grouped shape confirmed
    in NSE_API_NOTES.md §1d (the same shape as
    `nse_bulk_historical_1yr_sample.csv` / `nse_block_historical_1yr_sample.csv`)."""
    return Path(input_dir) / f"{deal_type}_{year_label}.csv"


def fetch_historical_year_nsepython(from_date: str, to_date: str, deal_type: str):
    """EXPERIMENTAL / UNVERIFIED -- see this module's docstring, mechanism
    (a). Calls the real installed `nsepython.nse_largedeals_historical()`
    (signature confirmed via `inspect.getsource()` in
    NSE_API_NOTES.md §1c: `nse_largedeals_historical(from_date, to_date,
    mode="bulk_deals"|"block_deals")`), but its return shape was never
    observed with real content in verification, only an NSE region-block
    error page. Do not wire this into the primary backfill path without
    first re-running NSE_API_NOTES.md's own verification steps against
    real infrastructure and updating that file with the real observed
    JSON field names -- calling it blind risks silently mis-mapping
    fields that were never actually confirmed.
    """
    import nsepython  # local import: optional dependency, only needed for this experimental path

    mode = "bulk_deals" if deal_type == "bulk" else "block_deals"
    logger.warning(
        "fetch_historical_year_nsepython() is EXPERIMENTAL and unverified against real data "
        "(NSE_API_NOTES.md §2b) -- prefer local historical CSV files (see "
        "local_historical_csv_path())."
    )
    return nsepython.nse_largedeals_historical(from_date, to_date, mode=mode)
