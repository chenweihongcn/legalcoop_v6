-- V085: 创建程序分支表 tenant_app.proceedings
-- 一个项目(case)下可挂 1~N 个程序分支(proceeding)
-- 每个程序分支是一个独立的法律程序（执行/诉讼/仲裁/保全等）

-- ═══════════════════════════════════════
-- 1. 创建表
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.proceedings (
    id              VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
    tenant_id       VARCHAR(64) NOT NULL,
    case_id         VARCHAR(40) NOT NULL,

    -- 程序分类（对应 procedure_category_dict）
    procedure_category_l1 VARCHAR(64),    -- 一级：LITIGATION / ARBITRATION / NON_LITIGATION / OTHER_PROCEDURE
    procedure_category_l2 VARCHAR(64),    -- 二级：CIVIL_LITIGATION / LABOR_ARBITRATION 等

    -- 基本信息
    proceeding_no   VARCHAR(128),         -- 案号，如 (2026)京0105执1234
    title           VARCHAR(256),         -- 程序标题/描述
    filing_court    VARCHAR(255),         -- 受理法院/仲裁机构
    cause_of_action VARCHAR(255),         -- 案由

    -- 状态
    status          VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',  -- ACTIVE / SUSPENDED / CLOSED
    stage_code      VARCHAR(64),          -- 当前阶段编码（关联 workflow_node）
    is_primary      BOOLEAN NOT NULL DEFAULT FALSE,         -- 是否主程序

    -- 标的金额（程序级）
    principal_amount NUMERIC(18,2),
    currency_code   VARCHAR(8) NOT NULL DEFAULT 'CNY',

    -- 时间
    filed_at        DATE,                 -- 立案日期
    closed_at       DATE,                 -- 结案日期
    close_type      VARCHAR(64),          -- 结案方式

    -- 来源追踪
    source_type     VARCHAR(40) DEFAULT 'MANUAL',  -- MANUAL / MIGRATION / WORKFLOW
    source_record_id VARCHAR(40),

    -- 扩展
    extra_data      JSONB DEFAULT '{}'::jsonb,

    -- 审计
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by      VARCHAR(64),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by      VARCHAR(64)
);

-- ═══════════════════════════════════════
-- 2. 索引
-- ═══════════════════════════════════════
CREATE INDEX IF NOT EXISTS idx_proceedings_tenant_case
    ON tenant_app.proceedings(tenant_id, case_id);

CREATE INDEX IF NOT EXISTS idx_proceedings_status
    ON tenant_app.proceedings(tenant_id, status);

-- ═══════════════════════════════════════
-- 3. RLS
-- ═══════════════════════════════════════
DO $$ BEGIN
    ALTER TABLE tenant_app.proceedings ENABLE ROW LEVEL SECURITY;
    ALTER TABLE tenant_app.proceedings FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'V085: RLS already enabled on proceedings: %', SQLERRM;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'proceedings_tenant_isolation'
                   AND tablename = 'proceedings' AND schemaname = 'tenant_app') THEN
        CREATE POLICY proceedings_tenant_isolation ON tenant_app.proceedings
            AS PERMISSIVE FOR ALL TO public
            USING ((tenant_id::text = current_setting('app.current_tenant', true))
                OR (current_setting('app.platform_bypass', true) = 'true'));
    END IF;
END $$;

-- ═══════════════════════════════════════
-- 4. 数据回填：为每个现有案件创建一条默认程序分支
-- ═══════════════════════════════════════
DO $$ BEGIN
    INSERT INTO tenant_app.proceedings (
        id, tenant_id, case_id,
        procedure_category_l1, procedure_category_l2,
        proceeding_no, title, filing_court, cause_of_action,
        status, is_primary,
        principal_amount, currency_code,
        source_type, created_by
    )
    SELECT
        gen_random_uuid()::varchar,
        c.tenant_id,
        c.id,
        c.procedure_category_l1,
        c.procedure_category_l2,
        c.case_no,
        COALESCE(c.case_title, '默认程序'),
        c.filing_court,
        c.cause_of_action,
        CASE WHEN c.status IN ('ARCHIVED','CLOSED') THEN 'CLOSED' ELSE 'ACTIVE' END,
        TRUE,
        c.principal_amount,
        COALESCE(c.currency_code, 'CNY'),
        'MIGRATION',
        'V085'
    FROM tenant_app.cases c
    WHERE NOT EXISTS (
        SELECT 1 FROM tenant_app.proceedings p WHERE p.case_id = c.id AND p.tenant_id = c.tenant_id
    );
    RAISE NOTICE 'V085: backfilled proceedings from existing cases';
EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'V085: backfill skipped or partial: %', SQLERRM;
END $$;
