import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import { InvestorPage } from '../InvestorPage';
import { apiClient } from '../../api/client';
import type { Deal, Investor, InvestorDealsSummary } from '../../api/types';

vi.mock('../../api/client', () => ({
  apiClient: { GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() },
}));

const investor: Investor = {
  id: 1,
  normalizedName: 'RAKESH JHUNJHUNWALA',
  rawName: 'Rakesh Jhunjhunwala',
  classification: 'individual',
  classificationMethod: 'keyword',
  classificationConfidence: null,
  followedAt: '2026-01-01T00:00:00.000Z',
  isFollowed: true,
  createdAt: '2018-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const deal: Deal = {
  id: 1,
  dealDate: '2026-01-02',
  stock: { id: 1, symbol: 'RELIANCE', securityName: 'Reliance Industries Limited' },
  investor: { id: 1, normalizedName: investor.normalizedName, rawName: investor.rawName, classification: 'individual' },
  dealType: 'bulk',
  side: 'buy',
  quantity: 1000,
  price: 100,
  remarks: null,
  createdAt: '2026-01-02T10:00:00.000Z',
};

const summary: InvestorDealsSummary = {
  totalBuyValue: 100000,
  totalSellValue: 0,
  distinctStocksTouched: 1,
  firstDealDate: '2026-01-02',
  lastDealDate: '2026-01-02',
};

function mockRoutes() {
  vi.mocked(apiClient.GET).mockImplementation(((path: string, opts?: { params?: { query?: { pageSize?: number } } }) => {
    if (path === '/investors/{id}') {
      return Promise.resolve({ data: investor, error: undefined, response: new Response() });
    }
    if (path === '/investors/{id}/deals') {
      return Promise.resolve({
        data: { data: [deal], pagination: { page: 1, pageSize: opts?.params?.query?.pageSize ?? 20, totalItems: 1, totalPages: 1 }, summary },
        error: undefined,
        response: new Response(),
      });
    }
    throw new Error(`Unexpected path ${path}`);
  }) as typeof apiClient.GET);
}

function renderInvestorPage() {
  return render(
    <ConfigProvider>
      <MemoryRouter initialEntries={['/investors/1']}>
        <Routes>
          <Route path="/investors/:id" element={<InvestorPage />} />
        </Routes>
      </MemoryRouter>
    </ConfigProvider>,
  );
}

describe('InvestorPage', () => {
  it('renders profile, summary stats, and deal history for the investor', async () => {
    mockRoutes();

    renderInvestorPage();

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Rakesh Jhunjhunwala' })).toBeInTheDocument());
    expect(screen.getByText('individual')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Unfollow' })).toBeInTheDocument();
    expect(await screen.findByText('Distinct Stocks Touched')).toBeInTheDocument();
    expect(await screen.findAllByText('RELIANCE')).not.toHaveLength(0);
  });

  it('shows a not-found alert for an unknown investor', async () => {
    vi.mocked(apiClient.GET).mockImplementation((() =>
      Promise.resolve({ data: undefined, error: { error: 'not found' }, response: new Response() })) as typeof apiClient.GET);

    renderInvestorPage();

    await waitFor(() => expect(screen.getByText('Investor not found.')).toBeInTheDocument());
  });
});
