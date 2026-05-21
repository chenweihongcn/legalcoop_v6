-- V113__platform_pac_asset_catalog.sql
-- Goal:
-- 1) Establish platform-owned PAC asset catalog source-of-truth tables.
-- 2) Seed the frozen 11-category / 59-type PAC catalog as built-in platform data.
-- 3) Provide a snapshot view for later read adapters and fallback replacement.
-- 4) Keep legacy V004 / property_dict / DEFAULT_PROPERTY structures intact and untouched.

BEGIN;

SELECT set_config('app.platform_bypass', 'true', true);

CREATE SCHEMA IF NOT EXISTS platform_app;

CREATE TABLE IF NOT EXISTS platform_app.pac_asset_category_dict (
  pac_category_code      VARCHAR(32) PRIMARY KEY,
  name_zh                VARCHAR(128) NOT NULL,
  display_name_zh        VARCHAR(128),
  description            TEXT NOT NULL,
  sort_order             INTEGER NOT NULL DEFAULT 0,
  status                 VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in               BOOLEAN NOT NULL DEFAULT TRUE,
  tenant_can_add_peer    BOOLEAN NOT NULL DEFAULT FALSE,
  extensible_note        TEXT,
  version_tag            VARCHAR(32) NOT NULL DEFAULT 'PAC_CATALOG_V1',
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_pac_asset_category_code_upper
    CHECK (pac_category_code = UPPER(pac_category_code)),
  CONSTRAINT chk_pac_asset_category_code_prefix
    CHECK (POSITION('PAC_' IN pac_category_code) = 1),
  CONSTRAINT chk_pac_asset_category_status
    CHECK (status IN ('ENABLED', 'DISABLED')),
  CONSTRAINT chk_pac_asset_category_builtin
    CHECK (built_in = TRUE),
  CONSTRAINT chk_pac_asset_category_tenant_peer
    CHECK (tenant_can_add_peer = FALSE)
);

CREATE TABLE IF NOT EXISTS platform_app.pac_asset_type_dict (
  pac_type_code               VARCHAR(64) PRIMARY KEY,
  pac_category_code           VARCHAR(32) NOT NULL,
  name_zh                     VARCHAR(128) NOT NULL,
  display_name_zh             VARCHAR(128),
  description                 TEXT NOT NULL,
  sort_order                  INTEGER NOT NULL DEFAULT 0,
  status                      VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in                    BOOLEAN NOT NULL DEFAULT TRUE,
  tenant_can_add_peer         BOOLEAN NOT NULL DEFAULT FALSE,
  allow_manual_select         BOOLEAN NOT NULL DEFAULT TRUE,
  review_required_by_default  BOOLEAN NOT NULL DEFAULT FALSE,
  old_code_derivation_mode    VARCHAR(32) NOT NULL DEFAULT 'NONE',
  old_code_derivation_hint    TEXT,
  version_tag                 VARCHAR(32) NOT NULL DEFAULT 'PAC_CATALOG_V1',
  created_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_pac_asset_type_category
    FOREIGN KEY (pac_category_code)
    REFERENCES platform_app.pac_asset_category_dict(pac_category_code)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  CONSTRAINT uk_pac_asset_type_category_name
    UNIQUE (pac_category_code, name_zh),
  CONSTRAINT chk_pac_asset_type_code_upper
    CHECK (pac_type_code = UPPER(pac_type_code)),
  CONSTRAINT chk_pac_asset_type_code_prefix
    CHECK (POSITION(pac_category_code || '_' IN pac_type_code) = 1),
  CONSTRAINT chk_pac_asset_type_status
    CHECK (status IN ('ENABLED', 'DISABLED')),
  CONSTRAINT chk_pac_asset_type_builtin
    CHECK (built_in = TRUE),
  CONSTRAINT chk_pac_asset_type_tenant_peer
    CHECK (tenant_can_add_peer = FALSE),
  CONSTRAINT chk_pac_asset_type_derivation_mode
    CHECK (old_code_derivation_mode IN ('NONE', 'UNIQUE', 'MANUAL'))
);

CREATE TABLE IF NOT EXISTS platform_app.pac_clue_default_landing_meta (
  clue_type_code                 VARCHAR(64) PRIMARY KEY,
  default_pac_category_code      VARCHAR(32),
  default_pac_type_code          VARCHAR(64),
  auto_convert_allowed           BOOLEAN NOT NULL DEFAULT FALSE,
  manual_confirmation_required   BOOLEAN NOT NULL DEFAULT TRUE,
  reason                         TEXT NOT NULL,
  sort_order                     INTEGER NOT NULL DEFAULT 0,
  status                         VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in                       BOOLEAN NOT NULL DEFAULT TRUE,
  version_tag                    VARCHAR(32) NOT NULL DEFAULT 'PAC_CATALOG_V1',
  created_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_pac_clue_default_landing_type
    FOREIGN KEY (clue_type_code)
    REFERENCES platform_app.clue_standard_type_dict(type_code)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  CONSTRAINT fk_pac_clue_default_landing_category
    FOREIGN KEY (default_pac_category_code)
    REFERENCES platform_app.pac_asset_category_dict(pac_category_code)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  CONSTRAINT fk_pac_clue_default_landing_pac_type
    FOREIGN KEY (default_pac_type_code)
    REFERENCES platform_app.pac_asset_type_dict(pac_type_code)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  CONSTRAINT chk_pac_clue_default_landing_status
    CHECK (status IN ('ENABLED', 'DISABLED')),
  CONSTRAINT chk_pac_clue_default_landing_builtin
    CHECK (built_in = TRUE),
  CONSTRAINT chk_pac_clue_default_landing_consistency
    CHECK (
      (default_pac_category_code IS NULL AND default_pac_type_code IS NULL)
      OR (default_pac_category_code IS NOT NULL AND default_pac_type_code IS NOT NULL)
    )
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_pac_asset_category_sort
    ON platform_app.pac_asset_category_dict(sort_order, pac_category_code);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V113] create idx_pac_asset_category_sort: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_pac_asset_type_category_sort
    ON platform_app.pac_asset_type_dict(pac_category_code, sort_order, pac_type_code);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V113] create idx_pac_asset_type_category_sort: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_pac_clue_default_landing_sort
    ON platform_app.pac_clue_default_landing_meta(sort_order, clue_type_code);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V113] create idx_pac_clue_default_landing_sort: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF to_regprocedure('platform_app.update_modified_column()') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_set_pac_asset_category_updated_at ON platform_app.pac_asset_category_dict;
    CREATE TRIGGER trg_set_pac_asset_category_updated_at
      BEFORE UPDATE ON platform_app.pac_asset_category_dict
      FOR EACH ROW
      EXECUTE FUNCTION platform_app.update_modified_column();

    DROP TRIGGER IF EXISTS trg_set_pac_asset_type_updated_at ON platform_app.pac_asset_type_dict;
    CREATE TRIGGER trg_set_pac_asset_type_updated_at
      BEFORE UPDATE ON platform_app.pac_asset_type_dict
      FOR EACH ROW
      EXECUTE FUNCTION platform_app.update_modified_column();

    DROP TRIGGER IF EXISTS trg_set_pac_clue_default_landing_updated_at ON platform_app.pac_clue_default_landing_meta;
    CREATE TRIGGER trg_set_pac_clue_default_landing_updated_at
      BEFORE UPDATE ON platform_app.pac_clue_default_landing_meta
      FOR EACH ROW
      EXECUTE FUNCTION platform_app.update_modified_column();
  END IF;
END $$;

INSERT INTO platform_app.pac_asset_category_dict (
  pac_category_code, name_zh, display_name_zh, description,
  sort_order, status, built_in, tenant_can_add_peer, extensible_note, version_tag
)
VALUES
  ('PAC_RE', '不动产', '不动产', '房屋、土地、在建工程及相关不动产权益。', 10, 'ENABLED', TRUE, FALSE, '一级分类固定，不开放租户同级扩展。', 'PAC_CATALOG_V1'),
  ('PAC_TR', '交通运输工具', '交通运输工具', '机动车、营运及特种车辆、船舶及其他运输工具。', 20, 'ENABLED', TRUE, FALSE, '一级分类固定，不开放租户同级扩展。', 'PAC_CATALOG_V1'),
  ('PAC_FA', '资金账户', '资金账户', '银行、支付、证券资金、公积金及其他账户型资金。', 30, 'ENABLED', TRUE, FALSE, '一级分类固定，不开放租户同级扩展。', 'PAC_CATALOG_V1'),
  ('PAC_EI', '股权及投资权益', '股权及投资权益', '公司股权、出资份额、证券持仓、基金及资管受益权。', 40, 'ENABLED', TRUE, FALSE, '一级分类固定，不开放租户同级扩展。', 'PAC_CATALOG_V1'),
  ('PAC_RR', '债权及应收权益', '债权及应收权益', '应收账款、借款债权、票据权利及返还请求权。', 50, 'ENABLED', TRUE, FALSE, '一级分类固定，不开放租户同级扩展。', 'PAC_CATALOG_V1'),
  ('PAC_ME', '动产及设备', '动产及设备', '机器设备、办公电子设备、专用设备及一般动产。', 60, 'ENABLED', TRUE, FALSE, '一级分类固定，不开放租户同级扩展。', 'PAC_CATALOG_V1'),
  ('PAC_IG', '存货及商品', '存货及商品', '原材料、半成品、库存商品及平台商品。', 70, 'ENABLED', TRUE, FALSE, '一级分类固定，不开放租户同级扩展。', 'PAC_CATALOG_V1'),
  ('PAC_IA', '知识产权及无形资产', '知识产权及无形资产', '商标、专利、著作权、域名及其他无形资产。', 80, 'ENABLED', TRUE, FALSE, '一级分类固定，不开放租户同级扩展。', 'PAC_CATALOG_V1'),
  ('PAC_FI', '金融保险权益', '金融保险权益', '保险、年金、债券、理财及其他金融产品权益。', 90, 'ENABLED', TRUE, FALSE, '一级分类固定，不开放租户同级扩展。', 'PAC_CATALOG_V1'),
  ('PAC_IB', '收入及经营收益权益', '收入及经营收益权益', '工资、经营收入、租金、分红及待结算收益。', 100, 'ENABLED', TRUE, FALSE, '一级分类固定，不开放租户同级扩展。', 'PAC_CATALOG_V1'),
  ('PAC_OP', '其他财产权益', '其他财产权益', '数字平台权益、补偿权益、复杂权益及人工审计兜底。', 110, 'ENABLED', TRUE, FALSE, '一级分类固定，不开放租户同级扩展。', 'PAC_CATALOG_V1')
ON CONFLICT (pac_category_code) DO UPDATE SET
  name_zh = EXCLUDED.name_zh,
  display_name_zh = EXCLUDED.display_name_zh,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  status = EXCLUDED.status,
  built_in = EXCLUDED.built_in,
  tenant_can_add_peer = EXCLUDED.tenant_can_add_peer,
  extensible_note = EXCLUDED.extensible_note,
  version_tag = EXCLUDED.version_tag,
  updated_at = NOW();

INSERT INTO platform_app.pac_asset_type_dict (
  pac_type_code, pac_category_code, name_zh, display_name_zh, description,
  sort_order, status, built_in, tenant_can_add_peer, allow_manual_select,
  review_required_by_default, old_code_derivation_mode, old_code_derivation_hint, version_tag
)
VALUES
  ('PAC_RE_BUILDING', 'PAC_RE', '房屋及建筑物', '房屋及建筑物', '住宅、商铺、办公楼、厂房、仓储、车位等建筑物本体。', 101, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_RE_LAND', 'PAC_RE', '土地使用权', '土地使用权', '各类土地使用权及相关地上地下权益。', 102, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_RE_CONSTRUCTION', 'PAC_RE', '在建工程', '在建工程', '在建项目、未完工建筑物及建设阶段权益。', 103, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_RE_SHARE', 'PAC_RE', '不动产共有或份额权益', '不动产共有或份额权益', '不动产共有份额、按份权益、代持份额。', 104, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_RE_OTHER', 'PAC_RE', '其他不动产权益', '其他不动产权益', '明确属于不动产但不落前述四类。', 105, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),

  ('PAC_TR_MOTOR', 'PAC_TR', '机动车', '机动车', '小汽车、货车、客车等一般机动车。', 201, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_TR_OPERATING_SPECIAL', 'PAC_TR', '营运及特种车辆', '营运及特种车辆', '营运车辆、工程车辆、特种作业车辆。', 202, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_TR_OTHER', 'PAC_TR', '船舶及其他运输工具', '船舶及其他运输工具', '船舶、航空器及其他运输工具。', 203, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),

  ('PAC_FA_BANK', 'PAC_FA', '银行及存款账户', '银行及存款账户', '银行活期、定期、存单及银行结算账户。', 301, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_FA_CASH', 'PAC_FA', '现金及现金等价物', '现金及现金等价物', '实物现金、营业现金及近似现金资产。', 302, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_FA_PAYMENT', 'PAC_FA', '第三方支付账户', '第三方支付账户', '支付宝、微信及其他第三方支付账户余额。', 303, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_FA_SECURITIES_SPECIAL', 'PAC_FA', '证券资金及专项资金账户', '证券资金及专项资金账户', '证券资金账户及其他专项账户型资金。', 304, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_FA_HOUSING_SOCIAL', 'PAC_FA', '公积金及社保资金账户', '公积金及社保资金账户', '公积金账户及可执行的社保类资金账户。', 305, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_FA_MARGIN_ESCROW', 'PAC_FA', '保证金及监管账户', '保证金及监管账户', '保证金、监管账户及类似受控资金账户。', 306, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_FA_OTHER', 'PAC_FA', '其他资金账户', '其他资金账户', '明确为账户型资金但不落前述六类。', 307, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),

  ('PAC_EI_COMPANY_EQUITY', 'PAC_EI', '公司股权', '公司股权', '有限责任公司股权、非上市股份等公司股权性权益。', 401, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_EI_CAPITAL_SHARE', 'PAC_EI', '合伙及其他出资份额', '合伙及其他出资份额', '合伙企业份额及其他出资份额。', 402, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_EI_SECURITIES_HOLDING', 'PAC_EI', '证券持仓', '证券持仓', '上市股票等公开市场证券持仓权益。', 403, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_EI_FUND_PRIVATE', 'PAC_EI', '基金及私募份额', '基金及私募份额', '基金、私募及同类集合投资份额。', 404, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_EI_TRUST_AM', 'PAC_EI', '信托及资管受益权', '信托及资管受益权', '信托受益权及资管计划受益权。', 405, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_EI_OTHER', 'PAC_EI', '其他投资权益', '其他投资权益', '明确属于投资性权益但不落前述五类。', 406, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),

  ('PAC_RR_AR', 'PAC_RR', '应收账款', '应收账款', '企业经营性应收账款。', 501, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_RR_GENERAL_CLAIM', 'PAC_RR', '借款及一般债权', '借款及一般债权', '借款债权、到期债权及一般合同债权。', 502, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_RR_OPERATION_CLAIM', 'PAC_RR', '工程及经营性应收', '工程及经营性应收', '工程款、货款、租金债权及经营性回款。', 503, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_RR_BILL_REFUND', 'PAC_RR', '票据及返还请求权', '票据及返还请求权', '票据权利、押金返还、退款返利等请求权。', 504, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_RR_OTHER', 'PAC_RR', '其他债权及应收权益', '其他债权及应收权益', '明确属于债权性财产但不落前述四类。', 505, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),

  ('PAC_ME_EQUIPMENT', 'PAC_ME', '机器设备及工具', '机器设备及工具', '生产设备、机械设备及一般工具设备。', 601, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_ME_OFFICE_ELECTRONIC', 'PAC_ME', '办公及电子设备', '办公及电子设备', '办公设备、电子设备、信息终端。', 602, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_ME_SPECIAL_ENGINEERING', 'PAC_ME', '专用及工程设备', '专用及工程设备', '专用设备、模具、工程类设备。', 603, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_ME_VALUABLE', 'PAC_ME', '贵重物品', '贵重物品', '贵金属、珠宝、艺术品、收藏品、奢侈品。', 604, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_ME_GENERAL', 'PAC_ME', '一般动产', '一般动产', '家具家电及一般可扣押动产。', 605, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_ME_OTHER', 'PAC_ME', '其他动产设备', '其他动产设备', '明确属于动产设备但不落前述五类。', 606, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),

  ('PAC_IG_RAW', 'PAC_IG', '原材料', '原材料', '原材料及原料型库存。', 701, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IG_SEMI', 'PAC_IG', '在制品及半成品', '在制品及半成品', '在制品、半成品及生产过程库存。', 702, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IG_FINISHED_INVENTORY', 'PAC_IG', '存货及库存商品', '存货及库存商品', '成品、库存商品及一般存货。', 703, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IG_PLATFORM_GOODS', 'PAC_IG', '电商及平台商品', '电商及平台商品', '电商仓商品、寄售商品及平台类库存。', 704, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IG_OTHER', 'PAC_IG', '其他存货及商品', '其他存货及商品', '明确属于存货商品但不落前述四类。', 705, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),

  ('PAC_IA_BRAND', 'PAC_IA', '商标及品牌标识', '商标及品牌标识', '商标权、品牌标识、商号及类似品牌权益。', 801, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IA_PATENT_TECH', 'PAC_IA', '专利及技术类权益', '专利及技术类权益', '专利、技术秘密及技术性无形资产。', 802, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IA_COPYRIGHT_SOFTWARE', 'PAC_IA', '著作权及软件著作权', '著作权及软件著作权', '著作权、软件著作权及相关版权资产。', 803, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IA_DOMAIN_ID', 'PAC_IA', '域名及网络标识', '域名及网络标识', '域名、网络标识及平台名称类标识权益。', 804, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IA_GENERAL_IP', 'PAC_IA', '其他知识产权及无形资产', '其他知识产权及无形资产', '特许经营权及其他无法再细分的无形资产。', 805, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),

  ('PAC_FI_INSURANCE', 'PAC_FI', '保险给付及现金价值权益', '保险给付及现金价值权益', '保单现金价值、理赔请求权及一般保险权益。', 901, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_FI_ANNUITY', 'PAC_FI', '年金及储蓄型保险权益', '年金及储蓄型保险权益', '年金保险及长期储蓄型保险权益。', 902, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_FI_FIXED_INCOME', 'PAC_FI', '债券及固定收益产品', '债券及固定收益产品', '债券、票息型及固定收益金融产品。', 903, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_FI_WEALTH_AM', 'PAC_FI', '理财及银行资管产品', '理财及银行资管产品', '理财产品、银行资管及同类产品权益。', 904, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_FI_OTHER_FINANCIAL', 'PAC_FI', '期货衍生及其他金融权益', '期货衍生及其他金融权益', '期货、衍生品及其他金融产品权益。', 905, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),

  ('PAC_IB_WAGE_SERVICE', 'PAC_IB', '工资及劳务报酬', '工资及劳务报酬', '工资、奖金、劳务报酬等个人劳动收益。', 1001, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IB_BUSINESS', 'PAC_IB', '经营收入', '经营收入', '企业或个体经营性持续收入。', 1002, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IB_RENT_USE', 'PAC_IB', '租金及使用费收益', '租金及使用费收益', '房屋设备租金及使用费类收益。', 1003, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IB_DIVIDEND', 'PAC_IB', '分红及投资分配收益', '分红及投资分配收益', '股东分红、投资收益分配等回款。', 1004, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IB_PLATFORM', 'PAC_IB', '平台及渠道待结算收益', '平台及渠道待结算收益', '平台待结算款、渠道回款、周期结算收入。', 1005, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_IB_OTHER', 'PAC_IB', '其他持续性收益', '其他持续性收益', '明确属于持续性收益但不落前述五类。', 1006, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),

  ('PAC_OP_COMPENSATION', 'PAC_OP', '补偿及程序性受偿权益', '补偿及程序性受偿权益', '拆迁补偿、征收补偿、破产受偿等程序性权益。', 1101, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_OP_DIGITAL_PLATFORM', 'PAC_OP', '数字及平台财产权益', '数字及平台财产权益', '电商店铺、平台经营账号、数字藏品等平台型权益。', 1102, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_OP_COMPLEX', 'PAC_OP', '混合或复杂财产权益', '混合或复杂财产权益', '共有、代持、第三人占有、待析产权利等复杂权益。', 1103, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_OP_PENDING_VERIFY', 'PAC_OP', '待核验财产权益', '待核验财产权益', '线索型、待核验、尚未完成归类确认的财产。', 1104, 'ENABLED', TRUE, FALSE, FALSE, TRUE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_OP_MANUAL_REVIEW', 'PAC_OP', '待人工审计财产权益', '待人工审计财产权益', '白名单外旧码、歧义码、冲突码的人工审计落点。', 1105, 'ENABLED', TRUE, FALSE, FALSE, TRUE, 'NONE', NULL, 'PAC_CATALOG_V1'),
  ('PAC_OP_OTHER', 'PAC_OP', '其他兜底权益', '其他兜底权益', '明确属于其他财产权益且经人工确认的兜底类型。', 1106, 'ENABLED', TRUE, FALSE, TRUE, FALSE, 'NONE', NULL, 'PAC_CATALOG_V1')
ON CONFLICT (pac_type_code) DO UPDATE SET
  pac_category_code = EXCLUDED.pac_category_code,
  name_zh = EXCLUDED.name_zh,
  display_name_zh = EXCLUDED.display_name_zh,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  status = EXCLUDED.status,
  built_in = EXCLUDED.built_in,
  tenant_can_add_peer = EXCLUDED.tenant_can_add_peer,
  allow_manual_select = EXCLUDED.allow_manual_select,
  review_required_by_default = EXCLUDED.review_required_by_default,
  old_code_derivation_mode = EXCLUDED.old_code_derivation_mode,
  old_code_derivation_hint = EXCLUDED.old_code_derivation_hint,
  version_tag = EXCLUDED.version_tag,
  updated_at = NOW();

INSERT INTO platform_app.pac_clue_default_landing_meta (
  clue_type_code, default_pac_category_code, default_pac_type_code,
  auto_convert_allowed, manual_confirmation_required, reason,
  sort_order, status, built_in, version_tag
)
VALUES
  ('ASSET_REAL_ESTATE', NULL, NULL, FALSE, TRUE, '不动产线索类型过宽，可能落房屋、土地、在建工程或份额权益，必须人工确认。', 10, 'ENABLED', TRUE, 'PAC_CATALOG_V1'),
  ('ASSET_VEHICLE', 'PAC_TR', 'PAC_TR_MOTOR', TRUE, FALSE, '车辆线索语义稳定，默认落机动车。', 20, 'ENABLED', TRUE, 'PAC_CATALOG_V1'),
  ('ASSET_BANK_ACCOUNT', 'PAC_FA', 'PAC_FA_BANK', TRUE, FALSE, '银行账户线索语义稳定，默认落银行及存款账户。', 30, 'ENABLED', TRUE, 'PAC_CATALOG_V1'),
  ('ASSET_EQUITY', 'PAC_EI', 'PAC_EI_COMPANY_EQUITY', TRUE, FALSE, '股权线索第一版默认落公司股权。', 40, 'ENABLED', TRUE, 'PAC_CATALOG_V1'),
  ('ASSET_RECEIVABLE', 'PAC_RR', 'PAC_RR_AR', TRUE, FALSE, '应收账款线索第一版默认落应收账款。', 50, 'ENABLED', TRUE, 'PAC_CATALOG_V1'),
  ('ASSET_EQUIPMENT', 'PAC_ME', 'PAC_ME_EQUIPMENT', TRUE, FALSE, '设备线索第一版默认落机器设备及工具。', 60, 'ENABLED', TRUE, 'PAC_CATALOG_V1'),
  ('ASSET_INVENTORY', 'PAC_IG', 'PAC_IG_FINISHED_INVENTORY', TRUE, FALSE, '存货线索第一版默认落存货及库存商品。', 70, 'ENABLED', TRUE, 'PAC_CATALOG_V1'),
  ('ASSET_INTELLECTUAL_PROPERTY', 'PAC_IA', 'PAC_IA_GENERAL_IP', TRUE, FALSE, '知识产权线索第一版默认落知识产权通用桶位。', 80, 'ENABLED', TRUE, 'PAC_CATALOG_V1'),
  ('ASSET_INSURANCE_BENEFIT', 'PAC_FI', 'PAC_FI_INSURANCE', TRUE, FALSE, '保险权益线索语义稳定，默认落保险给付及现金价值权益。', 90, 'ENABLED', TRUE, 'PAC_CATALOG_V1'),
  ('ASSET_HOUSING_FUND_SOCIAL_SECURITY_SALARY', NULL, NULL, FALSE, TRUE, '公积金社保工资线索同时跨资金账户与收入权益，禁止静默落到单一类型。', 100, 'ENABLED', TRUE, 'PAC_CATALOG_V1'),
  ('ASSET_OTHER', NULL, NULL, FALSE, TRUE, '其他财产线索类型过宽，只能人工确认，不允许默认进入兜底类型。', 110, 'ENABLED', TRUE, 'PAC_CATALOG_V1')
ON CONFLICT (clue_type_code) DO UPDATE SET
  default_pac_category_code = EXCLUDED.default_pac_category_code,
  default_pac_type_code = EXCLUDED.default_pac_type_code,
  auto_convert_allowed = EXCLUDED.auto_convert_allowed,
  manual_confirmation_required = EXCLUDED.manual_confirmation_required,
  reason = EXCLUDED.reason,
  sort_order = EXCLUDED.sort_order,
  status = EXCLUDED.status,
  built_in = EXCLUDED.built_in,
  version_tag = EXCLUDED.version_tag,
  updated_at = NOW();

CREATE OR REPLACE VIEW platform_app.pac_asset_catalog_snapshot AS
WITH latest_catalog_update AS (
  SELECT COALESCE(MAX(updated_at), NOW()) AS generated_at
  FROM (
    SELECT MAX(updated_at) AS updated_at FROM platform_app.pac_asset_category_dict
    UNION ALL
    SELECT MAX(updated_at) AS updated_at FROM platform_app.pac_asset_type_dict
    UNION ALL
    SELECT MAX(updated_at) AS updated_at FROM platform_app.pac_clue_default_landing_meta
  ) AS updates
)
SELECT
  'PAC_CATALOG_V1'::VARCHAR(32) AS snapshot_version,
  latest_catalog_update.generated_at,
  (SELECT COUNT(*) FROM platform_app.pac_asset_category_dict WHERE status = 'ENABLED') AS category_count,
  (SELECT COUNT(*) FROM platform_app.pac_asset_type_dict WHERE status = 'ENABLED') AS type_count,
  (SELECT COUNT(*) FROM platform_app.pac_clue_default_landing_meta WHERE status = 'ENABLED') AS clue_default_landing_count,
  COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'pacCategoryCode', c.pac_category_code,
        'nameZh', c.name_zh,
        'displayNameZh', COALESCE(c.display_name_zh, c.name_zh),
        'description', c.description,
        'sortOrder', c.sort_order,
        'status', c.status,
        'builtIn', c.built_in,
        'tenantCanAddPeer', c.tenant_can_add_peer,
        'versionTag', c.version_tag,
        'types', COALESCE((
          SELECT jsonb_agg(
            jsonb_build_object(
              'pacTypeCode', t.pac_type_code,
              'pacCategoryCode', t.pac_category_code,
              'nameZh', t.name_zh,
              'displayNameZh', COALESCE(t.display_name_zh, t.name_zh),
              'description', t.description,
              'sortOrder', t.sort_order,
              'status', t.status,
              'builtIn', t.built_in,
              'tenantCanAddPeer', t.tenant_can_add_peer,
              'allowManualSelect', t.allow_manual_select,
              'reviewRequiredByDefault', t.review_required_by_default,
              'oldCodeDerivationMode', t.old_code_derivation_mode,
              'oldCodeDerivationHint', t.old_code_derivation_hint,
              'versionTag', t.version_tag
            )
            ORDER BY t.sort_order, t.pac_type_code
          )
          FROM platform_app.pac_asset_type_dict t
          WHERE t.pac_category_code = c.pac_category_code
            AND t.status = 'ENABLED'
        ), '[]'::jsonb)
      )
      ORDER BY c.sort_order, c.pac_category_code
    )
    FROM platform_app.pac_asset_category_dict c
    WHERE c.status = 'ENABLED'
  ), '[]'::jsonb) AS categories_json,
  COALESCE((
    SELECT jsonb_agg(
      jsonb_build_object(
        'clueTypeCode', l.clue_type_code,
        'defaultPacCategoryCode', l.default_pac_category_code,
        'defaultPacTypeCode', l.default_pac_type_code,
        'autoConvertAllowed', l.auto_convert_allowed,
        'manualConfirmationRequired', l.manual_confirmation_required,
        'reason', l.reason,
        'sortOrder', l.sort_order,
        'status', l.status,
        'builtIn', l.built_in,
        'versionTag', l.version_tag
      )
      ORDER BY l.sort_order, l.clue_type_code
    )
    FROM platform_app.pac_clue_default_landing_meta l
    WHERE l.status = 'ENABLED'
  ), '[]'::jsonb) AS clue_default_landings_json
FROM latest_catalog_update;

COMMIT;