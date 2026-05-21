-- V114__platform_pac_asset_code_mapping.sql
-- Goal:
-- 1) Establish a single platform-owned compatibility mapping layer from legacy asset codes to PAC.
-- 2) Seed deterministic whitelist mappings for V004 asset_dicts, property_dict built-ins, and DEFAULT_PROPERTY fallbacks.
-- 3) Route ambiguous, tenant-custom, and unknown legacy codes into the PAC manual-review bucket.
-- 4) Keep all runtime endpoints untouched; this migration only prepares shared read-resolution metadata.

BEGIN;

SELECT set_config('app.platform_bypass', 'true', true);

CREATE SCHEMA IF NOT EXISTS platform_app;

CREATE TABLE IF NOT EXISTS platform_app.pac_asset_code_mapping (
  source_system              VARCHAR(64)  NOT NULL,
  source_code                VARCHAR(128) NOT NULL,
  source_name_zh             VARCHAR(128) NOT NULL,
  source_level               INTEGER,
  source_parent_code         VARCHAR(128),
  source_root_code           VARCHAR(128),
  target_pac_category_code   VARCHAR(32)  NOT NULL,
  target_pac_type_code       VARCHAR(64)  NOT NULL,
  mapping_kind               VARCHAR(32)  NOT NULL DEFAULT 'DIRECT',
  confidence_level           VARCHAR(16)  NOT NULL DEFAULT 'HIGH',
  review_required            BOOLEAN      NOT NULL DEFAULT FALSE,
  enabled                    BOOLEAN      NOT NULL DEFAULT TRUE,
  built_in                   BOOLEAN      NOT NULL DEFAULT TRUE,
  reason                     TEXT         NOT NULL,
  mapping_version            VARCHAR(32)  NOT NULL DEFAULT 'PAC_MAPPING_V1',
  created_at                 TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at                 TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT pk_pac_asset_code_mapping
    PRIMARY KEY (source_system, source_code),
  CONSTRAINT fk_pac_asset_code_mapping_category
    FOREIGN KEY (target_pac_category_code)
    REFERENCES platform_app.pac_asset_category_dict(pac_category_code)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  CONSTRAINT fk_pac_asset_code_mapping_type
    FOREIGN KEY (target_pac_type_code)
    REFERENCES platform_app.pac_asset_type_dict(pac_type_code)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  CONSTRAINT chk_pac_asset_code_mapping_source_system
    CHECK (
      source_system IN (
        'PAC_NATIVE',
        'V004_ASSET_DICT',
        'PROPERTY_DICT',
        'DEFAULT_PROPERTY',
        'TENANT_CUSTOM_PROPERTY_DICT',
        'UNKNOWN_LEGACY'
      )
    ),
  CONSTRAINT chk_pac_asset_code_mapping_source_code_upper
    CHECK (source_code = UPPER(source_code)),
  CONSTRAINT chk_pac_asset_code_mapping_source_level
    CHECK (source_level IS NULL OR source_level BETWEEN 1 AND 3),
  CONSTRAINT chk_pac_asset_code_mapping_target_prefix
    CHECK (POSITION(target_pac_category_code || '_' IN target_pac_type_code) = 1),
  CONSTRAINT chk_pac_asset_code_mapping_mapping_kind
    CHECK (mapping_kind IN ('NATIVE', 'DIRECT', 'ROLLUP', 'MANUAL_REVIEW', 'DEFAULT_POLICY')),
  CONSTRAINT chk_pac_asset_code_mapping_confidence
    CHECK (confidence_level IN ('HIGH', 'MEDIUM', 'LOW')),
  CONSTRAINT chk_pac_asset_code_mapping_manual_bucket
    CHECK (
      mapping_kind NOT IN ('MANUAL_REVIEW', 'DEFAULT_POLICY')
      OR (
        review_required = TRUE
        AND target_pac_category_code = 'PAC_OP'
        AND target_pac_type_code = 'PAC_OP_MANUAL_REVIEW'
      )
    )
);

COMMENT ON TABLE platform_app.pac_asset_code_mapping IS 'PAC compatibility mapping source-of-truth for legacy asset/property/default codes.';
COMMENT ON COLUMN platform_app.pac_asset_code_mapping.source_system IS 'Code source namespace: PAC_NATIVE / V004_ASSET_DICT / PROPERTY_DICT / DEFAULT_PROPERTY / default manual-review policies.';
COMMENT ON COLUMN platform_app.pac_asset_code_mapping.mapping_kind IS 'NATIVE=PAC native type, DIRECT=exact whitelist, ROLLUP=parent/generalized whitelist, MANUAL_REVIEW/DEFAULT_POLICY=forced PAC_OP_MANUAL_REVIEW.';

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_pac_asset_code_mapping_target
    ON platform_app.pac_asset_code_mapping(target_pac_category_code, target_pac_type_code, source_system);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V114] create idx_pac_asset_code_mapping_target: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_pac_asset_code_mapping_source_root
    ON platform_app.pac_asset_code_mapping(source_system, source_root_code, source_parent_code, source_code);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V114] create idx_pac_asset_code_mapping_source_root: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_pac_asset_code_mapping_review
    ON platform_app.pac_asset_code_mapping(review_required, enabled, source_system);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V114] create idx_pac_asset_code_mapping_review: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF to_regprocedure('platform_app.update_modified_column()') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_set_pac_asset_code_mapping_updated_at ON platform_app.pac_asset_code_mapping;
    CREATE TRIGGER trg_set_pac_asset_code_mapping_updated_at
      BEFORE UPDATE ON platform_app.pac_asset_code_mapping
      FOR EACH ROW
      EXECUTE FUNCTION platform_app.update_modified_column();
  END IF;
END $$;

INSERT INTO platform_app.pac_asset_code_mapping (
  source_system, source_code, source_name_zh,
  source_level, source_parent_code, source_root_code,
  target_pac_category_code, target_pac_type_code,
  mapping_kind, confidence_level, review_required,
  enabled, built_in, reason, mapping_version
)
SELECT
  'PAC_NATIVE' AS source_system,
  t.pac_type_code AS source_code,
  COALESCE(t.display_name_zh, t.name_zh) AS source_name_zh,
  2 AS source_level,
  t.pac_category_code AS source_parent_code,
  t.pac_category_code AS source_root_code,
  t.pac_category_code AS target_pac_category_code,
  t.pac_type_code AS target_pac_type_code,
  'NATIVE' AS mapping_kind,
  'HIGH' AS confidence_level,
  t.review_required_by_default AS review_required,
  TRUE AS enabled,
  TRUE AS built_in,
  'PAC 原生二级类型码直接指向自身，无需经过旧码兼容推断。' AS reason,
  'PAC_MAPPING_V1' AS mapping_version
FROM platform_app.pac_asset_type_dict t
ON CONFLICT (source_system, source_code) DO UPDATE SET
  source_name_zh = EXCLUDED.source_name_zh,
  source_level = EXCLUDED.source_level,
  source_parent_code = EXCLUDED.source_parent_code,
  source_root_code = EXCLUDED.source_root_code,
  target_pac_category_code = EXCLUDED.target_pac_category_code,
  target_pac_type_code = EXCLUDED.target_pac_type_code,
  mapping_kind = EXCLUDED.mapping_kind,
  confidence_level = EXCLUDED.confidence_level,
  review_required = EXCLUDED.review_required,
  enabled = EXCLUDED.enabled,
  built_in = EXCLUDED.built_in,
  reason = EXCLUDED.reason,
  mapping_version = EXCLUDED.mapping_version,
  updated_at = NOW();

WITH v004_resolved AS (
  SELECT
    d.code AS source_code,
    d.name AS source_name_zh,
    d.level AS source_level,
    d.parent_code AS source_parent_code,
    d.root_category_code AS source_root_code,
    CASE
      WHEN d.code IN (
        'FUND', 'REAL_ESTATE', 'MOVABLE', 'PROPERTY_RIGHTS', 'OTHER_PROPERTY',
        'FUND_INCOME', 'FUND_NETWORK', 'FUND_SECURITIES', 'FUND_INSURANCE', 'FUND_OTHER',
        'RE_INCOME_RIGHT', 'MV_VEHICLE', 'MV_PRODUCT',
        'PR_DEBT', 'PR_EQUITY', 'PR_INVESTMENT', 'PR_CONTRACT_RIGHTS', 'PR_OTHER',
        'OP_UNCLASSIFIED', 'OP_UNCLASSIFIED_MANUAL'
      ) THEN 'PAC_OP_MANUAL_REVIEW'
      WHEN d.code IN ('FUND_INCOME_SALARY', 'FUND_INCOME_LABOR') THEN 'PAC_IB_WAGE_SERVICE'
      WHEN d.code IN ('FUND_INCOME_BIZ', 'RE_INCOME_BIZ') THEN 'PAC_IB_BUSINESS'
      WHEN d.code IN ('FUND_INCOME_RENT', 'RE_INCOME_RENT') THEN 'PAC_IB_RENT_USE'
      WHEN d.code IN ('FUND_INCOME_PLATFORM', 'FUND_NETWORK_PENDING') THEN 'PAC_IB_PLATFORM'
      WHEN d.code IN ('FUND_BANK', 'FUND_BANK_PERSONAL', 'FUND_BANK_CORP', 'FUND_BANK_FIXED') THEN 'PAC_FA_BANK'
      WHEN d.code = 'FUND_BANK_MARGIN' THEN 'PAC_FA_MARGIN_ESCROW'
      WHEN d.code IN ('FUND_CASH', 'FUND_CASH_PHYSICAL', 'FUND_CASH_BIZ') THEN 'PAC_FA_CASH'
      WHEN d.code IN ('FUND_NETWORK_ALIPAY', 'FUND_NETWORK_WECHAT', 'FUND_NETWORK_ECOMMERCE', 'FUND_NETWORK_WALLET', 'FUND_NETWORK_OTHER') THEN 'PAC_FA_PAYMENT'
      WHEN d.code = 'FUND_SECURITIES_STOCK' THEN 'PAC_EI_SECURITIES_HOLDING'
      WHEN d.code = 'FUND_SECURITIES_FUND' THEN 'PAC_EI_FUND_PRIVATE'
      WHEN d.code = 'FUND_SECURITIES_BOND' THEN 'PAC_FI_FIXED_INCOME'
      WHEN d.code = 'FUND_SECURITIES_WMP' THEN 'PAC_FI_WEALTH_AM'
      WHEN d.code = 'FUND_SECURITIES_FUTURES' THEN 'PAC_FI_OTHER_FINANCIAL'
      WHEN d.code = 'FUND_SECURITIES_TRUST' THEN 'PAC_EI_TRUST_AM'
      WHEN d.code = 'FUND_INSURANCE_POLICY' THEN 'PAC_FI_INSURANCE'
      WHEN d.code = 'FUND_INSURANCE_ANNUITY' THEN 'PAC_FI_ANNUITY'
      WHEN d.code IN ('RE_HOUSE', 'RE_HOUSE_RESIDENTIAL', 'RE_HOUSE_SHOP', 'RE_HOUSE_OFFICE', 'RE_HOUSE_FACTORY', 'RE_HOUSE_WAREHOUSE', 'RE_HOUSE_PARKING') THEN 'PAC_RE_BUILDING'
      WHEN d.code IN ('RE_LAND', 'RE_LAND_RESIDENTIAL', 'RE_LAND_INDUSTRIAL', 'RE_LAND_COMMERCIAL') THEN 'PAC_RE_LAND'
      WHEN d.code IN ('RE_WIP', 'RE_WIP_PROJECT', 'RE_WIP_BUILDING') THEN 'PAC_RE_CONSTRUCTION'
      WHEN d.code IN ('RE_SHARE', 'RE_SHARE_JOINT', 'RE_SHARE_PROPORTIONAL') THEN 'PAC_RE_SHARE'
      WHEN d.code = 'RE_OTHER' THEN 'PAC_RE_OTHER'
      WHEN d.code = 'MV_VEHICLE_CAR' THEN 'PAC_TR_MOTOR'
      WHEN d.code IN ('MV_VEHICLE_TRUCK', 'MV_VEHICLE_BUS', 'MV_VEHICLE_ENGINEERING') THEN 'PAC_TR_OPERATING_SPECIAL'
      WHEN d.code = 'MV_VEHICLE_SHIP' THEN 'PAC_TR_OTHER'
      WHEN d.code IN ('MV_EQUIPMENT', 'MV_EQUIPMENT_PROD') THEN 'PAC_ME_EQUIPMENT'
      WHEN d.code = 'MV_EQUIPMENT_OFFICE' THEN 'PAC_ME_OFFICE_ELECTRONIC'
      WHEN d.code IN ('MV_EQUIPMENT_SPECIAL', 'MV_EQUIPMENT_MOLD') THEN 'PAC_ME_SPECIAL_ENGINEERING'
      WHEN d.code IN ('MV_RAW_MATERIAL', 'MV_RAW_INDUSTRIAL', 'MV_RAW_BUILDING') THEN 'PAC_IG_RAW'
      WHEN d.code = 'MV_PRODUCT_SEMI' THEN 'PAC_IG_SEMI'
      WHEN d.code IN ('MV_PRODUCT_FINISHED', 'MV_INVENTORY', 'MV_INVENTORY_GENERAL') THEN 'PAC_IG_FINISHED_INVENTORY'
      WHEN d.code = 'MV_INVENTORY_ECOMMERCE' THEN 'PAC_IG_PLATFORM_GOODS'
      WHEN d.code IN ('MV_VALUABLE', 'MV_VALUABLE_JEWELRY', 'MV_VALUABLE_ART', 'MV_VALUABLE_LUXURY') THEN 'PAC_ME_VALUABLE'
      WHEN d.code = 'MV_OTHER' THEN 'PAC_ME_OTHER'
      WHEN d.code IN ('PR_DEBT_LOAN', 'PR_DEBT_MATURED') THEN 'PAC_RR_GENERAL_CLAIM'
      WHEN d.code IN ('PR_DEBT_RENT', 'PR_DEBT_PROJECT', 'PR_CONTRACT_SETTLEMENT') THEN 'PAC_RR_OPERATION_CLAIM'
      WHEN d.code IN ('PR_AR', 'PR_AR_GENERAL', 'PR_AR_PLATFORM', 'PR_AR_PROJECT') THEN 'PAC_RR_AR'
      WHEN d.code IN ('PR_EQUITY_LLC', 'PR_EQUITY_UNLISTED') THEN 'PAC_EI_COMPANY_EQUITY'
      WHEN d.code = 'PR_EQUITY_PARTNERSHIP' THEN 'PAC_EI_CAPITAL_SHARE'
      WHEN d.code IN ('PR_INVESTMENT_FUND', 'PR_INVESTMENT_PE') THEN 'PAC_EI_FUND_PRIVATE'
      WHEN d.code = 'PR_INVESTMENT_TRUST' THEN 'PAC_EI_TRUST_AM'
      WHEN d.code IN ('PR_DIVIDEND', 'PR_DIVIDEND_SHAREHOLDER', 'PR_DIVIDEND_INVESTMENT') THEN 'PAC_IB_DIVIDEND'
      WHEN d.code IN ('PR_IP', 'PR_CONTRACT_FRANCHISE') THEN 'PAC_IA_GENERAL_IP'
      WHEN d.code = 'PR_IP_TRADEMARK' THEN 'PAC_IA_BRAND'
      WHEN d.code = 'PR_IP_PATENT' THEN 'PAC_IA_PATENT_TECH'
      WHEN d.code IN ('PR_IP_COPYRIGHT', 'PR_IP_SOFTWARE') THEN 'PAC_IA_COPYRIGHT_SOFTWARE'
      WHEN d.code = 'PR_IP_DOMAIN' THEN 'PAC_IA_DOMAIN_ID'
      WHEN d.code = 'PR_CONTRACT_DEMOLITION' THEN 'PAC_OP_COMPENSATION'
      WHEN d.code IN ('OP_PENDING_VERIFY', 'OP_PENDING_INITIAL') THEN 'PAC_OP_PENDING_VERIFY'
      WHEN d.code IN ('OP_MIXED', 'OP_MIXED_COMPLEX') THEN 'PAC_OP_COMPLEX'
      WHEN d.code IN ('OP_DIGITAL_NEW', 'OP_DIGITAL_RIGHTS') THEN 'PAC_OP_DIGITAL_PLATFORM'
      ELSE 'PAC_OP_MANUAL_REVIEW'
    END AS target_pac_type_code,
    CASE
      WHEN d.code IN (
        'FUND', 'REAL_ESTATE', 'MOVABLE', 'PROPERTY_RIGHTS', 'OTHER_PROPERTY',
        'FUND_INCOME', 'FUND_NETWORK', 'FUND_SECURITIES', 'FUND_INSURANCE', 'FUND_OTHER',
        'RE_INCOME_RIGHT', 'MV_VEHICLE', 'MV_PRODUCT',
        'PR_DEBT', 'PR_EQUITY', 'PR_INVESTMENT', 'PR_CONTRACT_RIGHTS', 'PR_OTHER',
        'OP_UNCLASSIFIED', 'OP_UNCLASSIFIED_MANUAL'
      ) THEN 'MANUAL_REVIEW'
      WHEN d.level < 3 THEN 'ROLLUP'
      ELSE 'DIRECT'
    END AS mapping_kind,
    CASE
      WHEN d.code IN (
        'FUND', 'REAL_ESTATE', 'MOVABLE', 'PROPERTY_RIGHTS', 'OTHER_PROPERTY',
        'FUND_INCOME', 'FUND_NETWORK', 'FUND_SECURITIES', 'FUND_INSURANCE', 'FUND_OTHER',
        'RE_INCOME_RIGHT', 'MV_VEHICLE', 'MV_PRODUCT',
        'PR_DEBT', 'PR_EQUITY', 'PR_INVESTMENT', 'PR_CONTRACT_RIGHTS', 'PR_OTHER',
        'OP_UNCLASSIFIED', 'OP_UNCLASSIFIED_MANUAL'
      ) THEN 'LOW'
      WHEN d.level < 3 THEN 'MEDIUM'
      ELSE 'HIGH'
    END AS confidence_level,
    CASE
      WHEN d.code IN (
        'FUND', 'REAL_ESTATE', 'MOVABLE', 'PROPERTY_RIGHTS', 'OTHER_PROPERTY',
        'FUND_INCOME', 'FUND_NETWORK', 'FUND_SECURITIES', 'FUND_INSURANCE', 'FUND_OTHER',
        'RE_INCOME_RIGHT', 'MV_VEHICLE', 'MV_PRODUCT',
        'PR_DEBT', 'PR_EQUITY', 'PR_INVESTMENT', 'PR_CONTRACT_RIGHTS', 'PR_OTHER',
        'OP_UNCLASSIFIED', 'OP_UNCLASSIFIED_MANUAL'
      ) THEN TRUE
      ELSE FALSE
    END AS review_required,
    CASE
      WHEN d.code IN (
        'FUND', 'REAL_ESTATE', 'MOVABLE', 'PROPERTY_RIGHTS', 'OTHER_PROPERTY',
        'FUND_INCOME', 'FUND_NETWORK', 'FUND_SECURITIES', 'FUND_INSURANCE', 'FUND_OTHER',
        'RE_INCOME_RIGHT', 'MV_VEHICLE', 'MV_PRODUCT',
        'PR_DEBT', 'PR_EQUITY', 'PR_INVESTMENT', 'PR_CONTRACT_RIGHTS', 'PR_OTHER',
        'OP_UNCLASSIFIED', 'OP_UNCLASSIFIED_MANUAL'
      ) THEN 'V004 旧码属于根码、宽泛父码或兜底旧码，第一版统一送入 PAC 人工审计桶位。'
      WHEN d.level < 3 THEN 'V004 旧父级码按 PAC 第一版白名单归并到稳定通用桶位。'
      ELSE 'V004 旧明细码按 PAC 第一版白名单直接映射到目标类型。'
    END AS reason
  FROM platform_app.asset_dicts d
)
INSERT INTO platform_app.pac_asset_code_mapping (
  source_system, source_code, source_name_zh,
  source_level, source_parent_code, source_root_code,
  target_pac_category_code, target_pac_type_code,
  mapping_kind, confidence_level, review_required,
  enabled, built_in, reason, mapping_version
)
SELECT
  'V004_ASSET_DICT' AS source_system,
  r.source_code,
  r.source_name_zh,
  r.source_level,
  r.source_parent_code,
  r.source_root_code,
  t.pac_category_code,
  r.target_pac_type_code,
  r.mapping_kind,
  r.confidence_level,
  r.review_required,
  TRUE AS enabled,
  TRUE AS built_in,
  r.reason,
  'PAC_MAPPING_V1' AS mapping_version
FROM v004_resolved r
JOIN platform_app.pac_asset_type_dict t
  ON t.pac_type_code = r.target_pac_type_code
ON CONFLICT (source_system, source_code) DO UPDATE SET
  source_name_zh = EXCLUDED.source_name_zh,
  source_level = EXCLUDED.source_level,
  source_parent_code = EXCLUDED.source_parent_code,
  source_root_code = EXCLUDED.source_root_code,
  target_pac_category_code = EXCLUDED.target_pac_category_code,
  target_pac_type_code = EXCLUDED.target_pac_type_code,
  mapping_kind = EXCLUDED.mapping_kind,
  confidence_level = EXCLUDED.confidence_level,
  review_required = EXCLUDED.review_required,
  enabled = EXCLUDED.enabled,
  built_in = EXCLUDED.built_in,
  reason = EXCLUDED.reason,
  mapping_version = EXCLUDED.mapping_version,
  updated_at = NOW();

WITH property_seed(code, source_name_zh, source_level, source_parent_code, source_root_code) AS (
  VALUES
    ('REAL_ESTATE', '不动产', 1, NULL, 'REAL_ESTATE'),
    ('TRANSPORTATION', '运输工具', 1, NULL, 'TRANSPORTATION'),
    ('MOVABLE_GOODS', '动产物品', 1, NULL, 'MOVABLE_GOODS'),
    ('ACCOUNT_FUNDS', '账户资金', 1, NULL, 'ACCOUNT_FUNDS'),
    ('INCOME_CASHFLOW', '收入现金流', 1, NULL, 'INCOME_CASHFLOW'),
    ('RECEIVABLE_CLAIMS', '债权应收', 1, NULL, 'RECEIVABLE_CLAIMS'),
    ('EQUITY_INVESTMENT', '股权投资', 1, NULL, 'EQUITY_INVESTMENT'),
    ('IP_INTANGIBLE', '知识产权', 1, NULL, 'IP_INTANGIBLE'),
    ('INSURANCE_TRUST_CONTRACT', '合同收益权', 1, NULL, 'INSURANCE_TRUST_CONTRACT'),
    ('DIGITAL_VIRTUAL_ASSET', '网络虚拟财产及平台权益', 1, NULL, 'DIGITAL_VIRTUAL_ASSET'),
    ('SPECIAL_PROPERTY_RIGHTS', '特殊财产权益', 1, NULL, 'SPECIAL_PROPERTY_RIGHTS'),

    ('RE_RESIDENTIAL', '住宅', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_SHOP', '商铺', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_OFFICE', '办公用房', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_FACTORY', '厂房', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_WAREHOUSE', '仓库', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_LAND_USE_RIGHT', '土地使用权', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_UNDER_CONSTRUCTION', '在建工程', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_PARKING', '车位/车库', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_RURAL_HOUSE', '农村房屋', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_HOMESTEAD_RIGHT', '宅基地相关权益', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_OTHER', '其他不动产', 2, 'REAL_ESTATE', 'REAL_ESTATE'),

    ('TR_CAR', '小汽车', 2, 'TRANSPORTATION', 'TRANSPORTATION'),
    ('TR_OPERATING_VEHICLE', '营运车辆', 2, 'TRANSPORTATION', 'TRANSPORTATION'),
    ('TR_ENGINEERING_VEHICLE', '工程车辆', 2, 'TRANSPORTATION', 'TRANSPORTATION'),
    ('TR_SPECIAL_VEHICLE', '特种车辆', 2, 'TRANSPORTATION', 'TRANSPORTATION'),
    ('TR_VESSEL', '船舶', 2, 'TRANSPORTATION', 'TRANSPORTATION'),
    ('TR_AIRCRAFT', '航空器', 2, 'TRANSPORTATION', 'TRANSPORTATION'),
    ('TR_OTHER', '其他运输工具', 2, 'TRANSPORTATION', 'TRANSPORTATION'),

    ('MG_PRODUCTION_EQUIPMENT', '生产设备', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_MECHANICAL_EQUIPMENT', '机械设备', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_OFFICE_EQUIPMENT', '办公设备', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_RAW_MATERIAL', '原材料', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_SEMI_FINISHED', '半成品', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_INVENTORY_GOODS', '库存商品', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_FURNITURE_APPLIANCE', '家具家电', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_PRECIOUS_METAL', '贵重金属', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_JEWELRY', '珠宝首饰', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_LUXURY', '奢侈品', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_ANTIQUE', '文物', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_ARTWORK', '艺术品', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_COLLECTION', '收藏品', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),
    ('MG_OTHER_SEIZABLE', '其他可扣押动产', 2, 'MOVABLE_GOODS', 'MOVABLE_GOODS'),

    ('AF_BANK_DEPOSIT', '银行存款账户', 2, 'ACCOUNT_FUNDS', 'ACCOUNT_FUNDS'),
    ('AF_THIRD_PARTY_PAYMENT', '第三方支付账户', 2, 'ACCOUNT_FUNDS', 'ACCOUNT_FUNDS'),
    ('AF_SECURITIES_ACCOUNT', '证券资金账户', 2, 'ACCOUNT_FUNDS', 'ACCOUNT_FUNDS'),
    ('AF_HOUSING_FUND', '公积金账户', 2, 'ACCOUNT_FUNDS', 'ACCOUNT_FUNDS'),
    ('AF_SECURITY_DEPOSIT', '保证金账户', 2, 'ACCOUNT_FUNDS', 'ACCOUNT_FUNDS'),
    ('AF_ESCROW_EXECUTABLE', '监管账户中的可执行资金', 2, 'ACCOUNT_FUNDS', 'ACCOUNT_FUNDS'),
    ('AF_PREPAY_EXECUTABLE', '预付款账户中的可执行资金', 2, 'ACCOUNT_FUNDS', 'ACCOUNT_FUNDS'),
    ('AF_OTHER', '其他资金账户', 2, 'ACCOUNT_FUNDS', 'ACCOUNT_FUNDS'),

    ('IC_SALARY', '工资薪金', 2, 'INCOME_CASHFLOW', 'INCOME_CASHFLOW'),
    ('IC_BONUS', '奖金/绩效', 2, 'INCOME_CASHFLOW', 'INCOME_CASHFLOW'),
    ('IC_SERVICE_INCOME', '劳务报酬', 2, 'INCOME_CASHFLOW', 'INCOME_CASHFLOW'),
    ('IC_RENT_INCOME', '租金收入', 2, 'INCOME_CASHFLOW', 'INCOME_CASHFLOW'),
    ('IC_BUSINESS_INCOME', '经营收入', 2, 'INCOME_CASHFLOW', 'INCOME_CASHFLOW'),
    ('IC_DIVIDEND', '分红收益', 2, 'INCOME_CASHFLOW', 'INCOME_CASHFLOW'),
    ('IC_MATURED_RETURN', '到期收益', 2, 'INCOME_CASHFLOW', 'INCOME_CASHFLOW'),
    ('IC_PERIODIC_PAYMENT', '定期回款', 2, 'INCOME_CASHFLOW', 'INCOME_CASHFLOW'),
    ('IC_OTHER', '其他持续性收入', 2, 'INCOME_CASHFLOW', 'INCOME_CASHFLOW'),

    ('RC_ACCOUNTS_RECEIVABLE', '应收账款', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),
    ('RC_MATURED_CLAIM', '到期债权', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),
    ('RC_ENGINEERING_PAYMENT', '工程款', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),
    ('RC_GOODS_PAYMENT', '货款', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),
    ('RC_RENT_CLAIM', '租金债权', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),
    ('RC_LOAN_CLAIM', '借款债权', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),
    ('RC_BILL_RIGHT', '票据权利', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),
    ('RC_DEPOSIT_REFUND', '押金返还请求权', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),
    ('RC_SECURITY_DEPOSIT_REFUND', '保证金返还请求权', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),
    ('RC_REFUND_CLAIM', '退款请求权', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),
    ('RC_REBATE_CLAIM', '返利请求权', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),
    ('RC_COMPENSATION_CLAIM', '补偿款请求权', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),
    ('RC_OTHER', '其他债权性财产', 2, 'RECEIVABLE_CLAIMS', 'RECEIVABLE_CLAIMS'),

    ('EI_LLC_EQUITY', '有限责任公司股权', 2, 'EQUITY_INVESTMENT', 'EQUITY_INVESTMENT'),
    ('EI_NONLISTED_SHARES', '非上市股份公司股份', 2, 'EQUITY_INVESTMENT', 'EQUITY_INVESTMENT'),
    ('EI_LISTED_STOCK', '上市公司股票', 2, 'EQUITY_INVESTMENT', 'EQUITY_INVESTMENT'),
    ('EI_PARTNERSHIP_SHARE', '合伙企业份额', 2, 'EQUITY_INVESTMENT', 'EQUITY_INVESTMENT'),
    ('EI_FUND_SHARE', '基金份额', 2, 'EQUITY_INVESTMENT', 'EQUITY_INVESTMENT'),
    ('EI_WEALTH_SHARE', '理财产品份额', 2, 'EQUITY_INVESTMENT', 'EQUITY_INVESTMENT'),
    ('EI_BOND', '债券', 2, 'EQUITY_INVESTMENT', 'EQUITY_INVESTMENT'),
    ('EI_TRUST_BENEFIT', '信托受益权', 2, 'EQUITY_INVESTMENT', 'EQUITY_INVESTMENT'),
    ('EI_OTHER', '其他投资性权益', 2, 'EQUITY_INVESTMENT', 'EQUITY_INVESTMENT'),

    ('II_TRADEMARK', '商标权', 2, 'IP_INTANGIBLE', 'IP_INTANGIBLE'),
    ('II_PATENT', '专利权', 2, 'IP_INTANGIBLE', 'IP_INTANGIBLE'),
    ('II_COPYRIGHT', '著作权', 2, 'IP_INTANGIBLE', 'IP_INTANGIBLE'),
    ('II_SOFTWARE_COPYRIGHT', '软件著作权', 2, 'IP_INTANGIBLE', 'IP_INTANGIBLE'),
    ('II_DOMAIN', '域名', 2, 'IP_INTANGIBLE', 'IP_INTANGIBLE'),
    ('II_FRANCHISE', '特许经营权', 2, 'IP_INTANGIBLE', 'IP_INTANGIBLE'),
    ('II_BRAND_IDENTIFIER', '商业标识权益', 2, 'IP_INTANGIBLE', 'IP_INTANGIBLE'),
    ('II_STORE_NAME', '店铺名称权益', 2, 'IP_INTANGIBLE', 'IP_INTANGIBLE'),
    ('II_OTHER', '其他无形资产', 2, 'IP_INTANGIBLE', 'IP_INTANGIBLE'),

    ('ITC_POLICY_CASH_VALUE', '保单现金价值', 2, 'INSURANCE_TRUST_CONTRACT', 'INSURANCE_TRUST_CONTRACT'),
    ('ITC_INSURANCE_CLAIM', '保险理赔金请求权', 2, 'INSURANCE_TRUST_CONTRACT', 'INSURANCE_TRUST_CONTRACT'),
    ('ITC_ANNUITY', '年金保险权益', 2, 'INSURANCE_TRUST_CONTRACT', 'INSURANCE_TRUST_CONTRACT'),
    ('ITC_YIELD_INSURANCE', '收益型保险权益', 2, 'INSURANCE_TRUST_CONTRACT', 'INSURANCE_TRUST_CONTRACT'),
    ('ITC_TRUST_BENEFIT', '信托受益权益', 2, 'INSURANCE_TRUST_CONTRACT', 'INSURANCE_TRUST_CONTRACT'),
    ('ITC_OTHER_CONTRACT_BENEFIT', '其他合同收益权', 2, 'INSURANCE_TRUST_CONTRACT', 'INSURANCE_TRUST_CONTRACT'),

    ('DV_ECOMMERCE_STORE', '电商店铺', 2, 'DIGITAL_VIRTUAL_ASSET', 'DIGITAL_VIRTUAL_ASSET'),
    ('DV_PLATFORM_BUSINESS_ACCOUNT', '平台经营账号', 2, 'DIGITAL_VIRTUAL_ASSET', 'DIGITAL_VIRTUAL_ASSET'),
    ('DV_LIVE_STREAM_ACCOUNT', '直播账号', 2, 'DIGITAL_VIRTUAL_ASSET', 'DIGITAL_VIRTUAL_ASSET'),
    ('DV_MEDIA_ACCOUNT', '自媒体账号', 2, 'DIGITAL_VIRTUAL_ASSET', 'DIGITAL_VIRTUAL_ASSET'),
    ('DV_SOCIAL_ACCOUNT', '社交媒体账号', 2, 'DIGITAL_VIRTUAL_ASSET', 'DIGITAL_VIRTUAL_ASSET'),
    ('DV_GAME_ACCOUNT', '游戏账号', 2, 'DIGITAL_VIRTUAL_ASSET', 'DIGITAL_VIRTUAL_ASSET'),
    ('DV_DIGITAL_COLLECTIBLE', '数字藏品', 2, 'DIGITAL_VIRTUAL_ASSET', 'DIGITAL_VIRTUAL_ASSET'),
    ('DV_PLATFORM_DIGITAL_RIGHT', '平台数字权益', 2, 'DIGITAL_VIRTUAL_ASSET', 'DIGITAL_VIRTUAL_ASSET'),
    ('DV_OTHER', '其他网络虚拟财产', 2, 'DIGITAL_VIRTUAL_ASSET', 'DIGITAL_VIRTUAL_ASSET'),

    ('SP_COMMON_PROPERTY_SHARE', '共有财产份额', 2, 'SPECIAL_PROPERTY_RIGHTS', 'SPECIAL_PROPERTY_RIGHTS'),
    ('SP_MARITAL_PENDING_DIVISION', '夫妻共同财产待析产部分', 2, 'SPECIAL_PROPERTY_RIGHTS', 'SPECIAL_PROPERTY_RIGHTS'),
    ('SP_HELD_BY_THIRD_PARTY', '第三人代持财产', 2, 'SPECIAL_PROPERTY_RIGHTS', 'SPECIAL_PROPERTY_RIGHTS'),
    ('SP_POSSESSED_BY_THIRD_PARTY', '第三人占有的被执行人财产', 2, 'SPECIAL_PROPERTY_RIGHTS', 'SPECIAL_PROPERTY_RIGHTS'),
    ('SP_RELOCATION_COMPENSATION', '拆迁补偿权益', 2, 'SPECIAL_PROPERTY_RIGHTS', 'SPECIAL_PROPERTY_RIGHTS'),
    ('SP_EXPROPRIATION_COMPENSATION', '征收补偿权益', 2, 'SPECIAL_PROPERTY_RIGHTS', 'SPECIAL_PROPERTY_RIGHTS'),
    ('SP_BANKRUPTCY_REPAYMENT_RIGHT', '破产程序中的受偿权益', 2, 'SPECIAL_PROPERTY_RIGHTS', 'SPECIAL_PROPERTY_RIGHTS'),
    ('SP_PRESERVED_TO_EXECUTABLE', '被保全财产转执行财产', 2, 'SPECIAL_PROPERTY_RIGHTS', 'SPECIAL_PROPERTY_RIGHTS'),
    ('SP_OTHER', '其他特殊权益', 2, 'SPECIAL_PROPERTY_RIGHTS', 'SPECIAL_PROPERTY_RIGHTS')
),
property_resolved AS (
  SELECT
    code AS source_code,
    source_name_zh,
    source_level,
    source_parent_code,
    source_root_code,
    CASE
      WHEN code IN (
        'REAL_ESTATE', 'TRANSPORTATION', 'MOVABLE_GOODS', 'ACCOUNT_FUNDS', 'INCOME_CASHFLOW',
        'RECEIVABLE_CLAIMS', 'EQUITY_INVESTMENT', 'INSURANCE_TRUST_CONTRACT', 'SPECIAL_PROPERTY_RIGHTS',
        'SP_OTHER'
      ) THEN 'PAC_OP_MANUAL_REVIEW'
      WHEN code IN ('RE_RESIDENTIAL', 'RE_SHOP', 'RE_OFFICE', 'RE_FACTORY', 'RE_WAREHOUSE', 'RE_PARKING', 'RE_RURAL_HOUSE') THEN 'PAC_RE_BUILDING'
      WHEN code IN ('RE_LAND_USE_RIGHT', 'RE_HOMESTEAD_RIGHT') THEN 'PAC_RE_LAND'
      WHEN code = 'RE_UNDER_CONSTRUCTION' THEN 'PAC_RE_CONSTRUCTION'
      WHEN code = 'RE_OTHER' THEN 'PAC_RE_OTHER'
      WHEN code = 'TR_CAR' THEN 'PAC_TR_MOTOR'
      WHEN code IN ('TR_OPERATING_VEHICLE', 'TR_ENGINEERING_VEHICLE', 'TR_SPECIAL_VEHICLE') THEN 'PAC_TR_OPERATING_SPECIAL'
      WHEN code IN ('TR_VESSEL', 'TR_AIRCRAFT', 'TR_OTHER') THEN 'PAC_TR_OTHER'
      WHEN code IN ('MG_PRODUCTION_EQUIPMENT', 'MG_MECHANICAL_EQUIPMENT') THEN 'PAC_ME_EQUIPMENT'
      WHEN code = 'MG_OFFICE_EQUIPMENT' THEN 'PAC_ME_OFFICE_ELECTRONIC'
      WHEN code = 'MG_RAW_MATERIAL' THEN 'PAC_IG_RAW'
      WHEN code = 'MG_SEMI_FINISHED' THEN 'PAC_IG_SEMI'
      WHEN code = 'MG_INVENTORY_GOODS' THEN 'PAC_IG_FINISHED_INVENTORY'
      WHEN code IN ('MG_FURNITURE_APPLIANCE', 'MG_OTHER_SEIZABLE') THEN 'PAC_ME_GENERAL'
      WHEN code IN ('MG_PRECIOUS_METAL', 'MG_JEWELRY', 'MG_LUXURY', 'MG_ANTIQUE', 'MG_ARTWORK', 'MG_COLLECTION') THEN 'PAC_ME_VALUABLE'
      WHEN code = 'AF_BANK_DEPOSIT' THEN 'PAC_FA_BANK'
      WHEN code = 'AF_THIRD_PARTY_PAYMENT' THEN 'PAC_FA_PAYMENT'
      WHEN code = 'AF_SECURITIES_ACCOUNT' THEN 'PAC_FA_SECURITIES_SPECIAL'
      WHEN code = 'AF_HOUSING_FUND' THEN 'PAC_FA_HOUSING_SOCIAL'
      WHEN code IN ('AF_SECURITY_DEPOSIT', 'AF_ESCROW_EXECUTABLE', 'AF_PREPAY_EXECUTABLE') THEN 'PAC_FA_MARGIN_ESCROW'
      WHEN code = 'AF_OTHER' THEN 'PAC_FA_OTHER'
      WHEN code IN ('IC_SALARY', 'IC_BONUS', 'IC_SERVICE_INCOME') THEN 'PAC_IB_WAGE_SERVICE'
      WHEN code = 'IC_RENT_INCOME' THEN 'PAC_IB_RENT_USE'
      WHEN code = 'IC_BUSINESS_INCOME' THEN 'PAC_IB_BUSINESS'
      WHEN code = 'IC_DIVIDEND' THEN 'PAC_IB_DIVIDEND'
      WHEN code = 'IC_PERIODIC_PAYMENT' THEN 'PAC_IB_PLATFORM'
      WHEN code IN ('IC_MATURED_RETURN', 'IC_OTHER') THEN 'PAC_IB_OTHER'
      WHEN code = 'RC_ACCOUNTS_RECEIVABLE' THEN 'PAC_RR_AR'
      WHEN code IN ('RC_MATURED_CLAIM', 'RC_LOAN_CLAIM') THEN 'PAC_RR_GENERAL_CLAIM'
      WHEN code IN ('RC_ENGINEERING_PAYMENT', 'RC_GOODS_PAYMENT', 'RC_RENT_CLAIM') THEN 'PAC_RR_OPERATION_CLAIM'
      WHEN code IN ('RC_BILL_RIGHT', 'RC_DEPOSIT_REFUND', 'RC_SECURITY_DEPOSIT_REFUND', 'RC_REFUND_CLAIM', 'RC_REBATE_CLAIM') THEN 'PAC_RR_BILL_REFUND'
      WHEN code = 'RC_COMPENSATION_CLAIM' THEN 'PAC_OP_COMPENSATION'
      WHEN code = 'RC_OTHER' THEN 'PAC_RR_OTHER'
      WHEN code IN ('EI_LLC_EQUITY', 'EI_NONLISTED_SHARES') THEN 'PAC_EI_COMPANY_EQUITY'
      WHEN code = 'EI_LISTED_STOCK' THEN 'PAC_EI_SECURITIES_HOLDING'
      WHEN code = 'EI_PARTNERSHIP_SHARE' THEN 'PAC_EI_CAPITAL_SHARE'
      WHEN code = 'EI_FUND_SHARE' THEN 'PAC_EI_FUND_PRIVATE'
      WHEN code = 'EI_WEALTH_SHARE' THEN 'PAC_FI_WEALTH_AM'
      WHEN code = 'EI_BOND' THEN 'PAC_FI_FIXED_INCOME'
      WHEN code = 'EI_TRUST_BENEFIT' THEN 'PAC_EI_TRUST_AM'
      WHEN code = 'EI_OTHER' THEN 'PAC_EI_OTHER'
      WHEN code IN ('IP_INTANGIBLE', 'II_FRANCHISE', 'II_OTHER') THEN 'PAC_IA_GENERAL_IP'
      WHEN code IN ('II_TRADEMARK', 'II_BRAND_IDENTIFIER') THEN 'PAC_IA_BRAND'
      WHEN code = 'II_PATENT' THEN 'PAC_IA_PATENT_TECH'
      WHEN code IN ('II_COPYRIGHT', 'II_SOFTWARE_COPYRIGHT') THEN 'PAC_IA_COPYRIGHT_SOFTWARE'
      WHEN code IN ('II_DOMAIN', 'II_STORE_NAME') THEN 'PAC_IA_DOMAIN_ID'
      WHEN code IN ('ITC_POLICY_CASH_VALUE', 'ITC_INSURANCE_CLAIM') THEN 'PAC_FI_INSURANCE'
      WHEN code IN ('ITC_ANNUITY', 'ITC_YIELD_INSURANCE') THEN 'PAC_FI_ANNUITY'
      WHEN code = 'ITC_TRUST_BENEFIT' THEN 'PAC_EI_TRUST_AM'
      WHEN code = 'ITC_OTHER_CONTRACT_BENEFIT' THEN 'PAC_OP_OTHER'
      WHEN code = 'DIGITAL_VIRTUAL_ASSET' OR code LIKE 'DV_%' THEN 'PAC_OP_DIGITAL_PLATFORM'
      WHEN code IN ('SP_COMMON_PROPERTY_SHARE', 'SP_MARITAL_PENDING_DIVISION', 'SP_HELD_BY_THIRD_PARTY', 'SP_POSSESSED_BY_THIRD_PARTY') THEN 'PAC_OP_COMPLEX'
      WHEN code IN ('SP_RELOCATION_COMPENSATION', 'SP_EXPROPRIATION_COMPENSATION', 'SP_BANKRUPTCY_REPAYMENT_RIGHT', 'SP_PRESERVED_TO_EXECUTABLE') THEN 'PAC_OP_COMPENSATION'
      ELSE 'PAC_OP_MANUAL_REVIEW'
    END AS target_pac_type_code,
    CASE
      WHEN code IN (
        'REAL_ESTATE', 'TRANSPORTATION', 'MOVABLE_GOODS', 'ACCOUNT_FUNDS', 'INCOME_CASHFLOW',
        'RECEIVABLE_CLAIMS', 'EQUITY_INVESTMENT', 'INSURANCE_TRUST_CONTRACT', 'SPECIAL_PROPERTY_RIGHTS',
        'SP_OTHER'
      ) THEN 'MANUAL_REVIEW'
      WHEN source_level = 1 THEN 'ROLLUP'
      ELSE 'DIRECT'
    END AS mapping_kind,
    CASE
      WHEN code IN (
        'REAL_ESTATE', 'TRANSPORTATION', 'MOVABLE_GOODS', 'ACCOUNT_FUNDS', 'INCOME_CASHFLOW',
        'RECEIVABLE_CLAIMS', 'EQUITY_INVESTMENT', 'INSURANCE_TRUST_CONTRACT', 'SPECIAL_PROPERTY_RIGHTS',
        'SP_OTHER'
      ) THEN 'LOW'
      WHEN code IN ('IP_INTANGIBLE', 'DIGITAL_VIRTUAL_ASSET', 'AF_OTHER', 'IC_MATURED_RETURN', 'IC_OTHER', 'RC_OTHER', 'EI_OTHER', 'II_OTHER', 'ITC_OTHER_CONTRACT_BENEFIT') THEN 'MEDIUM'
      ELSE 'HIGH'
    END AS confidence_level,
    CASE
      WHEN code IN (
        'REAL_ESTATE', 'TRANSPORTATION', 'MOVABLE_GOODS', 'ACCOUNT_FUNDS', 'INCOME_CASHFLOW',
        'RECEIVABLE_CLAIMS', 'EQUITY_INVESTMENT', 'INSURANCE_TRUST_CONTRACT', 'SPECIAL_PROPERTY_RIGHTS',
        'SP_OTHER'
      ) THEN TRUE
      ELSE FALSE
    END AS review_required,
    CASE
      WHEN code IN (
        'REAL_ESTATE', 'TRANSPORTATION', 'MOVABLE_GOODS', 'ACCOUNT_FUNDS', 'INCOME_CASHFLOW',
        'RECEIVABLE_CLAIMS', 'EQUITY_INVESTMENT', 'INSURANCE_TRUST_CONTRACT', 'SPECIAL_PROPERTY_RIGHTS',
        'SP_OTHER'
      ) THEN 'property_dict 旧一级根码或高歧义特殊权益码，第一版统一转入 PAC 人工审计桶位。'
      WHEN source_level = 1 THEN 'property_dict 一级内置码按 PAC 第一版通用桶位归并。'
      ELSE 'property_dict 内置细分类按 PAC 第一版白名单直接映射。'
    END AS reason
  FROM property_seed
)
INSERT INTO platform_app.pac_asset_code_mapping (
  source_system, source_code, source_name_zh,
  source_level, source_parent_code, source_root_code,
  target_pac_category_code, target_pac_type_code,
  mapping_kind, confidence_level, review_required,
  enabled, built_in, reason, mapping_version
)
SELECT
  'PROPERTY_DICT' AS source_system,
  r.source_code,
  r.source_name_zh,
  r.source_level,
  r.source_parent_code,
  r.source_root_code,
  t.pac_category_code,
  r.target_pac_type_code,
  r.mapping_kind,
  r.confidence_level,
  r.review_required,
  TRUE AS enabled,
  TRUE AS built_in,
  r.reason,
  'PAC_MAPPING_V1' AS mapping_version
FROM property_resolved r
JOIN platform_app.pac_asset_type_dict t
  ON t.pac_type_code = r.target_pac_type_code
ON CONFLICT (source_system, source_code) DO UPDATE SET
  source_name_zh = EXCLUDED.source_name_zh,
  source_level = EXCLUDED.source_level,
  source_parent_code = EXCLUDED.source_parent_code,
  source_root_code = EXCLUDED.source_root_code,
  target_pac_category_code = EXCLUDED.target_pac_category_code,
  target_pac_type_code = EXCLUDED.target_pac_type_code,
  mapping_kind = EXCLUDED.mapping_kind,
  confidence_level = EXCLUDED.confidence_level,
  review_required = EXCLUDED.review_required,
  enabled = EXCLUDED.enabled,
  built_in = EXCLUDED.built_in,
  reason = EXCLUDED.reason,
  mapping_version = EXCLUDED.mapping_version,
  updated_at = NOW();

WITH default_seed(code, source_name_zh, source_level, source_parent_code, source_root_code) AS (
  VALUES
    ('REAL_ESTATE', '房产', 1, NULL, 'REAL_ESTATE'),
    ('VEHICLE', '车辆', 1, NULL, 'VEHICLE'),
    ('BANK_ACCOUNT', '银行账户', 1, NULL, 'BANK_ACCOUNT'),
    ('EQUITY_SECURITIES', '股权证券', 1, NULL, 'EQUITY_SECURITIES'),
    ('RECEIVABLE', '应收账款', 1, NULL, 'RECEIVABLE'),
    ('EQUIPMENT', '设备存货', 1, NULL, 'EQUIPMENT'),
    ('INTELLECTUAL_PROPERTY', '知识产权', 1, NULL, 'INTELLECTUAL_PROPERTY'),
    ('INCOME', '收入', 1, NULL, 'INCOME'),
    ('NETWORK_ACCOUNT', '网络资金账户', 1, NULL, 'NETWORK_ACCOUNT'),
    ('OTHER_PROPERTY', '其他财产', 1, NULL, 'OTHER_PROPERTY'),

    ('RE_RESIDENCE', '住宅', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_COMMERCIAL', '商铺', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_OFFICE', '写字楼', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_INDUSTRIAL', '工业厂房', 2, 'REAL_ESTATE', 'REAL_ESTATE'),
    ('RE_LAND', '土地使用权', 2, 'REAL_ESTATE', 'REAL_ESTATE'),

    ('VH_CAR', '小型轿车', 2, 'VEHICLE', 'VEHICLE'),
    ('VH_TRUCK', '货车', 2, 'VEHICLE', 'VEHICLE'),
    ('VH_SPECIAL', '特种车辆', 2, 'VEHICLE', 'VEHICLE'),

    ('BA_PERSONAL', '个人账户', 2, 'BANK_ACCOUNT', 'BANK_ACCOUNT'),
    ('BA_CORPORATE', '对公账户', 2, 'BANK_ACCOUNT', 'BANK_ACCOUNT'),
    ('BA_FIXED', '定期存款', 2, 'BANK_ACCOUNT', 'BANK_ACCOUNT'),

    ('ES_COMPANY_EQUITY', '公司股权', 2, 'EQUITY_SECURITIES', 'EQUITY_SECURITIES'),
    ('ES_LISTED_STOCK', '上市公司股票', 2, 'EQUITY_SECURITIES', 'EQUITY_SECURITIES'),
    ('ES_FUND', '基金份额', 2, 'EQUITY_SECURITIES', 'EQUITY_SECURITIES'),

    ('RC_CONTRACT', '合同债权', 2, 'RECEIVABLE', 'RECEIVABLE'),
    ('RC_RENT', '租金收入', 2, 'RECEIVABLE', 'RECEIVABLE'),

    ('EQ_PRODUCTION', '生产设备', 2, 'EQUIPMENT', 'EQUIPMENT'),
    ('EQ_INVENTORY', '库存商品', 2, 'EQUIPMENT', 'EQUIPMENT'),

    ('IP_PATENT', '专利权', 2, 'INTELLECTUAL_PROPERTY', 'INTELLECTUAL_PROPERTY'),
    ('IP_TRADEMARK', '商标权', 2, 'INTELLECTUAL_PROPERTY', 'INTELLECTUAL_PROPERTY'),
    ('IP_COPYRIGHT', '著作权', 2, 'INTELLECTUAL_PROPERTY', 'INTELLECTUAL_PROPERTY'),

    ('NA_ALIPAY', '支付宝', 2, 'NETWORK_ACCOUNT', 'NETWORK_ACCOUNT'),
    ('NA_WECHAT', '微信支付', 2, 'NETWORK_ACCOUNT', 'NETWORK_ACCOUNT'),
    ('NA_OTHER', '其他平台', 2, 'NETWORK_ACCOUNT', 'NETWORK_ACCOUNT')
),
default_resolved AS (
  SELECT
    code AS source_code,
    source_name_zh,
    source_level,
    source_parent_code,
    source_root_code,
    CASE
      WHEN code IN ('REAL_ESTATE', 'VEHICLE', 'EQUITY_SECURITIES', 'RECEIVABLE', 'EQUIPMENT', 'OTHER_PROPERTY') THEN 'PAC_OP_MANUAL_REVIEW'
      WHEN code = 'BANK_ACCOUNT' THEN 'PAC_FA_BANK'
      WHEN code = 'INTELLECTUAL_PROPERTY' THEN 'PAC_IA_GENERAL_IP'
      WHEN code = 'INCOME' THEN 'PAC_IB_OTHER'
      WHEN code = 'NETWORK_ACCOUNT' THEN 'PAC_FA_PAYMENT'
      WHEN code IN ('RE_RESIDENCE', 'RE_COMMERCIAL', 'RE_OFFICE', 'RE_INDUSTRIAL') THEN 'PAC_RE_BUILDING'
      WHEN code = 'RE_LAND' THEN 'PAC_RE_LAND'
      WHEN code = 'VH_CAR' THEN 'PAC_TR_MOTOR'
      WHEN code IN ('VH_TRUCK', 'VH_SPECIAL') THEN 'PAC_TR_OPERATING_SPECIAL'
      WHEN code IN ('BA_PERSONAL', 'BA_CORPORATE', 'BA_FIXED') THEN 'PAC_FA_BANK'
      WHEN code = 'ES_COMPANY_EQUITY' THEN 'PAC_EI_COMPANY_EQUITY'
      WHEN code = 'ES_LISTED_STOCK' THEN 'PAC_EI_SECURITIES_HOLDING'
      WHEN code = 'ES_FUND' THEN 'PAC_EI_FUND_PRIVATE'
      WHEN code = 'RC_CONTRACT' THEN 'PAC_RR_GENERAL_CLAIM'
      WHEN code = 'RC_RENT' THEN 'PAC_RR_OPERATION_CLAIM'
      WHEN code = 'EQ_PRODUCTION' THEN 'PAC_ME_EQUIPMENT'
      WHEN code = 'EQ_INVENTORY' THEN 'PAC_IG_FINISHED_INVENTORY'
      WHEN code = 'IP_PATENT' THEN 'PAC_IA_PATENT_TECH'
      WHEN code = 'IP_TRADEMARK' THEN 'PAC_IA_BRAND'
      WHEN code = 'IP_COPYRIGHT' THEN 'PAC_IA_COPYRIGHT_SOFTWARE'
      WHEN code IN ('NA_ALIPAY', 'NA_WECHAT', 'NA_OTHER') THEN 'PAC_FA_PAYMENT'
      ELSE 'PAC_OP_MANUAL_REVIEW'
    END AS target_pac_type_code,
    CASE
      WHEN code IN ('REAL_ESTATE', 'VEHICLE', 'EQUITY_SECURITIES', 'RECEIVABLE', 'EQUIPMENT', 'OTHER_PROPERTY') THEN 'MANUAL_REVIEW'
      WHEN source_level = 1 THEN 'ROLLUP'
      ELSE 'DIRECT'
    END AS mapping_kind,
    CASE
      WHEN code IN ('REAL_ESTATE', 'VEHICLE', 'EQUITY_SECURITIES', 'RECEIVABLE', 'EQUIPMENT', 'OTHER_PROPERTY') THEN 'LOW'
      WHEN code IN ('INTELLECTUAL_PROPERTY', 'INCOME', 'NETWORK_ACCOUNT', 'BANK_ACCOUNT') THEN 'MEDIUM'
      ELSE 'HIGH'
    END AS confidence_level,
    CASE
      WHEN code IN ('REAL_ESTATE', 'VEHICLE', 'EQUITY_SECURITIES', 'RECEIVABLE', 'EQUIPMENT', 'OTHER_PROPERTY') THEN TRUE
      ELSE FALSE
    END AS review_required,
    CASE
      WHEN code IN ('REAL_ESTATE', 'VEHICLE', 'EQUITY_SECURITIES', 'RECEIVABLE', 'EQUIPMENT', 'OTHER_PROPERTY') THEN 'DEFAULT_PROPERTY 一级旧码语义过宽或混合，第一版统一进入 PAC 人工审计桶位。'
      WHEN source_level = 1 THEN 'DEFAULT_PROPERTY 一级旧码按 PAC 第一版通用桶位归并。'
      ELSE 'DEFAULT_PROPERTY 二级旧码按 PAC 第一版白名单直接映射。'
    END AS reason
  FROM default_seed
)
INSERT INTO platform_app.pac_asset_code_mapping (
  source_system, source_code, source_name_zh,
  source_level, source_parent_code, source_root_code,
  target_pac_category_code, target_pac_type_code,
  mapping_kind, confidence_level, review_required,
  enabled, built_in, reason, mapping_version
)
SELECT
  'DEFAULT_PROPERTY' AS source_system,
  r.source_code,
  r.source_name_zh,
  r.source_level,
  r.source_parent_code,
  r.source_root_code,
  t.pac_category_code,
  r.target_pac_type_code,
  r.mapping_kind,
  r.confidence_level,
  r.review_required,
  TRUE AS enabled,
  TRUE AS built_in,
  r.reason,
  'PAC_MAPPING_V1' AS mapping_version
FROM default_resolved r
JOIN platform_app.pac_asset_type_dict t
  ON t.pac_type_code = r.target_pac_type_code
ON CONFLICT (source_system, source_code) DO UPDATE SET
  source_name_zh = EXCLUDED.source_name_zh,
  source_level = EXCLUDED.source_level,
  source_parent_code = EXCLUDED.source_parent_code,
  source_root_code = EXCLUDED.source_root_code,
  target_pac_category_code = EXCLUDED.target_pac_category_code,
  target_pac_type_code = EXCLUDED.target_pac_type_code,
  mapping_kind = EXCLUDED.mapping_kind,
  confidence_level = EXCLUDED.confidence_level,
  review_required = EXCLUDED.review_required,
  enabled = EXCLUDED.enabled,
  built_in = EXCLUDED.built_in,
  reason = EXCLUDED.reason,
  mapping_version = EXCLUDED.mapping_version,
  updated_at = NOW();

WITH default_policy_resolved AS (
  SELECT *
  FROM (
    VALUES
      ('TENANT_CUSTOM_PROPERTY_DICT', '__DEFAULT__', '租户自定义财产字典默认策略', NULL::INTEGER, NULL::VARCHAR, NULL::VARCHAR, 'PAC_OP_MANUAL_REVIEW', 'DEFAULT_POLICY', 'LOW', TRUE, '租户自定义财产码不进入自动白名单，统一送入 PAC 人工审计桶位。'),
      ('UNKNOWN_LEGACY', '__DEFAULT__', '未知历史财产编码默认策略', NULL::INTEGER, NULL::VARCHAR, NULL::VARCHAR, 'PAC_OP_MANUAL_REVIEW', 'DEFAULT_POLICY', 'LOW', TRUE, '未知来源或白名单外历史财产码不允许静默落兜底，统一送入 PAC 人工审计桶位。')
  ) AS x(source_system, source_code, source_name_zh, source_level, source_parent_code, source_root_code, target_pac_type_code, mapping_kind, confidence_level, review_required, reason)
)
INSERT INTO platform_app.pac_asset_code_mapping (
  source_system, source_code, source_name_zh,
  source_level, source_parent_code, source_root_code,
  target_pac_category_code, target_pac_type_code,
  mapping_kind, confidence_level, review_required,
  enabled, built_in, reason, mapping_version
)
SELECT
  r.source_system,
  r.source_code,
  r.source_name_zh,
  r.source_level,
  r.source_parent_code,
  r.source_root_code,
  t.pac_category_code,
  r.target_pac_type_code,
  r.mapping_kind,
  r.confidence_level,
  r.review_required,
  TRUE AS enabled,
  TRUE AS built_in,
  r.reason,
  'PAC_MAPPING_V1' AS mapping_version
FROM default_policy_resolved r
JOIN platform_app.pac_asset_type_dict t
  ON t.pac_type_code = r.target_pac_type_code
ON CONFLICT (source_system, source_code) DO UPDATE SET
  source_name_zh = EXCLUDED.source_name_zh,
  source_level = EXCLUDED.source_level,
  source_parent_code = EXCLUDED.source_parent_code,
  source_root_code = EXCLUDED.source_root_code,
  target_pac_category_code = EXCLUDED.target_pac_category_code,
  target_pac_type_code = EXCLUDED.target_pac_type_code,
  mapping_kind = EXCLUDED.mapping_kind,
  confidence_level = EXCLUDED.confidence_level,
  review_required = EXCLUDED.review_required,
  enabled = EXCLUDED.enabled,
  built_in = EXCLUDED.built_in,
  reason = EXCLUDED.reason,
  mapping_version = EXCLUDED.mapping_version,
  updated_at = NOW();

CREATE OR REPLACE VIEW platform_app.pac_asset_code_mapping_snapshot AS
SELECT
  CASE m.source_system
    WHEN 'PAC_NATIVE' THEN 10
    WHEN 'V004_ASSET_DICT' THEN 20
    WHEN 'PROPERTY_DICT' THEN 30
    WHEN 'DEFAULT_PROPERTY' THEN 40
    WHEN 'TENANT_CUSTOM_PROPERTY_DICT' THEN 90
    WHEN 'UNKNOWN_LEGACY' THEN 100
    ELSE 999
  END AS source_priority,
  m.source_system,
  m.source_code,
  m.source_name_zh,
  m.source_level,
  m.source_parent_code,
  m.source_root_code,
  m.target_pac_category_code,
  c.name_zh AS target_pac_category_name_zh,
  m.target_pac_type_code,
  t.name_zh AS target_pac_type_name_zh,
  m.mapping_kind,
  m.confidence_level,
  m.review_required,
  t.review_required_by_default AS target_review_required_by_default,
  (m.review_required OR t.review_required_by_default) AS effective_review_required,
  m.enabled,
  m.built_in,
  m.reason,
  m.mapping_version,
  GREATEST(m.updated_at, c.updated_at, t.updated_at) AS snapshot_updated_at
FROM platform_app.pac_asset_code_mapping m
JOIN platform_app.pac_asset_category_dict c
  ON c.pac_category_code = m.target_pac_category_code
JOIN platform_app.pac_asset_type_dict t
  ON t.pac_type_code = m.target_pac_type_code;

COMMENT ON VIEW platform_app.pac_asset_code_mapping_snapshot IS 'Flattened PAC compatibility mapping view for package 3/4/5 runtime adapters.';

COMMIT;