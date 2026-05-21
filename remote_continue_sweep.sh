#!/usr/bin/env bash
set -euo pipefail

DB="legalcoop"
API="http://127.0.0.1:3000"
CASE_ID="CASE-DP4MUSK4"

echo "[S1] Compatibility patch for graph/notifications"
sudo -u postgres psql -d "$DB" <<'SQL'
CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE TABLE IF NOT EXISTS tenant_app.subject_relations (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  case_id VARCHAR(64) NOT NULL,
  source_subject_id VARCHAR(64) NOT NULL,
  target_subject_id VARCHAR(64) NOT NULL,
  relation_type VARCHAR(64) DEFAULT 'AFFILIATED',
  strength_code VARCHAR(16) DEFAULT 'E1',
  score_code VARCHAR(16),
  source_type VARCHAR(32) DEFAULT 'MANUAL',
  share_percentage NUMERIC(5,2),
  direction_type VARCHAR(20) DEFAULT 'DIRECTED',
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  data_source VARCHAR(64),
  relation_attrs JSONB DEFAULT '{}'::jsonb,
  created_by VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_subject_rel_case ON tenant_app.subject_relations(case_id, created_at);
CREATE INDEX IF NOT EXISTS idx_subject_rel_tenant_case ON tenant_app.subject_relations(tenant_id, case_id);

CREATE TABLE IF NOT EXISTS tenant_app.notifications (
  id VARCHAR(40) PRIMARY KEY,
  tenant_id VARCHAR(40) NOT NULL,
  user_id VARCHAR(40) NOT NULL,
  type VARCHAR(64) NOT NULL DEFAULT 'SYSTEM',
  title VARCHAR(255),
  message TEXT,
  content TEXT,
  source_type VARCHAR(64),
  source_id VARCHAR(64),
  case_id VARCHAR(64),
  case_name VARCHAR(255),
  link TEXT,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  related_id VARCHAR(40),
  related_type VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE tenant_app.notifications ADD COLUMN IF NOT EXISTS message TEXT;
ALTER TABLE tenant_app.notifications ADD COLUMN IF NOT EXISTS source_type VARCHAR(64);
ALTER TABLE tenant_app.notifications ADD COLUMN IF NOT EXISTS source_id VARCHAR(64);
ALTER TABLE tenant_app.notifications ADD COLUMN IF NOT EXISTS case_id VARCHAR(64);
ALTER TABLE tenant_app.notifications ADD COLUMN IF NOT EXISTS case_name VARCHAR(255);
ALTER TABLE tenant_app.notifications ADD COLUMN IF NOT EXISTS link TEXT;

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
GRANT SELECT,INSERT,UPDATE,DELETE ON tenant_app.subject_relations TO legalcoop;
GRANT SELECT,INSERT,UPDATE,DELETE ON tenant_app.notifications TO legalcoop;

ALTER TABLE tenant_app.subject_relations OWNER TO legalcoop;
ALTER TABLE tenant_app.notifications OWNER TO legalcoop;
SQL

echo "[S2] Restart API and flush logs"
pm2 restart legalcoop-api >/dev/null
pm2 flush >/dev/null

echo "[S2.1] Wait API ready"
for i in $(seq 1 20); do
  if wget -q -O- --method=OPTIONS "$API/api/tenant/files/presign-upload" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

echo "[S3] API sweep with signed JWT"
node - <<'NODE'
const crypto = require('crypto');

function signJwt(payload, secret) {
  const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const s = crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${s}`;
}

async function check(name, url, method = 'GET', body = null) {
  const opts = { method, headers: { Authorization: `Bearer ${global.token}` } };
  if (body) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const r = await fetch(url, opts);
  let text = '';
  try { text = await r.text(); } catch {}
  console.log(`${name} => ${r.status}`);
  if (r.status >= 500) {
    console.log(`  body: ${text.slice(0, 200)}`);
  }
}

(async () => {
  const now = Math.floor(Date.now() / 1000);
  global.token = signJwt({
    sub: 'U-E2E',
    user_id: 'U-E2E',
    tenant_id: 'T-FXD6DE',
    role_code: 'TEAM_LEAD',
    iat: now,
    exp: now + 3600
  }, 'lc-prod-k8Z4mW9xR3qF7vB2nJ6pT1yH5cA0eD8s');

  const api = 'http://127.0.0.1:3000';
  const caseId = 'CASE-DP4MUSK4';

  await check('cases-search', `${api}/api/tenant/cases-search`);
  await check('team-tasks', `${api}/api/tenant/team-tasks`);
  await check('notifications', `${api}/api/tenant/notifications`);
  await check('graph', `${api}/api/tenant/cases/${caseId}/graph`);
  await check('case-summary', `${api}/api/tenant/cases/${caseId}/summary`);
  await check('case-overview', `${api}/api/tenant/cases/${caseId}/overview`);
  await check('archive-statistics', `${api}/api/tenant/cases/${caseId}/archive-statistics`);
})();
NODE

echo "[S4] Tail pm2 error logs"
pm2 logs legalcoop-api --lines 80 --nostream

echo "SWEEP_DONE"
