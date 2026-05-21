-- V088: Node Tasks & Gate Control (§10.2.2)
-- 1. Create task_comments table (missing, backend currently uses try/catch fallback)
-- 2. Add proceeding_id + node_instance_id to case_tasks for node linkage
-- 3. Add gate_type to proceeding_node_instances for gate control

-- ═══ 1. task_comments ═══
CREATE TABLE IF NOT EXISTS tenant_app.task_comments (
  id           VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
  tenant_id    VARCHAR(40) NOT NULL,
  task_id      VARCHAR(40) NOT NULL,
  author_id    VARCHAR(40),
  author_name  VARCHAR(128),
  content      TEXT NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_comments_task ON tenant_app.task_comments(task_id);

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE policyname = 'task_comments_tenant_rls' AND tablename = 'task_comments'
  ) THEN
    ALTER TABLE tenant_app.task_comments ENABLE ROW LEVEL SECURITY;
    CREATE POLICY task_comments_tenant_rls ON tenant_app.task_comments
      USING ((tenant_id::text = current_setting('app.current_tenant', true))
             OR (current_setting('app.platform_bypass', true) = 'true'));
  END IF;
END $$;

-- ═══ 2. Extend case_tasks: proceeding_id + node_instance_id ═══
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_tasks' AND column_name='proceeding_id'
  ) THEN
    ALTER TABLE tenant_app.case_tasks ADD COLUMN proceeding_id VARCHAR(40);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_tasks' AND column_name='node_instance_id'
  ) THEN
    ALTER TABLE tenant_app.case_tasks ADD COLUMN node_instance_id VARCHAR(40);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_case_tasks_proceeding ON tenant_app.case_tasks(proceeding_id);
CREATE INDEX IF NOT EXISTS idx_case_tasks_node ON tenant_app.case_tasks(node_instance_id);

-- ═══ 3. gate_type on proceeding_node_instances ═══
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='proceeding_node_instances' AND column_name='gate_type'
  ) THEN
    ALTER TABLE tenant_app.proceeding_node_instances
      ADD COLUMN gate_type VARCHAR(16) NOT NULL DEFAULT 'NONE';
    COMMENT ON COLUMN tenant_app.proceeding_node_instances.gate_type
      IS 'NONE=no gate, SOFT=warn if tasks incomplete, HARD=block advance if tasks incomplete';
  END IF;
END $$;
