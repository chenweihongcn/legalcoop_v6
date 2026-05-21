-- V20260310_2400: Seed files + evidences
-- 2 complete files + 3 evidences across 2 cases

-- Files
INSERT INTO tenant_app.files (id, tenant_id, case_id, object_key, original_name, content_type, file_size, sha256, storage_provider, sensitivity_level, uploaded_by, uploaded_at, status, biz_type, etag)
VALUES
  ('FILE-001', 'T-DEMO-001', 'CASE-DEMO-001', 'tenants/T-DEMO-001/cases/CASE-DEMO-001/evidences/contract_scan.pdf', '合同扫描件.pdf', 'application/pdf', 2048576, 'abc123sha256', 'S3', 'NORMAL', 'U-1001', now() - interval '3 days', 'COMPLETE', 'EVIDENCE', '"abc123etag"'),
  ('FILE-002', 'T-DEMO-001', 'CASE-DEMO-002', 'tenants/T-DEMO-001/cases/CASE-DEMO-002/evidences/bank_statement.pdf', '银行流水.pdf', 'application/pdf', 1024288, 'def456sha256', 'S3', 'SENSITIVE', 'U-1001', now() - interval '2 days', 'COMPLETE', 'EVIDENCE', '"def456etag"'),
  ('FILE-003', 'T-OTHER-001', 'CASE-OTHER-001', 'tenants/T-OTHER-001/cases/CASE-OTHER-001/evidences/report.docx', '调查报告.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 512144, 'ghi789sha256', 'S3', 'NORMAL', 'U-2001', now() - interval '1 day', 'COMPLETE', 'EVIDENCE', '"ghi789etag"')
ON CONFLICT (id) DO NOTHING;

-- Fix pre-existing files from V1300 that got status=PENDING after V2300 ALTER
UPDATE tenant_app.files SET status='COMPLETE', biz_type='EVIDENCE', etag='"abc123etag"' WHERE id = 'FILE-001' AND status = 'PENDING';

-- Evidences for CASE-DEMO-001
INSERT INTO tenant_app.evidences (id, tenant_id, case_id, title, evidence_type, subject_id, clue_id, file_id, summary, status, sensitivity_level, created_by, created_at, updated_at)
VALUES
  ('EV-001', 'T-DEMO-001', 'CASE-DEMO-001', '借款合同原件', 'CONTRACT', 'SUB-001', NULL, 'FILE-001', '2024年1月签订的借款合同，金额50万元', 'REGISTERED', 'NORMAL', 'U-1001', now() - interval '3 days', now()),
  ('EV-002', 'T-DEMO-001', 'CASE-DEMO-002', '被执行人银行流水', 'BANK_RECORD', 'SUB-002', 'CLUE-002', 'FILE-002', '工商银行2024年1-6月交易流水，涉及多笔大额转账', 'REGISTERED', 'SENSITIVE', 'U-1001', now() - interval '2 days', now())
ON CONFLICT (id) DO NOTHING;

-- Evidence for T-OTHER-001
INSERT INTO tenant_app.evidences (id, tenant_id, case_id, title, evidence_type, subject_id, clue_id, file_id, summary, status, sensitivity_level, created_by, created_at, updated_at)
VALUES
  ('EV-003', 'T-OTHER-001', 'CASE-OTHER-001', '现场调查报告', 'INVESTIGATION_REPORT', NULL, NULL, 'FILE-003', '2026年3月现场走访调查报告', 'REGISTERED', 'NORMAL', 'U-2001', now() - interval '1 day', now())
ON CONFLICT (id) DO NOTHING;

-- Add evidence permissions to RBAC roles
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES
  ('RP-D20', 'ROLE-DEMO-OPS', 'evidence.view'),
  ('RP-D21', 'ROLE-DEMO-OPS', 'evidence.create'),
  ('RP-D22', 'ROLE-DEMO-OPS', 'file.upload'),
  ('RP-D23', 'ROLE-DEMO-OPS', 'file.download'),
  ('RP-D24', 'ROLE-DEMO-VIEW', 'evidence.view'),
  ('RP-D25', 'ROLE-DEMO-VIEW', 'file.download'),
  ('RP-O20', 'ROLE-OTHER-OPS', 'evidence.view'),
  ('RP-O21', 'ROLE-OTHER-OPS', 'evidence.create'),
  ('RP-O22', 'ROLE-OTHER-OPS', 'file.upload'),
  ('RP-O23', 'ROLE-OTHER-OPS', 'file.download')
ON CONFLICT (id) DO NOTHING;
