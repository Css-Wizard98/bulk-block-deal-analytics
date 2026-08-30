import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Card, Col, Empty, Row, Skeleton, Tag, Typography } from 'antd';
import { apiClient } from '../api/client';
import type { FollowingHomeEntry } from '../api/types';
import { formatCurrency, formatDate, formatNumber } from '../utils/format';

const { Title, Text } = Typography;

/**
 * Homepage (PRD §11.1): one card per followed investor, each showing
 * their 5 most-recent transactions, from `GET /home/following`.
 */
export function HomePage() {
  const [entries, setEntries] = useState<FollowingHomeEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    apiClient
      .GET('/home/following')
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setError('Failed to load followed investors.');
          return;
        }
        setEntries(data ?? []);
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load followed investors.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return <Alert type="error" message={error} showIcon />;
  }

  if (entries === null) {
    return <Skeleton active />;
  }

  if (entries.length === 0) {
    return (
      <Empty
        description={
          <span>
            No followed investors yet. Open an investor from the{' '}
            <Link to="/deals">Deals page</Link> and follow them to see their activity here.
          </span>
        }
      />
    );
  }

  return (
    <>
      <Title level={3}>Following</Title>
      <Row gutter={[16, 16]}>
        {entries.map(({ investor, recentDeals }) => (
          <Col key={investor.id} xs={24} md={12} xl={8}>
            <Card
              title={<Link to={`/investors/${investor.id}`}>{investor.rawName}</Link>}
              extra={<Tag style={{ textTransform: 'capitalize' }}>{investor.classification}</Tag>}
              size="small"
            >
              {recentDeals.length === 0 ? (
                <Text type="secondary">No transactions yet.</Text>
              ) : (
                <ul style={{ paddingLeft: 18, margin: 0 }}>
                  {recentDeals.map((deal) => (
                    <li key={deal.id} style={{ marginBottom: 4 }}>
                      <Text type="secondary">{formatDate(deal.dealDate)}</Text>{' '}
                      <Tag color={deal.side === 'buy' ? 'success' : 'error'} style={{ textTransform: 'uppercase' }}>
                        {deal.side}
                      </Tag>{' '}
                      <Link to={`/stocks/${encodeURIComponent(deal.stock.symbol)}`}>{deal.stock.symbol}</Link>{' '}
                      {formatNumber(deal.quantity)} @ {formatCurrency(deal.price)}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </Col>
        ))}
      </Row>
    </>
  );
}
