-- V098: Create asset_relations table for asset-to-asset relationships in graph genesis map
-- Tracks: transfer, collateral, pledge, mortgage, derivative, commingled relationships between assets

CREATE TABLE IF NOT EXISTS tenant_app.asset_relations (
  id              VARCHAR(40) PRIMARY KEY,
  tenant_id       VARCHAR(40) NOT NULL,
  case_id         VARCHAR(40) NOT NULL,
  source_asset_id VARCHAR(40) NOT NULL,
  target_asset_id VARCHAR(40) NOT NULL,
  relation_type   VARCHAR(64) NOT NULL,        -- ASSET_TRANSFER / ASSET_COLLATERAL / ASSET_PLEDGE / ASSET_MORTGAGE / ASSET_DERIVATIVE / ASSET_COMMINGLED
  rights_type     VARCHAR(64),                 -- 权利类型（所有权/共有权/抵押权/质押权/留置权/租赁权/使用权/代持权等）
  happened_at     TIMESTAMPTZ,                 -- 发生时间
  expiry_at       TIMESTAMPTZ,                 -- 到期时间（查封冻结期限等）
  document_ref    VARCHAR(256),                -- 法律文书编号
  legal_basis     TEXT,                        -- 法律依据
  transfer_price  NUMERIC(20,4),               -- 流转对价
  transfer_currency VARCHAR(8) DEFAULT 'CNY',  -- 货币
  direction_type  VARCHAR(16) DEFAULT 'DIRECTED', -- DIRECTED / UNDIRECTED
  strength_code   VARCHAR(8) DEFAULT 'E1',     -- 强度
  is_verified     BOOLEAN DEFAULT FALSE,
  data_source     VARCHAR(128),                -- 数据来源标识
  source_type     VARCHAR(32) DEFAULT 'MANUAL',-- MANUAL / AUTO / IMPORT
  notes           TEXT,
  created_by      VARCHAR(40),
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT uq_asset_relation UNIQUE (tenant_id, case_id, source_asset_id, target_asset_id, relation_type)
);

-- RLS policy
ALTER TABLE tenant_app.asset_relations ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'asset_relations' AND schemaname = 'tenant_app' AND policyname = 'asset_relations_tenant_isolation'
  ) THEN
    CREATE POLICY asset_relations_tenant_isolation ON tenant_app.asset_relations
      USING (tenant_id = current_setting('app.current_tenant', true))
      WITH CHECK (tenant_id = current_setting('app.current_tenant', true));
  END IF;
END $$;

-- Platform bypass
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'asset_relations' AND schemaname = 'tenant_app' AND policyname = 'asset_relations_platform_bypass'
  ) THEN
    CREATE POLICY asset_relations_platform_bypass ON tenant_app.asset_relations
      FOR ALL TO legalcoop
      USING (current_setting('app.current_tenant', true) = '__platform__')
      WITH CHECK (current_setting('app.current_tenant', true) = '__platform__');
  END IF;
END $$;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_asset_relations_case ON tenant_app.asset_relations (tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_asset_relations_source ON tenant_app.asset_relations (source_asset_id);
CREATE INDEX IF NOT EXISTS idx_asset_relations_target ON tenant_app.asset_relations (target_asset_id);

COMMENT ON TABLE tenant_app.asset_relations IS '财产-财产关系表：流转/担保/衍生/混同等关联';
