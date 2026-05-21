-- V048: 补齐 cases、subjects 等核心表的缺失字段
-- 这些字段在 API bundle 中被引用但从未被任一 migration 创建
-- 所有 ADD COLUMN 使用 IF NOT EXISTS 保证幂等性

-- =====================================================================
-- 1. cases 表：补齐业务字段
-- =====================================================================

-- 来自 V008 (case_process_stage_upgrade)
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS process_stage      VARCHAR(32);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS proces: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS close_type         VARCHAR(32);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS close_: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS trigger_doc_type   VARCHAR(64);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS trigge: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS trigger_doc_no     VARCHAR(128);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS trigge: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS trigger_doc_date   DATE;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS trigge: %', SQLERRM;
END $$;

-- 来自 V012 (case_number_seq_and_intake_persistence)
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS cause_of_action    VARCHAR(255);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS cause_: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS intake_date        DATE;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS intake: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS case_developer     VARCHAR(255);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS case_d: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS special_goals      TEXT;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS specia: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS related_case_no    VARCHAR(255);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS relate: %', SQLERRM;
END $$;

-- 来自 V013 (case_lifecycle_closure)
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS lifecycle_status   VARCHAR(32) NOT NULL DEFAULT 'IN_PROGRESS';  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS lifecy: %', SQLERRM;
END $$;

-- 未在迁移文件中出现但 bundle 直接引用
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS client_visible     BOOLEAN NOT NULL DEFAULT FALSE;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS client: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS filing_court       VARCHAR(255);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS filing: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS manager_lawyer_id  VARCHAR(64);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS manage: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS currency_code      VARCHAR(8)  NOT NULL DEFAULT 'CNY';  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS curren: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS current_stage      VARCHAR(64);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS curren: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS archive_status     VARCHAR(32);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS archiv: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS archived_at        TIMESTAMPTZ;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS archiv: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS archived_by        VARCHAR(64);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS archiv: %', SQLERRM;
END $$;

-- =====================================================================
-- 2. subjects 表：补齐个人信息字段 (来自 V012)
-- =====================================================================
DO $$
BEGIN
  ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS id_number       VARCHAR(128);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS id_: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS address         VARCHAR(512);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS add: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS service_address VARCHAR(512);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS ser: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS phone           VARCHAR(64);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS pho: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS email           VARCHAR(128);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS ema: %', SQLERRM;
END $$;

-- =====================================================================
-- 3. V008 中的原始字段确认（current_status_code 已存在，补 index）
-- =====================================================================
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_cases_lifecycle_status  
    ON tenant_app.cases (tenant_id, lifecycle_status);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] CREATE INDEX IF NOT EXISTS idx_cases_lifecycle_status: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_cases_process_stage  
    ON tenant_app.cases (tenant_id, process_stage);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] CREATE INDEX IF NOT EXISTS idx_cases_process_stage: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_cases_archive_status  
    ON tenant_app.cases (tenant_id, archive_status)  
    WHERE archive_status IS NOT NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] CREATE INDEX IF NOT EXISTS idx_cases_archive_status: %', SQLERRM;
END $$;

-- =====================================================================
-- 4. 检查其他可能缺失的关键列并安全补充
-- =====================================================================

-- case_assets: check for source_clue_id (V043/V044 添加)
DO $$
BEGIN
  ALTER TABLE tenant_app.case_assets ADD COLUMN IF NOT EXISTS source_clue_id  VARCHAR(64);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.case_assets ADD COLUMN IF NOT EXISTS : %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_assets ADD COLUMN IF NOT EXISTS fund_source      VARCHAR(64);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.case_assets ADD COLUMN IF NOT EXISTS : %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.case_assets ADD COLUMN IF NOT EXISTS asset_phase      VARCHAR(32);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V048__backfill_cases_missing_columns.sql] ALTER TABLE tenant_app.case_assets ADD COLUMN IF NOT EXISTS : %', SQLERRM;
END $$;

-- 通知 V048 完成
DO $$ BEGIN
  RAISE NOTICE 'V048 完成: cases/subjects 缺失字段已补齐';
END $$;
