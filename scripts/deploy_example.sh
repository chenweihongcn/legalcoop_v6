#!/usr/bin/env bash
set -euo pipefail
ENV_FILE="${1:-.env}"
if [[ ! -f "${ENV_FILE}" ]]; then
  echo "Missing env file: ${ENV_FILE}" >&2
  exit 1
fi
docker compose -f config/docker-compose.example.yml --env-file "${ENV_FILE}" up -d
docker compose -f config/docker-compose.example.yml ps
echo "Deployment example completed."
