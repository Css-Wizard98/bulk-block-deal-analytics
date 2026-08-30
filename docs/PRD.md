# Product Requirements Document
## Bulk/Block Deal Analytics Platform (HNI Tracker)

**Version:** 1.0 (v1 scope, as agreed)
**Owner:** Meghana
**Status:** Approved for build — captured from requirements interview on 2026-08-30

---

## 1. Overview & Problem Statement

NSE publishes daily disclosures of **bulk deals** (single-day trades exceeding 0.5% of a listed company's shares) and **block deals** (large trades, minimum ~₹10 crore / 2 lakh shares, executed in a separate trading window). Both disclosures include only a raw `Client Name` string per trade — there is no institutional/individual flag from the exchange.

For a retail investor tracking "smart money" (high-net-worth individuals) in these disclosures, the raw daily/weekly reports are noisy: institutional trades (mutual funds, FIIs/FPIs, insurers, banks) dominate the volume and drown out the individual/HNI activity that's actually interesting to follow. There is no existing tool that filters bulk/block deal history down to individual investors specifically, lets you track a chosen set of HNIs over time, or lets you look up a stock's HNI ownership history at a glance.

This platform ingests 10 years of historical NSE bulk/block deal data plus ongoing daily data, classifies each disclosed name as individual/HNI vs. institutional, and provides a personal analytics dashboard to browse deals by investor, by stock, and by date — with a "following" list to keep an eye on specific HNIs.

## 2. Goals (v1)

- **G1.** Ingest 10 years of historical NSE bulk + block deal data, one time.
- **G2.** Ingest new bulk + block deal data automatically every day (~10pm IST).
- **G3.** Classify every disclosed `Client Name` as individual/HNI, institutional, or ambiguous — filtering the app's default views down to individual/HNI activity.
- **G4.** Let the user browse all deals for a given stock, with the HNIs involved and the timeline of their activity.
- **G5.** Let the user browse all historical deals for a given individual investor.
- **G6.** Let the user maintain a personal "following" list of HNIs, with a homepage summarizing their recent activity.
- **G7.** Run cheaply and reliably, unattended, without requiring the user's own machine to be on.

## 3. Non-Goals (v1)

- **NG1.** BSE data — NSE only for v1 (BSE has no clean scrapeable data source; revisit later if needed).
- **NG2.** Live/real-time market data, quotes, or fundamentals inside the app — the stock page links out to Yahoo Finance instead of storing any price data.
- **NG3.** Multi-user support or authentication — this is a single-user personal tool.
- **NG4.** AI-assisted classification — deferred; the classification pipeline is built to support adding it later without a rewrite, but v1 ships with keyword + reference-list rules only.
- **NG5.** Fuzzy/automatic entity resolution across differently-spelled names for the same person — v1 uses exact normalized name matching; a manual merge tool is a fast-follow.
- **NG6.** Mobile-responsive layout — desktop-first only.
- **NG7.** Light mode — dark mode only.

## 4. Target User

A single user (the product owner) tracking HNI activity in Indian equities as a personal research tool. No other users, no external sharing requirements in v1.

## 5. Data Scope & Sources

| Item | Decision |
|---|---|
| Exchange(s) | NSE only |
| Deal types | Bulk deals **and** block deals |
| History depth | 10 years, backfilled once |
| Ongoing ingestion | Daily, ~10pm IST |
| Historical source | NSE's historical bulk-deals / block-deals API (as used by libraries like `nsepython`/`nselib`); capped at ~1 year per query, so the backfill loops year-by-year |
| Daily source | Same NSE API/endpoints, queried for the current day's data |
| Raw fields captured per deal | Trade date, symbol, security name, client name, buy/sell, quantity, trade price, deal type (bulk/block), remarks |

**Known data risk:** the unofficial NSE-scraping libraries (nsepython/nselib) work by impersonating a browser against NSE's public JSON endpoints, and periodically break when NSE changes anti-bot protections until the library maintainers patch it. Mitigated by version-pinning, a retry/backoff strategy, and the `ingestion_runs` log (Section 8) surfacing failures instead of failing silently.

## 6. HNI / Institutional Classification

Since NSE does not disclose an investor-type flag, classification is inferred from the free-text `Client Name` string via a **layered, pluggable pipeline**, run once per unique (normalized) name — not per transaction:

1. **Keyword rules** (free, instant): substring/suffix matching against known institutional markers — `LTD`, `LIMITED`, `PVT`, `LLP`, `FUND`, `TRUST`, `MF`, `AIF`, `INSURANCE`, `PENSION`, `BANK`, `NOMINEE`, `CLEARING`, `CUSTODIAN`, `FII`, `FPI`, `CAPITAL`, `SECURITIES`, `ASSET MANAGEMENT`, `HOLDINGS`, `CORP`, etc. HUFs (`HUF`) and sole proprietorships (`PROPRIETOR`, generic trading-name patterns) are tagged with their own distinct label rather than forced into individual or institutional.
2. **Reference-list match**: a periodically-refreshed cached snapshot of SEBI's registered FPI list (~11,700 names) catches foreign institutional investors that keyword rules would miss.
3. **Residual bucket**: anything not resolved by steps 1–2 is tagged `ambiguous` and **kept, never dropped**, so it can be reviewed/reclassified manually later — either by hand or, in a future version, by an AI classification step slotted into this same pipeline (Section 12, Phase 2).

The app's default views (homepage, deals page, investor lists) show `individual`/`HNI` and `ambiguous` records; `institutional` records are retained in the database for audit but excluded from default views.

**Known limitation:** this is a best-effort heuristic, not an exchange-certified classification — there is no canonical institutional/individual taxonomy published by SEBI/NSE. Misclassifications are expected at the margins (e.g., a proprietorship trading under a personal name, or an individual whose surname resembles an institutional keyword).

## 7. Entity Resolution (Investors)

The same real individual can appear across 10 years of disclosures with minor name variations (spacing, punctuation, shortened vs. full name). v1 treats each distinct **normalized** name (trimmed, uppercased, whitespace-collapsed) as its own investor record — no fuzzy/phonetic matching. A manual "merge two investor records into one" tool is a known, explicitly deferred fast-follow (Section 12).

## 8. Data Model

### `stocks`
| Column | Type | Notes |
|---|---|---|
| id | PK | |
| symbol | text, unique | NSE trading symbol, e.g. `RELIANCE` |
| security_name | text | Full company name, e.g. "Reliance Industries Limited" |
| first_seen_date | date | First date this stock appeared in ingested deal data |
| created_at / updated_at | timestamp | |

Only stocks that actually appear in the ingested deal data are stored — not the full NSE listed universe.

### `investors`
| Column | Type | Notes |
|---|---|---|
| id | PK | |
| normalized_name | text, unique | Normalized `Client Name` |
| raw_name | text | Original as-disclosed name (kept for audit/display) |
| classification | enum | `individual`, `institutional`, `huf`, `proprietorship`, `ambiguous` |
| classification_method | text | Which pipeline step resolved it (`keyword`, `fpi_list`, `manual`, `unresolved`) |
| classification_confidence | numeric, nullable | Reserved for future AI-assisted scoring |
| followed_at | timestamp, nullable | Null = not followed; timestamp = following since (drives the homepage watchlist — no separate table needed for a single-user app) |
| created_at / updated_at | timestamp | |

### `deals`
| Column | Type | Notes |
|---|---|---|
| id | PK | |
| deal_date | date | |
| stock_id | FK → stocks | |
| investor_id | FK → investors | |
| deal_type | enum | `bulk`, `block` |
| side | enum | `buy`, `sell` |
| quantity | bigint | |
| price | numeric | Trade price / weighted avg. price |
| remarks | text, nullable | As-disclosed remarks field, if any |
| created_at | timestamp | |

Indexed on `(stock_id, deal_date)`, `(investor_id, deal_date)`, and `deal_date` for the filterable/paginated views.

### `ingestion_runs`
| Column | Type | Notes |
|---|---|---|
| id | PK | |
| run_type | enum | `backfill`, `daily` |
| started_at / finished_at | timestamp | |
| target_date_range | text | e.g. the day, or the year, being fetched |
| rows_fetched / rows_inserted | int | |
| status | enum | `success`, `partial`, `failed` |
| error_detail | text, nullable | |

Purely operational — used to debug the unattended nightly job and the one-time backfill, not surfaced in the main UI (though nothing stops adding an admin view later).

### `institutional_reference_cache`
| Column | Type | Notes |
|---|---|---|
| id | PK | |
| source | text | e.g. `sebi_fpi` |
| name | text | As published by the source registry |
| fetched_at | timestamp | Last refresh time |

Supports classification pipeline step 2; refreshed periodically (e.g. monthly) alongside the daily ingestion job.

## 9. System Architecture

```
                      ┌─────────────────────────────┐
   NSE historical /   │   Python ingestion service   │
   daily deal data ──▶│  (backfill script + daily    │──▶  PostgreSQL
                      │   cron job, classification    │     (self-hosted
                      │   pipeline)                    │      on EC2)
                      └─────────────────────────────┘         │
                                                                │
                      ┌─────────────────────────────┐          │
                      │   Node.js + TypeScript API   │◀─────────┘
                      │        (Express)              │
                      └─────────────────────────────┘
                                    │
                                    ▼
                      ┌─────────────────────────────┐
                      │  React + TypeScript frontend  │
                      │        (Ant Design, dark)      │
                      └─────────────────────────────┘
```

- **Ingestion service (Python):** owns the NSE backfill + daily fetch + classification pipeline (using `nsepython`/`nselib`-style historical API access) and writes directly to Postgres. Chosen over Node because the mature "talk to NSE" libraries are Python-only.
- **API (Node.js + TypeScript, Express):** serves the frontend; read-heavy REST API over the same Postgres database. No authentication in v1 (single-user; a shared-secret gate only if/when publicly exposed).
- **Frontend (React + TypeScript + Ant Design):** dark-mode-only, desktop-first, functional-MVP styling using Ant Design defaults. Ant's `Table` component (with sorting/filtering/pagination built in, and full support for controlled/server-side pagination if custom pagination is needed later) backs the deals/list views; Recharts renders the timeline charts on the investor and stock detail pages.
- **Deployment:** both the Node API and self-hosted Postgres run in Docker containers on a single AWS EC2 instance (Docker Compose), avoiding managed AWS services beyond EC2 + S3 so the whole stack stays portable to another provider later.

## 10. API Surface (indicative)

| Endpoint | Purpose |
|---|---|
| `GET /api/deals` | Paginated deals list; filters: `year`, `month`, `day`, `stockSymbol`, `side` (buy/sell), `dealType` (bulk/block) |
| `GET /api/investors/:id` | Investor profile: raw + normalized name, classification, followed status |
| `GET /api/investors/:id/deals` | Paginated deal history for one investor + summary stats (total buy/sell value, distinct stocks touched, first/last deal date) |
| `POST /api/investors/:id/follow` | Set `followed_at = now()` |
| `DELETE /api/investors/:id/follow` | Set `followed_at = null` |
| `GET /api/home/following` | Followed investors + each one's 5 most-recent transactions |
| `GET /api/stocks/:symbol` | Stock profile: symbol, security name |
| `GET /api/stocks/:symbol/deals` | Paginated deal history for one stock (all involved HNIs + timeline) + summary stats |

## 11. Frontend Pages

1. **Homepage** — one card per followed investor, each showing their own 5 most-recent transactions. Follow/unfollow managed from investor pages.
2. **Deals Page** — paginated table of all deals, filterable by day/month/year, stock, buy/sell side, and deal type.
3. **Individual Investor Page** — paginated deal history table + summary stats panel + timeline chart (buy/sell markers over time), reachable by filtering/searching by investor.
4. **Stock Page** — paginated deal history table (all HNIs who've traded this stock) + summary stats panel + timeline chart, plus an outbound link to Yahoo Finance (`https://finance.yahoo.com/quote/{SYMBOL}.NS`) for live price/fundamentals — no market data stored in-app.

## 12. Roadmap Beyond v1 (explicitly deferred, not built now)

| Fast-follow | Trigger to revisit |
|---|---|
| AI-assisted classification step in the pipeline | If the `ambiguous` bucket turns out too large to be practically useful (pipeline already designed to accept this as a pluggable step) |
| Manual "merge investor records" tool | If duplicate-investor noise from name-spelling variants becomes a real annoyance |
| Light mode toggle | If desired later (Ant Design's theming makes this a small addition, not a redesign) |
| Mobile-responsive layout | If the app ends up used from a phone regularly |
| Live price/quote data stored in-app | If the Yahoo Finance link-out proves insufficient |
| Migration off AWS to Oracle Cloud "Always Free" | If/when AWS costs become a real concern post-free-credit (self-hosted Docker design keeps this a half-day server swap, not a rebuild) |
| BSE data | If NSE-only coverage proves insufficient |

## 13. Infrastructure & Cost

| Item | Decision / estimate |
|---|---|
| Cloud | AWS (new account → $100–200 credit, valid ~6 months) |
| Compute | Single EC2 instance (t3.micro-class), running Node API + self-hosted Postgres via Docker Compose |
| Database hosting | Self-hosted Postgres on the same EC2 instance — **not** RDS (RDS would run ~3x the cost — roughly $32–35/mo vs. ~$9–10/mo self-hosted — for a workload this small: a few hundred thousand rows, one user) |
| Backups | Nightly `pg_dump` pushed to S3 (pennies/month) so data survives even if the EC2 instance/disk is lost |
| Post-credit run cost | ≈ $9–10/month (EC2 + EBS), once the 6-month credit period ends |
| Portability | Deliberately avoids AWS-managed services beyond EC2 + S3; a later move to Oracle Cloud's Always-Free tier (or any other VM host) is a server swap (new VM → Docker → restore `pg_dump` → repoint DNS), not a rebuild |

## 14. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| NSE anti-bot changes break the scraping library | Pin exact library versions; retry/backoff; `ingestion_runs` log surfaces failures instead of failing silently; fallback path to re-derive from the current-day snapshot CSV if the historical API breaks |
| Classification heuristic misclassifies edge cases (HUFs, proprietorships, coincidental name matches) | Distinct tags for HUF/proprietorship; `ambiguous` bucket is retained and reviewable rather than force-classified or dropped |
| Same investor appears as multiple records due to name spelling variance | Known v1 limitation; manual merge tool is a scoped fast-follow |
| AWS free-credit window (6 months) runs out | Post-credit cost is known and small (~$9–10/mo); Oracle Cloud migration path is pre-planned |
| Single EC2 instance (1GB RAM class) runs both API and Postgres | Small connection pool, modest `shared_buffers`, swapfile as insurance — appropriate given the low-concurrency, single-user workload |

## 15. Open Questions / Explicitly Deferred Decisions

- Whether the `ambiguous` classification bucket is small enough in practice to leave manual, or large enough to warrant adding the AI classification step (Section 12) — to be assessed after the initial backfill.
- Whether/when to move off AWS — deferred until cost or free-tier expiry makes it relevant.

---

*This document reflects the requirements interview conducted on 2026-08-30. It is intended as a living spec — update it as decisions evolve during the build.*
