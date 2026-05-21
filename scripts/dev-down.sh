#!/usr/bin/env bash
# dev-down.sh — Stop all LegalCoop development services
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"

echo "=== Stopping LegalCoop Dev Environment ==="

# Kill backend
echo "[1/3] Stopping backend..."
pkill -f "legalcoop-bootstrap" 2>/dev/null || true

# Kill frontend
echo "[2/3] Stopping frontend..."
pkill -f "vite" 2>/dev/null || true

# Stop containers
echo "[3/3] Stopping containers..."
docker compose -f "$ROOT_DIR/config/docker-compose.example.yml" down 2>/dev/null || true

echo "=== All stopped ==="
