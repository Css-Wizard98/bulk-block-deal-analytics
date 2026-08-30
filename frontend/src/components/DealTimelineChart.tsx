import { useMemo } from 'react';
import {
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Empty } from 'antd';
import type { Deal } from '../api/types';
import { SIDE_COLOR } from '../theme';
import { formatCurrency, formatDate } from '../utils/format';

export interface DealTimelineChartProps {
  deals: Deal[];
}

interface TimelinePoint {
  date: number;
  dateLabel: string;
  price: number;
  quantity: number;
  side: Deal['side'];
  label: string;
}

/**
 * Buy/sell timeline chart (PRD §11: "timeline chart (buy/sell markers over
 * time)"), rendered with Recharts per PRD §9. Uses a ScatterChart with two
 * `Scatter` series (buys / sells) plotted by date (x) and trade price (y)
 * — verified against the installed recharts@3 type defs
 * (node_modules/recharts/types/cartesian/Scatter.d.ts) rather than
 * assumed from memory, since recharts 3.x's props differ from the more
 * commonly-remembered 2.x API in places.
 */
export function DealTimelineChart({ deals }: DealTimelineChartProps) {
  const { buys, sells } = useMemo(() => {
    const toPoint = (d: Deal): TimelinePoint => ({
      date: new Date(d.dealDate).getTime(),
      dateLabel: formatDate(d.dealDate),
      price: d.price,
      quantity: d.quantity,
      side: d.side,
      label: d.investor.rawName,
    });
    return {
      buys: deals.filter((d) => d.side === 'buy').map(toPoint),
      sells: deals.filter((d) => d.side === 'sell').map(toPoint),
    };
  }, [deals]);

  if (deals.length === 0) {
    return <Empty description="No deals to chart" style={{ margin: '32px 0' }} />;
  }

  return (
    <ResponsiveContainer width="100%" height={320}>
      <ScatterChart margin={{ top: 16, right: 24, bottom: 16, left: 8 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#333" />
        <XAxis
          dataKey="date"
          type="number"
          name="Date"
          domain={['dataMin', 'dataMax']}
          tickFormatter={(v: number) => formatDate(new Date(v).toISOString())}
          stroke="#999"
        />
        <YAxis dataKey="price" type="number" name="Price" stroke="#999" />
        <Tooltip
          cursor={{ strokeDasharray: '3 3' }}
          content={({ active, payload }) => {
            if (!active || !payload || payload.length === 0) return null;
            const point = payload[0].payload as TimelinePoint;
            return (
              <div style={{ background: '#1f1f1f', border: '1px solid #333', padding: 8, borderRadius: 4 }}>
                <div>{point.dateLabel}</div>
                <div>{point.label}</div>
                <div style={{ textTransform: 'uppercase' }}>{point.side}</div>
                <div>{formatCurrency(point.price)} × {point.quantity.toLocaleString('en-IN')}</div>
              </div>
            );
          }}
        />
        <Legend />
        <Scatter name="Buy" data={buys} fill={SIDE_COLOR.buy} />
        <Scatter name="Sell" data={sells} fill={SIDE_COLOR.sell} />
      </ScatterChart>
    </ResponsiveContainer>
  );
}
