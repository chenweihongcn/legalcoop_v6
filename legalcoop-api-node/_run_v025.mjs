import pg from 'pg';
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sql = fs.readFileSync(path.join(__dirname, 'migrations/V025__subject_profile_model_v17.sql'), 'utf8');
console.log('SQL length:', sql.length);
const c = new pg.Client({ host: 'legalcoop.cn', port: 5432, user: 'legalcoop', password: 'legalcoop', database: 'legalcoop' });
try {
  await c.connect();
  console.log('Connected');
  await c.query(sql);
  console.log('V025 migration SUCCESS');
  const r1 = await c.query("SELECT count(*) AS cnt FROM information_schema.tables WHERE table_schema='tenant_app' AND table_name IN ('subject_profile','case_subject_relation')");
  console.log('New tables count:', r1.rows[0].cnt);
  const r2 = await c.query('SELECT count(*) AS cnt FROM tenant_app.subject_profile');
  console.log('subject_profile rows:', r2.rows[0].cnt);
  const r3 = await c.query('SELECT count(*) AS cnt FROM tenant_app.case_subject_relation');
  console.log('case_subject_relation rows:', r3.rows[0].cnt);
} catch(e) {
  console.error('Migration error:', e.message);
} finally {
  await c.end();
  console.log('Done');
}
