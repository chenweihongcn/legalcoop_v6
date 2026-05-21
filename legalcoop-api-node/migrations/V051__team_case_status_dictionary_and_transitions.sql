-- V051: Team-case status dictionary (management perspective) and transition rules
-- Purpose: Keep legal stage dictionary and team management status dictionary orthogonal.

CREATE SCHEMA IF NOT EXISTS tenant_app;

-- 1) Team case-status transition rules table
CREATE TABLE IF NOT EXISTS tenant_app.case_team_status_transition_rule (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  from_status_code VARCHAR(64) NOT NULL,
  to_status_code VARCHAR(64) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  high_privilege_required BOOLEAN NOT NULL DEFAULT FALSE,
  audit_reason_required BOOLEAN NOT NULL DEFAULT FALSE,
  built_in BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, from_status_code, to_status_code)
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_team_status_transition_rule_tenant_sort  
    ON tenant_app.case_team_status_transition_rule (tenant_id, sort_order, enabled);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V051__team_case_status_dictionary_and_transitions.sql] CREATE INDEX IF NOT EXISTS idx_case_team_status_transition_r: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION tenant_app.trg_set_case_team_status_transition_rule_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_case_team_status_transition_rule_updated_at ON tenant_app.case_team_status_transition_rule;
CREATE TRIGGER set_case_team_status_transition_rule_updated_at
BEFORE UPDATE ON tenant_app.case_team_status_transition_rule
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_set_case_team_status_transition_rule_updated_at();

-- 2) Tenant source
CREATE TEMP TABLE _v051_tenant_source (
  tenant_id VARCHAR(64) PRIMARY KEY
);

INSERT INTO _v051_tenant_source (tenant_id)
SELECT DISTINCT t.tenant_id
FROM tenant_app.tenants t
WHERE t.tenant_id IS NOT NULL;

DO $$
BEGIN
  IF to_regclass('tenant_app.tenant_users') IS NOT NULL THEN
    INSERT INTO pg_temp._v051_tenant_source (tenant_id)
    SELECT DISTINCT tu.tenant_id
    FROM tenant_app.tenant_users tu
    WHERE tu.tenant_id IS NOT NULL
    ON CONFLICT (tenant_id) DO NOTHING;
  END IF;

  IF to_regclass('tenant_app.cases') IS NOT NULL THEN
    INSERT INTO pg_temp._v051_tenant_source (tenant_id)
    SELECT DISTINCT c.tenant_id
    FROM tenant_app.cases c
    WHERE c.tenant_id IS NOT NULL
    ON CONFLICT (tenant_id) DO NOTHING;
  END IF;
END $$;

-- 3) Seed TEAM_CASE_STATUS dictionary
WITH team_status_seed AS (
  SELECT * FROM (VALUES
    ('INTAKE_REVIEWING', '收案研判中', '案件受理后进行初步研判与可行性评估', 10),
    ('PENDING_SIGN_OR_ACCEPT', '待签约/待确认接案', '等待签约或最终接案确认', 20),
    ('FORMALLY_ACCEPTED', '已正式接案', '已完成接案确认，进入正式承办阶段', 30),
    ('PROCESSING', '办理中', '案件处于持续办理推进中', 40),
    ('PAUSED', '暂缓办理', '因客观或策略原因暂时挂起办理', 50),
    ('CLOSURE_PENDING_ARCHIVE', '结案待归档', '实质办理已结束，等待归档整理', 60),
    ('ARCHIVED', '已归档', '案件资料归档完成', 70)
  ) AS s(code, name, description, sort_order)
)
INSERT INTO tenant_app.case_status_dict (tenant_id, dict_type, code, name, description, mapping_code, sort_order, status, built_in)
SELECT ts.tenant_id, 'TEAM_CASE_STATUS', s.code, s.name, s.description, NULL, s.sort_order, 'ENABLED', TRUE
FROM _v051_tenant_source ts
CROSS JOIN team_status_seed s
ON CONFLICT (tenant_id, dict_type, code) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    mapping_code = NULL,
    sort_order = EXCLUDED.sort_order,
    status = 'ENABLED',
    built_in = TRUE,
    updated_at = NOW();

-- 4) Seed team-status transition matrix
WITH rule_seed AS (
  SELECT * FROM (VALUES
    ('INTAKE_REVIEWING', 'PENDING_SIGN_OR_ACCEPT', TRUE,  FALSE, FALSE, 10),
    ('PENDING_SIGN_OR_ACCEPT', 'FORMALLY_ACCEPTED', TRUE,  FALSE, FALSE, 20),
    ('FORMALLY_ACCEPTED', 'PROCESSING', TRUE,  FALSE, FALSE, 30),
    ('PROCESSING', 'PAUSED', TRUE,  FALSE, FALSE, 40),
    ('PAUSED', 'PROCESSING', TRUE,  FALSE, FALSE, 50),
    ('PROCESSING', 'CLOSURE_PENDING_ARCHIVE', TRUE,  FALSE, FALSE, 60),
    ('CLOSURE_PENDING_ARCHIVE', 'PROCESSING', TRUE,  FALSE, TRUE,  70),
    ('CLOSURE_PENDING_ARCHIVE', 'ARCHIVED', TRUE,  FALSE, FALSE, 80),
    ('ARCHIVED', 'PROCESSING', TRUE,  TRUE,  TRUE,  90)
  ) AS r(from_status_code, to_status_code, enabled, high_privilege_required, audit_reason_required, sort_order)
)
INSERT INTO tenant_app.case_team_status_transition_rule
  (tenant_id, from_status_code, to_status_code, enabled, high_privilege_required, audit_reason_required, built_in, sort_order)
SELECT ts.tenant_id, r.from_status_code, r.to_status_code, r.enabled, r.high_privilege_required, r.audit_reason_required, TRUE, r.sort_order
FROM _v051_tenant_source ts
CROSS JOIN rule_seed r
ON CONFLICT (tenant_id, from_status_code, to_status_code) DO UPDATE
SET enabled = EXCLUDED.enabled,
    high_privilege_required = EXCLUDED.high_privilege_required,
    audit_reason_required = EXCLUDED.audit_reason_required,
    built_in = TRUE,
    sort_order = EXCLUDED.sort_order,
    updated_at = NOW();

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_team_status_transition_rule TO legalcoop;