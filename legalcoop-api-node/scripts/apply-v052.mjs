#!/usr/bin/env node

import fs from 'fs/promises';
import pg from 'pg';

const pool = new pg.Pool({
  host: 'localhost',
  port: 5432,
  database: 'legalcoop',
  user: 'legalcoop',
  password: 'legalcoop',
});

async function main() {
  console.log('[*] Connecting to PostgreSQL...');
  const client = await pool.connect();

  try {
    console.log('[*] Reading V052 migration...');
    const sql = await fs.readFile('./migrations/V052__files_extend_for_6_3_2.sql', 'utf-8');

    const cleanedSql = sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');

    console.log('[*] Executing V052 migration...');
    await client.query(cleanedSql);
    console.log('✅ V052 migration executed successfully');
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main();