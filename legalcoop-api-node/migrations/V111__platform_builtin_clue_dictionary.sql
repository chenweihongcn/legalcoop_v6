-- V111__platform_builtin_clue_dictionary.sql
-- Goal:
-- 1) Establish platform-owned source-of-truth tables for built-in clue categories, types and conversion rules.
-- 2) Establish a tenant-owned extension layer limited to source/channel/tag/display alias/template.
-- 3) Seed built-in categories, standard types and baseline conversion rules.
-- 4) Keep legacy compatibility structures intact: platform_app.clue_dict, tenant_app.clue_dict,
--    tenant_app.case_clue, tenant_app.asset_clues, tenant_app.clue_asset_links,
--    tenant_app.clue_conversion_events.

BEGIN;

SELECT set_config('app.platform_bypass', 'true', true);

CREATE SCHEMA IF NOT EXISTS platform_app;
CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE TABLE IF NOT EXISTS platform_app.clue_standard_category_dict (
  category_code      VARCHAR(64) PRIMARY KEY,
  name_zh            VARCHAR(128) NOT NULL,
  business_boundary  TEXT NOT NULL,
  sort_order         INTEGER NOT NULL DEFAULT 0,
  status             VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_platform_clue_category_code_upper
    CHECK (category_code = UPPER(category_code)),
  CONSTRAINT chk_platform_clue_category_status
    CHECK (status IN ('ENABLED', 'DISABLED')),
  CONSTRAINT chk_platform_clue_category_builtin
    CHECK (built_in = TRUE)
);

CREATE TABLE IF NOT EXISTS platform_app.clue_standard_type_dict (
  type_code          VARCHAR(64) PRIMARY KEY,
  category_code      VARCHAR(64) NOT NULL,
  type_key           VARCHAR(64) NOT NULL,
  name_zh            VARCHAR(128) NOT NULL,
  description        TEXT,
  sort_order         INTEGER NOT NULL DEFAULT 0,
  status             VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_platform_clue_standard_type_category
    FOREIGN KEY (category_code)
    REFERENCES platform_app.clue_standard_category_dict(category_code)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  CONSTRAINT uk_platform_clue_standard_type_category_key
    UNIQUE (category_code, type_key),
  CONSTRAINT chk_platform_clue_standard_type_code_upper
    CHECK (type_code = UPPER(type_code)),
  CONSTRAINT chk_platform_clue_standard_type_key_upper
    CHECK (type_key = UPPER(type_key)),
  CONSTRAINT chk_platform_clue_standard_type_prefix
    CHECK (POSITION(category_code || '_' IN type_code) = 1),
  CONSTRAINT chk_platform_clue_standard_type_status
    CHECK (status IN ('ENABLED', 'DISABLED')),
  CONSTRAINT chk_platform_clue_standard_type_builtin
    CHECK (built_in = TRUE)
);

CREATE TABLE IF NOT EXISTS platform_app.clue_standard_conversion_rule_dict (
  rule_code              VARCHAR(256) PRIMARY KEY,
  clue_type_code         VARCHAR(64) NOT NULL,
  target_object_type     VARCHAR(32) NOT NULL,
  target_ref_code        VARCHAR(64) NOT NULL DEFAULT '',
  relation_kind          VARCHAR(32) NOT NULL DEFAULT 'CREATE',
  allow_manual           BOOLEAN NOT NULL DEFAULT TRUE,
  allow_auto_sync        BOOLEAN NOT NULL DEFAULT FALSE,
  requires_verification  BOOLEAN NOT NULL DEFAULT TRUE,
  evidence_required      BOOLEAN NOT NULL DEFAULT FALSE,
  description            TEXT,
  sort_order             INTEGER NOT NULL DEFAULT 0,
  status                 VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in               BOOLEAN NOT NULL DEFAULT TRUE,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_platform_clue_conversion_rule_type
    FOREIGN KEY (clue_type_code)
    REFERENCES platform_app.clue_standard_type_dict(type_code)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  CONSTRAINT uk_platform_clue_conversion_rule
    UNIQUE (clue_type_code, target_object_type, target_ref_code, relation_kind),
  CONSTRAINT chk_platform_clue_conversion_rule_code_upper
    CHECK (rule_code = UPPER(rule_code)),
  CONSTRAINT chk_platform_clue_conversion_target_type
    CHECK (target_object_type IN ('PROPERTY', 'SUBJECT', 'ADDRESS', 'TASK', 'MATERIAL', 'TIMELINE')),
  CONSTRAINT chk_platform_clue_conversion_target_ref_upper
    CHECK (target_ref_code = UPPER(target_ref_code)),
  CONSTRAINT chk_platform_clue_conversion_relation_kind
    CHECK (relation_kind IN ('CREATE', 'LINK', 'ASSOCIATE', 'APPEND')),
  CONSTRAINT chk_platform_clue_conversion_status
    CHECK (status IN ('ENABLED', 'DISABLED')),
  CONSTRAINT chk_platform_clue_conversion_builtin
    CHECK (built_in = TRUE)
);

CREATE TABLE IF NOT EXISTS tenant_app.clue_extension_config (
  id                    BIGSERIAL PRIMARY KEY,
  tenant_id             VARCHAR(64) NOT NULL,
  applies_to_type_code  VARCHAR(64),
  extension_type        VARCHAR(32) NOT NULL,
  extension_code        VARCHAR(64) NOT NULL,
  display_name          VARCHAR(256) NOT NULL,
  template_text         TEXT,
  extra_json            JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort_order            INTEGER NOT NULL DEFAULT 0,
  status                VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in              BOOLEAN NOT NULL DEFAULT FALSE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_tenant_clue_extension_type
    FOREIGN KEY (applies_to_type_code)
    REFERENCES platform_app.clue_standard_type_dict(type_code)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  CONSTRAINT chk_tenant_clue_extension_type_upper
    CHECK (extension_type = UPPER(extension_type)),
  CONSTRAINT chk_tenant_clue_extension_status
    CHECK (status IN ('ENABLED', 'DISABLED')),
  CONSTRAINT chk_tenant_clue_extension_kind
    CHECK (extension_type IN ('SOURCE', 'CHANNEL', 'TAG', 'DISPLAY_ALIAS', 'DESCRIPTION_TEMPLATE')),
  CONSTRAINT chk_tenant_clue_extension_builtin_false
    CHECK (built_in = FALSE),
  CONSTRAINT chk_tenant_clue_extension_code_not_blank
    CHECK (BTRIM(extension_code) <> ''),
  CONSTRAINT chk_tenant_clue_extension_display_name_not_blank
    CHECK (BTRIM(display_name) <> ''),
  CONSTRAINT chk_tenant_clue_extension_alias_scope
    CHECK (extension_type <> 'DISPLAY_ALIAS' OR applies_to_type_code IS NOT NULL),
  CONSTRAINT chk_tenant_clue_extension_template_scope
    CHECK (extension_type <> 'DESCRIPTION_TEMPLATE' OR applies_to_type_code IS NOT NULL),
  CONSTRAINT chk_tenant_clue_extension_template_required
    CHECK (extension_type <> 'DESCRIPTION_TEMPLATE' OR (template_text IS NOT NULL AND BTRIM(template_text) <> '')),
  CONSTRAINT chk_tenant_clue_extension_fixed_code_for_alias_template
    CHECK (extension_type NOT IN ('DISPLAY_ALIAS', 'DESCRIPTION_TEMPLATE') OR extension_code = 'DEFAULT')
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_platform_clue_category_sort
    ON platform_app.clue_standard_category_dict(sort_order, category_code);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V111] create idx_platform_clue_category_sort: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_platform_clue_type_category_sort
    ON platform_app.clue_standard_type_dict(category_code, sort_order, type_code);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V111] create idx_platform_clue_type_category_sort: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_platform_clue_rule_type_sort
    ON platform_app.clue_standard_conversion_rule_dict(clue_type_code, sort_order, target_object_type, relation_kind);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V111] create idx_platform_clue_rule_type_sort: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_tenant_clue_extension_tenant_type
    ON tenant_app.clue_extension_config(tenant_id, applies_to_type_code, extension_type, sort_order);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V111] create idx_tenant_clue_extension_tenant_type: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE UNIQUE INDEX IF NOT EXISTS uk_tenant_clue_extension_scope
    ON tenant_app.clue_extension_config(tenant_id, COALESCE(applies_to_type_code, ''), extension_type, extension_code);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V111] create uk_tenant_clue_extension_scope: %', SQLERRM;
END $$;

ALTER TABLE tenant_app.clue_extension_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.clue_extension_config FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON tenant_app.clue_extension_config;
CREATE POLICY tenant_isolation ON tenant_app.clue_extension_config
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (
    (tenant_id = current_setting('app.current_tenant', true))
    OR (current_setting('app.platform_bypass', true) = 'true')
  )
  WITH CHECK (
    (tenant_id = current_setting('app.current_tenant', true))
    OR (current_setting('app.platform_bypass', true) = 'true')
  );

CREATE OR REPLACE FUNCTION platform_app.validate_tenant_clue_extension_config()
RETURNS trigger AS $$
BEGIN
  NEW.tenant_id := BTRIM(NEW.tenant_id);
  IF NEW.tenant_id IS NULL OR NEW.tenant_id = '' THEN
    RAISE EXCEPTION 'tenant_id is required for tenant clue extension config' USING ERRCODE = '23514';
  END IF;

  NEW.extension_type := UPPER(BTRIM(NEW.extension_type));
  NEW.extension_code := UPPER(BTRIM(NEW.extension_code));
  NEW.status := UPPER(BTRIM(COALESCE(NEW.status, 'ENABLED')));

  IF NEW.applies_to_type_code IS NOT NULL THEN
    NEW.applies_to_type_code := UPPER(BTRIM(NEW.applies_to_type_code));
    IF NEW.applies_to_type_code = '' THEN
      NEW.applies_to_type_code := NULL;
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM platform_app.clue_standard_category_dict c
    WHERE c.category_code = NEW.extension_code
  ) OR EXISTS (
    SELECT 1
    FROM platform_app.clue_standard_type_dict t
    WHERE t.type_code = NEW.extension_code
  ) THEN
    RAISE EXCEPTION 'tenant extension code may not reuse platform built-in clue code: %', NEW.extension_code USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_validate_tenant_clue_extension_config ON tenant_app.clue_extension_config;
CREATE TRIGGER trg_validate_tenant_clue_extension_config
  BEFORE INSERT OR UPDATE ON tenant_app.clue_extension_config
  FOR EACH ROW
  EXECUTE FUNCTION platform_app.validate_tenant_clue_extension_config();

DO $$
BEGIN
  IF to_regprocedure('platform_app.update_modified_column()') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_set_platform_clue_category_updated_at ON platform_app.clue_standard_category_dict;
    CREATE TRIGGER trg_set_platform_clue_category_updated_at
      BEFORE UPDATE ON platform_app.clue_standard_category_dict
      FOR EACH ROW
      EXECUTE FUNCTION platform_app.update_modified_column();

    DROP TRIGGER IF EXISTS trg_set_platform_clue_type_updated_at ON platform_app.clue_standard_type_dict;
    CREATE TRIGGER trg_set_platform_clue_type_updated_at
      BEFORE UPDATE ON platform_app.clue_standard_type_dict
      FOR EACH ROW
      EXECUTE FUNCTION platform_app.update_modified_column();

    DROP TRIGGER IF EXISTS trg_set_platform_clue_rule_updated_at ON platform_app.clue_standard_conversion_rule_dict;
    CREATE TRIGGER trg_set_platform_clue_rule_updated_at
      BEFORE UPDATE ON platform_app.clue_standard_conversion_rule_dict
      FOR EACH ROW
      EXECUTE FUNCTION platform_app.update_modified_column();

    DROP TRIGGER IF EXISTS trg_set_tenant_clue_extension_updated_at ON tenant_app.clue_extension_config;
    CREATE TRIGGER trg_set_tenant_clue_extension_updated_at
      BEFORE UPDATE ON tenant_app.clue_extension_config
      FOR EACH ROW
      EXECUTE FUNCTION platform_app.update_modified_column();
  ELSE
    RAISE NOTICE 'SKIP [V111] update_modified_column trigger install: function missing';
  END IF;
END $$;

INSERT INTO platform_app.clue_standard_category_dict (
  category_code, name_zh, business_boundary, sort_order, status, built_in
) VALUES
  ('ASSET', '财产线索', '记录尚待核实、但可能可执行、可保全、可处置的资产信息', 10, 'ENABLED', TRUE),
  ('SUBJECT', '主体线索', '记录与债务人、关联主体、控制关系有关的待核验信息', 20, 'ENABLED', TRUE),
  ('ADDRESS', '地址线索', '记录送达、查找、现场核验、经营地点有关的信息', 30, 'ENABLED', TRUE),
  ('BUSINESS', '经营线索', '记录经营持续性、交易活动、项目与客户供应链信息', 40, 'ENABLED', TRUE),
  ('FUNDS', '资金线索', '记录资金流向、账户、交易和异常付款收款信息', 50, 'ENABLED', TRUE),
  ('JUDICIAL_ENFORCEMENT', '司法执行线索', '记录诉讼、仲裁、执行、公示和司法状态信息', 60, 'ENABLED', TRUE),
  ('PERFORMANCE_REPAYMENT', '履行还款线索', '记录主动履行、和解、分期、代偿、抵债等履行信息', 70, 'ENABLED', TRUE),
  ('EVASION_ENFORCEMENT', '规避执行线索', '记录隐匿、转移、逃避送达、拒不履行等规避执行信息', 80, 'ENABLED', TRUE),
  ('OTHER', '其他线索', '仅作兜底，不鼓励长期替代标准分类', 90, 'ENABLED', TRUE)
ON CONFLICT (category_code) DO UPDATE
SET name_zh = EXCLUDED.name_zh,
    business_boundary = EXCLUDED.business_boundary,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    built_in = TRUE,
    updated_at = NOW();

WITH seed_types(category_code, type_key, type_code, name_zh, sort_order) AS (
  VALUES
    ('ASSET', 'REAL_ESTATE', 'ASSET_REAL_ESTATE', '不动产', 10),
    ('ASSET', 'VEHICLE', 'ASSET_VEHICLE', '车辆', 20),
    ('ASSET', 'BANK_ACCOUNT', 'ASSET_BANK_ACCOUNT', '银行账户', 30),
    ('ASSET', 'EQUITY', 'ASSET_EQUITY', '股权', 40),
    ('ASSET', 'RECEIVABLE', 'ASSET_RECEIVABLE', '应收账款', 50),
    ('ASSET', 'EQUIPMENT', 'ASSET_EQUIPMENT', '设备', 60),
    ('ASSET', 'INVENTORY', 'ASSET_INVENTORY', '存货', 70),
    ('ASSET', 'INTELLECTUAL_PROPERTY', 'ASSET_INTELLECTUAL_PROPERTY', '知识产权', 80),
    ('ASSET', 'INSURANCE_BENEFIT', 'ASSET_INSURANCE_BENEFIT', '保险权益', 90),
    ('ASSET', 'HOUSING_FUND_SOCIAL_SECURITY_SALARY', 'ASSET_HOUSING_FUND_SOCIAL_SECURITY_SALARY', '公积金社保工资', 100),
    ('ASSET', 'OTHER', 'ASSET_OTHER', '其他财产', 110),

    ('SUBJECT', 'LEGAL_REPRESENTATIVE', 'SUBJECT_LEGAL_REPRESENTATIVE', '法定代表人', 10),
    ('SUBJECT', 'ACTUAL_CONTROLLER', 'SUBJECT_ACTUAL_CONTROLLER', '实际控制人', 20),
    ('SUBJECT', 'SHAREHOLDER', 'SUBJECT_SHAREHOLDER', '股东', 30),
    ('SUBJECT', 'EXECUTIVE', 'SUBJECT_EXECUTIVE', '高管', 40),
    ('SUBJECT', 'AFFILIATED_ENTERPRISE', 'SUBJECT_AFFILIATED_ENTERPRISE', '关联企业', 50),
    ('SUBJECT', 'AFFILIATED_NATURAL_PERSON', 'SUBJECT_AFFILIATED_NATURAL_PERSON', '关联自然人', 60),
    ('SUBJECT', 'AGENT_HANDLER', 'SUBJECT_AGENT_HANDLER', '代理人经办人', 70),
    ('SUBJECT', 'OTHER', 'SUBJECT_OTHER', '其他主体', 80),

    ('ADDRESS', 'HOUSEHOLD_REGISTRATION', 'ADDRESS_HOUSEHOLD_REGISTRATION', '户籍地址', 10),
    ('ADDRESS', 'RESIDENCE', 'ADDRESS_RESIDENCE', '住所地', 20),
    ('ADDRESS', 'USUAL_RESIDENCE', 'ADDRESS_USUAL_RESIDENCE', '经常居住地', 30),
    ('ADDRESS', 'BUSINESS_PREMISES', 'ADDRESS_BUSINESS_PREMISES', '经营地址', 40),
    ('ADDRESS', 'OFFICE', 'ADDRESS_OFFICE', '办公地址', 50),
    ('ADDRESS', 'WAREHOUSE', 'ADDRESS_WAREHOUSE', '仓库地址', 60),
    ('ADDRESS', 'PROPERTY_LOCATION', 'ADDRESS_PROPERTY_LOCATION', '财产所在地', 70),
    ('ADDRESS', 'SERVICE_ADDRESS', 'ADDRESS_SERVICE_ADDRESS', '送达地址', 80),
    ('ADDRESS', 'OTHER', 'ADDRESS_OTHER', '其他地址', 90),

    ('BUSINESS', 'ACTUAL_OPERATION', 'BUSINESS_ACTUAL_OPERATION', '实际经营', 10),
    ('BUSINESS', 'STORE_FACTORY', 'BUSINESS_STORE_FACTORY', '门店厂房', 20),
    ('BUSINESS', 'CUSTOMER_RESOURCE', 'BUSINESS_CUSTOMER_RESOURCE', '客户资源', 30),
    ('BUSINESS', 'SUPPLIER', 'BUSINESS_SUPPLIER', '供应商', 40),
    ('BUSINESS', 'PROJECT', 'BUSINESS_PROJECT', '项目工程', 50),
    ('BUSINESS', 'TENDER_BIDDING', 'BUSINESS_TENDER_BIDDING', '招投标', 60),
    ('BUSINESS', 'ORDER_CONTRACT', 'BUSINESS_ORDER_CONTRACT', '订单合同', 70),
    ('BUSINESS', 'OPERATING_CASHFLOW', 'BUSINESS_OPERATING_CASHFLOW', '经营流水', 80),
    ('BUSINESS', 'OTHER', 'BUSINESS_OTHER', '其他经营', 90),

    ('FUNDS', 'BANK_STATEMENT', 'FUNDS_BANK_STATEMENT', '银行流水', 10),
    ('FUNDS', 'RECEIVING_ACCOUNT', 'FUNDS_RECEIVING_ACCOUNT', '收款账户', 20),
    ('FUNDS', 'PAYMENT_ACCOUNT', 'FUNDS_PAYMENT_ACCOUNT', '付款账户', 30),
    ('FUNDS', 'THIRD_PARTY_PAYMENT', 'FUNDS_THIRD_PARTY_PAYMENT', '第三方支付', 40),
    ('FUNDS', 'LARGE_TRANSACTION', 'FUNDS_LARGE_TRANSACTION', '大额交易', 50),
    ('FUNDS', 'FUND_TRANSFER', 'FUNDS_FUND_TRANSFER', '资金转移', 60),
    ('FUNDS', 'REPAYMENT_SOURCE', 'FUNDS_REPAYMENT_SOURCE', '回款来源', 70),
    ('FUNDS', 'OTHER', 'FUNDS_OTHER', '其他资金', 80),

    ('JUDICIAL_ENFORCEMENT', 'OTHER_CASE', 'JUDICIAL_ENFORCEMENT_OTHER_CASE', '其他案件', 10),
    ('JUDICIAL_ENFORCEMENT', 'ENFORCED_RECORD', 'JUDICIAL_ENFORCEMENT_ENFORCED_RECORD', '被执行信息', 20),
    ('JUDICIAL_ENFORCEMENT', 'DISHONEST_RECORD', 'JUDICIAL_ENFORCEMENT_DISHONEST_RECORD', '失信信息', 30),
    ('JUDICIAL_ENFORCEMENT', 'CONSUMPTION_RESTRICTION', 'JUDICIAL_ENFORCEMENT_CONSUMPTION_RESTRICTION', '限高信息', 40),
    ('JUDICIAL_ENFORCEMENT', 'SEIZURE_FREEZE', 'JUDICIAL_ENFORCEMENT_SEIZURE_FREEZE', '查封冻结', 50),
    ('JUDICIAL_ENFORCEMENT', 'AUCTION_DISPOSAL', 'JUDICIAL_ENFORCEMENT_AUCTION_DISPOSAL', '拍卖处置', 60),
    ('JUDICIAL_ENFORCEMENT', 'TERMINATED_THIS_TIME_CASE', 'JUDICIAL_ENFORCEMENT_TERMINATED_THIS_TIME_CASE', '终本案件', 70),
    ('JUDICIAL_ENFORCEMENT', 'BANKRUPTCY_CASE', 'JUDICIAL_ENFORCEMENT_BANKRUPTCY_CASE', '破产案件', 80),
    ('JUDICIAL_ENFORCEMENT', 'OTHER', 'JUDICIAL_ENFORCEMENT_OTHER', '其他司法执行', 90),

    ('PERFORMANCE_REPAYMENT', 'PROACTIVE_REPAYMENT', 'PERFORMANCE_REPAYMENT_PROACTIVE_REPAYMENT', '主动还款', 10),
    ('PERFORMANCE_REPAYMENT', 'INSTALLMENT_PERFORMANCE', 'PERFORMANCE_REPAYMENT_INSTALLMENT_PERFORMANCE', '分期履行', 20),
    ('PERFORMANCE_REPAYMENT', 'THIRD_PARTY_COMPENSATION', 'PERFORMANCE_REPAYMENT_THIRD_PARTY_COMPENSATION', '第三方代偿', 30),
    ('PERFORMANCE_REPAYMENT', 'SETTLEMENT_INTENTION', 'PERFORMANCE_REPAYMENT_SETTLEMENT_INTENTION', '和解意向', 40),
    ('PERFORMANCE_REPAYMENT', 'DEBT_SETTLEMENT_ASSET', 'PERFORMANCE_REPAYMENT_DEBT_SETTLEMENT_ASSET', '抵债财产', 50),
    ('PERFORMANCE_REPAYMENT', 'REPAYMENT_COMMITMENT', 'PERFORMANCE_REPAYMENT_REPAYMENT_COMMITMENT', '回款承诺', 60),
    ('PERFORMANCE_REPAYMENT', 'OTHER', 'PERFORMANCE_REPAYMENT_OTHER', '其他履行还款', 70),

    ('EVASION_ENFORCEMENT', 'CONCEALED_ASSET', 'EVASION_ENFORCEMENT_CONCEALED_ASSET', '隐匿财产', 10),
    ('EVASION_ENFORCEMENT', 'TRANSFERRED_ASSET', 'EVASION_ENFORCEMENT_TRANSFERRED_ASSET', '转移财产', 20),
    ('EVASION_ENFORCEMENT', 'UNDERVALUED_TRANSFER', 'EVASION_ENFORCEMENT_UNDERVALUED_TRANSFER', '低价转让', 30),
    ('EVASION_ENFORCEMENT', 'FAKE_TRANSACTION', 'EVASION_ENFORCEMENT_FAKE_TRANSACTION', '虚假交易', 40),
    ('EVASION_ENFORCEMENT', 'AFFILIATE_HOLDING', 'EVASION_ENFORCEMENT_AFFILIATE_HOLDING', '关联方代持', 50),
    ('EVASION_ENFORCEMENT', 'DEREGISTRATION_RELOCATION', 'EVASION_ENFORCEMENT_DEREGISTRATION_RELOCATION', '注销吊销迁移', 60),
    ('EVASION_ENFORCEMENT', 'EVADING_SERVICE', 'EVASION_ENFORCEMENT_EVADING_SERVICE', '逃避送达', 70),
    ('EVASION_ENFORCEMENT', 'REFUSAL_TO_PERFORM', 'EVASION_ENFORCEMENT_REFUSAL_TO_PERFORM', '拒不履行', 80),
    ('EVASION_ENFORCEMENT', 'OTHER', 'EVASION_ENFORCEMENT_OTHER', '其他规避执行', 90),

    ('OTHER', 'OTHER', 'OTHER_OTHER', '其他线索', 10)
)
INSERT INTO platform_app.clue_standard_type_dict (
  category_code, type_key, type_code, name_zh, sort_order, status, built_in
)
SELECT category_code, type_key, type_code, name_zh, sort_order, 'ENABLED', TRUE
FROM seed_types
ON CONFLICT (type_code) DO UPDATE
SET category_code = EXCLUDED.category_code,
    type_key = EXCLUDED.type_key,
    name_zh = EXCLUDED.name_zh,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    built_in = TRUE,
    updated_at = NOW();

WITH rule_templates(category_code, target_object_type, target_ref_code, relation_kind, allow_manual, allow_auto_sync, requires_verification, evidence_required, sort_order, description) AS (
  VALUES
    ('ASSET', 'PROPERTY', '', 'CREATE', TRUE, TRUE, TRUE, FALSE, 10, '财产线索可转财产台账'),
    ('ASSET', 'TASK', 'INVESTIGATION', 'CREATE', TRUE, FALSE, TRUE, FALSE, 20, '财产线索可派生调查事项'),
    ('ASSET', 'TASK', 'EXECUTION', 'CREATE', TRUE, FALSE, TRUE, FALSE, 30, '财产线索可派生执行事项'),
    ('ASSET', 'MATERIAL', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 40, '财产线索可关联证明材料'),
    ('ASSET', 'TIMELINE', '', 'APPEND', TRUE, FALSE, FALSE, FALSE, 50, '财产线索可写入时间线'),
    ('ASSET', 'SUBJECT', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 60, '财产线索必要时可关联主体'),

    ('SUBJECT', 'SUBJECT', '', 'CREATE', TRUE, FALSE, TRUE, FALSE, 10, '主体线索可转主体库'),
    ('SUBJECT', 'TASK', 'INVESTIGATION', 'CREATE', TRUE, FALSE, TRUE, FALSE, 20, '主体线索可派生调查事项'),
    ('SUBJECT', 'MATERIAL', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 30, '主体线索可关联证明材料'),
    ('SUBJECT', 'TIMELINE', '', 'APPEND', TRUE, FALSE, FALSE, FALSE, 40, '主体线索可写入时间线'),
    ('SUBJECT', 'ADDRESS', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 50, '主体线索必要时可关联地址'),

    ('ADDRESS', 'ADDRESS', '', 'CREATE', TRUE, FALSE, TRUE, FALSE, 10, '地址线索可转地址对象'),
    ('ADDRESS', 'TASK', 'INVESTIGATION', 'CREATE', TRUE, FALSE, TRUE, FALSE, 20, '地址线索可派生调查事项'),
    ('ADDRESS', 'MATERIAL', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 30, '地址线索可关联证明材料'),
    ('ADDRESS', 'TIMELINE', '', 'APPEND', TRUE, FALSE, FALSE, FALSE, 40, '地址线索可写入时间线'),

    ('BUSINESS', 'TASK', 'INVESTIGATION', 'CREATE', TRUE, FALSE, TRUE, FALSE, 10, '经营线索可派生调查事项'),
    ('BUSINESS', 'TIMELINE', '', 'APPEND', TRUE, FALSE, FALSE, FALSE, 20, '经营线索可写入时间线'),
    ('BUSINESS', 'MATERIAL', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 30, '经营线索可关联证明材料'),
    ('BUSINESS', 'SUBJECT', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 40, '经营线索必要时可派生主体关联'),
    ('BUSINESS', 'PROPERTY', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 50, '经营线索必要时可派生财产关联'),

    ('FUNDS', 'TASK', 'INVESTIGATION', 'CREATE', TRUE, FALSE, TRUE, FALSE, 10, '资金线索可派生调查事项'),
    ('FUNDS', 'TIMELINE', '', 'APPEND', TRUE, FALSE, FALSE, FALSE, 20, '资金线索可写入时间线'),
    ('FUNDS', 'MATERIAL', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 30, '资金线索可关联证明材料'),
    ('FUNDS', 'PROPERTY', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 40, '资金线索必要时可派生财产关联'),
    ('FUNDS', 'SUBJECT', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 50, '资金线索必要时可派生主体关联'),

    ('JUDICIAL_ENFORCEMENT', 'TASK', 'EXECUTION', 'CREATE', TRUE, FALSE, TRUE, FALSE, 10, '司法执行线索可派生执行事项'),
    ('JUDICIAL_ENFORCEMENT', 'TASK', 'LITIGATION', 'CREATE', TRUE, FALSE, TRUE, FALSE, 20, '司法执行线索可派生诉讼事项'),
    ('JUDICIAL_ENFORCEMENT', 'TIMELINE', '', 'APPEND', TRUE, FALSE, FALSE, FALSE, 30, '司法执行线索可写入时间线'),
    ('JUDICIAL_ENFORCEMENT', 'MATERIAL', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 40, '司法执行线索可关联证明材料'),
    ('JUDICIAL_ENFORCEMENT', 'SUBJECT', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 50, '司法执行线索必要时可派生主体关联'),
    ('JUDICIAL_ENFORCEMENT', 'PROPERTY', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 60, '司法执行线索必要时可派生财产关联'),

    ('PERFORMANCE_REPAYMENT', 'TASK', 'PERFORMANCE', 'CREATE', TRUE, FALSE, TRUE, FALSE, 10, '履行还款线索可派生履行事项'),
    ('PERFORMANCE_REPAYMENT', 'TASK', 'SETTLEMENT', 'CREATE', TRUE, FALSE, TRUE, FALSE, 20, '履行还款线索可派生和解事项'),
    ('PERFORMANCE_REPAYMENT', 'TIMELINE', '', 'APPEND', TRUE, FALSE, FALSE, FALSE, 30, '履行还款线索可写入时间线'),
    ('PERFORMANCE_REPAYMENT', 'MATERIAL', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 40, '履行还款线索可关联证明材料'),
    ('PERFORMANCE_REPAYMENT', 'PROPERTY', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 50, '履行还款线索必要时可派生财产关联'),

    ('EVASION_ENFORCEMENT', 'TASK', 'INVESTIGATION', 'CREATE', TRUE, FALSE, TRUE, FALSE, 10, '规避执行线索可派生调查事项'),
    ('EVASION_ENFORCEMENT', 'TASK', 'EXECUTION', 'CREATE', TRUE, FALSE, TRUE, FALSE, 20, '规避执行线索可派生执行事项'),
    ('EVASION_ENFORCEMENT', 'TIMELINE', '', 'APPEND', TRUE, FALSE, FALSE, FALSE, 30, '规避执行线索可写入时间线'),
    ('EVASION_ENFORCEMENT', 'MATERIAL', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 40, '规避执行线索可关联证明材料'),
    ('EVASION_ENFORCEMENT', 'SUBJECT', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 50, '规避执行线索必要时可派生主体关联'),
    ('EVASION_ENFORCEMENT', 'PROPERTY', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 60, '规避执行线索必要时可派生财产关联'),

    ('OTHER', 'TASK', 'INVESTIGATION', 'CREATE', TRUE, FALSE, TRUE, FALSE, 10, '其他线索可派生调查事项'),
    ('OTHER', 'TIMELINE', '', 'APPEND', TRUE, FALSE, FALSE, FALSE, 20, '其他线索可写入时间线'),
    ('OTHER', 'MATERIAL', '', 'ASSOCIATE', TRUE, FALSE, FALSE, FALSE, 30, '其他线索可关联证明材料')
)
INSERT INTO platform_app.clue_standard_conversion_rule_dict (
  rule_code, clue_type_code, target_object_type, target_ref_code, relation_kind,
  allow_manual, allow_auto_sync, requires_verification, evidence_required,
  description, sort_order, status, built_in
)
SELECT
  UPPER(
    t.type_code || '__' || rt.target_object_type ||
    CASE WHEN rt.target_ref_code <> '' THEN '__' || rt.target_ref_code ELSE '' END ||
    '__' || rt.relation_kind
  ) AS rule_code,
  t.type_code,
  rt.target_object_type,
  rt.target_ref_code,
  rt.relation_kind,
  rt.allow_manual,
  rt.allow_auto_sync,
  rt.requires_verification,
  rt.evidence_required,
  rt.description,
  rt.sort_order,
  'ENABLED',
  TRUE
FROM platform_app.clue_standard_type_dict t
JOIN rule_templates rt
  ON rt.category_code = t.category_code
ON CONFLICT (rule_code) DO UPDATE
SET clue_type_code = EXCLUDED.clue_type_code,
    target_object_type = EXCLUDED.target_object_type,
    target_ref_code = EXCLUDED.target_ref_code,
    relation_kind = EXCLUDED.relation_kind,
    allow_manual = EXCLUDED.allow_manual,
    allow_auto_sync = EXCLUDED.allow_auto_sync,
    requires_verification = EXCLUDED.requires_verification,
    evidence_required = EXCLUDED.evidence_required,
    description = EXCLUDED.description,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    built_in = TRUE,
    updated_at = NOW();

CREATE OR REPLACE FUNCTION platform_app.guard_platform_clue_standard_write()
RETURNS trigger AS $$
BEGIN
  IF current_setting('app.platform_bypass', true) = 'true' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'platform built-in clue dictionary tables are read-only without app.platform_bypass=true' USING ERRCODE = '42501';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_platform_clue_category_write ON platform_app.clue_standard_category_dict;
CREATE TRIGGER trg_guard_platform_clue_category_write
  BEFORE INSERT OR UPDATE OR DELETE ON platform_app.clue_standard_category_dict
  FOR EACH ROW
  EXECUTE FUNCTION platform_app.guard_platform_clue_standard_write();

DROP TRIGGER IF EXISTS trg_guard_platform_clue_type_write ON platform_app.clue_standard_type_dict;
CREATE TRIGGER trg_guard_platform_clue_type_write
  BEFORE INSERT OR UPDATE OR DELETE ON platform_app.clue_standard_type_dict
  FOR EACH ROW
  EXECUTE FUNCTION platform_app.guard_platform_clue_standard_write();

DROP TRIGGER IF EXISTS trg_guard_platform_clue_rule_write ON platform_app.clue_standard_conversion_rule_dict;
CREATE TRIGGER trg_guard_platform_clue_rule_write
  BEFORE INSERT OR UPDATE OR DELETE ON platform_app.clue_standard_conversion_rule_dict
  FOR EACH ROW
  EXECUTE FUNCTION platform_app.guard_platform_clue_standard_write();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'legalcoop') THEN
    GRANT USAGE ON SCHEMA platform_app TO legalcoop;
    GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
    GRANT SELECT ON TABLE
      platform_app.clue_standard_category_dict,
      platform_app.clue_standard_type_dict,
      platform_app.clue_standard_conversion_rule_dict
    TO legalcoop;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE tenant_app.clue_extension_config TO legalcoop;
    GRANT USAGE, SELECT ON SEQUENCE tenant_app.clue_extension_config_id_seq TO legalcoop;
  ELSE
    RAISE NOTICE 'SKIP [V111] grants to role legalcoop: role missing';
  END IF;
END $$;

COMMIT;