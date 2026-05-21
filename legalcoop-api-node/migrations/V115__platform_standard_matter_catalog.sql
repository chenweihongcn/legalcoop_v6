-- V115__platform_standard_matter_catalog.sql
-- Goal:
-- 1) Replace legacy main/sub matter governance with platform-owned matter categories + standard matters.
-- 2) Seed the fixed 13-category built-in standard matter catalog.
-- 3) Mark which standard matters are allowed in single-matter intake.

BEGIN;

SELECT set_config('app.platform_bypass', 'true', true);

CREATE SCHEMA IF NOT EXISTS platform_app;

CREATE TABLE IF NOT EXISTS platform_app.standard_matter_category_dict (
  category_code      VARCHAR(64) PRIMARY KEY,
  name_zh            VARCHAR(128) NOT NULL,
  description        TEXT NOT NULL,
  sort_order         INTEGER NOT NULL DEFAULT 0,
  status             VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_std_matter_category_code_upper
    CHECK (category_code = UPPER(category_code)),
  CONSTRAINT chk_std_matter_category_status
    CHECK (status IN ('ENABLED', 'DISABLED')),
  CONSTRAINT chk_std_matter_category_builtin
    CHECK (built_in = TRUE)
);

CREATE TABLE IF NOT EXISTS platform_app.standard_matter_item_dict (
  matter_code        VARCHAR(96) PRIMARY KEY,
  category_code      VARCHAR(64) NOT NULL,
  name_zh            VARCHAR(128) NOT NULL,
  description        TEXT NOT NULL,
  sort_order         INTEGER NOT NULL DEFAULT 0,
  intake_enabled     BOOLEAN NOT NULL DEFAULT FALSE,
  status             VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_std_matter_item_category
    FOREIGN KEY (category_code)
    REFERENCES platform_app.standard_matter_category_dict(category_code)
    ON UPDATE RESTRICT
    ON DELETE RESTRICT,
  CONSTRAINT uk_std_matter_item_category_name
    UNIQUE (category_code, name_zh),
  CONSTRAINT chk_std_matter_item_code_upper
    CHECK (matter_code = UPPER(matter_code)),
  CONSTRAINT chk_std_matter_item_status
    CHECK (status IN ('ENABLED', 'DISABLED')),
  CONSTRAINT chk_std_matter_item_builtin
    CHECK (built_in = TRUE)
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_std_matter_category_sort
    ON platform_app.standard_matter_category_dict(sort_order, category_code);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V115] create idx_std_matter_category_sort: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_std_matter_item_category_sort
    ON platform_app.standard_matter_item_dict(category_code, sort_order, matter_code);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V115] create idx_std_matter_item_category_sort: %', SQLERRM;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_std_matter_item_intake
    ON platform_app.standard_matter_item_dict(intake_enabled, category_code, sort_order, matter_code);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V115] create idx_std_matter_item_intake: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF to_regprocedure('platform_app.update_modified_column()') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_set_std_matter_category_updated_at ON platform_app.standard_matter_category_dict;
    CREATE TRIGGER trg_set_std_matter_category_updated_at
      BEFORE UPDATE ON platform_app.standard_matter_category_dict
      FOR EACH ROW
      EXECUTE FUNCTION platform_app.update_modified_column();

    DROP TRIGGER IF EXISTS trg_set_std_matter_item_updated_at ON platform_app.standard_matter_item_dict;
    CREATE TRIGGER trg_set_std_matter_item_updated_at
      BEFORE UPDATE ON platform_app.standard_matter_item_dict
      FOR EACH ROW
      EXECUTE FUNCTION platform_app.update_modified_column();
  END IF;
END $$;

INSERT INTO platform_app.standard_matter_category_dict (
  category_code, name_zh, description, sort_order, status, built_in
)
VALUES
  ('SMC_CONSULT', '咨询研判事项', '解决案件是否值得做、怎么做、风险在哪里。', 10, 'ENABLED', TRUE),
  ('SMC_DOCUMENT', '文书起草事项', '聚焦法律文书的起草、整理与交付。', 20, 'ENABLED', TRUE),
  ('SMC_EVIDENCE', '证据材料事项', '聚焦证据和材料的整理、核验、补正与归档。', 30, 'ENABLED', TRUE),
  ('SMC_COMMUNICATION', '送达沟通事项', '聚焦送达、沟通、协调、谈判与履行督促。', 40, 'ENABLED', TRUE),
  ('SMC_ASSET_INVESTIGATION', '财产调查事项', '围绕财产、线索、关联主体及经营痕迹的调查。', 50, 'ENABLED', TRUE),
  ('SMC_ASSET_PRESERVATION', '财产保全事项', '围绕诉前、诉中、仲裁中的财产保全与跟进。', 60, 'ENABLED', TRUE),
  ('SMC_ENFORCEMENT_FILING', '执行立案事项', '围绕进入执行程序的准备、提交与受理。', 70, 'ENABLED', TRUE),
  ('SMC_ENFORCEMENT_CONTROL', '执行查控事项', '围绕执行程序中的查询、冻结、查封、扣押。', 80, 'ENABLED', TRUE),
  ('SMC_ASSET_DISPOSAL', '财产处置事项', '围绕已控制财产的评估、拍卖、变卖与交付。', 90, 'ENABLED', TRUE),
  ('SMC_RECOVERY_DISTRIBUTION', '回款分配事项', '围绕执行款到账、划付、分配、确认与异议。', 100, 'ENABLED', TRUE),
  ('SMC_REMEDY', '异议救济事项', '围绕执行过程中的对抗、救济和程序补救。', 110, 'ENABLED', TRUE),
  ('SMC_POST_TERMINATION', '终本续管/恢复执行事项', '围绕终本后的续管、线索复核与恢复执行。', 120, 'ENABLED', TRUE),
  ('SMC_SPECIAL', '其他专项事项', '非标准、专项、一次性或兜底类委托事项。', 130, 'ENABLED', TRUE)
ON CONFLICT (category_code) DO UPDATE SET
  name_zh = EXCLUDED.name_zh,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  status = EXCLUDED.status,
  built_in = TRUE,
  updated_at = NOW();

INSERT INTO platform_app.standard_matter_item_dict (
  matter_code, category_code, name_zh, description, sort_order, intake_enabled, status, built_in
)
VALUES
  ('SM_CONSULT_INITIAL_LEGAL_ADVICE', 'SMC_CONSULT', '初步法律咨询', '围绕初步法律问题提供咨询意见。', 1001, TRUE, 'ENABLED', TRUE),
  ('SM_CONSULT_CASE_FEASIBILITY', 'SMC_CONSULT', '案件可行性研判', '围绕案件是否具备承办可行性形成研判。', 1002, TRUE, 'ENABLED', TRUE),
  ('SM_CONSULT_COLLECTION_STRATEGY', 'SMC_CONSULT', '债权清收方案研判', '围绕清收策略、路径和资源配置形成研判。', 1003, TRUE, 'ENABLED', TRUE),
  ('SM_CONSULT_ENFORCEMENT_PATH', 'SMC_CONSULT', '执行路径研判', '围绕进入执行程序后的路径设计形成研判。', 1004, FALSE, 'ENABLED', TRUE),
  ('SM_CONSULT_ASSET_DISPOSAL_FEASIBILITY', 'SMC_CONSULT', '财产处置可行性研判', '围绕处置条件、方式和预期效果形成研判。', 1005, FALSE, 'ENABLED', TRUE),
  ('SM_CONSULT_RISK_ASSESSMENT', 'SMC_CONSULT', '风险评估意见', '围绕程序、财产和回款风险形成评估意见。', 1006, FALSE, 'ENABLED', TRUE),
  ('SM_CONSULT_SPECIAL_LEGAL_OPINION', 'SMC_CONSULT', '专项法律意见', '围绕专项法律问题形成法律意见。', 1007, TRUE, 'ENABLED', TRUE),

  ('SM_DOC_LAWYER_LETTER', 'SMC_DOCUMENT', '律师函起草', '起草律师函。', 2001, TRUE, 'ENABLED', TRUE),
  ('SM_DOC_COLLECTION_LETTER', 'SMC_DOCUMENT', '催收函起草', '起草催收函。', 2002, TRUE, 'ENABLED', TRUE),
  ('SM_DOC_COMPLAINT_DRAFT', 'SMC_DOCUMENT', '起诉状起草', '起草起诉状。', 2003, TRUE, 'ENABLED', TRUE),
  ('SM_DOC_ARBITRATION_APPLICATION', 'SMC_DOCUMENT', '仲裁申请书起草', '起草仲裁申请书。', 2004, TRUE, 'ENABLED', TRUE),
  ('SM_DOC_PRESERVATION_APPLICATION', 'SMC_DOCUMENT', '财产保全申请书起草', '起草财产保全申请书。', 2005, TRUE, 'ENABLED', TRUE),
  ('SM_DOC_ENFORCEMENT_APPLICATION', 'SMC_DOCUMENT', '执行申请书起草', '起草执行申请书。', 2006, TRUE, 'ENABLED', TRUE),
  ('SM_DOC_RESUME_ENFORCEMENT_APPLICATION', 'SMC_DOCUMENT', '恢复执行申请书起草', '起草恢复执行申请书。', 2007, TRUE, 'ENABLED', TRUE),
  ('SM_DOC_ADD_RESPONDENT_APPLICATION', 'SMC_DOCUMENT', '追加被执行人申请书起草', '起草追加被执行人申请书。', 2008, FALSE, 'ENABLED', TRUE),
  ('SM_DOC_CHANGE_RESPONDENT_APPLICATION', 'SMC_DOCUMENT', '变更被执行人申请书起草', '起草变更被执行人申请书。', 2009, FALSE, 'ENABLED', TRUE),
  ('SM_DOC_ENFORCEMENT_OBJECTION_APPLICATION', 'SMC_DOCUMENT', '执行异议申请书起草', '起草执行异议申请书。', 2010, TRUE, 'ENABLED', TRUE),
  ('SM_DOC_ENFORCEMENT_OBJECTION_LAWSUIT', 'SMC_DOCUMENT', '执行异议之诉文书起草', '起草执行异议之诉相关文书。', 2011, TRUE, 'ENABLED', TRUE),
  ('SM_DOC_PARTICIPATE_DISTRIBUTION_APPLICATION', 'SMC_DOCUMENT', '参与分配申请书起草', '起草参与分配申请书。', 2012, FALSE, 'ENABLED', TRUE),
  ('SM_DOC_SETTLEMENT_AGREEMENT', 'SMC_DOCUMENT', '和解协议起草', '起草和解协议。', 2013, TRUE, 'ENABLED', TRUE),
  ('SM_DOC_SPECIAL_LEGAL_OPINION', 'SMC_DOCUMENT', '专项法律意见书起草', '起草专项法律意见书。', 2014, FALSE, 'ENABLED', TRUE),

  ('SM_EVIDENCE_MATERIAL_ORGANIZE', 'SMC_EVIDENCE', '证据材料整理', '整理证据材料。', 3001, FALSE, 'ENABLED', TRUE),
  ('SM_EVIDENCE_INDEX_PREPARE', 'SMC_EVIDENCE', '证据目录制作', '制作证据目录。', 3002, FALSE, 'ENABLED', TRUE),
  ('SM_EVIDENCE_CLAIM_VERIFY', 'SMC_EVIDENCE', '基础债权材料核验', '核验基础债权材料。', 3003, FALSE, 'ENABLED', TRUE),
  ('SM_EVIDENCE_SUBJECT_VERIFY', 'SMC_EVIDENCE', '主体身份材料核验', '核验主体身份材料。', 3004, FALSE, 'ENABLED', TRUE),
  ('SM_EVIDENCE_ENFORCEMENT_BASIS_VERIFY', 'SMC_EVIDENCE', '执行依据材料核验', '核验执行依据材料。', 3005, FALSE, 'ENABLED', TRUE),
  ('SM_EVIDENCE_SERVICE_MATERIAL_ORGANIZE', 'SMC_EVIDENCE', '送达材料整理', '整理送达材料。', 3006, FALSE, 'ENABLED', TRUE),
  ('SM_EVIDENCE_ASSET_CLUE_ORGANIZE', 'SMC_EVIDENCE', '财产线索材料整理', '整理财产线索材料。', 3007, FALSE, 'ENABLED', TRUE),
  ('SM_EVIDENCE_ENFORCEMENT_FILING_ORGANIZE', 'SMC_EVIDENCE', '执行立案材料整理', '整理执行立案材料。', 3008, FALSE, 'ENABLED', TRUE),
  ('SM_EVIDENCE_MATERIAL_SUPPLEMENT', 'SMC_EVIDENCE', '材料补正', '补正案件材料。', 3009, FALSE, 'ENABLED', TRUE),
  ('SM_EVIDENCE_MATERIAL_ARCHIVE', 'SMC_EVIDENCE', '材料归档', '归档案件材料。', 3010, FALSE, 'ENABLED', TRUE),

  ('SM_COMM_DEBTOR_COMMUNICATION', 'SMC_COMMUNICATION', '债务人沟通', '与债务人进行沟通。', 4001, FALSE, 'ENABLED', TRUE),
  ('SM_COMM_GUARANTOR_COMMUNICATION', 'SMC_COMMUNICATION', '担保人沟通', '与担保人进行沟通。', 4002, FALSE, 'ENABLED', TRUE),
  ('SM_COMM_THIRD_PARTY_COMMUNICATION', 'SMC_COMMUNICATION', '第三人沟通', '与第三人进行沟通。', 4003, FALSE, 'ENABLED', TRUE),
  ('SM_COMM_COURT_COMMUNICATION', 'SMC_COMMUNICATION', '法院沟通', '与法院进行沟通。', 4004, FALSE, 'ENABLED', TRUE),
  ('SM_COMM_JUDGE_COMMUNICATION', 'SMC_COMMUNICATION', '执行法官沟通', '与执行法官进行沟通。', 4005, FALSE, 'ENABLED', TRUE),
  ('SM_COMM_CLIENT_COMMUNICATION', 'SMC_COMMUNICATION', '委托人沟通', '与委托人进行沟通。', 4006, FALSE, 'ENABLED', TRUE),
  ('SM_COMM_SERVICE_ADDRESS_VERIFY', 'SMC_COMMUNICATION', '送达地址核查', '核查送达地址。', 4007, FALSE, 'ENABLED', TRUE),
  ('SM_COMM_DOCUMENT_SERVICE_SUPPORT', 'SMC_COMMUNICATION', '文书送达协助', '协助文书送达。', 4008, FALSE, 'ENABLED', TRUE),
  ('SM_COMM_NEGOTIATION_COORDINATION', 'SMC_COMMUNICATION', '谈判协调', '协调谈判安排。', 4009, FALSE, 'ENABLED', TRUE),
  ('SM_COMM_SETTLEMENT_COMMUNICATION', 'SMC_COMMUNICATION', '和解沟通', '围绕和解进行沟通。', 4010, FALSE, 'ENABLED', TRUE),
  ('SM_COMM_PERFORMANCE_URGING', 'SMC_COMMUNICATION', '履行督促', '督促对方履行义务。', 4011, FALSE, 'ENABLED', TRUE),

  ('SM_INVEST_DEBTOR_ASSET', 'SMC_ASSET_INVESTIGATION', '被执行人财产调查', '围绕被执行人整体财产状况开展调查。', 5001, TRUE, 'ENABLED', TRUE),
  ('SM_INVEST_REAL_ESTATE', 'SMC_ASSET_INVESTIGATION', '不动产调查', '围绕房产和土地权益开展调查。', 5002, TRUE, 'ENABLED', TRUE),
  ('SM_INVEST_VEHICLE', 'SMC_ASSET_INVESTIGATION', '车辆调查', '围绕车辆及运输工具开展调查。', 5003, TRUE, 'ENABLED', TRUE),
  ('SM_INVEST_BANK_ACCOUNT', 'SMC_ASSET_INVESTIGATION', '银行账户调查', '围绕银行账户开展调查。', 5004, TRUE, 'ENABLED', TRUE),
  ('SM_INVEST_ONLINE_PAYMENT', 'SMC_ASSET_INVESTIGATION', '网络支付账户调查', '围绕网络支付账户开展调查。', 5005, TRUE, 'ENABLED', TRUE),
  ('SM_INVEST_EQUITY', 'SMC_ASSET_INVESTIGATION', '股权调查', '围绕股权和出资份额开展调查。', 5006, TRUE, 'ENABLED', TRUE),
  ('SM_INVEST_BUSINESS_REGISTRATION', 'SMC_ASSET_INVESTIGATION', '工商信息调查', '围绕工商登记和经营登记信息开展调查。', 5007, TRUE, 'ENABLED', TRUE),
  ('SM_INVEST_RELATED_COMPANY', 'SMC_ASSET_INVESTIGATION', '关联企业调查', '围绕关联企业关系开展调查。', 5008, TRUE, 'ENABLED', TRUE),
  ('SM_INVEST_RELATED_NATURAL_PERSON', 'SMC_ASSET_INVESTIGATION', '关联自然人调查', '围绕关联自然人关系开展调查。', 5009, TRUE, 'ENABLED', TRUE),
  ('SM_INVEST_ACCOUNTS_RECEIVABLE', 'SMC_ASSET_INVESTIGATION', '应收账款调查', '围绕应收账款权益开展调查。', 5010, FALSE, 'ENABLED', TRUE),
  ('SM_INVEST_IP', 'SMC_ASSET_INVESTIGATION', '知识产权调查', '围绕知识产权和无形资产开展调查。', 5011, FALSE, 'ENABLED', TRUE),
  ('SM_INVEST_INSURANCE_FINANCE', 'SMC_ASSET_INVESTIGATION', '保险理财权益调查', '围绕保险、理财和金融权益开展调查。', 5012, FALSE, 'ENABLED', TRUE),
  ('SM_INVEST_SALARY_SOCIAL_HOUSING', 'SMC_ASSET_INVESTIGATION', '工资社保公积金调查', '围绕工资、社保和公积金权益开展调查。', 5013, FALSE, 'ENABLED', TRUE),
  ('SM_INVEST_BUSINESS_PREMISES', 'SMC_ASSET_INVESTIGATION', '经营场所调查', '围绕经营场所和营业痕迹开展调查。', 5014, FALSE, 'ENABLED', TRUE),
  ('SM_INVEST_SITE_VISIT', 'SMC_ASSET_INVESTIGATION', '现场走访调查', '围绕现场走访和实地核查开展调查。', 5015, TRUE, 'ENABLED', TRUE),
  ('SM_INVEST_ANTI_ENFORCEMENT_CLUE', 'SMC_ASSET_INVESTIGATION', '规避执行线索调查', '围绕规避执行行为和线索开展调查。', 5016, TRUE, 'ENABLED', TRUE),

  ('SM_PRESERVE_PRE_LITIGATION', 'SMC_ASSET_PRESERVATION', '诉前财产保全申请', '办理诉前财产保全申请。', 6001, TRUE, 'ENABLED', TRUE),
  ('SM_PRESERVE_IN_LITIGATION', 'SMC_ASSET_PRESERVATION', '诉中财产保全申请', '办理诉中财产保全申请。', 6002, TRUE, 'ENABLED', TRUE),
  ('SM_PRESERVE_ARBITRATION', 'SMC_ASSET_PRESERVATION', '仲裁保全申请', '办理仲裁保全申请。', 6003, TRUE, 'ENABLED', TRUE),
  ('SM_PRESERVE_GUARANTEE_ARRANGEMENT', 'SMC_ASSET_PRESERVATION', '保全担保安排', '安排保全担保事项。', 6004, FALSE, 'ENABLED', TRUE),
  ('SM_PRESERVE_ASSET_CLUE_SUBMISSION', 'SMC_ASSET_PRESERVATION', '保全财产线索提交', '提交保全所需财产线索。', 6005, FALSE, 'ENABLED', TRUE),
  ('SM_PRESERVE_RULING_FOLLOW', 'SMC_ASSET_PRESERVATION', '保全裁定跟进', '跟进保全裁定结果。', 6006, FALSE, 'ENABLED', TRUE),
  ('SM_PRESERVE_SEAL_FREEZE_FOLLOW', 'SMC_ASSET_PRESERVATION', '保全查封冻结跟进', '跟进保全查封冻结执行情况。', 6007, FALSE, 'ENABLED', TRUE),
  ('SM_PRESERVE_RELEASE_PROCESS', 'SMC_ASSET_PRESERVATION', '保全解除处理', '处理保全解除事项。', 6008, FALSE, 'ENABLED', TRUE),
  ('SM_PRESERVE_REVIEW_PROCESS', 'SMC_ASSET_PRESERVATION', '保全复议处理', '处理保全复议事项。', 6009, FALSE, 'ENABLED', TRUE),

  ('SM_ENF_FILING_APPLICATION', 'SMC_ENFORCEMENT_FILING', '执行立案申请', '办理执行立案申请。', 7001, TRUE, 'ENABLED', TRUE),
  ('SM_ENF_FILING_BASIS_VERIFY', 'SMC_ENFORCEMENT_FILING', '执行依据核验', '核验执行依据。', 7002, FALSE, 'ENABLED', TRUE),
  ('SM_ENF_FILING_JURISDICTION_CONFIRM', 'SMC_ENFORCEMENT_FILING', '执行管辖法院确认', '确认执行管辖法院。', 7003, FALSE, 'ENABLED', TRUE),
  ('SM_ENF_FILING_RESPONDENT_INFO_ORGANIZE', 'SMC_ENFORCEMENT_FILING', '被执行人信息整理', '整理被执行人信息。', 7004, FALSE, 'ENABLED', TRUE),
  ('SM_ENF_FILING_AMOUNT_CALC', 'SMC_ENFORCEMENT_FILING', '执行标的金额核算', '核算执行标的金额。', 7005, FALSE, 'ENABLED', TRUE),
  ('SM_ENF_FILING_MATERIAL_SUBMIT', 'SMC_ENFORCEMENT_FILING', '执行申请材料提交', '提交执行申请材料。', 7006, FALSE, 'ENABLED', TRUE),
  ('SM_ENF_FILING_SUPPLEMENT', 'SMC_ENFORCEMENT_FILING', '执行立案补正', '办理执行立案补正。', 7007, FALSE, 'ENABLED', TRUE),
  ('SM_ENF_FILING_ACCEPTANCE_FOLLOW', 'SMC_ENFORCEMENT_FILING', '执行案件受理跟进', '跟进执行立案受理结果。', 7008, FALSE, 'ENABLED', TRUE),

  ('SM_ENF_CONTROL_NETWORK_QUERY', 'SMC_ENFORCEMENT_CONTROL', '网络查控申请', '办理网络查控申请。', 8001, TRUE, 'ENABLED', TRUE),
  ('SM_ENF_CONTROL_REAL_ESTATE_SEAL', 'SMC_ENFORCEMENT_CONTROL', '不动产查封申请', '办理不动产查封申请。', 8002, TRUE, 'ENABLED', TRUE),
  ('SM_ENF_CONTROL_VEHICLE_SEAL', 'SMC_ENFORCEMENT_CONTROL', '车辆查封申请', '办理车辆查封申请。', 8003, TRUE, 'ENABLED', TRUE),
  ('SM_ENF_CONTROL_BANK_FREEZE', 'SMC_ENFORCEMENT_CONTROL', '银行账户冻结申请', '办理银行账户冻结申请。', 8004, TRUE, 'ENABLED', TRUE),
  ('SM_ENF_CONTROL_PAYMENT_FREEZE', 'SMC_ENFORCEMENT_CONTROL', '网络支付账户冻结申请', '办理网络支付账户冻结申请。', 8005, TRUE, 'ENABLED', TRUE),
  ('SM_ENF_CONTROL_EQUITY_FREEZE', 'SMC_ENFORCEMENT_CONTROL', '股权冻结申请', '办理股权冻结申请。', 8006, TRUE, 'ENABLED', TRUE),
  ('SM_ENF_CONTROL_INCOME_WITHHOLD', 'SMC_ENFORCEMENT_CONTROL', '收入扣划申请', '办理收入扣划申请。', 8007, FALSE, 'ENABLED', TRUE),
  ('SM_ENF_CONTROL_HOUSING_SOCIAL_QUERY_FREEZE', 'SMC_ENFORCEMENT_CONTROL', '公积金查询/冻结申请', '办理公积金查询或冻结申请。', 8008, TRUE, 'ENABLED', TRUE),
  ('SM_ENF_CONTROL_WAITING_SEAL', 'SMC_ENFORCEMENT_CONTROL', '轮候查封申请', '办理轮候查封申请。', 8009, TRUE, 'ENABLED', TRUE),
  ('SM_ENF_CONTROL_RENEW_SEAL', 'SMC_ENFORCEMENT_CONTROL', '续封申请', '办理续封申请。', 8010, TRUE, 'ENABLED', TRUE),
  ('SM_ENF_CONTROL_RENEW_FREEZE', 'SMC_ENFORCEMENT_CONTROL', '续冻申请', '办理续冻申请。', 8011, TRUE, 'ENABLED', TRUE),
  ('SM_ENF_CONTROL_RELEASE_PROCESS', 'SMC_ENFORCEMENT_CONTROL', '解除查封/冻结处理', '处理解除查封或冻结事项。', 8012, FALSE, 'ENABLED', TRUE),
  ('SM_ENF_CONTROL_RESULT_FOLLOW', 'SMC_ENFORCEMENT_CONTROL', '查控结果跟进', '跟进查控结果。', 8013, FALSE, 'ENABLED', TRUE),

  ('SM_DISPOSAL_APPRAISAL', 'SMC_ASSET_DISPOSAL', '财产评估申请', '办理财产评估申请。', 9001, TRUE, 'ENABLED', TRUE),
  ('SM_DISPOSAL_ONLINE_PRICE_INQUIRY', 'SMC_ASSET_DISPOSAL', '网络询价申请', '办理网络询价申请。', 9002, FALSE, 'ENABLED', TRUE),
  ('SM_DISPOSAL_AUCTION', 'SMC_ASSET_DISPOSAL', '拍卖申请', '办理拍卖申请。', 9003, TRUE, 'ENABLED', TRUE),
  ('SM_DISPOSAL_PRIVATE_SALE', 'SMC_ASSET_DISPOSAL', '变卖申请', '办理变卖申请。', 9004, TRUE, 'ENABLED', TRUE),
  ('SM_DISPOSAL_DEBT_OFFSET', 'SMC_ASSET_DISPOSAL', '以物抵债申请', '办理以物抵债申请。', 9005, TRUE, 'ENABLED', TRUE),
  ('SM_DISPOSAL_EVICTION', 'SMC_ASSET_DISPOSAL', '腾退处理', '处理腾退事项。', 9006, TRUE, 'ENABLED', TRUE),
  ('SM_DISPOSAL_DELIVERY', 'SMC_ASSET_DISPOSAL', '交付处理', '处理交付事项。', 9007, FALSE, 'ENABLED', TRUE),
  ('SM_DISPOSAL_FAILED_AUCTION_PLAN', 'SMC_ASSET_DISPOSAL', '流拍后处置方案', '制定流拍后处置方案。', 9008, FALSE, 'ENABLED', TRUE),
  ('SM_DISPOSAL_SUSPEND', 'SMC_ASSET_DISPOSAL', '处置中止处理', '处理处置中止事项。', 9009, FALSE, 'ENABLED', TRUE),
  ('SM_DISPOSAL_RESUME', 'SMC_ASSET_DISPOSAL', '处置恢复处理', '处理处置恢复事项。', 9010, FALSE, 'ENABLED', TRUE),
  ('SM_DISPOSAL_AUCTION_RESULT_FOLLOW', 'SMC_ASSET_DISPOSAL', '拍卖成交跟进', '跟进拍卖成交结果。', 9011, FALSE, 'ENABLED', TRUE),

  ('SM_RECOVERY_FUNDS_RECEIVED_CONFIRM', 'SMC_RECOVERY_DISTRIBUTION', '执行款到账确认', '确认执行款到账。', 10001, FALSE, 'ENABLED', TRUE),
  ('SM_RECOVERY_FUNDS_TRANSFER', 'SMC_RECOVERY_DISTRIBUTION', '执行款划付申请', '办理执行款划付申请。', 10002, TRUE, 'ENABLED', TRUE),
  ('SM_RECOVERY_FUNDS_DISTRIBUTION', 'SMC_RECOVERY_DISTRIBUTION', '执行款分配申请', '办理执行款分配申请。', 10003, FALSE, 'ENABLED', TRUE),
  ('SM_RECOVERY_PARTICIPATE_DISTRIBUTION', 'SMC_RECOVERY_DISTRIBUTION', '参与分配申请', '办理参与分配申请。', 10004, TRUE, 'ENABLED', TRUE),
  ('SM_RECOVERY_DISTRIBUTION_REVIEW', 'SMC_RECOVERY_DISTRIBUTION', '分配方案审查', '审查分配方案。', 10005, FALSE, 'ENABLED', TRUE),
  ('SM_RECOVERY_DISTRIBUTION_OBJECTION', 'SMC_RECOVERY_DISTRIBUTION', '分配异议处理', '处理分配异议。', 10006, FALSE, 'ENABLED', TRUE),
  ('SM_RECOVERY_FUNDS_AMOUNT_CHECK', 'SMC_RECOVERY_DISTRIBUTION', '回款金额核对', '核对回款金额。', 10007, FALSE, 'ENABLED', TRUE),
  ('SM_RECOVERY_FUNDS_REGISTER', 'SMC_RECOVERY_DISTRIBUTION', '回款到账登记', '登记回款到账。', 10008, FALSE, 'ENABLED', TRUE),
  ('SM_RECOVERY_DISTRIBUTION_CONFIRM', 'SMC_RECOVERY_DISTRIBUTION', '回款分配确认', '确认回款分配结果。', 10009, FALSE, 'ENABLED', TRUE),

  ('SM_REMEDY_ENFORCEMENT_OBJECTION', 'SMC_REMEDY', '执行异议处理', '处理执行异议事项。', 11001, TRUE, 'ENABLED', TRUE),
  ('SM_REMEDY_THIRD_PARTY_OBJECTION', 'SMC_REMEDY', '案外人异议处理', '处理案外人异议事项。', 11002, TRUE, 'ENABLED', TRUE),
  ('SM_REMEDY_ENFORCEMENT_OBJECTION_LAWSUIT', 'SMC_REMEDY', '执行异议之诉代理', '代理执行异议之诉。', 11003, TRUE, 'ENABLED', TRUE),
  ('SM_REMEDY_REVIEW_APPLICATION', 'SMC_REMEDY', '复议申请', '办理复议申请。', 11004, FALSE, 'ENABLED', TRUE),
  ('SM_REMEDY_ADD_RESPONDENT', 'SMC_REMEDY', '追加被执行人申请', '办理追加被执行人申请。', 11005, TRUE, 'ENABLED', TRUE),
  ('SM_REMEDY_CHANGE_RESPONDENT', 'SMC_REMEDY', '变更被执行人申请', '办理变更被执行人申请。', 11006, TRUE, 'ENABLED', TRUE),
  ('SM_REMEDY_REVOCATION_LINK', 'SMC_REMEDY', '撤销权诉讼衔接', '衔接撤销权诉讼。', 11007, FALSE, 'ENABLED', TRUE),
  ('SM_REMEDY_REFUSE_ENFORCEMENT_TRANSFER', 'SMC_REMEDY', '拒执线索移送', '移送拒执线索。', 11008, FALSE, 'ENABLED', TRUE),
  ('SM_REMEDY_ENFORCEMENT_SUPERVISION', 'SMC_REMEDY', '执行监督申请', '办理执行监督申请。', 11009, FALSE, 'ENABLED', TRUE),
  ('SM_REMEDY_PROCURATORATE_SUPERVISION', 'SMC_REMEDY', '检察监督申请', '办理检察监督申请。', 11010, FALSE, 'ENABLED', TRUE),

  ('SM_POST_TERM_CASE_MANAGEMENT', 'SMC_POST_TERMINATION', '终本案件续管', '办理终本案件续管。', 12001, TRUE, 'ENABLED', TRUE),
  ('SM_POST_TERM_ASSET_INVESTIGATION', 'SMC_POST_TERMINATION', '终本后财产调查', '办理终本后财产调查。', 12002, TRUE, 'ENABLED', TRUE),
  ('SM_POST_TERM_CLUE_VERIFICATION', 'SMC_POST_TERMINATION', '终本后线索核查', '核查终本后线索。', 12003, FALSE, 'ENABLED', TRUE),
  ('SM_POST_TERM_RESUME_ENFORCEMENT_APPLICATION', 'SMC_POST_TERMINATION', '恢复执行申请', '办理恢复执行申请。', 12004, TRUE, 'ENABLED', TRUE),
  ('SM_POST_TERM_RESUME_MATERIAL_ORGANIZE', 'SMC_POST_TERMINATION', '恢复执行材料整理', '整理恢复执行材料。', 12005, FALSE, 'ENABLED', TRUE),
  ('SM_POST_TERM_RESUME_COURT_COMMUNICATION', 'SMC_POST_TERMINATION', '恢复执行法院沟通', '与法院沟通恢复执行事项。', 12006, FALSE, 'ENABLED', TRUE),
  ('SM_POST_TERM_INTERVIEW_APPLICATION', 'SMC_POST_TERMINATION', '终本约谈申请', '办理终本约谈申请。', 12007, FALSE, 'ENABLED', TRUE),
  ('SM_POST_TERM_RESTRICTION_FOLLOW', 'SMC_POST_TERMINATION', '限制消费/失信措施跟进', '跟进限制消费或失信措施。', 12008, FALSE, 'ENABLED', TRUE),
  ('SM_POST_TERM_NEW_ASSET_CLUE_SUBMISSION', 'SMC_POST_TERMINATION', '新财产线索提交', '提交新财产线索。', 12009, TRUE, 'ENABLED', TRUE),
  ('SM_POST_TERM_RESUME_RESULT_FOLLOW', 'SMC_POST_TERMINATION', '恢复执行结果跟进', '跟进恢复执行结果。', 12010, FALSE, 'ENABLED', TRUE),

  ('SM_SPECIAL_INVESTIGATION', 'SMC_SPECIAL', '专项调查', '办理专项调查。', 13001, TRUE, 'ENABLED', TRUE),
  ('SM_SPECIAL_NEGOTIATION', 'SMC_SPECIAL', '专项谈判', '办理专项谈判。', 13002, TRUE, 'ENABLED', TRUE),
  ('SM_SPECIAL_LEGAL_OPINION', 'SMC_SPECIAL', '专项法律意见', '办理专项法律意见。', 13003, FALSE, 'ENABLED', TRUE),
  ('SM_SPECIAL_ENFORCEMENT_SUPPORT', 'SMC_SPECIAL', '专项协助执行', '办理专项协助执行。', 13004, TRUE, 'ENABLED', TRUE),
  ('SM_SPECIAL_RISK_HANDLING', 'SMC_SPECIAL', '专项风险处置', '办理专项风险处置。', 13005, TRUE, 'ENABLED', TRUE),
  ('SM_SPECIAL_OTHER_NON_STANDARD', 'SMC_SPECIAL', '其他非标准事项', '办理其他非标准事项。', 13006, FALSE, 'ENABLED', TRUE)
ON CONFLICT (matter_code) DO UPDATE SET
  category_code = EXCLUDED.category_code,
  name_zh = EXCLUDED.name_zh,
  description = EXCLUDED.description,
  sort_order = EXCLUDED.sort_order,
  intake_enabled = EXCLUDED.intake_enabled,
  status = EXCLUDED.status,
  built_in = TRUE,
  updated_at = NOW();

CREATE OR REPLACE FUNCTION platform_app.guard_platform_standard_matter_write()
RETURNS trigger AS $$
BEGIN
  IF current_setting('app.platform_bypass', true) = 'true' THEN
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'platform standard matter catalog is read-only without app.platform_bypass=true' USING ERRCODE = '42501';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_std_matter_category_write ON platform_app.standard_matter_category_dict;
CREATE TRIGGER trg_guard_std_matter_category_write
  BEFORE INSERT OR UPDATE OR DELETE ON platform_app.standard_matter_category_dict
  FOR EACH ROW
  EXECUTE FUNCTION platform_app.guard_platform_standard_matter_write();

DROP TRIGGER IF EXISTS trg_guard_std_matter_item_write ON platform_app.standard_matter_item_dict;
CREATE TRIGGER trg_guard_std_matter_item_write
  BEFORE INSERT OR UPDATE OR DELETE ON platform_app.standard_matter_item_dict
  FOR EACH ROW
  EXECUTE FUNCTION platform_app.guard_platform_standard_matter_write();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'legalcoop') THEN
    GRANT USAGE ON SCHEMA platform_app TO legalcoop;
    GRANT SELECT ON TABLE
      platform_app.standard_matter_category_dict,
      platform_app.standard_matter_item_dict
    TO legalcoop;
  ELSE
    RAISE NOTICE 'SKIP [V115] grants to role legalcoop: role missing';
  END IF;
END $$;

COMMIT;