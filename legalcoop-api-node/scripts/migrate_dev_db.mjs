import pg from 'pg';
import fs from 'fs';
import path from 'path';

const { Pool } = pg;
const pool = new Pool({
  host: 'localhost', port: 5432,
  database: 'legalcoop', user: 'legalcoop', password: 'legalcoop'
});

async function run() {
  const client = await pool.connect();
  try {
    console.log('Running V012...');
    const v12 = fs.readFileSync(path.resolve('migrations/V012__case_number_seq_and_intake_persistence.sql'), 'utf-8');
    await client.query(v12);
    
    console.log('Running V015...');
    const v15Path = path.resolve('migrations/V015__force_rls_for_case_intake_tables.sql');
    if (fs.existsSync(v15Path)) {
        const v15 = fs.readFileSync(v15Path, 'utf-8');
        await client.query(v15);
    } else {
        console.log('V015 not found locally, skipping.');
    }
    
    console.log('Running V016...');
    const v16Path = path.resolve('migrations/V016__add_emergency_contacts_to_subjects.sql');
    if (fs.existsSync(v16Path)) {
        const v16 = fs.readFileSync(v16Path, 'utf-8');
        await client.query(v16);
    } else {
        console.log('V016 not found locally, skipping.');
    }

    console.log('Running V017...');
    const v17Path = path.resolve('migrations/V017__create_case_preservations.sql');
    if (fs.existsSync(v17Path)) {
        const v17 = fs.readFileSync(v17Path, 'utf-8');
        await client.query(v17);
    } else {
        console.log('V017 not found locally, skipping.');
    }
    
    console.log('Migrations applied completely ✅');
  } catch (e) {
    console.error('Migration failed:', e);
  } finally {
    client.release();
    pool.end();
  }
}

run();
