import { Pool, types } from 'pg';

// node-postgres returns NUMERIC/BIGINT columns as strings by default (to
// avoid silent precision loss for values beyond Number.MAX_SAFE_INTEGER)
// and parses DATE columns into a JS Date object. The OpenAPI contract
// wants JSON `number`/`integer` for price/quantity/ids and a plain
// 'YYYY-MM-DD' string (format: date) for date columns, so we install
// explicit type parsers here (the one place 'pg' is imported) rather than
// converting ad hoc in every query. OIDs are pg's well-known builtin type
// OIDs (verified against the `pg-types` package installed as a transitive
// dependency of `pg`: node_modules/pg-types/lib/builtins.js).
//   20   = int8 (BIGINT/BIGSERIAL)     -> parsed as JS number
//   1700 = numeric (price)             -> parsed as JS number
//   1082 = date                        -> left as the raw 'YYYY-MM-DD' string
//   1184 = timestamptz (createdAt etc) -> left as pg's default JS Date
//          (Date serializes via JSON.stringify as toISOString(), matching
//          the contract's `format: date-time`)
types.setTypeParser(20, (val: string) => parseInt(val, 10));
types.setTypeParser(1700, (val: string) => parseFloat(val));
types.setTypeParser(1082, (val: string) => val);

// Connection is configured entirely via DATABASE_URL, matching the env var
// name locked in docker-compose.yml (Phase 0 Track B) for the `api`
// service: postgres://bulkblock:bulkblock_dev_password@postgres:5432/bulk_block_deals
//
// Tests set DATABASE_URL to point at a disposable throwaway Postgres
// instance before importing this module (see src/__tests__/setup).
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  // eslint-disable-next-line no-console
  console.warn('DATABASE_URL is not set; pg Pool will fail to connect.');
}

export const pool = new Pool({
  connectionString,
});
