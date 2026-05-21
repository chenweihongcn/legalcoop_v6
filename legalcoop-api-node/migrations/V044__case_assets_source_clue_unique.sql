-- V044: 线索到财产台账唯一约束
-- 保证同一租户同一案件同一 source_clue_id 只有一条台账资产记录

BEGIN;

DO $$
BEGIN
  IF to_regclass('tenant_app.case_assets') IS NULL THEN
    RAISE NOTICE 'tenant_app.case_assets not found, skip V044';
    RETURN;
  END IF;
END $$;

-- 去重：保留最近一条，删除历史重复
WITH ranked AS (
  SELECT id,
         row_number() OVER (
           PARTITION BY tenant_id, case_id, source_clue_id
           ORDER BY updated_at DESC NULLS LAST, created_at DESC NULLS LAST, id DESC
         ) AS rn
  FROM tenant_app.case_assets
  WHERE source_clue_id IS NOT NULL
)
DELETE FROM tenant_app.case_assets a
USING ranked r
WHERE a.id = r.id
  AND r.rn > 1;

DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uq_case_assets_source_clue  
    ON tenant_app.case_assets (tenant_id, case_id, source_clue_id)  
    WHERE source_clue_id IS NOT NULL;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V044__case_assets_source_clue_unique.sql] CREATE UNIQUE INDEX IF NOT EXISTS uq_case_assets_source_clue: %', SQLERRM;
END $$;

COMMIT;
