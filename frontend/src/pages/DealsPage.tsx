import { useEffect, useState } from 'react';
import { Alert, Typography } from 'antd';
import type { TableProps } from 'antd';
import { apiClient } from '../api/client';
import type { Deal } from '../api/types';
import { DealFilters, type DealFilterValues } from '../components/DealFilters';
import { DealsTable } from '../components/DealsTable';

const { Title } = Typography;

/**
 * Deals Page (PRD §11.2): paginated table of all deals, filterable by
 * day/month/year, stock, buy/sell side, and deal type — from `GET /deals`
 * with server-side pagination.
 */
export function DealsPage() {
  const [filters, setFilters] = useState<DealFilterValues>({});
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiClient
      .GET('/deals', {
        params: {
          query: {
            page,
            pageSize,
            year: filters.year,
            month: filters.month,
            day: filters.day,
            stockSymbol: filters.stockSymbol,
            side: filters.side,
            dealType: filters.dealType,
          },
        },
      })
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setError('Failed to load deals.');
          return;
        }
        setDeals(data?.data ?? []);
        setTotalItems(data?.pagination.totalItems ?? 0);
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load deals.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, pageSize, filters]);

  const handleTableChange: TableProps<Deal>['onChange'] = (pagination) => {
    setPage(pagination.current ?? 1);
    setPageSize(pagination.pageSize ?? 20);
  };

  const handleFiltersChange = (next: DealFilterValues) => {
    setFilters(next);
    setPage(1);
  };

  return (
    <>
      <Title level={3}>Deals</Title>
      <DealFilters value={filters} onChange={handleFiltersChange} />
      {error && <Alert type="error" message={error} showIcon style={{ marginTop: 16 }} />}
      <DealsTable
        deals={deals}
        loading={loading}
        onChange={handleTableChange}
        pagination={{
          current: page,
          pageSize,
          total: totalItems,
          showSizeChanger: true,
        }}
      />
    </>
  );
}
