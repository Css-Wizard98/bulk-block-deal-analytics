"""Environment-driven configuration.

`DATABASE_URL` is read from the environment using the exact variable name
Track B's committed `docker-compose.yml` already sets for the `ingestion`
service (`postgres://bulkblock:bulkblock_dev_password@postgres:5432/bulk_block_deals`),
so this module doesn't invent a second, competing env var name for the
same thing. The literal default below matches that same file for local
`docker-compose up` convenience; it is never used by the test suite here,
which always requires an explicit `INGESTION_TEST_DB_DSN` for the
integration test (see tests/test_db_integration.py) -- so a missing/unset
`DATABASE_URL` can never cause a test to silently hit the real dev/prod
database on port 5432.
"""

from __future__ import annotations

import os

DEFAULT_DEV_DSN = "postgres://bulkblock:bulkblock_dev_password@postgres:5432/bulk_block_deals"


def get_database_url() -> str:
    return os.environ.get("DATABASE_URL", DEFAULT_DEV_DSN)


# SEBI FPI reference source identifier, matching
# institutional_reference_cache.source's documented example value in PRD §8
# ("source | text | e.g. `sebi_fpi`").
FPI_SOURCE = "sebi_fpi"
