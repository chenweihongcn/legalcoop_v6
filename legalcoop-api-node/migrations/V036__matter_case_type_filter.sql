-- ═══════════════════════════════════════════════════════════════
-- V036: 主事项字典增加案件类型过滤维度
-- 仅主事项生效（parent_code IS NULL），默认 '*' 表示全部类型
-- ═══════════════════════════════════════════════════════════════

DO $$
BEGIN
  ALTER TABLE tenant_app.matter_dict
  
    ADD COLUMN IF NOT EXISTS applicable_case_types VARCHAR(256) NOT NULL DEFAULT '*';
  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V036__matter_case_type_filter.sql] ALTER TABLE tenant_app.matter_dict: %', SQLERRM;
END $$;

COMMENT ON COLUMN tenant_app.matter_dict.applicable_case_types
  IS '主事项适用案件类型, * 表示全部, 逗号分隔多类型如 FULL_PROCESS,STAGE_PROCESS,MATTER_PROCESS';

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_matter_dict_main_case_types
  
    ON tenant_app.matter_dict (tenant_id, parent_code, status, sort_order);
  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V036__matter_case_type_filter.sql] CREATE INDEX IF NOT EXISTS idx_matter_dict_main_case_types: %', SQLERRM;
END $$;

UPDATE tenant_app.matter_dict
SET applicable_case_types = '*'
WHERE (applicable_case_types IS NULL OR btrim(applicable_case_types) = '')
  AND parent_code IS NULL;
