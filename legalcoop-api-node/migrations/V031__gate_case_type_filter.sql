-- ═══════════════════════════════════════════════════════════════
-- V031: 门控字典增加案件类型过滤维度
-- 支持不同类型案件加载不同的门控规则集
-- ═══════════════════════════════════════════════════════════════

-- 1. 新增列: applicable_case_types
--    '*' = 适用所有类型（默认）
--    逗号分隔的类型列表 = 仅适用列出的类型, 如 'exec_full,lit_exec_full'
ALTER TABLE tenant_app.stage_gate_dict
  ADD COLUMN IF NOT EXISTS applicable_case_types VARCHAR(256) NOT NULL DEFAULT '*';

COMMENT ON COLUMN tenant_app.stage_gate_dict.applicable_case_types
  IS '适用案件类型, * 表示全部, 逗号分隔多类型如 exec_full,exec_first_sp';

-- 2. 新增列: applicable_tags (JSONB)
--    空数组 = 不按标签过滤
--    非空 = 案件标签须包含其中之一才命中
ALTER TABLE tenant_app.stage_gate_dict
  ADD COLUMN IF NOT EXISTS applicable_tags JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN tenant_app.stage_gate_dict.applicable_tags
  IS '适用案件标签, 空数组=不过滤, 非空=案件须含其中至少一个标签';
