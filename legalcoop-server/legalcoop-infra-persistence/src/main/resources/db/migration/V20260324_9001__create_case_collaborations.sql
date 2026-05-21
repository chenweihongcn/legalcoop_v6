BEGIN;

-- ════════════════════════════════════════════════════
-- V20260324_9000: 创建 case_collaborations 表
-- 协作跟进管理 — 法官对接 / 协助单位 / 当事人沟通
-- 含 RLS、FORCE RLS、索引
-- 对应 Node 侧 V016__create_case_collaborations.sql
-- ════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS tenant_app.case_collaborations (
  id            VARCHAR(32) PRIMARY KEY DEFAULT ('COL-' || upper(substr(md5(random()::text), 1, 8))),
  tenant_id     VARCHAR(64) NOT NULL,
  case_id       VARCHAR(64) NOT NULL,
  category      VARCHAR(16) NOT NULL CHECK (category IN ('JUDGE','AGENCY','PARTY')),
  type          VARCHAR(32),
  title         VARCHAR(256) NOT NULL,
  contact_name  VARCHAR(128),
  contact_org   VARCHAR(128),
  contact_phone VARCHAR(32),
  occurred_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  content       TEXT,
  result_status VARCHAR(16) NOT NULL DEFAULT 'COMPLETED'
                CHECK (result_status IN ('COMPLETED','FOLLOW_UP','IN_PROGRESS','REJECTED','PENDING')),
  result_note   TEXT,
  next_date     DATE,
  related_clue_id VARCHAR(64),
  detail_json   JSONB DEFAULT '{}',
  created_by    VARCHAR(64) NOT NULL DEFAULT 'system',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_case_collaborations_case
  ON tenant_app.case_collaborations (tenant_id, case_id);

CREATE INDEX IF NOT EXISTS idx_case_collaborations_category
  ON tenant_app.case_collaborations (tenant_id, case_id, category);

-- RLS
ALTER TABLE tenant_app.case_collaborations ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_collaborations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON tenant_app.case_collaborations;
CREATE POLICY tenant_isolation
  ON tenant_app.case_collaborations
  AS PERMISSIVE FOR ALL TO public
  USING (
    (tenant_id::text = current_setting('app.current_tenant', true))
    OR (current_setting('app.platform_bypass', true) = 'true')
  );

COMMIT;
