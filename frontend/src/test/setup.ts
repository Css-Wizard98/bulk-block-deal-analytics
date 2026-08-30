import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import '@testing-library/jest-dom/vitest';

// `globals: true` is intentionally NOT set in vitest.config.ts (tests
// import describe/it/expect explicitly), so React Testing Library's
// auto-cleanup — which detects a global `afterEach` — never registers on
// its own. Without this, each test's rendered DOM stays mounted into the
// next test in the same file, which silently corrupts assertions (a later
// test's `screen.getByText` can match leftover nodes from an earlier
// test's render).
afterEach(() => {
  cleanup();
});

// jsdom does not implement matchMedia (confirmed by the "window.matchMedia
// is not a function" failure it throws without this); Ant Design's
// responsive Grid/Menu components call it on mount, so tests need a
// minimal stand-in.
if (typeof window !== 'undefined' && !window.matchMedia) {
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  });
}
