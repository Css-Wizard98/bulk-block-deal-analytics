import { Button, Col, Input, InputNumber, Row, Select, Space } from 'antd';
import type { DealSide, DealType } from '../api/types';

export interface DealFilterValues {
  year?: number;
  month?: number;
  day?: number;
  stockSymbol?: string;
  side?: DealSide;
  dealType?: DealType;
}

export interface DealFiltersProps {
  value: DealFilterValues;
  onChange: (next: DealFilterValues) => void;
}

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: String(i + 1).padStart(2, '0') }));
const DAY_OPTIONS = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: String(i + 1).padStart(2, '0') }));

/**
 * Deals page filter bar (PRD §11: "filterable by day/month/year, stock,
 * buy/sell side, and deal type"). Every field here maps 1:1 to a query
 * parameter on `GET /deals` in docs/contracts/openapi.yaml — no
 * additional filter fields are invented.
 */
export function DealFilters({ value, onChange }: DealFiltersProps) {
  const set = <K extends keyof DealFilterValues>(key: K, v: DealFilterValues[K]) => {
    onChange({ ...value, [key]: v });
  };

  return (
    <Row gutter={[12, 12]} align="middle">
      <Col>
        <InputNumber
          placeholder="Year"
          min={1900}
          value={value.year}
          onChange={(v) => set('year', v ?? undefined)}
          style={{ width: 110 }}
        />
      </Col>
      <Col>
        <Select
          placeholder="Month"
          allowClear
          options={MONTH_OPTIONS}
          value={value.month}
          onChange={(v) => set('month', v)}
          style={{ width: 100 }}
        />
      </Col>
      <Col>
        <Select
          placeholder="Day"
          allowClear
          options={DAY_OPTIONS}
          value={value.day}
          onChange={(v) => set('day', v)}
          style={{ width: 100 }}
        />
      </Col>
      <Col>
        <Input
          placeholder="Stock symbol"
          allowClear
          value={value.stockSymbol}
          onChange={(e) => set('stockSymbol', e.target.value || undefined)}
          style={{ width: 160 }}
        />
      </Col>
      <Col>
        <Select
          placeholder="Side"
          allowClear
          options={[
            { value: 'buy', label: 'Buy' },
            { value: 'sell', label: 'Sell' },
          ]}
          value={value.side}
          onChange={(v) => set('side', v)}
          style={{ width: 110 }}
        />
      </Col>
      <Col>
        <Select
          placeholder="Deal type"
          allowClear
          options={[
            { value: 'bulk', label: 'Bulk' },
            { value: 'block', label: 'Block' },
          ]}
          value={value.dealType}
          onChange={(v) => set('dealType', v)}
          style={{ width: 130 }}
        />
      </Col>
      <Col>
        <Space>
          <Button onClick={() => onChange({})}>Clear filters</Button>
        </Space>
      </Col>
    </Row>
  );
}
