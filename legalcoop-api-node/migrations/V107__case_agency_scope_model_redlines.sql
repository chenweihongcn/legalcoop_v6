-- V107: agencyScope 模型红线重构（后端归类 + 数据库硬约束）
-- 目标：
-- 1) 在 cases 主表引入 agency_scope / base_status / agency_stage / agency_matter / auto_case_track
-- 2) 由数据库兜底代理范围组合合法性
-- 3) 严格约束 auto_case_track 与代理模型一致
-- 4) MATTER_PROCESS 严格一事一档

DO $$
BEGIN
  ALTER TABLE tenant_app.cases
    ADD COLUMN IF NOT EXISTS agency_scope VARCHAR(32),
    ADD COLUMN IF NOT EXISTS base_status VARCHAR(64),
    ADD COLUMN IF NOT EXISTS agency_stage VARCHAR(64),
    ADD COLUMN IF NOT EXISTS agency_matter VARCHAR(64),
    ADD COLUMN IF NOT EXISTS auto_case_track VARCHAR(64);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V107__case_agency_scope_model_redlines.sql] ALTER TABLE tenant_app.cases ADD agency model columns: %', SQLERRM;
END $$;

COMMENT ON COLUMN tenant_app.cases.agency_scope IS
  '代理范围：FULL_PROCESS / STAGE_PROCESS / MATTER_PROCESS';
COMMENT ON COLUMN tenant_app.cases.base_status IS
  'FULL_PROCESS 下的执行依据状态：HAS_ENFORCEMENT_BASIS / NO_ENFORCEMENT_BASIS';
COMMENT ON COLUMN tenant_app.cases.agency_stage IS
  'STAGE_PROCESS 下的单一代理阶段编码';
COMMENT ON COLUMN tenant_app.cases.agency_matter IS
  'MATTER_PROCESS 下的单一代理事项编码；严格一事一档';
COMMENT ON COLUMN tenant_app.cases.auto_case_track IS
  '后端自动归类：EXECUTION_FULL_PROCESS / PRE_TO_EXECUTION_FULL_PROCESS / STAGE_ONLY / MATTER_ONLY';

DO $$
BEGIN
  ALTER TABLE tenant_app.cases DROP CONSTRAINT IF EXISTS chk_cases_agency_scope_values;
  ALTER TABLE tenant_app.cases
    ADD CONSTRAINT chk_cases_agency_scope_values
    CHECK (
      agency_scope IS NULL OR agency_scope IN ('FULL_PROCESS','STAGE_PROCESS','MATTER_PROCESS')
    ) NOT VALID;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V107__case_agency_scope_model_redlines.sql] ADD chk_cases_agency_scope_values: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.cases DROP CONSTRAINT IF EXISTS chk_cases_base_status_values;
  ALTER TABLE tenant_app.cases
    ADD CONSTRAINT chk_cases_base_status_values
    CHECK (
      base_status IS NULL OR base_status IN ('HAS_ENFORCEMENT_BASIS','NO_ENFORCEMENT_BASIS')
    ) NOT VALID;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V107__case_agency_scope_model_redlines.sql] ADD chk_cases_base_status_values: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.cases DROP CONSTRAINT IF EXISTS chk_cases_auto_case_track_values;
  ALTER TABLE tenant_app.cases
    ADD CONSTRAINT chk_cases_auto_case_track_values
    CHECK (
      auto_case_track IS NULL OR auto_case_track IN (
        'EXECUTION_FULL_PROCESS',
        'PRE_TO_EXECUTION_FULL_PROCESS',
        'STAGE_ONLY',
        'MATTER_ONLY'
      )
    ) NOT VALID;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V107__case_agency_scope_model_redlines.sql] ADD chk_cases_auto_case_track_values: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.cases DROP CONSTRAINT IF EXISTS chk_cases_agency_scope_model_combo;
  ALTER TABLE tenant_app.cases
    ADD CONSTRAINT chk_cases_agency_scope_model_combo
    CHECK (
      agency_scope IS NULL OR (
        (
          agency_scope = 'FULL_PROCESS'
          AND base_status IN ('HAS_ENFORCEMENT_BASIS','NO_ENFORCEMENT_BASIS')
          AND agency_stage IS NULL
          AND agency_matter IS NULL
          AND auto_case_track = CASE base_status
            WHEN 'HAS_ENFORCEMENT_BASIS' THEN 'EXECUTION_FULL_PROCESS'
            WHEN 'NO_ENFORCEMENT_BASIS' THEN 'PRE_TO_EXECUTION_FULL_PROCESS'
            ELSE NULL
          END
        )
        OR (
          agency_scope = 'STAGE_PROCESS'
          AND base_status IS NULL
          AND agency_stage IS NOT NULL
          AND btrim(agency_stage) <> ''
          AND agency_matter IS NULL
          AND auto_case_track = 'STAGE_ONLY'
        )
        OR (
          agency_scope = 'MATTER_PROCESS'
          AND base_status IS NULL
          AND agency_stage IS NULL
          AND agency_matter IS NOT NULL
          AND btrim(agency_matter) <> ''
          AND auto_case_track = 'MATTER_ONLY'
        )
      )
    ) NOT VALID;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V107__case_agency_scope_model_redlines.sql] ADD chk_cases_agency_scope_model_combo: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_cases_agency_scope_auto_track
    ON tenant_app.cases (tenant_id, agency_scope, auto_case_track);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V107__case_agency_scope_model_redlines.sql] CREATE INDEX idx_cases_agency_scope_auto_track: %', SQLERRM;
END $$;
