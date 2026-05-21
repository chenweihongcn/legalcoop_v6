-- V20260310_2700: Timeline RBAC permissions + seed timeline-visible audit events

-- Add timeline.view / timeline.view_sensitive permissions
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES
  ('RP-D40', 'ROLE-DEMO-OPS', 'timeline.view'),
  ('RP-D41', 'ROLE-DEMO-OPS', 'timeline.view_sensitive'),
  ('RP-D42', 'ROLE-DEMO-VIEW', 'timeline.view'),
  ('RP-O40', 'ROLE-OTHER-OPS', 'timeline.view'),
  ('RP-O41', 'ROLE-OTHER-OPS', 'timeline.view_sensitive')
ON CONFLICT (id) DO NOTHING;

-- Seed meaningful audit events for timeline display
-- CASE-DEMO-001 events
INSERT INTO tenant_app.audit_events (id, tenant_id, actor_user_id, actor_role_code, action_code, target_type, target_id, result_code, reason, request_id, extra_json, created_at)
VALUES
  ('AE-TL-001', 'T-DEMO-001', 'U-1001', 'case_operator', 'CASE_CREATED', 'CASE', 'CASE-DEMO-001', 'SUCCESS', '新建案件', 'REQ-SEED-1', '{"caseTitle":"张三执行案","caseNo":"(2026)川0100执1234号"}', now() - interval '30 days'),
  ('AE-TL-002', 'T-DEMO-001', 'U-1001', 'case_operator', 'GRAPH_VIEW', 'CASE', 'CASE-DEMO-001', 'SUCCESS', '查看穿透图谱', 'REQ-SEED-2', '{"mode":"full","depth":2}', now() - interval '25 days'),
  ('AE-TL-003', 'T-DEMO-001', 'U-1001', 'case_operator', 'CLUE_CREATED', 'CLUE', 'CLUE-001', 'SUCCESS', '发现银行存款线索', 'REQ-SEED-3', '{"clueType":"DEPOSIT","amount":500000,"caseId":"CASE-DEMO-001"}', now() - interval '20 days'),
  ('AE-TL-004', 'T-DEMO-001', 'U-1001', 'case_operator', 'CLUE_UPDATED', 'CLUE', 'CLUE-002', 'SUCCESS', '更新不动产线索状态', 'REQ-SEED-4', '{"status":"VERIFIED","caseId":"CASE-DEMO-001"}', now() - interval '18 days'),
  ('AE-TL-005', 'T-DEMO-001', 'U-1001', 'case_operator', 'TRACK_CREATED', 'TRACK', 'TRK-001', 'SUCCESS', '实地调查银行存款', 'REQ-SEED-5', '{"trackType":"FIELD_VISIT","caseId":"CASE-DEMO-001","clueId":"CLUE-001"}', now() - interval '15 days'),
  ('AE-TL-006', 'T-DEMO-001', 'U-1001', 'case_operator', 'EVIDENCE_CREATE', 'EVIDENCE', 'EV-001', 'SUCCESS', '上传借款合同原件', 'REQ-SEED-6', '{"title":"借款合同原件","evidenceType":"CONTRACT","caseId":"CASE-DEMO-001"}', now() - interval '12 days'),
  ('AE-TL-007', 'T-DEMO-001', 'U-1001', 'case_operator', 'DOCUMENT_CREATE', 'DOCUMENT', 'DOC-001', 'SUCCESS', '起草执行申请书', 'REQ-SEED-7', '{"title":"执行申请书","documentType":"APPLICATION","caseId":"CASE-DEMO-001"}', now() - interval '10 days'),
  ('AE-TL-008', 'T-DEMO-001', 'U-1001', 'case_operator', 'DOCUMENT_STATUS_UPDATE', 'DOCUMENT', 'DOC-001', 'SUCCESS', '执行申请书定稿', 'REQ-SEED-8', '{"from":"DRAFT","to":"FINALIZED","caseId":"CASE-DEMO-001"}', now() - interval '8 days'),
  ('AE-TL-009', 'T-DEMO-001', 'U-1001', 'case_operator', 'EVIDENCE_CREATE', 'EVIDENCE', 'EV-002', 'SUCCESS', '上传银行流水(敏感)', 'REQ-SEED-9', '{"title":"银行流水","evidenceType":"BANK_RECORD","caseId":"CASE-DEMO-001","sensitive":true}', now() - interval '5 days')
ON CONFLICT (id) DO NOTHING;

-- CASE-DEMO-002 events (at least 2 events)
INSERT INTO tenant_app.audit_events (id, tenant_id, actor_user_id, actor_role_code, action_code, target_type, target_id, result_code, reason, request_id, extra_json, created_at)
VALUES
  ('AE-TL-010', 'T-DEMO-001', 'U-1001', 'case_operator', 'CASE_CREATED', 'CASE', 'CASE-DEMO-002', 'SUCCESS', '新建案件', 'REQ-SEED-10', '{"caseTitle":"李四执行案"}', now() - interval '28 days'),
  ('AE-TL-011', 'T-DEMO-001', 'U-1001', 'case_operator', 'DOCUMENT_CREATE', 'DOCUMENT', 'DOC-003', 'SUCCESS', '协助执行通知书', 'REQ-SEED-11', '{"title":"协助执行通知书","caseId":"CASE-DEMO-002"}', now() - interval '14 days')
ON CONFLICT (id) DO NOTHING;

-- T-OTHER-001 events
INSERT INTO tenant_app.audit_events (id, tenant_id, actor_user_id, actor_role_code, action_code, target_type, target_id, result_code, reason, request_id, extra_json, created_at)
VALUES
  ('AE-TL-012', 'T-OTHER-001', 'U-2001', 'case_operator', 'CASE_CREATED', 'CASE', 'CASE-OTHER-001', 'SUCCESS', '新建案件', 'REQ-SEED-12', '{"caseTitle":"王五执行案"}', now() - interval '20 days')
ON CONFLICT (id) DO NOTHING;
