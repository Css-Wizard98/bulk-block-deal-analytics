"""Placeholder for the one-time historical backfill script (PRD §5).

Phase 1, Agent 1 implements the real year-by-year backfill loop here,
against NSE's historical bulk-deals/block-deals API (as used by
nsepython/nselib) and Track A's saved fixtures/notes. Not implemented in
Phase 0 — no NSE calls belong in this file yet.
"""


def run_backfill() -> None:
    raise NotImplementedError("Implemented in Phase 1 (Agent 1) — see /ingestion/README.md")
