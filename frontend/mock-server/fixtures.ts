/**
 * Hand-authored fixture dataset for the contract-conformant mock server.
 *
 * Every object literal here is checked by TypeScript against the schema
 * types generated from docs/contracts/openapi.yaml (src/api/schema.ts) —
 * NOT hand-declared duplicate interfaces. If the OpenAPI contract changes
 * shape, this file fails to compile until it's updated to match.
 *
 * Values are deliberately simple/round numbers so expected query results
 * (pagination counts, summary sums) can be verified by hand — same spirit
 * as EXECUTION_PLAN.md R3 (fixture-driven, human-verifiable test data).
 */
import type { components } from '../src/api/schema.js';

type Stock = components['schemas']['Stock'];
type Investor = components['schemas']['Investor'];
type Deal = components['schemas']['Deal'];

export const stocks: Stock[] = [
  {
    id: 1,
    symbol: 'RELIANCE',
    securityName: 'Reliance Industries Limited',
    firstSeenDate: '2020-01-15',
    createdAt: '2020-01-15T00:00:00.000Z',
    updatedAt: '2020-01-15T00:00:00.000Z',
  },
  {
    id: 2,
    symbol: 'TATASTEEL',
    securityName: 'Tata Steel Limited',
    firstSeenDate: '2019-06-01',
    createdAt: '2019-06-01T00:00:00.000Z',
    updatedAt: '2019-06-01T00:00:00.000Z',
  },
  {
    id: 3,
    symbol: 'INFY',
    securityName: 'Infosys Limited',
    firstSeenDate: '2018-03-10',
    createdAt: '2018-03-10T00:00:00.000Z',
    updatedAt: '2018-03-10T00:00:00.000Z',
  },
];

export const investors: Investor[] = [
  {
    id: 1,
    normalizedName: 'RAKESH JHUNJHUNWALA',
    rawName: 'Rakesh Jhunjhunwala',
    classification: 'individual',
    classificationMethod: 'keyword',
    classificationConfidence: null,
    followedAt: '2026-01-01T00:00:00.000Z',
    isFollowed: true,
    createdAt: '2018-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 2,
    normalizedName: 'RADHAKISHAN DAMANI',
    rawName: 'Radhakishan Damani',
    classification: 'individual',
    classificationMethod: 'keyword',
    classificationConfidence: null,
    followedAt: '2026-01-05T00:00:00.000Z',
    isFollowed: true,
    createdAt: '2018-01-01T00:00:00.000Z',
    updatedAt: '2026-01-05T00:00:00.000Z',
  },
  {
    id: 3,
    normalizedName: 'ABC CAPITAL LTD',
    rawName: 'ABC Capital Ltd',
    classification: 'institutional',
    classificationMethod: 'keyword',
    classificationConfidence: null,
    followedAt: null,
    isFollowed: false,
    createdAt: '2018-01-01T00:00:00.000Z',
    updatedAt: '2018-01-01T00:00:00.000Z',
  },
  {
    id: 4,
    normalizedName: 'SURESH KUMAR HUF',
    rawName: 'Suresh Kumar HUF',
    classification: 'huf',
    classificationMethod: 'keyword',
    classificationConfidence: null,
    followedAt: null,
    isFollowed: false,
    createdAt: '2018-01-01T00:00:00.000Z',
    updatedAt: '2018-01-01T00:00:00.000Z',
  },
];

function investorRef(id: number): Deal['investor'] {
  const inv = investors.find((i) => i.id === id)!;
  return {
    id: inv.id,
    normalizedName: inv.normalizedName,
    rawName: inv.rawName,
    classification: inv.classification,
  };
}

function stockRef(id: number): Deal['stock'] {
  const s = stocks.find((s) => s.id === id)!;
  return { id: s.id, symbol: s.symbol, securityName: s.securityName };
}

// 12 hand-authored deals: round quantities/prices so summary sums are easy
// to verify by hand (see mock-server/README notes in server.ts header).
export const deals: Deal[] = [
  { id: 1, dealDate: '2026-01-02', stock: stockRef(1), investor: investorRef(1), dealType: 'bulk', side: 'buy', quantity: 1000, price: 100, remarks: null, createdAt: '2026-01-02T10:00:00.000Z' },
  { id: 2, dealDate: '2026-01-05', stock: stockRef(1), investor: investorRef(1), dealType: 'bulk', side: 'sell', quantity: 500, price: 110, remarks: null, createdAt: '2026-01-05T10:00:00.000Z' },
  { id: 3, dealDate: '2026-01-10', stock: stockRef(2), investor: investorRef(1), dealType: 'block', side: 'buy', quantity: 2000, price: 50, remarks: 'Q4 accumulation', createdAt: '2026-01-10T10:00:00.000Z' },
  { id: 4, dealDate: '2026-01-15', stock: stockRef(3), investor: investorRef(2), dealType: 'bulk', side: 'buy', quantity: 3000, price: 20, remarks: null, createdAt: '2026-01-15T10:00:00.000Z' },
  { id: 5, dealDate: '2026-01-20', stock: stockRef(1), investor: investorRef(2), dealType: 'block', side: 'sell', quantity: 1000, price: 120, remarks: null, createdAt: '2026-01-20T10:00:00.000Z' },
  { id: 6, dealDate: '2026-02-01', stock: stockRef(2), investor: investorRef(2), dealType: 'bulk', side: 'buy', quantity: 500, price: 55, remarks: null, createdAt: '2026-02-01T10:00:00.000Z' },
  { id: 7, dealDate: '2026-02-05', stock: stockRef(1), investor: investorRef(3), dealType: 'bulk', side: 'buy', quantity: 10000, price: 100, remarks: null, createdAt: '2026-02-05T10:00:00.000Z' },
  { id: 8, dealDate: '2026-02-10', stock: stockRef(3), investor: investorRef(1), dealType: 'block', side: 'buy', quantity: 1500, price: 22, remarks: null, createdAt: '2026-02-10T10:00:00.000Z' },
  { id: 9, dealDate: '2026-02-15', stock: stockRef(2), investor: investorRef(4), dealType: 'bulk', side: 'sell', quantity: 800, price: 52, remarks: null, createdAt: '2026-02-15T10:00:00.000Z' },
  { id: 10, dealDate: '2026-03-01', stock: stockRef(1), investor: investorRef(1), dealType: 'bulk', side: 'buy', quantity: 750, price: 105, remarks: null, createdAt: '2026-03-01T10:00:00.000Z' },
  { id: 11, dealDate: '2026-03-05', stock: stockRef(3), investor: investorRef(2), dealType: 'block', side: 'sell', quantity: 2000, price: 25, remarks: null, createdAt: '2026-03-05T10:00:00.000Z' },
  { id: 12, dealDate: '2026-03-10', stock: stockRef(2), investor: investorRef(1), dealType: 'bulk', side: 'buy', quantity: 1200, price: 51, remarks: null, createdAt: '2026-03-10T10:00:00.000Z' },
];
