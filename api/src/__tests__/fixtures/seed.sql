-- Hand-authored fixture dataset for API integration/contract tests.
-- Applied to a fresh, just-migrated throwaway database (see
-- src/__tests__/setup.ts) so BIGSERIAL ids are deterministic:
--   stocks:    1=RELIANCE, 2=TCS, 3=INFY
--   investors: 1=RAKESH JHUNJHUNWALA, 2=VANGUARD GROUP INTERNATIONAL LTD,
--              3=SHARMA HUF, 4=RADHAKISHAN DAMANI
--   deals:     1..11, inserted in the order below
--
-- Expected-value hand-calculations for this fixture are written out in
-- full in the final report (deal-by-deal), not just asserted in code.

INSERT INTO stocks (symbol, security_name, first_seen_date) VALUES
  ('RELIANCE', 'Reliance Industries Limited', '2024-01-05'),
  ('TCS', 'Tata Consultancy Services Limited', '2024-01-10'),
  ('INFY', 'Infosys Limited', '2024-02-01');

INSERT INTO investors (normalized_name, raw_name, classification, classification_method, classification_confidence, followed_at) VALUES
  ('RAKESH JHUNJHUNWALA', 'Rakesh Jhunjhunwala', 'individual', 'keyword', NULL, NULL),
  ('VANGUARD GROUP INTERNATIONAL LTD', 'Vanguard Group International Ltd', 'institutional', 'keyword', NULL, NULL),
  ('SHARMA HUF', 'Sharma HUF', 'huf', 'keyword', NULL, NULL),
  ('RADHAKISHAN DAMANI', 'Radhakishan Damani', 'individual', 'keyword', NULL, '2024-02-15 10:00:00+00');

-- deals.id 1..11 in this exact order (fresh BIGSERIAL sequence).
INSERT INTO deals (deal_date, stock_id, investor_id, deal_type, side, quantity, price, remarks) VALUES
  ('2024-03-01', 1, 4, 'bulk',  'buy',  100000, 2500.00, NULL),              -- 1  RELIANCE / Damani
  ('2024-03-01', 2, 1, 'block', 'sell',  50000, 3800.50, NULL),              -- 2  TCS      / Jhunjhunwala
  ('2024-03-02', 1, 2, 'bulk',  'buy',  200000, 2510.00, NULL),              -- 3  RELIANCE / Vanguard
  ('2024-03-02', 3, 4, 'block', 'buy',   30000, 1500.00, NULL),              -- 4  INFY     / Damani
  ('2024-03-03', 1, 4, 'bulk',  'sell',  40000, 2530.25, NULL),              -- 5  RELIANCE / Damani
  ('2024-03-03', 2, 3, 'bulk',  'buy',   15000, 3810.00, NULL),              -- 6  TCS      / Sharma HUF
  ('2024-03-04', 3, 1, 'block', 'buy',   60000, 1495.75, NULL),              -- 7  INFY     / Jhunjhunwala
  ('2024-03-05', 1, 4, 'block', 'buy',   75000, 2545.00, NULL),              -- 8  RELIANCE / Damani
  ('2024-03-06', 2, 4, 'block', 'sell',  20000, 3825.00, 'Bulk deal window'), -- 9  TCS      / Damani
  ('2024-03-07', 3, 2, 'bulk',  'sell',  90000, 1510.00, NULL),              -- 10 INFY     / Vanguard
  ('2024-03-08', 2, 4, 'block', 'buy',   10000, 3830.00, NULL);              -- 11 TCS      / Damani
