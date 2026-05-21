-- V20260310_4600: Platform support tickets — minimal closed loop

-- ── 1. Tickets table ──
CREATE TABLE IF NOT EXISTS platform_app.support_tickets (
    ticket_id       VARCHAR(64) PRIMARY KEY,
    tenant_id       VARCHAR(64) NOT NULL,
    title           VARCHAR(256) NOT NULL,
    category        VARCHAR(30) NOT NULL DEFAULT 'ISSUE',
    content         TEXT,
    status          VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    priority        VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
    assignee_id     VARCHAR(64),
    latest_note     TEXT,
    created_by      VARCHAR(64) NOT NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_tickets_tenant ON platform_app.support_tickets(tenant_id);
CREATE INDEX idx_tickets_status ON platform_app.support_tickets(status);
CREATE INDEX idx_tickets_assignee ON platform_app.support_tickets(assignee_id);

-- Seed tickets (separate inserts to avoid multi-row parse issues)
INSERT INTO platform_app.support_tickets
    (ticket_id, tenant_id, title, category, content, status, priority, assignee_id, created_by, created_at, updated_at)
    VALUES ('TKT-001', 'T-DEMO-001', 'Login failure reported', 'ISSUE', 'User cannot login with credentials', 'OPEN', 'HIGH', NULL, 'P-ADMIN-001', '2026-03-10 10:00:00', '2026-03-10 10:00:00')
    ON CONFLICT DO NOTHING;

INSERT INTO platform_app.support_tickets
    (ticket_id, tenant_id, title, category, content, status, priority, assignee_id, created_by, created_at, updated_at)
    VALUES ('TKT-002', 'T-DEMO-001', 'Onboarding guidance request', 'ONBOARDING', 'Tenant needs help with bulk case import', 'IN_PROGRESS', 'NORMAL', 'P-SUPPORT-001', 'P-ADMIN-001', '2026-03-09 14:00:00', '2026-03-10 08:30:00')
    ON CONFLICT DO NOTHING;

INSERT INTO platform_app.support_tickets
    (ticket_id, tenant_id, title, category, content, status, priority, assignee_id, created_by, created_at, updated_at)
    VALUES ('TKT-003', 'T-OTHER-001', 'Storage quota nearly full', 'ACCOUNT', 'Tenant storage at 90 percent capacity', 'RESOLVED', 'LOW', 'P-ADMIN-001', 'P-ADMIN-001', '2026-03-08 09:00:00', '2026-03-10 16:00:00')
    ON CONFLICT DO NOTHING;

-- ── 3. Permissions ──
INSERT INTO platform_app.platform_role_permissions (id, role_id, permission_code) VALUES
('PRP-PA-14', 'ROLE-PA', 'platform.ticket.view'),
('PRP-PA-15', 'ROLE-PA', 'platform.ticket.create'),
('PRP-PA-16', 'ROLE-PA', 'platform.ticket.update'),
('PRP-PS-11', 'ROLE-PS', 'platform.ticket.view'),
('PRP-PS-12', 'ROLE-PS', 'platform.ticket.create'),
('PRP-PS-13', 'ROLE-PS', 'platform.ticket.update')
ON CONFLICT DO NOTHING;
