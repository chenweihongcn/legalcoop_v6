#!/usr/bin/env bash
set -euo pipefail
: "${IMAGE_TAG:=<NEW_IMAGE_TAG>}"
: "${CANARY_WEIGHT:=10}"
echo "[INFO] Starting canary release for image $IMAGE_TAG with weight ${CANARY_WEIGHT}%"
echo "[STEP] 1. Apply migration"
echo "[STEP] 2. Deploy canary pods / instances"
echo "[STEP] 3. Route ${CANARY_WEIGHT}% traffic"
echo "[STEP] 4. Run smoke test and watch alerts"
echo "[STEP] 5. Promote or rollback"
