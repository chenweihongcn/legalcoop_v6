-- V075: 客户门户协作动态同步
-- P1-D: 让委托人看到律师确实在推进

-- 1. case_collaborations 新增 client_visible + client_summary
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_collaborations' AND column_name='client_visible')
  THEN
    ALTER TABLE tenant_app.case_collaborations ADD COLUMN client_visible BOOLEAN NOT NULL DEFAULT FALSE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_collaborations' AND column_name='client_summary')
  THEN
    ALTER TABLE tenant_app.case_collaborations ADD COLUMN client_summary TEXT;
  END IF;
END $$;

-- 2. 索引：快速查询可见协作
CREATE INDEX IF NOT EXISTS idx_collab_client_visible
  ON tenant_app.case_collaborations (tenant_id, case_id, client_visible)
  WHERE client_visible = TRUE;

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_collaborations TO legalcoop;
