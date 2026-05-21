#!/usr/bin/env bash
set -euo pipefail

MIG_DIR="/opt/legalcoop/legalcoop-api-node/migrations"

echo "[M1] run full migrations in filename order"
for f in $(ls -1 "$MIG_DIR"/V*.sql | sort); do
  echo "--> $(basename "$f")"
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d legalcoop -f "$f"
done

echo "[M2] restart api"
pm2 restart legalcoop-api
sleep 2
pm2 list

echo "[M3] smoke checks"
sudo -u postgres psql -d legalcoop -c "select count(*) as tenant_table_count from pg_tables where schemaname='tenant_app';"
wget -S -O- http://127.0.0.1:3000/ 2>&1 | head -n 20 || true
