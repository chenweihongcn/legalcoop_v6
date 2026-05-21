-- V20260310_5500: Case collaboration notes + court contacts + RLS + permissions + seed

-- 1. Create collaboration_notes table
CREATE TABLE IF NOT EXISTS tenant_app.case_collaboration_notes (
  id          VARCHAR(64) PRIMARY KEY,
  tenant_id   VARCHAR(64) NOT NULL REFERENCES tenant_app.tenants(tenant_id),
  case_id     VARCHAR(64) NOT NULL,
  note_type   VARCHAR(32) NOT NULL,
  content     TEXT NOT NULL,
  next_action TEXT,
  next_action_due_at TIMESTAMPTZ,
  created_by  VARCHAR(64) NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Create court_contacts table
CREATE TABLE IF NOT EXISTS tenant_app.case_court_contacts (
  id              VARCHAR(64) PRIMARY KEY,
  tenant_id       VARCHAR(64) NOT NULL REFERENCES tenant_app.tenants(tenant_id),
  case_id         VARCHAR(64) NOT NULL,
  court_name      VARCHAR(200) NOT NULL,
  judge_name      VARCHAR(100) NOT NULL,
  contact_method  VARCHAR(32) NOT NULL,
  summary         TEXT NOT NULL,
  contacted_at    TIMESTAMPTZ NOT NULL,
  created_by      VARCHAR(64) NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Enable RLS
ALTER TABLE tenant_app.case_collaboration_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_court_contacts ENABLE ROW LEVEL SECURITY;

-- RLS policies (same pattern as other tenant_app tables)
CREATE POLICY collab_notes_tenant_policy ON tenant_app.case_collaboration_notes
  USING (
    tenant_id = current_setting('app.current_tenant', true)
    OR current_setting('app.platform_bypass', true) = 'true'
  );

CREATE POLICY court_contacts_tenant_policy ON tenant_app.case_court_contacts
  USING (
    tenant_id = current_setting('app.current_tenant', true)
    OR current_setting('app.platform_bypass', true) = 'true'
  );

-- Grant to app user
GRANT ALL ON tenant_app.case_collaboration_notes TO lc_app;
GRANT ALL ON tenant_app.case_court_contacts TO lc_app;

-- 4. Permissions
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-DA-ccv', 'ROLE-DEMO-ADMIN', 'case.collaboration.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='case.collaboration.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-DA-ccc', 'ROLE-DEMO-ADMIN', 'case.collaboration.create' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='case.collaboration.create');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-DA-cctv', 'ROLE-DEMO-ADMIN', 'case.court_contact.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='case.court_contact.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-DA-cctc', 'ROLE-DEMO-ADMIN', 'case.court_contact.create' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-ADMIN' AND permission_code='case.court_contact.create');

INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-DO-ccv', 'ROLE-DEMO-OPS', 'case.collaboration.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-OPS' AND permission_code='case.collaboration.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-DO-ccc', 'ROLE-DEMO-OPS', 'case.collaboration.create' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-OPS' AND permission_code='case.collaboration.create');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-DO-cctv', 'ROLE-DEMO-OPS', 'case.court_contact.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-OPS' AND permission_code='case.court_contact.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-DO-cctc', 'ROLE-DEMO-OPS', 'case.court_contact.create' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-OPS' AND permission_code='case.court_contact.create');

-- restricted_viewer: view only
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-DV-ccv', 'ROLE-DEMO-VIEW', 'case.collaboration.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-VIEW' AND permission_code='case.collaboration.view');
INSERT INTO tenant_app.role_permissions (id, role_id, permission_code)
SELECT 'RP-DV-cctv', 'ROLE-DEMO-VIEW', 'case.court_contact.view' WHERE NOT EXISTS (SELECT 1 FROM tenant_app.role_permissions WHERE role_id='ROLE-DEMO-VIEW' AND permission_code='case.court_contact.view');

-- 5. Seed data: 2 collaboration notes + 2 court contacts across 2 cases
INSERT INTO tenant_app.case_collaboration_notes (id, tenant_id, case_id, note_type, content, next_action, next_action_due_at, created_by)
SELECT 'CN-001', 'T-DEMO-001', 'CASE-001', 'INTERNAL_SYNC', '内部同步：已与客户确认执行方案，同意先冻结银行账户再查封房产。', '准备冻结申请材料', '2026-03-15 17:00:00+08', 'U-1001'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.case_collaboration_notes WHERE id = 'CN-001');

INSERT INTO tenant_app.case_collaboration_notes (id, tenant_id, case_id, note_type, content, next_action, next_action_due_at, created_by)
SELECT 'CN-002', 'T-DEMO-001', 'CASE-DEMO-002', 'COURT_COMM', '与法院执行局沟通，了解到被执行人有新发现的银行存款线索。', '跟进银行冻结进展', '2026-03-18 10:00:00+08', 'U-1002'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.case_collaboration_notes WHERE id = 'CN-002');

INSERT INTO tenant_app.case_court_contacts (id, tenant_id, case_id, court_name, judge_name, contact_method, summary, contacted_at, created_by)
SELECT 'CC-001', 'T-DEMO-001', 'CASE-DEMO-001', '北京市朝阳区人民法院', '王法官', 'PHONE', '电话确认冻结申请已受理，预计3个工作日出裁定。', '2026-03-10 14:30:00+08', 'U-1001'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.case_court_contacts WHERE id = 'CC-001');

INSERT INTO tenant_app.case_court_contacts (id, tenant_id, case_id, court_name, judge_name, contact_method, summary, contacted_at, created_by)
SELECT 'CC-002', 'T-DEMO-001', 'CASE-DEMO-002', '上海市浦东新区人民法院', '李法官', 'ONSITE', '现场送达执行申请材料，法官确认已立案。', '2026-03-08 09:00:00+08', 'U-1002'
WHERE NOT EXISTS (SELECT 1 FROM tenant_app.case_court_contacts WHERE id = 'CC-002');
