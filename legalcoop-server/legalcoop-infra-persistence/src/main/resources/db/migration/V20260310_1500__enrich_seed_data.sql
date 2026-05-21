-- =====================================================================
-- V20260310_1500__enrich_seed_data.sql
-- Richer seed data for graph module enhancement:
--   - case_events (EVENT nodes)
--   - second tenant for cross-tenant testing
--   - more subjects / relations / clues for deeper graph traversal
-- =====================================================================

SET LOCAL app.current_tenant = 'T-DEMO-001';

-- Case events (EVENT nodes in graph)
INSERT INTO tenant_app.case_events (id, tenant_id, case_id, event_code, related_subject_id, related_asset_id, title, status, happened_at, payload_json, created_by) VALUES
('EVT-001', 'T-DEMO-001', 'CASE-DEMO-001', 'EVT_CLUE_ADDED',       'SUB-001', NULL,      '新增银行账户线索', 'DONE', '2026-02-15T10:00:00+08:00', '{"clueId":"CLUE-001","clueType":"BANK_ACCOUNT"}', 'U-1001'),
('EVT-002', 'T-DEMO-001', 'CASE-DEMO-001', 'EVT_CLUE_VERIFIED',     'SUB-002', NULL,      '房产线索核验为真', 'DONE', '2026-02-20T14:30:00+08:00', '{"clueId":"CLUE-002","result":"TRUE"}', 'U-1001'),
('EVT-003', 'T-DEMO-001', 'CASE-DEMO-001', 'EVT_CONTROL_REQUESTED', 'SUB-001', 'CLUE-001','申请冻结银行账户', 'DONE', '2026-03-01T09:00:00+08:00', '{"measureType":"FREEZE","target":"招商银行尾号1234"}', 'U-1001'),
('EVT-004', 'T-DEMO-001', 'CASE-DEMO-001', 'EVT_MEASURE_ACTIVE',    NULL,      'CLUE-002','房产查封生效',     'DONE', '2026-03-05T16:00:00+08:00', '{"measureType":"SEAL","documentRef":"FILE-001"}', 'U-1001')
ON CONFLICT (id) DO NOTHING;

-- Additional subjects for deeper graph (2-hop from SUB-001)
INSERT INTO tenant_app.subjects (id, tenant_id, subject_kind, name, normalized_name, risk_level, source_type, status) VALUES
('SUB-004', 'T-DEMO-001', 'ENTERPRISE', '某投资合伙企业', '某投资合伙企业', 'MEDIUM', 'REGISTRY', 'ACTIVE'),
('SUB-005', 'T-DEMO-001', 'NATURAL_PERSON', '王五', '王五', 'LOW', 'AI_HINT', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- Additional relations for 2-hop traversal
INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, score_code, source_type) VALUES
('REL-003', 'T-DEMO-001', 'CASE-DEMO-001', 'SUB-003', 'SUB-004', 'SHAREHOLDER', 'E1', 'A', 'REGISTRY'),
('REL-004', 'T-DEMO-001', 'CASE-DEMO-001', 'SUB-004', 'SUB-005', 'LEGAL_REPRESENTATIVE', 'E3', 'C', 'AI_HINT')
ON CONFLICT (id) DO NOTHING;

-- Additional clue linked to SUB-003
INSERT INTO tenant_app.asset_clues (id, tenant_id, case_id, linked_subject_id, clue_type, title, detail_json, verification_status, evidence_level, score_code, source_type) VALUES
('CLUE-003', 'T-DEMO-001', 'CASE-DEMO-001', 'SUB-003', 'VEHICLE', '沪A·12345 宝马X5', '{"plate":"沪A12345","brand":"BMW","model":"X5"}', 'PENDING', 'E2', 'B', 'REGISTRY')
ON CONFLICT (id) DO NOTHING;

-- ===== Second tenant for cross-tenant isolation tests =====
INSERT INTO platform_app.tenants (id, slug, name, status, plan_code)
VALUES ('T-OTHER-001', 'other-law-firm', '其他律师事务所', 'ACTIVE', 'STANDARD')
ON CONFLICT (id) DO NOTHING;

SET LOCAL app.current_tenant = 'T-OTHER-001';

INSERT INTO tenant_app.cases (id, tenant_id, case_no, case_title, stage_code, case_type, principal_amount, owner_user_id, client_visible)
VALUES ('CASE-OTHER-001', 'T-OTHER-001', '(2026)京0102执456号', '隔离测试案件', 'FILING', 'CIVIL_EXECUTION', 500000.00, 'U-2001', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.subjects (id, tenant_id, subject_kind, name, normalized_name, risk_level, source_type, status) VALUES
('SUB-X01', 'T-OTHER-001', 'NATURAL_PERSON', '赵六', '赵六', 'LOW', 'MANUAL', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;
