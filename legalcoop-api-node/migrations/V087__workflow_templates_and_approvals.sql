-- V087: 工作流模板 + 审批表 + 程序节点实例
-- 对应 02_业务工作流.md §4, §6, §10.2

-- ═══════════════════════════════════════════
-- 1) workflow_approvals（已有后端路由引用，补建表）
-- ═══════════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.workflow_approvals (
  id              BIGSERIAL PRIMARY KEY,
  tenant_id       VARCHAR(40)  NOT NULL,
  case_id         VARCHAR(40),
  task_id         BIGINT,
  action_type     VARCHAR(64)  NOT NULL DEFAULT 'GENERAL',
  title           VARCHAR(512),
  status          VARCHAR(32)  NOT NULL DEFAULT 'DRAFT',
  submitted_by    VARCHAR(40),
  submit_reason   TEXT,
  approver_id     VARCHAR(40),
  approver_name   VARCHAR(128),
  approve_comment TEXT,
  reject_reason   TEXT,
  approved_at     TIMESTAMPTZ,
  rejected_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

ALTER TABLE tenant_app.workflow_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.workflow_approvals FORCE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename='workflow_approvals' AND policyname='p_workflow_approvals_tenant'
  ) THEN
    CREATE POLICY p_workflow_approvals_tenant ON tenant_app.workflow_approvals
      FOR ALL USING (
        (tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_wf_approvals_tenant_case
  ON tenant_app.workflow_approvals(tenant_id, case_id);
CREATE INDEX IF NOT EXISTS idx_wf_approvals_approver
  ON tenant_app.workflow_approvals(approver_id, status);
CREATE INDEX IF NOT EXISTS idx_wf_approvals_submitted
  ON tenant_app.workflow_approvals(submitted_by, status);

-- ═══════════════════════════════════════════
-- 2) workflow_templates — 程序类型工作流模板
--    每种程序类型对应一套模板（平台预置或律所自定义）
-- ═══════════════════════════════════════════
CREATE TABLE IF NOT EXISTS platform_app.workflow_templates (
  id              VARCHAR(40)  PRIMARY KEY,
  procedure_type  VARCHAR(64)  NOT NULL,        -- 对应 procedure_category_l2 或自定义
  template_name   VARCHAR(256) NOT NULL,
  description     TEXT,
  is_default      BOOLEAN      NOT NULL DEFAULT false,
  node_count      INT          NOT NULL DEFAULT 0,
  version         INT          NOT NULL DEFAULT 1,
  status          VARCHAR(32)  NOT NULL DEFAULT 'ACTIVE',  -- ACTIVE / ARCHIVED
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_wf_tpl_type_default
  ON platform_app.workflow_templates(procedure_type) WHERE is_default = true;

-- ═══════════════════════════════════════════
-- 3) workflow_template_nodes — 模板中的节点定义
--    每个节点有权重（用于进度计算）和排序
-- ═══════════════════════════════════════════
CREATE TABLE IF NOT EXISTS platform_app.workflow_template_nodes (
  id              VARCHAR(40)  PRIMARY KEY,
  template_id     VARCHAR(40)  NOT NULL REFERENCES platform_app.workflow_templates(id) ON DELETE CASCADE,
  node_code       VARCHAR(64)  NOT NULL,        -- 如 FILING_PREP, CASE_ACCEPTED
  node_name       VARCHAR(256) NOT NULL,
  description     TEXT,
  weight          INT          NOT NULL DEFAULT 10,  -- 进度权重百分比
  sort_order      INT          NOT NULL DEFAULT 0,
  gate_mode       VARCHAR(16)  NOT NULL DEFAULT 'SOFT',  -- NONE / SOFT / HARD
  required_docs   TEXT[],       -- 该节点需要的文书类型
  auto_tasks      JSONB,        -- 进入该节点时自动生成的任务
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wf_tpl_nodes_tpl
  ON platform_app.workflow_template_nodes(template_id, sort_order);

-- ═══════════════════════════════════════════
-- 4) workflow_template_edges — 节点之间的流转规则
-- ═══════════════════════════════════════════
CREATE TABLE IF NOT EXISTS platform_app.workflow_template_edges (
  id              VARCHAR(40)  PRIMARY KEY,
  template_id     VARCHAR(40)  NOT NULL REFERENCES platform_app.workflow_templates(id) ON DELETE CASCADE,
  from_node_id    VARCHAR(40)  NOT NULL,
  to_node_id      VARCHAR(40)  NOT NULL,
  edge_type       VARCHAR(32)  NOT NULL DEFAULT 'FORWARD',  -- FORWARD / SKIP / ROLLBACK
  condition_expr  TEXT,         -- 可选的流转条件表达式
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wf_tpl_edges_tpl
  ON platform_app.workflow_template_edges(template_id);

-- ═══════════════════════════════════════════
-- 5) proceeding_workflow_instances — 程序分支的工作流实例
--    每个程序分支创建时绑定一个工作流模板实例
-- ═══════════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.proceeding_workflow_instances (
  id              VARCHAR(40)  PRIMARY KEY,
  tenant_id       VARCHAR(40)  NOT NULL,
  proceeding_id   VARCHAR(40)  NOT NULL,
  template_id     VARCHAR(40)  NOT NULL,
  current_node_id VARCHAR(40),                  -- 当前活动节点
  progress        INT          NOT NULL DEFAULT 0,  -- 0-100 进度百分比
  status          VARCHAR(32)  NOT NULL DEFAULT 'ACTIVE',  -- ACTIVE / COMPLETED / SUSPENDED
  started_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  completed_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

ALTER TABLE tenant_app.proceeding_workflow_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.proceeding_workflow_instances FORCE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename='proceeding_workflow_instances' AND policyname='p_pwi_tenant'
  ) THEN
    CREATE POLICY p_pwi_tenant ON tenant_app.proceeding_workflow_instances
      FOR ALL USING (
        (tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
      );
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_pwi_proceeding
  ON tenant_app.proceeding_workflow_instances(proceeding_id);
CREATE INDEX IF NOT EXISTS idx_pwi_tenant
  ON tenant_app.proceeding_workflow_instances(tenant_id, status);

-- ═══════════════════════════════════════════
-- 6) proceeding_node_instances — 程序节点实例（时间线记录）
--    记录每个节点的实际到达/完成时间
-- ═══════════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.proceeding_node_instances (
  id              VARCHAR(40)  PRIMARY KEY,
  tenant_id       VARCHAR(40)  NOT NULL,
  workflow_instance_id VARCHAR(40) NOT NULL,
  template_node_id VARCHAR(40) NOT NULL,        -- 对应 workflow_template_nodes.id
  node_code       VARCHAR(64)  NOT NULL,
  node_name       VARCHAR(256) NOT NULL,
  status          VARCHAR(32)  NOT NULL DEFAULT 'PENDING',  -- PENDING / ACTIVE / COMPLETED / SKIPPED
  sort_order      INT          NOT NULL DEFAULT 0,
  weight          INT          NOT NULL DEFAULT 10,
  reached_at      TIMESTAMPTZ,
  completed_at    TIMESTAMPTZ,
  completed_by    VARCHAR(40),
  note            TEXT,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

ALTER TABLE tenant_app.proceeding_node_instances ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.proceeding_node_instances FORCE ROW LEVEL SECURITY;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename='proceeding_node_instances' AND policyname='p_pni_tenant'
  ) THEN
    CREATE POLICY p_pni_tenant ON tenant_app.proceeding_node_instances
      FOR ALL USING (
        (tenant_id::text = current_setting('app.current_tenant', true))
        OR (current_setting('app.platform_bypass', true) = 'true')
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_pni_wf_instance
  ON tenant_app.proceeding_node_instances(workflow_instance_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_pni_tenant
  ON tenant_app.proceeding_node_instances(tenant_id);

-- ═══════════════════════════════════════════
-- 7) 种子数据：执行程序标准工作流模板（§6.1）
-- ═══════════════════════════════════════════
INSERT INTO platform_app.workflow_templates (id, procedure_type, template_name, description, is_default, node_count, version)
VALUES
  ('WFT-EXEC-001', 'EXECUTION', '执行程序标准流程', '财产执行的标准六节点工作流，权重按§6.1设定', true, 6, 1),
  ('WFT-CIVIL-001', 'CIVIL_LITIGATION', '民事诉讼标准流程', '一审民事诉讼的标准工作流', true, 6, 1),
  ('WFT-ARB-001', 'COMMERCIAL_ARBITRATION', '商事仲裁标准流程', '商事仲裁的标准工作流', true, 5, 1),
  ('WFT-PRESERVE-001', 'PRESERVATION', '保全程序标准流程', '财产保全程序工作流', true, 4, 1)
ON CONFLICT (id) DO NOTHING;

-- 执行程序的六个标准节点（权重来自§6.1）
INSERT INTO platform_app.workflow_template_nodes (id, template_id, node_code, node_name, weight, sort_order, gate_mode, description)
VALUES
  ('WFN-EXEC-01', 'WFT-EXEC-001', 'FILING_PREP',       '立案准备', 10, 1, 'SOFT',  '确认管辖法院、准备执行申请书、整理证据材料'),
  ('WFN-EXEC-02', 'WFT-EXEC-001', 'CASE_ACCEPTED',     '立案受理', 15, 2, 'HARD',  '向法院递交材料、跟踪立案结果、录入正式案号'),
  ('WFN-EXEC-03', 'WFT-EXEC-001', 'FIRST_QUERY',       '首次查控反馈', 20, 3, 'SOFT',  '申请总对总查控、线下调查、登记查控反馈财产'),
  ('WFN-EXEC-04', 'WFT-EXEC-001', 'DISPOSAL_START',    '财产处置启动', 20, 4, 'SOFT',  '选择处置方式（扣划/拍卖/变卖/以物抵债/和解）'),
  ('WFN-EXEC-05', 'WFT-EXEC-001', 'EFFECTIVE_RECOVERY','有效回款',     25, 5, 'SOFT',  '回款到账、办理扣划或拍卖款发放'),
  ('WFN-EXEC-06', 'WFT-EXEC-001', 'PROCEEDING_END',    '程序结束',     10, 6, 'HARD',  '执行完毕/终本/和解结案/终结执行')
ON CONFLICT (id) DO NOTHING;

-- 执行程序的流转边（线性 + 跳跃允许）
INSERT INTO platform_app.workflow_template_edges (id, template_id, from_node_id, to_node_id, edge_type)
VALUES
  ('WFE-EXEC-01', 'WFT-EXEC-001', 'WFN-EXEC-01', 'WFN-EXEC-02', 'FORWARD'),
  ('WFE-EXEC-02', 'WFT-EXEC-001', 'WFN-EXEC-02', 'WFN-EXEC-03', 'FORWARD'),
  ('WFE-EXEC-03', 'WFT-EXEC-001', 'WFN-EXEC-03', 'WFN-EXEC-04', 'FORWARD'),
  ('WFE-EXEC-04', 'WFT-EXEC-001', 'WFN-EXEC-04', 'WFN-EXEC-05', 'FORWARD'),
  ('WFE-EXEC-05', 'WFT-EXEC-001', 'WFN-EXEC-05', 'WFN-EXEC-06', 'FORWARD'),
  -- 跳跃：允许从任意节点直接跳到程序结束（和解结案等）
  ('WFE-EXEC-S1', 'WFT-EXEC-001', 'WFN-EXEC-01', 'WFN-EXEC-06', 'SKIP'),
  ('WFE-EXEC-S2', 'WFT-EXEC-001', 'WFN-EXEC-02', 'WFN-EXEC-06', 'SKIP'),
  ('WFE-EXEC-S3', 'WFT-EXEC-001', 'WFN-EXEC-03', 'WFN-EXEC-06', 'SKIP'),
  ('WFE-EXEC-S4', 'WFT-EXEC-001', 'WFN-EXEC-04', 'WFN-EXEC-06', 'SKIP')
ON CONFLICT (id) DO NOTHING;

-- 民事诉讼标准节点
INSERT INTO platform_app.workflow_template_nodes (id, template_id, node_code, node_name, weight, sort_order, gate_mode, description)
VALUES
  ('WFN-CIVIL-01', 'WFT-CIVIL-001', 'FILING_PREP',      '起诉准备',   10, 1, 'SOFT',  '准备起诉状、证据清单、诉讼费预算'),
  ('WFN-CIVIL-02', 'WFT-CIVIL-001', 'CASE_ACCEPTED',    '立案受理',   15, 2, 'HARD',  '向法院递交起诉材料'),
  ('WFN-CIVIL-03', 'WFT-CIVIL-001', 'EVIDENCE_EXCHANGE','证据交换',   15, 3, 'SOFT',  '举证期限内交换证据'),
  ('WFN-CIVIL-04', 'WFT-CIVIL-001', 'COURT_HEARING',    '开庭审理',   25, 4, 'HARD',  '参加庭审'),
  ('WFN-CIVIL-05', 'WFT-CIVIL-001', 'JUDGMENT',         '判决/裁定',  25, 5, 'SOFT',  '等待判决或裁定'),
  ('WFN-CIVIL-06', 'WFT-CIVIL-001', 'PROCEEDING_END',   '程序结束',   10, 6, 'HARD',  '判决生效/上诉/和解')
ON CONFLICT (id) DO NOTHING;

-- 民事诉讼流转边
INSERT INTO platform_app.workflow_template_edges (id, template_id, from_node_id, to_node_id, edge_type)
VALUES
  ('WFE-CIVIL-01', 'WFT-CIVIL-001', 'WFN-CIVIL-01', 'WFN-CIVIL-02', 'FORWARD'),
  ('WFE-CIVIL-02', 'WFT-CIVIL-001', 'WFN-CIVIL-02', 'WFN-CIVIL-03', 'FORWARD'),
  ('WFE-CIVIL-03', 'WFT-CIVIL-001', 'WFN-CIVIL-03', 'WFN-CIVIL-04', 'FORWARD'),
  ('WFE-CIVIL-04', 'WFT-CIVIL-001', 'WFN-CIVIL-04', 'WFN-CIVIL-05', 'FORWARD'),
  ('WFE-CIVIL-05', 'WFT-CIVIL-001', 'WFN-CIVIL-05', 'WFN-CIVIL-06', 'FORWARD'),
  ('WFE-CIVIL-S1', 'WFT-CIVIL-001', 'WFN-CIVIL-02', 'WFN-CIVIL-06', 'SKIP'),
  ('WFE-CIVIL-S2', 'WFT-CIVIL-001', 'WFN-CIVIL-03', 'WFN-CIVIL-06', 'SKIP')
ON CONFLICT (id) DO NOTHING;

-- 商事仲裁标准节点
INSERT INTO platform_app.workflow_template_nodes (id, template_id, node_code, node_name, weight, sort_order, gate_mode, description)
VALUES
  ('WFN-ARB-01', 'WFT-ARB-001', 'APPLY_PREP',       '申请准备',   15, 1, 'SOFT',  '准备仲裁申请书'),
  ('WFN-ARB-02', 'WFT-ARB-001', 'CASE_ACCEPTED',    '受理',       20, 2, 'HARD',  '仲裁委受理'),
  ('WFN-ARB-03', 'WFT-ARB-001', 'HEARING',          '开庭审理',   25, 3, 'HARD',  '参加仲裁庭审'),
  ('WFN-ARB-04', 'WFT-ARB-001', 'AWARD',            '裁决',       25, 4, 'SOFT',  '等待仲裁裁决'),
  ('WFN-ARB-05', 'WFT-ARB-001', 'PROCEEDING_END',   '程序结束',   15, 5, 'HARD',  '裁决生效/撤销')
ON CONFLICT (id) DO NOTHING;

-- 保全程序标准节点
INSERT INTO platform_app.workflow_template_nodes (id, template_id, node_code, node_name, weight, sort_order, gate_mode, description)
VALUES
  ('WFN-PRES-01', 'WFT-PRESERVE-001', 'APPLY_PREP',      '保全申请准备', 20, 1, 'SOFT',  '准备保全申请书和担保'),
  ('WFN-PRES-02', 'WFT-PRESERVE-001', 'COURT_RULING',    '法院裁定',     30, 2, 'HARD',  '法院审查并作出保全裁定'),
  ('WFN-PRES-03', 'WFT-PRESERVE-001', 'ENFORCEMENT',     '保全执行',     30, 3, 'SOFT',  '冻结/查封/扣押实施'),
  ('WFN-PRES-04', 'WFT-PRESERVE-001', 'PROCEEDING_END',  '程序结束',     20, 4, 'HARD',  '保全到期/解除/续保')
ON CONFLICT (id) DO NOTHING;
