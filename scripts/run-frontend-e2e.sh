#!/usr/bin/env bash
# run-frontend-e2e.sh — Run Playwright E2E tests
# Requires: backend at :8080 and frontend dev server at :5173
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(dirname "$SCRIPT_DIR")"

echo "=== LegalCoop Frontend E2E Tests ==="
echo "  Requires: backend at :8080, frontend at :5173"
echo ""

# Check backend
if ! curl -sf http://localhost:8080/actuator/health/liveness >/dev/null 2>&1; then
  echo "ERROR: Backend not running at :8080"
  echo "  Start with: bash scripts/dev-up.sh"
  exit 1
fi

# Check frontend
if ! curl -sf http://localhost:5173 >/dev/null 2>&1; then
  echo "ERROR: Frontend not running at :5173"
  echo "  Start with: cd legalcoop-web && npm run dev"
  exit 1
fi

cd "$ROOT_DIR/legalcoop-web"

MODE="${1:-headless}"
if [ "$MODE" = "headed" ]; then
  echo "[Running] Playwright E2E (headed)..."
  npx playwright test --headed
elif [ "$MODE" = "ui" ]; then
  echo "[Running] Playwright UI mode..."
  npx playwright test --ui
else
  echo "[Running] Playwright E2E (headless)..."
  npx playwright test
fi

echo ""
echo "=== E2E complete ==="
