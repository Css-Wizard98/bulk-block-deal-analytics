import { Router, Request, Response } from 'express';
import { pool } from '../db';
import { DEAL_FROM_JOIN, DEAL_SELECT_COLUMNS, DealRow, mapDeal } from '../mappers';
import { buildPaginationEnvelope, parsePagination } from '../pagination';

const router = Router();

const DEAL_TYPES = new Set(['bulk', 'block']);
const DEAL_SIDES = new Set(['buy', 'sell']);

// GET /api/deals
// Contract: docs/contracts/openapi.yaml paths./deals.get (operationId listDeals)
// Filters: year, month, day, stockSymbol, side, dealType.
router.get('/deals', async (req: Request, res: Response) => {
  const pagination = parsePagination(req, res);
  if (!pagination) return;

  const conditions: string[] = [];
  const params: unknown[] = [];

  const { year, month, day, stockSymbol, side, dealType } = req.query;

  if (year !== undefined) {
    const y = Number(year);
    if (!Number.isInteger(y) || y < 1900) {
      res.status(400).json({ error: 'year must be an integer >= 1900' });
      return;
    }
    params.push(y);
    conditions.push(`EXTRACT(YEAR FROM d.deal_date) = $${params.length}`);
  }

  if (month !== undefined) {
    const m = Number(month);
    if (!Number.isInteger(m) || m < 1 || m > 12) {
      res.status(400).json({ error: 'month must be an integer between 1 and 12' });
      return;
    }
    params.push(m);
    conditions.push(`EXTRACT(MONTH FROM d.deal_date) = $${params.length}`);
  }

  if (day !== undefined) {
    const d = Number(day);
    if (!Number.isInteger(d) || d < 1 || d > 31) {
      res.status(400).json({ error: 'day must be an integer between 1 and 31' });
      return;
    }
    params.push(d);
    conditions.push(`EXTRACT(DAY FROM d.deal_date) = $${params.length}`);
  }

  if (stockSymbol !== undefined) {
    if (typeof stockSymbol !== 'string' || stockSymbol.length === 0) {
      res.status(400).json({ error: 'stockSymbol must be a non-empty string' });
      return;
    }
    params.push(stockSymbol.toUpperCase());
    conditions.push(`UPPER(s.symbol) = $${params.length}`);
  }

  if (side !== undefined) {
    if (typeof side !== 'string' || !DEAL_SIDES.has(side)) {
      res.status(400).json({ error: 'side must be one of: buy, sell' });
      return;
    }
    params.push(side);
    conditions.push(`d.side = $${params.length}`);
  }

  if (dealType !== undefined) {
    if (typeof dealType !== 'string' || !DEAL_TYPES.has(dealType)) {
      res.status(400).json({ error: 'dealType must be one of: bulk, block' });
      return;
    }
    params.push(dealType);
    conditions.push(`d.deal_type = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const limitParamIndex = params.length + 1;
  const offsetParamIndex = params.length + 2;

  const sql = `
    SELECT ${DEAL_SELECT_COLUMNS}, COUNT(*) OVER() AS total_count
    ${DEAL_FROM_JOIN}
    ${whereClause}
    ORDER BY d.deal_date DESC, d.id DESC
    LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}
  `;

  const result = await pool.query(sql, [...params, pagination.pageSize, pagination.offset]);

  const totalItems = result.rows.length > 0 ? Number(result.rows[0].total_count) : 0;
  const data = result.rows.map((row: DealRow) => mapDeal(row));

  res.status(200).json({
    data,
    pagination: buildPaginationEnvelope(pagination.page, pagination.pageSize, totalItems),
  });
});

export default router;
