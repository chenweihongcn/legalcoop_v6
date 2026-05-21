#!/usr/bin/env bash
set -euo pipefail

DB="legalcoop"

echo "[G1] create subjects compatibility tables"
sudo -u postgres psql -d "$DB" <<'SQL'
CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE TABLE IF NOT EXISTS tenant_app.subjects (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  subject_kind VARCHAR(64) DEFAULT 'NATURAL_PERSON',
  id_type VARCHAR(32),
  id_no_masked VARCHAR(64),
  mobile_masked VARCHAR(32),
  risk_level VARCHAR(32) DEFAULT 'MEDIUM',
  status VARCHAR(32) DEFAULT 'ACTIVE',
  source_type VARCHAR(32) DEFAULT 'MANUAL',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_app.case_subjects (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  case_id VARCHAR(64) NOT NULL,
  subject_id VARCHAR(64) NOT NULL,
  role_in_case VARCHAR(64) DEFAULT 'CLIENT',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subjects_tenant ON tenant_app.subjects(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_case_subjects_case ON tenant_app.case_subjects(case_id, created_at DESC);

INSERT INTO tenant_app.subjects(id, tenant_id, name, subject_kind, status, source_type)
VALUES ('SUBJ-DEMO-001', 'T-FXD6DE', '图谱测试主体', 'NATURAL_PERSON', 'ACTIVE', 'MANUAL')
ON CONFLICT (id) DO NOTHING;

INSERT INTO tenant_app.case_subjects(id, tenant_id, case_id, subject_id, role_in_case)
VALUES ('CS-DEMO-001', 'T-FXD6DE', 'CASE-DP4MUSK4', 'SUBJ-DEMO-001', 'CLIENT')
ON CONFLICT (id) DO NOTHING;

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
GRANT SELECT,INSERT,UPDATE,DELETE ON tenant_app.subjects TO legalcoop;
GRANT SELECT,INSERT,UPDATE,DELETE ON tenant_app.case_subjects TO legalcoop;
ALTER TABLE tenant_app.subjects OWNER TO legalcoop;
ALTER TABLE tenant_app.case_subjects OWNER TO legalcoop;
SQL

echo "[G2] restart api"
pm2 restart legalcoop-api >/dev/null
sleep 2
pm2 list

echo "DONE_GRAPH_FIX"
