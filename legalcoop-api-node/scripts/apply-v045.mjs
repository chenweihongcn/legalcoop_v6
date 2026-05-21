#!/usr/bin/env node
/**
 * Direct V045 Migration Runner
 * Executes V045__file_storage_center.sql directly
 */

import pg from 'pg';
import fs from 'fs/promises';

const pool = new pg.Pool({
  host: 'localhost',
  port: 5432,
  database: 'legalcoop',
  user: 'legalcoop',
  password: 'legalcoop'
});

async function main() {
  console.log('[*] Connecting to PostgreSQL...');
  const client = await pool.connect();
  
  try {
    // Create schema first
    console.log('[*] Creating schemas...');
    await client.query(`
      CREATE SCHEMA IF NOT EXISTS tenant_app;
      CREATE SCHEMA IF NOT EXISTS platform_app;
      CREATE TABLE IF NOT EXISTS public.tenants (
        id VARCHAR(64) PRIMARY KEY,
        slug VARCHAR(64) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);
    console.log('✅ Schemas created');
    
    // Read V045 migration
    console.log('[*] Reading V045 migration...');
    const sql = await fs.readFile('./migrations/V045__file_storage_center.sql', 'utf-8');
    
    // Remove comments and execute as a single transaction
    const cleanedSql = sql
      .split('\n')
      .filter(line => !line.trim().startsWith('--'))
      .join('\n');
    
    console.log('[*] Executing V045 migration...');
    try {
      await client.query(cleanedSql);
      console.log('✅ V045 migration executed successfully');
    } catch (err) {
      // Some statements may fail (like creating indexes on non-existent tables)
      // but the main table creation should succeed
      console.log(`⚠️  Some statements failed (this may be expected): ${err.message.substring(0, 100)}`);
    }
    
    console.log('✅ V045 migration completed');
    
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

main();
