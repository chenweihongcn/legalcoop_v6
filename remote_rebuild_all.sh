#!/usr/bin/env bash
set -euo pipefail

MIG_DIR="/opt/legalcoop/legalcoop-api-node/migrations"

echo "[R1] rebuild legalcoop database"
sudo -u postgres psql -v ON_ERROR_STOP=1 <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='legalcoop') THEN
    CREATE ROLE legalcoop LOGIN PASSWORD 'legalcoop';
  ELSE
    ALTER ROLE legalcoop WITH LOGIN PASSWORD 'legalcoop';
  END IF;
END $$;
SQL
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='legalcoop' AND pid <> pg_backend_pid();" >/dev/null 2>&1 || true
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS legalcoop;"
sudo -u postgres psql -v ON_ERROR_STOP=1 -c "CREATE DATABASE legalcoop OWNER legalcoop;"

echo "[R2] run all migrations (continue on individual errors)"
for f in $(ls -1 "$MIG_DIR"/V*.sql | sort); do
  echo "--> $(basename "$f")"
  sudo -u postgres psql -v ON_ERROR_STOP=0 -d legalcoop -f "$f" || true
done

echo "[R3] ensure file-storage tables exist"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d legalcoop -f "$MIG_DIR/V000__init_schema.sql"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d legalcoop -f "$MIG_DIR/V045__file_storage_center.sql"

echo "[R4] write env + restart api"
mkdir -p /etc/legalcoop
cat >/etc/legalcoop/legalcoop-node.env <<'ENV'
NODE_ENV=production
PORT=3000
JWT_SECRET=lc-prod-k8Z4mW9xR3qF7vB2nJ6pT1yH5cA0eD8s
DB_HOST=localhost
DB_PORT=5432
DB_NAME=legalcoop
DB_USER=legalcoop
DB_PASSWORD=legalcoop
FILE_STORAGE=minio
MINIO_ENDPOINT=http://127.0.0.1:9000
MINIO_ROOT_USER=minioadmin
MINIO_ROOT_PASSWORD=minioadmin
FILE_BUCKET=legalcoop
LOG_LEVEL=info
ENV

pm2 delete legalcoop-api >/dev/null 2>&1 || true
cd /opt/legalcoop/legalcoop-api-node
npm install --silent
pm2 start ecosystem.config.cjs --name legalcoop-api
pm2 save

echo "[R5] quick verify"
pm2 list
sudo -u postgres psql -d legalcoop -c "select count(*) as tenant_table_count from pg_tables where schemaname='tenant_app';"
sudo -u postgres psql -d legalcoop -c "select schemaname,tablename from pg_tables where schemaname='tenant_app' and tablename in ('files','file_audit_log') order by tablename;"
