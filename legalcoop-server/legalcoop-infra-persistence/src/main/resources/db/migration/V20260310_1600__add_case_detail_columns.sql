-- V20260310_1600: Add columns for case detail and clue list
-- Per docs/12-database-design-specification.md and user requirements

-- cases: add risk_level, client_name, manager_lawyer_id, filing_court, status
ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS risk_level       varchar(16)  DEFAULT 'NORMAL',
  ADD COLUMN IF NOT EXISTS client_name      varchar(256),
  ADD COLUMN IF NOT EXISTS manager_lawyer_id varchar(40),
  ADD COLUMN IF NOT EXISTS filing_court     varchar(256),
  ADD COLUMN IF NOT EXISTS status           varchar(32)  NOT NULL DEFAULT 'ACTIVE';

-- asset_clues: add amount, discovered_at
ALTER TABLE tenant_app.asset_clues
  ADD COLUMN IF NOT EXISTS amount        numeric(18,2),
  ADD COLUMN IF NOT EXISTS discovered_at timestamptz;

-- Update existing seed case CASE-DEMO-001 with new fields
UPDATE tenant_app.cases SET
  risk_level = 'HIGH',
  client_name = '上海某科技有限公司',
  manager_lawyer_id = 'U-1001',
  filing_court = '上海市黄浦区人民法院',
  status = 'ACTIVE'
WHERE id = 'CASE-DEMO-001';

-- Update existing seed case CASE-OTHER-001 with new fields
UPDATE tenant_app.cases SET
  risk_level = 'NORMAL',
  client_name = '深圳某投资有限公司',
  manager_lawyer_id = 'U-2001',
  filing_court = '深圳市南山区人民法院',
  status = 'ACTIVE'
WHERE id = 'CASE-OTHER-001';

-- Update existing clues with new fields
UPDATE tenant_app.asset_clues SET
  amount = 350000.00,
  discovered_at = '2026-02-15T10:00:00+08:00'
WHERE id = 'CLUE-001';
