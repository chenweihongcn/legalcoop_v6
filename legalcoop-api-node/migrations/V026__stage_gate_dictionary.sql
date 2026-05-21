-- ═══════════════════════════════════════════════════════════════
-- V026: 阶段门控字典表 (Stage Gate Dictionary)
-- 字典体系第五维度 — 平台内置默认 + 各团队自主维护
-- ═══════════════════════════════════════════════════════════════

-- 1. 创建表
CREATE TABLE IF NOT EXISTS tenant_app.stage_gate_dict (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       VARCHAR(50) NOT NULL,
  code            VARCHAR(64) NOT NULL,
  name            VARCHAR(128) NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  from_stage_code VARCHAR(64) NOT NULL,
  to_stage_code   VARCHAR(64) NOT NULL,
  check_type      VARCHAR(32) NOT NULL,
  gate_level      VARCHAR(8) NOT NULL DEFAULT 'SOFT',
  check_target    VARCHAR(256) NOT NULL,
  sort_order      INT NOT NULL DEFAULT 0,
  status          VARCHAR(16) NOT NULL DEFAULT 'ENABLED',
  built_in        BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. 唯一约束：同团队内 code 唯一
DO $$
BEGIN
  BEGIN
    ALTER TABLE tenant_app.stage_gate_dict
      ADD CONSTRAINT uk_stage_gate_dict_tenant_code UNIQUE (tenant_id, code);
  EXCEPTION
    WHEN duplicate_object THEN
      NULL;
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'Skip constraint uk_stage_gate_dict_tenant_code due to insufficient privilege';
  END;
END
$$;

-- 3. 查询索引：按阶段转换查询
DO $$
BEGIN
  BEGIN
    CREATE INDEX IF NOT EXISTS idx_stage_gate_dict_transition
      ON tenant_app.stage_gate_dict(tenant_id, from_stage_code, to_stage_code, status);
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'Skip index idx_stage_gate_dict_transition due to insufficient privilege';
  END;
END
$$;

-- 4. RLS — 对齐硬约束 16.28
DO $$
BEGIN
  BEGIN
    ALTER TABLE tenant_app.stage_gate_dict ENABLE ROW LEVEL SECURITY;
    ALTER TABLE tenant_app.stage_gate_dict FORCE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS stage_gate_dict_tenant_isolation ON tenant_app.stage_gate_dict;
    CREATE POLICY stage_gate_dict_tenant_isolation
      ON tenant_app.stage_gate_dict
      USING (
        (tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
      )
      WITH CHECK (
        (tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
      );
  EXCEPTION
    WHEN insufficient_privilege THEN
      RAISE NOTICE 'Skip RLS/policy for tenant_app.stage_gate_dict due to insufficient privilege';
  END;
END
$$;

-- 5. 为现有所有租户批量插入内置默认门控数据
DO $$
DECLARE
  t_id TEXT;
BEGIN
  FOR t_id IN SELECT tenant_id FROM tenant_app.tenants LOOP

    -- ═══ 前置程序启动前 → 前置程序进行中 ═══
    INSERT INTO tenant_app.stage_gate_dict (tenant_id, code, name, description, from_stage_code, to_stage_code, check_type, gate_level, check_target, sort_order, status, built_in) VALUES
      (t_id, 'GATE_PRE_NOT_STARTED_TO_ONGOING', '前置程序已启动', '需完成前置程序路径确认', 'PRE_PROCEDURE_NOT_STARTED', 'PRE_PROCEDURE_ONGOING', 'TASK_COMPLETED', 'HARD', 'PRE_PROCEDURE_PATH_DECISION', 10, 'ENABLED', true),

    -- ═══ 前置程序进行中 → 执前准备 ═══
      (t_id, 'GATE_PRE_ONGOING_TO_PRE_EXEC', '进入执前准备条件满足', '需完成前置程序核心文书与主体核验', 'PRE_PROCEDURE_ONGOING', 'PRE_EXECUTION', 'TASK_COMPLETED', 'HARD', 'PRE_PROCEDURE_CORE_DOCS', 20, 'ENABLED', true),

    -- ═══ 执前准备 → 执行立案中 ═══
      (t_id, 'GATE_PRE_EXEC_TO_EXEC_APP', '执行立案材料齐备', '进入执行立案前需准备立案材料', 'PRE_EXECUTION', 'EXECUTION_APPLICATION', 'TASK_COMPLETED', 'HARD', 'EXECUTION_APPLICATION_PREP', 30, 'ENABLED', true),

    -- ═══ 执行立案中 → 首次执行中 ═══
      (t_id, 'GATE_EXEC_APP_TO_FIRST_ENF', '立案受理回执已确认', '首次执行需已收到受理回执', 'EXECUTION_APPLICATION', 'FIRST_ENFORCEMENT', 'MATERIAL_UPLOADED', 'HARD', 'ENFORCEMENT_ACCEPTANCE_RECEIPT', 40, 'ENABLED', true),

    -- ═══ 首次执行中 → 终本续管中 ═══
      (t_id, 'GATE_FIRST_ENF_TO_POST_TERM_MGMT', '终本材料已归档', '进入终本续管需完成终本裁定归档', 'FIRST_ENFORCEMENT', 'POST_TERMINATION_THIS_TIME_MANAGING', 'MATERIAL_UPLOADED', 'HARD', 'TERMINATION_RULING', 50, 'ENABLED', true),

    -- ═══ 终本续管中 → 恢复执行中 ═══
      (t_id, 'GATE_POST_TERM_MGMT_TO_RESTORED', '恢复执行触发条件满足', '需具备新增可执行线索并完成评估', 'POST_TERMINATION_THIS_TIME_MANAGING', 'RESTORED_ENFORCEMENT', 'CLUE_MIN_COUNT', 'HARD', '1', 60, 'ENABLED', true),

    -- ═══ 恢复执行中 → 执行终结 ═══
      (t_id, 'GATE_RESTORED_TO_POST_TERMINATED', '恢复执行阶段结案材料齐备', '执行终结前应完成结案材料归档', 'RESTORED_ENFORCEMENT', 'POST_TERMINATED_EXECUTION', 'TASK_COMPLETED', 'SOFT', 'RESTORED_ENFORCEMENT_CLOSURE', 70, 'ENABLED', true)
    ON CONFLICT (tenant_id, code) DO NOTHING;

  END LOOP;
END
$$;
