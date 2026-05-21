#!/usr/bin/env node
import pg from 'pg'

const { Pool } = pg

const pool = new Pool({
  host: process.env.PGHOST || 'localhost',
  port: Number(process.env.PGPORT || 5432),
  database: process.env.PGDATABASE || 'legalcoop',
  user: process.env.PGUSER || 'legalcoop',
  password: process.env.PGPASSWORD || 'legalcoop',
})

const LEGACY_NAME_PATTERNS = [
  '闭环A主体-%',
  '闭环B主体-%',
  '闭环停用主体-%',
  '闭环删除主体-%',
  '闭环失效预检主体-%',
]

const REGRESSION_NAME_PATTERNS = [
  '主体治理回归-%',
]

const REGRESSION_ANCHOR_PATTERNS = [
  'SGP1-%',
]

const EXECUTE = process.argv.includes('--execute')

function q(name) {
  return `tenant_app.${name}`
}

async function tableExists(client, tableName) {
  const result = await client.query(`SELECT to_regclass($1) AS t`, [q(tableName)])
  return !!result.rows[0]?.t
}

async function loadSubjectFixtures(client) {
  const whereParts = []
  const params = []

  for (const pattern of [...LEGACY_NAME_PATTERNS, ...REGRESSION_NAME_PATTERNS]) {
    params.push(pattern)
    whereParts.push(`s.name LIKE $${params.length}`)
  }

  if (await tableExists(client, 'subjects')) {
    const subjectColumns = await client.query(
      `SELECT column_name
         FROM information_schema.columns
        WHERE table_schema = 'tenant_app' AND table_name = 'subjects'`,
    )
    const hasAnchorId = subjectColumns.rows.some((row) => row.column_name === 'anchor_id')
    if (hasAnchorId) {
      for (const pattern of REGRESSION_ANCHOR_PATTERNS) {
        params.push(pattern)
        whereParts.push(`s.anchor_id LIKE $${params.length}`)
      }
    }
  }

  const result = await client.query(
    `SELECT s.id, s.tenant_id, s.name, s.anchor_id, s.status, COALESCE(s.deleted_flag, false) AS deleted_flag, s.created_at
       FROM tenant_app.subjects s
      WHERE ${whereParts.join(' OR ')}
      ORDER BY s.created_at DESC`,
    params,
  )
  return result.rows
}

async function loadSubjectReferenceTables(client) {
  const result = await client.query(
    `SELECT table_name
       FROM information_schema.columns
      WHERE table_schema = 'tenant_app'
        AND column_name = 'subject_id'
        AND table_name <> 'subjects'
      ORDER BY table_name`,
  )
  return result.rows.map((row) => String(row.table_name))
}

async function deleteWithCount(client, sql, params, summary, label) {
  const result = await client.query(sql, params)
  summary.push({ label, count: result.rowCount || 0 })
  return result.rowCount || 0
}

async function main() {
  const client = await pool.connect()
  const summary = []
  try {
    const fixtures = await loadSubjectFixtures(client)
    const subjectIds = fixtures.map((row) => String(row.id))

    console.log(JSON.stringify({
      execute: EXECUTE,
      matchedSubjects: fixtures,
    }, null, 2))

    if (!subjectIds.length) {
      console.log(JSON.stringify({ execute: EXECUTE, summary: [], message: 'No subject governance fixtures matched.' }, null, 2))
      return
    }

    if (!EXECUTE) {
      const referenceTables = await loadSubjectReferenceTables(client)
      const preview = []
      for (const tableName of referenceTables) {
        const result = await client.query(
          `SELECT count(*)::int AS cnt FROM tenant_app.${tableName} WHERE subject_id = ANY($1::text[])`,
          [subjectIds],
        )
        preview.push({ tableName, count: Number(result.rows[0]?.cnt || 0) })
      }
      if (await tableExists(client, 'audit_events')) {
        const result = await client.query(
          `SELECT count(*)::int AS cnt
             FROM tenant_app.audit_events
            WHERE target_id = ANY($1::text[])
              AND COALESCE(target_type, '') IN ('SUBJECT', 'SUBJECT_PROFILE', 'PARTY')`,
          [subjectIds],
        )
        preview.push({ tableName: 'audit_events', count: Number(result.rows[0]?.cnt || 0) })
      }
      console.log(JSON.stringify({ execute: EXECUTE, preview }, null, 2))
      return
    }

    await client.query('BEGIN')
    await client.query("SET LOCAL app.platform_bypass = 'true'")

    const referenceTables = await loadSubjectReferenceTables(client)
    for (const tableName of referenceTables) {
      await deleteWithCount(
        client,
        `DELETE FROM tenant_app.${tableName} WHERE subject_id = ANY($1::text[])`,
        [subjectIds],
        summary,
        tableName,
      )
    }

    if (await tableExists(client, 'audit_events')) {
      await deleteWithCount(
        client,
        `DELETE FROM tenant_app.audit_events
          WHERE target_id = ANY($1::text[])
            AND COALESCE(target_type, '') IN ('SUBJECT', 'SUBJECT_PROFILE', 'PARTY')`,
        [subjectIds],
        summary,
        'audit_events',
      )
    }

    if (await tableExists(client, 'subject_profile')) {
      const profileColumns = await client.query(
        `SELECT column_name
           FROM information_schema.columns
          WHERE table_schema = 'tenant_app' AND table_name = 'subject_profile'`,
      )
      if (profileColumns.rows.some((row) => row.column_name === 'subject_id')) {
        await deleteWithCount(
          client,
          'DELETE FROM tenant_app.subject_profile WHERE subject_id = ANY($1::text[])',
          [subjectIds],
          summary,
          'subject_profile(subject_id)',
        )
      } else if (profileColumns.rows.some((row) => row.column_name === 'id')) {
        await deleteWithCount(
          client,
          'DELETE FROM tenant_app.subject_profile WHERE id = ANY($1::text[])',
          [subjectIds],
          summary,
          'subject_profile(id)',
        )
      }
    }

    await deleteWithCount(
      client,
      'DELETE FROM tenant_app.subjects WHERE id = ANY($1::text[])',
      [subjectIds],
      summary,
      'subjects',
    )

    await client.query('COMMIT')
    console.log(JSON.stringify({ execute: EXECUTE, summary }, null, 2))
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    console.error(JSON.stringify({
      execute: EXECUTE,
      error: error instanceof Error ? error.message : String(error),
      summary,
    }, null, 2))
    process.exitCode = 1
  } finally {
    client.release()
    await pool.end()
  }
}

main()