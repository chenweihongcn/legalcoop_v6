-- V20260329_0500: stage-driven intake config for full-process intake

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'current_stage'
    ) THEN
        ALTER TABLE tenant_app.cases ADD COLUMN current_stage VARCHAR(64);
    END IF;
END $$;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'process_stage'
    ) THEN
        UPDATE tenant_app.cases
        SET current_stage = COALESCE(NULLIF(btrim(process_stage), ''), 'CONSULTATION_ASSESSMENT')
        WHERE current_stage IS NULL OR btrim(current_stage) = '';
    ELSE
        UPDATE tenant_app.cases
        SET current_stage = 'CONSULTATION_ASSESSMENT'
        WHERE current_stage IS NULL OR btrim(current_stage) = '';
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS tenant_app.stage_template (
    stage_code              VARCHAR(64) PRIMARY KEY,
    stage_name              VARCHAR(64) NOT NULL,
    stage_desc              TEXT NOT NULL,
    default_task_templates  JSONB NOT NULL DEFAULT '[]'::jsonb,
    sort_order              INTEGER NOT NULL DEFAULT 100,
    enabled                 BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant_app.stage_required_field_rule (
    id              VARCHAR(40) PRIMARY KEY,
    stage_code      VARCHAR(64) NOT NULL,
    intake_mode     VARCHAR(32) NOT NULL,
    required_fields JSONB NOT NULL DEFAULT '[]'::jsonb,
    visible_groups  JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(stage_code, intake_mode)
);

CREATE INDEX IF NOT EXISTS idx_stage_required_field_rule_stage_mode
    ON tenant_app.stage_required_field_rule(stage_code, intake_mode);

ALTER TABLE tenant_app.stage_template ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.stage_template FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS stage_template_tenant_isolation ON tenant_app.stage_template;
CREATE POLICY stage_template_tenant_isolation ON tenant_app.stage_template
    USING (TRUE);

ALTER TABLE tenant_app.stage_required_field_rule ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.stage_required_field_rule FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS stage_required_field_rule_tenant_isolation ON tenant_app.stage_required_field_rule;
CREATE POLICY stage_required_field_rule_tenant_isolation ON tenant_app.stage_required_field_rule
    USING (TRUE);

INSERT INTO tenant_app.stage_template (stage_code, stage_name, stage_desc, default_task_templates, sort_order, enabled)
VALUES
    ('CONSULTATION_ASSESSMENT', '咨询研判', '起始于咨询研判阶段，优先完成事实梳理、证据初筛与可执行性判断。', '["建立案件事实清单", "完成初步风险研判", "确认委托边界"]'::jsonb, 10, TRUE),
    ('PRE_LITIGATION', '诉前', '起始于诉前阶段，重点完成催告、保全策略和立案条件准备。', '["梳理诉前证据", "准备诉前函件", "评估保全路径"]'::jsonb, 20, TRUE),
    ('IN_LITIGATION_ARBITRATION', '诉讼/仲裁中', '案件已进入审理流程，重点关注庭审节点与裁判风险。', '["建立庭审计划", "更新举证目录", "跟踪程序节点"]'::jsonb, 30, TRUE),
    ('EFFECTIVE_INSTRUMENT', '生效文书', '已取得生效文书，重点完成执行条件核验与申请材料准备。', '["核验生效文书要素", "准备执行申请材料", "确认被执行人线索"]'::jsonb, 40, TRUE),
    ('BEFORE_ENFORCEMENT_FILING', '执行立案前', '进入执行立案前阶段，重点完成立案包与财产线索整理。', '["整理立案材料包", "整理财产线索", "核验管辖法院"]'::jsonb, 50, TRUE),
    ('IN_ENFORCEMENT', '执行中', '案件处于执行推进阶段，重点跟进处置进度与回款计划。', '["更新执行进度", "维护财产处置台账", "同步回款预测"]'::jsonb, 60, TRUE),
    ('POST_TERMINATION', '终本后', '已终本，重点维护后续线索和恢复执行触发条件。', '["登记终本原因", "建立后续追踪机制", "周期性复盘线索"]'::jsonb, 70, TRUE),
    ('RESUME_ENFORCEMENT', '恢复执行', '已恢复执行，重点快速复位执行动作并补齐最新材料。', '["补充恢复执行材料", "重启财产查控", "同步恢复执行计划"]'::jsonb, 80, TRUE)
ON CONFLICT (stage_code) DO UPDATE SET
    stage_name = EXCLUDED.stage_name,
    stage_desc = EXCLUDED.stage_desc,
    default_task_templates = EXCLUDED.default_task_templates,
    sort_order = EXCLUDED.sort_order,
    enabled = EXCLUDED.enabled,
    updated_at = now();

INSERT INTO tenant_app.stage_required_field_rule (id, stage_code, intake_mode, required_fields, visible_groups)
VALUES
    ('SRR-CONSULT', 'CONSULTATION_ASSESSMENT', 'FULL_PROCESS', '["caseName","clientName","basicInfo.causeOfAction","subjects"]'::jsonb, '["basic","parties","specialGoal","clueInit"]'::jsonb),
    ('SRR-PRELIT', 'PRE_LITIGATION', 'FULL_PROCESS', '["caseName","clientName","basicInfo.causeOfAction","subjects","legalBasis.docName"]'::jsonb, '["basic","parties","legalBasis","specialGoal","clueInit"]'::jsonb),
    ('SRR-LIT', 'IN_LITIGATION_ARBITRATION', 'FULL_PROCESS', '["caseName","clientName","basicInfo.causeOfAction","subjects","legalBasis.docName","claimItems"]'::jsonb, '["basic","parties","legalBasis","amountItems","feeAgreement","relatedCase","specialGoal","clueInit"]'::jsonb),
    ('SRR-EFF', 'EFFECTIVE_INSTRUMENT', 'FULL_PROCESS', '["caseName","clientName","basicInfo.causeOfAction","subjects","legalBasis.docName","claimItems"]'::jsonb, '["basic","parties","legalBasis","amountItems","feeAgreement","relatedCase","specialGoal","clueInit"]'::jsonb),
    ('SRR-BEFEXEC', 'BEFORE_ENFORCEMENT_FILING', 'FULL_PROCESS', '["caseName","clientName","basicInfo.causeOfAction","subjects","legalBasis.docName","claimItems"]'::jsonb, '["basic","parties","legalBasis","amountItems","feeAgreement","expenses","relatedCase","specialGoal","clueInit"]'::jsonb),
    ('SRR-INEXEC', 'IN_ENFORCEMENT', 'FULL_PROCESS', '["caseName","clientName","basicInfo.causeOfAction","subjects","claimItems"]'::jsonb, '["basic","parties","amountItems","expenses","relatedCase","specialGoal","clueInit"]'::jsonb),
    ('SRR-POSTTERM', 'POST_TERMINATION', 'FULL_PROCESS', '["caseName","clientName","basicInfo.causeOfAction","subjects"]'::jsonb, '["basic","parties","relatedCase","specialGoal","clueInit"]'::jsonb),
    ('SRR-RESUME', 'RESUME_ENFORCEMENT', 'FULL_PROCESS', '["caseName","clientName","basicInfo.causeOfAction","subjects","claimItems"]'::jsonb, '["basic","parties","amountItems","relatedCase","specialGoal","clueInit"]'::jsonb)
ON CONFLICT (stage_code, intake_mode) DO UPDATE SET
    required_fields = EXCLUDED.required_fields,
    visible_groups = EXCLUDED.visible_groups,
    updated_at = now();

GRANT SELECT ON tenant_app.stage_template TO lc_app;
GRANT SELECT ON tenant_app.stage_required_field_rule TO lc_app;
