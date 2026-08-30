import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const SMOKE_MOCK_PORT = 4200;

/**
 * Separate Vitest project for the smoke suite (EXECUTION_PLAN.md §5,
 * Agent 3: "at least one smoke test per page... run against the mock
 * server"). Points the real `apiClient` (src/api/client.ts) at the real
 * mock server (mock-server/server.ts, spawned by
 * src/smoke/global-setup.ts) via a build-time `define`, so these tests
 * exercise actual HTTP requests/responses end-to-end rather than mocked
 * fetch calls — distinct from the component tests in
 * src/pages/__tests__, which isolate each page by mocking the API client.
 */
export default defineConfig({
  plugins: [react()],
  define: {
    'import.meta.env.VITE_API_BASE_URL': JSON.stringify(`http://127.0.0.1:${SMOKE_MOCK_PORT}/api`),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    include: ['src/smoke/**/*.smoke.test.tsx'],
    globalSetup: ['./src/smoke/global-setup.ts'],
    testTimeout: 30000,
  },
});
