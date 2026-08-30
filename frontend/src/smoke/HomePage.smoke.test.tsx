import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ConfigProvider } from 'antd';
import { HomePage } from '../pages/HomePage';

/**
 * Smoke test: renders the real HomePage against the real mock server
 * (mock-server/server.ts, spawned by src/smoke/global-setup.ts) over
 * actual HTTP — no mocked fetch/apiClient. Assertions are the fixture
 * values from mock-server/fixtures.ts (investor #1, Rakesh Jhunjhunwala,
 * is followed and has traded RELIANCE).
 */
describe('HomePage (smoke, real mock server)', () => {
  it('loads followed investors and their recent deals from GET /api/home/following', async () => {
    render(
      <ConfigProvider>
        <MemoryRouter>
          <HomePage />
        </MemoryRouter>
      </ConfigProvider>,
    );

    expect(await screen.findByText('Rakesh Jhunjhunwala', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.getByText('Radhakishan Damani')).toBeInTheDocument();
    expect(screen.getAllByText('RELIANCE').length).toBeGreaterThan(0);
  });
});
