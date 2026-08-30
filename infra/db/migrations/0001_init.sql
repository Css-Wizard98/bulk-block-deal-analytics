-- 0001_init.sql
-- Canonical schema for the Bulk/Block Deal Analytics Platform.
-- Source of truth: Bulk_Block_Deal_Analytics_PRD.md, Section 8 (Data Model).
-- Every table/column below traces directly to a row in PRD §8. Do not add,
-- remove, or rename fields here without updating the PRD first (per
-- Execution Plan §2, Rule R7 — contracts change in one place).
--
-- Judgment calls made where the PRD states a concept ("PK", "FK -> stocks")
-- but not a concrete SQL type/constraint are called out inline as comments
-- and summarized again in the Track B final report.

BEGIN;

-- ---------------------------------------------------------------------
-- Enums
-- PRD §8 lists these as "enum" columns with an explicit value set in the
-- Notes column for each. Values are copied verbatim from the PRD.
-- ---------------------------------------------------------------------

CREATE TYPE investor_classification AS ENUM (
    'individual',
    'institutional',
    'huf',
    'proprietorship',
    'ambiguous'
);

CREATE TYPE deal_type AS ENUM (
    'bulk',
    'block'
);

CREATE TYPE deal_side AS ENUM (
    'buy',
    'sell'
);

CREATE TYPE ingestion_run_type AS ENUM (
    'backfill',
    'daily'
);

CREATE TYPE ingestion_run_status AS ENUM (
    'success',
    'partial',
    'failed'
);

-- ---------------------------------------------------------------------
-- stocks (PRD §8 "stocks")
-- ---------------------------------------------------------------------

CREATE TABLE stocks (
    id               BIGSERIAL PRIMARY KEY,
    symbol           TEXT NOT NULL UNIQUE,       -- NSE trading symbol, e.g. RELIANCE
    security_name    TEXT NOT NULL,              -- Full company name
    first_seen_date  DATE NOT NULL,              -- First date this stock appeared in ingested deal data
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- investors (PRD §8 "investors")
-- ---------------------------------------------------------------------

CREATE TABLE investors (
    id                          BIGSERIAL PRIMARY KEY,
    normalized_name             TEXT NOT NULL UNIQUE,   -- Normalized Client Name
    raw_name                    TEXT NOT NULL,           -- Original as-disclosed name
    classification              investor_classification NOT NULL,
    classification_method       TEXT NOT NULL,           -- 'keyword' | 'fpi_list' | 'manual' | 'unresolved'
    classification_confidence   NUMERIC NULL,            -- Reserved for future AI-assisted scoring; nullable per PRD
    followed_at                 TIMESTAMPTZ NULL,        -- Null = not followed; timestamp = following since
    created_at                  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- deals (PRD §8 "deals")
-- ---------------------------------------------------------------------

CREATE TABLE deals (
    id            BIGSERIAL PRIMARY KEY,
    deal_date     DATE NOT NULL,
    stock_id      BIGINT NOT NULL REFERENCES stocks(id),
    investor_id   BIGINT NOT NULL REFERENCES investors(id),
    deal_type     deal_type NOT NULL,
    side          deal_side NOT NULL,
    quantity      BIGINT NOT NULL,
    price         NUMERIC NOT NULL,        -- Trade price / weighted avg. price
    remarks       TEXT NULL,               -- As-disclosed remarks field, if any
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- PRD §8: "Indexed on (stock_id, deal_date), (investor_id, deal_date), and
-- deal_date for the filterable/paginated views."
CREATE INDEX idx_deals_stock_id_deal_date ON deals (stock_id, deal_date);
CREATE INDEX idx_deals_investor_id_deal_date ON deals (investor_id, deal_date);
CREATE INDEX idx_deals_deal_date ON deals (deal_date);

-- ---------------------------------------------------------------------
-- ingestion_runs (PRD §8 "ingestion_runs")
-- ---------------------------------------------------------------------

CREATE TABLE ingestion_runs (
    id                 BIGSERIAL PRIMARY KEY,
    run_type           ingestion_run_type NOT NULL,
    started_at         TIMESTAMPTZ NOT NULL,
    finished_at        TIMESTAMPTZ NULL,     -- nullable: a run that has started but not finished has no finish time
    target_date_range  TEXT NOT NULL,        -- e.g. the day, or the year, being fetched
    rows_fetched       INT NOT NULL,
    rows_inserted      INT NOT NULL,
    status             ingestion_run_status NOT NULL,
    error_detail       TEXT NULL
);

-- ---------------------------------------------------------------------
-- institutional_reference_cache (PRD §8 "institutional_reference_cache")
-- ---------------------------------------------------------------------

CREATE TABLE institutional_reference_cache (
    id          BIGSERIAL PRIMARY KEY,
    source      TEXT NOT NULL,          -- e.g. 'sebi_fpi'
    name        TEXT NOT NULL,          -- As published by the source registry
    fetched_at  TIMESTAMPTZ NOT NULL    -- Last refresh time
);

COMMIT;
