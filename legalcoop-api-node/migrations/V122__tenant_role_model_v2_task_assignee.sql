-- V122: Tenant role model V2 - task assignee model
-- 目标：阶段任务责任模型由单一 owner_role_code 升级为 assignee_type + assignee_code
-- 说明：旧 owner_role_code 暂时保留，仅作为开发阶段的技术过渡字段，概念上已废止

BEGIN;

ALTER TABLE tenant_app.case_stage_task_template
  ADD COLUMN IF NOT EXISTS assignee_type VARCHAR(32),
  ADD COLUMN IF NOT EXISTS assignee_code VARCHAR(64),
  ADD COLUMN IF NOT EXISTS assignment_rule VARCHAR(32) NOT NULL DEFAULT 'AUTO';

ALTER TABLE tenant_app.case_stage_task
  ADD COLUMN IF NOT EXISTS assignee_type VARCHAR(32),
  ADD COLUMN IF NOT EXISTS assignee_code VARCHAR(64),
  ADD COLUMN IF NOT EXISTS assignment_rule VARCHAR(32) NOT NULL DEFAULT 'AUTO';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ck_stage_task_template_assignee_type'
  ) THEN
    ALTER TABLE tenant_app.case_stage_task_template
      ADD CONSTRAINT ck_stage_task_template_assignee_type
      CHECK (assignee_type IS NULL OR assignee_type IN ('CASE_DUTY','TEAM_GOVERNANCE','CAPABILITY_TAG','SPECIFIC_USER','EXTERNAL_ROLE'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ck_stage_task_template_assignment_rule'
  ) THEN
    ALTER TABLE tenant_app.case_stage_task_template
      ADD CONSTRAINT ck_stage_task_template_assignment_rule
      CHECK (assignment_rule IN ('AUTO','MANUAL','APPROVAL_REQUIRED'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ck_case_stage_task_assignee_type_v2'
  ) THEN
    ALTER TABLE tenant_app.case_stage_task
      ADD CONSTRAINT ck_case_stage_task_assignee_type_v2
      CHECK (assignee_type IS NULL OR assignee_type IN ('CASE_DUTY','TEAM_GOVERNANCE','CAPABILITY_TAG','SPECIFIC_USER','EXTERNAL_ROLE'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'ck_case_stage_task_assignment_rule_v2'
  ) THEN
    ALTER TABLE tenant_app.case_stage_task
      ADD CONSTRAINT ck_case_stage_task_assignment_rule_v2
      CHECK (assignment_rule IN ('AUTO','MANUAL','APPROVAL_REQUIRED'));
  END IF;
END $$;

UPDATE tenant_app.case_stage_task_template
SET assignee_type = CASE
      WHEN UPPER(COALESCE(owner_role_code, '')) = 'PARTNER' THEN 'TEAM_GOVERNANCE'
      ELSE 'CASE_DUTY'
    END,
    assignee_code = CASE UPPER(COALESCE(owner_role_code, ''))
      WHEN 'LEAD_LAWYER' THEN 'LEAD_LAWYER'
      WHEN 'EXECUTION_LAWYER' THEN 'HANDLING_LAWYER'
      WHEN 'ASSISTANT' THEN 'SUPPORT_COORDINATOR'
      WHEN 'CASE_MANAGER' THEN 'SUPPORT_COORDINATOR'
      WHEN 'PARTNER' THEN 'PARTNER'
      ELSE COALESCE(assignee_code, 'SUPPORT_COORDINATOR')
    END
WHERE assignee_type IS NULL OR assignee_code IS NULL;

UPDATE tenant_app.case_stage_task
SET assignee_type = CASE
      WHEN owner_user_id IS NOT NULL AND BTRIM(owner_user_id) <> '' THEN 'SPECIFIC_USER'
      WHEN UPPER(COALESCE(owner_role_code, '')) = 'PARTNER' THEN 'TEAM_GOVERNANCE'
      ELSE 'CASE_DUTY'
    END,
    assignee_code = CASE
      WHEN owner_user_id IS NOT NULL AND BTRIM(owner_user_id) <> '' THEN owner_user_id
      WHEN UPPER(COALESCE(owner_role_code, '')) = 'LEAD_LAWYER' THEN 'LEAD_LAWYER'
      WHEN UPPER(COALESCE(owner_role_code, '')) = 'EXECUTION_LAWYER' THEN 'HANDLING_LAWYER'
      WHEN UPPER(COALESCE(owner_role_code, '')) IN ('ASSISTANT', 'CASE_MANAGER') THEN 'SUPPORT_COORDINATOR'
      WHEN UPPER(COALESCE(owner_role_code, '')) = 'PARTNER' THEN 'PARTNER'
      ELSE 'SUPPORT_COORDINATOR'
    END
WHERE assignee_type IS NULL OR assignee_code IS NULL;

CREATE INDEX IF NOT EXISTS idx_stage_task_template_assignee
  ON tenant_app.case_stage_task_template (tenant_id, assignee_type, assignee_code, enabled, sort_no);

CREATE INDEX IF NOT EXISTS idx_case_stage_task_assignee
  ON tenant_app.case_stage_task (tenant_id, case_id, assignee_type, assignee_code, task_status);

COMMENT ON COLUMN tenant_app.case_stage_task_template.owner_role_code IS 'DEPRECATED after V122: use assignee_type + assignee_code';
COMMENT ON COLUMN tenant_app.case_stage_task.owner_role_code IS 'DEPRECATED after V122: use assignee_type + assignee_code';
COMMENT ON COLUMN tenant_app.case_stage_task_template.assignee_type IS 'CASE_DUTY / TEAM_GOVERNANCE / CAPABILITY_TAG / SPECIFIC_USER / EXTERNAL_ROLE';
COMMENT ON COLUMN tenant_app.case_stage_task.assignee_type IS 'CASE_DUTY / TEAM_GOVERNANCE / CAPABILITY_TAG / SPECIFIC_USER / EXTERNAL_ROLE';

COMMIT;