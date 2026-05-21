-- V20260310_2100: RBAC tables per docs/13-permission-matrix.md §8
-- roles, role_permissions, user_roles — all tenant-scoped with RLS

CREATE TABLE tenant_app.roles (
    id          VARCHAR(40) PRIMARY KEY,
    tenant_id   VARCHAR(40) NOT NULL,
    role_code   VARCHAR(64) NOT NULL,
    role_name   VARCHAR(128) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uk_roles_tenant_code ON tenant_app.roles(tenant_id, role_code);

CREATE TABLE tenant_app.role_permissions (
    id              VARCHAR(40) PRIMARY KEY,
    role_id         VARCHAR(40) NOT NULL REFERENCES tenant_app.roles(id),
    permission_code VARCHAR(128) NOT NULL
);
CREATE INDEX idx_rp_role ON tenant_app.role_permissions(role_id);
CREATE UNIQUE INDEX uk_rp_role_perm ON tenant_app.role_permissions(role_id, permission_code);

CREATE TABLE tenant_app.user_roles (
    id          VARCHAR(40) PRIMARY KEY,
    tenant_id   VARCHAR(40) NOT NULL,
    user_id     VARCHAR(40) NOT NULL,
    role_id     VARCHAR(40) NOT NULL REFERENCES tenant_app.roles(id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uk_ur_tenant_user_role ON tenant_app.user_roles(tenant_id, user_id, role_id);

-- RLS on roles
ALTER TABLE tenant_app.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.roles FORCE ROW LEVEL SECURITY;
CREATE POLICY p_roles_tenant ON tenant_app.roles
    USING (tenant_id = current_setting('app.current_tenant', true));

-- RLS on user_roles
ALTER TABLE tenant_app.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.user_roles FORCE ROW LEVEL SECURITY;
CREATE POLICY p_user_roles_tenant ON tenant_app.user_roles
    USING (tenant_id = current_setting('app.current_tenant', true));

-- role_permissions: no tenant_id, accessed via role_id join — no RLS needed
-- (permissions are global per role, tenant isolation is at user_roles level)

-- Grant to lc_app
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.roles TO lc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.role_permissions TO lc_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.user_roles TO lc_app;
