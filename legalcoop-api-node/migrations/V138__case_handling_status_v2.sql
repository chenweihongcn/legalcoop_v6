-- V138: Case handling status v2.
-- Storage states: STARTING, PROCESSING, PAUSED, HANDLING_TERMINATED, COMPLETED, ARCHIVED.
-- Display-only state STALLED is derived by the API and must not be stored in cases.lifecycle_status.

CREATE SCHEMA IF NOT EXISTS tenant_app;

-- Drop the previous lifecycle CHECK before remapping values.
DO $$
BEGIN
  IF to_regclass('tenant_app.cases') IS NOT NULL AND EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE table_schema = 'tenant_app'
      AND table_name = 'cases'
      AND constraint_name = 'chk_lifecycle_status'
  ) THEN
    ALTER TABLE tenant_app.cases DROP CONSTRAINT chk_lifecycle_status;
  END IF;
END $$;

-- Normalize persisted lifecycle status values to the v2 storage model.
DO $$
BEGIN
  IF to_regclass('tenant_app.cases') IS NOT NULL THEN
    ALTER TABLE tenant_app.cases
      ADD COLUMN IF NOT EXISTS lifecycle_status VARCHAR(64) DEFAULT 'STARTING';

    UPDATE tenant_app.cases
       SET lifecycle_status = CASE UPPER(COALESCE(lifecycle_status, ''))
         WHEN 'STARTING' THEN 'STARTING'
         WHEN 'INTAKE_REVIEWING' THEN 'STARTING'
         WHEN 'INTAKE_REVIEW' THEN 'STARTING'
         WHEN 'PENDING_SIGN_OR_ACCEPT' THEN 'STARTING'
         WHEN 'PROCESSING' THEN 'PROCESSING'
         WHEN 'IN_PROGRESS' THEN 'PROCESSING'
         WHEN 'PAUSED' THEN 'PAUSED'
         WHEN 'SUSPENDED' THEN 'PAUSED'
         WHEN 'HOLD' THEN 'PAUSED'
         WHEN 'HANDLING_TERMINATED' THEN 'HANDLING_TERMINATED'
         WHEN 'MANDATE_TERMINATED' THEN 'HANDLING_TERMINATED'
         WHEN 'TERMINATED_MANDATE' THEN 'HANDLING_TERMINATED'
         WHEN 'CANCELLED_MANDATE' THEN 'HANDLING_TERMINATED'
         WHEN 'COMPLETED' THEN 'COMPLETED'
         WHEN 'CLOSURE_PENDING_ARCHIVE' THEN 'COMPLETED'
         WHEN 'CLOSED' THEN 'COMPLETED'
         WHEN 'ARCHIVED' THEN 'ARCHIVED'
         ELSE 'PROCESSING'
       END;

    ALTER TABLE tenant_app.cases
      ALTER COLUMN lifecycle_status SET DEFAULT 'STARTING';
  END IF;
END $$;

-- Normalize lifecycle transition history when the table exists.
DO $$
BEGIN
  IF to_regclass('tenant_app.case_lifecycle_transitions') IS NOT NULL THEN
    UPDATE tenant_app.case_lifecycle_transitions
       SET from_status = CASE UPPER(COALESCE(from_status, ''))
             WHEN 'STARTING' THEN 'STARTING'
             WHEN 'INTAKE_REVIEWING' THEN 'STARTING'
             WHEN 'INTAKE_REVIEW' THEN 'STARTING'
             WHEN 'PENDING_SIGN_OR_ACCEPT' THEN 'STARTING'
             WHEN 'PROCESSING' THEN 'PROCESSING'
             WHEN 'IN_PROGRESS' THEN 'PROCESSING'
             WHEN 'PAUSED' THEN 'PAUSED'
             WHEN 'SUSPENDED' THEN 'PAUSED'
             WHEN 'HOLD' THEN 'PAUSED'
             WHEN 'HANDLING_TERMINATED' THEN 'HANDLING_TERMINATED'
             WHEN 'MANDATE_TERMINATED' THEN 'HANDLING_TERMINATED'
             WHEN 'TERMINATED_MANDATE' THEN 'HANDLING_TERMINATED'
             WHEN 'CANCELLED_MANDATE' THEN 'HANDLING_TERMINATED'
             WHEN 'COMPLETED' THEN 'COMPLETED'
             WHEN 'CLOSURE_PENDING_ARCHIVE' THEN 'COMPLETED'
             WHEN 'CLOSED' THEN 'COMPLETED'
             WHEN 'ARCHIVED' THEN 'ARCHIVED'
             ELSE 'PROCESSING'
           END,
           to_status = CASE UPPER(COALESCE(to_status, ''))
             WHEN 'STARTING' THEN 'STARTING'
             WHEN 'INTAKE_REVIEWING' THEN 'STARTING'
             WHEN 'INTAKE_REVIEW' THEN 'STARTING'
             WHEN 'PENDING_SIGN_OR_ACCEPT' THEN 'STARTING'
             WHEN 'PROCESSING' THEN 'PROCESSING'
             WHEN 'IN_PROGRESS' THEN 'PROCESSING'
             WHEN 'PAUSED' THEN 'PAUSED'
             WHEN 'SUSPENDED' THEN 'PAUSED'
             WHEN 'HOLD' THEN 'PAUSED'
             WHEN 'HANDLING_TERMINATED' THEN 'HANDLING_TERMINATED'
             WHEN 'MANDATE_TERMINATED' THEN 'HANDLING_TERMINATED'
             WHEN 'TERMINATED_MANDATE' THEN 'HANDLING_TERMINATED'
             WHEN 'CANCELLED_MANDATE' THEN 'HANDLING_TERMINATED'
             WHEN 'COMPLETED' THEN 'COMPLETED'
             WHEN 'CLOSURE_PENDING_ARCHIVE' THEN 'COMPLETED'
             WHEN 'CLOSED' THEN 'COMPLETED'
             WHEN 'ARCHIVED' THEN 'ARCHIVED'
             ELSE 'PROCESSING'
           END;
  END IF;
END $$;

-- Rebuild lifecycle_status CHECK with storage states only.
DO $$
BEGIN
  IF to_regclass('tenant_app.cases') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM information_schema.table_constraints
      WHERE table_schema = 'tenant_app'
        AND table_name = 'cases'
        AND constraint_name = 'chk_lifecycle_status'
    ) THEN
      ALTER TABLE tenant_app.cases DROP CONSTRAINT chk_lifecycle_status;
    END IF;

    ALTER TABLE tenant_app.cases
      ADD CONSTRAINT chk_lifecycle_status
        CHECK (lifecycle_status IN (
          'STARTING',
          'PROCESSING',
          'PAUSED',
          'HANDLING_TERMINATED',
          'COMPLETED',
          'ARCHIVED'
        ));
  END IF;
END $$;

-- Seed the team case status dictionary with all display states, including derived STALLED.
DO $$
BEGIN
  IF to_regclass('tenant_app.case_status_dict') IS NOT NULL
     AND to_regclass('tenant_app.tenants') IS NOT NULL THEN
    WITH status_seed AS (
      SELECT * FROM (VALUES
        ('STARTING', '启动中', '案件已创建，正在完成启动配置、接案与初始分工', 10),
        ('PROCESSING', '办理中', '案件处于正常承办推进中', 20),
        ('STALLED', '停滞中', '系统按最近活动自动派生的停滞状态，不写入案件主表', 30),
        ('PAUSED', '暂停办理', '案件经管理动作暂停推进，等待恢复办理', 40),
        ('HANDLING_TERMINATED', '终止办理', '团队已终止本案办理，不等同于执行程序终本', 50),
        ('COMPLETED', '已办结', '案件办理已完成，待归档或复盘', 60),
        ('ARCHIVED', '已归档', '案件资料归档完成', 70)
      ) AS s(code, name, description, sort_order)
    )
    INSERT INTO tenant_app.case_status_dict
      (tenant_id, dict_type, code, name, description, mapping_code, sort_order, status, built_in)
    SELECT t.tenant_id, 'TEAM_CASE_STATUS', s.code, s.name, s.description, NULL, s.sort_order, 'ENABLED', TRUE
      FROM (SELECT DISTINCT tenant_id FROM tenant_app.tenants WHERE tenant_id IS NOT NULL) t
      CROSS JOIN status_seed s
    ON CONFLICT (tenant_id, dict_type, code) DO UPDATE
    SET name = EXCLUDED.name,
        description = EXCLUDED.description,
        mapping_code = NULL,
        sort_order = EXCLUDED.sort_order,
        status = 'ENABLED',
        built_in = TRUE,
        updated_at = NOW();

    UPDATE tenant_app.case_status_dict
       SET status = 'DISABLED',
           updated_at = NOW()
     WHERE dict_type = 'TEAM_CASE_STATUS'
       AND code NOT IN (
         'STARTING',
         'PROCESSING',
         'STALLED',
         'PAUSED',
         'HANDLING_TERMINATED',
         'COMPLETED',
         'ARCHIVED'
       );
  END IF;
END $$;

-- Rebuild allowed manual transitions. STALLED is derived and excluded from rules.
DO $$
BEGIN
  IF to_regclass('tenant_app.case_team_status_transition_rule') IS NOT NULL
     AND to_regclass('tenant_app.tenants') IS NOT NULL THEN
    WITH status_seed AS (
      SELECT * FROM (VALUES
        ('STARTING', 10),
        ('PROCESSING', 20),
        ('PAUSED', 40),
        ('HANDLING_TERMINATED', 50),
        ('COMPLETED', 60),
        ('ARCHIVED', 70)
      ) AS s(code, sort_order)
    ),
    rule_seed AS (
      SELECT
        fs.code AS from_status_code,
        ts.code AS to_status_code,
        TRUE AS enabled,
        (fs.code IN ('HANDLING_TERMINATED', 'COMPLETED', 'ARCHIVED') AND ts.code IN ('STARTING', 'PROCESSING', 'PAUSED')) AS high_privilege_required,
        (fs.sort_order > ts.sort_order) AS audit_reason_required,
        fs.sort_order * 100 + ts.sort_order AS sort_order
      FROM status_seed fs
      CROSS JOIN status_seed ts
      WHERE fs.code <> ts.code
    ),
    tenant_source AS (
      SELECT DISTINCT tenant_id FROM tenant_app.tenants WHERE tenant_id IS NOT NULL
    )
    INSERT INTO tenant_app.case_team_status_transition_rule
      (tenant_id, from_status_code, to_status_code, enabled, high_privilege_required, audit_reason_required, built_in, sort_order)
    SELECT t.tenant_id, r.from_status_code, r.to_status_code, r.enabled,
           r.high_privilege_required, r.audit_reason_required, TRUE, r.sort_order
      FROM tenant_source t
      CROSS JOIN rule_seed r
    ON CONFLICT (tenant_id, from_status_code, to_status_code) DO UPDATE
    SET enabled = EXCLUDED.enabled,
        high_privilege_required = EXCLUDED.high_privilege_required,
        audit_reason_required = EXCLUDED.audit_reason_required,
        built_in = TRUE,
        sort_order = EXCLUDED.sort_order,
        updated_at = NOW();

    UPDATE tenant_app.case_team_status_transition_rule
       SET enabled = FALSE,
           updated_at = NOW()
     WHERE from_status_code = to_status_code
        OR from_status_code NOT IN ('STARTING','PROCESSING','PAUSED','HANDLING_TERMINATED','COMPLETED','ARCHIVED')
        OR to_status_code NOT IN ('STARTING','PROCESSING','PAUSED','HANDLING_TERMINATED','COMPLETED','ARCHIVED');
  END IF;
END $$;
