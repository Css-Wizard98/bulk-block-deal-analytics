from __future__ import annotations

from pathlib import Path

import pytest

# ingestion/tests/conftest.py -> parents[1] = ingestion/ -> parents[2] = repo root
FIXTURES_DIR = Path(__file__).resolve().parents[2] / "docs" / "verified"


@pytest.fixture(scope="session")
def fixtures_dir() -> Path:
    assert FIXTURES_DIR.is_dir(), (
        f"Expected real fixtures at {FIXTURES_DIR} (docs/verified/ from Track A). "
        "These are required -- tests must run against real saved NSE/SEBI data, "
        "never invented data (Execution Plan Rule R3)."
    )
    return FIXTURES_DIR
