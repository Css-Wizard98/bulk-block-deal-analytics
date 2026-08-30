import { Link } from 'react-router-dom';
import { Table, Tag, Typography } from 'antd';
import type { TableProps } from 'antd';
import type { Deal } from '../api/types';
import { formatCurrency, formatDate, formatNumber } from '../utils/format';

const { Text } = Typography;

export interface DealsTableProps {
  deals: Deal[];
  loading?: boolean;
  /** Hide the Investor column (used on an investor's own page). */
  hideInvestor?: boolean;
  /** Hide the Stock column (used on a stock's own page). */
  hideStock?: boolean;
  pagination?: TableProps<Deal>['pagination'];
  onChange?: TableProps<Deal>['onChange'];
}

/**
 * Shared paginated deals table, backed by Ant Design's `Table` with
 * server-side pagination (per PRD §9: "Ant's Table component... with full
 * support for controlled/server-side pagination"). Reused across the
 * Deals, Investor, and Stock pages (PRD §11).
 */
export function DealsTable({ deals, loading, hideInvestor, hideStock, pagination, onChange }: DealsTableProps) {
  const columns: TableProps<Deal>['columns'] = [
    {
      title: 'Date',
      dataIndex: 'dealDate',
      key: 'dealDate',
      render: (_: string, deal) => formatDate(deal.dealDate),
      width: 120,
    },
    ...(hideStock
      ? []
      : [
          {
            title: 'Stock',
            key: 'stock',
            render: (_: unknown, deal: Deal) => (
              <Link to={`/stocks/${encodeURIComponent(deal.stock.symbol)}`}>{deal.stock.symbol}</Link>
            ),
          },
        ]),
    ...(hideInvestor
      ? []
      : [
          {
            title: 'Investor',
            key: 'investor',
            render: (_: unknown, deal: Deal) => (
              <Link to={`/investors/${deal.investor.id}`}>{deal.investor.rawName}</Link>
            ),
          },
        ]),
    {
      title: 'Side',
      dataIndex: 'side',
      key: 'side',
      width: 90,
      render: (side: Deal['side']) => (
        <Tag color={side === 'buy' ? 'success' : 'error'} style={{ textTransform: 'uppercase' }}>
          {side}
        </Tag>
      ),
    },
    {
      title: 'Type',
      dataIndex: 'dealType',
      key: 'dealType',
      width: 90,
      render: (dealType: Deal['dealType']) => <Tag style={{ textTransform: 'capitalize' }}>{dealType}</Tag>,
    },
    {
      title: 'Quantity',
      dataIndex: 'quantity',
      key: 'quantity',
      align: 'right',
      render: (q: number) => formatNumber(q),
    },
    {
      title: 'Price',
      dataIndex: 'price',
      key: 'price',
      align: 'right',
      render: (p: number) => formatCurrency(p),
    },
    {
      title: 'Value',
      key: 'value',
      align: 'right',
      render: (_: unknown, deal: Deal) => formatCurrency(deal.quantity * deal.price),
    },
    {
      title: 'Remarks',
      dataIndex: 'remarks',
      key: 'remarks',
      render: (remarks: string | null) => (remarks ? <Text type="secondary">{remarks}</Text> : '—'),
    },
  ];

  return (
    <Table<Deal>
      rowKey="id"
      dataSource={deals}
      columns={columns}
      loading={loading}
      pagination={pagination}
      onChange={onChange}
      style={{ marginTop: 16 }}
      scroll={{ x: 'max-content' }}
    />
  );
}
