-- ══════════════════════════════════════════════════════════════════════
-- V004__asset_classification_system.sql
-- 财产分类体系核心数据模型与初始化 (Slice 1.5 强化版)
-- 包含：字典树表、资产记录表、扩展属性表、操作审计日志表、触发器、约束
-- ══════════════════════════════════════════════════════════════════════

-- 创建通用更新时间触发器函数（若已存在则复用，避免非 owner 执行 OR REPLACE 失败）
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'platform_app'
          AND p.proname = 'update_modified_column'
    ) THEN
        EXECUTE $FN$
            CREATE FUNCTION platform_app.update_modified_column()
            RETURNS TRIGGER
            LANGUAGE plpgsql
            AS $BODY$
            BEGIN
                NEW.updated_at = CURRENT_TIMESTAMP;
                RETURN NEW;
            END;
            $BODY$
        $FN$;
    END IF;
END
$$;

-- 1. 财产分类字典表 (支持无限级，当前使用1/2/3级)
CREATE TABLE IF NOT EXISTS platform_app.asset_dicts (
    id SERIAL PRIMARY KEY,
    code VARCHAR(100) NOT NULL UNIQUE,          -- 唯一编码
    name VARCHAR(200) NOT NULL,                 -- 分类名称
    level INT NOT NULL CHECK (level IN (1, 2, 3)), -- 等级限制
    parent_code VARCHAR(100),                   -- 父级编码
    root_category_code VARCHAR(100) NOT NULL,   -- 所属根类目
    sort_order INT DEFAULT 0,                   -- 排序权重
    enabled BOOLEAN DEFAULT true NOT NULL,      -- 是否启用
    built_in BOOLEAN DEFAULT true NOT NULL,     -- 是否内置不可删
    description TEXT,                           -- 类目说明
    extra_config_json JSONB,                    -- 该类目所需的动态扩展字段配置模板
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

DO $$
BEGIN
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_asset_dicts_parent_code ON platform_app.asset_dicts(parent_code);
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'Skip index idx_asset_dicts_parent_code due to insufficient privilege';
    END;

    BEGIN
        CREATE INDEX IF NOT EXISTS idx_asset_dicts_root_code ON platform_app.asset_dicts(root_category_code);
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'Skip index idx_asset_dicts_root_code due to insufficient privilege';
    END;
END
$$;

-- 自动更新 updated_at
DO $$
BEGIN
    BEGIN
        DROP TRIGGER IF EXISTS trg_asset_dicts_updated_at ON platform_app.asset_dicts;
        CREATE TRIGGER trg_asset_dicts_updated_at
        BEFORE UPDATE ON platform_app.asset_dicts
        FOR EACH ROW EXECUTE FUNCTION platform_app.update_modified_column();
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'Skip trigger trg_asset_dicts_updated_at due to insufficient privilege';
    END;
END
$$;

-- 2. 案件财产记录主表
CREATE TABLE IF NOT EXISTS tenant_app.case_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(50) NOT NULL,             
    case_id UUID NOT NULL,                      
    subject_id UUID,                            
    asset_name VARCHAR(500) NOT NULL,           
    
    -- 分类树全路径
    level1_code VARCHAR(100) NOT NULL,
    level2_code VARCHAR(100) NOT NULL,
    level3_code VARCHAR(100),
    
    -- 核心属性标签
    ownership_status VARCHAR(50) NOT NULL,      
    control_status VARCHAR(50) NOT NULL,        
    clue_reliability VARCHAR(50) NOT NULL,      
    liquidity_level VARCHAR(50) NOT NULL,       
    disposal_priority VARCHAR(50) NOT NULL,     
    
    -- 金额估值
    estimated_value DECIMAL(18,2),              
    currency VARCHAR(10) DEFAULT 'CNY',         
    
    -- 来源与登记情况
    source_channel VARCHAR(100),                
    source_note TEXT,                           
    property_description TEXT,                  
    rights_basis TEXT,                          
    
    -- 持有方信息
    holder_name VARCHAR(200),
    holder_id_no VARCHAR(100),
    related_platform_name VARCHAR(200),
    related_account_identifier VARCHAR(200),
    
    status VARCHAR(20) DEFAULT 'ACTIVE',        
    is_deleted BOOLEAN DEFAULT false,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 细化索引覆盖
DO $$
BEGIN
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_case_assets_tenant_case ON tenant_app.case_assets(tenant_id, case_id);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_case_assets_tenant_case due to insufficient privilege';
    END;
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_case_assets_level1 ON tenant_app.case_assets(tenant_id, level1_code);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_case_assets_level1 due to insufficient privilege';
    END;
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_case_assets_level2 ON tenant_app.case_assets(tenant_id, level2_code);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_case_assets_level2 due to insufficient privilege';
    END;
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_case_assets_level3 ON tenant_app.case_assets(tenant_id, level3_code);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_case_assets_level3 due to insufficient privilege';
    END;
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_case_assets_control ON tenant_app.case_assets(tenant_id, control_status);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_case_assets_control due to insufficient privilege';
    END;
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_case_assets_reliability ON tenant_app.case_assets(tenant_id, clue_reliability);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_case_assets_reliability due to insufficient privilege';
    END;
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_case_assets_liquidity ON tenant_app.case_assets(tenant_id, liquidity_level);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_case_assets_liquidity due to insufficient privilege';
    END;
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_case_assets_priority ON tenant_app.case_assets(tenant_id, disposal_priority);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_case_assets_priority due to insufficient privilege';
    END;
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_case_assets_subject ON tenant_app.case_assets(tenant_id, subject_id);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_case_assets_subject due to insufficient privilege';
    END;
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_case_assets_status_del ON tenant_app.case_assets(tenant_id, status, is_deleted);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_case_assets_status_del due to insufficient privilege';
    END;
END
$$;

-- 自动更新 updated_at
DO $$
BEGIN
    BEGIN
        DROP TRIGGER IF EXISTS trg_case_assets_updated_at ON tenant_app.case_assets;
        CREATE TRIGGER trg_case_assets_updated_at
        BEFORE UPDATE ON tenant_app.case_assets
        FOR EACH ROW EXECUTE FUNCTION platform_app.update_modified_column();
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'Skip trigger trg_case_assets_updated_at due to insufficient privilege';
    END;
END
$$;

-- RLS 隔离
DO $$
BEGIN
        BEGIN
                ALTER TABLE tenant_app.case_assets ENABLE ROW LEVEL SECURITY;
                ALTER TABLE tenant_app.case_assets FORCE ROW LEVEL SECURITY;
                DROP POLICY IF EXISTS p_tenant_isolation_v3 ON tenant_app.case_assets;
                CREATE POLICY p_tenant_isolation_v3 ON tenant_app.case_assets
                AS PERMISSIVE FOR ALL TO legalcoop_app
                USING (
                    ((tenant_id)::text = current_setting('app.current_tenant', true))
                    OR (current_setting('app.platform_bypass', true) = 'true')
                )
                WITH CHECK (
                    ((tenant_id)::text = current_setting('app.current_tenant', true))
                    OR (current_setting('app.platform_bypass', true) = 'true')
                );
        EXCEPTION
                WHEN insufficient_privilege THEN
                        RAISE NOTICE 'Skip RLS policy p_tenant_isolation_v3 on tenant_app.case_assets due to insufficient privilege';
        END;
END
$$;

-- 分类树一致性校验触发器 (强制约束 1/2/3 级必须隶属正确)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'tenant_app'
          AND p.proname = 'check_asset_tree_consistency'
    ) THEN
        EXECUTE $FN$
            CREATE FUNCTION tenant_app.check_asset_tree_consistency()
            RETURNS TRIGGER
            LANGUAGE plpgsql
            AS $BODY$
            DECLARE
                lv1_parent VARCHAR;
                lv2_parent VARCHAR;
                lv3_parent VARCHAR;
            BEGIN
                -- 校验 level 2 属于 level 1
                SELECT parent_code INTO lv2_parent FROM platform_app.asset_dicts WHERE code = NEW.level2_code AND level = 2;
                IF lv2_parent IS NULL OR lv2_parent != NEW.level1_code THEN
                    RAISE EXCEPTION 'Category inconsistency: level2_code % does not belong to level1_code %', NEW.level2_code, NEW.level1_code;
                END IF;

                -- 若有 level 3，校验 level 3 属于 level 2
                IF NEW.level3_code IS NOT NULL THEN
                    SELECT parent_code INTO lv3_parent FROM platform_app.asset_dicts WHERE code = NEW.level3_code AND level = 3;
                    IF lv3_parent IS NULL OR lv3_parent != NEW.level2_code THEN
                        RAISE EXCEPTION 'Category inconsistency: level3_code % does not belong to level2_code %', NEW.level3_code, NEW.level2_code;
                    END IF;
                END IF;

                RETURN NEW;
            END;
            $BODY$
        $FN$;
    END IF;
END
$$;

DO $$
BEGIN
    BEGIN
        DROP TRIGGER IF EXISTS trg_check_asset_tree ON tenant_app.case_assets;
        CREATE TRIGGER trg_check_asset_tree
        BEFORE INSERT OR UPDATE ON tenant_app.case_assets
        FOR EACH ROW EXECUTE FUNCTION tenant_app.check_asset_tree_consistency();
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'Skip trigger trg_check_asset_tree due to insufficient privilege';
    END;
END
$$;

-- 3. 财产附加字段扩展表
CREATE TABLE IF NOT EXISTS tenant_app.case_assets_ext (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(50) NOT NULL,
    asset_id UUID NOT NULL UNIQUE REFERENCES tenant_app.case_assets(id) ON DELETE CASCADE, -- 加入 UNIQUE 保证 1:1 或 1:0
    ext_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

DO $$
BEGIN
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_case_assets_ext_asset ON tenant_app.case_assets_ext(asset_id);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_case_assets_ext_asset due to insufficient privilege';
    END;
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_case_assets_ext_json ON tenant_app.case_assets_ext USING GIN (ext_data);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_case_assets_ext_json due to insufficient privilege';
    END;
END
$$;

DO $$
BEGIN
    BEGIN
        DROP TRIGGER IF EXISTS trg_case_assets_ext_updated_at ON tenant_app.case_assets_ext;
        CREATE TRIGGER trg_case_assets_ext_updated_at
        BEFORE UPDATE ON tenant_app.case_assets_ext
        FOR EACH ROW EXECUTE FUNCTION platform_app.update_modified_column();
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'Skip trigger trg_case_assets_ext_updated_at due to insufficient privilege';
    END;
END
$$;

DO $$
BEGIN
    BEGIN
        ALTER TABLE tenant_app.case_assets_ext ENABLE ROW LEVEL SECURITY;
        ALTER TABLE tenant_app.case_assets_ext FORCE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS p_tenant_isolation_v3 ON tenant_app.case_assets_ext;
        CREATE POLICY p_tenant_isolation_v3 ON tenant_app.case_assets_ext
        AS PERMISSIVE FOR ALL TO legalcoop_app
        USING (((tenant_id)::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'))
        WITH CHECK (((tenant_id)::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'Skip RLS policy p_tenant_isolation_v3 on tenant_app.case_assets_ext due to insufficient privilege';
    END;
END
$$;

-- 4. 财产操作与转类审计日志表
CREATE TABLE IF NOT EXISTS tenant_app.asset_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(50) NOT NULL,
    asset_id UUID NOT NULL REFERENCES tenant_app.case_assets(id) ON DELETE CASCADE,
    action_type VARCHAR(50) NOT NULL,           -- CREATE, UPDATE, CLASSIFY_CHANGE, DELETE
    old_values JSONB,                           -- 必须包含: old_level1, old_level2, old_level3
    new_values JSONB,                           -- 必须包含: new_level1, new_level2, new_level3
    reason TEXT,                                -- 转类原因
    operator_id VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

DO $$
BEGIN
    BEGIN
        CREATE INDEX IF NOT EXISTS idx_asset_audit_logs_asset ON tenant_app.asset_audit_logs(asset_id);
    EXCEPTION WHEN insufficient_privilege THEN RAISE NOTICE 'Skip index idx_asset_audit_logs_asset due to insufficient privilege';
    END;
END
$$;

DO $$
BEGIN
    BEGIN
        ALTER TABLE tenant_app.asset_audit_logs ENABLE ROW LEVEL SECURITY;
        ALTER TABLE tenant_app.asset_audit_logs FORCE ROW LEVEL SECURITY;
        DROP POLICY IF EXISTS p_tenant_isolation_v3 ON tenant_app.asset_audit_logs;
        CREATE POLICY p_tenant_isolation_v3 ON tenant_app.asset_audit_logs
        AS PERMISSIVE FOR ALL TO legalcoop_app
        USING (((tenant_id)::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'))
        WITH CHECK (((tenant_id)::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));
    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'Skip RLS policy p_tenant_isolation_v3 on tenant_app.asset_audit_logs due to insufficient privilege';
    END;
END
$$;

-- ══════════════════════════════════════════════════════════════════════
-- 字典初始化: 幂等 UPSERT (ON CONFLICT DO UPDATE)
-- ══════════════════════════════════════════════════════════════════════

INSERT INTO platform_app.asset_dicts (code, name, level, parent_code, root_category_code, sort_order, extra_config_json) VALUES
-- 一级 1: 资金类
('FUND', '资金类', 1, NULL, 'FUND', 10, NULL),
    ('FUND_INCOME', '收入性资金', 2, 'FUND', 'FUND', 110, NULL),
        ('FUND_INCOME_SALARY', '工资收入', 3, 'FUND_INCOME', 'FUND', 1101, NULL),
        ('FUND_INCOME_LABOR', '劳务报酬', 3, 'FUND_INCOME', 'FUND', 1102, NULL),
        ('FUND_INCOME_BIZ', '经营收入', 3, 'FUND_INCOME', 'FUND', 1103, NULL),
        ('FUND_INCOME_RENT', '租金收入', 3, 'FUND_INCOME', 'FUND', 1104, NULL),
        ('FUND_INCOME_PLATFORM', '平台结算收入', 3, 'FUND_INCOME', 'FUND', 1105, NULL),
    ('FUND_BANK', '银行存款', 2, 'FUND', 'FUND', 120, NULL),
        ('FUND_BANK_PERSONAL', '对私账户', 3, 'FUND_BANK', 'FUND', 1201, NULL),
        ('FUND_BANK_CORP', '对公账户', 3, 'FUND_BANK', 'FUND', 1202, NULL),
        ('FUND_BANK_FIXED', '定期存款', 3, 'FUND_BANK', 'FUND', 1203, NULL),
        ('FUND_BANK_MARGIN', '保证金账户', 3, 'FUND_BANK', 'FUND', 1204, NULL),
    ('FUND_CASH', '现金', 2, 'FUND', 'FUND', 130, NULL),
        ('FUND_CASH_PHYSICAL', '实物现金', 3, 'FUND_CASH', 'FUND', 1301, NULL),
        ('FUND_CASH_BIZ', '营业现金', 3, 'FUND_CASH', 'FUND', 1302, NULL),
    ('FUND_NETWORK', '网络资金', 2, 'FUND', 'FUND', 140, NULL),
        ('FUND_NETWORK_ALIPAY', '支付宝', 3, 'FUND_NETWORK', 'FUND', 1401, NULL),
        ('FUND_NETWORK_WECHAT', '微信', 3, 'FUND_NETWORK', 'FUND', 1402, NULL),
        ('FUND_NETWORK_ECOMMERCE', '电商平台余额', 3, 'FUND_NETWORK', 'FUND', 1403, NULL),
        ('FUND_NETWORK_PENDING', '平台待结算款', 3, 'FUND_NETWORK', 'FUND', 1404, NULL),
        ('FUND_NETWORK_WALLET', '数字钱包余额', 3, 'FUND_NETWORK', 'FUND', 1405, NULL),
        ('FUND_NETWORK_OTHER', '其他互联网账户余额', 3, 'FUND_NETWORK', 'FUND', 1406, NULL),
    ('FUND_SECURITIES', '证券及金融产品', 2, 'FUND', 'FUND', 150, NULL),
        ('FUND_SECURITIES_STOCK', '股票', 3, 'FUND_SECURITIES', 'FUND', 1501, NULL),
        ('FUND_SECURITIES_FUND', '基金', 3, 'FUND_SECURITIES', 'FUND', 1502, NULL),
        ('FUND_SECURITIES_BOND', '债券', 3, 'FUND_SECURITIES', 'FUND', 1503, NULL),
        ('FUND_SECURITIES_WMP', '理财产品', 3, 'FUND_SECURITIES', 'FUND', 1504, NULL),
        ('FUND_SECURITIES_FUTURES', '期货资管份额', 3, 'FUND_SECURITIES', 'FUND', 1505, NULL),
        ('FUND_SECURITIES_TRUST', '信托受益份额', 3, 'FUND_SECURITIES', 'FUND', 1506, NULL),
    ('FUND_INSURANCE', '保险现金价值', 2, 'FUND', 'FUND', 160, NULL),
        ('FUND_INSURANCE_POLICY', '保单现金价值', 3, 'FUND_INSURANCE', 'FUND', 1601, NULL),
        ('FUND_INSURANCE_ANNUITY', '年金型保单权益', 3, 'FUND_INSURANCE', 'FUND', 1602, NULL),
    ('FUND_OTHER', '其他资金类资产', 2, 'FUND', 'FUND', 170, NULL),

-- 一级 2: 不动产类
('REAL_ESTATE', '不动产类', 1, NULL, 'REAL_ESTATE', 20, NULL),
    ('RE_HOUSE', '房屋', 2, 'REAL_ESTATE', 'REAL_ESTATE', 210, NULL),
        ('RE_HOUSE_RESIDENTIAL', '住宅', 3, 'RE_HOUSE', 'REAL_ESTATE', 2101, NULL),
        ('RE_HOUSE_SHOP', '商铺', 3, 'RE_HOUSE', 'REAL_ESTATE', 2102, NULL),
        ('RE_HOUSE_OFFICE', '办公楼', 3, 'RE_HOUSE', 'REAL_ESTATE', 2103, NULL),
        ('RE_HOUSE_FACTORY', '厂房', 3, 'RE_HOUSE', 'REAL_ESTATE', 2104, NULL),
        ('RE_HOUSE_WAREHOUSE', '仓储', 3, 'RE_HOUSE', 'REAL_ESTATE', 2105, NULL),
        ('RE_HOUSE_PARKING', '车位', 3, 'RE_HOUSE', 'REAL_ESTATE', 2106, NULL),
    ('RE_LAND', '土地使用权', 2, 'REAL_ESTATE', 'REAL_ESTATE', 220, NULL),
        ('RE_LAND_RESIDENTIAL', '住宅用地', 3, 'RE_LAND', 'REAL_ESTATE', 2201, NULL),
        ('RE_LAND_INDUSTRIAL', '工业用地', 3, 'RE_LAND', 'REAL_ESTATE', 2202, NULL),
        ('RE_LAND_COMMERCIAL', '商业用地', 3, 'RE_LAND', 'REAL_ESTATE', 2203, NULL),
    ('RE_WIP', '在建工程', 2, 'REAL_ESTATE', 'REAL_ESTATE', 230, NULL),
        ('RE_WIP_PROJECT', '在建项目权益', 3, 'RE_WIP', 'REAL_ESTATE', 2301, NULL),
        ('RE_WIP_BUILDING', '未完工建筑物', 3, 'RE_WIP', 'REAL_ESTATE', 2302, NULL),
    ('RE_SHARE', '不动产共有份额', 2, 'REAL_ESTATE', 'REAL_ESTATE', 240, NULL),
        ('RE_SHARE_JOINT', '共有产权份额', 3, 'RE_SHARE', 'REAL_ESTATE', 2401, NULL),
        ('RE_SHARE_PROPORTIONAL', '按份共有份额', 3, 'RE_SHARE', 'REAL_ESTATE', 2402, NULL),
    ('RE_INCOME_RIGHT', '不动产收益权', 2, 'REAL_ESTATE', 'REAL_ESTATE', 250, NULL),
        ('RE_INCOME_RENT', '租金收益权', 3, 'RE_INCOME_RIGHT', 'REAL_ESTATE', 2501, NULL),
        ('RE_INCOME_BIZ', '经营收益权', 3, 'RE_INCOME_RIGHT', 'REAL_ESTATE', 2502, NULL),
    ('RE_OTHER', '其他不动产权益', 2, 'REAL_ESTATE', 'REAL_ESTATE', 260, NULL),

-- 一级 3: 动产类
('MOVABLE', '动产类', 1, NULL, 'MOVABLE', 30, NULL),
    ('MV_VEHICLE', '机动车/交通工具', 2, 'MOVABLE', 'MOVABLE', 310, NULL),
        ('MV_VEHICLE_CAR', '小汽车', 3, 'MV_VEHICLE', 'MOVABLE', 3101, NULL),
        ('MV_VEHICLE_TRUCK', '货车', 3, 'MV_VEHICLE', 'MOVABLE', 3102, NULL),
        ('MV_VEHICLE_BUS', '客车', 3, 'MV_VEHICLE', 'MOVABLE', 3103, NULL),
        ('MV_VEHICLE_SHIP', '船舶', 3, 'MV_VEHICLE', 'MOVABLE', 3104, NULL),
        ('MV_VEHICLE_ENGINEERING', '工程车辆', 3, 'MV_VEHICLE', 'MOVABLE', 3105, NULL),
    ('MV_EQUIPMENT', '机器设备', 2, 'MOVABLE', 'MOVABLE', 320, NULL),
        ('MV_EQUIPMENT_PROD', '生产设备', 3, 'MV_EQUIPMENT', 'MOVABLE', 3201, NULL),
        ('MV_EQUIPMENT_OFFICE', '办公设备', 3, 'MV_EQUIPMENT', 'MOVABLE', 3202, NULL),
        ('MV_EQUIPMENT_SPECIAL', '专用设备', 3, 'MV_EQUIPMENT', 'MOVABLE', 3203, NULL),
        ('MV_EQUIPMENT_MOLD', '模具生产线', 3, 'MV_EQUIPMENT', 'MOVABLE', 3204, NULL),
    ('MV_RAW_MATERIAL', '原材料', 2, 'MOVABLE', 'MOVABLE', 330, NULL),
        ('MV_RAW_INDUSTRIAL', '工业原料', 3, 'MV_RAW_MATERIAL', 'MOVABLE', 3301, NULL),
        ('MV_RAW_BUILDING', '建筑材料', 3, 'MV_RAW_MATERIAL', 'MOVABLE', 3302, NULL),
    ('MV_PRODUCT', '半成品/成品', 2, 'MOVABLE', 'MOVABLE', 340, NULL),
        ('MV_PRODUCT_SEMI', '半成品', 3, 'MV_PRODUCT', 'MOVABLE', 3401, NULL),
        ('MV_PRODUCT_FINISHED', '成品', 3, 'MV_PRODUCT', 'MOVABLE', 3402, NULL),
    ('MV_INVENTORY', '库存商品', 2, 'MOVABLE', 'MOVABLE', 350, NULL),
        ('MV_INVENTORY_GENERAL', '一般库存', 3, 'MV_INVENTORY', 'MOVABLE', 3501, NULL),
        ('MV_INVENTORY_ECOMMERCE', '电商库存', 3, 'MV_INVENTORY', 'MOVABLE', 3502, NULL),
    ('MV_VALUABLE', '贵重物品', 2, 'MOVABLE', 'MOVABLE', 360, NULL),
        ('MV_VALUABLE_JEWELRY', '黄金珠宝', 3, 'MV_VALUABLE', 'MOVABLE', 3601, NULL),
        ('MV_VALUABLE_ART', '艺术收藏', 3, 'MV_VALUABLE', 'MOVABLE', 3602, NULL),
        ('MV_VALUABLE_LUXURY', '奢侈品', 3, 'MV_VALUABLE', 'MOVABLE', 3603, NULL),
    ('MV_OTHER', '其他动产', 2, 'MOVABLE', 'MOVABLE', 370, NULL),

-- 一级 4: 财产性权益类
('PROPERTY_RIGHTS', '财产性权益类', 1, NULL, 'PROPERTY_RIGHTS', 40, NULL),
    ('PR_DEBT', '债权', 2, 'PROPERTY_RIGHTS', 'PROPERTY_RIGHTS', 410, NULL),
        ('PR_DEBT_LOAN', '借款债权', 3, 'PR_DEBT', 'PROPERTY_RIGHTS', 4101, NULL),
        ('PR_DEBT_MATURED', '到期债权', 3, 'PR_DEBT', 'PROPERTY_RIGHTS', 4102, NULL),
        ('PR_DEBT_RENT', '租金债权', 3, 'PR_DEBT', 'PROPERTY_RIGHTS', 4103, NULL),
        ('PR_DEBT_PROJECT', '工程款债权', 3, 'PR_DEBT', 'PROPERTY_RIGHTS', 4104, NULL),
    ('PR_AR', '应收账款', 2, 'PROPERTY_RIGHTS', 'PROPERTY_RIGHTS', 420, NULL),
        ('PR_AR_GENERAL', '一般应收账款', 3, 'PR_AR', 'PROPERTY_RIGHTS', 4201, NULL),
        ('PR_AR_PLATFORM', '平台应收款', 3, 'PR_AR', 'PROPERTY_RIGHTS', 4202, NULL),
        ('PR_AR_PROJECT', '工程应收款', 3, 'PR_AR', 'PROPERTY_RIGHTS', 4203, NULL),
    ('PR_EQUITY', '股权', 2, 'PROPERTY_RIGHTS', 'PROPERTY_RIGHTS', 430, NULL),
        ('PR_EQUITY_LLC', '有限责任公司股权', 3, 'PR_EQUITY', 'PROPERTY_RIGHTS', 4301, NULL),
        ('PR_EQUITY_UNLISTED', '非上市股份', 3, 'PR_EQUITY', 'PROPERTY_RIGHTS', 4302, NULL),
        ('PR_EQUITY_PARTNERSHIP', '合伙份额', 3, 'PR_EQUITY', 'PROPERTY_RIGHTS', 4303, NULL),
    ('PR_INVESTMENT', '投资权益', 2, 'PROPERTY_RIGHTS', 'PROPERTY_RIGHTS', 440, NULL),
        ('PR_INVESTMENT_FUND', '基金份额', 3, 'PR_INVESTMENT', 'PROPERTY_RIGHTS', 4401, NULL),
        ('PR_INVESTMENT_PE', '私募份额', 3, 'PR_INVESTMENT', 'PROPERTY_RIGHTS', 4402, NULL),
        ('PR_INVESTMENT_TRUST', '信托受益权', 3, 'PR_INVESTMENT', 'PROPERTY_RIGHTS', 4403, NULL),
    ('PR_DIVIDEND', '分红收益权', 2, 'PROPERTY_RIGHTS', 'PROPERTY_RIGHTS', 450, NULL),
        ('PR_DIVIDEND_SHAREHOLDER', '股东分红权', 3, 'PR_DIVIDEND', 'PROPERTY_RIGHTS', 4501, NULL),
        ('PR_DIVIDEND_INVESTMENT', '投资收益分配权', 3, 'PR_DIVIDEND', 'PROPERTY_RIGHTS', 4502, NULL),
    ('PR_IP', '知识产权', 2, 'PROPERTY_RIGHTS', 'PROPERTY_RIGHTS', 460, NULL),
        ('PR_IP_TRADEMARK', '商标权', 3, 'PR_IP', 'PROPERTY_RIGHTS', 4601, NULL),
        ('PR_IP_PATENT', '专利权', 3, 'PR_IP', 'PROPERTY_RIGHTS', 4602, NULL),
        ('PR_IP_COPYRIGHT', '著作权', 3, 'PR_IP', 'PROPERTY_RIGHTS', 4603, NULL),
        ('PR_IP_SOFTWARE', '软件著作权', 3, 'PR_IP', 'PROPERTY_RIGHTS', 4604, NULL),
        ('PR_IP_DOMAIN', '域名', 3, 'PR_IP', 'PROPERTY_RIGHTS', 4605, NULL),
    ('PR_CONTRACT_RIGHTS', '合同收益权', 2, 'PROPERTY_RIGHTS', 'PROPERTY_RIGHTS', 470, NULL),
        ('PR_CONTRACT_FRANCHISE', '特许经营收益权', 3, 'PR_CONTRACT_RIGHTS', 'PROPERTY_RIGHTS', 4701, NULL),
        ('PR_CONTRACT_DEMOLITION', '拆迁补偿权益', 3, 'PR_CONTRACT_RIGHTS', 'PROPERTY_RIGHTS', 4702, NULL),
        ('PR_CONTRACT_SETTLEMENT', '工程结算收益权', 3, 'PR_CONTRACT_RIGHTS', 'PROPERTY_RIGHTS', 4703, NULL),
    ('PR_OTHER', '其他无形财产权益', 2, 'PROPERTY_RIGHTS', 'PROPERTY_RIGHTS', 480, NULL),

-- 一级 5: 其他财产类 (附加额外扩展校验必填模板)
('OTHER_PROPERTY', '其他财产类', 1, NULL, 'OTHER_PROPERTY', 50, 
    '{"requiredExtFields":["classify_reason","suggested_target_category","clue_maturity","next_verify_date"]}'::jsonb),
    ('OP_PENDING_VERIFY', '待核验财产线索', 2, 'OTHER_PROPERTY', 'OTHER_PROPERTY', 510, NULL),
        ('OP_PENDING_INITIAL', '初录线索', 3, 'OP_PENDING_VERIFY', 'OTHER_PROPERTY', 5101, NULL),
    ('OP_MIXED', '混合型财产', 2, 'OTHER_PROPERTY', 'OTHER_PROPERTY', 520, NULL),
        ('OP_MIXED_COMPLEX', '权属复杂财产', 3, 'OP_MIXED', 'OTHER_PROPERTY', 5201, NULL),
    ('OP_DIGITAL_NEW', '新型数字化财产', 2, 'OTHER_PROPERTY', 'OTHER_PROPERTY', 530, NULL),
        ('OP_DIGITAL_RIGHTS', '新型数字权益', 3, 'OP_DIGITAL_NEW', 'OTHER_PROPERTY', 5301, NULL),
    ('OP_UNCLASSIFIED', '暂未归类财产', 2, 'OTHER_PROPERTY', 'OTHER_PROPERTY', 540, NULL),
        ('OP_UNCLASSIFIED_MANUAL', '待人工归类', 3, 'OP_UNCLASSIFIED', 'OTHER_PROPERTY', 5401, NULL)
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    parent_code = EXCLUDED.parent_code,
    root_category_code = EXCLUDED.root_category_code,
    sort_order = EXCLUDED.sort_order,
    extra_config_json = EXCLUDED.extra_config_json,
    updated_at = CURRENT_TIMESTAMP;
