-- V080: 程序分类字典表（一级/二级树形结构）
-- 支持：新建案件窗口"程序识别区"三级级联选择

-- ═══════════════════════════════════════
-- 1. platform_app.procedure_category_dict（平台级内置）
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS platform_app.procedure_category_dict (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        VARCHAR(64) NOT NULL UNIQUE,
    name        VARCHAR(128) NOT NULL,
    parent_code VARCHAR(64),          -- NULL=一级分类, 非NULL=二级分类
    level       INT NOT NULL DEFAULT 1,
    sort_order  INT NOT NULL DEFAULT 0,
    status      VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description TEXT,
    built_in    BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ═══════════════════════════════════════
-- 2. tenant_app.procedure_category_dict（租户级覆盖/扩展）
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.procedure_category_dict (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id   VARCHAR(64) NOT NULL,
    code        VARCHAR(64) NOT NULL,
    name        VARCHAR(128) NOT NULL,
    parent_code VARCHAR(64),
    level       INT NOT NULL DEFAULT 1,
    sort_order  INT NOT NULL DEFAULT 0,
    status      VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_proc_cat_dict_tenant_code UNIQUE (tenant_id, code)
);

-- RLS
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'procedure_category_dict_tenant_isolation'
                 AND tablename = 'procedure_category_dict' AND schemaname = 'tenant_app') THEN
    ALTER TABLE tenant_app.procedure_category_dict ENABLE ROW LEVEL SECURITY;
    CREATE POLICY procedure_category_dict_tenant_isolation ON tenant_app.procedure_category_dict
      USING (tenant_id = current_setting('app.current_tenant', true));
  END IF;
END $$;

-- ═══════════════════════════════════════
-- 3. 种子数据：一级分类（4项）+ 二级分类（12项）
-- ═══════════════════════════════════════
INSERT INTO platform_app.procedure_category_dict (code, name, parent_code, level, sort_order, description) VALUES
  -- 一级分类
  ('LITIGATION',      '诉讼', NULL, 1, 1, '各类诉讼程序'),
  ('ARBITRATION',     '仲裁', NULL, 1, 2, '各类仲裁程序'),
  ('NON_LITIGATION',  '非诉', NULL, 1, 3, '非诉讼法律程序'),
  ('OTHER_PROCEDURE', '其他', NULL, 1, 4, '其他法律程序'),

  -- 二级分类 → 诉讼
  ('CIVIL_LITIGATION',    '民事诉讼',   'LITIGATION', 2, 1, '民事争议诉讼程序'),
  ('CRIMINAL_LITIGATION', '刑事诉讼',   'LITIGATION', 2, 2, '刑事案件诉讼程序'),
  ('ADMIN_LITIGATION',    '行政诉讼',   'LITIGATION', 2, 3, '行政争议诉讼程序'),
  ('MARITIME_LITIGATION', '海事诉讼',   'LITIGATION', 2, 4, '海事纠纷诉讼程序'),

  -- 二级分类 → 仲裁
  ('COMMERCIAL_ARBITRATION',    '民商事仲裁', 'ARBITRATION', 2, 1, '民商事争议仲裁'),
  ('LABOR_ARBITRATION',         '劳动仲裁',   'ARBITRATION', 2, 2, '劳动人事争议仲裁'),
  ('INTL_COMMERCIAL_ARBITRATION','国际商事仲裁','ARBITRATION', 2, 3, '涉外商事仲裁'),

  -- 二级分类 → 非诉
  ('PAYMENT_ORDER',         '支付令',             'NON_LITIGATION', 2, 1, '督促程序'),
  ('SECURITY_REALIZATION',  '实现担保物权',       'NON_LITIGATION', 2, 2, '实现担保物权特别程序'),
  ('NOTARIZED_DEBT_EXEC',   '公证债权文书执行',   'NON_LITIGATION', 2, 3, '公证债权文书强制执行'),
  ('JUDICIAL_CONFIRMATION', '司法确认',           'NON_LITIGATION', 2, 4, '调解协议司法确认'),

  -- 二级分类 → 其他
  ('OTHER_PROCEDURE_GENERAL', '其他程序', 'OTHER_PROCEDURE', 2, 1, '不属于上述分类的其他程序')
ON CONFLICT (code) DO NOTHING;
