-- ═══════════════════════════════════════════════════════════════
-- V033: 确保 case_tasks 表存在并包含所需列
-- 原定义在 Java Flyway 迁移 V20260310_2800 中
-- 这里用 IF NOT EXISTS 保证 Node 部署路径也能用
-- ═══════════════════════════════════════════════════════════════

-- 1. 创建表（如不存在）
CREATE TABLE IF NOT EXISTS tenant_app.case_tasks (
    id              VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
    tenant_id       VARCHAR(40) NOT NULL,
    case_id         VARCHAR(40) NOT NULL,
    title           VARCHAR(256) NOT NULL,
    task_type       VARCHAR(64) NOT NULL,
    status          VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    priority        VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
    assignee_id     VARCHAR(40),
    assignee_name   VARCHAR(128),
    due_at          TIMESTAMPTZ,
    related_type    VARCHAR(40),
    related_id      VARCHAR(40),
    note            TEXT,
    source          VARCHAR(256),
    needs_review    BOOLEAN NOT NULL DEFAULT false,
    reviewer_id     VARCHAR(40),
    reviewer_name   VARCHAR(128),
    assigned_at     TIMESTAMPTZ,
    started_at      TIMESTAMPTZ,
    submitted_at    TIMESTAMPTZ,
    completed_at    TIMESTAMPTZ,
    result_summary  TEXT,
    review_note     TEXT,
    created_by      VARCHAR(40),
    created_by_name VARCHAR(128),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. 补齐可能缺失的列（兼容已存在的表）
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS source VARCHAR(256);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS s: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS created_by_name VARCHAR(128);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS c: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS needs_review BOOLEAN NOT NULL DEFAULT false;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS n: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS reviewer_id VARCHAR(40);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS r: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS reviewer_name VARCHAR(128);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS r: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMPTZ;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS a: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS s: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS s: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS c: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS result_summary TEXT;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS r: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS review_note TEXT;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS r: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS stage_code VARCHAR(64);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ADD COLUMN IF NOT EXISTS s: %', SQLERRM;
END $$;

-- 3. 索引（IF NOT EXISTS）
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_tasks_tenant_case ON tenant_app.case_tasks(tenant_id, case_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] CREATE INDEX IF NOT EXISTS idx_case_tasks_tenant_case ON ten: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_tasks_assignee ON tenant_app.case_tasks(tenant_id, assignee_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] CREATE INDEX IF NOT EXISTS idx_case_tasks_assignee ON tenant: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_tasks_task_type ON tenant_app.case_tasks(case_id, task_type);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] CREATE INDEX IF NOT EXISTS idx_case_tasks_task_type ON tenan: %', SQLERRM;
END $$;

-- 4. RLS
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks ENABLE ROW LEVEL SECURITY;: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_tasks FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V033__ensure_case_tasks_table.sql] ALTER TABLE tenant_app.case_tasks FORCE ROW LEVEL SECURITY;: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'case_tasks' AND policyname = 'p_case_tasks_tenant_isolation'
  ) THEN
    CREATE POLICY p_case_tasks_tenant_isolation ON tenant_app.case_tasks
      USING (tenant_id = current_setting('app.current_tenant', true));
  END IF;
END
$$;
