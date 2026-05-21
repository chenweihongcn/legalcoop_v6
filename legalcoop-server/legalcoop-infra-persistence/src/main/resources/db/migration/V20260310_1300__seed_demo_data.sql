-- =====================================================================
-- V20260310_1300__seed_demo_data.sql
-- Minimal seed data so smoke_test.sh can pass with CASE_ID=CASE-DEMO-001
-- =====================================================================

-- 1. Demo tenant
INSERT INTO platform_app.tenants (id, slug, name, status, plan_code)
VALUES ('T-DEMO-001', 'demo-law-firm', '示例律师事务所', 'ACTIVE', 'STANDARD')
ON CONFLICT (id) DO NOTHING;

-- Temporarily set tenant context for RLS-protected inserts
SET LOCAL app.current_tenant = 'T-DEMO-001';

-- 2. Demo case: CASE-DEMO-001
INSERT INTO tenant_app.cases (id, tenant_id, case_no, case_title, stage_code, case_type, principal_amount, owner_user_id, client_visible)
VALUES ('CASE-DEMO-001', 'T-DEMO-001', '(2026)沪0101执123号', '张三与某科技公司执行案', 'CONTROL', 'CIVIL_EXECUTION', 1250000.00, 'U-1001', true)
ON CONFLICT (id) DO NOTHING;

-- 3. Demo subjects
INSERT INTO tenant_app.subjects (id, tenant_id, subject_kind, name, normalized_name, risk_level, source_type, status) VALUES
('SUB-001', 'T-DEMO-001', 'NATURAL_PERSON', '张三', '张三', 'HIGH', 'MANUAL', 'ACTIVE'),
('SUB-002', 'T-DEMO-001', 'ENTERPRISE', '某科技有限公司', '某科技有限公司', 'MEDIUM', 'MANUAL', 'ACTIVE'),
('SUB-003', 'T-DEMO-001', 'NATURAL_PERSON', '李四', '李四', 'LOW', 'REGISTRY', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- 4. Demo subject relations (graph edges)
INSERT INTO tenant_app.subject_relations (id, tenant_id, case_id, source_subject_id, target_subject_id, relation_type, strength_code, score_code, source_type) VALUES
('REL-001', 'T-DEMO-001', 'CASE-DEMO-001', 'SUB-001', 'SUB-002', 'LEGAL_REPRESENTATIVE', 'E1', 'A', 'REGISTRY'),
('REL-002', 'T-DEMO-001', 'CASE-DEMO-001', 'SUB-002', 'SUB-003', 'SHAREHOLDER', 'E2', 'B', 'REGISTRY')
ON CONFLICT (id) DO NOTHING;

-- 5. Demo asset clues
INSERT INTO tenant_app.asset_clues (id, tenant_id, case_id, linked_subject_id, clue_type, title, detail_json, verification_status, evidence_level, score_code, source_type) VALUES
('CLUE-001', 'T-DEMO-001', 'CASE-DEMO-001', 'SUB-001', 'BANK_ACCOUNT', '招商银行尾号1234账户', '{"bankName":"招商银行","accountHint":"尾号1234"}', 'PENDING', 'E2', 'B', 'MANUAL'),
('CLUE-002', 'T-DEMO-001', 'CASE-DEMO-001', 'SUB-002', 'REAL_ESTATE', '浦东新区某处房产', '{"address":"浦东新区XX路XX号","area":"120sqm"}', 'VERIFIED', 'E1', 'A', 'DOC')
ON CONFLICT (id) DO NOTHING;

-- 6. Demo file
INSERT INTO tenant_app.files (id, tenant_id, case_id, object_key, original_name, content_type, file_size, storage_provider, linked_entity_type, linked_entity_id) VALUES
('FILE-001', 'T-DEMO-001', 'CASE-DEMO-001', 'tenants/T-DEMO-001/cases/CASE-DEMO-001/docs/complaint.pdf', '起诉书.pdf', 'application/pdf', 102400, 'S3', 'CASE', 'CASE-DEMO-001')
ON CONFLICT (id) DO NOTHING;
