-- ═══════════════════════════════════════════════════════════════
-- V038: 案件状态域实体表
-- case_current_status + case_status_history
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS tenant_app.case_current_status (
  case_id VARCHAR(64) PRIMARY KEY,
  main_status_code VARCHAR(64) NOT NULL,
  pre_procedure_type_code VARCHAR(64),
  execution_progress_status_code VARCHAR(64),
  execution_close_type_code VARCHAR(64),
  termination_reason_code VARCHAR(64),
  lawyer_entry_stage_code VARCHAR(64),
  is_recoverable BOOLEAN,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by VARCHAR(64) NOT NULL,
  CONSTRAINT fk_case_current_status_case FOREIGN KEY (case_id)
    REFERENCES tenant_app.cases(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tenant_app.case_status_history (
  id BIGSERIAL PRIMARY KEY,
  case_id VARCHAR(64) NOT NULL,
  main_status_code VARCHAR(64) NOT NULL,
  pre_procedure_type_code VARCHAR(64),
  execution_progress_status_code VARCHAR(64),
  execution_close_type_code VARCHAR(64),
  termination_reason_code VARCHAR(64),
  lawyer_entry_stage_code VARCHAR(64),
  is_recoverable BOOLEAN,
  changed_at TIMESTAMPTZ NOT NULL,
  changed_by VARCHAR(64) NOT NULL,
  remark VARCHAR(500),
  CONSTRAINT fk_case_status_history_case FOREIGN KEY (case_id)
    REFERENCES tenant_app.cases(id) ON DELETE CASCADE
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_status_history_case_changed  
    ON tenant_app.case_status_history (case_id, changed_at DESC);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V038__case_current_status_model.sql] CREATE INDEX IF NOT EXISTS idx_case_status_history_case_chan: %', SQLERRM;
END $$;

WITH src AS (
  SELECT
    c.id AS case_id,
    c.owner_user_id,
    COALESCE(c.process_stage, '') AS process_stage,
    COALESCE(c.close_type, '') AS close_type,
    COALESCE(c.lifecycle_status, '') AS lifecycle_status,
    CASE
      WHEN COALESCE(c.close_type, '') = 'TERMINATED_CLOSE' THEN 'POST_TERMINATION_THIS_TIME_MANAGING'
      WHEN COALESCE(c.close_type, '') IN ('END_EXEC_CLOSE','NON_EXEC_CLOSE','REJECT_APP_CLOSE','DISMISS_CASE_CLOSE','EXEC_DONE_CLOSE','SETTLED_CLOSE') THEN 'POST_TERMINATED_EXECUTION'
      WHEN COALESCE(c.process_stage, '') = 'PRE_LIT_PREP' THEN 'PRE_PROCEDURE_NOT_STARTED'
      WHEN COALESCE(c.process_stage, '') = 'PRE_EXEC_REVIEW' THEN 'PRE_EXECUTION'
      WHEN COALESCE(c.process_stage, '') = 'APPLY_EXEC' THEN 'EXECUTION_APPLICATION'
      WHEN COALESCE(c.process_stage, '') = 'FIRST_EXEC' THEN 'FIRST_ENFORCEMENT'
      WHEN COALESCE(c.process_stage, '') = 'RESUME_EXEC' THEN 'RESTORED_ENFORCEMENT'
      WHEN COALESCE(c.process_stage, '') = 'CLOSED' THEN 'POST_TERMINATED_EXECUTION'
      WHEN COALESCE(c.lifecycle_status, '') = 'INTAKE_REVIEW' THEN 'PRE_PROCEDURE_NOT_STARTED'
      ELSE 'FIRST_ENFORCEMENT'
    END AS main_status_code,
    CASE
      WHEN COALESCE(c.close_type, '') = 'TERMINATED_CLOSE' THEN 'TERMINATED_THIS_TIME'
      WHEN COALESCE(c.close_type, '') = 'END_EXEC_CLOSE' THEN 'TERMINATED_EXECUTION'
      WHEN COALESCE(c.close_type, '') = 'EXEC_DONE_CLOSE' THEN 'EXECUTED_COMPLETE'
      WHEN COALESCE(c.close_type, '') = 'DISMISS_CASE_CLOSE' THEN 'ADMINISTRATIVE_CLOSED'
      WHEN COALESCE(c.close_type, '') = 'NON_EXEC_CLOSE' THEN 'NON_ENFORCEMENT'
      WHEN COALESCE(c.close_type, '') = 'REJECT_APP_CLOSE' THEN 'APPLICATION_REJECTED'
      WHEN COALESCE(c.close_type, '') = 'SETTLED_CLOSE' THEN 'TERMINATED_EXECUTION'
      ELSE NULL
    END AS execution_close_type_code,
    CASE
      WHEN COALESCE(c.close_type, '') = 'SETTLED_CLOSE' THEN 'SETTLEMENT_WITHDRAWAL'
      ELSE NULL
    END AS termination_reason_code,
    CASE
      WHEN COALESCE(c.close_type, '') = 'TERMINATED_CLOSE' THEN true
      ELSE false
    END AS is_recoverable
  FROM tenant_app.cases c
)
INSERT INTO tenant_app.case_current_status (
  case_id,
  main_status_code,
  pre_procedure_type_code,
  execution_progress_status_code,
  execution_close_type_code,
  termination_reason_code,
  lawyer_entry_stage_code,
  is_recoverable,
  updated_at,
  updated_by
)
SELECT
  s.case_id,
  s.main_status_code,
  NULL,
  NULL,
  s.execution_close_type_code,
  s.termination_reason_code,
  CASE s.main_status_code
    WHEN 'PRE_PROCEDURE_NOT_STARTED' THEN 'PRE_PROCEDURE_NOT_STARTED_ENTRY'
    WHEN 'PRE_PROCEDURE_ONGOING' THEN 'PRE_PROCEDURE_ONGOING_ENTRY'
    WHEN 'PRE_EXECUTION' THEN 'PRE_EXECUTION_ENTRY'
    WHEN 'EXECUTION_APPLICATION' THEN 'EXECUTION_APPLICATION_ENTRY'
    WHEN 'FIRST_ENFORCEMENT' THEN 'FIRST_ENFORCEMENT_ENTRY'
    WHEN 'POST_TERMINATION_THIS_TIME_MANAGING' THEN 'POST_TERMINATION_THIS_TIME_MANAGING_ENTRY'
    WHEN 'RESTORED_ENFORCEMENT' THEN 'RESTORED_ENFORCEMENT_ENTRY'
    WHEN 'POST_TERMINATED_EXECUTION' THEN 'POST_TERMINATED_EXECUTION_ENTRY'
    ELSE NULL
  END,
  s.is_recoverable,
  NOW(),
  COALESCE(NULLIF(s.owner_user_id, ''), 'system')
FROM src s
ON CONFLICT (case_id) DO NOTHING;

INSERT INTO tenant_app.case_status_history (
  case_id,
  main_status_code,
  pre_procedure_type_code,
  execution_progress_status_code,
  execution_close_type_code,
  termination_reason_code,
  lawyer_entry_stage_code,
  is_recoverable,
  changed_at,
  changed_by,
  remark
)
SELECT
  ccs.case_id,
  ccs.main_status_code,
  ccs.pre_procedure_type_code,
  ccs.execution_progress_status_code,
  ccs.execution_close_type_code,
  ccs.termination_reason_code,
  ccs.lawyer_entry_stage_code,
  ccs.is_recoverable,
  ccs.updated_at,
  ccs.updated_by,
  'INIT_FROM_LEGACY_FIELDS'
FROM tenant_app.case_current_status ccs
LEFT JOIN tenant_app.case_status_history csh
  ON csh.case_id = ccs.case_id AND csh.remark = 'INIT_FROM_LEGACY_FIELDS'
WHERE csh.id IS NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_current_status TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_status_history TO legalcoop;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA tenant_app TO legalcoop;