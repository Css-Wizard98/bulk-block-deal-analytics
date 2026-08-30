import { Card, Col, Row, Statistic } from 'antd';
import type { InvestorDealsSummary, StockDealsSummary } from '../api/types';
import { formatCurrency, formatDate } from '../utils/format';

export interface SummaryStatsProps {
  summary: InvestorDealsSummary | StockDealsSummary;
  /** Label + value for the distinct-count stat, since the investor and
   * stock summaries name this field differently
   * (distinctStocksTouched vs. distinctInvestorsTouched — see
   * docs/contracts/openapi.yaml StockDealsSummary description). */
  distinctLabel: string;
  distinctValue: number;
}

/** Summary stats panel (PRD §11) shared by the Investor and Stock pages. */
export function SummaryStats({ summary, distinctLabel, distinctValue }: SummaryStatsProps) {
  return (
    <Card size="small" style={{ marginTop: 16 }}>
      <Row gutter={24}>
        <Col span={5}>
          <Statistic title="Total Buy Value" value={formatCurrency(summary.totalBuyValue)} />
        </Col>
        <Col span={5}>
          <Statistic title="Total Sell Value" value={formatCurrency(summary.totalSellValue)} />
        </Col>
        <Col span={5}>
          <Statistic title={distinctLabel} value={distinctValue} />
        </Col>
        <Col span={4}>
          <Statistic title="First Deal" value={formatDate(summary.firstDealDate)} />
        </Col>
        <Col span={4}>
          <Statistic title="Last Deal" value={formatDate(summary.lastDealDate)} />
        </Col>
      </Row>
    </Card>
  );
}
