-- V20260310_2600: Seed documents + RBAC permissions

-- Documents for CASE-DEMO-001
INSERT INTO tenant_app.documents (id, tenant_id, case_id, title, document_type, status, related_subject_id, related_clue_id, file_id, summary, created_by, created_at, updated_at)
VALUES
  ('DOC-001', 'T-DEMO-001', 'CASE-DEMO-001', '执行申请书', 'APPLICATION', 'FINALIZED', 'SUB-001', NULL, 'FILE-001', '向法院提交的强制执行申请书', 'U-1001', now() - interval '5 days', now() - interval '2 days'),
  ('DOC-002', 'T-DEMO-001', 'CASE-DEMO-001', '财产调查报告', 'INVESTIGATION_REPORT', 'DRAFT', 'SUB-001', 'CLUE-001', NULL, '被执行人张三财产调查初稿', 'U-1001', now() - interval '1 day', now()),
  ('DOC-003', 'T-DEMO-001', 'CASE-DEMO-002', '协助执行通知书', 'COURT_ORDER', 'REVIEWING', NULL, NULL, NULL, '协助冻结银行账户', 'U-1001', now() - interval '3 days', now() - interval '1 day')
ON CONFLICT (id) DO NOTHING;

-- Document for T-OTHER-001
INSERT INTO tenant_app.documents (id, tenant_id, case_id, title, document_type, status, related_subject_id, file_id, summary, created_by, created_at, updated_at)
VALUES
  ('DOC-004', 'T-OTHER-001', 'CASE-OTHER-001', '起诉状', 'COMPLAINT', 'FINALIZED', NULL, 'FILE-003', '民事起诉状', 'U-2001', now() - interval '4 days', now())
ON CONFLICT (id) DO NOTHING;

-- Add document permissions to RBAC roles
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES
  ('RP-D30', 'ROLE-DEMO-OPS', 'document.view'),
  ('RP-D31', 'ROLE-DEMO-OPS', 'document.create'),
  ('RP-D32', 'ROLE-DEMO-OPS', 'document.update'),
  ('RP-D33', 'ROLE-DEMO-VIEW', 'document.view'),
  ('RP-O30', 'ROLE-OTHER-OPS', 'document.view'),
  ('RP-O31', 'ROLE-OTHER-OPS', 'document.create'),
  ('RP-O32', 'ROLE-OTHER-OPS', 'document.update')
ON CONFLICT (id) DO NOTHING;
