#!/usr/bin/env bash
set -euo pipefail

echo "[remote] user: $(whoami)"

if command -v systemctl >/dev/null 2>&1; then
  systemctl is-active docker >/dev/null 2>&1 || systemctl start docker || true
fi

echo "[remote] cleanup old containers"
docker rm -f legalcoop-postgres legalcoop-minio >/dev/null 2>&1 || true

echo "[remote] start postgres"
docker run -d --name legalcoop-postgres \
  -e POSTGRES_DB=legalcoop \
  -e POSTGRES_USER=legalcoop \
  -e POSTGRES_PASSWORD=legalcoop \
  -v legalcoop-postgres-data:/var/lib/postgresql/data \
  -p 5432:5432 \
  postgres:17

echo "[remote] wait postgres ready"
for i in $(seq 1 45); do
  if docker exec legalcoop-postgres pg_isready -U legalcoop >/dev/null 2>&1; then
    break
  fi
  sleep 2
done
docker exec legalcoop-postgres pg_isready -U legalcoop

echo "[remote] start minio"
docker run -d --name legalcoop-minio \
  -e MINIO_ROOT_USER=minioadmin \
  -e MINIO_ROOT_PASSWORD=minioadmin \
  -v legalcoop-minio-data:/data \
  -p 9000:9000 \
  -p 9001:9001 \
  minio/minio:latest server /data --console-address :9001

echo "[remote] apply migration V045"
docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -f /opt/legalcoop/legalcoop-api-node/migrations/V045__file_storage_center.sql

echo "[remote] install deps + start api"
cd /opt/legalcoop/legalcoop-api-node
npm install --omit=dev
pm2 delete legalcoop-api >/dev/null 2>&1 || true
pm2 start ecosystem.config.cjs --name legalcoop-api
pm2 save

echo "[remote] final status"
pm2 list
echo "---"
docker ps --format 'table {{.Names}}\t{{.Status}}\t{{.Ports}}'
