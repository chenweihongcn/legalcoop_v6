-- ══════════════════════════════════════════════════════════════════════
-- V005__asset_data_migration.sql
-- 财产分类历史数据兼容与迁移脚本 (预构篇)
-- 
-- 适用场景: 将系统原有的老财产记录 (假设旧表为 old_asset_records)
-- 平滑迁移至新的 case_assets 体系中，严格执行新版分类规范。
-- ══════════════════════════════════════════════════════════════════════

-- 1. 将旧数据插入到新的 case_assets 主表
-- 下面假设原有旧表字段包括: id, case_id, tenant_id, asset_name, old_category (旧的文本分类), value, created_at, etc.
-- 如果旧系统直接在案卷表冗余，可通过游标或动态 SQL 收编。这里使用标准 INSERT SELECT 示例。

DO $$
BEGIN
    IF to_regclass('tenant_app.old_asset_records') IS NOT NULL THEN
        EXECUTE $SQL$
INSERT INTO tenant_app.case_assets (
    id, tenant_id, case_id, asset_name, 
    level1_code, level2_code, level3_code,
    ownership_status, control_status, clue_reliability, liquidity_level, disposal_priority,
    estimated_value, created_at
)
SELECT 
    old.id, old.tenant_id, old.case_id, old.asset_name,
    
    -- 【动态分类映射: 一级类目】
    CASE 
        WHEN old.old_category IN ('收入', '网络资金', '银行存款', '现金') OR old.old_category LIKE '%股票%' OR old.old_category LIKE '%理财%' OR old.old_category LIKE '%资金%' OR old.asset_name LIKE '%保险%' OR old.old_category LIKE '%保险%' THEN 'FUND'
        WHEN old.old_category LIKE '%房%' OR old.old_category LIKE '%土地%' THEN 'REAL_ESTATE'
        WHEN old.old_category LIKE '%车%' OR old.old_category LIKE '%设备%' THEN 'MOVABLE'
        WHEN old.old_category IN ('债权', '股权', '知识产权', '投资权益') THEN 'PROPERTY_RIGHTS'
        ELSE 'OTHER_PROPERTY'
    END AS level1_code,
    
    -- 【动态分类映射: 二级类目】
    CASE
        -- 资金类细分
        WHEN old.old_category = '收入' THEN 'FUND_INCOME'
        WHEN old.old_category = '网络资金' THEN 'FUND_NETWORK'
        WHEN old.old_category LIKE '%股票%' OR old.old_category LIKE '%理财%' THEN 
             CASE WHEN old.asset_name LIKE '%保险%' OR old.old_category LIKE '%保险%' THEN 'FUND_INSURANCE' ELSE 'FUND_SECURITIES' END
        WHEN old.old_category = '银行存款' THEN 'FUND_BANK'
        WHEN old.old_category = '现金' THEN 'FUND_CASH'
        WHEN old.old_category LIKE '%资金%' OR old.asset_name LIKE '%保险%' OR old.old_category LIKE '%保险%' THEN 'FUND_OTHER'
        
        -- 不动产类细分
        WHEN old.old_category LIKE '%房%' THEN 'RE_HOUSE'
        WHEN old.old_category LIKE '%土地%' THEN 'RE_LAND'
        
        -- 动产类细分
        WHEN old.old_category LIKE '%车%' THEN 'MV_VEHICLE'
        WHEN old.old_category LIKE '%设备%' THEN 'MV_EQUIPMENT'

        -- 权益类细分
        WHEN old.old_category = '债权' THEN 'PR_DEBT'
        WHEN old.old_category = '股权' THEN 'PR_EQUITY'
        WHEN old.old_category = '知识产权' THEN 'PR_IP'
        WHEN old.old_category = '投资权益' THEN 'PR_INVESTMENT'

        -- 其他情况默认收口到【待人工归类】(此时保证 level1=OTHER_PROPERTY)
        ELSE 'OP_UNCLASSIFIED'
    END AS level2_code,
    
    -- 【动态分类映射: 三级类目】 (历史数据粒度通常到二级，三级统一给定默认或待定)
    CASE 
        WHEN old.old_category = '其他财产' THEN 'OP_UNCLASSIFIED_MANUAL'
        ELSE NULL -- 部分允许不填三级，或后端/触发器补偿
    END AS level3_code,

    -- 【默认核心属性标签 兜底】
    'SOLE' AS ownership_status,             -- 默认被执行人单独所有
    COALESCE(old.control_state, 'DISCOVERED') AS control_status, -- 继承或默认已发现未控制
    'INITIAL' AS clue_reliability,          -- 历史数据默认初步线索
    'UNKNOWN' AS liquidity_level,           -- 变现能力待定
    'NORMAL' AS disposal_priority,          -- 常规优先级
    
    old.value AS estimated_value,
    old.created_at
FROM tenant_app.old_asset_records old
ON CONFLICT DO NOTHING
$SQL$;
    ELSE
        RAISE NOTICE 'Skip V005 legacy import because tenant_app.old_asset_records does not exist';
    END IF;
END
$$;

-- 2. 针对被归入 "其他财产类" 的旧数据，强制写入一条扩展要求核验的记录
-- 打上“待归类提醒”标签。
INSERT INTO tenant_app.case_assets_ext (
    tenant_id, asset_id, ext_data
)
SELECT 
    tenant_id, id, 
    jsonb_build_object(
        'migration_note', '历史数据自动迁移，需人工核对',
        'require_reclassification', true,
        'classify_reason', '【历史系统遗留数据迁移导致】',
        'suggested_target_category', '待业务员复核后明确',
        'clue_maturity', '历史数据录入',
        'next_verify_date', to_char(CURRENT_DATE + interval '7 days', 'YYYY-MM-DD')
    )
FROM tenant_app.case_assets
WHERE level1_code = 'OTHER_PROPERTY'
ON CONFLICT (asset_id) DO UPDATE SET 
    ext_data = case_assets_ext.ext_data || EXCLUDED.ext_data;

-- 3. 记录初始系统迁移的审计日志
INSERT INTO tenant_app.asset_audit_logs (
    tenant_id, asset_id, action_type, new_values, reason, operator_id
)
SELECT 
    tenant_id, id, 'MIGRATE',
    jsonb_build_object('level1', level1_code, 'level2', level2_code, 'level3', level3_code),
    '系统版本升级，历史财产数据自动映射导入',
    'SYSTEM_MIGRATION'
FROM tenant_app.case_assets;
