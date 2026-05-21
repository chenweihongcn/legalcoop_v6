-- V20260310_3400: Seed retrospective + RBAC

-- Seed retrospective for CASE-DEMO-002 (so it can pass archive readiness)
INSERT INTO tenant_app.case_retrospectives (id, tenant_id, case_id, outcome, lessons_learned, next_actions, updated_by, created_at, updated_at)
VALUES
  ('RETRO-001', 'T-DEMO-001', 'CASE-DEMO-002', '案件顺利执行完毕，被执行人主动履行', '1. 尽早冻结银行账户效果显著\n2. 与法院沟通要提前准备材料清单', '定期回访申请人确认到账', 'U-1001', now() - interval '5 days', now() - interval '5 days')
ON CONFLICT (id) DO NOTHING;

-- Archive/retrospective RBAC
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES
  ('RP-D80', 'ROLE-DEMO-OPS', 'archive.view'),
  ('RP-D81', 'ROLE-DEMO-OPS', 'archive.finalize'),
  ('RP-D82', 'ROLE-DEMO-OPS', 'retrospective.view'),
  ('RP-D83', 'ROLE-DEMO-OPS', 'retrospective.edit'),
  ('RP-D84', 'ROLE-DEMO-VIEW', 'archive.view'),
  ('RP-D85', 'ROLE-DEMO-VIEW', 'retrospective.view'),
  ('RP-O80', 'ROLE-OTHER-OPS', 'archive.view'),
  ('RP-O81', 'ROLE-OTHER-OPS', 'archive.finalize'),
  ('RP-O82', 'ROLE-OTHER-OPS', 'retrospective.view'),
  ('RP-O83', 'ROLE-OTHER-OPS', 'retrospective.edit')
ON CONFLICT (id) DO NOTHING;
