"""End-to-end integration test: parse the REAL
`nse_bulk_historical_1yr_sample.csv` and `nse_block_historical_1yr_sample.csv`
fixtures and write them into a real, disposable Postgres database with the
locked schema applied (infra/db/migrations/0001_init.sql).

This test NEVER touches the main `bulk_block_deals` database or port 5432
-- it requires an explicit `INGESTION_TEST_DB_DSN` env var pointing at a
throwaway database, and is skipped entirely if that isn't set, so a bare
`pytest` run in CI/dev never accidentally reaches a real database.

How to run this test for real (see Agent 1's final report for the exact
commands/output used):

    docker run --rm -d --name ingestion-test-pg -p 5433:5432 \
        -e POSTGRES_USER=bulkblock -e POSTGRES_PASSWORD=test \
        -e POSTGRES_DB=ingestion_test postgres:16-alpine
    # wait for healthy, then:
    psql postgres://bulkblock:test@localhost:5433/ingestion_test \
        -f infra/db/migrations/0001_init.sql
    INGESTION_TEST_DB_DSN=postgres://bulkblock:test@localhost:5433/ingestion_test \
        pytest tests/test_db_integration.py -v
"""

from __future__ import annotations

import os

import psycopg2
import pytest

from ingestion import db
from ingestion.classification import build_default_pipeline
from ingestion.parsing import iter_deals

TEST_DSN = os.environ.get("INGESTION_TEST_DB_DSN")

pytestmark = pytest.mark.skipif(
    not TEST_DSN,
    reason=(
        "INGESTION_TEST_DB_DSN not set -- this test requires a real, disposable "
        "Postgres with infra/db/migrations/0001_init.sql applied, and is skipped "
        "by default so it never accidentally touches port 5432 / the main DB."
    ),
)


@pytest.fixture
def conn():
    connection = psycopg2.connect(TEST_DSN)
    yield connection
    connection.close()


@pytest.fixture(autouse=True)
def _clean_tables(conn):
    """Truncate all app tables before each test so tests are independent
    and re-runnable against the same disposable database."""
    cur = conn.cursor()
    cur.execute(
        "TRUNCATE deals, investors, stocks, ingestion_runs, "
        "institutional_reference_cache RESTART IDENTITY CASCADE"
    )
    conn.commit()
    cur.close()


def test_write_real_bulk_and_block_historical_fixtures_end_to_end(conn, fixtures_dir):
    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())

    bulk_deals = iter_deals(fixtures_dir / "nse_bulk_historical_1yr_sample.csv", "bulk")
    bulk_stats = db.write_deals(
        conn, bulk_deals, pipeline, run_type="backfill", target_date_range="bulk:test-2025-2026"
    )

    block_deals = iter_deals(fixtures_dir / "nse_block_historical_1yr_sample.csv", "block")
    block_stats = db.write_deals(
        conn, block_deals, pipeline, run_type="backfill", target_date_range="block:test-2025-2026"
    )

    # Real, verified row counts (see tests/test_parsing.py for how these
    # were confirmed against the actual fixture files, correcting a
    # wc-derived off-by-one in NSE_API_NOTES.md). Every row is inserted,
    # including the small number of real, distinct-but-identical-valued
    # rows the fixtures actually contain (see has_successful_run()'s
    # docstring in ingestion/db.py) -- idempotency is enforced at the
    # ingestion_runs level, not by dropping same-valued rows.
    assert bulk_stats.rows_fetched == 26338
    assert bulk_stats.rows_inserted == 26338
    assert bulk_stats.already_ingested is False

    assert block_stats.rows_fetched == 2276
    assert block_stats.rows_inserted == 2276
    assert block_stats.already_ingested is False

    cur = conn.cursor()

    # --- spot-check: deals table row count matches what we just wrote ---
    cur.execute("SELECT count(*) FROM deals")
    (total_deals,) = cur.fetchone()
    assert total_deals == 26338 + 2276

    cur.execute("SELECT count(*) FROM deals WHERE deal_type = 'bulk'")
    (bulk_count,) = cur.fetchone()
    assert bulk_count == 26338

    cur.execute("SELECT count(*) FROM deals WHERE deal_type = 'block'")
    (block_count,) = cur.fetchone()
    assert block_count == 2276

    # --- spot-check: a specific real row, LAROIA MONA / ANONDITA ---
    # Real row: "01-SEP-2025","ANONDITA","Anondita Medicare Limited","LAROIA MONA","BUY","1,60,000","280.70","-"
    cur.execute(
        """
        SELECT s.symbol, s.security_name, i.raw_name, i.normalized_name,
               i.classification, i.classification_method,
               d.side, d.quantity, d.price, d.remarks, d.deal_type
        FROM deals d
        JOIN stocks s ON s.id = d.stock_id
        JOIN investors i ON i.id = d.investor_id
        WHERE i.normalized_name = 'LAROIA MONA' AND s.symbol = 'ANONDITA'
          AND d.deal_date = '2025-09-01'
        """
    )
    row = cur.fetchone()
    assert row is not None, "expected the real LAROIA MONA / ANONDITA row to be written"
    (
        symbol,
        security_name,
        raw_name,
        normalized_name,
        classification,
        classification_method,
        side,
        quantity,
        price,
        remarks,
        deal_type,
    ) = row
    assert symbol == "ANONDITA"
    assert security_name == "Anondita Medicare Limited"
    assert raw_name == "LAROIA MONA"
    assert normalized_name == "LAROIA MONA"
    assert classification == "ambiguous"  # no institutional/HUF/FPI signal
    assert classification_method == "unresolved"
    assert side == "buy"
    assert quantity == 160000
    assert str(price) == "280.70"
    assert remarks == "-"
    assert deal_type == "bulk"

    # --- spot-check: a real institutional row via keyword, DEVI TRADERS LLP ---
    cur.execute(
        "SELECT classification, classification_method FROM investors WHERE normalized_name = 'DEVI TRADERS LLP'"
    )
    row = cur.fetchone()
    assert row == ("institutional", "keyword")

    # --- spot-check: a real HUF row, PRATIK VIRENDRA MANIYAR HUF ---
    cur.execute(
        "SELECT classification, classification_method FROM investors "
        "WHERE normalized_name = 'PRATIK VIRENDRA MANIYAR HUF'"
    )
    row = cur.fetchone()
    assert row == ("huf", "keyword")

    # --- spot-check: a real block-deal row with blank Remarks -> NULL ---
    # Real row: "01-SEP-2025","CARBORUNIV","Carborundum Univ Ltd","MURUGAPPAN ARUNACHALAM CHILDREN TRUST","SELL","3,00,000","915.00",
    cur.execute(
        """
        SELECT d.remarks, d.quantity, d.price, d.side, i.classification
        FROM deals d
        JOIN investors i ON i.id = d.investor_id
        JOIN stocks s ON s.id = d.stock_id
        WHERE i.normalized_name = 'MURUGAPPAN ARUNACHALAM CHILDREN TRUST'
          AND s.symbol = 'CARBORUNIV' AND d.deal_date = '2025-09-01'
        """
    )
    row = cur.fetchone()
    assert row is not None
    remarks, quantity, price, side, classification = row
    assert remarks is None  # blank historical-block Remarks -> NULL
    assert quantity == 300000
    assert str(price) == "915.00"
    assert side == "sell"
    assert classification == "institutional"  # TRUST keyword

    # --- stocks table sanity: distinct symbols seen equals distinct
    #     symbols upserted, and first_seen_date is populated ---
    cur.execute("SELECT count(*) FROM stocks")
    (stock_count,) = cur.fetchone()
    assert stock_count > 0
    cur.execute("SELECT count(*) FROM stocks WHERE first_seen_date IS NULL")
    (null_first_seen,) = cur.fetchone()
    assert null_first_seen == 0

    # --- ingestion_runs: one row per write_deals() call, both successful ---
    cur.execute(
        "SELECT run_type, target_date_range, rows_fetched, rows_inserted, status "
        "FROM ingestion_runs ORDER BY id"
    )
    runs = cur.fetchall()
    assert len(runs) == 2
    assert runs[0] == ("backfill", "bulk:test-2025-2026", 26338, 26338, "success")
    assert runs[1] == ("backfill", "block:test-2025-2026", 2276, 2276, "success")

    cur.close()


def test_rerunning_write_deals_with_same_label_is_idempotent(conn, fixtures_dir):
    """Calling write_deals() twice with the SAME (run_type,
    target_date_range) must not duplicate deal rows -- the second call is
    a no-op, per has_successful_run()'s run-level idempotency (see
    ingestion/db.py's docstring for why per-row value-equality dedup was
    tried and rejected: real NSE data contains genuinely distinct rows
    that are identical across every column this table has)."""
    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())
    path = fixtures_dir / "nse_block_historical_1yr_sample.csv"

    first_stats = db.write_deals(
        conn,
        iter_deals(path, "block"),
        pipeline,
        run_type="backfill",
        target_date_range="block:same-label",
    )
    second_stats = db.write_deals(
        conn,
        iter_deals(path, "block"),
        pipeline,
        run_type="backfill",
        target_date_range="block:same-label",
    )

    assert first_stats.rows_inserted == 2276
    assert first_stats.already_ingested is False
    assert second_stats.already_ingested is True
    assert second_stats.rows_fetched == 0
    assert second_stats.rows_inserted == 0

    cur = conn.cursor()
    cur.execute("SELECT count(*) FROM deals")
    (total,) = cur.fetchone()
    assert total == 2276  # not 4552 -- the second call was skipped entirely

    cur.execute(
        "SELECT count(*) FROM ingestion_runs WHERE target_date_range = 'block:same-label'"
    )
    (run_count,) = cur.fetchone()
    assert run_count == 1  # the skipped second call did not add another row
    cur.close()


def test_rerunning_write_deals_with_different_label_reinserts(conn, fixtures_dir):
    """A DIFFERENT target_date_range label is treated as a genuinely new
    ingestion job and is NOT skipped -- this is the deliberate flip side
    of run-level idempotency: it only protects against re-running the
    exact same labeled job twice, not against a caller reusing the same
    source file under two different labels (which would be a caller bug,
    not something this layer can detect from the locked schema alone)."""
    pipeline = build_default_pipeline(fpi_reference_normalized_names=set())
    path = fixtures_dir / "nse_block_historical_1yr_sample.csv"

    first_stats = db.write_deals(
        conn, iter_deals(path, "block"), pipeline, run_type="backfill", target_date_range="label-a"
    )
    second_stats = db.write_deals(
        conn, iter_deals(path, "block"), pipeline, run_type="backfill", target_date_range="label-b"
    )

    assert first_stats.rows_inserted == 2276
    assert second_stats.rows_inserted == 2276
    assert second_stats.already_ingested is False

    cur = conn.cursor()
    cur.execute("SELECT count(*) FROM deals")
    (total,) = cur.fetchone()
    assert total == 2276 * 2
    cur.close()


def test_reference_cache_refresh_and_load(conn):
    """Real integration of institutional_reference_cache write + read,
    using the actual SEBI sample names (real fixture content, loaded via
    ingestion.reference_cache in a separate unit path -- here exercised
    directly against the real DB)."""
    cur = conn.cursor()
    names = ["1729 CAPITAL", "1895 AANDELEN MACRO OPPORTUNITIES FONDS"]
    count = db.refresh_reference_cache(cur, "sebi_fpi", names)
    conn.commit()
    assert count == 2

    cur.execute("SELECT count(*) FROM institutional_reference_cache WHERE source = 'sebi_fpi'")
    (db_count,) = cur.fetchone()
    assert db_count == 2

    loaded = db.load_reference_normalized_names(cur, "sebi_fpi")
    assert loaded == {"1729 CAPITAL", "1895 AANDELEN MACRO OPPORTUNITIES FONDS"}
    cur.close()
