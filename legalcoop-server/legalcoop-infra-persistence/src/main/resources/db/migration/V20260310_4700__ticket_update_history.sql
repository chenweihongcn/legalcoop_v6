-- V20260310_4700: Ticket update history — minimal follow-up tracking

CREATE TABLE IF NOT EXISTS platform_app.support_ticket_updates (
    update_id           VARCHAR(64) PRIMARY KEY,
    ticket_id           VARCHAR(64) NOT NULL REFERENCES platform_app.support_tickets(ticket_id),
    action_type         VARCHAR(30) NOT NULL,
    previous_status     VARCHAR(20),
    current_status      VARCHAR(20),
    previous_assignee_id VARCHAR(64),
    current_assignee_id VARCHAR(64),
    note                TEXT,
    operator_id         VARCHAR(64) NOT NULL,
    created_at          TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_ticket_updates_ticket ON platform_app.support_ticket_updates(ticket_id);
CREATE INDEX idx_ticket_updates_created ON platform_app.support_ticket_updates(created_at);

-- Seed update records covering 2 tickets
INSERT INTO platform_app.support_ticket_updates
    (update_id, ticket_id, action_type, previous_status, current_status, previous_assignee_id, current_assignee_id, note, operator_id, created_at)
    VALUES ('UPD-001', 'TKT-002', 'STATUS_CHANGED', 'OPEN', 'IN_PROGRESS', NULL, NULL, 'Started working on onboarding request', 'P-ADMIN-001', '2026-03-09 15:00:00')
    ON CONFLICT DO NOTHING;

INSERT INTO platform_app.support_ticket_updates
    (update_id, ticket_id, action_type, previous_status, current_status, previous_assignee_id, current_assignee_id, note, operator_id, created_at)
    VALUES ('UPD-002', 'TKT-002', 'ASSIGNEE_CHANGED', NULL, NULL, NULL, 'P-SUPPORT-001', 'Assigning to platform support', 'P-ADMIN-001', '2026-03-09 16:00:00')
    ON CONFLICT DO NOTHING;

INSERT INTO platform_app.support_ticket_updates
    (update_id, ticket_id, action_type, previous_status, current_status, previous_assignee_id, current_assignee_id, note, operator_id, created_at)
    VALUES ('UPD-003', 'TKT-002', 'NOTE_ADDED', NULL, NULL, NULL, NULL, 'Sent onboarding guide to tenant contact', 'P-SUPPORT-001', '2026-03-10 08:30:00')
    ON CONFLICT DO NOTHING;

INSERT INTO platform_app.support_ticket_updates
    (update_id, ticket_id, action_type, previous_status, current_status, previous_assignee_id, current_assignee_id, note, operator_id, created_at)
    VALUES ('UPD-004', 'TKT-003', 'STATUS_CHANGED', 'OPEN', 'IN_PROGRESS', NULL, NULL, 'Checking storage usage', 'P-ADMIN-001', '2026-03-09 10:00:00')
    ON CONFLICT DO NOTHING;

INSERT INTO platform_app.support_ticket_updates
    (update_id, ticket_id, action_type, previous_status, current_status, previous_assignee_id, current_assignee_id, note, operator_id, created_at)
    VALUES ('UPD-005', 'TKT-003', 'STATUS_CHANGED', 'IN_PROGRESS', 'RESOLVED', NULL, NULL, 'Cleared old files and expanded quota', 'P-ADMIN-001', '2026-03-10 16:00:00')
    ON CONFLICT DO NOTHING;
