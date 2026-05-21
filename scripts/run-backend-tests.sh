#!/usr/bin/env bash
# run-backend-tests.sh — Run backend integration tests (Testcontainers, needs Docker)
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"

echo "=== LegalCoop Backend Integration Tests ==="
echo "  Requires: Docker daemon running"
echo ""

cd "$ROOT_DIR/legalcoop-server"

if [ "${1:-all}" = "minio" ]; then
  echo "[Running] FileStorageRealMinioTest (13 tests, real MinIO)"
  mvn test -pl legalcoop-bootstrap -Dtest=FileStorageRealMinioTest
elif [ "${1:-all}" = "main" ]; then
  echo "[Running] MainChainIntegrationTest (45 tests, stub S3)"
  mvn test -pl legalcoop-bootstrap -Dtest=MainChainIntegrationTest
else
  echo "[Running] All integration tests (58+ tests)"
  mvn test -pl legalcoop-bootstrap
fi

echo ""
echo "=== Tests complete ==="
