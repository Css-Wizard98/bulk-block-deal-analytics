import fs from 'fs';
import path from 'path';
import { pool } from '../db';

const SEED_SQL = fs.readFileSync(path.resolve(__dirname, 'fixtures/seed.sql'), 'utf-8');

/**
 * Wipes and re-seeds the throwaway test database with the hand-authored
 * fixture in fixtures/seed.sql. TRUNCATE ... RESTART IDENTITY resets the
 * BIGSERIAL sequences so ids come back deterministic (stocks 1-3,
 * investors 1-4, deals 1-11) on every test run.
 */
export async function resetAndSeed(): Promise<void> {
  await pool.query(
    'TRUNCATE TABLE deals, investors, stocks, ingestion_runs, institutional_reference_cache RESTART IDENTITY CASCADE',
  );
  await pool.query(SEED_SQL);
}
