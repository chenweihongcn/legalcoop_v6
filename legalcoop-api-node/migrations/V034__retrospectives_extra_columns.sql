-- ═══════════════════════════════════════════════════════════════
-- V034: 补齐 case_retrospectives 表所需列
-- 原始表仅有 outcome/lessons_learned/next_actions
-- Node API 需要 rating/success_tags/improvement_tags/followup_items/typical_issues
-- ═══════════════════════════════════════════════════════════════

DO $$
BEGIN
  ALTER TABLE tenant_app.case_retrospectives  
    ADD COLUMN IF NOT EXISTS rating INT NOT NULL DEFAULT 0;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V034__retrospectives_extra_columns.sql] ALTER TABLE tenant_app.case_retrospectives: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.case_retrospectives  
    ADD COLUMN IF NOT EXISTS success_tags JSONB NOT NULL DEFAULT '[]'::jsonb;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V034__retrospectives_extra_columns.sql] ALTER TABLE tenant_app.case_retrospectives: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.case_retrospectives  
    ADD COLUMN IF NOT EXISTS improvement_tags JSONB NOT NULL DEFAULT '[]'::jsonb;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V034__retrospectives_extra_columns.sql] ALTER TABLE tenant_app.case_retrospectives: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.case_retrospectives  
    ADD COLUMN IF NOT EXISTS followup_items JSONB NOT NULL DEFAULT '[]'::jsonb;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V034__retrospectives_extra_columns.sql] ALTER TABLE tenant_app.case_retrospectives: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.case_retrospectives  
    ADD COLUMN IF NOT EXISTS typical_issues TEXT NOT NULL DEFAULT '';  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V034__retrospectives_extra_columns.sql] ALTER TABLE tenant_app.case_retrospectives: %', SQLERRM;
END $$;
