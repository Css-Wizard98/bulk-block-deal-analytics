/**
 * Typed API client, built with `openapi-fetch` directly over the
 * generated `paths`/`components` types in `./schema.ts` (itself generated
 * from docs/contracts/openapi.yaml via `npm run gen:api` — see that
 * script). No endpoint path, request shape, or response shape is
 * hand-declared here: every method call below is typechecked against the
 * OpenAPI contract, so a contract change that isn't reflected here is a
 * compile error, not a silent runtime bug (EXECUTION_PLAN.md R2/R7).
 */
import createClient from 'openapi-fetch';
import type { paths } from './schema';

// The contract's `servers[0].url` is `/api` (relative). In dev this is
// proxied by Vite (see vite.config.ts) to the mock server or real API;
// in production it's served from the same origin behind a reverse proxy
// (Agent 4's infra). VITE_API_BASE_URL lets this be pointed anywhere
// (e.g. directly at the mock server's absolute URL in smoke tests).
const baseUrl = import.meta.env.VITE_API_BASE_URL ?? '/api';

export const apiClient = createClient<paths>({ baseUrl });

export type { paths };
