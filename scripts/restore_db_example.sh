#!/usr/bin/env bash
set -euo pipefail
: "${DB_HOST:=<DB_HOST>}"
: "${DB_PORT:=5432}"
: "${DB_NAME:=<DB_NAME>}"
: "${DB_USER:=<DB_USER>}"
BACKUP_FILE="${1:-<BACKUP_FILE.sql.gz>}"
echo "[INFO] Restoring $DB_NAME on $DB_HOST:$DB_PORT from $BACKUP_FILE"
echo "gunzip -c $BACKUP_FILE | psql -h $DB_HOST -p $DB_PORT -U $DB_USER $DB_NAME"
