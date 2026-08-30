import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import { InvestorPage } from '../pages/InvestorPage';

/**
 * Smoke test: renders the real InvestorPage for investor #1 (Rakesh
 * Jhunjhunwala, fixture in mock-server/fixtures.ts) against the real mock
 * server, over actual HTTP — `GET /api/investors/1` and
 * `GET /api/investors/1/deals` round trip.
 */
describe('InvestorPage (smoke, real mock server)', () => {
  it('loads investor profile, summary stats, and deal history', async () => {
    render(
      <ConfigProvider>
        <MemoryRouter initialEntries={['/investors/1']}>
          <Routes>
            <Route path="/investors/:id" element={<InvestorPage />} />
          </Routes>
        </MemoryRouter>
      </ConfigProvider>,
    );

    expect(
      await screen.findByRole('heading', { name: 'Rakesh Jhunjhunwala' }, { timeout: 10000 }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Distinct Stocks Touched')).toBeInTheDocument();
    expect(screen.getAllByText('RELIANCE').length).toBeGreaterThan(0);
  });
});
