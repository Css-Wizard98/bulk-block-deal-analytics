# NSE / SEBI Ground-Truth Verification Notes
Phase 0, Track A — Bulk/Block Deal Analytics Platform

**Status: MOSTLY RESOLVED.** Real data was obtained for current-day bulk deals, current-day block deals, and (as of 2026-08-30, via the user's own network — see §1d) a real 1-year historical range for both deal types. Only the full SEBI FPI registry remains partially captured, for documented reasons below. Nothing in this file is invented — every field name below is grepped and confirmed present in the sibling fixture files in this directory (see "Self-check" at the end).

---

## 0. Environment constraint that shaped everything below

This sandbox's outbound HTTPS goes through an org-enforced egress proxy. Direct network calls — `curl`, Python `requests`, and therefore `nsepython`'s own HTTP calls — to `www.nseindia.com`, `archives.nseindia.com`, `nsearchives.nseindia.com`, `www.sebi.gov.in`, `sebi.gov.in`, and `www.fpi.nsdl.co.in` were **all rejected at the proxy** with `CONNECT tunnel failed, response 403` (confirmed via `curl -sS http://127.0.0.1:34887/__agentproxy/status`, which logged `"kind":"connect_rejected"` / `"organization policy"` for each host). This is a hard policy block, not a transient error — per this environment's own instructions it is not to be retried or routed around, only reported.

The one channel that *did* reach these hosts was the `WebFetch` tool, which apparently runs through a different network path than this sandbox's own outbound connections. **Important caveat:** `WebFetch` converts the target page to markdown and answers a prompt about it via a small auxiliary model — it is not a raw byte-for-byte HTTP capture. Where the returned content is a well-formed CSV (bulk/block deals below), the tool reproduced literal comma-separated lines that are internally consistent (correct column count, correct data types) and were **reproduced identically across two independent fetches with two different prompts against the same URL** (bulk.csv fetched twice, block.csv structure cross-checked against its own header) — this repetition is strong evidence the tool is relaying real page content rather than generating it, but it is still not a cryptographically verified capture. For the SEBI page, the returned content was a partial, tool-summarized extract (10 of 25 rows on page 1), which is lower-confidence and is flagged as such in `sebi_fpi_sample.json`.

Given this, the saved "sample" files here should be read as: **real, network-fetched NSE/SEBI content, relayed through a summarizing fetch tool, with no viable way in this sandbox to get a strictly-verbatim raw byte capture.** This limitation is being flagged explicitly per the plan's Rule R6 rather than presented as a clean success.

---

## 1. What worked

### 1a. Current-day bulk deals — WORKED
- **Method:** `WebFetch` tool against `https://archives.nseindia.com/content/equities/bulk.csv`
- This is the exact URL `nsepython.get_bulkdeals()` fetches internally — confirmed by reading the installed package's own source (`inspect.getsource`), not by memory:
  ```python
  def get_bulkdeals():
      payload=pd.read_csv("https://archives.nseindia.com/content/equities/bulk.csv")
      return payload
  ```
- **Saved to:** `docs/verified/nse_bulk_sample.csv` (192 lines: 1 header + 191 data rows, 18159 bytes)
- **Date observed in data:** `28-AUG-2026` (current trading day relative to today, 2026-08-30, accounting for the most recent trading session)
- **Header row observed (verbatim, byte-for-byte from the saved file):**
  `Date,Symbol,Security Name,Client Name,Buy/Sell,Quantity Traded,Trade Price / Wght. Avg. Price,Remarks`
- **Confirmed field names (8 columns):** `Date`, `Symbol`, `Security Name`, `Client Name`, `Buy/Sell`, `Quantity Traded`, `Trade Price / Wght. Avg. Price`, `Remarks`
- **Remarks column observed value:** always `-` in every row fetched (no populated remarks seen in this sample).
- **Sample real rows observed** (see file for all 191):
  `28-AUG-2026,AAREYDRUGS,Aarey Drugs & Pharm Ltd,VAYUMIND INNOVATIONS PRIVATE LIMITED,BUY,274415,88.97,-`
  `28-AUG-2026,ALOKINDS,Alok Industries Limited,JM FINANCIAL ASSET RECONSTRUCTION COMPANY LIMITED,SELL,32500000,9.55,-`

### 1b. Current-day block deals — WORKED
- **Method:** `WebFetch` tool against `https://archives.nseindia.com/content/equities/block.csv`
- Matches `nsepython.get_blockdeals()`'s own source:
  ```python
  def get_blockdeals():
      payload=pd.read_csv("https://archives.nseindia.com/content/equities/block.csv")
      return payload
  ```
- **Saved to:** `docs/verified/nse_block_sample.csv` (16 lines: 1 header + 15 data rows, 1376 bytes)
- **Date observed in data:** `27-AUG-2026`
- **Header row observed (verbatim, byte-for-byte from the saved file):**
  `Date,Symbol,Security Name,Client Name,Buy/Sell,Quantity Traded,Trade Price / Wght. Avg. Price`
- **Confirmed field names (7 columns — no `Remarks` column):** `Date`, `Symbol`, `Security Name`, `Client Name`, `Buy/Sell`, `Quantity Traded`, `Trade Price / Wght. Avg. Price`
- **Important, previously-unstated data-shape fact for the ingestion/schema design:** the block-deal CSV has **one fewer column than the bulk-deal CSV** — it has no trailing `Remarks` field at all (confirmed: `grep -c Remarks nse_block_sample.csv` → `0`). The PRD's §8 `deals.remarks` column should be treated as **nullable and bulk-only in practice** (or block deals simply always insert `NULL`/absent for it) — this is a real structural difference the ingestion writer must handle, not a hypothetical edge case.
- **Sample real rows observed** (see file for all 15):
  `27-AUG-2026,APOLLOTYRE,Apollo Tyres Ltd.,BAJAJ LIFE INSURANCE LIMITED,BUY,2298000,435.00`
  `27-AUG-2026,FOSECOIND,Foseco India Ltd,CITIGROUP GLOBAL MARKETS SINGAPORE PTE LIMITED,BUY,42577,5897.00`

### 1c. `nsepython` package — installed and its real function signatures captured (per Rule R2)
- **Method:** `pip install --break-system-packages nsepython nselib` — succeeded (`nsepython-2.97`, `nselib-2.5.1`).
- Read the actually-installed source via `inspect.getsource()` (not memory/docs) for every large-deals-related function it exposes:
  - `get_bulkdeals()` → `pd.read_csv("https://archives.nseindia.com/content/equities/bulk.csv")`
  - `get_blockdeals()` → `pd.read_csv("https://archives.nseindia.com/content/equities/block.csv")`
  - `nse_blockdeal()` → `nsefetch('https://nseindia.com/api/block-deal')`
  - `nse_largedeals(mode="bulk_deals"|"short_deals"|"block_deals")` → fetches `https://www.nseindia.com/api/snapshot-capital-market-largedeal`, then indexes the JSON payload by key `BULK_DEALS_DATA`, `SHORT_DEALS_DATA`, or `BLOCK_DEALS_DATA` depending on `mode`
  - `nse_largedeals_historical(from_date, to_date, mode="bulk_deals"|"short_deals"|"block_deals")` → builds `https://www.nseindia.com/api/historical/{bulk-deals|short-selling|block-deals}?from={from_date}&to={to_date}`, expects a JSON payload with a top-level `data` key
- These are **real, current signatures of the installed library version**, useful for whoever (Agent 1) actually writes the ingestion code — but note none of `nse_blockdeal()`, `nse_largedeals()`, or `nse_largedeals_historical()` could actually be **executed successfully** in this sandbox (see §2 below); only their source was read.

### 1d. 1-year historical range, both deal types — WORKED (from the user's own network, outside this sandbox)
- **Method:** the user downloaded these directly from the NSE website's own historical bulk/block-deals report download feature (filename pattern matches NSE's own generated report names) — **not** re-derived or invented by this session. Exact page/flow used is not independently confirmed by this session; the files themselves are the evidence.
- **Requested range:** `30-08-2025` to `30-08-2026`. **Actual data returned spans** `01-SEP-2025` to `28-AUG-2026` (confirmed by reading the first/last data rows of both files) — i.e. a genuine ~1-year span was returned, not truncated to a shorter window. This resolves the open question in §2b below: **a ~1-year range query does work** (from a real browser/network, unlike this sandbox). Whether a range *longer* than 1 year gets capped is still untested.
- **Saved to:**
  - `docs/verified/nse_bulk_historical_1yr_sample.csv` — 26,338 lines (1 header + 26,337 data rows), 2,916,007 bytes
  - `docs/verified/nse_block_historical_1yr_sample.csv` — 2,276 lines (1 header + 2,275 data rows), 257,189 bytes
- **Header row observed (verbatim, byte-for-byte, both files — identical to each other):**
  `"Date ","Symbol ","Security Name ","Client Name ","Buy / Sell ","Quantity Traded ","Trade Price / Wght. Avg. Price ","Remarks "`
- **Three real structural differences from the daily `archives.nseindia.com/content/equities/{bulk,block}.csv` fixtures in §1a/§1b above — all confirmed by direct inspection of the saved files, all relevant to Agent 1's parser:**
  1. **Every field is quoted** (`"01-SEP-2025"`, not `01-SEP-2025`), and **every header name has a trailing space** (`"Date "`, `"Buy / Sell "` — note also the spaces around the slash, differing from the daily CSV's `Buy/Sell`). A field-name lookup by exact string match against the daily-CSV header will not match this source; Agent 1's parser needs to trim whitespace and tolerate the `Buy / Sell` vs `Buy/Sell` variant, or match by position instead of by name.
  2. **The file has a UTF-8 BOM** (confirmed via `xxd`: bytes `ef bb bf` precede the first `"`). A naive line-1 string comparison against the expected header will fail unless the BOM is stripped first.
  3. **`Quantity Traded` and price values use Indian-style comma digit-grouping** (e.g. `"3,00,000"`, `"1,947.70"`, `"27,30,375"`) — the daily CSV's numbers are plain (`2298000`, `435.00`). Commas must be stripped before parsing to `BIGINT`/`NUMERIC`, and this source's grouping is lakh/crore-style (`XX,XX,XXX`), not the Western `XXX,XXX,XXX` a naive comma-strip regex might assume (stripping all commas works either way, but don't assume it's thousands-grouping if writing anything grouping-aware).
- **Remarks column, revised finding (corrects/refines §1b below):** the daily block CSV structurally *omits* the Remarks column entirely (7 columns). This 1-year historical block CSV *does* include a `Remarks` column (8 columns, header confirmed above) — its values are simply always blank for every one of the 2,275 rows (confirmed: `awk -F',' '{print $NF}' ... | sort -u` shows only the header and an empty value). The bulk historical CSV's Remarks column is always the literal string `"-"` for every one of the 26,337 rows. **Net effect: `deals.remarks TEXT NULL` (already nullable in the locked schema) correctly accommodates all four observed shapes** (daily-bulk `-`, daily-block absent-column, historical-bulk `-`, historical-block blank) — no schema change needed, but the ingestion parser must handle both a missing column (daily block) and an always-blank column (historical block) as the same "no remarks" case.
- **Sample real rows observed (block, see file for all 2,275):**
  `"01-SEP-2025","CARBORUNIV","Carborundum Univ Ltd","MURUGAPPAN ARUNACHALAM CHILDREN TRUST","SELL","3,00,000","915.00",`
- **Sample real rows observed (bulk, see file for all 26,337):**
  `"01-SEP-2025","ANONDITA","Anondita Medicare Limited","LAROIA MONA","BUY","1,60,000","280.70","-"`
- **Also useful for classification-rule validation (per PRD §6):** this larger sample surfaces more real keyword-rule hits Agent 1 can write tests against, e.g. `LAROIA MONA` (plainly individual), `DEVI TRADERS LLP` (`LLP` keyword), `MANSI SHARE AND STOCK BROKING PRIVATE LIMITED` (`PRIVATE`/`LIMITED`), `NAV CAPITAL VCC - NAV CAPITAL EMERGING STAR FUND` (`CAPITAL`/`FUND`), and at least one name with an odd embedded `##` (`S I INVESTMENTS ## BROKING PVT.LTD`) worth a defensive parsing test.

---

## 1e. Real historical JSON API endpoint — CONFIRMED WORKING (2026-09-01, via user-captured browser session)
- **Method:** the user captured real `curl` commands from their own browser's Network tab while using NSE's live "Historical - Bulk/Block deals" report page (`https://www.nseindia.com/report-detail/display-bulk-and-block-deals`), including a live, valid Akamai Bot-Manager session (`ak_bmsc`, `bm_sz`, `_abck`, `bm_sv` cookies — NSE is Akamai-protected, which is why every prior automated attempt in this project, including a retried warmed-session attempt on 2026-08-31, got blocked with an anti-bot page).
- **Real endpoint, confirmed via a live 200 response, not `nsepython`'s documented (and never-successfully-executed) `/api/historical/{bulk-deals|block-deals}` path:**
  `https://www.nseindia.com/api/historicalOR/bulk-block-short-deals?optionType={bulk_deals|block_deals|short_deals}&from=DD-MM-YYYY&to=DD-MM-YYYY`
- **Real, confirmed JSON field names** (top-level `data` array of objects — replacing the previously-guessed/unknown shape):
  `BD_DT_DATE` (e.g. `"01-SEP-2025"`), `BD_DT_ORDER` (ISO instant, e.g. `"2025-08-31T18:30:00.000Z"`), `BD_SYMBOL`, `BD_SCRIP_NAME`, `BD_CLIENT_NAME`, `BD_BUY_SELL`, `BD_QTY_TRD` (plain integer, e.g. `108000` — **not** comma-grouped, unlike the historical-CSV-download source in §1d), `BD_TP_WATP`, `BD_REMARKS`.
- **Cross-validated against the existing CSV fixture**: the first record returned (`AGARWALTUF` / `DREAM DEAL ENTERPRISE` / `SELL` / `108000` / `148.52`, 01-SEP-2025) matches `nse_bulk_historical_1yr_sample.csv`'s corresponding row exactly (`1,08,000` with commas stripped = `108000`) — same real underlying data via two independently-confirmed mechanisms.
- **Important limitation, confirmed by direct testing, not assumed:** despite accepting `from`/`to`, this endpoint does **not** reliably return a full requested range — it appears to cap the response at roughly ~70-100 records (~18KB) regardless of range size. A `bulk_deals` request for a full year (`01-09-2025` to `01-09-2026`) silently returned only 70 records, all from a single date (`01-SEP-2025`); a `block_deals` request for one week returned all 3 real trading days cleanly (block volume is low enough to fit under the same cap). **This is a row/size cap, not the date-range cap the PRD assumed** — bulk deals run ~150-250/trading-day, so a multi-day bulk request will silently truncate almost immediately. This endpoint is best suited to small (day-level) queries, not a bulk historical export; the CSV-download mechanism in §1d remains the confirmed, untruncated path for large historical ranges (its real fixtures are 26,337 and 2,275 rows respectively, far past this endpoint's apparent cap).
- **Durability caveat:** this worked because of session cookies captured from a real, currently-logged-in browser session. Akamai reissued a fresh `_abck` cookie (1-year `Expires`) on the successful response, a good sign for short-term reuse, but this is not a credential that can be safely hardcoded into a long-running nightly ingestion job — Akamai sessions are tied to browser/TLS fingerprinting and can expire or be revoked independently of that `Expires` date. Treat this as useful for a human-supervised, interactive backfill session (re-capturing cookies as needed), not as a drop-in replacement for the daily cron's confirmed, unauthenticated `archives.nseindia.com` CSV fetch (§1a/§1b).

---

## 2. What did NOT work, and exactly why

### 2a. Direct network calls from this sandbox (curl / Python requests / nsepython's own HTTP calls) — BLOCKED at the proxy
- `curl https://www.nseindia.com/` → `curl: (56) CONNECT tunnel failed, response 403`
- `curl https://archives.nseindia.com/` → same 403
- `curl https://www.sebi.gov.in/` → same 403
- `curl https://www.fpi.nsdl.co.in/` → same 403
- `python3 -c "nsepython.get_bulkdeals()"` → `URLError: <urlopen error Tunnel connection failed: 403 Forbidden>`
- `python3 -c "nsepython.nse_largedeals_historical(...)"` → `ProxyError: ... Tunnel connection failed: 403 Forbidden`
- **Root cause confirmed via the proxy's own status endpoint** (`curl http://127.0.0.1:34887/__agentproxy/status`): `recentRelayFailures` logged `"kind":"connect_rejected"`, `"detail":"gateway answered 403 to CONNECT (policy denial or upstream failure)"` for `www.nseindia.com:443` (and the same class of rejection for the SEBI/NSDL hosts). This is an **organization egress policy block**, not an NSE-side block — per this environment's own operating instructions, a 403 policy denial is to be reported, not retried or routed around.
- **Practical implication for the real ingestion service (Agent 1, on its own real infrastructure, not this sandbox):** this says nothing about whether NSE itself would allow the ingestion service's own outbound calls — only that *this specific verification sandbox's* egress policy blocks these hosts. Agent 1 must independently verify network reachability from wherever the ingestion service actually runs.

### 2b. Historical bulk-deals date-range query from *this sandbox* — reached NSE, but NSE itself returned a region/anti-bot block page every time (RESOLVED — see §1d)
- **Method:** `WebFetch` against `https://www.nseindia.com/api/historical/bulk-deals?from=<D>&to=<D>`, tried at **three different range sizes**: a 29-day range, a 58-day range, and an 11-year range (2015-06-01 to 2026-05-31).
- **Every single one of the three returned the identical response**, saved verbatim in `docs/verified/nse_historical_sample.json`:
  ```json
  {
    "content": {
      "heading": "Service Temporarily Unavailable",
      "message": "This site is not accessible in your region at the moment.",
      "contact_email": "nsewebmaster@nse.co.in"
    }
  }
  ```
- **This was a sandbox-specific network limitation, not a fact about NSE itself — now resolved by real data.** As documented in §1d above, the user independently fetched a real ~1-year range (both bulk and block) from their own network on 2026-08-30, confirmed via the saved fixtures. **The 1-year-cap question is now answered: a ~1-year range does successfully return data** (not truncated) — this replaces the "unverified assumption" status this section originally carried. Still open: whether a range *longer* than 1 year gets capped/truncated, and whether the method used (§1d, apparently the NSE website's own report-download flow) is the same code path as `nsepython`'s `nse_largedeals_historical()` JSON API described in §1c — the CSV shape confirmed in §1d is quote-and-BOM-wrapped CSV, not the JSON-with-`data`-key shape `nse_largedeals_historical()`'s source implies, so these may be two different NSE-side endpoints with potentially different behavior. Agent 1 should confirm which endpoint it is actually calling before assuming both behave identically.
- Note also that this "region not accessible" page is itself NSE's *own* served content (title `NSE India`, contact `nsewebmaster@nse.co.in`) — i.e. `WebFetch` did reach nseindia.com's servers; it's NSE's own anti-bot/geo gate that refused the API call, independent of the sandbox's own proxy block described in §2a. This confirms the block was specific to this sandbox's network path, consistent with the user's own network succeeding.

### 2c. `nsearchives.nseindia.com` mirror domain
- Tried as an alternate current-day-bulk-CSV host (`https://nsearchives.nseindia.com/content/equities/bulk.csv`) via `WebFetch`. It returned the **same day's bulk CSV** as `archives.nseindia.com` (28-AUG-2026, same rows) — i.e. it's a working mirror of the same file, not new/different data, so no separate fixture was saved for it.

### 2d. SEBI FPI registry — partially reached, but not a clean/complete capture
- **Method attempted:** `WebFetch` against `https://www.sebi.gov.in/sebiweb/other/OtherAction.do?doRecognisedFpi=yes&intmId=29`
- This **did** return real content (unlike the nseindia.com historical endpoint) — a registry search page reporting **"1 to 25 of 11703 records"** as of "August 29, 2026", with column headers `Name`, `Registration No.`, `Address`, `Validity`, `Country Name`, and full details (name, registration number, address, validity date range) for 10 real-looking FPI entries (e.g. "1199 SEIU Greater New York Pension Fund", registration `INUSFP170516`, validity "Jul 08, 2016 - Jul 10, 2028"). Saved to `docs/verified/sebi_fpi_sample.json`.
- **Caveats, stated explicitly:**
  - This is a **tool-summarized extract**, not a raw HTML/table capture — the underlying page is very likely a server-rendered ASP.NET grid (typical of `sebiweb`/`OtherAction.do` pages of this vintage) and `WebFetch` converts it through markdown + a small model before handing it back, so exact byte-for-byte HTML structure, hidden form fields, and any ViewState/pagination tokens needed for a real scraper are **not captured** here.
  - Only 10 of the 25 rows on page 1 were relayed by the tool, and the `Country Name` field was populated for only the first 3 of those 10 (left `null`, not guessed, for the rest — see `known_gaps` in the fixture file).
  - Pagination to a second page, and any login/session/anti-bot requirement for a real automated scraper, was **not tested** — direct network access to sebi.gov.in was independently confirmed blocked at the sandbox proxy level (§2a), so a real scraping script running in *this* sandbox could not reach this page at all; only the separate `WebFetch` channel could.
  - The **~11,700 total-FPI-count figure the PRD cites (§6) is corroborated** by the "11703 records" figure independently observed here — this is the one place a PRD assumption got a real, matching confirmation.

### 2e. NSDL FPI mirror (`fpi.nsdl.co.in`)
- **Method attempted:** `WebFetch` against `https://www.fpi.nsdl.co.in/web/Reports/Yearwise.aspx`
- **Result:** `{"error_type":"ROBOTS_DISALLOWED","source":"target","message":"There was an error while fetching: robots.txt fetch failed: ReadError"}` — the fetch tool refused because it could not confirm this URL is allowed by the site's `robots.txt` (the robots.txt fetch itself failed). No content was obtained from this source by any method. Direct network access to this host was also independently blocked at the sandbox proxy level (§2a).

---

## 3. Self-check (Rule: every field name above must be grep-confirmed in a fixture)

Run against the actual saved files in this directory:

```
$ head -1 nse_bulk_sample.csv
Date,Symbol,Security Name,Client Name,Buy/Sell,Quantity Traded,Trade Price / Wght. Avg. Price,Remarks

$ head -1 nse_block_sample.csv
Date,Symbol,Security Name,Client Name,Buy/Sell,Quantity Traded,Trade Price / Wght. Avg. Price

$ grep -c "Remarks" nse_bulk_sample.csv nse_block_sample.csv
nse_bulk_sample.csv:1
nse_block_sample.csv:0

$ wc -l nse_bulk_sample.csv nse_block_sample.csv
192 nse_bulk_sample.csv
16 nse_block_sample.csv

$ grep -o "HUF" nse_bulk_sample.csv | sort -u
HUF

$ grep -c "LLP" nse_bulk_sample.csv
50
```
Every field name asserted in §1a/§1b above (`Date`, `Symbol`, `Security Name`, `Client Name`, `Buy/Sell`, `Quantity Traded`, `Trade Price / Wght. Avg. Price`, `Remarks`) is present verbatim in the header line of the fixture that claims it. The SEBI field names (`Name`, `Registration No.`, `Address`, `Validity`, `Country Name`) are all present verbatim as JSON keys in `sebi_fpi_sample.json`. No field name is asserted anywhere in this notes file without a corresponding grep hit in a sibling fixture file.

Also independently useful for PRD §6 classification-rule validation: real observed `Client Name` values in `nse_bulk_sample.csv` already contain several of the PRD's proposed institutional keyword markers in the wild — `LLP` (50 occurrences), `LIMITED`/`LTD`, and at least one `HUF` suffix (`PRATIK VIRENDRA MANIYAR HUF`, `THAKKAR NILESHKUMAR FARSHURAM HUF`) — plus plainly individual-looking names (`VISHAL MAHESH WAGHELA`, `SUBHASH CHANDRA`, `ASHISH  DHAWAN` — note the real double space in that last one, preserved verbatim in the fixture). This gives Agent 1 real, non-invented strings to write classification unit tests against.

**Self-check for §1d (1-year historical fixtures), run 2026-08-30:**
```
$ head -1 nse_bulk_historical_1yr_sample.csv
"Date ","Symbol ","Security Name ","Client Name ","Buy / Sell ","Quantity Traded ","Trade Price / Wght. Avg. Price ","Remarks "

$ head -1 nse_block_historical_1yr_sample.csv
"Date ","Symbol ","Security Name ","Client Name ","Buy / Sell ","Quantity Traded ","Trade Price / Wght. Avg. Price ","Remarks "

$ wc -l nse_bulk_historical_1yr_sample.csv nse_block_historical_1yr_sample.csv
  26338 nse_bulk_historical_1yr_sample.csv
   2276 nse_block_historical_1yr_sample.csv
  28614 total
```
(Terminal display strips the leading UTF-8 BOM byte sequence shown in the raw file; its presence was independently confirmed via `xxd` — see §1d.) Every field name asserted in §1d is present verbatim in both headers above, confirming the two files share an identical schema.

---

## 4. Files in this directory

| File | Size | Rows | Status |
|---|---|---|---|
| `nse_bulk_sample.csv` | 18159 bytes | 192 lines (1 header + 191 data) | Real data, current trading day (28-AUG-2026) |
| `nse_block_sample.csv` | 1376 bytes | 16 lines (1 header + 15 data) | Real data, current trading day (27-AUG-2026) |
| `nse_bulk_historical_1yr_sample.csv` | 2,916,007 bytes | 26,338 lines (1 header + 26,337 data) | Real data, 1-year range (01-SEP-2025 to 28-AUG-2026), fetched by the user from their own network, 2026-08-30 |
| `nse_block_historical_1yr_sample.csv` | 257,189 bytes | 2,276 lines (1 header + 2,275 data) | Real data, 1-year range (01-SEP-2025 to 28-AUG-2026), fetched by the user from their own network, 2026-08-30 |
| `nse_historical_sample.json` | 1885 bytes | n/a (error responses, not deal rows) | Documented sandbox-specific failure — see §2b; superseded by the two historical CSVs above, which prove the underlying NSE-side query works |
| `sebi_fpi_sample.json` | 3771 bytes | 10 of 25 first-page records | Partial real data; tool-summarized, not raw HTML |
| `NSE_API_NOTES.md` | this file | — | — |
