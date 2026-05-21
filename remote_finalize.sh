#!/usr/bin/env bash
set -euo pipefail

REMOTE_PATH="/opt/legalcoop"

echo "[A] cleanup failed postgres container"
docker rm -f legalcoop-postgres >/dev/null 2>&1 || true

echo "[B] ensure host postgres role/db"
# root on target host, use postgres superuser to recreate app database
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

echo "[C] apply baseline migration V000"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d legalcoop -f "$REMOTE_PATH/legalcoop-api-node/migrations/V000__init_schema.sql"

echo "[D] apply migration V045"
sudo -u postgres psql -v ON_ERROR_STOP=1 -d legalcoop -f "$REMOTE_PATH/legalcoop-api-node/migrations/V045__file_storage_center.sql"

echo "[E] write runtime env"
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

echo "[F] ensure minio bucket"
# best effort bucket init via minio client in-container
if docker ps --format '{{.Names}}' | grep -q '^legalcoop-minio$'; then
  docker exec legalcoop-minio sh -lc "mc alias set local http://127.0.0.1:9000 minioadmin minioadmin >/dev/null 2>&1 || true; mc mb local/legalcoop >/dev/null 2>&1 || true"
fi

echo "[G] install deps and start pm2"
cd "$REMOTE_PATH/legalcoop-api-node"
npm install --silent
pm2 delete legalcoop-api >/dev/null 2>&1 || true
pm2 start ecosystem.config.cjs --name legalcoop-api
pm2 save

echo "[H] final checks"
pm2 list

echo "--- docker ---"
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'

echo "--- tables ---"
sudo -u postgres psql -d legalcoop -c "select schemaname, tablename from pg_tables where schemaname='tenant_app' and tablename in ('files','file_audit_log') order by tablename;"

echo "DONE"
