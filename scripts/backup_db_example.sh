#!/usr/bin/env bash
set -euo pipefail
: "${DB_HOST:=<DB_HOST>}"
: "${DB_PORT:=5432}"
: "${DB_NAME:=<DB_NAME>}"
: "${DB_USER:=<DB_USER>}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d_%H%M%S)"
OUT="$BACKUP_DIR/${DB_NAME}_$STAMP.sql.gz"
echo "[INFO] Backing up $DB_NAME from $DB_HOST:$DB_PORT to $OUT"
echo "pg_dump -h $DB_HOST -p $DB_PORT -U $DB_USER $DB_NAME | gzip > $OUT"
