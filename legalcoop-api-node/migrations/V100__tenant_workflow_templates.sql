-- V100: 租户自定义工作流模板
-- 租户可以创建自己的工作流模板（或从平台模板 fork），与 platform_app 模板相互独立

-- 1) 租户工作流模板主表
CREATE TABLE IF NOT EXISTS tenant_app.workflow_templates (
  id                 VARCHAR(40)   PRIMARY KEY DEFAULT 'WFT-T-' || substring(gen_random_uuid()::varchar, 1, 8),
  tenant_id          VARCHAR(40)   NOT NULL,
  procedure_type     VARCHAR(60),                             -- 适用程序类型（可为空=通用）
  template_name      VARCHAR(120)  NOT NULL,
  description        TEXT,
  is_default         BOOLEAN       NOT NULL DEFAULT false,    -- 是否为该 procedure_type 的租户默认
  node_count         INT           NOT NULL DEFAULT 0,
  version            INT           NOT NULL DEFAULT 1,
  status             VARCHAR(20)   NOT NULL DEFAULT 'ACTIVE', -- ACTIVE / ARCHIVED
  source_type        VARCHAR(20)   NOT NULL DEFAULT 'CUSTOM', -- CUSTOM / FORKED_FROM_PLATFORM
  source_template_id VARCHAR(40),                             -- 如果是 fork，记录来源平台模板 id
  created_by         VARCHAR(40),
  created_at         TIMESTAMPTZ   NOT NULL DEFAULT now(),
  updated_at         TIMESTAMPTZ   NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_twt_tenant_type
  ON tenant_app.workflow_templates(tenant_id, procedure_type);
CREATE UNIQUE INDEX IF NOT EXISTS idx_twt_tenant_default
  ON tenant_app.workflow_templates(tenant_id, procedure_type)
  WHERE is_default = true AND status = 'ACTIVE' AND procedure_type IS NOT NULL;

-- 2) 租户工作流模板节点表
CREATE TABLE IF NOT EXISTS tenant_app.workflow_template_nodes (
  id           VARCHAR(40)  PRIMARY KEY DEFAULT 'WFN-T-' || substring(gen_random_uuid()::varchar, 1, 8),
  template_id  VARCHAR(40)  NOT NULL REFERENCES tenant_app.workflow_templates(id) ON DELETE CASCADE,
  node_code    VARCHAR(60)  NOT NULL,
  node_name    VARCHAR(100) NOT NULL,
  weight       INT          NOT NULL DEFAULT 10,
  sort_order   INT          NOT NULL DEFAULT 1,
  gate_mode    VARCHAR(10)  NOT NULL DEFAULT 'SOFT',  -- SOFT / HARD
  description  TEXT,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_twtn_template
  ON tenant_app.workflow_template_nodes(template_id, sort_order);

-- RLS
ALTER TABLE tenant_app.workflow_templates      ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.workflow_template_nodes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS wt_tenant_isolation  ON tenant_app.workflow_templates;
DROP POLICY IF EXISTS wtn_tenant_isolation ON tenant_app.workflow_template_nodes;

CREATE POLICY wt_tenant_isolation  ON tenant_app.workflow_templates
  USING (tenant_id = current_setting('app.current_tenant', true));
CREATE POLICY wtn_tenant_isolation ON tenant_app.workflow_template_nodes
  USING (template_id IN (
    SELECT id FROM tenant_app.workflow_templates
    WHERE tenant_id = current_setting('app.current_tenant', true)
  ));
