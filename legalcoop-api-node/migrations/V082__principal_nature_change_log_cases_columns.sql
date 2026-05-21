-- V082: 本金性质可配置字典 + 变更日志表 + cases表新增列
-- 支持：新建案件窗口"标的信息区" + "变更留痕" + "程序识别区"

-- ═══════════════════════════════════════
-- 1. 本金性质字典（平台级 + 租户级）
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS platform_app.principal_nature_dict (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(64) NOT NULL UNIQUE,
    name        VARCHAR(128) NOT NULL,
    sort_order  INT NOT NULL DEFAULT 0,
    status      VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description TEXT,
    built_in    BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_app.principal_nature_dict (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   VARCHAR(64) NOT NULL,
    code        VARCHAR(64) NOT NULL,
    name        VARCHAR(128) NOT NULL,
    sort_order  INT NOT NULL DEFAULT 0,
    status      VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_principal_nature_dict_tenant_code UNIQUE (tenant_id, code)
);

-- RLS
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'principal_nature_dict_tenant_isolation'
                 AND tablename = 'principal_nature_dict' AND schemaname = 'tenant_app') THEN
    ALTER TABLE tenant_app.principal_nature_dict ENABLE ROW LEVEL SECURITY;
    CREATE POLICY principal_nature_dict_tenant_isolation ON tenant_app.principal_nature_dict
      USING (tenant_id = current_setting('app.current_tenant', true));
  END IF;
END $$;

-- 种子数据
INSERT INTO platform_app.principal_nature_dict (code, name, sort_order, description) VALUES
  ('LOAN',            '借款',     1, '民间借贷、借款合同项下本金'),
  ('FINANCIAL_LOAN',  '金融借款', 2, '银行及金融机构贷款本金'),
  ('ENGINEERING',     '工程款',   3, '建设工程价款'),
  ('GOODS',           '货款',     4, '买卖合同项下货款'),
  ('COMPENSATION',    '赔偿款',   5, '损害赔偿金'),
  ('SERVICE_FEE',     '服务费',   6, '服务合同项下费用'),
  ('RENT',            '租金',     7, '租赁合同项下租金'),
  ('INVESTMENT',      '投资款',   8, '投资回报款项'),
  ('LABOR_PAY',       '劳动报酬', 9, '工资、奖金、经济补偿等'),
  ('OTHER',           '其他',     99, '不属于上述分类的其他本金类型')
ON CONFLICT (code) DO NOTHING;

-- ═══════════════════════════════════════
-- 2. 案件字段变更日志表
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.case_field_change_log (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id       VARCHAR(64) NOT NULL,
    tenant_id     VARCHAR(64) NOT NULL,
    field_name    VARCHAR(128) NOT NULL,   -- DB 列名或逻辑字段名
    field_label   VARCHAR(128),            -- 中文显示名
    old_value     TEXT,
    new_value     TEXT,
    change_reason TEXT,
    changed_by    VARCHAR(64),
    changed_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_case_field_change_log_case
    ON tenant_app.case_field_change_log (case_id, changed_at DESC);

-- RLS
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'case_field_change_log_tenant_isolation'
                 AND tablename = 'case_field_change_log' AND schemaname = 'tenant_app') THEN
    ALTER TABLE tenant_app.case_field_change_log ENABLE ROW LEVEL SECURITY;
    CREATE POLICY case_field_change_log_tenant_isolation ON tenant_app.case_field_change_log
      USING (tenant_id = current_setting('app.current_tenant', true));
  END IF;
END $$;

-- ═══════════════════════════════════════
-- 3. cases 表新增列：程序分类 + 本金性质
-- ═══════════════════════════════════════
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='procedure_category_l1')
  THEN
    ALTER TABLE tenant_app.cases ADD COLUMN procedure_category_l1 VARCHAR(64);
    COMMENT ON COLUMN tenant_app.cases.procedure_category_l1 IS '程序一级分类代码(LITIGATION/ARBITRATION/NON_LITIGATION/OTHER_PROCEDURE)';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='procedure_category_l2')
  THEN
    ALTER TABLE tenant_app.cases ADD COLUMN procedure_category_l2 VARCHAR(64);
    COMMENT ON COLUMN tenant_app.cases.procedure_category_l2 IS '程序二级分类代码(CIVIL_LITIGATION等)';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='principal_nature')
  THEN
    ALTER TABLE tenant_app.cases ADD COLUMN principal_nature VARCHAR(64);
    COMMENT ON COLUMN tenant_app.cases.principal_nature IS '本金性质代码(LOAN/ENGINEERING/GOODS等)';
  END IF;
END $$;
