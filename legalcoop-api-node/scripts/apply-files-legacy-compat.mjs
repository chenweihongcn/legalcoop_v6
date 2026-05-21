#!/usr/bin/env node

import pg from 'pg';

const pool = new pg.Pool({
  host: 'localhost',
  port: 5432,
  database: 'legalcoop',
  user: 'legalcoop',
  password: 'legalcoop',
});

const compatColumns = [
  ['object_etag', 'ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS object_etag VARCHAR(128)'],
  ['file_name', 'ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS file_name VARCHAR(255)'],
  ['file_type', "ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS file_type VARCHAR(32) DEFAULT 'ATTACHMENT'"],
  ['retention_until', 'ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS retention_until TIMESTAMP'],
  ['hold_flag', 'ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS hold_flag BOOLEAN DEFAULT FALSE'],
  ['created_by', 'ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS created_by VARCHAR(64)'],
  ['created_at', 'ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT NOW()'],
  ['updated_at', 'ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW()'],
  ['deleted_at', 'ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP'],
  ['archived_at', 'ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP'],
  ['archive_tier', 'ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS archive_tier VARCHAR(32)'],
  ['scan_status', "ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS scan_status VARCHAR(32) DEFAULT 'PENDING'"],
  ['scan_result', 'ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS scan_result TEXT'],
  ['scan_completed_at', 'ALTER TABLE tenant_app.files ADD COLUMN IF NOT EXISTS scan_completed_at TIMESTAMP'],
];

async function getColumns(client) {
  const result = await client.query(`
    SELECT column_name
    FROM information_schema.columns
    WHERE table_schema = 'tenant_app'
      AND table_name = 'files'
  `);
  return new Set(result.rows.map((row) => row.column_name));
}

async function main() {
  console.log('[*] Connecting to PostgreSQL...');
  const client = await pool.connect();

  try {
    const tableResult = await client.query(`
      SELECT EXISTS (
        SELECT 1
        FROM information_schema.tables
        WHERE table_schema = 'tenant_app'
          AND table_name = 'files'
      ) AS exists
    `);

    if (!tableResult.rows[0]?.exists) {
      throw new Error('tenant_app.files does not exist; apply V045/V052 first');
    }

    console.log('[*] Adding legacy compatibility columns...');
    for (const [, ddl] of compatColumns) {
      await client.query(ddl);
    }

    const columns = await getColumns(client);
    const updates = [];

    if (columns.has('original_name')) updates.push('file_name = COALESCE(file_name, original_name)');
    if (columns.has('biz_type')) updates.push("file_type = COALESCE(file_type, biz_type, 'ATTACHMENT')");
    else updates.push("file_type = COALESCE(file_type, 'ATTACHMENT')");
    if (columns.has('etag')) updates.push('object_etag = COALESCE(object_etag, etag)');
    if (columns.has('uploaded_by')) updates.push('created_by = COALESCE(created_by, uploaded_by)');
    else updates.push("created_by = COALESCE(created_by, 'system')");
    if (columns.has('uploaded_at')) {
      updates.push('created_at = COALESCE(created_at, uploaded_at, NOW())');
      updates.push('updated_at = COALESCE(updated_at, uploaded_at, NOW())');
    } else {
      updates.push('created_at = COALESCE(created_at, NOW())');
      updates.push('updated_at = COALESCE(updated_at, NOW())');
    }
    updates.push("scan_status = COALESCE(scan_status, 'PENDING')");
    updates.push('hold_flag = COALESCE(hold_flag, FALSE)');

    console.log('[*] Backfilling compatibility fields...');
    await client.query(`UPDATE tenant_app.files SET ${updates.join(', ')}`);

    console.log('[*] Installing legacy compatibility trigger...');
    await client.query(`
      CREATE OR REPLACE FUNCTION tenant_app.trg_files_legacy_compat()
      RETURNS TRIGGER
      LANGUAGE plpgsql
      AS $$
      BEGIN
        IF NEW.file_name IS NULL AND NEW.original_name IS NOT NULL THEN NEW.file_name := NEW.original_name; END IF;
        IF NEW.original_name IS NULL AND NEW.file_name IS NOT NULL THEN NEW.original_name := NEW.file_name; END IF;

        IF NEW.file_type IS NULL AND COALESCE(NEW.biz_type, '') <> '' THEN NEW.file_type := NEW.biz_type; END IF;
        IF COALESCE(NEW.biz_type, '') = '' AND NEW.file_type IS NOT NULL THEN NEW.biz_type := NEW.file_type; END IF;

        IF NEW.object_etag IS NULL AND NEW.etag IS NOT NULL THEN NEW.object_etag := NEW.etag; END IF;
        IF NEW.etag IS NULL AND NEW.object_etag IS NOT NULL THEN NEW.etag := NEW.object_etag; END IF;

        IF NEW.created_by IS NULL AND NEW.uploaded_by IS NOT NULL THEN NEW.created_by := NEW.uploaded_by; END IF;
        IF NEW.uploaded_by IS NULL AND NEW.created_by IS NOT NULL THEN NEW.uploaded_by := NEW.created_by; END IF;

        IF NEW.created_at IS NULL AND NEW.uploaded_at IS NOT NULL THEN NEW.created_at := NEW.uploaded_at; END IF;
        IF NEW.uploaded_at IS NULL AND NEW.created_at IS NOT NULL THEN NEW.uploaded_at := NEW.created_at; END IF;
        IF NEW.updated_at IS NULL THEN NEW.updated_at := COALESCE(NEW.created_at, NEW.uploaded_at, NOW()); END IF;

        IF NEW.file_type IS NULL THEN NEW.file_type := COALESCE(NEW.biz_type, 'ATTACHMENT'); END IF;
        IF COALESCE(NEW.biz_type, '') = '' THEN NEW.biz_type := COALESCE(NEW.file_type, 'ATTACHMENT'); END IF;
        IF NEW.scan_status IS NULL THEN NEW.scan_status := 'PENDING'; END IF;
        IF NEW.hold_flag IS NULL THEN NEW.hold_flag := FALSE; END IF;

        RETURN NEW;
      END;
      $$;
    `);
    await client.query('DROP TRIGGER IF EXISTS trg_files_legacy_compat ON tenant_app.files');
    await client.query(`
      CREATE TRIGGER trg_files_legacy_compat
      BEFORE INSERT OR UPDATE ON tenant_app.files
      FOR EACH ROW
      EXECUTE FUNCTION tenant_app.trg_files_legacy_compat()
    `);

    const verify = await client.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'tenant_app'
        AND table_name = 'files'
        AND column_name IN (
          'file_name', 'file_type', 'created_by', 'created_at', 'updated_at',
          'deleted_at', 'scan_status', 'object_etag'
        )
      ORDER BY column_name
    `);

    console.log(JSON.stringify({
      ok: true,
      addedCompatColumns: verify.rows.map((row) => row.column_name),
    }, null, 2));
  } catch (err) {
    console.error(JSON.stringify({ ok: false, message: err.message }, null, 2));
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main();