import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import { StockPage } from '../pages/StockPage';

/**
 * Smoke test: renders the real StockPage for RELIANCE (fixture in
 * mock-server/fixtures.ts) against the real mock server, over actual
 * HTTP — `GET /api/stocks/RELIANCE` and `GET /api/stocks/RELIANCE/deals`
 * round trip, plus the outbound Yahoo Finance link (PRD NG2).
 */
describe('StockPage (smoke, real mock server)', () => {
  it('loads stock profile, Yahoo Finance link, summary stats, and deal history', async () => {
    render(
      <ConfigProvider>
        <MemoryRouter initialEntries={['/stocks/RELIANCE']}>
          <Routes>
            <Route path="/stocks/:symbol" element={<StockPage />} />
          </Routes>
        </MemoryRouter>
      </ConfigProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'RELIANCE' }, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.getByText('Reliance Industries Limited')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /Yahoo Finance/i });
    expect(link).toHaveAttribute('href', 'https://finance.yahoo.com/quote/RELIANCE.NS');
    expect(await screen.findByText('Distinct Investors Touched')).toBeInTheDocument();
  });
});
