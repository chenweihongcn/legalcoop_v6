#!/usr/bin/env bash
set -euo pipefail

DB="legalcoop"

echo "[R2-1] force grants/owner for hot tables"
sudo -u postgres psql -d "$DB" <<'SQL'
CREATE SCHEMA IF NOT EXISTS tenant_app;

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

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
GRANT SELECT,INSERT,UPDATE,DELETE ON tenant_app.notifications TO legalcoop;
GRANT SELECT,INSERT,UPDATE,DELETE ON tenant_app.case_clue TO legalcoop;
DO $$
BEGIN
  IF to_regclass('tenant_app.case_assets') IS NOT NULL THEN
    EXECUTE 'GRANT SELECT,INSERT,UPDATE,DELETE ON tenant_app.case_assets TO legalcoop';
  END IF;
END $$;

ALTER TABLE tenant_app.notifications OWNER TO legalcoop;
ALTER TABLE tenant_app.case_clue OWNER TO legalcoop;
SQL

echo "[R2-2] verify permissions as app user"
PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d "$DB" -c "select to_regclass('tenant_app.notifications') as notifications, to_regclass('tenant_app.case_clue') as case_clue, to_regclass('tenant_app.case_assets') as case_assets;"
PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d "$DB" -c "select count(*) from tenant_app.notifications;" >/dev/null

echo "[R2-3] flush pm2 logs"
pm2 flush

echo "[R2-4] file storage full e2e with corrected presign payload"
node - <<'NODE'
const crypto = require('crypto');

function signJwt(payload, secret) {
  const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const s = crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
  return `${h}.${p}.${s}`;
}

(async () => {
  const now = Math.floor(Date.now() / 1000);
  const token = signJwt({
    sub: 'U-E2E',
    user_id: 'U-E2E',
    tenant_id: 'T-FXD6DE',
    role_code: 'TEAM_LEAD',
    iat: now,
    exp: now + 3600
  }, 'lc-prod-k8Z4mW9xR3qF7vB2nJ6pT1yH5cA0eD8s');

  const baseURL = 'http://127.0.0.1:3000';
  const authHeaders = {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json'
  };

  const content = Buffer.from('LegalCoop file storage e2e content\n'.repeat(120));
  const sha256 = crypto.createHash('sha256').update(content).digest('hex');

  const upRes = await fetch(`${baseURL}/api/tenant/files/presign-upload`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      fileName: 'e2e-proof.pdf',
      contentType: 'application/pdf',
      fileType: 'DOCUMENT',
      caseId: 'CASE-TEST-001',
      fileSize: content.length
    })
  });
  const up = await upRes.json().catch(() => ({}));
  if (upRes.status !== 200) {
    console.error('E2E_FAIL presign-upload', upRes.status, up);
    process.exit(2);
  }
  const { fileId, uploadUrl } = up.data;

  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/pdf' },
    body: content
  });
  if (putRes.status >= 400) {
    console.error('E2E_FAIL upload-put', putRes.status);
    process.exit(3);
  }

  const doneRes = await fetch(`${baseURL}/api/tenant/files/complete`, {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ fileId, caseId: 'CASE-TEST-001', fileSize: content.length, sha256 })
  });
  const done = await doneRes.json().catch(() => ({}));
  if (doneRes.status !== 200) {
    console.error('E2E_FAIL complete', doneRes.status, done);
    process.exit(4);
  }

  const dlRes = await fetch(`${baseURL}/api/tenant/files/${fileId}/presign-download`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` }
  });
  const dl = await dlRes.json().catch(() => ({}));
  if (dlRes.status !== 200) {
    console.error('E2E_FAIL presign-download', dlRes.status, dl);
    process.exit(5);
  }

  const binRes = await fetch(dl.data.downloadUrl);
  if (binRes.status >= 400) {
    console.error('E2E_FAIL download', binRes.status);
    process.exit(6);
  }

  const downloaded = Buffer.from(await binRes.arrayBuffer());
  const sha2 = crypto.createHash('sha256').update(downloaded).digest('hex');
  if (sha2 !== sha256) {
    console.error('E2E_FAIL hash-mismatch');
    process.exit(7);
  }

  console.log('E2E_OK fileId=' + fileId);
})();
NODE

echo "[R2-5] post-fix error tail"
pm2 logs legalcoop-api --lines 60 --nostream

echo "ROUND2_DONE"
