#!/bin/bash
# check_prod_schema_contract.sh
# Pre-deploy gate: verify critical tables/columns exist in production DB.
# Usage: SSH to server and run, or invoke as CI gate.
# Exit 1 on ANY missing item.

set -euo pipefail

DB_CONTAINER="${DB_CONTAINER:-legalcoop-postgres}"
DB_USER="${DB_USER:-legalcoop}"
DB_NAME="${DB_NAME:-legalcoop}"

MISSING=0

check_table() {
  local schema=$1 table=$2
  local result
  result=$(docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -t -c \
    "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='$schema' AND table_name='$table');")
  result=$(echo "$result" | tr -d '[:space:]')
  if [ "$result" = "t" ]; then
    echo "  ✅ $schema.$table"
  else
    echo "  ❌ MISSING TABLE: $schema.$table"
    MISSING=$((MISSING + 1))
  fi
}

check_column() {
  local schema=$1 table=$2 column=$3
  local result
  result=$(docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -t -c \
    "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='$schema' AND table_name='$table' AND column_name='$column');")
  result=$(echo "$result" | tr -d '[:space:]')
  if [ "$result" = "t" ]; then
    echo "  ✅ $schema.$table.$column"
  else
    echo "  ❌ MISSING COLUMN: $schema.$table.$column"
    MISSING=$((MISSING + 1))
  fi
}

check_function() {
  local schema=$1 func=$2
  local result
  result=$(docker exec "$DB_CONTAINER" psql -U "$DB_USER" -d "$DB_NAME" -t -c \
    "SELECT EXISTS (SELECT 1 FROM information_schema.routines WHERE routine_schema='$schema' AND routine_name='$func');")
  result=$(echo "$result" | tr -d '[:space:]')
  if [ "$result" = "t" ]; then
    echo "  ✅ $schema.$func()"
  else
    echo "  ❌ MISSING FUNCTION: $schema.$func()"
    MISSING=$((MISSING + 1))
  fi
}

echo "=== Production Schema Contract Check ==="
echo ""

# Tables
check_table platform_app login_logs
check_table tenant_app case_stage_transitions
check_table tenant_app case_subjects
check_table tenant_app notifications
check_table tenant_app case_number_seq

# Functions
check_function tenant_app next_case_no

# tenant_app.tenant_users columns
check_column tenant_app tenant_users must_reset_password
check_column tenant_app tenant_users password_reset_required_at
check_column tenant_app tenant_users password_reset_required_by

# tenant_app.cases columns
check_column tenant_app cases process_stage
check_column tenant_app cases close_type
check_column tenant_app cases trigger_doc_type
check_column tenant_app cases trigger_doc_no
check_column tenant_app cases trigger_doc_date
check_column tenant_app cases stage_data

echo ""
if [ $MISSING -eq 0 ]; then
  echo "✅ All schema items present. Ready to deploy."
  exit 0
else
  echo "❌ $MISSING item(s) missing! Run migrations before deploying."
  exit 1
fi
