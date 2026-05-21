import pg from 'pg';

const { Pool } = pg;

const pool = new Pool({
  host: 'localhost',
  port: 5432,
  database: 'legalcoop',
  user: 'legalcoop',
  password: 'legalcoop',
});

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_lock($1)', [9122001]);

    await client.query(`
      ALTER TABLE tenant_app.case_collaborations
      ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT NOW(),
      ADD COLUMN IF NOT EXISTS judge_id text,
      ADD COLUMN IF NOT EXISTS court_id text,
      ADD COLUMN IF NOT EXISTS related_document_ids jsonb DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS related_fund_ids jsonb DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS related_evidence_ids jsonb DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS client_visible boolean DEFAULT false,
      ADD COLUMN IF NOT EXISTS client_summary text,
      ADD COLUMN IF NOT EXISTS attachment_ids jsonb DEFAULT '[]'::jsonb
    `);

    await client.query(`
      UPDATE tenant_app.case_collaborations
      SET updated_at = COALESCE(updated_at, created_at, NOW())
      WHERE updated_at IS NULL
    `);

    await client.query(`
      ALTER TABLE tenant_app.case_tasks
      ADD COLUMN IF NOT EXISTS assigned_at timestamptz,
      ADD COLUMN IF NOT EXISTS started_at timestamptz,
      ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
      ADD COLUMN IF NOT EXISTS completed_at timestamptz,
      ADD COLUMN IF NOT EXISTS source text,
      ADD COLUMN IF NOT EXISTS playbook_id text,
      ADD COLUMN IF NOT EXISTS needs_review boolean DEFAULT false,
      ADD COLUMN IF NOT EXISTS reviewer_id text,
      ADD COLUMN IF NOT EXISTS reviewer_name text,
      ADD COLUMN IF NOT EXISTS review_note text,
      ADD COLUMN IF NOT EXISTS result_summary text,
      ADD COLUMN IF NOT EXISTS created_by_name text,
      ADD COLUMN IF NOT EXISTS stage_code text,
      ADD COLUMN IF NOT EXISTS investigation_branch_id text,
      ADD COLUMN IF NOT EXISTS deliverables jsonb DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS due_date date,
      ADD COLUMN IF NOT EXISTS proceeding_id text,
      ADD COLUMN IF NOT EXISTS node_instance_id text
    `);

    await client.query(`
      UPDATE tenant_app.case_tasks
      SET due_date = COALESCE(due_date, due_at::date)
      WHERE due_date IS NULL AND due_at IS NOT NULL
    `);

    await client.query('SELECT pg_advisory_unlock($1)', [9122001]);
    await client.query('COMMIT');
    console.log('OK: V122 local schema patch applied');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
      await client.query('SELECT pg_advisory_unlock($1)', [9122001]);
    } catch {
      // no-op
    }
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((err) => {
  console.error('FAILED:', err.message || err);
  process.exitCode = 1;
});
