#!/usr/bin/env bash
# dev-up.sh — Start all LegalCoop development infrastructure
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"

echo "=== LegalCoop Dev Environment ==="

# 1. Infrastructure
echo "[1/3] Starting PG + Redis + MinIO..."
docker compose -f "$ROOT_DIR/config/docker-compose.example.yml" up -d postgres redis minio
echo "  Waiting for PG health..."
for i in $(seq 1 30); do
  if docker exec legalcoop-postgres pg_isready -U legalcoop -q 2>/dev/null; then
    echo "  PG ready."
    break
  fi
  sleep 1
done

# 2. Backend
echo "[2/3] Building + starting backend..."
cd "$ROOT_DIR/legalcoop-server"
mvn package -DskipTests -q 2>/dev/null || mvn package -DskipTests
java -jar legalcoop-bootstrap/target/legalcoop-bootstrap-0.1.0-SNAPSHOT.jar \
  --spring.profiles.active=dev &
BACKEND_PID=$!
echo "  Backend PID: $BACKEND_PID"

echo "  Waiting for backend health..."
for i in $(seq 1 60); do
  if curl -sf http://localhost:8080/actuator/health/liveness >/dev/null 2>&1; then
    echo "  Backend healthy."
    break
  fi
  sleep 1
done

# 3. Frontend
echo "[3/3] Starting frontend dev server..."
cd "$ROOT_DIR/legalcoop-web"
npm install --silent 2>/dev/null
npm run dev &
FRONTEND_PID=$!
echo "  Frontend PID: $FRONTEND_PID"

echo ""
echo "=== Dev environment ready ==="
echo "  Backend:  http://localhost:8080"
echo "  Frontend: http://localhost:5173"
echo "  MinIO:    http://localhost:9001 (minioadmin/minioadmin)"
echo ""
echo "  Stop with: bash scripts/dev-down.sh"
