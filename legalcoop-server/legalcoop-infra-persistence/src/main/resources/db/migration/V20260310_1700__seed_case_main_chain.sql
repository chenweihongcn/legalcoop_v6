-- V20260310_1700: Seed case main chain — 5 cases across 2 tenants
-- Per docs/40-seed-data-design.md: standard execution, reactivation, multi-subject

-- ============================================================
-- Case 2: T-DEMO-001 — 王五借款合同纠纷执行案 (PRE_FILING stage)
-- ============================================================
INSERT INTO tenant_app.cases (id, tenant_id, case_no, case_title, stage_code, case_type, principal_amount, owner_user_id, client_visible, risk_level, client_name, manager_lawyer_id, filing_court, status, created_at, updated_at)
VALUES ('CASE-DEMO-002', 'T-DEMO-001', '(2026)沪0101执456号', '王五借款合同纠纷执行案', 'PRE_FILING', 'EXECUTION', 580000.00, 'U-1001', false, 'NORMAL', '北京某金融服务有限公司', 'U-1001', '上海市黄浦区人民法院', 'ACTIVE', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.subjects (id, tenant_id, subject_kind, name, risk_level, source_type, status, created_at, updated_at)
VALUES
  ('SUB-004', 'T-DEMO-001', '自然人', '王五', 'NORMAL', 'MANUAL', 'ACTIVE', now(), now()),
  ('SUB-005', 'T-DEMO-001', '企业', '某咨询公司', 'NORMAL', 'REGISTRY', 'ACTIVE', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, score_code, source_type, created_at)
VALUES ('REL-002', 'T-DEMO-001', 'CASE-DEMO-002', 'SUB-004', 'SUB-005', 'DEBTOR_COMPANY', 'E1', 'B', 'MANUAL', now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.asset_clues (id, tenant_id, case_id, linked_subject_id, clue_type, title, verification_status, evidence_level, score_code, source_type, amount, discovered_at, created_at, updated_at)
VALUES
  ('CLUE-002', 'T-DEMO-001', 'CASE-DEMO-002', 'SUB-004', 'ACCOUNT', '工商银行储蓄账户', 'PENDING', 'E1', 'B', 'MANUAL', 120000.00, '2026-03-01T09:00:00+08:00', now(), now()),
  ('CLUE-003', 'T-DEMO-001', 'CASE-DEMO-002', 'SUB-005', 'PROPERTY', '办公楼产权', 'VERIFIED', 'E3', 'A', 'REGISTRY', 2800000.00, '2026-02-20T14:00:00+08:00', now(), now())
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- Case 3: T-DEMO-001 — 某贸易公司债务追偿执行案 (IN_EXECUTION)
-- ============================================================
INSERT INTO tenant_app.cases (id, tenant_id, case_no, case_title, stage_code, case_type, principal_amount, owner_user_id, client_visible, risk_level, client_name, manager_lawyer_id, filing_court, status, created_at, updated_at)
VALUES ('CASE-DEMO-003', 'T-DEMO-001', '(2026)沪0101执789号', '某贸易公司债务追偿执行案', 'IN_EXECUTION', 'EXECUTION', 3200000.00, 'U-1001', true, 'HIGH', '广州某贸易有限公司', 'U-1001', '上海市浦东新区人民法院', 'ACTIVE', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.subjects (id, tenant_id, subject_kind, name, risk_level, source_type, status, created_at, updated_at)
VALUES
  ('SUB-006', 'T-DEMO-001', '企业', '某进出口贸易公司', 'HIGH', 'REGISTRY', 'ACTIVE', now(), now()),
  ('SUB-007', 'T-DEMO-001', '自然人', '陈某', 'NORMAL', 'MANUAL', 'ACTIVE', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, score_code, source_type, created_at)
VALUES ('REL-003', 'T-DEMO-001', 'CASE-DEMO-003', 'SUB-006', 'SUB-007', 'LEGAL_REPRESENTATIVE', 'E3', 'A', 'REGISTRY', now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.asset_clues (id, tenant_id, case_id, linked_subject_id, clue_type, title, verification_status, evidence_level, score_code, source_type, amount, discovered_at, created_at, updated_at)
VALUES
  ('CLUE-004', 'T-DEMO-001', 'CASE-DEMO-003', 'SUB-006', 'VEHICLE', '沪A12345 宝马X5', 'PENDING', 'E2', 'B', 'SYSTEM', 450000.00, '2026-03-05T11:00:00+08:00', now(), now()),
  ('CLUE-005', 'T-DEMO-001', 'CASE-DEMO-003', 'SUB-007', 'ACCOUNT', '建设银行账户', 'PENDING', 'E1', 'C', 'AI_HINT', 85000.00, '2026-03-06T16:00:00+08:00', now(), now()),
  ('CLUE-006', 'T-DEMO-001', 'CASE-DEMO-003', 'SUB-006', 'EQUITY', '某子公司30%股权', 'VERIFIED', 'E3', 'A', 'REGISTRY', 1500000.00, '2026-02-28T09:30:00+08:00', now(), now())
ON CONFLICT (id) DO NOTHING;

-- ============================================================
-- Case 5: T-OTHER-001 — 某物流公司合同纠纷执行案 (IN_EXECUTION)
-- ============================================================
INSERT INTO tenant_app.cases (id, tenant_id, case_no, case_title, stage_code, case_type, principal_amount, owner_user_id, client_visible, risk_level, client_name, manager_lawyer_id, filing_court, status, created_at, updated_at)
VALUES ('CASE-OTHER-002', 'T-OTHER-001', '(2026)粤0305执321号', '某物流公司合同纠纷执行案', 'IN_EXECUTION', 'EXECUTION', 890000.00, 'U-2001', true, 'NORMAL', '杭州某物流科技有限公司', 'U-2001', '深圳市宝安区人民法院', 'ACTIVE', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.subjects (id, tenant_id, subject_kind, name, risk_level, source_type, status, created_at, updated_at)
VALUES ('SUB-008', 'T-OTHER-001', '企业', '某快递物流公司', 'NORMAL', 'MANUAL', 'ACTIVE', now(), now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.asset_clues (id, tenant_id, case_id, linked_subject_id, clue_type, title, verification_status, evidence_level, score_code, source_type, amount, discovered_at, created_at, updated_at)
VALUES
  ('CLUE-007', 'T-OTHER-001', 'CASE-OTHER-002', 'SUB-008', 'ACCOUNT', '交通银行对公账户', 'VERIFIED', 'E2', 'A', 'DOC', 230000.00, '2026-03-02T10:00:00+08:00', now(), now()),
  ('CLUE-008', 'T-OTHER-001', 'CASE-OTHER-002', 'SUB-008', 'VEHICLE', '粤B67890 货车', 'PENDING', 'E1', 'B', 'MANUAL', 180000.00, '2026-03-04T14:00:00+08:00', now(), now())
ON CONFLICT (id) DO NOTHING;

