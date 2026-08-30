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

const router = Router();

// GET /api/home/following
// Contract: paths./home/following.get (operationId getFollowingHome)
// PRD §10: "Followed investors + each one's 5 most-recent transactions".
router.get('/home/following', async (_req: Request, res: Response) => {
  const followedResult = await pool.query(
    'SELECT * FROM investors WHERE followed_at IS NOT NULL ORDER BY followed_at DESC',
  );

  const entries = [];
  for (const investorRow of followedResult.rows as InvestorRow[]) {
    const dealsSql = `
      SELECT ${DEAL_SELECT_COLUMNS}
      ${DEAL_FROM_JOIN}
      WHERE d.investor_id = $1
      ORDER BY d.deal_date DESC, d.id DESC
      LIMIT 5
    `;
    const dealsResult = await pool.query(dealsSql, [investorRow.id]);
    entries.push({
      investor: mapInvestor(investorRow),
      recentDeals: dealsResult.rows.map((row: DealRow) => mapDeal(row)),
    });
  }

  res.status(200).json(entries);
});

export default router;
