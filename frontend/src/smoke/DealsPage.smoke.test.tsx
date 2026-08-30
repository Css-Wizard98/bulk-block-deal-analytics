import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import { DealsPage } from '../pages/DealsPage';

/**
 * Smoke test: renders the real DealsPage against the real mock server
 * over actual HTTP. mock-server/fixtures.ts has 12 hand-authored deals
 * across RELIANCE/TATASTEEL/INFY, with investor #1 (Rakesh Jhunjhunwala)
 * appearing in 6 of them — hence `findAllByText`, not `findByText`, for
 * his name. This just confirms the page's `GET /api/deals` round trip
 * actually renders real rows, not that every row is correct (that's the
 * component tests' job with controlled data).
 */
describe('DealsPage (smoke, real mock server)', () => {
  it('loads and renders deals from GET /api/deals', async () => {
    render(
      <ConfigProvider>
        <MemoryRouter>
          <DealsPage />
        </MemoryRouter>
      </ConfigProvider>,
    );

    expect((await screen.findAllByText('Rakesh Jhunjhunwala', {}, { timeout: 15000 })).length).toBeGreaterThan(0);
    expect(screen.getAllByText('RELIANCE').length).toBeGreaterThan(0);
    expect(screen.getAllByText('TATASTEEL').length).toBeGreaterThan(0);
  });
});
