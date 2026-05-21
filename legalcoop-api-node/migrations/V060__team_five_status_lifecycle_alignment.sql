-- V060: Align lifecycle_status with 5-state TEAM_CASE_STATUS and enable full transition matrix.
-- Decision baseline:
-- 1) Five states only: INTAKE_REVIEWING, PENDING_SIGN_OR_ACCEPT, PROCESSING, CLOSURE_PENDING_ARCHIVE, ARCHIVED
-- 2) Any-state transition allowed (except self-loop)
-- 3) Rollback transitions require audit reason; ARCHIVED rollback requires high privilege

CREATE SCHEMA IF NOT EXISTS tenant_app;

-- 0) Drop old lifecycle CHECK before remapping values to new codes.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE table_schema = 'tenant_app'
      AND table_name = 'cases'
      AND constraint_name = 'chk_lifecycle_status'
  ) THEN
    ALTER TABLE tenant_app.cases DROP CONSTRAINT chk_lifecycle_status;
  END IF;
END $$;

-- 1) Normalize lifecycle_status in cases
UPDATE tenant_app.cases
SET lifecycle_status = CASE UPPER(COALESCE(lifecycle_status, ''))
  WHEN 'INTAKE_REVIEWING' THEN 'INTAKE_REVIEWING'
  WHEN 'PENDING_SIGN_OR_ACCEPT' THEN 'PENDING_SIGN_OR_ACCEPT'
  WHEN 'PROCESSING' THEN 'PROCESSING'
  WHEN 'CLOSURE_PENDING_ARCHIVE' THEN 'CLOSURE_PENDING_ARCHIVE'
  WHEN 'ARCHIVED' THEN 'ARCHIVED'
  WHEN 'INTAKE_REVIEW' THEN 'INTAKE_REVIEWING'
  WHEN 'IN_PROGRESS' THEN 'PROCESSING'
  WHEN 'PAUSED' THEN 'PROCESSING'
  WHEN 'MANDATE_TERMINATED' THEN 'CLOSURE_PENDING_ARCHIVE'
  WHEN 'CLOSED' THEN 'CLOSURE_PENDING_ARCHIVE'
  ELSE 'PROCESSING'
END;

-- 2) Normalize lifecycle transition history
UPDATE tenant_app.case_lifecycle_transitions
SET from_status = CASE UPPER(COALESCE(from_status, ''))
  WHEN 'INTAKE_REVIEWING' THEN 'INTAKE_REVIEWING'
  WHEN 'PENDING_SIGN_OR_ACCEPT' THEN 'PENDING_SIGN_OR_ACCEPT'
  WHEN 'PROCESSING' THEN 'PROCESSING'
  WHEN 'CLOSURE_PENDING_ARCHIVE' THEN 'CLOSURE_PENDING_ARCHIVE'
  WHEN 'ARCHIVED' THEN 'ARCHIVED'
  WHEN 'INTAKE_REVIEW' THEN 'INTAKE_REVIEWING'
  WHEN 'IN_PROGRESS' THEN 'PROCESSING'
  WHEN 'PAUSED' THEN 'PROCESSING'
  WHEN 'MANDATE_TERMINATED' THEN 'CLOSURE_PENDING_ARCHIVE'
  WHEN 'CLOSED' THEN 'CLOSURE_PENDING_ARCHIVE'
  ELSE 'PROCESSING'
END,
    to_status = CASE UPPER(COALESCE(to_status, ''))
  WHEN 'INTAKE_REVIEWING' THEN 'INTAKE_REVIEWING'
  WHEN 'PENDING_SIGN_OR_ACCEPT' THEN 'PENDING_SIGN_OR_ACCEPT'
  WHEN 'PROCESSING' THEN 'PROCESSING'
  WHEN 'CLOSURE_PENDING_ARCHIVE' THEN 'CLOSURE_PENDING_ARCHIVE'
  WHEN 'ARCHIVED' THEN 'ARCHIVED'
  WHEN 'INTAKE_REVIEW' THEN 'INTAKE_REVIEWING'
  WHEN 'IN_PROGRESS' THEN 'PROCESSING'
  WHEN 'PAUSED' THEN 'PROCESSING'
  WHEN 'MANDATE_TERMINATED' THEN 'CLOSURE_PENDING_ARCHIVE'
  WHEN 'CLOSED' THEN 'CLOSURE_PENDING_ARCHIVE'
  ELSE 'PROCESSING'
END;

-- 3) Refresh lifecycle_status CHECK constraint
DO $$
BEGIN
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
        'INTAKE_REVIEWING',
        'PENDING_SIGN_OR_ACCEPT',
        'PROCESSING',
        'CLOSURE_PENDING_ARCHIVE',
        'ARCHIVED'
      ));
END $$;

-- 4) Ensure TEAM_CASE_STATUS dictionary has exactly the agreed 5 states enabled
WITH status_seed AS (
  SELECT * FROM (VALUES
    ('INTAKE_REVIEWING', '收案研判中', '案件受理后进行研判与风险评估', 10),
    ('PENDING_SIGN_OR_ACCEPT', '待确认接案', '等待团队确认接案', 20),
    ('PROCESSING', '办理中', '案件处于承办推进中', 30),
    ('CLOSURE_PENDING_ARCHIVE', '办结待归档', '实质办理结束，等待归档整理', 40),
    ('ARCHIVED', '已归档', '案件资料归档完成', 50)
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
    'INTAKE_REVIEWING',
    'PENDING_SIGN_OR_ACCEPT',
    'PROCESSING',
    'CLOSURE_PENDING_ARCHIVE',
    'ARCHIVED'
  );

-- 5) Rebuild team transition matrix to full graph (exclude self-loop)
WITH status_seed AS (
  SELECT * FROM (VALUES
    ('INTAKE_REVIEWING', 10),
    ('PENDING_SIGN_OR_ACCEPT', 20),
    ('PROCESSING', 30),
    ('CLOSURE_PENDING_ARCHIVE', 40),
    ('ARCHIVED', 50)
  ) AS s(code, sort_order)
),
rule_seed AS (
  SELECT
    fs.code AS from_status_code,
    ts.code AS to_status_code,
    TRUE AS enabled,
    (fs.code = 'ARCHIVED' AND ts.code <> 'ARCHIVED') AS high_privilege_required,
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
   OR from_status_code NOT IN ('INTAKE_REVIEWING','PENDING_SIGN_OR_ACCEPT','PROCESSING','CLOSURE_PENDING_ARCHIVE','ARCHIVED')
   OR to_status_code NOT IN ('INTAKE_REVIEWING','PENDING_SIGN_OR_ACCEPT','PROCESSING','CLOSURE_PENDING_ARCHIVE','ARCHIVED');
