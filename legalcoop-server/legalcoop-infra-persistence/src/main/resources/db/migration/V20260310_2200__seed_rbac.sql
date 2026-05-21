-- V20260310_2200: Seed RBAC — 2 roles × 2 tenants + user assignments
-- Per docs/13-permission-matrix.md §8.1, using recommended permission codes

-- ========== T-DEMO-001 roles ==========

-- case_operator: full case work permissions
INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name) VALUES
  ('ROLE-DEMO-OPS', 'T-DEMO-001', 'case_operator', '案件经办人')
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES
  ('RP-D01', 'ROLE-DEMO-OPS', 'case.view'),
  ('RP-D02', 'ROLE-DEMO-OPS', 'case.detail.view'),
  ('RP-D03', 'ROLE-DEMO-OPS', 'graph.view'),
  ('RP-D04', 'ROLE-DEMO-OPS', 'graph.expand'),
  ('RP-D05', 'ROLE-DEMO-OPS', 'clue.view'),
  ('RP-D06', 'ROLE-DEMO-OPS', 'clue.create'),
  ('RP-D07', 'ROLE-DEMO-OPS', 'clue.update'),
  ('RP-D08', 'ROLE-DEMO-OPS', 'track.view'),
  ('RP-D09', 'ROLE-DEMO-OPS', 'track.create')
ON CONFLICT (id) DO NOTHING;

-- restricted_viewer: read-only
INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name) VALUES
  ('ROLE-DEMO-VIEW', 'T-DEMO-001', 'restricted_viewer', '受限查看者')
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES
  ('RP-D10', 'ROLE-DEMO-VIEW', 'case.view'),
  ('RP-D11', 'ROLE-DEMO-VIEW', 'case.detail.view'),
  ('RP-D12', 'ROLE-DEMO-VIEW', 'graph.view'),
  ('RP-D13', 'ROLE-DEMO-VIEW', 'clue.view'),
  ('RP-D14', 'ROLE-DEMO-VIEW', 'track.view')
ON CONFLICT (id) DO NOTHING;

-- Assign users
INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id) VALUES
  ('UR-D01', 'T-DEMO-001', 'U-1001', 'ROLE-DEMO-OPS'),
  ('UR-D02', 'T-DEMO-001', 'U-1002', 'ROLE-DEMO-VIEW')
ON CONFLICT (id) DO NOTHING;

-- ========== T-OTHER-001 roles ==========

INSERT INTO tenant_app.roles (id, tenant_id, role_code, role_name) VALUES
  ('ROLE-OTHER-OPS', 'T-OTHER-001', 'case_operator', '案件经办人')
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES
  ('RP-O01', 'ROLE-OTHER-OPS', 'case.view'),
  ('RP-O02', 'ROLE-OTHER-OPS', 'case.detail.view'),
  ('RP-O03', 'ROLE-OTHER-OPS', 'graph.view'),
  ('RP-O04', 'ROLE-OTHER-OPS', 'graph.expand'),
  ('RP-O05', 'ROLE-OTHER-OPS', 'clue.view'),
  ('RP-O06', 'ROLE-OTHER-OPS', 'clue.create'),
  ('RP-O07', 'ROLE-OTHER-OPS', 'clue.update'),
  ('RP-O08', 'ROLE-OTHER-OPS', 'track.view'),
  ('RP-O09', 'ROLE-OTHER-OPS', 'track.create')
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.user_roles (id, tenant_id, user_id, role_id) VALUES
  ('UR-O01', 'T-OTHER-001', 'U-2001', 'ROLE-OTHER-OPS')
ON CONFLICT (id) DO NOTHING;
