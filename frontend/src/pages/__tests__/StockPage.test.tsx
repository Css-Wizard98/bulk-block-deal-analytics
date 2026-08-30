import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import { StockPage } from '../StockPage';
import { apiClient } from '../../api/client';
import type { Deal, Stock, StockDealsSummary } from '../../api/types';

vi.mock('../../api/client', () => ({
  apiClient: { GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() },
}));

const stock: Stock = {
  id: 1,
  symbol: 'RELIANCE',
  securityName: 'Reliance Industries Limited',
  firstSeenDate: '2020-01-15',
  createdAt: '2020-01-15T00:00:00.000Z',
  updatedAt: '2020-01-15T00:00:00.000Z',
};

const deal: Deal = {
  id: 1,
  dealDate: '2026-01-02',
  stock: { id: 1, symbol: 'RELIANCE', securityName: 'Reliance Industries Limited' },
  investor: { id: 1, normalizedName: 'RAKESH JHUNJHUNWALA', rawName: 'Rakesh Jhunjhunwala', classification: 'individual' },
  dealType: 'bulk',
  side: 'buy',
  quantity: 1000,
  price: 100,
  remarks: null,
  createdAt: '2026-01-02T10:00:00.000Z',
};

const summary: StockDealsSummary = {
  totalBuyValue: 100000,
  totalSellValue: 0,
  distinctInvestorsTouched: 1,
  firstDealDate: '2026-01-02',
  lastDealDate: '2026-01-02',
};

function mockRoutes() {
  vi.mocked(apiClient.GET).mockImplementation(((path: string, opts?: { params?: { query?: { pageSize?: number } } }) => {
    if (path === '/stocks/{symbol}') {
      return Promise.resolve({ data: stock, error: undefined, response: new Response() });
    }
    if (path === '/stocks/{symbol}/deals') {
      return Promise.resolve({
        data: { data: [deal], pagination: { page: 1, pageSize: opts?.params?.query?.pageSize ?? 20, totalItems: 1, totalPages: 1 }, summary },
        error: undefined,
        response: new Response(),
      });
    }
    throw new Error(`Unexpected path ${path}`);
  }) as typeof apiClient.GET);
}

function renderStockPage() {
  return render(
    <ConfigProvider>
      <MemoryRouter initialEntries={['/stocks/RELIANCE']}>
        <Routes>
          <Route path="/stocks/:symbol" element={<StockPage />} />
        </Routes>
      </MemoryRouter>
    </ConfigProvider>,
  );
}

describe('StockPage', () => {
  it('renders profile, Yahoo Finance link, summary stats and deal history', async () => {
    mockRoutes();

    renderStockPage();

    await waitFor(() => expect(screen.getByRole('heading', { name: 'RELIANCE' })).toBeInTheDocument());
    expect(screen.getByText('Reliance Industries Limited')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /Yahoo Finance/i });
    expect(link).toHaveAttribute('href', 'https://finance.yahoo.com/quote/RELIANCE.NS');
    expect(link).toHaveAttribute('target', '_blank');
    expect(await screen.findByText('Distinct Investors Touched')).toBeInTheDocument();
    expect(await screen.findAllByText('Rakesh Jhunjhunwala')).not.toHaveLength(0);
  });

  it('shows a not-found alert for an unknown stock symbol', async () => {
    vi.mocked(apiClient.GET).mockImplementation((() =>
      Promise.resolve({ data: undefined, error: { error: 'not found' }, response: new Response() })) as typeof apiClient.GET);

    renderStockPage();

    await waitFor(() => expect(screen.getByText('Stock not found.')).toBeInTheDocument());
  });
});
