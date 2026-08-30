import { Router, Request, Response } from 'express';
import { pool } from '../db';
import {
  DEAL_FROM_JOIN,
  DEAL_SELECT_COLUMNS,
  DealRow,
  StockRow,
  mapDeal,
  mapStock,
} from '../mappers';
import { buildPaginationEnvelope, parsePagination } from '../pagination';

const router = Router();

// GET /api/stocks/:symbol
// Contract: paths./stocks/{symbol}.get (operationId getStock)
// Symbol lookup is case-insensitive (a Track B judgment call is not made
// on case-sensitivity in the contract; NSE symbols are always uppercase
// in practice, so matching case-insensitively is the more forgiving
// behavior and does not change the response shape).
router.get('/stocks/:symbol', async (req: Request, res: Response) => {
  const result = await pool.query('SELECT * FROM stocks WHERE UPPER(symbol) = UPPER($1)', [
    req.params.symbol,
  ]);
  if (result.rows.length === 0) {
    res.status(404).json({ error: 'Stock not found' });
    return;
  }

  res.status(200).json(mapStock(result.rows[0] as StockRow));
});

// GET /api/stocks/:symbol/deals
// Contract: paths./stocks/{symbol}/deals.get (operationId listStockDeals)
// summary shape per StockDealsSummary: totalBuyValue, totalSellValue,
// distinctInvestorsTouched, firstDealDate, lastDealDate.
router.get('/stocks/:symbol/deals', async (req: Request, res: Response) => {
  const pagination = parsePagination(req, res);
  if (!pagination) return;

  const stockResult = await pool.query('SELECT id FROM stocks WHERE UPPER(symbol) = UPPER($1)', [
    req.params.symbol,
  ]);
  if (stockResult.rows.length === 0) {
    res.status(404).json({ error: 'Stock not found' });
    return;
  }
  const stockId = stockResult.rows[0].id;

  const dealsSql = `
    SELECT ${DEAL_SELECT_COLUMNS}, COUNT(*) OVER() AS total_count
    ${DEAL_FROM_JOIN}
    WHERE d.stock_id = $1
    ORDER BY d.deal_date DESC, d.id DESC
    LIMIT $2 OFFSET $3
  `;
  const dealsResult = await pool.query(dealsSql, [stockId, pagination.pageSize, pagination.offset]);
  const totalItems = dealsResult.rows.length > 0 ? Number(dealsResult.rows[0].total_count) : 0;
  const data = dealsResult.rows.map((row: DealRow) => mapDeal(row));

  const summarySql = `
    SELECT
      COALESCE(SUM(quantity * price) FILTER (WHERE side = 'buy'), 0) AS total_buy_value,
      COALESCE(SUM(quantity * price) FILTER (WHERE side = 'sell'), 0) AS total_sell_value,
      COUNT(DISTINCT investor_id) AS distinct_investors_touched,
      MIN(deal_date) AS first_deal_date,
      MAX(deal_date) AS last_deal_date
    FROM deals
    WHERE stock_id = $1
  `;
  const summaryResult = await pool.query(summarySql, [stockId]);
  const summaryRow = summaryResult.rows[0];

  res.status(200).json({
    data,
    pagination: buildPaginationEnvelope(pagination.page, pagination.pageSize, totalItems),
    summary: {
      totalBuyValue: Number(summaryRow.total_buy_value),
      totalSellValue: Number(summaryRow.total_sell_value),
      distinctInvestorsTouched: Number(summaryRow.distinct_investors_touched),
      firstDealDate: summaryRow.first_deal_date,
      lastDealDate: summaryRow.last_deal_date,
    },
  });
});

export default router;
