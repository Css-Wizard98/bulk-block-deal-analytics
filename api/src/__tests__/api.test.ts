import request from 'supertest';
import { createApp } from '../app';
import { pool } from '../db';
import { resetAndSeed } from './dbSeed';
import { getResponseValidator } from './contract';

const app = createApp();

/**
 * Hand-calculated expected values for the fixture in fixtures/seed.sql.
 * See the final report for the full deal-by-deal arithmetic write-up.
 */

beforeAll(async () => {
  await resetAndSeed();
});

afterAll(async () => {
  await pool.end();
});

describe('GET /api/deals', () => {
  it('returns all 11 fixture deals on the default page, newest first, matching the /deals schema', async () => {
    const validate = await getResponseValidator('/deals', 'get', '200');
    const res = await request(app).get('/api/deals');
    expect(res.status).toBe(200);
    expect(validate(res.body)).toBe(true);
    expect(res.body.pagination).toEqual({ page: 1, pageSize: 50, totalItems: 11, totalPages: 1 });
    expect(res.body.data).toHaveLength(11);
    expect(res.body.data[0].id).toBe(11); // 2024-03-08, most recent
    expect(res.body.data[0].dealDate).toBe('2024-03-08');
    expect(res.body.data[10].id).toBe(1); // 2024-03-01, oldest
  });

  it('filters by year/month/day (2024-03-02 -> deals 3 and 4)', async () => {
    const res = await request(app).get('/api/deals?year=2024&month=3&day=2');
    expect(res.status).toBe(200);
    expect(res.body.pagination.totalItems).toBe(2);
    const ids = res.body.data
      .map((d: { id: number }) => d.id)
      .sort((a: number, b: number) => a - b);
    expect(ids).toEqual([3, 4]);
  });

  it('filters by stockSymbol=TCS (deals 2, 6, 9, 11)', async () => {
    const res = await request(app).get('/api/deals?stockSymbol=TCS');
    expect(res.status).toBe(200);
    expect(res.body.pagination.totalItems).toBe(4);
    const ids = res.body.data
      .map((d: { id: number }) => d.id)
      .sort((a: number, b: number) => a - b);
    expect(ids).toEqual([2, 6, 9, 11]);
    for (const deal of res.body.data) {
      expect(deal.stock.symbol).toBe('TCS');
    }
  });

  it('filters by stockSymbol case-insensitively', async () => {
    const res = await request(app).get('/api/deals?stockSymbol=tcs');
    expect(res.status).toBe(200);
    expect(res.body.pagination.totalItems).toBe(4);
  });

  it('filters by side=sell (deals 2, 5, 9, 10)', async () => {
    const res = await request(app).get('/api/deals?side=sell');
    expect(res.status).toBe(200);
    const ids = res.body.data
      .map((d: { id: number }) => d.id)
      .sort((a: number, b: number) => a - b);
    expect(ids).toEqual([2, 5, 9, 10]);
  });

  it('filters by dealType=block (deals 2, 4, 7, 8, 9, 11)', async () => {
    const res = await request(app).get('/api/deals?dealType=block');
    expect(res.status).toBe(200);
    const ids = res.body.data
      .map((d: { id: number }) => d.id)
      .sort((a: number, b: number) => a - b);
    expect(ids).toEqual([2, 4, 7, 8, 9, 11]);
  });

  it('paginates: pageSize=3 page=1 of 11 total -> totalPages=4', async () => {
    const res = await request(app).get('/api/deals?page=1&pageSize=3');
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
    expect(res.body.pagination).toEqual({ page: 1, pageSize: 3, totalItems: 11, totalPages: 4 });
  });

  it('rejects an invalid year with 400 matching the /deals 400 schema', async () => {
    const validate = await getResponseValidator('/deals', 'get', '400');
    const res = await request(app).get('/api/deals?year=notanumber');
    expect(res.status).toBe(400);
    expect(validate(res.body)).toBe(true);
  });

  it('rejects an invalid side with 400', async () => {
    const res = await request(app).get('/api/deals?side=sideways');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/side/);
  });
});

describe('GET /api/investors/:id', () => {
  it('returns investor 4 (RADHAKISHAN DAMANI), followed, matching the Investor schema', async () => {
    const validate = await getResponseValidator('/investors/{id}', 'get', '200');
    const res = await request(app).get('/api/investors/4');
    expect(res.status).toBe(200);
    expect(validate(res.body)).toBe(true);
    expect(res.body).toMatchObject({
      id: 4,
      normalizedName: 'RADHAKISHAN DAMANI',
      rawName: 'Radhakishan Damani',
      classification: 'individual',
      classificationMethod: 'keyword',
      classificationConfidence: null,
      isFollowed: true,
    });
    expect(res.body.followedAt).toBe('2024-02-15T10:00:00.000Z');
  });

  it('returns institutional classification for investor 2 (VANGUARD)', async () => {
    const res = await request(app).get('/api/investors/2');
    expect(res.status).toBe(200);
    expect(res.body.classification).toBe('institutional');
    expect(res.body.isFollowed).toBe(false);
    expect(res.body.followedAt).toBeNull();
  });

  it('returns huf classification for investor 3 (SHARMA HUF)', async () => {
    const res = await request(app).get('/api/investors/3');
    expect(res.status).toBe(200);
    expect(res.body.classification).toBe('huf');
  });

  it('404s for a non-existent investor id, matching the 404 schema', async () => {
    const validate = await getResponseValidator('/investors/{id}', 'get', '404');
    const res = await request(app).get('/api/investors/999999');
    expect(res.status).toBe(404);
    expect(validate(res.body)).toBe(true);
  });

  it('404s for a non-numeric investor id', async () => {
    const res = await request(app).get('/api/investors/not-a-number');
    expect(res.status).toBe(404);
  });
});

describe('GET /api/investors/:id/deals', () => {
  it('computes correct summary + ordering for investor 4 (6 deals)', async () => {
    const validate = await getResponseValidator('/investors/{id}/deals', 'get', '200');
    const res = await request(app).get('/api/investors/4/deals');
    expect(res.status).toBe(200);
    expect(validate(res.body)).toBe(true);
    expect(res.body.pagination.totalItems).toBe(6);
    expect(res.body.data.map((d: { id: number }) => d.id)).toEqual([11, 9, 8, 5, 4, 1]);
    expect(res.body.summary).toEqual({
      totalBuyValue: 524175000,
      totalSellValue: 177710000,
      distinctStocksTouched: 3,
      firstDealDate: '2024-03-01',
      lastDealDate: '2024-03-08',
    });
  });

  it('computes correct summary for investor 3 (1 deal, buy-only)', async () => {
    const res = await request(app).get('/api/investors/3/deals');
    expect(res.status).toBe(200);
    expect(res.body.pagination.totalItems).toBe(1);
    expect(res.body.summary).toEqual({
      totalBuyValue: 57150000,
      totalSellValue: 0,
      distinctStocksTouched: 1,
      firstDealDate: '2024-03-03',
      lastDealDate: '2024-03-03',
    });
  });

  it('404s for a non-existent investor id', async () => {
    const res = await request(app).get('/api/investors/999999/deals');
    expect(res.status).toBe(404);
  });
});

describe('GET /api/stocks/:symbol', () => {
  it('returns RELIANCE, matching the Stock schema', async () => {
    const validate = await getResponseValidator('/stocks/{symbol}', 'get', '200');
    const res = await request(app).get('/api/stocks/RELIANCE');
    expect(res.status).toBe(200);
    expect(validate(res.body)).toBe(true);
    expect(res.body).toMatchObject({
      id: 1,
      symbol: 'RELIANCE',
      securityName: 'Reliance Industries Limited',
      firstSeenDate: '2024-01-05',
    });
  });

  it('is case-insensitive on symbol', async () => {
    const res = await request(app).get('/api/stocks/reliance');
    expect(res.status).toBe(200);
    expect(res.body.symbol).toBe('RELIANCE');
  });

  it('404s for an unknown symbol', async () => {
    const res = await request(app).get('/api/stocks/NOTASYMBOL');
    expect(res.status).toBe(404);
  });
});

describe('GET /api/stocks/:symbol/deals', () => {
  it('computes correct summary + ordering for RELIANCE (4 deals)', async () => {
    const validate = await getResponseValidator('/stocks/{symbol}/deals', 'get', '200');
    const res = await request(app).get('/api/stocks/RELIANCE/deals');
    expect(res.status).toBe(200);
    expect(validate(res.body)).toBe(true);
    expect(res.body.pagination.totalItems).toBe(4);
    expect(res.body.data.map((d: { id: number }) => d.id)).toEqual([8, 5, 3, 1]);
    expect(res.body.summary).toEqual({
      totalBuyValue: 942875000,
      totalSellValue: 101210000,
      distinctInvestorsTouched: 2,
      firstDealDate: '2024-03-01',
      lastDealDate: '2024-03-05',
    });
  });

  it('computes correct summary for TCS (4 deals, 3 distinct investors)', async () => {
    const res = await request(app).get('/api/stocks/TCS/deals');
    expect(res.status).toBe(200);
    expect(res.body.pagination.totalItems).toBe(4);
    expect(res.body.summary).toEqual({
      totalBuyValue: 95450000,
      totalSellValue: 266525000,
      distinctInvestorsTouched: 3,
      firstDealDate: '2024-03-01',
      lastDealDate: '2024-03-08',
    });
    const deal9 = res.body.data.find((d: { id: number }) => d.id === 9);
    expect(deal9.remarks).toBe('Bulk deal window');
    const deal11 = res.body.data.find((d: { id: number }) => d.id === 11);
    expect(deal11.remarks).toBeNull();
  });

  it('404s for an unknown symbol', async () => {
    const res = await request(app).get('/api/stocks/NOTASYMBOL/deals');
    expect(res.status).toBe(404);
  });
});

describe('GET /api/home/following (before any follow/unfollow mutation)', () => {
  it('returns only investor 4, with 5 most-recent of their 6 deals', async () => {
    const validate = await getResponseValidator('/home/following', 'get', '200');
    const res = await request(app).get('/api/home/following');
    expect(res.status).toBe(200);
    expect(validate(res.body)).toBe(true);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].investor.id).toBe(4);
    expect(res.body[0].recentDeals).toHaveLength(5);
    // 5 most recent of investor 4's 6 deals (1,4,5,8,9,11) -> excludes deal 1 (oldest, 2024-03-01)
    expect(res.body[0].recentDeals.map((d: { id: number }) => d.id)).toEqual([11, 9, 8, 5, 4]);
  });
});

describe('POST /api/investors/:id/follow and DELETE /api/investors/:id/follow', () => {
  it('follows investor 3 (previously unfollowed), then unfollows', async () => {
    const followValidate = await getResponseValidator('/investors/{id}/follow', 'post', '200');
    const before = await request(app).get('/api/investors/3');
    expect(before.body.isFollowed).toBe(false);
    expect(before.body.followedAt).toBeNull();

    const followRes = await request(app).post('/api/investors/3/follow');
    expect(followRes.status).toBe(200);
    expect(followValidate(followRes.body)).toBe(true);
    expect(followRes.body.isFollowed).toBe(true);
    expect(followRes.body.followedAt).not.toBeNull();
    // Sanity-check followedAt actually parses as a recent timestamp.
    const followedAtMs = new Date(followRes.body.followedAt).getTime();
    expect(Math.abs(Date.now() - followedAtMs)).toBeLessThan(10000);

    // Now investor 3 should also show up in /home/following.
    const homeRes = await request(app).get('/api/home/following');
    expect(homeRes.body.map((e: { investor: { id: number } }) => e.investor.id).sort()).toEqual([
      3, 4,
    ]);

    const unfollowValidate = await getResponseValidator('/investors/{id}/follow', 'delete', '200');
    const unfollowRes = await request(app).delete('/api/investors/3/follow');
    expect(unfollowRes.status).toBe(200);
    expect(unfollowValidate(unfollowRes.body)).toBe(true);
    expect(unfollowRes.body.isFollowed).toBe(false);
    expect(unfollowRes.body.followedAt).toBeNull();
  });

  it('404s following a non-existent investor', async () => {
    const res = await request(app).post('/api/investors/999999/follow');
    expect(res.status).toBe(404);
  });

  it('404s unfollowing a non-existent investor', async () => {
    const res = await request(app).delete('/api/investors/999999/follow');
    expect(res.status).toBe(404);
  });
});
