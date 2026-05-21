-- V100: Fix case_assets column types + insert judicial-grade test data
-- Target: CASE-K32222MR  (8+ subjects, 10+ assets, 15+ relations, time span 2020-2025)

-- Fix case_assets column types (table is empty, safe to alter)
DO $fix$
BEGIN
  -- case_id: uuid → varchar to match cases.id format
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_assets'
      AND column_name='case_id' AND data_type='uuid'
  ) THEN
    ALTER TABLE tenant_app.case_assets ALTER COLUMN case_id TYPE character varying USING case_id::text;
    RAISE NOTICE 'case_assets.case_id altered to varchar';
  END IF;
  -- subject_id: uuid → varchar to match subjects.id format
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_assets'
      AND column_name='subject_id' AND data_type='uuid'
  ) THEN
    ALTER TABLE tenant_app.case_assets ALTER COLUMN subject_id TYPE character varying USING subject_id::text;
    RAISE NOTICE 'case_assets.subject_id altered to varchar';
  END IF;
END $fix$;

DO $$
DECLARE
  v_tid  TEXT;
  v_cid  TEXT := 'CASE-K32222MR';
  v_existing_applicant TEXT;
  -- UUID vars for case_assets.id (which is UUID type)
  v_house_01  UUID := gen_random_uuid();
  v_shop_01   UUID := gen_random_uuid();
  v_stock_01  UUID := gen_random_uuid();
  v_bank_01   UUID := gen_random_uuid();
  v_bank_02   UUID := gen_random_uuid();
  v_car_01    UUID := gen_random_uuid();
  v_ip_01     UUID := gen_random_uuid();
  v_debt_01   UUID := gen_random_uuid();
  v_ins_01    UUID := gen_random_uuid();
  v_fund_01   UUID := gen_random_uuid();
BEGIN
  SELECT tenant_id INTO v_tid FROM tenant_app.cases WHERE id = v_cid;
  IF v_tid IS NULL THEN
    RAISE NOTICE 'Case % not found, skipping V100 test data', v_cid;
    RETURN;
  END IF;

  SELECT cs.subject_id INTO v_existing_applicant
  FROM tenant_app.case_subjects cs
  WHERE cs.case_id = v_cid AND cs.role_in_case = 'APPLICANT'
  LIMIT 1;

  -- ═══════════════════════════════════════════════════════════════
  -- 1. SUBJECTS (7 new subjects with full judicial attributes)
  -- ═══════════════════════════════════════════════════════════════

  INSERT INTO tenant_app.subjects (id, tenant_id, name, subject_kind, id_type, id_no_masked, mobile_masked, risk_level, status, source_type, created_at, updated_at)
  VALUES ('TSUB-DEBTOR-WJG', v_tid, '王建国', 'NATURAL_PERSON', 'ID_CARD', '110105****1234', '138****6789', 'HIGH', 'ACTIVE', 'MANUAL', '2020-03-15'::timestamptz, NOW())
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO tenant_app.case_subjects (tenant_id, case_id, subject_id, role_in_case, created_at)
  VALUES (v_tid, v_cid, 'TSUB-DEBTOR-WJG', 'DEBTOR', '2020-03-15'::timestamptz)
  ON CONFLICT DO NOTHING;

  INSERT INTO tenant_app.subjects (id, tenant_id, name, subject_kind, id_type, id_no_masked, mobile_masked, risk_level, status, source_type, created_at, updated_at)
  VALUES ('TSUB-DEBTOR-HF', v_tid, '恒丰置业有限公司', 'LEGAL_PERSON', 'USCC', '91110105****ABCD', NULL, 'HIGH', 'ACTIVE', 'MANUAL', '2020-03-15'::timestamptz, NOW())
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO tenant_app.case_subjects (tenant_id, case_id, subject_id, role_in_case, created_at)
  VALUES (v_tid, v_cid, 'TSUB-DEBTOR-HF', 'DEBTOR', '2020-03-15'::timestamptz)
  ON CONFLICT DO NOTHING;

  INSERT INTO tenant_app.subjects (id, tenant_id, name, subject_kind, id_type, id_no_masked, mobile_masked, risk_level, status, source_type, created_at, updated_at)
  VALUES ('TSUB-GUARANTOR-ZW', v_tid, '张伟（担保人）', 'NATURAL_PERSON', 'ID_CARD', '110108****5678', '139****2345', 'SUSPICIOUS', 'ACTIVE', 'MANUAL', '2020-06-01'::timestamptz, NOW())
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO tenant_app.case_subjects (tenant_id, case_id, subject_id, role_in_case, created_at)
  VALUES (v_tid, v_cid, 'TSUB-GUARANTOR-ZW', 'GUARANTOR', '2020-06-01'::timestamptz)
  ON CONFLICT DO NOTHING;

  INSERT INTO tenant_app.subjects (id, tenant_id, name, subject_kind, id_type, id_no_masked, mobile_masked, risk_level, status, source_type, created_at, updated_at)
  VALUES ('TSUB-SPOUSE-LF', v_tid, '李芳（配偶）', 'NATURAL_PERSON', 'ID_CARD', '110105****9012', '136****7890', 'NORMAL', 'ACTIVE', 'MANUAL', '2020-08-10'::timestamptz, NOW())
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO tenant_app.case_subjects (tenant_id, case_id, subject_id, role_in_case, created_at)
  VALUES (v_tid, v_cid, 'TSUB-SPOUSE-LF', 'THIRD_PARTY', '2020-08-10'::timestamptz)
  ON CONFLICT DO NOTHING;

  INSERT INTO tenant_app.subjects (id, tenant_id, name, subject_kind, id_type, id_no_masked, mobile_masked, risk_level, status, source_type, created_at, updated_at)
  VALUES ('TSUB-NOMINEE-ZM', v_tid, '赵明（代持人）', 'NATURAL_PERSON', 'ID_CARD', '110102****3456', '135****4567', 'SUSPICIOUS', 'ACTIVE', 'MANUAL', '2021-01-20'::timestamptz, NOW())
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO tenant_app.case_subjects (tenant_id, case_id, subject_id, role_in_case, created_at)
  VALUES (v_tid, v_cid, 'TSUB-NOMINEE-ZM', 'THIRD_PARTY', '2021-01-20'::timestamptz)
  ON CONFLICT DO NOTHING;

  INSERT INTO tenant_app.subjects (id, tenant_id, name, subject_kind, id_type, id_no_masked, mobile_masked, risk_level, status, source_type, created_at, updated_at)
  VALUES ('TSUB-BANK-ICBC', v_tid, '工商银行朝阳支行', 'LEGAL_PERSON', 'USCC', '91110105****EFGH', NULL, 'NORMAL', 'ACTIVE', 'MANUAL', '2021-06-15'::timestamptz, NOW())
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO tenant_app.case_subjects (tenant_id, case_id, subject_id, role_in_case, created_at)
  VALUES (v_tid, v_cid, 'TSUB-BANK-ICBC', 'ASSISTANT', '2021-06-15'::timestamptz)
  ON CONFLICT DO NOTHING;

  INSERT INTO tenant_app.subjects (id, tenant_id, name, subject_kind, id_type, id_no_masked, mobile_masked, risk_level, status, source_type, created_at, updated_at)
  VALUES ('TSUB-SHAREHOLDER-CG', v_tid, '陈刚（股东）', 'NATURAL_PERSON', 'ID_CARD', '110101****7890', '137****1234', 'NORMAL', 'ACTIVE', 'MANUAL', '2018-01-10'::timestamptz, NOW())
  ON CONFLICT (id) DO NOTHING;
  INSERT INTO tenant_app.case_subjects (tenant_id, case_id, subject_id, role_in_case, created_at)
  VALUES (v_tid, v_cid, 'TSUB-SHAREHOLDER-CG', 'THIRD_PARTY', '2018-01-10'::timestamptz)
  ON CONFLICT DO NOTHING;

  -- ═══════════════════════════════════════════════════════════════
  -- 2. ASSETS (10 assets via case_assets with UUID ids)
  -- ═══════════════════════════════════════════════════════════════

  INSERT INTO tenant_app.case_assets (id, tenant_id, case_id, asset_name, level1_code, level2_code, ownership_status, control_status, clue_reliability, liquidity_level, disposal_priority, exec_status, estimated_value, currency, subject_id, data_source, source_type, property_description, created_at, updated_at)
  VALUES (v_house_01, v_tid, v_cid, '朝阳区望京XX路12号住宅', 'REAL_ESTATE', 'RE_HOUSE', 'SOLE', 'DEBTOR_POSSESS', 'E1', 'LOW', 'HIGH', 'FROZEN', 3500000, 'CNY', 'TSUB-DEBTOR-WJG', '不动产登记中心', 'MANUAL', '建筑面积128㎡ 产权证号：京(2018)朝阳区不动产权第0012345号', '2021-04-20'::timestamptz, NOW());

  INSERT INTO tenant_app.case_assets (id, tenant_id, case_id, asset_name, level1_code, level2_code, ownership_status, control_status, clue_reliability, liquidity_level, disposal_priority, exec_status, estimated_value, currency, subject_id, data_source, source_type, property_description, created_at, updated_at)
  VALUES (v_shop_01, v_tid, v_cid, '海淀区中关村南大街商铺', 'REAL_ESTATE', 'RE_HOUSE', 'SOLE', 'THIRD_PARTY', 'E2', 'LOW', 'MEDIUM', 'PENDING', 5200000, 'CNY', 'TSUB-DEBTOR-HF', '不动产登记中心', 'MANUAL', '商业用途 面积86㎡ 已设定抵押', '2021-06-10'::timestamptz, NOW());

  INSERT INTO tenant_app.case_assets (id, tenant_id, case_id, asset_name, level1_code, level2_code, ownership_status, control_status, clue_reliability, liquidity_level, disposal_priority, exec_status, estimated_value, currency, subject_id, data_source, source_type, property_description, created_at, updated_at)
  VALUES (v_stock_01, v_tid, v_cid, '恒丰置业70%股权', 'PROPERTY_RIGHTS', 'PR_EQUITY', 'SOLE', 'DEBTOR_POSSESS', 'E1', 'MEDIUM', 'HIGH', 'FROZEN', 7000000, 'CNY', 'TSUB-DEBTOR-WJG', '工商档案', 'MANUAL', '注册资本1000万元 实缴700万 王建国持股70%', '2021-03-15'::timestamptz, NOW());

  INSERT INTO tenant_app.case_assets (id, tenant_id, case_id, asset_name, level1_code, level2_code, ownership_status, control_status, clue_reliability, liquidity_level, disposal_priority, exec_status, estimated_value, currency, subject_id, data_source, source_type, property_description, created_at, updated_at)
  VALUES (v_bank_01, v_tid, v_cid, '工行账户尾号8866', 'FUND', 'FUND_BANK', 'SOLE', 'FROZEN_BY_COURT', 'E1', 'HIGH', 'HIGH', 'FROZEN', 892000, 'CNY', 'TSUB-DEBTOR-HF', '银行协查回函', 'MANUAL', '对公基本户 2023年12月余额89.2万', '2021-06-20'::timestamptz, NOW());

  INSERT INTO tenant_app.case_assets (id, tenant_id, case_id, asset_name, level1_code, level2_code, ownership_status, control_status, clue_reliability, liquidity_level, disposal_priority, exec_status, estimated_value, currency, subject_id, data_source, source_type, property_description, created_at, updated_at)
  VALUES (v_bank_02, v_tid, v_cid, '招行账户尾号3399', 'FUND', 'FUND_BANK', 'SOLE', 'FROZEN_BY_COURT', 'E1', 'HIGH', 'HIGH', 'FROZEN', 156000, 'CNY', 'TSUB-DEBTOR-WJG', '银行协查回函', 'MANUAL', '个人储蓄账户 余额15.6万', '2022-01-10'::timestamptz, NOW());

  INSERT INTO tenant_app.case_assets (id, tenant_id, case_id, asset_name, level1_code, level2_code, ownership_status, control_status, clue_reliability, liquidity_level, disposal_priority, exec_status, estimated_value, currency, subject_id, data_source, source_type, property_description, created_at, updated_at)
  VALUES (v_car_01, v_tid, v_cid, '京A·88888 奔驰S500', 'MOVABLE', 'MV_VEHICLE', 'SOLE', 'DEBTOR_POSSESS', 'E1', 'MEDIUM', 'MEDIUM', 'PENDING', 680000, 'CNY', 'TSUB-DEBTOR-WJG', '车管所查询', 'MANUAL', '2020款奔驰S500 车架号WDDUG****1234 登记在王建国名下', '2022-03-05'::timestamptz, NOW());

  INSERT INTO tenant_app.case_assets (id, tenant_id, case_id, asset_name, level1_code, level2_code, ownership_status, control_status, clue_reliability, liquidity_level, disposal_priority, exec_status, estimated_value, currency, subject_id, data_source, source_type, property_description, created_at, updated_at)
  VALUES (v_ip_01, v_tid, v_cid, '发明专利 ZL201910XXXX.X', 'PROPERTY_RIGHTS', 'PR_IP', 'SOLE', 'DEBTOR_POSSESS', 'E2', 'LOW', 'LOW', 'PENDING', 1200000, 'CNY', 'TSUB-DEBTOR-HF', '国家知识产权局', 'MANUAL', '智能建筑节能系统发明专利 有效期至2039年', '2022-05-18'::timestamptz, NOW());

  INSERT INTO tenant_app.case_assets (id, tenant_id, case_id, asset_name, level1_code, level2_code, ownership_status, control_status, clue_reliability, liquidity_level, disposal_priority, exec_status, estimated_value, currency, subject_id, data_source, source_type, property_description, created_at, updated_at)
  VALUES (v_debt_01, v_tid, v_cid, '到期债权-恒丰置业应收工程款', 'PROPERTY_RIGHTS', 'PR_DEBT', 'SOLE', 'DEBTOR_POSSESS', 'E2', 'MEDIUM', 'MEDIUM', 'PENDING', 2800000, 'CNY', 'TSUB-DEBTOR-HF', '合同文件', 'MANUAL', '恒丰置业对XX建设公司应收工程款280万 合同编号HF-2021-088', '2023-02-28'::timestamptz, NOW());

  INSERT INTO tenant_app.case_assets (id, tenant_id, case_id, asset_name, level1_code, level2_code, ownership_status, control_status, clue_reliability, liquidity_level, disposal_priority, exec_status, estimated_value, currency, subject_id, data_source, source_type, property_description, created_at, updated_at)
  VALUES (v_ins_01, v_tid, v_cid, '人保寿险年金保单', 'FUND', 'FUND_INSURANCE', 'JOINT', 'THIRD_PARTY', 'E2', 'MEDIUM', 'LOW', 'PENDING', 450000, 'CNY', 'TSUB-SPOUSE-LF', '保险公司回函', 'MANUAL', '保单号RB2020****567 现金价值45万 投保人李芳', '2023-06-15'::timestamptz, NOW());

  INSERT INTO tenant_app.case_assets (id, tenant_id, case_id, asset_name, level1_code, level2_code, ownership_status, control_status, clue_reliability, liquidity_level, disposal_priority, exec_status, estimated_value, currency, subject_id, data_source, source_type, property_description, created_at, updated_at)
  VALUES (v_fund_01, v_tid, v_cid, '中银稳健理财A款', 'FUND', 'FUND_SECURITIES', 'SOLE', 'FROZEN_BY_COURT', 'E1', 'HIGH', 'HIGH', 'FROZEN', 500000, 'CNY', 'TSUB-DEBTOR-WJG', '银行理财部回函', 'MANUAL', '理财产品编号BOC2022-A168 本金50万 到期日2025-06-30', '2023-09-01'::timestamptz, NOW());

  -- ═══════════════════════════════════════════════════════════════
  -- 2b. ASSET OWNERSHIP LINKS (asset_subject_links)
  -- ═══════════════════════════════════════════════════════════════

  INSERT INTO tenant_app.asset_subject_links (tenant_id, case_id, case_asset_id, subject_id, ownership_type, share_percentage, is_primary, created_by, note, created_at)
  VALUES
    (v_tid, v_cid, v_house_01,  'TSUB-DEBTOR-WJG',     'OWN_REGISTERED', 100, true,  'system', '不动产登记权利人',   '2021-04-20'::timestamptz),
    (v_tid, v_cid, v_shop_01,   'TSUB-DEBTOR-HF',      'OWN_REGISTERED', 100, true,  'system', '产权登记在公司名下', '2021-06-10'::timestamptz),
    (v_tid, v_cid, v_stock_01,  'TSUB-DEBTOR-WJG',     'OWN_REGISTERED', 70,  true,  'system', '工商登记持股70%',    '2021-03-15'::timestamptz),
    (v_tid, v_cid, v_stock_01,  'TSUB-SHAREHOLDER-CG', 'OWN_REGISTERED', 30,  false, 'system', '工商登记持股30%',    '2021-03-15'::timestamptz),
    (v_tid, v_cid, v_bank_01,   'TSUB-DEBTOR-HF',      'OWN_REGISTERED', 100, true,  'system', '对公基本户',         '2021-06-20'::timestamptz),
    (v_tid, v_cid, v_bank_02,   'TSUB-DEBTOR-WJG',     'OWN_REGISTERED', 100, true,  'system', '个人储蓄账户',       '2022-01-10'::timestamptz),
    (v_tid, v_cid, v_car_01,    'TSUB-DEBTOR-WJG',     'OWN_REGISTERED', 100, true,  'system', '车管所登记',         '2022-03-05'::timestamptz),
    (v_tid, v_cid, v_ip_01,     'TSUB-DEBTOR-HF',      'OWN_REGISTERED', 100, true,  'system', '专利权人',           '2022-05-18'::timestamptz),
    (v_tid, v_cid, v_debt_01,   'TSUB-DEBTOR-HF',      'OWN_REGISTERED', 100, true,  'system', '债权人',             '2023-02-28'::timestamptz),
    (v_tid, v_cid, v_ins_01,    'TSUB-SPOUSE-LF',      'OWN_REGISTERED', 100, true,  'system', '投保人/受益人',      '2023-06-15'::timestamptz),
    (v_tid, v_cid, v_fund_01,   'TSUB-DEBTOR-WJG',     'OWN_REGISTERED', 100, true,  'system', '购买人',             '2023-09-01'::timestamptz)
  ON CONFLICT DO NOTHING;

  -- ═══════════════════════════════════════════════════════════════
  -- 3. SUBJECT RELATIONS (9 relations with time/legal fields)
  -- ═══════════════════════════════════════════════════════════════

  IF v_existing_applicant IS NOT NULL THEN
    INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, source_type, direction_type, is_verified, data_source, happened_at, legal_basis, document_ref, created_at)
    VALUES (gen_random_uuid()::text, v_tid, v_cid, 'TSUB-DEBTOR-WJG', v_existing_applicant, 'REL_DEBTOR_OF', 'E1', 'JUDGMENT', 'DIRECTED', true, '判决书', '2020-03-15'::timestamptz, '《民法典》第六百七十五条', '(2020)京0105民初12345号', '2020-03-15'::timestamptz)
    ON CONFLICT DO NOTHING;

    INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, source_type, direction_type, is_verified, data_source, happened_at, legal_basis, document_ref, created_at)
    VALUES (gen_random_uuid()::text, v_tid, v_cid, 'TSUB-DEBTOR-HF', v_existing_applicant, 'REL_DEBTOR_OF', 'E1', 'JUDGMENT', 'DIRECTED', true, '判决书', '2020-03-15'::timestamptz, '《公司法》第二十条（法人人格否认）', '(2020)京0105民初12345号', '2020-03-15'::timestamptz)
    ON CONFLICT DO NOTHING;

    INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, source_type, direction_type, is_verified, data_source, happened_at, legal_basis, document_ref, created_at)
    VALUES (gen_random_uuid()::text, v_tid, v_cid, 'TSUB-GUARANTOR-ZW', v_existing_applicant, 'REL_GUARANTOR', 'E1', 'CONTRACT', 'DIRECTED', true, '担保合同', '2020-06-01'::timestamptz, '《民法典》第六百八十一条（保证合同）', '担保合同编号：GS-2020-0601', '2020-06-01'::timestamptz)
    ON CONFLICT DO NOTHING;
  END IF;

  INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, source_type, direction_type, is_verified, data_source, happened_at, legal_basis, document_ref, created_at)
  VALUES (gen_random_uuid()::text, v_tid, v_cid, 'TSUB-DEBTOR-WJG', 'TSUB-SPOUSE-LF', 'REL_SPOUSE', 'E1', 'CIVIL_REGISTRY', 'UNDIRECTED', true, '婚姻登记处', '2015-05-20'::timestamptz, '《民法典》第一千零六十二条（夫妻共同债务）', '结婚证号：J110105-2015-001234', '2015-05-20'::timestamptz)
  ON CONFLICT DO NOTHING;

  INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, source_type, share_percentage, direction_type, is_verified, data_source, happened_at, legal_basis, document_ref, created_at)
  VALUES (gen_random_uuid()::text, v_tid, v_cid, 'TSUB-DEBTOR-WJG', 'TSUB-DEBTOR-HF', 'REL_SHAREHOLDING', 'E1', 'BUSINESS_REGISTRY', 70, 'DIRECTED', true, '工商档案', '2018-01-10'::timestamptz, '《公司法》第三十二条', '工商变更登记(2018)第001号', '2018-01-10'::timestamptz)
  ON CONFLICT DO NOTHING;

  INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, source_type, share_percentage, direction_type, is_verified, data_source, happened_at, legal_basis, document_ref, created_at)
  VALUES (gen_random_uuid()::text, v_tid, v_cid, 'TSUB-SHAREHOLDER-CG', 'TSUB-DEBTOR-HF', 'REL_SHAREHOLDING', 'E1', 'BUSINESS_REGISTRY', 30, 'DIRECTED', true, '工商档案', '2018-01-10'::timestamptz, '《公司法》第三十二条', '工商变更登记(2018)第001号', '2018-01-10'::timestamptz)
  ON CONFLICT DO NOTHING;

  INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, source_type, direction_type, is_verified, data_source, happened_at, legal_basis, document_ref, created_at)
  VALUES (gen_random_uuid()::text, v_tid, v_cid, 'TSUB-NOMINEE-ZM', 'TSUB-DEBTOR-WJG', 'REL_NOMINEE', 'E2', 'INVESTIGATION', 'DIRECTED', false, '调查取证', '2019-06-15'::timestamptz, '《公司法解释三》第二十四条', '代持协议（待核实）', '2021-01-20'::timestamptz)
  ON CONFLICT DO NOTHING;

  INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, source_type, direction_type, is_verified, data_source, happened_at, legal_basis, document_ref, created_at)
  VALUES (gen_random_uuid()::text, v_tid, v_cid, 'TSUB-DEBTOR-WJG', 'TSUB-DEBTOR-HF', 'REL_CONTROLS', 'E1', 'BUSINESS_REGISTRY', 'DIRECTED', true, '工商档案+股权穿透', '2018-01-10'::timestamptz, '《公司法》第二百一十六条（实际控制人）', '穿透分析报告2021-R001', '2018-01-10'::timestamptz)
  ON CONFLICT DO NOTHING;

  INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, source_type, direction_type, is_verified, data_source, happened_at, legal_basis, document_ref, created_at)
  VALUES (gen_random_uuid()::text, v_tid, v_cid, 'TSUB-DEBTOR-HF', 'TSUB-SHAREHOLDER-CG', 'REL_EMPLOYED_BY', 'E2', 'INVESTIGATION', 'DIRECTED', false, '社保记录', '2019-01-01'::timestamptz, '劳动合同关系', '劳动合同编号LC-2019-003', '2019-01-01'::timestamptz)
  ON CONFLICT DO NOTHING;

  -- ═══════════════════════════════════════════════════════════════
  -- 4. ASSET-TO-ASSET RELATIONS (6 relations, source/target are varchar)
  -- ═══════════════════════════════════════════════════════════════

  INSERT INTO tenant_app.asset_relations (id, tenant_id, case_id, source_asset_id, target_asset_id, relation_type, rights_type, happened_at, expiry_at, document_ref, legal_basis, transfer_price, transfer_currency, direction_type, strength_code, is_verified, data_source, source_type, notes, created_at, updated_at)
  VALUES (gen_random_uuid()::text, v_tid, v_cid, v_house_01::text, v_bank_01::text, 'ASSET_MORTGAGE', '抵押权', '2021-05-15'::timestamptz, '2024-05-15'::timestamptz, '抵押登记证明(2021)朝不动产抵字第0056号', '《民法典》第三百九十四条', 2000000, 'CNY', 'DIRECTED', 'E1', true, '不动产登记中心', 'REGISTRY', '一般抵押 债权额度200万', NOW(), NOW());

  INSERT INTO tenant_app.asset_relations (id, tenant_id, case_id, source_asset_id, target_asset_id, relation_type, rights_type, happened_at, expiry_at, document_ref, legal_basis, transfer_price, transfer_currency, direction_type, strength_code, is_verified, data_source, source_type, notes, created_at, updated_at)
  VALUES (gen_random_uuid()::text, v_tid, v_cid, v_shop_01::text, v_bank_01::text, 'ASSET_COLLATERAL', '担保物权', '2022-03-20'::timestamptz, '2025-03-20'::timestamptz, '动产质押合同QS-2022-015', '《民法典》第四百二十五条（动产质权）', 3000000, 'CNY', 'DIRECTED', 'E1', true, '银行', 'CONTRACT', '为恒丰置业贷款提供担保', NOW(), NOW());

  INSERT INTO tenant_app.asset_relations (id, tenant_id, case_id, source_asset_id, target_asset_id, relation_type, rights_type, happened_at, expiry_at, document_ref, legal_basis, transfer_price, transfer_currency, direction_type, strength_code, is_verified, data_source, source_type, notes, created_at, updated_at)
  VALUES (gen_random_uuid()::text, v_tid, v_cid, v_stock_01::text, v_bank_01::text, 'ASSET_COLLATERAL', '司法冻结', '2023-08-01'::timestamptz, '2024-08-01'::timestamptz, '(2023)京0105执保12345号', '《民事诉讼法》第一百零三条', NULL, 'CNY', 'DIRECTED', 'E1', true, '法院执行裁定', 'JUDGMENT', '冻结恒丰置业70%股权 续冻已申请', NOW(), NOW());

  INSERT INTO tenant_app.asset_relations (id, tenant_id, case_id, source_asset_id, target_asset_id, relation_type, rights_type, happened_at, document_ref, legal_basis, transfer_price, transfer_currency, direction_type, strength_code, is_verified, data_source, source_type, notes, created_at, updated_at)
  VALUES (gen_random_uuid()::text, v_tid, v_cid, v_fund_01::text, v_bank_02::text, 'ASSET_TRANSFER', '到期赎回', '2025-06-30'::timestamptz, '理财合同BOC2022-A168', '到期自动赎回', 500000, 'CNY', 'DIRECTED', 'E2', false, '银行理财部', 'MANUAL', '到期日2025-06-30 将自动赎回至账户', NOW(), NOW());

  INSERT INTO tenant_app.asset_relations (id, tenant_id, case_id, source_asset_id, target_asset_id, relation_type, rights_type, happened_at, document_ref, legal_basis, transfer_price, transfer_currency, direction_type, strength_code, is_verified, data_source, source_type, notes, created_at, updated_at)
  VALUES (gen_random_uuid()::text, v_tid, v_cid, v_debt_01::text, v_bank_01::text, 'ASSET_TRANSFER', '应收款收取', '2024-12-31'::timestamptz, '工程合同HF-2021-088', '《民法典》第五百三十五条（代位权）', 2800000, 'CNY', 'DIRECTED', 'E2', false, '合同+银行流水', 'MANUAL', '可依代位权直接执行', NOW(), NOW());

  INSERT INTO tenant_app.asset_relations (id, tenant_id, case_id, source_asset_id, target_asset_id, relation_type, rights_type, happened_at, expiry_at, document_ref, legal_basis, transfer_price, transfer_currency, direction_type, strength_code, is_verified, data_source, source_type, notes, created_at, updated_at)
  VALUES (gen_random_uuid()::text, v_tid, v_cid, v_ip_01::text, v_bank_01::text, 'ASSET_PLEDGE', '质权', '2022-09-01'::timestamptz, '2025-09-01'::timestamptz, '质押登记号ZL-PL-2022-088', '《民法典》第四百四十条（知识产权质押）', 800000, 'CNY', 'DIRECTED', 'E1', true, '国家知识产权局', 'REGISTRY', '专利权质押担保贷款80万', NOW(), NOW());

  RAISE NOTICE 'V100 test data inserted successfully for case %', v_cid;
END $$;
