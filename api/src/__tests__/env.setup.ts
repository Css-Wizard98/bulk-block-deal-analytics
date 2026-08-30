// Jest `setupFiles` entry: runs before any test module (including src/db.ts,
// which reads process.env.DATABASE_URL at import time) is loaded.
// Points at the disposable throwaway Postgres started for this test run
// (see final report for the exact `docker run` command) — never the main
// bulk_block_deals database or host port 5432.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgres://bulkblock:test@localhost:5434/api_test';
