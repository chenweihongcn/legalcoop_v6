-- ═══════════════════════════════════════════════════════════════
-- V035: stage_experience_items 历史去重 + 唯一约束
-- 目标: 修复 V032 种子重复插入导致的重复推荐
-- ═══════════════════════════════════════════════════════════════

-- 1) 按 (tenant_id, stage_code, title, source_type) 去重
--    每组保留 created_at 最早、id 最小的一条
WITH ranked AS (
  SELECT
    ctid,
    row_number() OVER (
      PARTITION BY tenant_id, stage_code, title, source_type
      ORDER BY created_at ASC, id ASC
    ) AS rn
  FROM tenant_app.stage_experience_items
)
DELETE FROM tenant_app.stage_experience_items t
USING ranked r
WHERE t.ctid = r.ctid
  AND r.rn > 1;

-- 2) 防止未来重复
DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS ux_exp_items_dedup  
    ON tenant_app.stage_experience_items(tenant_id, stage_code, title, source_type);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V035__dedup_experience_items.sql] CREATE UNIQUE INDEX IF NOT EXISTS ux_exp_items_dedup: %', SQLERRM;
END $$;
