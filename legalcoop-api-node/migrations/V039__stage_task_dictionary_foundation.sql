-- ═══════════════════════════════════════════════════════════════
-- V039: 阶段字段/事项模板字典化基础设施
-- 目标：所有可配置规则进入字典体系，事项实例由字典生成
-- ═══════════════════════════════════════════════════════════════

-- 1) 阶段业务字段 Schema 字典
CREATE TABLE IF NOT EXISTS tenant_app.stage_field_schema_dict (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  main_status_code VARCHAR(64) NOT NULL,
  schema_version INT NOT NULL DEFAULT 1,
  field_schema_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  built_in BOOLEAN NOT NULL DEFAULT FALSE,
  created_by VARCHAR(64),
  updated_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_stage_field_schema_version CHECK (schema_version >= 1),
  CONSTRAINT uk_stage_field_schema_tenant_status_ver UNIQUE (tenant_id, main_status_code, schema_version)
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_stage_field_schema_tenant_status  
    ON tenant_app.stage_field_schema_dict (tenant_id, main_status_code, enabled, schema_version DESC);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] CREATE INDEX IF NOT EXISTS idx_stage_field_schema_tenant_sta: %', SQLERRM;
END $$;

-- 2) 阶段事项模板字典
CREATE TABLE IF NOT EXISTS tenant_app.case_stage_task_template (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  main_status_code VARCHAR(64) NOT NULL,
  task_code VARCHAR(64) NOT NULL,
  task_name VARCHAR(128) NOT NULL,
  task_type VARCHAR(64) NOT NULL,
  task_category VARCHAR(64) NOT NULL,
  required_flag BOOLEAN NOT NULL DEFAULT FALSE,
  sort_no INT NOT NULL DEFAULT 0,
  owner_role_code VARCHAR(64) NOT NULL,
  default_due_days INT,
  field_schema_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  built_in BOOLEAN NOT NULL DEFAULT FALSE,
  created_by VARCHAR(64),
  updated_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_stage_task_template_due_days CHECK (default_due_days IS NULL OR default_due_days >= 1),
  CONSTRAINT uk_stage_task_template_tenant_status_code UNIQUE (tenant_id, main_status_code, task_code)
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_stage_task_template_tenant_status_sort  
    ON tenant_app.case_stage_task_template (tenant_id, main_status_code, enabled, sort_no, task_code);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] CREATE INDEX IF NOT EXISTS idx_stage_task_template_tenant_st: %', SQLERRM;
END $$;

-- 3) 案件阶段事项实例（运行时数据，来源于字典模板）
CREATE TABLE IF NOT EXISTS tenant_app.case_stage_task (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  case_id VARCHAR(64) NOT NULL,
  main_status_code VARCHAR(64) NOT NULL,
  task_code VARCHAR(64) NOT NULL,
  task_name VARCHAR(128) NOT NULL,
  task_type VARCHAR(64) NOT NULL,
  task_category VARCHAR(64) NOT NULL,
  task_status VARCHAR(32) NOT NULL DEFAULT 'NOT_STARTED',
  owner_role_code VARCHAR(64),
  owner_user_id VARCHAR(64),
  assist_user_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  plan_start_date DATE,
  plan_due_date DATE,
  actual_start_date DATE,
  actual_finish_date DATE,
  completion_result VARCHAR(128),
  completion_note TEXT,
  next_action TEXT,
  attachment_count INT NOT NULL DEFAULT 0,
  doc_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  reminder_rule JSONB,
  ext_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by VARCHAR(64),
  updated_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_case_stage_task_status CHECK (task_status IN ('NOT_STARTED','IN_PROGRESS','COMPLETED','CANCELLED','SKIPPED')),
  CONSTRAINT uk_case_stage_task_tenant_case_status_code UNIQUE (tenant_id, case_id, main_status_code, task_code)
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_stage_task_tenant_case_status  
    ON tenant_app.case_stage_task (tenant_id, case_id, task_status, main_status_code);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] CREATE INDEX IF NOT EXISTS idx_case_stage_task_tenant_case_s: %', SQLERRM;
END $$;

-- 4) 主状态流转规则字典
CREATE TABLE IF NOT EXISTS tenant_app.case_stage_transition_rule (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  from_main_status_code VARCHAR(64) NOT NULL,
  to_main_status_code VARCHAR(64) NOT NULL,
  block_mode VARCHAR(16) NOT NULL DEFAULT 'NONE',
  required_task_codes JSONB NOT NULL DEFAULT '[]'::jsonb,
  required_field_rules JSONB NOT NULL DEFAULT '[]'::jsonb,
  message_template TEXT,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  built_in BOOLEAN NOT NULL DEFAULT FALSE,
  created_by VARCHAR(64),
  updated_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_transition_block_mode CHECK (block_mode IN ('NONE','SOFT','HARD')),
  CONSTRAINT uk_transition_rule_tenant_from_to UNIQUE (tenant_id, from_main_status_code, to_main_status_code)
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_transition_rule_tenant_from_to  
    ON tenant_app.case_stage_transition_rule (tenant_id, from_main_status_code, to_main_status_code, enabled);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] CREATE INDEX IF NOT EXISTS idx_transition_rule_tenant_from_t: %', SQLERRM;
END $$;

-- 5) 字典导入批次审计
CREATE TABLE IF NOT EXISTS tenant_app.dict_import_batch (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  import_mode VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL,
  payload_hash VARCHAR(128),
  payload_meta JSONB,
  summary_json JSONB,
  error_report JSONB,
  operator_id VARCHAR(64),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_dict_import_batch_tenant_started  
    ON tenant_app.dict_import_batch (tenant_id, started_at DESC);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] CREATE INDEX IF NOT EXISTS idx_dict_import_batch_tenant_star: %', SQLERRM;
END $$;

-- 6) 统一 updated_at 触发器
CREATE OR REPLACE FUNCTION tenant_app.trg_touch_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_stage_field_schema_touch ON tenant_app.stage_field_schema_dict;
CREATE TRIGGER trg_stage_field_schema_touch
BEFORE UPDATE ON tenant_app.stage_field_schema_dict
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

DROP TRIGGER IF EXISTS trg_stage_task_template_touch ON tenant_app.case_stage_task_template;
CREATE TRIGGER trg_stage_task_template_touch
BEFORE UPDATE ON tenant_app.case_stage_task_template
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

DROP TRIGGER IF EXISTS trg_case_stage_task_touch ON tenant_app.case_stage_task;
CREATE TRIGGER trg_case_stage_task_touch
BEFORE UPDATE ON tenant_app.case_stage_task
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

DROP TRIGGER IF EXISTS trg_transition_rule_touch ON tenant_app.case_stage_transition_rule;
CREATE TRIGGER trg_transition_rule_touch
BEFORE UPDATE ON tenant_app.case_stage_transition_rule
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_touch_updated_at();

-- 7) RLS
DO $$
BEGIN
  ALTER TABLE tenant_app.stage_field_schema_dict ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] ALTER TABLE tenant_app.stage_field_schema_dict ENABLE ROW LE: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.stage_field_schema_dict FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] ALTER TABLE tenant_app.stage_field_schema_dict FORCE ROW LEV: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_stage_task_template ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] ALTER TABLE tenant_app.case_stage_task_template ENABLE ROW L: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_stage_task_template FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] ALTER TABLE tenant_app.case_stage_task_template FORCE ROW LE: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_stage_task ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] ALTER TABLE tenant_app.case_stage_task ENABLE ROW LEVEL SECU: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_stage_task FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] ALTER TABLE tenant_app.case_stage_task FORCE ROW LEVEL SECUR: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_stage_transition_rule ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] ALTER TABLE tenant_app.case_stage_transition_rule ENABLE ROW: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_stage_transition_rule FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] ALTER TABLE tenant_app.case_stage_transition_rule FORCE ROW : %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.dict_import_batch ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] ALTER TABLE tenant_app.dict_import_batch ENABLE ROW LEVEL SE: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.dict_import_batch FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V039__stage_task_dictionary_foundation.sql] ALTER TABLE tenant_app.dict_import_batch FORCE ROW LEVEL SEC: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='stage_field_schema_dict' AND policyname='p_stage_field_schema_tenant_isolation') THEN
    CREATE POLICY p_stage_field_schema_tenant_isolation ON tenant_app.stage_field_schema_dict
      USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'))
      WITH CHECK ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='case_stage_task_template' AND policyname='p_case_stage_task_template_tenant_isolation') THEN
    CREATE POLICY p_case_stage_task_template_tenant_isolation ON tenant_app.case_stage_task_template
      USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'))
      WITH CHECK ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='case_stage_task' AND policyname='p_case_stage_task_tenant_isolation') THEN
    CREATE POLICY p_case_stage_task_tenant_isolation ON tenant_app.case_stage_task
      USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'))
      WITH CHECK ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='case_stage_transition_rule' AND policyname='p_case_stage_transition_rule_tenant_isolation') THEN
    CREATE POLICY p_case_stage_transition_rule_tenant_isolation ON tenant_app.case_stage_transition_rule
      USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'))
      WITH CHECK ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename='dict_import_batch' AND policyname='p_dict_import_batch_tenant_isolation') THEN
    CREATE POLICY p_dict_import_batch_tenant_isolation ON tenant_app.dict_import_batch
      USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'))
      WITH CHECK ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));
  END IF;
END $$;

-- 8) 任务相关基础字典（写入 case_status_dict 统一管理）
WITH tenant_source AS (
  SELECT DISTINCT tenant_id FROM tenant_app.tenant_users WHERE tenant_id IS NOT NULL
  UNION
  SELECT DISTINCT tenant_id FROM tenant_app.cases WHERE tenant_id IS NOT NULL
), seed_items AS (
  SELECT * FROM (VALUES
    ('TASK_STATUS','NOT_STARTED','未开始','事项状态',NULL,10),
    ('TASK_STATUS','IN_PROGRESS','进行中','事项状态',NULL,20),
    ('TASK_STATUS','COMPLETED','已完成','事项状态',NULL,30),
    ('TASK_STATUS','CANCELLED','已取消','事项状态',NULL,40),
    ('TASK_STATUS','SKIPPED','已跳过','事项状态',NULL,50),

    ('TASK_TYPE','REVIEW','审查','事项类型',NULL,10),
    ('TASK_TYPE','PREPARE','准备','事项类型',NULL,20),
    ('TASK_TYPE','COMMUNICATION','沟通','事项类型',NULL,30),
    ('TASK_TYPE','SUBMISSION','提交','事项类型',NULL,40),
    ('TASK_TYPE','FOLLOW_UP','跟进','事项类型',NULL,50),
    ('TASK_TYPE','INVESTIGATION','调查','事项类型',NULL,60),
    ('TASK_TYPE','COURT_ACTION','法院动作','事项类型',NULL,70),
    ('TASK_TYPE','RISK_CONTROL','风控','事项类型',NULL,80),
    ('TASK_TYPE','ARCHIVE','归档','事项类型',NULL,90),
    ('TASK_TYPE','STRATEGY','策略','事项类型',NULL,100),

    ('TASK_OWNER_ROLE','LEAD_LAWYER','负责人律师','事项责任角色',NULL,10),
    ('TASK_OWNER_ROLE','EXECUTION_LAWYER','执行律师','事项责任角色',NULL,20),
    ('TASK_OWNER_ROLE','ASSISTANT','助理/法务助理','事项责任角色',NULL,30),
    ('TASK_OWNER_ROLE','CASE_MANAGER','案件管理员','事项责任角色',NULL,40),
    ('TASK_OWNER_ROLE','PARTNER','合伙人/主办律师','事项责任角色',NULL,50)
  ) AS t(dict_type, code, name, description, mapping_code, sort_order)
)
INSERT INTO tenant_app.case_status_dict (tenant_id, dict_type, code, name, description, mapping_code, sort_order, status, built_in)
SELECT ts.tenant_id, si.dict_type, si.code, si.name, si.description, si.mapping_code, si.sort_order, 'ENABLED', TRUE
FROM tenant_source ts
CROSS JOIN seed_items si
ON CONFLICT (tenant_id, dict_type, code) DO NOTHING;

-- 9) 权限
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.stage_field_schema_dict TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_stage_task_template TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_stage_task TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_stage_transition_rule TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.dict_import_batch TO legalcoop;
