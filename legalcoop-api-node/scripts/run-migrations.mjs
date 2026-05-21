#!/usr/bin/env node
/**
 * Database Migration Runner
 * Executes SQL migration files from migrations/ directory
 * Usage: node scripts/run-migrations.mjs [--force]
 */

import fs from 'fs/promises';
import path from 'path';
import pg from 'pg';
import { fileURLToPath } from 'url';

// Load environment variables from .env if available
try {
  const dotenv = await import('dotenv');
  dotenv.config();
} catch (e) {
  // dotenv not available, use process.env directly
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.join(__dirname, '..', 'migrations');

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'legalcoop',
  user: process.env.DB_USER || 'legalcoop',
  password: process.env.DB_PASSWORD || 'legalcoop',
  // For testing, suppress connection error details
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false
};

const pool = new pg.Pool(dbConfig);

async function executeMigration(client, filePath) {
  const fileName = path.basename(filePath);
  const sql = await fs.readFile(filePath, 'utf-8');
  
  console.log(`\n[MIGRATION] Executing ${fileName}...`);
  
  try {
    // Split by semicolon but preserve compound statements like CREATE POLICY
    // This is a simple split - complex migrations may need refinement
    const statements = sql
      .split(';')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.startsWith('--'));
    
    for (const statement of statements) {
      if (statement.trim()) {
        console.log(`  Running: ${statement.substring(0, 60)}...`);
        await client.query(statement);
      }
    }
    
    console.log(`✅ ${fileName} completed successfully`);
    return { success: true, file: fileName };
  } catch (err) {
    console.error(`❌ ${fileName} failed: ${err.message}`);
    return { success: false, file: fileName, error: err.message };
  }
}

async function main() {
  const forceFlag = process.argv.includes('--force');
  
  console.log('╔════════════════════════════════════════╗');
  console.log('║  LegalCoop Database Migration Runner   ║');
  console.log('╚════════════════════════════════════════╝\n');
  
  console.log(`Database: ${dbConfig.database}@${dbConfig.host}:${dbConfig.port}`);
  console.log(`User: ${dbConfig.user}`);
  console.log(`Migrations Directory: ${migrationsDir}\n`);
  
  let client;
  try {
    // Test connection
    console.log('[*] Testing database connection...');
    client = await pool.connect();
    console.log('✅ Connected to database\n');
    
    // Read migration files
    const files = await fs.readdir(migrationsDir);
    const migrations = files
      .filter(f => f.match(/^V\d+__.*\.sql$/))
      .sort();
    
    if (migrations.length === 0) {
      console.log('⚠️  No migration files found in migrations/ directory');
      process.exit(0);
    }
    
    console.log(`Found ${migrations.length} migration file(s):\n`);
    migrations.forEach((m, i) => {
      console.log(`  ${i + 1}. ${m}`);
    });
    
    if (!forceFlag) {
      console.log('\n[!] Review migrations above. Run with --force to execute all migrations.');
      console.log('    Usage: node scripts/run-migrations.mjs --force\n');
      process.exit(0);
    }
    
    console.log('\n[!] Executing all migrations...\n');
    
    const results = [];
    for (const migration of migrations) {
      const result = await executeMigration(client, path.join(migrationsDir, migration));
      results.push(result);
    }
    
    // Summary
    const successful = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;
    
    console.log('\n╔════════════════════════════════════════╗');
    console.log('║  Migration Summary                     ║');
    console.log('╠════════════════════════════════════════╣');
    console.log(`║ Successful: ${successful}/${migrations.length}`);
    console.log(`║ Failed:     ${failed}/${migrations.length}`);
    console.log('╚════════════════════════════════════════╝\n');
    
    if (failed > 0) {
      console.log('Failed migrations:');
      results.filter(r => !r.success).forEach(r => {
        console.log(`  ❌ ${r.file}: ${r.error}`);
      });
      process.exit(1);
    }
    
    console.log('✅ All migrations completed successfully!\n');
    process.exit(0);
    
  } catch (err) {
    console.error('\n❌ Migration runner error:', err.message);
    console.error('Details:', err);
    
    // Suggest troubleshooting
    if (err.message.includes('ECONNREFUSED')) {
      console.error('\n[!] Cannot connect to PostgreSQL. Make sure:');
      console.error('    1. PostgreSQL is running on ' + dbConfig.host + ':' + dbConfig.port);
      console.error('    2. Database "' + dbConfig.database + '" exists');
      console.error('    3. User "' + dbConfig.user + '" has proper permissions\n');
    }
    
    process.exit(1);
  } finally {
    if (client) {
      client.release();
    }
    await pool.end();
  }
}

main();
