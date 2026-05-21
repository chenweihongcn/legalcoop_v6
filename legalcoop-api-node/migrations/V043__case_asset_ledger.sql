-- V043: 案件财产台账增强
-- 1. 为 case_assets 增加案件台账执行状态、来源字段
-- 2. 为 asset_subject_links 增加 case_asset_id，支持已确认财产的共有权利人

BEGIN;

CREATE TABLE IF NOT EXISTS tenant_app.case_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  case_id VARCHAR(64) NOT NULL,
  subject_id VARCHAR(64),
  asset_name VARCHAR(500) NOT NULL,
  level1_code VARCHAR(100),
  level2_code VARCHAR(100),
  level3_code VARCHAR(100),
  ownership_status VARCHAR(50),
  control_status VARCHAR(50),
  clue_reliability VARCHAR(50),
  liquidity_level VARCHAR(50),
  disposal_priority VARCHAR(50),
  estimated_value NUMERIC(18,2),
  currency VARCHAR(16) DEFAULT 'CNY',
  source_channel VARCHAR(100),
  source_note TEXT,
  property_description TEXT,
  rights_basis TEXT,
  holder_name VARCHAR(200),
  holder_id_no VARCHAR(100),
  related_platform_name VARCHAR(200),
  related_account_identifier VARCHAR(200),
  detail_json JSONB DEFAULT '{}'::jsonb,
  status VARCHAR(20) DEFAULT 'ACTIVE',
  is_deleted BOOLEAN DEFAULT FALSE,
  created_by VARCHAR(64),
  updated_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant_app.asset_subject_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  case_id VARCHAR(64) NOT NULL,
  asset_clue_id UUID,
  subject_id VARCHAR(64) NOT NULL,
  ownership_type VARCHAR(40) NOT NULL DEFAULT 'OWN_REGISTERED',
  share_percentage NUMERIC(5,2),
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  note TEXT,
  created_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

DO $$
BEGIN
  ALTER TABLE tenant_app.case_assets  
    ADD COLUMN IF NOT EXISTS exec_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',  
    ADD COLUMN IF NOT EXISTS source_type VARCHAR(20) NOT NULL DEFAULT 'MANUAL',  
    ADD COLUMN IF NOT EXISTS source_clue_id VARCHAR(40),  
    ADD COLUMN IF NOT EXISTS data_source VARCHAR(200);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V043__case_asset_ledger.sql] ALTER TABLE tenant_app.case_assets: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.case_assets  
    ADD COLUMN IF NOT EXISTS detail_json JSONB DEFAULT '{}'::jsonb;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V043__case_asset_ledger.sql] ALTER TABLE tenant_app.case_assets: %', SQLERRM;
END $$;

UPDATE tenant_app.case_assets
SET detail_json = '{}'::jsonb
WHERE detail_json IS NULL;

DO $$
BEGIN
  ALTER TABLE tenant_app.case_assets  
    ALTER COLUMN detail_json SET DEFAULT '{}'::jsonb;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V043__case_asset_ledger.sql] ALTER TABLE tenant_app.case_assets: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ck_case_assets_exec_status'
  ) THEN
    ALTER TABLE tenant_app.case_assets
      ADD CONSTRAINT ck_case_assets_exec_status
      CHECK (exec_status IN ('PENDING', 'FROZEN', 'AUCTION', 'DISPOSED', 'RETURNED'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ck_case_assets_source_type'
  ) THEN
    ALTER TABLE tenant_app.case_assets
      ADD CONSTRAINT ck_case_assets_source_type
      CHECK (source_type IN ('MANUAL', 'FROM_CLUE'));
  END IF;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_assets_case_exec_status  
    ON tenant_app.case_assets (tenant_id, case_id, exec_status);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V043__case_asset_ledger.sql] CREATE INDEX IF NOT EXISTS idx_case_assets_case_exec_status: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_assets_source_clue  
    ON tenant_app.case_assets (tenant_id, source_clue_id)  
    WHERE source_clue_id IS NOT NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V043__case_asset_ledger.sql] CREATE INDEX IF NOT EXISTS idx_case_assets_source_clue: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.asset_subject_links  
    ADD COLUMN IF NOT EXISTS case_asset_id UUID;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V043__case_asset_ledger.sql] ALTER TABLE tenant_app.asset_subject_links: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.asset_subject_links  
    ALTER COLUMN asset_clue_id DROP NOT NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V043__case_asset_ledger.sql] ALTER TABLE tenant_app.asset_subject_links: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_asl_case_asset  
    ON tenant_app.asset_subject_links (case_asset_id)  
    WHERE case_asset_id IS NOT NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V043__case_asset_ledger.sql] CREATE INDEX IF NOT EXISTS idx_asl_case_asset: %', SQLERRM;
END $$;

COMMIT;