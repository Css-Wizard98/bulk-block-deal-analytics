"""Parser tests against the REAL saved fixture files in docs/verified/.

Every asserted value here is quoted directly from either the fixture file
itself or docs/verified/NSE_API_NOTES.md -- nothing invented, per
Execution Plan Rule R3.
"""

from __future__ import annotations

from decimal import Decimal

from ingestion.parsing import iter_deals


def test_daily_bulk_row_count_and_first_row(fixtures_dir):
    # NSE_API_NOTES.md §1a: "192 lines: 1 header + 191 data rows"
    deals = list(iter_deals(fixtures_dir / "nse_bulk_sample.csv", "bulk"))
    assert len(deals) == 191

    # NSE_API_NOTES.md §1a sample row:
    # 28-AUG-2026,AAREYDRUGS,Aarey Drugs & Pharm Ltd,VAYUMIND INNOVATIONS PRIVATE LIMITED,BUY,274415,88.97,-
    first = deals[0]
    assert first.deal_date.isoformat() == "2026-08-28"
    assert first.symbol == "AAREYDRUGS"
    assert first.security_name == "Aarey Drugs & Pharm Ltd"
    assert first.client_name_raw == "VAYUMIND INNOVATIONS PRIVATE LIMITED"
    assert first.side == "buy"
    assert first.quantity == 274415
    assert first.price == Decimal("88.97")
    # daily-bulk Remarks column value is the literal "-" (NSE_API_NOTES.md
    # §1a: "Remarks column observed value: always `-`") -- kept verbatim,
    # not normalized to NULL.
    assert first.remarks == "-"
    assert first.deal_type == "bulk"


def test_daily_bulk_second_sample_row(fixtures_dir):
    # NSE_API_NOTES.md §1a second sample row:
    # 28-AUG-2026,ALOKINDS,Alok Industries Limited,JM FINANCIAL ASSET RECONSTRUCTION COMPANY LIMITED,SELL,32500000,9.55,-
    deals = list(iter_deals(fixtures_dir / "nse_bulk_sample.csv", "bulk"))
    match = [d for d in deals if d.symbol == "ALOKINDS"]
    assert len(match) == 1
    d = match[0]
    assert d.client_name_raw == "JM FINANCIAL ASSET RECONSTRUCTION COMPANY LIMITED"
    assert d.side == "sell"
    assert d.quantity == 32500000
    assert d.price == Decimal("9.55")


def test_daily_bulk_double_space_name_preserved_raw(fixtures_dir):
    # NSE_API_NOTES.md "Self-check" section: real double space in
    # "ASHISH  DHAWAN", preserved verbatim in the fixture.
    deals = list(iter_deals(fixtures_dir / "nse_bulk_sample.csv", "bulk"))
    match = [d for d in deals if "DHAWAN" in d.client_name_raw]
    assert len(match) == 1
    assert match[0].client_name_raw == "ASHISH  DHAWAN"


def test_daily_block_row_count_and_no_remarks_column(fixtures_dir):
    # NSE_API_NOTES.md §1b: "16 lines: 1 header + 15 data rows"; block CSV
    # "has no trailing Remarks field at all" -> must parse as None, not "".
    deals = list(iter_deals(fixtures_dir / "nse_block_sample.csv", "block"))
    assert len(deals) == 15
    assert all(d.remarks is None for d in deals)
    assert all(d.deal_type == "block" for d in deals)

    # NSE_API_NOTES.md §1b sample row:
    # 27-AUG-2026,APOLLOTYRE,Apollo Tyres Ltd.,BAJAJ LIFE INSURANCE LIMITED,BUY,2298000,435.00
    first = deals[0]
    assert first.deal_date.isoformat() == "2026-08-27"
    assert first.symbol == "APOLLOTYRE"
    assert first.client_name_raw == "BAJAJ LIFE INSURANCE LIMITED"
    assert first.side == "buy"
    assert first.quantity == 2298000
    assert first.price == Decimal("435.00")


def test_daily_block_second_sample_row(fixtures_dir):
    # NSE_API_NOTES.md §1b second sample row:
    # 27-AUG-2026,FOSECOIND,Foseco India Ltd,CITIGROUP GLOBAL MARKETS SINGAPORE PTE LIMITED,BUY,42577,5897.00
    # (FOSECOIND has several bulk-buyer rows that day at the same price/qty
    # -- filtering by client name too, not just symbol, to isolate it.)
    deals = list(iter_deals(fixtures_dir / "nse_block_sample.csv", "block"))
    match = [
        d
        for d in deals
        if d.symbol == "FOSECOIND"
        and d.client_name_raw == "CITIGROUP GLOBAL MARKETS SINGAPORE PTE LIMITED"
    ]
    assert len(match) == 1
    d = match[0]
    assert d.quantity == 42577
    assert d.price == Decimal("5897.00")


def test_historical_bulk_row_count_bom_and_first_row(fixtures_dir):
    # NSE_API_NOTES.md §1d says "26,338 lines (1 header + 26,337 data
    # rows)", derived from `wc -l`. `wc -l` counts newline characters, and
    # this file's last line has NO trailing newline (confirmed via
    # `tail -c 5 | xxd` -> last bytes are `","-"` with no `\n`), so `wc -l`
    # undercounts total lines by one. `awk 'END{print NR}'` (which counts
    # the final unterminated line too) reports 26339 lines, i.e. 26338
    # real data rows -- one more than NSE_API_NOTES.md's wc-derived
    # figure. This is flagged as a real, verified off-by-one in that
    # notes file (not a parser bug) in the Agent 1 report. Python's csv
    # module correctly reads the final unterminated line as a valid row,
    # so 26338 is the actually-correct count and what's asserted here.
    #
    # Successfully parsing at all here also proves the UTF-8 BOM
    # (confirmed via xxd: `ef bb bf`) was stripped rather than corrupting
    # the "Date" header lookup.
    deals = list(iter_deals(fixtures_dir / "nse_bulk_historical_1yr_sample.csv", "bulk"))
    assert len(deals) == 26338

    # NSE_API_NOTES.md §1d sample row:
    # "01-SEP-2025","AGARWALTUF","Agarwal Tough Glass Ind L","DREAM DEAL ENTERPRISE","SELL","1,08,000","148.52","-"
    first = deals[0]
    assert first.deal_date.isoformat() == "2025-09-01"
    assert first.symbol == "AGARWALTUF"
    assert first.client_name_raw == "DREAM DEAL ENTERPRISE"
    assert first.side == "sell"
    # Indian-style comma grouping "1,08,000" must parse to 108000, not fail
    # or misparse.
    assert first.quantity == 108000
    assert first.price == Decimal("148.52")
    assert first.remarks == "-"
    assert first.deal_type == "bulk"


def test_historical_bulk_named_sample_row(fixtures_dir):
    # NSE_API_NOTES.md §1d named sample row:
    # "01-SEP-2025","ANONDITA","Anondita Medicare Limited","LAROIA MONA","BUY","1,60,000","280.70","-"
    deals = list(iter_deals(fixtures_dir / "nse_bulk_historical_1yr_sample.csv", "bulk"))
    match = [d for d in deals if d.client_name_raw == "LAROIA MONA" and d.symbol == "ANONDITA"]
    assert len(match) == 1
    d = match[0]
    assert d.deal_date.isoformat() == "2025-09-01"
    assert d.side == "buy"
    assert d.quantity == 160000
    assert d.price == Decimal("280.70")


def test_historical_block_row_count_and_blank_remarks_is_none(fixtures_dir):
    # NSE_API_NOTES.md §1d says "2,276 lines (1 header + 2,275 data rows)",
    # again derived from `wc -l`. Same off-by-one as the bulk historical
    # file above: this file also has no trailing newline (confirmed via
    # `tail -c 5 | xxd`), and `awk 'END{print NR}'` reports 2277 total
    # lines -> 2276 real data rows. Asserting the verified-correct 2276
    # here, not the wc-derived 2275 (flagged in the Agent 1 report as a
    # notes-file off-by-one, not a parser bug).
    #
    # "Remarks ... values are simply always blank" -> must parse as None,
    # the SAME as the daily block CSV's structurally-missing column.
    deals = list(iter_deals(fixtures_dir / "nse_block_historical_1yr_sample.csv", "block"))
    assert len(deals) == 2276
    assert all(d.remarks is None for d in deals)

    # NSE_API_NOTES.md §1d sample row:
    # "01-SEP-2025","CARBORUNIV","Carborundum Univ Ltd","MURUGAPPAN ARUNACHALAM CHILDREN TRUST","SELL","3,00,000","915.00",
    first = deals[0]
    assert first.deal_date.isoformat() == "2025-09-01"
    assert first.symbol == "CARBORUNIV"
    assert first.client_name_raw == "MURUGAPPAN ARUNACHALAM CHILDREN TRUST"
    assert first.side == "sell"
    assert first.quantity == 300000
    assert first.price == Decimal("915.00")
    assert first.remarks is None


def test_historical_block_large_comma_grouped_quantity(fixtures_dir):
    # Real row (grepped directly from the fixture):
    # "01-SEP-2025","CGCL","Money Matters F S Limited","GOLDMAN SACHS (SINGAPORE) PTE - ODI","SELL","27,30,375","185.40",
    # (GOLDMAN SACHS (SINGAPORE) PTE - ODI recurs across many real rows for
    # different stocks/dates -- filtering by symbol+date+quantity too,
    # not just client name, to isolate this exact disclosed row.)
    deals = list(iter_deals(fixtures_dir / "nse_block_historical_1yr_sample.csv", "block"))
    match = [
        d
        for d in deals
        if d.client_name_raw == "GOLDMAN SACHS (SINGAPORE) PTE - ODI"
        and d.symbol == "CGCL"
        and d.deal_date.isoformat() == "2025-09-01"
    ]
    assert len(match) == 1
    d = match[0]
    assert d.quantity == 2730375
    assert d.price == Decimal("185.40")
    assert d.remarks is None


def test_historical_bulk_defensive_double_hash_name(fixtures_dir):
    # NSE_API_NOTES.md §1d: "at least one name with an odd embedded `##`
    # (`S I INVESTMENTS ## BROKING PVT.LTD`) worth a defensive parsing test."
    deals = list(iter_deals(fixtures_dir / "nse_bulk_historical_1yr_sample.csv", "bulk"))
    match = [d for d in deals if d.client_name_raw == "S I INVESTMENTS ## BROKING PVT.LTD"]
    assert len(match) >= 1


def test_historical_bulk_huf_suffix_name(fixtures_dir):
    # NSE_API_NOTES.md "Self-check" section names this exact HUF example.
    deals = list(iter_deals(fixtures_dir / "nse_bulk_historical_1yr_sample.csv", "bulk"))
    match = [d for d in deals if d.client_name_raw == "PRATIK VIRENDRA MANIYAR HUF"]
    assert len(match) == 2  # grepped: appears on 2 real rows (26255-26256)


def test_daily_and_historical_share_the_same_canonical_fields(fixtures_dir):
    """The daily CSV's plain 'Buy/Sell' header and the historical CSV's
    padded 'Buy / Sell ' header must resolve to the same parsed field
    (NSE_API_NOTES.md §1d point 1)."""
    daily = next(iter(iter_deals(fixtures_dir / "nse_bulk_sample.csv", "bulk")))
    historical = next(iter(iter_deals(fixtures_dir / "nse_bulk_historical_1yr_sample.csv", "bulk")))
    assert daily.side in ("buy", "sell")
    assert historical.side in ("buy", "sell")
