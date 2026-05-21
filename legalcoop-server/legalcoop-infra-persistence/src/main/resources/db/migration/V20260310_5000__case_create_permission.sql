-- V20260310_5000: Case create permission — seed case.create for case_operator roles

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code) VALUES
-- T-DEMO-001 case_operator
('RP-D-CC-1', 'ROLE-DEMO-OPS', 'case.create'),
-- T-OTHER-001 case_operator
('RP-O-CC-1', 'ROLE-OTHER-OPS', 'case.create')
ON CONFLICT DO NOTHING;
-- restricted_viewer intentionally excluded
