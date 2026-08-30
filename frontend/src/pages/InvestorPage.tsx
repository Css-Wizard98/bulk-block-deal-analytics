import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Alert, Skeleton, Space, Tag, Typography } from 'antd';
import type { TableProps } from 'antd';
import { apiClient } from '../api/client';
import type { Deal, Investor, InvestorDealsSummary } from '../api/types';
import { DealsTable } from '../components/DealsTable';
import { DealTimelineChart } from '../components/DealTimelineChart';
import { SummaryStats } from '../components/SummaryStats';
import { FollowButton } from '../components/FollowButton';

const { Title } = Typography;

/**
 * Individual Investor Page (PRD §11.3): profile header + follow control,
 * summary stats panel, timeline chart, and paginated deal history — from
 * `GET /investors/:id` and `GET /investors/:id/deals`.
 */
export function InvestorPage() {
  const { id } = useParams<{ id: string }>();
  const investorId = Number(id);

  const [investor, setInvestor] = useState<Investor | null>(null);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [chartDeals, setChartDeals] = useState<Deal[]>([]);
  const [summary, setSummary] = useState<InvestorDealsSummary | null>(null);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  // Two separate error states, not one shared `error` — see StockPage's
  // identical note (src/pages/StockPage.tsx): a single shared state let
  // the deals-fetch effect's error overwrite the profile-fetch's
  // "not found" message, caught by this page's own component test.
  const [profileError, setProfileError] = useState<string | null>(null);
  const [dealsError, setDealsError] = useState<string | null>(null);

  const loadProfile = useCallback(() => {
    if (!Number.isFinite(investorId)) return;
    apiClient.GET('/investors/{id}', { params: { path: { id: investorId } } }).then(({ data, error }) => {
      if (error) {
        setProfileError('Investor not found.');
        return;
      }
      if (data) setInvestor(data);
    });
  }, [investorId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  // Deals/chart are only fetched once the profile is confirmed to exist.
  useEffect(() => {
    if (!Number.isFinite(investorId) || !investor) return;
    let cancelled = false;
    setLoading(true);
    setDealsError(null);
    apiClient
      .GET('/investors/{id}/deals', {
        params: { path: { id: investorId }, query: { page, pageSize } },
      })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setDealsError('Failed to load investor deal history.');
          return;
        }
        setDeals(data?.data ?? []);
        setTotalItems(data?.pagination.totalItems ?? 0);
        setSummary(data?.summary ?? null);
      })
      .catch(() => {
        if (!cancelled) setDealsError('Failed to load investor deal history.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [investorId, investor, page, pageSize]);

  // Separate, larger fetch purely for the timeline chart: the contract
  // (docs/contracts/openapi.yaml PageSizeParam) caps pageSize at 200, so
  // this shows up to the 200 most-recent deals rather than every deal
  // ever made by high-volume investors — noted as a real v1 limitation in
  // the final report rather than invented around (no "all deals,
  // unpaginated" endpoint exists in the contract).
  useEffect(() => {
    if (!Number.isFinite(investorId) || !investor) return;
    let cancelled = false;
    apiClient
      .GET('/investors/{id}/deals', { params: { path: { id: investorId }, query: { page: 1, pageSize: 200 } } })
      .then(({ data }) => {
        if (!cancelled && data) setChartDeals(data.data);
      });
    return () => {
      cancelled = true;
    };
  }, [investorId, investor]);

  const handleTableChange: TableProps<Deal>['onChange'] = (pagination) => {
    setPage(pagination.current ?? 1);
    setPageSize(pagination.pageSize ?? 20);
  };

  if (!Number.isFinite(investorId)) {
    return <Alert type="error" message="Invalid investor id." showIcon />;
  }

  if (profileError) {
    return <Alert type="error" message={profileError} showIcon />;
  }

  if (!investor) {
    return <Skeleton active />;
  }

  return (
    <>
      <Space align="center" style={{ marginBottom: 8 }}>
        <Title level={3} style={{ margin: 0 }}>
          {investor.rawName}
        </Title>
        <Tag style={{ textTransform: 'capitalize' }}>{investor.classification}</Tag>
        <FollowButton investor={investor} onChange={setInvestor} />
      </Space>
      {dealsError && <Alert type="error" message={dealsError} showIcon style={{ marginBottom: 16 }} />}
      {summary && (
        <SummaryStats
          summary={summary}
          distinctLabel="Distinct Stocks Touched"
          distinctValue={summary.distinctStocksTouched}
        />
      )}
      <DealTimelineChart deals={chartDeals} />
      <DealsTable
        deals={deals}
        loading={loading}
        hideInvestor
        onChange={handleTableChange}
        pagination={{ current: page, pageSize, total: totalItems, showSizeChanger: true }}
      />
    </>
  );
}
