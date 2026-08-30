import { Router, Request, Response } from 'express';
import { pool } from '../db';
import {
  DEAL_FROM_JOIN,
  DEAL_SELECT_COLUMNS,
  DealRow,
  InvestorRow,
  mapDeal,
  mapInvestor,
} from '../mappers';
import { buildPaginationEnvelope, parsePagination } from '../pagination';

const router = Router();

// Path param `id` per InvestorIdParam: integer, format int64 (investors.id PK).
// Contract only documents 200/404 for these endpoints (no 400), so a
// non-integer id is treated as "no such investor" -> 404, not a 400.
function parseInvestorId(idParam: string): number | null {
  if (!/^\d+$/.test(idParam)) return null;
  const id = Number(idParam);
  if (!Number.isInteger(id)) return null;
  return id;
}

// GET /api/investors/:id
// Contract: paths./investors/{id}.get (operationId getInvestor)
router.get('/investors/:id', async (req: Request, res: Response) => {
  const id = parseInvestorId(req.params.id);
  if (id === null) {
    res.status(404).json({ error: 'Investor not found' });
    return;
  }

  const result = await pool.query('SELECT * FROM investors WHERE id = $1', [id]);
  if (result.rows.length === 0) {
    res.status(404).json({ error: 'Investor not found' });
    return;
  }

  res.status(200).json(mapInvestor(result.rows[0] as InvestorRow));
});

// GET /api/investors/:id/deals
// Contract: paths./investors/{id}/deals.get (operationId listInvestorDeals)
// summary per PRD §10: total buy/sell value, distinct stocks touched, first/last deal date.
router.get('/investors/:id/deals', async (req: Request, res: Response) => {
  const id = parseInvestorId(req.params.id);
  if (id === null) {
    res.status(404).json({ error: 'Investor not found' });
    return;
  }

  const pagination = parsePagination(req, res);
  if (!pagination) return;

  const investorResult = await pool.query('SELECT id FROM investors WHERE id = $1', [id]);
  if (investorResult.rows.length === 0) {
    res.status(404).json({ error: 'Investor not found' });
    return;
  }

  const dealsSql = `
    SELECT ${DEAL_SELECT_COLUMNS}, COUNT(*) OVER() AS total_count
    ${DEAL_FROM_JOIN}
    WHERE d.investor_id = $1
    ORDER BY d.deal_date DESC, d.id DESC
    LIMIT $2 OFFSET $3
  `;
  const dealsResult = await pool.query(dealsSql, [id, pagination.pageSize, pagination.offset]);
  const totalItems = dealsResult.rows.length > 0 ? Number(dealsResult.rows[0].total_count) : 0;
  const data = dealsResult.rows.map((row: DealRow) => mapDeal(row));

  const summarySql = `
    SELECT
      COALESCE(SUM(quantity * price) FILTER (WHERE side = 'buy'), 0) AS total_buy_value,
      COALESCE(SUM(quantity * price) FILTER (WHERE side = 'sell'), 0) AS total_sell_value,
      COUNT(DISTINCT stock_id) AS distinct_stocks_touched,
      MIN(deal_date) AS first_deal_date,
      MAX(deal_date) AS last_deal_date
    FROM deals
    WHERE investor_id = $1
  `;
  const summaryResult = await pool.query(summarySql, [id]);
  const summaryRow = summaryResult.rows[0];

  res.status(200).json({
    data,
    pagination: buildPaginationEnvelope(pagination.page, pagination.pageSize, totalItems),
    summary: {
      totalBuyValue: Number(summaryRow.total_buy_value),
      totalSellValue: Number(summaryRow.total_sell_value),
      distinctStocksTouched: Number(summaryRow.distinct_stocks_touched),
      firstDealDate: summaryRow.first_deal_date,
      lastDealDate: summaryRow.last_deal_date,
    },
  });
});

// POST /api/investors/:id/follow
// Contract: paths./investors/{id}/follow.post (operationId followInvestor)
router.post('/investors/:id/follow', async (req: Request, res: Response) => {
  const id = parseInvestorId(req.params.id);
  if (id === null) {
    res.status(404).json({ error: 'Investor not found' });
    return;
  }

  const result = await pool.query(
    'UPDATE investors SET followed_at = now(), updated_at = now() WHERE id = $1 RETURNING *',
    [id],
  );
  if (result.rows.length === 0) {
    res.status(404).json({ error: 'Investor not found' });
    return;
  }

  res.status(200).json(mapInvestor(result.rows[0] as InvestorRow));
});

// DELETE /api/investors/:id/follow
// Contract: paths./investors/{id}/follow.delete (operationId unfollowInvestor)
router.delete('/investors/:id/follow', async (req: Request, res: Response) => {
  const id = parseInvestorId(req.params.id);
  if (id === null) {
    res.status(404).json({ error: 'Investor not found' });
    return;
  }

  const result = await pool.query(
    'UPDATE investors SET followed_at = NULL, updated_at = now() WHERE id = $1 RETURNING *',
    [id],
  );
  if (result.rows.length === 0) {
    res.status(404).json({ error: 'Investor not found' });
    return;
  }

  res.status(200).json(mapInvestor(result.rows[0] as InvestorRow));
});

export default router;
