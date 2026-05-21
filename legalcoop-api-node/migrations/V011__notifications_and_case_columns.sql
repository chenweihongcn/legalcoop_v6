-- V011: Create notifications table + add stage_data/reject_reason/owner_user_id to cases
-- Idempotent SQL — safe to re-run

-- 1. Add columns to cases
ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS stage_data JSONB;

ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS reject_reason TEXT;

ALTER TABLE tenant_app.cases
  ADD COLUMN IF NOT EXISTS owner_user_id VARCHAR(40);

-- 2. Create notifications table
CREATE TABLE IF NOT EXISTS tenant_app.notifications (
  id           VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
  tenant_id    VARCHAR(40) NOT NULL,
  user_id      VARCHAR(40) NOT NULL,
  type         VARCHAR(64) NOT NULL DEFAULT 'SYSTEM',
  title        VARCHAR(255),
  content      TEXT,
  is_read      BOOLEAN NOT NULL DEFAULT FALSE,
  related_id   VARCHAR(40),
  related_type VARCHAR(64),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_tenant_user
  ON tenant_app.notifications(tenant_id, user_id, is_read, created_at DESC);

ALTER TABLE tenant_app.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.notifications FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='tenant_app' AND tablename='notifications'
      AND policyname='p_notifications_tenant_isolation'
  ) THEN
    CREATE POLICY p_notifications_tenant_isolation
      ON tenant_app.notifications
      USING (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
      );
  END IF;
END $$;
