import fs from 'fs';
import pg from 'pg';
const { Client } = pg;

async function run() {
  const configs = [
    { host: 'localhost', port: 5432, user: 'legalcoop', password: 'legalcoop', database: 'legalcoop' },
    { host: 'localhost', port: 5432, user: 'postgres', password: 'postgres', database: 'legalcoop' },
    { host: '127.0.0.1', port: 5432, user: 'postgres', password: 'password', database: 'legalcoop' }
  ];

  let client;
  for (const config of configs) {
    try {
      client = new Client(config);
      await client.connect();
      console.log(`Connected with user: ${config.user}`);
      break;
    } catch (e) {
      client = null;
    }
  }

  if (!client) {
    console.error("Failed to connect to the database with any common credentials.");
    process.exit(1);
  }

  try {
    const sql = fs.readFileSync('scripts/check-rls-matrix.sql', 'utf8');
    const result = await client.query(sql);
    
    console.log("================ RLS MATRIX OUT ====================");
    console.log("schema | table_name | has_tenant_id | rls_enabled | force_rls | policy_count | has_using | has_with_check | has_bypass | bypass_detail");
    console.log("--------------------------------------------------------------------------------");
    
    for (const row of result.rows) {
      console.log(`${row.schema_name} | ${row.table_name} | ${row.has_tenant_id} | ${row.rls_enabled} | ${row.force_rls} | ${row.policy_count} | ${row.has_using} | ${row.has_with_check} | ${row.has_bypass_policy} | ${row.bypass_policy_detail}`);
    }
    console.log(`Total tables checked: ${result.rows.length}`);
    console.log("====================================================");
    
  } catch (err) {
    console.error("Error executing query:", err);
  } finally {
    await client.end();
  }
}

run();
