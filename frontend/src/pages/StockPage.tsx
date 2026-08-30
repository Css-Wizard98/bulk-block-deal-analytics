import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Skeleton, Space, Typography } from 'antd';
import type { TableProps } from 'antd';
import { apiClient } from '../api/client';
import type { Deal, Stock, StockDealsSummary } from '../api/types';
import { DealsTable } from '../components/DealsTable';
import { DealTimelineChart } from '../components/DealTimelineChart';
import { SummaryStats } from '../components/SummaryStats';
import { yahooFinanceUrl } from '../utils/format';

const { Title, Text, Link: TypographyLink } = Typography;

/**
 * Stock Page (PRD §11.4): profile header with an outbound Yahoo Finance
 * link (PRD NG2 — no price data stored/fetched in-app), summary stats,
 * timeline chart, and paginated deal history — from `GET /stocks/:symbol`
 * and `GET /stocks/:symbol/deals`.
 */
export function StockPage() {
  const { symbol } = useParams<{ symbol: string }>();

  const [stock, setStock] = useState<Stock | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [chartDeals, setChartDeals] = useState<Deal[]>([]);
  const [summary, setSummary] = useState<StockDealsSummary | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  // Kept as two separate error states, not one shared `error`: the
  // profile fetch and the deals fetch run in independent effects, and an
  // earlier version of this page shared a single `error` state where the
  // deals-fetch effect's `setError` could race ahead of and silently
  // overwrite the profile-fetch's "not found" message. Caught by this
  // page's own component test (see src/pages/__tests__/StockPage.test.tsx
  // "shows a not-found alert...").
  const [profileError, setProfileError] = useState<string | null>(null);
  const [dealsError, setDealsError] = useState<string | null>(null);

  const loadProfile = useCallback(() => {
    if (!symbol) return;
    apiClient.GET('/stocks/{symbol}', { params: { path: { symbol } } }).then(({ data, error }) => {
      if (error) {
        setProfileError('Stock not found.');
        return;
      }
      if (data) setStock(data);
    });
  }, [symbol]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  // Deals/chart are only fetched once the profile is confirmed to exist,
  // so an unknown symbol never fires (or races) a second, redundant
  // request.
  useEffect(() => {
    if (!symbol || !stock) return;
    let cancelled = false;
    setLoading(true);
    setDealsError(null);
    apiClient
      .GET('/stocks/{symbol}/deals', { params: { path: { symbol }, query: { page, pageSize } } })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setDealsError('Failed to load stock deal history.');
          return;
        }
        setDeals(data?.data ?? []);
        setTotalItems(data?.pagination.totalItems ?? 0);
        setSummary(data?.summary ?? null);
      })
      .catch(() => {
        if (!cancelled) setDealsError('Failed to load stock deal history.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, stock, page, pageSize]);

  // See InvestorPage's identical note: capped at the contract's max
  // pageSize (200) for the chart, separate from the table's pagination.
  useEffect(() => {
    if (!symbol || !stock) return;
    let cancelled = false;
    apiClient
      .GET('/stocks/{symbol}/deals', { params: { path: { symbol }, query: { page: 1, pageSize: 200 } } })
      .then(({ data }) => {
        if (!cancelled && data) setChartDeals(data.data);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, stock]);

  const handleTableChange: TableProps<Deal>['onChange'] = (pagination) => {
    setPage(pagination.current ?? 1);
    setPageSize(pagination.pageSize ?? 20);
  };

  if (!symbol) {
    return <Alert type="error" message="Invalid stock symbol." showIcon />;
  }

  if (profileError) {
    return <Alert type="error" message={profileError} showIcon />;
  }

  if (!stock) {
    return <Skeleton active />;
  }

  return (
    <>
      <Space align="baseline" style={{ marginBottom: 8 }}>
        <Title level={3} style={{ margin: 0 }}>
          {stock.symbol}
        </Title>
        <Text type="secondary">{stock.securityName}</Text>
        <TypographyLink href={yahooFinanceUrl(stock.symbol)} target="_blank" rel="noopener noreferrer">
          View live price on Yahoo Finance ↗
        </TypographyLink>
      </Space>
      {dealsError && <Alert type="error" message={dealsError} showIcon style={{ marginBottom: 16 }} />}
      {summary && (
        <SummaryStats
          summary={summary}
          distinctLabel="Distinct Investors Touched"
          distinctValue={summary.distinctInvestorsTouched}
        />
      )}
      <DealTimelineChart deals={chartDeals} />
      <DealsTable
        deals={deals}
        loading={loading}
        hideStock
        onChange={handleTableChange}
        pagination={{ current: page, pageSize, total: totalItems, showSizeChanger: true }}
      />
    </>
  );
}
