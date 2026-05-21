import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

loadEnvFile(path.join(__dirname, '.env'));

const sqlPath = path.join(__dirname, 'migrations', 'V137__case_amount_summary_unification.sql');
const sql = readFileSync(sqlPath, 'utf8');

const pool = new pg.Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'legalcoop',
  user: process.env.DB_USER || 'legalcoop',
  password: process.env.DB_PASSWORD || 'legalcoop',
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const content = readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const equalIndex = line.indexOf('=');
    if (equalIndex <= 0) continue;
    const key = line.slice(0, equalIndex).trim();
    const value = line.slice(equalIndex + 1).trim();
    if (!(key in process.env)) process.env[key] = value;
  }
}

async function main() {
  const client = await pool.connect();
  try {
    console.log('[v137-local] connected');
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('COMMIT');

    const verify = await client.query(`
      SELECT
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'calculation_base_date'
        ) AS has_calculation_base_date,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'delay_interest_amount'
        ) AS has_delay_interest_amount,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'other_fee_amount'
        ) AS has_other_fee_amount,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'execution_total_amount'
        ) AS has_execution_total_amount,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'amount_source_type'
        ) AS has_amount_source_type,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'amount_source_note'
        ) AS has_amount_source_note,
        EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'tenant_app' AND table_name = 'cases' AND column_name = 'amount_summary_json'
        ) AS has_amount_summary_json
    `);

    console.log('[v137-local] PASS');
    console.log(JSON.stringify(verify.rows[0] || {}, null, 2));
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[v137-local] FAIL', error?.message || String(error));
    if (error?.stack) console.error(error.stack);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end().catch(() => {});
  }
}

main();