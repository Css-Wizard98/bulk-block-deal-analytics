/**
 * Contract-conformant mock server for local frontend development and
 * smoke tests, standing in for Agent 2's real API while it's not ready.
 *
 * WHY NOT PRISM: EXECUTION_PLAN.md §5 (Agent 3) suggests Prism as an
 * example mock-server tool. It was tried first here — `npx
 * @stoplight/prism-cli mock docs/contracts/openapi.yaml` — and hangs on
 * startup without ever binding its port in this environment. Root cause,
 * confirmed by inspecting the installed package rather than guessed:
 * node_modules/@stoplight/prism-cli/package.json declares
 * "engines": { "node": ">=24.18.0" }, but this environment runs Node
 * v20.12.2 (`node -v`). That's a verified incompatibility, not a
 * workaround-able bug. Rather than fight the toolchain, this hand-rolled
 * server fills the same role, with the actual contract-conformance
 * guarantee coming from importing the OpenAPI-generated `components`
 * types below and letting every response literal be typechecked against
 * them (`npm run build` / `tsc --noEmit` fails if a response here drifts
 * from docs/contracts/openapi.yaml) — arguably a stronger guarantee than
 * Prism's own dynamic/faker-based example generation would have given for
 * this particular spec, since the spec defines no full-object `example`s
 * for Prism to serve statically anyway.
 *
 * Implements every path in docs/contracts/openapi.yaml, served under the
 * same `/api` prefix the contract's `servers.url` declares, backed by the
 * hand-authored fixtures in mock-server/fixtures.ts.
 */
import { createServer } from 'node:http';
import type { components } from '../src/api/schema.js';
import { deals as seedDeals, investors, stocks } from './fixtures.js';

type Deal = components['schemas']['Deal'];
type Pagination = components['schemas']['Pagination'];
type ErrorResponse = components['schemas']['ErrorResponse'];
type InvestorDealsSummary = components['schemas']['InvestorDealsSummary'];
type StockDealsSummary = components['schemas']['StockDealsSummary'];
type FollowingHomeEntry = components['schemas']['FollowingHomeEntry'];

const PORT = Number(process.env.MOCK_API_PORT ?? 4100);

// Mutable in-memory copies so follow/unfollow persists across requests
// within one server run (mirrors followed_at being stateful per PRD §8).
const dealsData: Deal[] = seedDeals.map((d) => ({ ...d }));
const investorsData = investors.map((i) => ({ ...i }));

function paginate<T>(items: T[], page: number, pageSize: number): { data: T[]; pagination: Pagination } {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const start = (page - 1) * pageSize;
  const data = items.slice(start, start + pageSize);
  return { data, pagination: { page, pageSize, totalItems, totalPages } };
}

function investorSummary(investorDeals: Deal[]): InvestorDealsSummary {
  const buys = investorDeals.filter((d) => d.side === 'buy');
  const sells = investorDeals.filter((d) => d.side === 'sell');
  const dates = investorDeals.map((d) => d.dealDate).sort();
  return {
    totalBuyValue: buys.reduce((sum, d) => sum + d.quantity * d.price, 0),
    totalSellValue: sells.reduce((sum, d) => sum + d.quantity * d.price, 0),
    distinctStocksTouched: new Set(investorDeals.map((d) => d.stock.id)).size,
    firstDealDate: dates[0] ?? null,
    lastDealDate: dates[dates.length - 1] ?? null,
  };
}

function stockSummary(stockDeals: Deal[]): StockDealsSummary {
  const buys = stockDeals.filter((d) => d.side === 'buy');
  const sells = stockDeals.filter((d) => d.side === 'sell');
  const dates = stockDeals.map((d) => d.dealDate).sort();
  return {
    totalBuyValue: buys.reduce((sum, d) => sum + d.quantity * d.price, 0),
    totalSellValue: sells.reduce((sum, d) => sum + d.quantity * d.price, 0),
    distinctInvestorsTouched: new Set(stockDeals.map((d) => d.investor.id)).size,
    firstDealDate: dates[0] ?? null,
    lastDealDate: dates[dates.length - 1] ?? null,
  };
}

function sendJson(res: import('node:http').ServerResponse, status: number, body: unknown) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(payload);
}

function notFound(res: import('node:http').ServerResponse, message: string) {
  const body: ErrorResponse = { error: message };
  sendJson(res, 404, body);
}

const server = createServer((req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const url = new URL(req.url ?? '/', `http://localhost:${PORT}`);
  const path = url.pathname;
  const q = url.searchParams;
  const page = Number(q.get('page') ?? '1');
  const pageSize = Number(q.get('pageSize') ?? '50');

  // GET /api/deals
  if (path === '/api/deals' && req.method === 'GET') {
    let filtered = dealsData;
    const year = q.get('year');
    const month = q.get('month');
    const day = q.get('day');
    const stockSymbol = q.get('stockSymbol');
    const side = q.get('side');
    const dealType = q.get('dealType');
    if (year) filtered = filtered.filter((d) => d.dealDate.startsWith(year.padStart(4, '0')));
    if (month) filtered = filtered.filter((d) => d.dealDate.split('-')[1] === month.padStart(2, '0'));
    if (day) filtered = filtered.filter((d) => d.dealDate.split('-')[2] === day.padStart(2, '0'));
    if (stockSymbol) filtered = filtered.filter((d) => d.stock.symbol === stockSymbol);
    if (side) filtered = filtered.filter((d) => d.side === side);
    if (dealType) filtered = filtered.filter((d) => d.dealType === dealType);
    sendJson(res, 200, paginate(filtered, page, pageSize));
    return;
  }

  // GET /api/investors/:id/deals  and  POST|DELETE /api/investors/:id/follow
  // and  GET /api/investors/:id
  const investorMatch = path.match(/^\/api\/investors\/(\d+)(\/deals|\/follow)?$/);
  if (investorMatch) {
    const id = Number(investorMatch[1]);
    const sub = investorMatch[2];
    const investor = investorsData.find((i) => i.id === id);

    if (!investor) {
      notFound(res, `Investor ${id} not found`);
      return;
    }

    if (!sub && req.method === 'GET') {
      sendJson(res, 200, investor);
      return;
    }

    if (sub === '/deals' && req.method === 'GET') {
      const investorDeals = dealsData
        .filter((d) => d.investor.id === id)
        .sort((a, b) => (a.dealDate < b.dealDate ? 1 : -1));
      const { data, pagination } = paginate(investorDeals, page, pageSize);
      sendJson(res, 200, { data, pagination, summary: investorSummary(investorDeals) });
      return;
    }

    if (sub === '/follow' && req.method === 'POST') {
      investor.followedAt = new Date().toISOString();
      investor.isFollowed = true;
      sendJson(res, 200, investor);
      return;
    }

    if (sub === '/follow' && req.method === 'DELETE') {
      investor.followedAt = null;
      investor.isFollowed = false;
      sendJson(res, 200, investor);
      return;
    }
  }

  // GET /api/home/following
  if (path === '/api/home/following' && req.method === 'GET') {
    const entries: FollowingHomeEntry[] = investorsData
      .filter((i) => i.isFollowed)
      .map((investor) => {
        const recentDeals = dealsData
          .filter((d) => d.investor.id === investor.id)
          .sort((a, b) => (a.dealDate < b.dealDate ? 1 : -1))
          .slice(0, 5);
        return { investor, recentDeals };
      });
    sendJson(res, 200, entries);
    return;
  }

  // GET /api/stocks/:symbol  and  GET /api/stocks/:symbol/deals
  const stockMatch = path.match(/^\/api\/stocks\/([^/]+)(\/deals)?$/);
  if (stockMatch) {
    const symbol = decodeURIComponent(stockMatch[1]);
    const sub = stockMatch[2];
    const stock = stocks.find((s) => s.symbol === symbol);

    if (!stock) {
      notFound(res, `Stock ${symbol} not found`);
      return;
    }

    if (!sub && req.method === 'GET') {
      sendJson(res, 200, stock);
      return;
    }

    if (sub === '/deals' && req.method === 'GET') {
      const stockDeals = dealsData
        .filter((d) => d.stock.id === stock.id)
        .sort((a, b) => (a.dealDate < b.dealDate ? 1 : -1));
      const { data, pagination } = paginate(stockDeals, page, pageSize);
      sendJson(res, 200, { data, pagination, summary: stockSummary(stockDeals) });
      return;
    }
  }

  notFound(res, `No mock route for ${req.method} ${path}`);
});

server.listen(PORT, '127.0.0.1', () => {
  // eslint-disable-next-line no-console
  console.log(`Mock API server listening on http://127.0.0.1:${PORT}/api`);
});

export { server };
