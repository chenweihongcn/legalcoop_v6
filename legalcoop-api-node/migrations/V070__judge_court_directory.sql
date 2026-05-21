BEGIN;

-- ════════════════════════════════════════════════════
-- V070: P0-B — 法院目录 + 法官目录 + 协作联系人关联
-- 消除重复输入，结构化实体数据为画像积累基础
-- ════════════════════════════════════════════════════

-- ── 1. 法院目录（平台级公共表，无 RLS） ──
CREATE TABLE IF NOT EXISTS platform_app.court_directory (
  court_id    VARCHAR(32) PRIMARY KEY DEFAULT ('CRT-' || upper(substr(md5(random()::text), 1, 8))),
  name        VARCHAR(256) NOT NULL,
  level       VARCHAR(32) CHECK (level IN ('SUPREME','HIGH','INTERMEDIATE','BASIC','SPECIAL')),
  province    VARCHAR(64),
  city        VARCHAR(64),
  district    VARCHAR(64),
  divisions   JSONB DEFAULT '[]',
  contact_info JSONB DEFAULT '{}',
  status      VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_court_directory_name ON platform_app.court_directory (name);
CREATE INDEX IF NOT EXISTS idx_court_directory_region ON platform_app.court_directory (province, city);

-- ── 2. 法官目录（租户级，RLS 隔离） ──
CREATE TABLE IF NOT EXISTS tenant_app.judge_directory (
  judge_id    VARCHAR(32) PRIMARY KEY DEFAULT ('JDG-' || upper(substr(md5(random()::text), 1, 8))),
  tenant_id   VARCHAR(64) NOT NULL,
  name        VARCHAR(128) NOT NULL,
  court_id    VARCHAR(32) REFERENCES platform_app.court_directory(court_id),
  court_name  VARCHAR(256),
  division    VARCHAR(128),
  title       VARCHAR(64),
  phone       VARCHAR(32),
  tags        JSONB DEFAULT '[]',
  note        TEXT,
  status      VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE','RETIRED')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_judge_directory_tenant ON tenant_app.judge_directory (tenant_id);
CREATE INDEX IF NOT EXISTS idx_judge_directory_name ON tenant_app.judge_directory (tenant_id, name);
CREATE INDEX IF NOT EXISTS idx_judge_directory_court ON tenant_app.judge_directory (tenant_id, court_id);

ALTER TABLE tenant_app.judge_directory ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.judge_directory FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON tenant_app.judge_directory;
CREATE POLICY tenant_isolation
  ON tenant_app.judge_directory
  AS PERMISSIVE FOR ALL TO public
  USING (
    (tenant_id::text = current_setting('app.current_tenant', true))
    OR (current_setting('app.platform_bypass', true) = 'true')
  );

-- ── 3. 协作记录新增关联列 ──
ALTER TABLE tenant_app.case_collaborations
  ADD COLUMN IF NOT EXISTS judge_id  VARCHAR(32),
  ADD COLUMN IF NOT EXISTS court_id  VARCHAR(32);

COMMIT;
