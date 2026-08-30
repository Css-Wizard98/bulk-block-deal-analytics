"""CSV parsing for NSE bulk/block deal disclosures.

One parser (`iter_deals`) handles all four real source shapes confirmed in
docs/verified/NSE_API_NOTES.md:
  §1a  daily bulk    (archives.nseindia.com/content/equities/bulk.csv)
  §1b  daily block   (archives.nseindia.com/content/equities/block.csv)
  §1d  historical bulk and historical block (both share one header shape)

It does this by normalizing headers (see `ingestion.normalize.normalize_header`)
to a canonical field map instead of matching header strings verbatim, so the
same code path handles the daily CSVs' plain `Date`/`Buy/Sell` headers and
the historical CSVs' quoted `"Date "` / `"Buy / Sell "` headers.

Deal type (`bulk` vs `block`) is NOT present in any of these CSVs -- it is
supplied by the caller, since it's determined by which NSE report the file
came from, not by its contents.
"""

from __future__ import annotations

import csv
from collections.abc import Iterator
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from pathlib import Path
from typing import IO, Literal

from .normalize import normalize_header, parse_price, parse_quantity

DealType = Literal["bulk", "block"]
Side = Literal["buy", "sell"]

# Canonical field -> normalized header key. Every key here is grep-confirmed
# verbatim (after normalize_header) against a header row saved in
# docs/verified/*.csv -- see NSE_API_NOTES.md §1a, §1b, §1d, and the
# "Self-check" section at the end of that file.
CANONICAL_HEADERS: dict[str, str] = {
    "DATE": "date",
    "SYMBOL": "symbol",
    "SECURITYNAME": "security_name",
    "CLIENTNAME": "client_name",
    "BUY/SELL": "side",
    "QUANTITYTRADED": "quantity",
    "TRADEPRICE/WGHT.AVG.PRICE": "price",
    "REMARKS": "remarks",
}

# Every field except `remarks` is present in all four confirmed source
# shapes (NSE_API_NOTES.md §1b: daily block has no Remarks column at all).
REQUIRED_CANONICAL_FIELDS = {
    "date",
    "symbol",
    "security_name",
    "client_name",
    "side",
    "quantity",
    "price",
}


@dataclass(frozen=True)
class ParsedDeal:
    deal_date: date
    symbol: str
    security_name: str
    client_name_raw: str
    side: Side
    quantity: int
    price: Decimal
    remarks: str | None
    deal_type: DealType
    source_row: int  # 1-based data row number in the source file, for error messages


class DealCsvError(ValueError):
    """Raised for a structurally-invalid deal CSV (unrecognized headers)
    or a row that doesn't parse (bad date/side/number) -- kept distinct
    from a bare ValueError so callers can catch parsing problems
    specifically."""


def _build_field_map(fieldnames: list[str] | None) -> dict[str, str]:
    if not fieldnames:
        raise DealCsvError("CSV has no header row")
    field_map: dict[str, str] = {}
    for original in fieldnames:
        canonical = CANONICAL_HEADERS.get(normalize_header(original))
        if canonical:
            field_map[canonical] = original
    missing = REQUIRED_CANONICAL_FIELDS - field_map.keys()
    if missing:
        raise DealCsvError(
            f"CSV missing required column(s) {sorted(missing)}; observed headers: {fieldnames!r}"
        )
    return field_map


def _parse_remarks(raw: str | None) -> str | None:
    """NSE_API_NOTES.md §1d: a missing Remarks column (daily block) and an
    always-blank Remarks column (historical block) must be treated as the
    same NULL case. `raw is None` covers the missing-column case (the
    field simply isn't in `field_map`, see `_parse_row`); an empty/blank
    string after stripping covers the blank-column case. The literal `"-"`
    value seen in daily-bulk and historical-bulk rows is *not* touched --
    it is NSE's own disclosed value, kept verbatim for audit, per PRD §8
    ("remarks ... As-disclosed remarks field, if any")."""
    if raw is None:
        return None
    stripped = raw.strip()
    return stripped if stripped else None


def _parse_row(
    field_map: dict[str, str],
    row: dict[str, str | None],
    deal_type: DealType,
    row_number: int,
) -> ParsedDeal:
    def get(canonical_key: str) -> str | None:
        original = field_map.get(canonical_key)
        if original is None:
            return None
        return row.get(original)

    date_raw = (get("date") or "").strip()
    try:
        deal_date = datetime.strptime(date_raw, "%d-%b-%Y").date()
    except ValueError as exc:
        raise DealCsvError(f"row {row_number}: unparseable date {date_raw!r}") from exc

    symbol = (get("symbol") or "").strip()
    security_name = (get("security_name") or "").strip()
    client_name_raw = (get("client_name") or "").strip()
    if not symbol or not client_name_raw:
        raise DealCsvError(f"row {row_number}: missing symbol or client name")

    side_raw = (get("side") or "").strip().upper()
    if side_raw not in ("BUY", "SELL"):
        raise DealCsvError(f"row {row_number}: unrecognized Buy/Sell value {side_raw!r}")
    side: Side = "buy" if side_raw == "BUY" else "sell"

    try:
        quantity = parse_quantity(get("quantity") or "")
    except (ValueError, ArithmeticError) as exc:
        raise DealCsvError(f"row {row_number}: unparseable quantity") from exc

    try:
        price = parse_price(get("price") or "")
    except Exception as exc:  # decimal.InvalidOperation isn't a ValueError subtype
        raise DealCsvError(f"row {row_number}: unparseable price") from exc

    remarks = _parse_remarks(get("remarks"))

    return ParsedDeal(
        deal_date=deal_date,
        symbol=symbol,
        security_name=security_name,
        client_name_raw=client_name_raw,
        side=side,
        quantity=quantity,
        price=price,
        remarks=remarks,
        deal_type=deal_type,
        source_row=row_number,
    )


def parse_deal_rows(fileobj: IO[str], deal_type: DealType) -> Iterator[ParsedDeal]:
    """Parse an already-open text-mode file object (opened with
    `encoding="utf-8-sig"` by the caller, e.g. `iter_deals`) into
    `ParsedDeal` records."""
    reader = csv.DictReader(fileobj)
    field_map = _build_field_map(reader.fieldnames)
    for i, row in enumerate(reader, start=1):
        yield _parse_row(field_map, row, deal_type, i)


def iter_deals(path: str | Path, deal_type: DealType) -> Iterator[ParsedDeal]:
    """Parse a bulk/block deal CSV file at `path`.

    `encoding="utf-8-sig"` strips a leading UTF-8 BOM if present
    (NSE_API_NOTES.md §1d point 2: the historical CSVs have one; the
    daily CSVs don't -- utf-8-sig is a no-op when there's no BOM, so one
    code path covers both without branching).
    """
    with open(path, newline="", encoding="utf-8-sig") as f:
        yield from parse_deal_rows(f, deal_type)
