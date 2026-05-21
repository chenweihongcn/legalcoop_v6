-- V20260310_3000: Audit tab RBAC permissions

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES
  ('RP-D60', 'ROLE-DEMO-OPS', 'audit.view'),
  ('RP-D61', 'ROLE-DEMO-OPS', 'audit.view_sensitive'),
  ('RP-O60', 'ROLE-OTHER-OPS', 'audit.view'),
  ('RP-O61', 'ROLE-OTHER-OPS', 'audit.view_sensitive')
ON CONFLICT (id) DO NOTHING;
-- Note: ROLE-DEMO-VIEW (restricted_viewer) intentionally NOT granted audit.view → 403
