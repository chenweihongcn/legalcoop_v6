-- V20260310_2900: Seed tasks + RBAC permissions

-- 5 tasks for CASE-DEMO-001 (2 overdue)
INSERT INTO tenant_app.case_tasks (id, tenant_id, case_id, title, task_type, status, priority, assignee_id, assignee_name, due_at, related_type, related_id, note, created_by, created_at, updated_at)
VALUES
  ('TASK-001', 'T-DEMO-001', 'CASE-DEMO-001', '核实被执行人银行账户', 'INVESTIGATION', 'PENDING', 'HIGH', 'U-1001', '操作员A', now() - interval '3 days', 'CLUE', 'CLUE-001', '需联系开户行核实余额', 'U-1001', now() - interval '10 days', now() - interval '5 days'),
  ('TASK-002', 'T-DEMO-001', 'CASE-DEMO-001', '整理不动产查封材料', 'DOCUMENT_PREP', 'IN_PROGRESS', 'NORMAL', 'U-1001', '操作员A', now() - interval '1 day', 'DOCUMENT', 'DOC-001', '准备查封裁定书及附属材料', 'U-1001', now() - interval '8 days', now() - interval '2 days'),
  ('TASK-003', 'T-DEMO-001', 'CASE-DEMO-001', '提交执行申请书至法院', 'FILING', 'PENDING', 'HIGH', 'U-1001', '操作员A', now() + interval '3 days', 'DOCUMENT', 'DOC-001', '已定稿，待递交', 'U-1001', now() - interval '5 days', now()),
  ('TASK-004', 'T-DEMO-001', 'CASE-DEMO-001', '联系评估机构', 'COORDINATION', 'DONE', 'LOW', 'U-1001', '操作员A', now() + interval '7 days', NULL, NULL, '已完成机构对接', 'U-1001', now() - interval '15 days', now() - interval '3 days'),
  ('TASK-005', 'T-DEMO-001', 'CASE-DEMO-001', '证据材料归档整理', 'ARCHIVE', 'PENDING', 'NORMAL', 'U-1001', '操作员A', now() + interval '10 days', 'EVIDENCE', 'EV-001', NULL, 'U-1001', now() - interval '2 days', now())
ON CONFLICT (id) DO NOTHING;

-- Task for CASE-DEMO-002
INSERT INTO tenant_app.case_tasks (id, tenant_id, case_id, title, task_type, status, priority, assignee_id, assignee_name, due_at, created_by, created_at, updated_at)
VALUES
  ('TASK-006', 'T-DEMO-001', 'CASE-DEMO-002', '送达协助执行通知', 'SERVICE', 'PENDING', 'HIGH', 'U-1001', '操作员A', now() + interval '2 days', 'U-1001', now() - interval '3 days', now())
ON CONFLICT (id) DO NOTHING;

-- Task/alert RBAC permissions
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES
  ('RP-D50', 'ROLE-DEMO-OPS', 'task.view'),
  ('RP-D51', 'ROLE-DEMO-OPS', 'task.create'),
  ('RP-D52', 'ROLE-DEMO-OPS', 'task.update'),
  ('RP-D53', 'ROLE-DEMO-OPS', 'alert.view'),
  ('RP-D54', 'ROLE-DEMO-VIEW', 'task.view'),
  ('RP-D55', 'ROLE-DEMO-VIEW', 'alert.view'),
  ('RP-O50', 'ROLE-OTHER-OPS', 'task.view'),
  ('RP-O51', 'ROLE-OTHER-OPS', 'task.create'),
  ('RP-O52', 'ROLE-OTHER-OPS', 'task.update'),
  ('RP-O53', 'ROLE-OTHER-OPS', 'alert.view')
ON CONFLICT (id) DO NOTHING;
