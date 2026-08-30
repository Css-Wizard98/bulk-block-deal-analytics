"""Shared name/header/number normalization helpers.

Every rule implemented here traces to a specific line in the PRD or a
specific observed quirk in docs/verified/NSE_API_NOTES.md -- see the
docstring on each function for the citation.
"""

from __future__ import annotations

import re
from decimal import Decimal

_WHITESPACE_RE = re.compile(r"\s+")


def normalize_name(raw: str) -> str:
    """Normalize an investor `Client Name` per PRD §7 ("v1 treats each
    distinct normalized name (trimmed, uppercased, whitespace-collapsed)
    as its own investor record"). Used both for `investors.normalized_name`
    and for matching client names against classification keyword/reference
    lists, so a name's classification never depends on incidental spacing.

    Real fixture example this matters for: `nse_bulk_sample.csv` contains
    `"ASHISH  DHAWAN"` with a real *double* internal space -- this collapses
    it to `"ASHISH DHAWAN"` so it doesn't create a spurious second investor
    record if the same person is later disclosed with single spacing.
    """
    collapsed = _WHITESPACE_RE.sub(" ", raw.strip())
    return collapsed.upper()


def normalize_header(header: str) -> str:
    """Normalize one CSV header cell for canonical-field lookup: trims
    surrounding whitespace, removes ALL remaining internal whitespace, and
    uppercases.

    This single normalization is what lets `ingestion.parsing` use *one*
    header->field mapping across every source shape documented in
    NSE_API_NOTES.md §1a/§1b/§1d:
      - daily CSVs:      "Date", "Buy/Sell"
      - historical CSVs: "Date " (trailing space), "Buy / Sell " (spaces
        around the slash *and* a trailing space)
    Both collapse to the same canonical key ("DATE", "BUY/SELL"), so the
    parser doesn't need source-specific branching to find the right column.
    """
    return _WHITESPACE_RE.sub("", header.strip()).upper()


def clean_numeric_string(raw: str) -> str:
    """Strip Indian-style comma digit-grouping (e.g. "3,00,000",
    "1,947.70" per NSE_API_NOTES.md §1d point 3) and surrounding
    whitespace/quotes from a numeric CSV cell, leaving a plain string
    ready for `int()` / `decimal.Decimal()`.

    NSE_API_NOTES.md explicitly warns the historical source's grouping is
    lakh/crore-style (`XX,XX,XXX`), not Western thousands-grouping -- but
    also notes stripping *all* commas is correct either way, since no
    grouping-aware parsing is needed for a plain digit string.
    """
    return raw.strip().strip('"').replace(",", "")


def parse_quantity(raw: str) -> int:
    return int(clean_numeric_string(raw))


def parse_price(raw: str) -> Decimal:
    return Decimal(clean_numeric_string(raw))
