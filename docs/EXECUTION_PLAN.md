# Execution Plan
## Bulk/Block Deal Analytics Platform — Build Plan with Parallel Agents & Anti-Hallucination Checks

**Companion to:** `Bulk_Block_Deal_Analytics_PRD.md` (v1.0) — every task below cites the PRD section it implements. No task should re-derive requirements from memory; if a detail isn't in the PRD, that's a gap to flag, not a fact to invent.

---

## 1. Guiding Principle

The single biggest risk in a multi-agent build isn't any one agent writing bad code — it's **agents silently disagreeing about facts** they never actually checked: a guessed NSE JSON field name, a hand-typed API interface that drifts from what the backend really returns, a "tests pass" claim nobody re-ran. Every phase below is built around one rule:

> **An agent may only assert a fact it can point to** — a line in the PRD, a field in a saved real-data fixture, a passing test's actual terminal output, or another agent's already-locked contract file. A guess dressed as a fact is the failure mode this plan exists to prevent.

## 2. Cross-Cutting Anti-Hallucination Rules (apply to every task, every phase)

| # | Rule | Why |
|---|---|---|
| R1 | **Single sources of truth**: the PRD, the locked DB schema file, the locked API contract file, and the saved NSE fixture files are the *only* allowed references for facts about requirements, data shape, or field names. No agent invents a field name, endpoint, or NSE response shape from memory. | Prevents drift between agents working in parallel without talking to each other. |
| R2 | **No library API guessing**: before calling any function from `nsepython`/`nselib`, Ant Design, Recharts, etc., the agent must open the actual installed package's source/README/type defs and paste the real signature it found — never call a function based on a remembered signature. | These libraries change between versions; memory is often stale. |
| R3 | **Fixture-driven tests only**: test assertions must be derived from real observed data (a saved NSE fixture, or a small hand-authored seed dataset the agent itself wrote and can point to), never from an assumed/guessed expected value. | A test that asserts a guessed value can pass while the code is wrong. |
| R4 | **Show the actual run, not a claim**: "tests pass" / "it works" must be accompanied by real terminal output (test counts, `docker-compose up` logs, an actual HTTP response body) — a reviewer should never accept a bare assertion of success. | This is the single most common hallucination: claiming a step succeeded without having run it. |
| R5 | **Independent verification**: the agent that builds a piece is not the one that signs off on it. Each phase ends with a check performed by a different agent/session (or the user) against ground truth, not a self-review. | An agent re-checking its own assumption tends to confirm it. |
| R6 | **Flag uncertainty explicitly**: if an agent is not sure of a fact (exact NSE response shape, exact library behavior), it says so and verifies live rather than presenting a guess as settled. | Silent guessing is worse than a flagged unknown. |
| R7 | **Contracts change in one place**: if a new field/endpoint is needed mid-build, it's added to the schema/contract file first (a small, reviewed change), and all other agents pick it up from there — never patched ad hoc inside one agent's own code. | Prevents the same field acquiring two different names in two codebases. |

---

## 3. Parallelization Map

```
PHASE 0 (2 parallel tracks)              PHASE 1 (4 parallel agents)            PHASE 2            PHASE 3
─────────────────────────────            ───────────────────────────            ────────           ────────
Track A: NSE ground-truth   ┐                                                                     
  verification              │                                                                       
                            ├─► [reconciliation checkpoint] ─► Agent 1: Ingestion (Python)     ┐
Track B: repo scaffold +    │                                  Agent 2: API (Node/TS)          ├─► Integration  ─► Full 10yr
  DB schema + API contract  ┘                                  Agent 3: Frontend (React/TS)     │   & Verifier       backfill
                                                                 Agent 4: Infra (Docker/AWS)     ┘   pass              & launch
```

- **Phase 0** is deliberately only 2 tracks, not more — the DB schema and API contract are the shared ground truth every later agent depends on; splitting them further would just recreate the drift risk this plan is trying to avoid.
- **Phase 1** is where real parallelism happens: 4 agents, each with a clearly bounded deliverable, each testable in isolation against the locked contracts from Phase 0 (no agent needs to wait on another agent's *code*, only on the *contract files*).
- **Phase 2** intentionally narrows back down — integration and verification are where cross-agent assumptions actually get tested against each other and against reality.

---

## 4. Phase 0 — Foundations

### Track A — NSE Ground-Truth Verification
*(PRD §5, §6)*

**Goal:** Replace every assumption about NSE's data shape with an actually-observed sample.

**Do:**
1. Install `nsepython` and/or `nselib`; make real calls to fetch (a) one full day of current bulk deals, (b) one full day of current block deals, (c) a ~1-month historical range for one deal type (confirming the ~1-year query cap in practice).
2. Attempt to pull a sample of SEBI's FPI registry (even a partial page) to confirm its actual accessible structure — is it really a paginated portal, and what does one page of real output look like?
3. Save every raw response as a fixture file. Write a short notes file stating, for each field used anywhere in this project, the exact key name as observed in the fixture — not as remembered from documentation.

**Deliverables:**
- `/docs/verified/nse_bulk_sample.json`
- `/docs/verified/nse_block_sample.json`
- `/docs/verified/sebi_fpi_sample.json` (or a note explaining exactly why/where it couldn't be fetched, if blocked)
- `/docs/verified/NSE_API_NOTES.md` — exact endpoint URLs/library calls used, confirmed field names, confirmed rate-limit/anti-bot behavior actually observed (not theorized)

**Anti-hallucination check:** every field name written in `NSE_API_NOTES.md` must appear verbatim, byte-for-byte, in one of the saved JSON fixtures — the reviewer greps for it and rejects any claimed field that isn't actually there.

**Definition of done:** fixtures exist, notes file is cross-checked field-by-field against the fixtures by someone other than the agent that wrote it.

---

### Track B — Repo Scaffolding + DB Schema + API Contract
*(PRD §8, §10)*

**Do:**
1. Create the monorepo skeleton: `/ingestion` (Python), `/api` (Node/TS), `/frontend` (React/TS), `/infra` (Docker/deploy), `/docs`.
2. Write the canonical Postgres schema as a SQL migration, matching PRD §8's tables (`stocks`, `investors`, `deals`, `ingestion_runs`, `institutional_reference_cache`) **exactly** — same columns, types, and relationships, nothing added or renamed on a whim.
3. Write an OpenAPI 3.0 spec (or a shared `@app/types` TypeScript package) covering every endpoint in PRD §10, with concrete request/response shapes.
4. Set up base tooling: eslint/prettier/tsconfig for Node+React, a Python linter/formatter, a `docker-compose.yml` skeleton with placeholder services for `postgres`, `api`, `ingestion`, `frontend`.

**Deliverables:**
- Repo skeleton
- `/infra/db/migrations/0001_init.sql`
- `/docs/contracts/openapi.yaml` (or `/packages/shared-types`)
- `docker-compose.yml`

**Anti-hallucination check:** every table/column in the migration must trace to a specific row in PRD §8 — reviewer diffs the migration against the PRD table-by-table; every endpoint in the OpenAPI spec must trace to a row in PRD §10.

**Definition of done:** `docker-compose up` actually brings up an empty Postgres and the migration applies cleanly — run it and paste the real output, don't just claim it works.

---

### Reconciliation Checkpoint (the one deliberate sync point)

Before Phase 1 starts: compare Track A's *confirmed* NSE field names against Track B's schema/contract assumptions. Patch any mismatch now, while it's one small diff, rather than letting 4 parallel agents build on a wrong assumption. This step is short (minutes, not hours) — its only job is to make sure Phase 1 starts from one agreed-upon truth.

---

## 5. Phase 1 — Core Build (4 agents, fully parallel)

All four agents start from the same locked schema + contract + fixtures from Phase 0. None needs to wait on another's *code* — only on these shared files.

### Agent 1 — Ingestion Pipeline (Python)
*(PRD §5, §6, §7, §9)*

**Must read first:** PRD §5–§9; Track A's fixtures and notes; Track B's migration file.

**Do:** backfill script (year-by-year loop against NSE's historical API), daily fetch script, the layered classification pipeline (keyword rules → SEBI FPI reference-list match → `ambiguous` residual, built as a chain of pluggable steps per PRD §6), and a writer that inserts into Postgres using the locked schema.

**Required before "done":**
- Unit tests run against Track A's **real saved fixtures** (not invented data), asserting specific values actually present in those fixtures (e.g. "the client name at row N in `nse_bulk_sample.json` must classify as institutional because it contains `LTD`").
- An integration test: run the backfill script against a short *real*, live date range (e.g. the last 7 days) into a throwaway local Postgres, and confirm the row count and a couple of spot-checked rows match what a human sees by manually opening NSE's website for that week.

**Anti-hallucination check:** every classification unit test must be traceable to real fixture content — a reviewer opens the fixture file and confirms the asserted name is genuinely in there, not invented by the agent to make its own test pass.

---

### Agent 2 — Backend API (Node.js + TypeScript, Express)
*(PRD §10)*

**Must read first:** PRD §10; Track B's OpenAPI/types and migration file.

**Do:** implement every endpoint in the locked contract, backed by real Postgres queries — no in-memory mocks left in the final code.

**Required before "done":**
- Contract tests validating every response against the OpenAPI schema.
- Integration tests against a real Dockerized Postgres, seeded with a small, hand-authored fixture dataset the agent itself writes (specific rows with values chosen so the expected result of each query is easy for a human to verify by hand) — paste the actual passing test run.

**Anti-hallucination check:** reviewer picks 3 endpoints at random, manually re-derives the expected response by hand from the seeded data, and diffs it against what the API actually returns right now (not what the agent claims it returns).

---

### Agent 3 — Frontend (React + TypeScript + Ant Design)
*(PRD §11)*

**Must read first:** PRD §11; Track B's OpenAPI/types.

**Do:** build all 4 pages (Homepage, Deals, Individual Investor, Stock). Generate the TypeScript API client/types **directly from the OpenAPI contract** (e.g. via `openapi-typescript` codegen) rather than hand-typing interfaces — this way any drift from the contract is a compile error, not a silent runtime bug. Can build against a contract-conformant mock server (e.g. Prism) to stay unblocked while Agent 2 is still working.

**Required before "done":** component tests, plus at least one Playwright smoke test per page once wired to a real API in Phase 2.

**Anti-hallucination check:** reviewer greps the frontend codebase to confirm API types are imported from the generated file, not re-declared by hand anywhere.

---

### Agent 4 — Infrastructure (Docker + AWS)
*(PRD §9, §13)*

**Must read first:** PRD §9, §13; Track B's docker-compose skeleton.

**Do:** finalize `docker-compose.yml` (Postgres + API + an entry that runs the ingestion service on a schedule), write a step-by-step EC2 provisioning runbook (launch instance → install Docker → clone repo → `docker-compose up` → set the 10pm crontab entry), write the nightly `pg_dump` → S3 backup script plus its own cron entry.

**Required before "done":** actually run `docker-compose up` locally end-to-end and paste the real output showing all services healthy. If an AWS account is available at this point, actually provision the free-tier instance and walk the runbook step by step.

**Anti-hallucination check:** the runbook must be executed literally, step by step, by someone other than the agent who wrote it — any place where a real step deviates from the written instructions gets logged as a runbook bug, not silently worked around.

---

## 6. Phase 2 — Integration & Verification

This phase intentionally has fewer parallel threads — it's where the four agents' separately-verified assumptions get checked *against each other* and against reality.

1. Point Agent 2's real API at Agent 1's real backfilled data (start with a small real range — 30–90 days — not the full 10 years yet).
2. Swap Agent 3's frontend from the mock server over to the real API.
3. **Independent verifier pass** (a different agent/session, or the user — deliberately not one of the four builders):
   - **Spot-check against reality:** pick 3–5 real, well-known recent bulk/block deals directly from NSE's own website and manually confirm each appears correctly in the app — right stock, right investor name, right classification, right date/price/quantity.
   - **Contract compliance:** automated validation of every live API response against the OpenAPI schema.
   - **Classification sanity check:** what fraction of ingested investors landed in `ambiguous`? An implausibly high number (e.g. >40–50%) is treated as a likely pipeline bug, not genuine ambiguity, and sent back to Agent 1.
   - **Infra sanity check:** confirm the nightly cron actually produced a `success` row in `ingestion_runs` and that an S3 backup file genuinely exists — not just that the scripts exist on disk.

Only once all four checks pass does this phase close.

---

## 7. Phase 3 — Full Backfill & Launch

1. Run the full 10-year backfill (long-running, year-by-year, monitored live via the `ingestion_runs` table — not left to run unattended and unchecked).
2. Deploy for real onto AWS EC2 using the by-now-verified runbook from Agent 4.
3. Final acceptance pass against PRD §2 goals G1–G7, one by one, each checked against the running app rather than assumed satisfied.

---

## 8. How to actually dispatch this in parallel

- **Phase 0:** run Track A and Track B as two separate agent sessions/subagents at the same time — they touch different parts of the repo and don't need to coordinate mid-task.
- **Phase 1:** run Agents 1–4 as four separate sessions/subagents at the same time (e.g. four Agent-tool calls with `isolation: "worktree"` each, or four separate Claude Code sessions) — each works from the same locked schema/contract files and doesn't need the others' code to make progress.
- **Phase 2:** narrow back to one active thread at a time for integration, plus one separate verifier thread that never also builds — keeping builder and verifier as different sessions is what makes R5 (independent verification) actually hold.

---

## 9. Master Checklist

- [ ] Phase 0 Track A: NSE fixtures saved + notes cross-checked
- [ ] Phase 0 Track B: schema + contract locked + `docker-compose up` verified
- [ ] Reconciliation checkpoint done
- [ ] Phase 1 Agent 1: ingestion pipeline, fixture-based tests passing (real output shown)
- [ ] Phase 1 Agent 2: API, contract tests + seeded integration tests passing (real output shown)
- [ ] Phase 1 Agent 3: frontend, contract-generated types, mock-server smoke tests passing
- [ ] Phase 1 Agent 4: docker-compose verified end-to-end, EC2 runbook drafted (and walked, if AWS account ready)
- [ ] Phase 2: real-data integration wired up; independent verifier's 4 checks all pass
- [ ] Phase 3: full 10-year backfill complete and monitored; deployed to AWS; G1–G7 checked one by one

---

*This plan assumes the PRD (`Bulk_Block_Deal_Analytics_PRD.md`) as fixed input. Any requirement change should update the PRD first, then this plan — not the other way around.*
