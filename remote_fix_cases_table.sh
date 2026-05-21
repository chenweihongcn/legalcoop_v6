#!/usr/bin/env bash
set -euo pipefail

DB="legalcoop"

echo "[C1] create tenant_app.cases compatibility table"
sudo -u postgres psql -d "$DB" <<'SQL'
CREATE SCHEMA IF NOT EXISTS tenant_app;

CREATE TABLE IF NOT EXISTS tenant_app.cases (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  case_no VARCHAR(64),
  case_title VARCHAR(255),
  case_name VARCHAR(255),
  client_name VARCHAR(255),
  case_type VARCHAR(64),
  status VARCHAR(32) DEFAULT 'ACTIVE',
  stage_code VARCHAR(64) DEFAULT 'PRE_FILING',
  risk_level VARCHAR(32) DEFAULT 'MEDIUM',
  principal_amount NUMERIC(18,2) DEFAULT 0,
  owner_user_id VARCHAR(64),
  current_status_code VARCHAR(64),
  stage_data JSONB,
  reject_reason TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cases_tenant ON tenant_app.cases(tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cases_tenant_status ON tenant_app.cases(tenant_id, status);

INSERT INTO tenant_app.cases(
  id, tenant_id, case_no, case_title, case_name, client_name, case_type, status, stage_code, risk_level, principal_amount
)
VALUES (
  'CASE-DP4MUSK4', 'T-FXD6DE', 'LC-CASE-DP4MUSK4', '兼容测试案件', '兼容测试案件', '测试客户', 'exec_full', 'ACTIVE', 'PRE_FILING', 'MEDIUM', 100000
)
ON CONFLICT (id) DO NOTHING;

GRANT USAGE ON SCHEMA tenant_app TO legalcoop;
GRANT SELECT,INSERT,UPDATE,DELETE ON tenant_app.cases TO legalcoop;
ALTER TABLE tenant_app.cases OWNER TO legalcoop;
SQL

echo "[C2] restart api"
pm2 restart legalcoop-api >/dev/null
sleep 2
pm2 list

echo "DONE_CASES_FIX"
