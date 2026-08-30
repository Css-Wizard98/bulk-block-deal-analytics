import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import { DealsPage } from '../DealsPage';
import { apiClient } from '../../api/client';
import type { Deal } from '../../api/types';

vi.mock('../../api/client', () => ({
  apiClient: { GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() },
}));

function renderDeals() {
  return render(
    <ConfigProvider>
      <MemoryRouter>
        <DealsPage />
      </MemoryRouter>
    </ConfigProvider>,
  );
}

const fixtureDeals: Deal[] = [
  {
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
  },
  {
    id: 2,
    dealDate: '2026-01-05',
    stock: { id: 2, symbol: 'TATASTEEL', securityName: 'Tata Steel Limited' },
    investor: { id: 2, normalizedName: 'RADHAKISHAN DAMANI', rawName: 'Radhakishan Damani', classification: 'individual' },
    dealType: 'block',
    side: 'sell',
    quantity: 500,
    price: 55,
    remarks: null,
    createdAt: '2026-01-05T10:00:00.000Z',
  },
];

describe('DealsPage', () => {
  it('loads and renders the first page of deals from GET /deals', async () => {
    vi.mocked(apiClient.GET).mockResolvedValueOnce({
      data: { data: fixtureDeals, pagination: { page: 1, pageSize: 20, totalItems: 2, totalPages: 1 } },
      error: undefined,
      response: new Response(),
    });

    renderDeals();

    await waitFor(() => expect(screen.getByText('Rakesh Jhunjhunwala')).toBeInTheDocument());
    expect(screen.getByText('Radhakishan Damani')).toBeInTheDocument();
    expect(apiClient.GET).toHaveBeenCalledWith(
      '/deals',
      expect.objectContaining({
        params: expect.objectContaining({ query: expect.objectContaining({ page: 1, pageSize: 20 }) }),
      }),
    );
  });

  it('shows an error alert when the deals request fails', async () => {
    vi.mocked(apiClient.GET).mockResolvedValueOnce({
      data: undefined,
      error: { error: 'boom' },
      response: new Response(),
    });

    renderDeals();

    await waitFor(() => expect(screen.getByText(/Failed to load deals/i)).toBeInTheDocument());
  });
});
