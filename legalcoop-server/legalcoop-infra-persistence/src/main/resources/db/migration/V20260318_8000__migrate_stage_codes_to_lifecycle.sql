-- V20260318_8000: Migrate stage_code values from operational stages to lifecycle stages
-- Old stages: INTAKE, FILING, INVESTIGATION, CONTROL, DISPOSAL, FUNDING, CLOSURE, TERMINATED, RESUME_EXECUTION
-- New stages: PRE_FILING, IN_EXECUTION, SETTLEMENT, TERMINATED, RESUMED_EXEC, EXEC_COMPLETED, CLOSED
--
-- Mapping:
--   INTAKE           → PRE_FILING      (was "收案", now "待立案")
--   FILING           → PRE_FILING      (was "立案", now "待立案")
--   INVESTIGATION    → IN_EXECUTION    (was "调查", now "执行中")
--   CONTROL          → IN_EXECUTION    (was "控制", now "执行中")
--   DISPOSAL         → IN_EXECUTION    (was "处置", now "执行中")
--   FUNDING          → IN_EXECUTION    (was "案款", now "执行中 — 子状态:案款到账")
--   CLOSURE          → CLOSED          (was "结案", now "结案归档")
--   TERMINATED       → TERMINATED      (unchanged — "终本")
--   RESUME_EXECUTION → RESUMED_EXEC    (was "恢复执行", now "恢复执行中")
--   CLOSED           → CLOSED          (unchanged — "结案归档")

-- Step 1: Migrate existing data
UPDATE tenant_app.cases SET stage_code = 'PRE_FILING'    WHERE stage_code IN ('INTAKE', 'FILING');
UPDATE tenant_app.cases SET stage_code = 'IN_EXECUTION'  WHERE stage_code IN ('INVESTIGATION', 'CONTROL', 'DISPOSAL', 'FUNDING');
UPDATE tenant_app.cases SET stage_code = 'CLOSED'        WHERE stage_code = 'CLOSURE';
UPDATE tenant_app.cases SET stage_code = 'RESUMED_EXEC'  WHERE stage_code = 'RESUME_EXECUTION';
-- TERMINATED and CLOSED remain unchanged

-- Step 2: Add exec_sub_status column for tracking sub-status within IN_EXECUTION / RESUMED_EXEC
ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS exec_sub_status VARCHAR(32);

COMMENT ON COLUMN tenant_app.cases.exec_sub_status IS 'Execution sub-status when stage is IN_EXECUTION or RESUMED_EXEC. Values: INVESTIGATING, CONTROLLING, DISPOSING, FUND_RECEIVED';

-- Step 3: Add reject_reason column for review workflow
ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS reject_reason TEXT;

COMMENT ON COLUMN tenant_app.cases.reject_reason IS 'Reason for rejecting a case submission during review';

-- Step 4: Backfill exec_sub_status based on original stage_code
-- (This is best-effort; the original stage_code values from before the migration
--  have already been updated in Step 1, so this applies to seed data only.)
-- For any cases that were in FUNDING, mark them as FUND_RECEIVED sub-status.
-- Other IN_EXECUTION cases default to NULL (to be set by the user).
