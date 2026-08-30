import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Smoke tests (src/smoke) run under vitest.smoke.config.ts instead,
    // which points the app at a real spawned mock server — see that
    // file's header comment.
    exclude: ['**/node_modules/**', 'src/smoke/**'],
    // This sandbox's Node/jsdom stack is measurably slow under load
    // (individual passing tests here have taken 2-7s) — a generous
    // timeout avoids flaking on environment speed rather than actual
    // bugs. See final report for the underlying Node-version notes.
    testTimeout: 20000,
  },
});
