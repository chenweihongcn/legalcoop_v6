#!/usr/bin/env bash
set -euo pipefail

API_ROOT="/opt/legalcoop/legalcoop-api-node"
DB="legalcoop"
TEST_TENANT="T-FXD6DE"

echo "[F1] schema/table compatibility fixes"
sudo -u postgres psql -d "$DB" <<'SQL'
CREATE SCHEMA IF NOT EXISTS tenant_app;
CREATE SCHEMA IF NOT EXISTS platform_app;

CREATE TABLE IF NOT EXISTS tenant_app.tenants (
  tenant_id VARCHAR(64) PRIMARY KEY,
  tenant_name VARCHAR(255),
  status VARCHAR(32) DEFAULT 'ACTIVE',
  plan_code VARCHAR(32) DEFAULT 'FREE',
  seats_limit INTEGER DEFAULT 5,
  storage_quota_mb INTEGER DEFAULT 1024,
  status_reason TEXT,
  updated_by VARCHAR(64),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_app.case_clue (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  case_id VARCHAR(64) NOT NULL,
  clue_type VARCHAR(64) DEFAULT 'OTHER',
  title VARCHAR(255),
  content TEXT,
  source_type VARCHAR(64),
  verification_status VARCHAR(32) DEFAULT 'UNVERIFIED',
  linked_subject_id VARCHAR(64),
  detail_json JSONB,
  status VARCHAR(32) DEFAULT 'ACTIVE',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_case_clue_case ON tenant_app.case_clue(case_id);
CREATE INDEX IF NOT EXISTS idx_case_clue_tenant_case ON tenant_app.case_clue(tenant_id, case_id);

CREATE TABLE IF NOT EXISTS tenant_app.notifications (
  id VARCHAR(40) PRIMARY KEY,
  tenant_id VARCHAR(40) NOT NULL,
  user_id VARCHAR(40) NOT NULL,
  type VARCHAR(64) NOT NULL DEFAULT 'SYSTEM',
  title VARCHAR(255),
  content TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  related_id VARCHAR(40),
  related_type VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_tenant_user ON tenant_app.notifications(tenant_id, user_id, is_read, created_at DESC);

-- Ensure test tenant exists for FK on tenant_app.files -> public.tenants
INSERT INTO public.tenants(id, slug, name)
VALUES ('T-FXD6DE','t-fxd6de','LegalCoop Demo Tenant')
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.tenants(tenant_id, tenant_name, status)
VALUES ('T-FXD6DE','LegalCoop Demo Tenant','ACTIVE')
ON CONFLICT (tenant_id) DO NOTHING;

ALTER TABLE tenant_app.notifications ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='tenant_app' AND tablename='notifications' AND policyname='p_notifications_tenant_isolation'
  ) THEN
    CREATE POLICY p_notifications_tenant_isolation ON tenant_app.notifications
      USING (tenant_id = current_setting('app.current_tenant', true) OR current_setting('app.platform_bypass', true) = 'true');
  END IF;
END $$;

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
GRANT USAGE ON SCHEMA platform_app TO legalcoop;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA tenant_app TO legalcoop;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA platform_app TO legalcoop;
ALTER DEFAULT PRIVILEGES IN SCHEMA tenant_app GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO legalcoop;
ALTER DEFAULT PRIVILEGES IN SCHEMA platform_app GRANT SELECT,INSERT,UPDATE,DELETE ON TABLES TO legalcoop;
SQL

echo "[F2] best-effort replay of key historical migrations"
sudo -u postgres psql -v ON_ERROR_STOP=0 -d "$DB" -f "$API_ROOT/migrations/V011__notifications_and_case_columns.sql" || true
sudo -u postgres psql -v ON_ERROR_STOP=0 -d "$DB" -f "$API_ROOT/migrations/V042__graph_relation_schema_and_dict.sql" || true
sudo -u postgres psql -v ON_ERROR_STOP=0 -d "$DB" -f "$API_ROOT/migrations/V043__case_asset_ledger.sql" || true
sudo -u postgres psql -v ON_ERROR_STOP=0 -d "$DB" -f "$API_ROOT/migrations/V044__case_assets_source_clue_unique.sql" || true

echo "[F3] restart api"
pm2 restart legalcoop-api
sleep 2
pm2 list

echo "[E1] generate JWT for E2E"
TOKEN=$(node -e "const crypto=require('crypto');const secret='lc-prod-k8Z4mW9xR3qF7vB2nJ6pT1yH5cA0eD8s';const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');const now=Math.floor(Date.now()/1000);const h=b64({alg:'HS256',typ:'JWT'});const p=b64({sub:'U-E2E',user_id:'U-E2E',tenant_id:'T-FXD6DE',role_code:'TEAM_LEAD',iat:now,exp:now+3600});const s=crypto.createHmac('sha256',secret).update(h+'.'+p).digest('base64url');process.stdout.write(h+'.'+p+'.'+s);")

echo "[E2] run file storage end-to-end test"
cd "$API_ROOT"
node test-file-storage.mjs http://127.0.0.1:3000 "$TOKEN"

echo "[E3] quick API checks"
wget --method=OPTIONS -S -O- http://127.0.0.1:3000/api/tenant/files/presign-upload 2>&1 | head -n 12 || true
wget --method=POST --header=Content-Type:application/json --body-data='{}' -S -O- http://127.0.0.1:3000/api/tenant/files/presign-upload 2>&1 | head -n 20 || true

echo "DONE_FIX_AND_E2E"
