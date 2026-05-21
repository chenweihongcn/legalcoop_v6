-- ═══════════════════════════════════════════════════════════════
-- V032: 经验事项库 (Stage Experience Items)
-- 办案经验沉淀与智能推荐的核心数据表
-- 注意：本迁移历史上使用旧阶段码写入系统内置经验项。
-- 在当前体系中应由后续迁移（如 V040）映射到新 8 主状态，
-- 请勿将本文件作为新环境增量种子模板直接复用。
-- ═══════════════════════════════════════════════════════════════

-- 1. 创建表
CREATE TABLE IF NOT EXISTS tenant_app.stage_experience_items (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id         VARCHAR(50) NOT NULL,
  stage_code        VARCHAR(64) NOT NULL,         -- 适用阶段 (引用 stage_dict)
  case_type_pattern VARCHAR(256) NOT NULL DEFAULT '*',  -- 适用案件类型, '*'=全部
  tag_pattern       JSONB NOT NULL DEFAULT '[]'::jsonb, -- 适用标签模式
  title             VARCHAR(256) NOT NULL,
  description       TEXT NOT NULL DEFAULT '',
  priority          VARCHAR(16) NOT NULL DEFAULT 'MEDIUM', -- HIGH / MEDIUM / LOW
  source_type       VARCHAR(32) NOT NULL DEFAULT 'SYSTEM', -- SYSTEM / PLAYBOOK / MANUAL / RETROSPECTIVE
  source_id         VARCHAR(64),                  -- 来源 playbook/case 的 ID
  usage_count       INT NOT NULL DEFAULT 0,       -- 被采纳次数
  success_rate      DECIMAL(5,2) NOT NULL DEFAULT 0, -- 采纳后案件成功率 (0-100)
  status            VARCHAR(16) NOT NULL DEFAULT 'ENABLED', -- ENABLED / DISABLED / CANDIDATE
  created_by        VARCHAR(64),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. 索引: 按阶段+类型查询 (推荐匹配核心路径)
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_exp_items_stage_type  
    ON tenant_app.stage_experience_items(tenant_id, stage_code, status);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V032__stage_experience_items.sql] CREATE INDEX idx_exp_items_stage_type: %', SQLERRM;
END $$;

-- 3. RLS — 对齐硬约束 16.28
DO $$
BEGIN
  ALTER TABLE tenant_app.stage_experience_items ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V032__stage_experience_items.sql] ALTER TABLE tenant_app.stage_experience_items ENABLE ROW LEV: %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.stage_experience_items FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V032__stage_experience_items.sql] ALTER TABLE tenant_app.stage_experience_items FORCE ROW LEVE: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE POLICY exp_items_tenant_isolation  
    ON tenant_app.stage_experience_items  
    USING (  
      (tenant_id::text = current_setting('app.current_tenant', true))  
      OR (current_setting('app.platform_bypass', true) = 'true')  
    )  
    WITH CHECK (  
      (tenant_id::text = current_setting('app.current_tenant', true))  
      OR (current_setting('app.platform_bypass', true) = 'true')  
    );  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V032__stage_experience_items.sql] CREATE POLICY exp_items_tenant_isolation: %', SQLERRM;
END $$;

-- 4. 为现有所有租户批量插入内置默认经验事项
DO $$
DECLARE
  t_id TEXT;
BEGIN
  FOR t_id IN SELECT tenant_id FROM tenant_app.tenants LOOP

    INSERT INTO tenant_app.stage_experience_items
      (tenant_id, stage_code, case_type_pattern, title, description, priority, source_type, status) VALUES
    -- ═══ 咨询研判阶段 ═══
    (t_id, 'CONSULTATION_ASSESSMENT', '*', '确认委托人核心诉求', '充分了解委托人期望的执行目标和底线，避免后续方向偏差', 'HIGH', 'SYSTEM', 'ENABLED'),
    (t_id, 'CONSULTATION_ASSESSMENT', '*', '初步排查被执行人偿债能力', '通过公开信息初步判断被执行人是否有可供执行的财产', 'HIGH', 'SYSTEM', 'ENABLED'),
    (t_id, 'CONSULTATION_ASSESSMENT', '*', '评估案件时效风险', '确认执行依据是否在有效期内，避免超过申请执行时效', 'MEDIUM', 'SYSTEM', 'ENABLED'),

    -- ═══ 诉前阶段 ═══
    (t_id, 'PRE_LITIGATION', '*', '准备财产保全申请', '对有转移风险的财产及早申请诉前保全，防止资产流失', 'HIGH', 'SYSTEM', 'ENABLED'),
    (t_id, 'PRE_LITIGATION', '*', '梳理证据链完整性', '确保关键证据原件齐全、证据链闭合，特别是合同和交付凭证', 'HIGH', 'SYSTEM', 'ENABLED'),
    (t_id, 'PRE_LITIGATION', '*', '调查被告关联公司', '排查被告是否存在关联公司可能承担连带责任', 'MEDIUM', 'SYSTEM', 'ENABLED'),

    -- ═══ 诉讼/仲裁中阶段 ═══
    (t_id, 'IN_LITIGATION_ARBITRATION', '*', '关注举证期限节点', '严格遵守法院指定的举证期限，避免逾期失权', 'HIGH', 'SYSTEM', 'ENABLED'),
    (t_id, 'IN_LITIGATION_ARBITRATION', '*', '记录庭审要点和法官关注点', '庭审后及时整理法官询问重点和对方抗辩要点，调整策略', 'MEDIUM', 'SYSTEM', 'ENABLED'),

    -- ═══ 生效文书阶段 ═══
    (t_id, 'EFFECTIVE_INSTRUMENT', '*', '核实判决金额与诉请一致性', '仔细核对判决书金额、利息计算方式是否与预期一致', 'HIGH', 'SYSTEM', 'ENABLED'),
    (t_id, 'EFFECTIVE_INSTRUMENT', '*', '评估是否需要上诉', '在上诉期内评估判决结果，决定是否上诉', 'MEDIUM', 'SYSTEM', 'ENABLED'),

    -- ═══ 执行立案前阶段 ═══
    (t_id, 'BEFORE_ENFORCEMENT_FILING', '*', '选择管辖法院', '根据被执行人财产所在地选择最有利的执行法院', 'HIGH', 'SYSTEM', 'ENABLED'),
    (t_id, 'BEFORE_ENFORCEMENT_FILING', '*', '准备财产线索清单', '整理所有已知的被执行人财产线索，附证据支撑', 'HIGH', 'SYSTEM', 'ENABLED'),
    (t_id, 'BEFORE_ENFORCEMENT_FILING', '*', '计算迟延履行利息', '准确计算截至申请执行日的全部应付金额含利息', 'MEDIUM', 'SYSTEM', 'ENABLED'),

    -- ═══ 执行中阶段 ═══
    (t_id, 'IN_ENFORCEMENT', '*', '定期跟进执行法官', '建立与执行法官的沟通节奏，及时了解执行进展', 'HIGH', 'SYSTEM', 'ENABLED'),
    (t_id, 'IN_ENFORCEMENT', '*', '持续补充财产线索', '执行期间持续排查新的可执行财产', 'MEDIUM', 'SYSTEM', 'ENABLED'),
    (t_id, 'IN_ENFORCEMENT', '*', '关注被执行人异议和执行异议之诉', '及时应对被执行人提出的执行异议', 'MEDIUM', 'SYSTEM', 'ENABLED'),

    -- ═══ 终本后阶段 ═══
    (t_id, 'POST_TERMINATION', '*', '建立定期财产排查机制', '每季度排查被执行人是否有新增财产', 'HIGH', 'SYSTEM', 'ENABLED'),
    (t_id, 'POST_TERMINATION', '*', '关注被执行人经营动态', '监控被执行人工商变更、新设企业等动态', 'MEDIUM', 'SYSTEM', 'ENABLED'),

    -- ═══ 恢复执行阶段 ═══
    (t_id, 'RESUME_ENFORCEMENT', '*', '准备新财产线索证据', '整理发现新财产的完整证据链支撑恢复执行申请', 'HIGH', 'SYSTEM', 'ENABLED'),
    (t_id, 'RESUME_ENFORCEMENT', '*', '重新计算执行标的额', '更新计算含新增迟延利息的全部执行标的金额', 'MEDIUM', 'SYSTEM', 'ENABLED')

    ON CONFLICT DO NOTHING;

  END LOOP;
END
$$;
