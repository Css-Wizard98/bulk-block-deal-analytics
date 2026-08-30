// Maps raw DB rows (snake_case, as returned by pg with the type parsers
// installed in src/db.ts) onto the camelCase JSON shapes locked in
// docs/contracts/openapi.yaml.

export interface StockRow {
  id: number;
  symbol: string;
  security_name: string;
  first_seen_date: string;
  created_at: Date;
  updated_at: Date;
}

export interface InvestorRow {
  id: number;
  normalized_name: string;
  raw_name: string;
  classification: string;
  classification_method: string;
  classification_confidence: number | null;
  followed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface DealRow {
  id: number;
  deal_date: string;
  deal_type: string;
  side: string;
  quantity: number;
  price: number;
  remarks: string | null;
  created_at: Date;
  stock_id: number;
  stock_symbol: string;
  stock_security_name: string;
  investor_id: number;
  investor_normalized_name: string;
  investor_raw_name: string;
  investor_classification: string;
}

export function mapStock(row: StockRow) {
  return {
    id: row.id,
    symbol: row.symbol,
    securityName: row.security_name,
    firstSeenDate: row.first_seen_date,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export function mapInvestor(row: InvestorRow) {
  return {
    id: row.id,
    normalizedName: row.normalized_name,
    rawName: row.raw_name,
    classification: row.classification,
    classificationMethod: row.classification_method,
    classificationConfidence: row.classification_confidence,
    followedAt: row.followed_at ? row.followed_at.toISOString() : null,
    isFollowed: row.followed_at !== null,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export function mapDeal(row: DealRow) {
  return {
    id: row.id,
    dealDate: row.deal_date,
    stock: {
      id: row.stock_id,
      symbol: row.stock_symbol,
      securityName: row.stock_security_name,
    },
    investor: {
      id: row.investor_id,
      normalizedName: row.investor_normalized_name,
      rawName: row.investor_raw_name,
      classification: row.investor_classification,
    },
    dealType: row.deal_type,
    side: row.side,
    quantity: row.quantity,
    price: row.price,
    remarks: row.remarks,
    createdAt: row.created_at.toISOString(),
  };
}

// Deal SELECT list shared by every query that returns Deal rows (deals
// list, investor deals, stock deals, home/following recent deals), so the
// column aliases stay in sync with DealRow above in exactly one place.
export const DEAL_SELECT_COLUMNS = `
  d.id AS id,
  d.deal_date AS deal_date,
  d.deal_type AS deal_type,
  d.side AS side,
  d.quantity AS quantity,
  d.price AS price,
  d.remarks AS remarks,
  d.created_at AS created_at,
  s.id AS stock_id,
  s.symbol AS stock_symbol,
  s.security_name AS stock_security_name,
  i.id AS investor_id,
  i.normalized_name AS investor_normalized_name,
  i.raw_name AS investor_raw_name,
  i.classification AS investor_classification
`;

export const DEAL_FROM_JOIN = `
  FROM deals d
  JOIN stocks s ON s.id = d.stock_id
  JOIN investors i ON i.id = d.investor_id
`;
