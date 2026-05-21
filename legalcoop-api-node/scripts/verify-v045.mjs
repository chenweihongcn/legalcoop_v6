#!/usr/bin/env node
import pg from 'pg';

const pool = new pg.Pool({
  host: 'localhost',
  port: 5432,
  database: 'legalcoop',
  user: 'legalcoop',
  password: 'legalcoop'
});

async function main() {
  const client = await pool.connect();
  try {
    const result = await client.query(`
      SELECT tablename FROM pg_tables 
      WHERE schemaname='tenant_app' 
      ORDER BY tablename;
    `);
    
    console.log('\n✅ Tables in tenant_app schema:');
    if (result.rows.length === 0) {
      console.log('  (no tables found)');
    } else {
      result.rows.forEach(row => {
        console.log(`  - ${row.tablename}`);
      });
    }
    
    // Check files table specifically
    const fileCheck = await client.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_schema='tenant_app' AND table_name='files'
      );
    `);
    
    if (fileCheck.rows[0].exists) {
      console.log(`\n✅ files table exists`);
      
      // Get columns
      const colResult = await client.query(`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_schema='tenant_app' AND table_name='files'
        ORDER BY ordinal_position;
      `);
      
      console.log(`   Columns: ${colResult.rows.map(r => r.column_name).join(', ')}`);
    } else {
      console.log(`\n❌ files table NOT found`);
    }
    
  } catch (err) {
    console.error('Error:', err.message);
  } finally {
    client.release();
    await pool.end();
  }
}

main();
