-- Hotfix: restore dictionary system tables and seed baseline data per tenant
CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE TABLE IF NOT EXISTS tenant_app.stage_dict (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(64) NOT NULL,
    code VARCHAR(64) NOT NULL,
    name VARCHAR(128) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description TEXT,
    color VARCHAR(32),
    built_in BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS tenant_app.property_dict (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(64) NOT NULL,
    code VARCHAR(64) NOT NULL,
    name VARCHAR(128) NOT NULL,
    parent_code VARCHAR(64),
    sort_order INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description TEXT,
    built_in BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS tenant_app.clue_dict (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id VARCHAR(64) NOT NULL,
    code VARCHAR(64) NOT NULL,
    name VARCHAR(128) NOT NULL,
    sort_order INT NOT NULL DEFAULT 0,
    status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description TEXT,
    clue_category VARCHAR(64),
    built_in BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, code)
);

ALTER TABLE tenant_app.matter_dict ADD COLUMN IF NOT EXISTS built_in BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE tenant_app.matter_dict ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE tenant_app.matter_dict ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE tenant_app.stage_gate_dict ADD COLUMN IF NOT EXISTS built_in BOOLEAN NOT NULL DEFAULT TRUE;

DO $$
DECLARE
  tid TEXT;
BEGIN
  FOR tid IN (
    SELECT DISTINCT tenant_id::text FROM tenant_app.tenant_users WHERE tenant_id IS NOT NULL
    UNION
    SELECT 'T-GMGEKD'
  ) LOOP
    -- stage_dict
    INSERT INTO tenant_app.stage_dict (tenant_id, code, name, sort_order, status, description, color, built_in)
    VALUES
      (tid, 'PRE_PROCEDURE_NOT_STARTED', '前置程序启动前', 10, 'ENABLED', '已接案或开始跟进，但尚未正式启动前置程序', '#7c3aed', TRUE),
      (tid, 'PRE_PROCEDURE_ONGOING', '前置程序进行中', 20, 'ENABLED', '诉讼/仲裁/支付令/司法确认等前置程序推进中', '#4f46e5', TRUE),
      (tid, 'PRE_EXECUTION', '执前准备', 30, 'ENABLED', '已具备执行方向，进入执前准备阶段', '#2563eb', TRUE),
      (tid, 'EXECUTION_APPLICATION', '执行立案中', 40, 'ENABLED', '正在发起执行立案与受理流程', '#0ea5e9', TRUE),
      (tid, 'FIRST_ENFORCEMENT', '首次执行中', 50, 'ENABLED', '首次执行动作推进中', '#14b8a6', TRUE),
      (tid, 'POST_TERMINATION_THIS_TIME_MANAGING', '终本续管中', 60, 'ENABLED', '终本后持续管理、复查线索与恢复准备', '#10b981', TRUE),
      (tid, 'RESTORED_ENFORCEMENT', '恢复执行中', 70, 'ENABLED', '案件已恢复执行并持续推进', '#f59e0b', TRUE),
      (tid, 'POST_TERMINATED_EXECUTION', '执行终结', 80, 'ENABLED', '执行程序最终终结状态', '#ef4444', TRUE)
    ON CONFLICT (tenant_id, code) DO NOTHING;

    -- matter_dict main (parent_code NULL)
    INSERT INTO tenant_app.matter_dict (tenant_id, code, name, parent_code, sort_order, status, description, built_in)
    VALUES
      (tid, 'PROPERTY_INVESTIGATION', '财产调查', NULL, 10, 'ENABLED', '对被执行人进行全面财产调查', TRUE),
      (tid, 'PRESERVATION_APPLICATION', '财产保全申请', NULL, 20, 'ENABLED', '代理财产保全申请', TRUE),
      (tid, 'ENFORCEMENT_FILING', '执行立案代理', NULL, 30, 'ENABLED', '代理执行立案申请', TRUE),
      (tid, 'ENFORCEMENT_MEASURE', '执行措施', NULL, 40, 'ENABLED', '查封冻结扣划等执行措施', TRUE),
      (tid, 'EXECUTION_OBJECTION', '执行异议', NULL, 50, 'ENABLED', '代理执行异议及复议程序', TRUE),
      (tid, 'LEGAL_DOCUMENT_DRAFT', '法律文书起草', NULL, 60, 'ENABLED', '合同、起诉状等文书起草', TRUE),
      (tid, 'CONSULTATION_ONLY', '法律咨询', NULL, 70, 'ENABLED', '仅提供法律咨询意见', TRUE),
      (tid, 'SPECIAL_INVESTIGATION', '专项调查', NULL, 80, 'ENABLED', '特定事项专项调查', TRUE),
      (tid, 'RESUME_ENFORCEMENT_ITEM', '恢复执行', NULL, 90, 'ENABLED', '代理恢复执行申请', TRUE),
      (tid, 'OTHER_SPECIAL', '其他专项', NULL, 100, 'ENABLED', '其他专项事务', TRUE)
    ON CONFLICT (tenant_id, code) DO NOTHING;

    -- matter_dict sub (parent_code not null)
    INSERT INTO tenant_app.matter_dict (tenant_id, code, name, parent_code, sort_order, status, description, built_in)
    VALUES
      (tid, 'SUB_REPORT_WRITING', '报告撰写', 'PROPERTY_INVESTIGATION', 10, 'ENABLED', '调查/咨询报告撰写', TRUE),
      (tid, 'SUB_EVIDENCE_COLLECTION', '证据收集', 'PROPERTY_INVESTIGATION', 20, 'ENABLED', '相关证据材料收集整理', TRUE),
      (tid, 'SUB_COURT_FILING', '法院送文', 'ENFORCEMENT_FILING', 30, 'ENABLED', '代为提交法院相关文书', TRUE),
      (tid, 'SUB_NEGOTIATION', '协商谈判', 'CONSULTATION_ONLY', 40, 'ENABLED', '代理进行协商谈判', TRUE),
      (tid, 'SUB_ASSET_TRACE', '资产追踪', 'PROPERTY_INVESTIGATION', 50, 'ENABLED', '财产线索追踪与核查', TRUE),
      (tid, 'SUB_DOCUMENT_SERVICE', '文书送达', 'LEGAL_DOCUMENT_DRAFT', 60, 'ENABLED', '文书送达及签收确认', TRUE)
    ON CONFLICT (tenant_id, code) DO NOTHING;

    -- property_dict
    INSERT INTO tenant_app.property_dict (tenant_id, code, name, parent_code, sort_order, status, description, built_in)
    VALUES
      (tid, 'REAL_ESTATE', '不动产', NULL, 10, 'ENABLED', '房屋、土地及相关不动产权益', TRUE),
      (tid, 'TRANSPORTATION', '运输工具', NULL, 20, 'ENABLED', '车辆、船舶、航空器等交通工具', TRUE),
      (tid, 'MOVABLE_GOODS', '动产物品', NULL, 30, 'ENABLED', '设备、存货、贵重物及可扣押动产', TRUE),
      (tid, 'ACCOUNT_FUNDS', '账户资金', NULL, 40, 'ENABLED', '银行、支付、证券及专项资金账户', TRUE),
      (tid, 'INCOME_CASHFLOW', '收入现金流', NULL, 50, 'ENABLED', '工资、经营、分红及持续回款收入', TRUE),
      (tid, 'RECEIVABLE_CLAIMS', '债权应收', NULL, 60, 'ENABLED', '到期债权、应收账款及各类请求权', TRUE),
      (tid, 'EQUITY_INVESTMENT', '股权投资', NULL, 70, 'ENABLED', '股权、基金、债券及信托受益投资权益', TRUE),
      (tid, 'IP_INTANGIBLE', '知识产权', NULL, 80, 'ENABLED', '商标、专利、著作权及其他无形资产', TRUE),
      (tid, 'INSURANCE_TRUST_CONTRACT', '合同收益权', NULL, 90, 'ENABLED', '保险现金价值、信托受益及合同收益权', TRUE),
      (tid, 'DIGITAL_VIRTUAL_ASSET', '网络虚拟财产及平台权益', NULL, 100, 'ENABLED', '平台账号、店铺与数字化资产权益', TRUE),
      (tid, 'SPECIAL_PROPERTY_RIGHTS', '特殊财产权益', NULL, 110, 'ENABLED', '共有、代持、补偿及程序性受偿等特殊权益', TRUE),

      (tid, 'RE_RESIDENTIAL', '住宅', 'REAL_ESTATE', 101, 'ENABLED', '住宅类不动产', TRUE),
      (tid, 'RE_SHOP', '商铺', 'REAL_ESTATE', 102, 'ENABLED', '商业经营用途房产', TRUE),
      (tid, 'RE_OFFICE', '办公用房', 'REAL_ESTATE', 103, 'ENABLED', '办公用途房产', TRUE),
      (tid, 'RE_FACTORY', '厂房', 'REAL_ESTATE', 104, 'ENABLED', '工业厂房及配套建筑', TRUE),
      (tid, 'RE_WAREHOUSE', '仓库', 'REAL_ESTATE', 105, 'ENABLED', '仓储用途房产', TRUE),
      (tid, 'RE_LAND_USE_RIGHT', '土地使用权', 'REAL_ESTATE', 106, 'ENABLED', '土地使用权及相关权益', TRUE),
      (tid, 'RE_UNDER_CONSTRUCTION', '在建工程', 'REAL_ESTATE', 107, 'ENABLED', '在建工程及未完工不动产', TRUE),
      (tid, 'RE_PARKING', '车位/车库', 'REAL_ESTATE', 108, 'ENABLED', '车位与车库相关不动产权益', TRUE),
      (tid, 'RE_RURAL_HOUSE', '农村房屋', 'REAL_ESTATE', 109, 'ENABLED', '农村房屋及附属建筑', TRUE),
      (tid, 'RE_HOMESTEAD_RIGHT', '宅基地相关权益', 'REAL_ESTATE', 110, 'ENABLED', '宅基地使用及相关权益', TRUE),
      (tid, 'RE_OTHER', '其他不动产', 'REAL_ESTATE', 111, 'ENABLED', '未归类的不动产', TRUE),

      (tid, 'TR_CAR', '小汽车', 'TRANSPORTATION', 201, 'ENABLED', '家用及非营运小汽车', TRUE),
      (tid, 'TR_OPERATING_VEHICLE', '营运车辆', 'TRANSPORTATION', 202, 'ENABLED', '客运、货运等营运车辆', TRUE),
      (tid, 'TR_ENGINEERING_VEHICLE', '工程车辆', 'TRANSPORTATION', 203, 'ENABLED', '工程施工相关车辆', TRUE),
      (tid, 'TR_SPECIAL_VEHICLE', '特种车辆', 'TRANSPORTATION', 204, 'ENABLED', '特种作业及特定用途车辆', TRUE),
      (tid, 'TR_VESSEL', '船舶', 'TRANSPORTATION', 205, 'ENABLED', '船舶及相关航运资产', TRUE),
      (tid, 'TR_AIRCRAFT', '航空器', 'TRANSPORTATION', 206, 'ENABLED', '飞机及相关航空器资产', TRUE),
      (tid, 'TR_OTHER', '其他运输工具', 'TRANSPORTATION', 207, 'ENABLED', '未归类运输工具', TRUE),

      (tid, 'MG_PRODUCTION_EQUIPMENT', '生产设备', 'MOVABLE_GOODS', 301, 'ENABLED', '工业生产相关设备', TRUE),
      (tid, 'MG_MECHANICAL_EQUIPMENT', '机械设备', 'MOVABLE_GOODS', 302, 'ENABLED', '机械类设备资产', TRUE),
      (tid, 'MG_OFFICE_EQUIPMENT', '办公设备', 'MOVABLE_GOODS', 303, 'ENABLED', '办公设施与电子设备', TRUE),
      (tid, 'MG_RAW_MATERIAL', '原材料', 'MOVABLE_GOODS', 304, 'ENABLED', '生产经营原材料', TRUE),
      (tid, 'MG_SEMI_FINISHED', '半成品', 'MOVABLE_GOODS', 305, 'ENABLED', '生产过程中的半成品', TRUE),
      (tid, 'MG_INVENTORY_GOODS', '库存商品', 'MOVABLE_GOODS', 306, 'ENABLED', '库存可售商品', TRUE),
      (tid, 'MG_FURNITURE_APPLIANCE', '家具家电', 'MOVABLE_GOODS', 307, 'ENABLED', '家具及家用电器', TRUE),
      (tid, 'MG_PRECIOUS_METAL', '贵重金属', 'MOVABLE_GOODS', 308, 'ENABLED', '黄金、白银等贵金属', TRUE),
      (tid, 'MG_JEWELRY', '珠宝首饰', 'MOVABLE_GOODS', 309, 'ENABLED', '珠宝与贵重首饰', TRUE),
      (tid, 'MG_LUXURY', '奢侈品', 'MOVABLE_GOODS', 310, 'ENABLED', '高价值奢侈品', TRUE),
      (tid, 'MG_ANTIQUE', '文物', 'MOVABLE_GOODS', 311, 'ENABLED', '文物类资产', TRUE),
      (tid, 'MG_ARTWORK', '艺术品', 'MOVABLE_GOODS', 312, 'ENABLED', '艺术品资产', TRUE),
      (tid, 'MG_COLLECTION', '收藏品', 'MOVABLE_GOODS', 313, 'ENABLED', '收藏类资产', TRUE),
      (tid, 'MG_OTHER_SEIZABLE', '其他可扣押动产', 'MOVABLE_GOODS', 314, 'ENABLED', '其他可执行扣押动产', TRUE),

      (tid, 'AF_BANK_DEPOSIT', '银行存款账户', 'ACCOUNT_FUNDS', 401, 'ENABLED', '银行活期、定期等存款账户', TRUE),
      (tid, 'AF_THIRD_PARTY_PAYMENT', '第三方支付账户', 'ACCOUNT_FUNDS', 402, 'ENABLED', '第三方支付平台账户资金', TRUE),
      (tid, 'AF_SECURITIES_ACCOUNT', '证券资金账户', 'ACCOUNT_FUNDS', 403, 'ENABLED', '证券交易资金账户', TRUE),
      (tid, 'AF_HOUSING_FUND', '公积金账户', 'ACCOUNT_FUNDS', 404, 'ENABLED', '住房公积金账户余额', TRUE),
      (tid, 'AF_SECURITY_DEPOSIT', '保证金账户', 'ACCOUNT_FUNDS', 405, 'ENABLED', '履约或交易保证金账户', TRUE),
      (tid, 'AF_ESCROW_EXECUTABLE', '监管账户中的可执行资金', 'ACCOUNT_FUNDS', 406, 'ENABLED', '监管账户中可被执行资金', TRUE),
      (tid, 'AF_PREPAY_EXECUTABLE', '预付款账户中的可执行资金', 'ACCOUNT_FUNDS', 407, 'ENABLED', '预付款账户中可被执行资金', TRUE),
      (tid, 'AF_OTHER', '其他资金账户', 'ACCOUNT_FUNDS', 408, 'ENABLED', '其他类型资金账户', TRUE),

      (tid, 'IC_SALARY', '工资薪金', 'INCOME_CASHFLOW', 501, 'ENABLED', '工资及薪金收入', TRUE),
      (tid, 'IC_BONUS', '奖金/绩效', 'INCOME_CASHFLOW', 502, 'ENABLED', '奖金与绩效收入', TRUE),
      (tid, 'IC_SERVICE_INCOME', '劳务报酬', 'INCOME_CASHFLOW', 503, 'ENABLED', '劳务服务报酬收入', TRUE),
      (tid, 'IC_RENT_INCOME', '租金收入', 'INCOME_CASHFLOW', 504, 'ENABLED', '房屋或设备出租收入', TRUE),
      (tid, 'IC_BUSINESS_INCOME', '经营收入', 'INCOME_CASHFLOW', 505, 'ENABLED', '经营性持续收入', TRUE),
      (tid, 'IC_DIVIDEND', '分红收益', 'INCOME_CASHFLOW', 506, 'ENABLED', '分红类收益', TRUE),
      (tid, 'IC_MATURED_RETURN', '到期收益', 'INCOME_CASHFLOW', 507, 'ENABLED', '理财/投资到期收益', TRUE),
      (tid, 'IC_PERIODIC_PAYMENT', '定期回款', 'INCOME_CASHFLOW', 508, 'ENABLED', '定期合同回款', TRUE),
      (tid, 'IC_OTHER', '其他持续性收入', 'INCOME_CASHFLOW', 509, 'ENABLED', '其他持续性现金流收入', TRUE),

      (tid, 'RC_ACCOUNTS_RECEIVABLE', '应收账款', 'RECEIVABLE_CLAIMS', 601, 'ENABLED', '企业应收账款', TRUE),
      (tid, 'RC_MATURED_CLAIM', '到期债权', 'RECEIVABLE_CLAIMS', 602, 'ENABLED', '到期可实现债权', TRUE),
      (tid, 'RC_ENGINEERING_PAYMENT', '工程款', 'RECEIVABLE_CLAIMS', 603, 'ENABLED', '工程项目应收款', TRUE),
      (tid, 'RC_GOODS_PAYMENT', '货款', 'RECEIVABLE_CLAIMS', 604, 'ENABLED', '货物销售应收款', TRUE),
      (tid, 'RC_RENT_CLAIM', '租金债权', 'RECEIVABLE_CLAIMS', 605, 'ENABLED', '租赁合同项下租金债权', TRUE),
      (tid, 'RC_LOAN_CLAIM', '借款债权', 'RECEIVABLE_CLAIMS', 606, 'ENABLED', '借贷关系债权', TRUE),
      (tid, 'RC_BILL_RIGHT', '票据权利', 'RECEIVABLE_CLAIMS', 607, 'ENABLED', '票据项下权利', TRUE),
      (tid, 'RC_DEPOSIT_REFUND', '押金返还请求权', 'RECEIVABLE_CLAIMS', 608, 'ENABLED', '押金返还请求权', TRUE),
      (tid, 'RC_SECURITY_DEPOSIT_REFUND', '保证金返还请求权', 'RECEIVABLE_CLAIMS', 609, 'ENABLED', '保证金返还请求权', TRUE),
      (tid, 'RC_REFUND_CLAIM', '退款请求权', 'RECEIVABLE_CLAIMS', 610, 'ENABLED', '退款请求相关债权', TRUE),
      (tid, 'RC_REBATE_CLAIM', '返利请求权', 'RECEIVABLE_CLAIMS', 611, 'ENABLED', '返利请求相关债权', TRUE),
      (tid, 'RC_COMPENSATION_CLAIM', '补偿款请求权', 'RECEIVABLE_CLAIMS', 612, 'ENABLED', '补偿款请求相关债权', TRUE),
      (tid, 'RC_OTHER', '其他债权性财产', 'RECEIVABLE_CLAIMS', 613, 'ENABLED', '其他债权类财产', TRUE),

      (tid, 'EI_LLC_EQUITY', '有限责任公司股权', 'EQUITY_INVESTMENT', 701, 'ENABLED', '有限责任公司出资权益', TRUE),
      (tid, 'EI_NONLISTED_SHARES', '非上市股份公司股份', 'EQUITY_INVESTMENT', 702, 'ENABLED', '非上市股份公司股份', TRUE),
      (tid, 'EI_LISTED_STOCK', '上市公司股票', 'EQUITY_INVESTMENT', 703, 'ENABLED', '上市公司股票资产', TRUE),
      (tid, 'EI_PARTNERSHIP_SHARE', '合伙企业份额', 'EQUITY_INVESTMENT', 704, 'ENABLED', '合伙企业出资份额', TRUE),
      (tid, 'EI_FUND_SHARE', '基金份额', 'EQUITY_INVESTMENT', 705, 'ENABLED', '基金投资份额', TRUE),
      (tid, 'EI_WEALTH_SHARE', '理财产品份额', 'EQUITY_INVESTMENT', 706, 'ENABLED', '理财产品投资份额', TRUE),
      (tid, 'EI_BOND', '债券', 'EQUITY_INVESTMENT', 707, 'ENABLED', '债券类投资资产', TRUE),
      (tid, 'EI_TRUST_BENEFIT', '信托受益权', 'EQUITY_INVESTMENT', 708, 'ENABLED', '信托受益权益', TRUE),
      (tid, 'EI_OTHER', '其他投资性权益', 'EQUITY_INVESTMENT', 709, 'ENABLED', '其他投资权益', TRUE),

      (tid, 'II_TRADEMARK', '商标权', 'IP_INTANGIBLE', 801, 'ENABLED', '注册商标权利', TRUE),
      (tid, 'II_PATENT', '专利权', 'IP_INTANGIBLE', 802, 'ENABLED', '发明、实用新型、外观专利权', TRUE),
      (tid, 'II_COPYRIGHT', '著作权', 'IP_INTANGIBLE', 803, 'ENABLED', '文学艺术及其他著作权', TRUE),
      (tid, 'II_SOFTWARE_COPYRIGHT', '软件著作权', 'IP_INTANGIBLE', 804, 'ENABLED', '软件著作权资产', TRUE),
      (tid, 'II_DOMAIN', '域名', 'IP_INTANGIBLE', 805, 'ENABLED', '互联网域名权益', TRUE),
      (tid, 'II_FRANCHISE', '特许经营权', 'IP_INTANGIBLE', 806, 'ENABLED', '特许经营相关权益', TRUE),
      (tid, 'II_BRAND_IDENTIFIER', '商业标识权益', 'IP_INTANGIBLE', 807, 'ENABLED', '品牌标识及商号权益', TRUE),
      (tid, 'II_STORE_NAME', '店铺名称权益', 'IP_INTANGIBLE', 808, 'ENABLED', '店铺名称相关权益', TRUE),
      (tid, 'II_OTHER', '其他无形资产', 'IP_INTANGIBLE', 809, 'ENABLED', '其他无形资产权益', TRUE),

      (tid, 'ITC_POLICY_CASH_VALUE', '保单现金价值', 'INSURANCE_TRUST_CONTRACT', 901, 'ENABLED', '保险保单现金价值', TRUE),
      (tid, 'ITC_INSURANCE_CLAIM', '保险理赔金请求权', 'INSURANCE_TRUST_CONTRACT', 902, 'ENABLED', '保险理赔请求权', TRUE),
      (tid, 'ITC_ANNUITY', '年金保险权益', 'INSURANCE_TRUST_CONTRACT', 903, 'ENABLED', '年金保险相关权益', TRUE),
      (tid, 'ITC_YIELD_INSURANCE', '收益型保险权益', 'INSURANCE_TRUST_CONTRACT', 904, 'ENABLED', '收益类保险权益', TRUE),
      (tid, 'ITC_TRUST_BENEFIT', '信托受益权益', 'INSURANCE_TRUST_CONTRACT', 905, 'ENABLED', '信托受益类权益', TRUE),
      (tid, 'ITC_OTHER_CONTRACT_BENEFIT', '其他合同收益权', 'INSURANCE_TRUST_CONTRACT', 906, 'ENABLED', '其他合同类收益权', TRUE),

      (tid, 'DV_ECOMMERCE_STORE', '电商店铺', 'DIGITAL_VIRTUAL_ASSET', 1001, 'ENABLED', '电商平台店铺资产权益', TRUE),
      (tid, 'DV_PLATFORM_BUSINESS_ACCOUNT', '平台经营账号', 'DIGITAL_VIRTUAL_ASSET', 1002, 'ENABLED', '平台经营类账号权益', TRUE),
      (tid, 'DV_LIVE_STREAM_ACCOUNT', '直播账号', 'DIGITAL_VIRTUAL_ASSET', 1003, 'ENABLED', '直播平台账号权益', TRUE),
      (tid, 'DV_MEDIA_ACCOUNT', '自媒体账号', 'DIGITAL_VIRTUAL_ASSET', 1004, 'ENABLED', '自媒体平台账号权益', TRUE),
      (tid, 'DV_SOCIAL_ACCOUNT', '社交媒体账号', 'DIGITAL_VIRTUAL_ASSET', 1005, 'ENABLED', '社交平台账号权益', TRUE),
      (tid, 'DV_GAME_ACCOUNT', '游戏账号', 'DIGITAL_VIRTUAL_ASSET', 1006, 'ENABLED', '游戏账号与道具权益', TRUE),
      (tid, 'DV_DIGITAL_COLLECTIBLE', '数字藏品', 'DIGITAL_VIRTUAL_ASSET', 1007, 'ENABLED', '数字藏品类资产', TRUE),
      (tid, 'DV_PLATFORM_DIGITAL_RIGHT', '平台数字权益', 'DIGITAL_VIRTUAL_ASSET', 1008, 'ENABLED', '平台数字类权益', TRUE),
      (tid, 'DV_OTHER', '其他网络虚拟财产', 'DIGITAL_VIRTUAL_ASSET', 1009, 'ENABLED', '其他虚拟财产与平台权益', TRUE),

      (tid, 'SP_COMMON_PROPERTY_SHARE', '共有财产份额', 'SPECIAL_PROPERTY_RIGHTS', 1101, 'ENABLED', '共有财产中可执行份额', TRUE),
      (tid, 'SP_MARITAL_PENDING_DIVISION', '夫妻共同财产待析产部分', 'SPECIAL_PROPERTY_RIGHTS', 1102, 'ENABLED', '待析产的夫妻共同财产份额', TRUE),
      (tid, 'SP_HELD_BY_THIRD_PARTY', '第三人代持财产', 'SPECIAL_PROPERTY_RIGHTS', 1103, 'ENABLED', '第三人代持的被执行人财产', TRUE),
      (tid, 'SP_POSSESSED_BY_THIRD_PARTY', '第三人占有的被执行人财产', 'SPECIAL_PROPERTY_RIGHTS', 1104, 'ENABLED', '由第三人占有但归属被执行人的财产', TRUE),
      (tid, 'SP_RELOCATION_COMPENSATION', '拆迁补偿权益', 'SPECIAL_PROPERTY_RIGHTS', 1105, 'ENABLED', '拆迁补偿相关权益', TRUE),
      (tid, 'SP_EXPROPRIATION_COMPENSATION', '征收补偿权益', 'SPECIAL_PROPERTY_RIGHTS', 1106, 'ENABLED', '征收补偿相关权益', TRUE),
      (tid, 'SP_BANKRUPTCY_REPAYMENT_RIGHT', '破产程序中的受偿权益', 'SPECIAL_PROPERTY_RIGHTS', 1107, 'ENABLED', '破产程序中的受偿请求权益', TRUE),
      (tid, 'SP_PRESERVED_TO_EXECUTABLE', '被保全财产转执行财产', 'SPECIAL_PROPERTY_RIGHTS', 1108, 'ENABLED', '保全阶段财产转入执行阶段权益', TRUE),
      (tid, 'SP_OTHER', '其他特殊权益', 'SPECIAL_PROPERTY_RIGHTS', 1109, 'ENABLED', '其他特殊财产及权益', TRUE)
    ON CONFLICT (tenant_id, code) DO UPDATE SET
      name = EXCLUDED.name,
      parent_code = EXCLUDED.parent_code,
      sort_order = EXCLUDED.sort_order,
      status = EXCLUDED.status,
      description = EXCLUDED.description,
      built_in = EXCLUDED.built_in;

    -- clue_dict
    INSERT INTO tenant_app.clue_dict (tenant_id, code, name, sort_order, status, description, clue_category, built_in)
    VALUES
      (tid, 'COURT_ENFORCEMENT_CLUE', '法院执行线索', 10, 'ENABLED', '来自法院执行平台反馈', 'COURT', TRUE),
      (tid, 'BANK_FLOW_CLUE', '银行流水线索', 20, 'ENABLED', '来自银行流水与账户信息', 'PUBLIC', TRUE),
      (tid, 'ASSET_TRANSFER_CLUE', '财产转移线索', 30, 'ENABLED', '疑似财产转移行为线索', 'LAWYER', TRUE),
      (tid, 'SOCIAL_MEDIA_CLUE', '社媒公开线索', 40, 'ENABLED', '来自公开网络平台信息', 'PUBLIC', TRUE),
      (tid, 'CLIENT_PROVIDED_CLUE', '当事人提供线索', 50, 'ENABLED', '由当事人主动提交', 'CLIENT', TRUE)
    ON CONFLICT (tenant_id, code) DO NOTHING;

    -- stage_gate_dict
    INSERT INTO tenant_app.stage_gate_dict (tenant_id, code, name, description, from_stage_code, to_stage_code, check_type, gate_level, check_target, sort_order, status, built_in)
    VALUES
      (tid, 'SG_PRE_START_TO_ONGOING', '前置启动前转进行中门控', '需确认前置程序路径并完成启动准备', 'PRE_PROCEDURE_NOT_STARTED', 'PRE_PROCEDURE_ONGOING', 'CHECKLIST', 'HARD', '前置程序路径确认', 10, 'ENABLED', TRUE),
      (tid, 'SG_PRE_ONGOING_TO_PRE_EXEC', '前置进行中转执前准备门控', '需完成前置程序核心材料与主体核验', 'PRE_PROCEDURE_ONGOING', 'PRE_EXECUTION', 'CHECKLIST', 'HARD', '核心材料齐备', 20, 'ENABLED', TRUE),
      (tid, 'SG_PRE_EXEC_TO_EXEC_APP', '执前准备转执行立案门控', '需完成执行立案申请准备', 'PRE_EXECUTION', 'EXECUTION_APPLICATION', 'CHECKLIST', 'HARD', '执行申请材料', 30, 'ENABLED', TRUE),
      (tid, 'SG_EXEC_APP_TO_FIRST_ENF', '执行立案转首次执行门控', '法院已受理执行立案', 'EXECUTION_APPLICATION', 'FIRST_ENFORCEMENT', 'CHECKLIST', 'HARD', '法院受理回执', 40, 'ENABLED', TRUE),
      (tid, 'SG_POST_TERM_TO_RESTORED', '终本续管转恢复执行门控', '出现可恢复执行财产线索并通过评估', 'POST_TERMINATION_THIS_TIME_MANAGING', 'RESTORED_ENFORCEMENT', 'CUSTOM_EXPRESSION', 'SOFT', '财产线索触发', 50, 'ENABLED', TRUE)
    ON CONFLICT (tenant_id, code) DO NOTHING;
  END LOOP;
END $$;

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.stage_dict TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.matter_dict TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.property_dict TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.clue_dict TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.stage_gate_dict TO legalcoop;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA tenant_app TO legalcoop;
