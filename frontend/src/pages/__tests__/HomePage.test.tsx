import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import { HomePage } from '../HomePage';
import { apiClient } from '../../api/client';
import type { FollowingHomeEntry } from '../../api/types';

vi.mock('../../api/client', () => ({
  apiClient: { GET: vi.fn(), POST: vi.fn(), DELETE: vi.fn() },
}));

function renderHome() {
  return render(
    <ConfigProvider>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </ConfigProvider>,
  );
}

const fixtureEntry: FollowingHomeEntry = {
  investor: {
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
  },
  recentDeals: [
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
  ],
};

describe('HomePage', () => {
  it('renders a card per followed investor with their recent deals', async () => {
    vi.mocked(apiClient.GET).mockResolvedValueOnce({ data: [fixtureEntry], error: undefined, response: new Response() });

    renderHome();

    await waitFor(() => expect(screen.getByText('Rakesh Jhunjhunwala')).toBeInTheDocument());
    expect(apiClient.GET).toHaveBeenCalledWith('/home/following');
    expect(screen.getByText('RELIANCE')).toBeInTheDocument();
    expect(screen.getByText('individual')).toBeInTheDocument();
  });

  it('shows an empty state when nobody is followed', async () => {
    vi.mocked(apiClient.GET).mockResolvedValueOnce({ data: [], error: undefined, response: new Response() });

    renderHome();

    await waitFor(() => expect(screen.getByText(/No followed investors yet/i)).toBeInTheDocument());
  });

  it('shows an error alert when the request fails', async () => {
    vi.mocked(apiClient.GET).mockResolvedValueOnce({
      data: undefined,
      error: { error: 'boom' },
      response: new Response(),
    });

    renderHome();

    await waitFor(() => expect(screen.getByText(/Failed to load followed investors/i)).toBeInTheDocument());
  });
});
