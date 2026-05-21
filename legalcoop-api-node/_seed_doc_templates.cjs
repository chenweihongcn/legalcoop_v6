/**
 * Seed 36 system document templates into doc_templates table
 * Run: node _seed_doc_templates.cjs
 */
const { Client: SshClient } = require('ssh2');
const getSystemTemplates = require('./doc_templates_data.cjs');

const templates = getSystemTemplates();
console.log(`[seed] ${templates.length} templates to insert`);

/* Build INSERT statements (one per template) */
const stmts = templates.map(t => {
  const esc = s => (s || '').replace(/'/g, "''");
  const id = esc(t.id);
  const name = esc(t.name);
  const desc = esc(t.description || '');
  const cat = esc(t.category);
  const html = esc(t.content_html);
  const vars = esc(JSON.stringify(t.variables));
  const stages = `{${t.stages.join(',')}}`;
  return `INSERT INTO tenant_app.doc_templates (id, scope, name, description, category, tags, content_html, variables, is_active)
VALUES ('${id}','system','${name}','${desc}','${cat}','${stages}','${html}','${vars}'::jsonb, TRUE)
ON CONFLICT (id) DO UPDATE SET name=EXCLUDED.name, description=EXCLUDED.description, category=EXCLUDED.category, tags=EXCLUDED.tags, content_html=EXCLUDED.content_html, variables=EXCLUDED.variables, updated_at=NOW()`;
});

/* Add count verify */
stmts.push(`SELECT count(*) AS total FROM tenant_app.doc_templates WHERE scope='system'`);

const conn = new SshClient();
conn.on('ready', () => {
  console.log('[SSH] Connected');
  let idx = 0;
  function next() {
    if (idx >= stmts.length) { console.log('[seed] All done'); conn.end(); return; }
    const sql = stmts[idx];
    const label = idx < templates.length ? `INSERT ${templates[idx].id} ${templates[idx].name}` : 'VERIFY';
    const cmd = `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "${sql.replace(/"/g, '\\"')}"`;
    conn.exec(cmd, (err, stream) => {
      if (err) { console.error(`[${label}] exec error`, err.message); idx++; next(); return; }
      let out = '';
      stream.on('data', d => out += d.toString());
      stream.stderr.on('data', d => out += d.toString());
      stream.on('close', () => {
        const ok = !out.includes('ERROR');
        console.log(`[${idx+1}/${stmts.length}] ${label}: ${ok ? 'OK' : 'FAIL'} ${out.trim().split('\n').pop()}`);
        idx++; next();
      });
    });
  }
  next();
});
conn.on('error', e => console.error('[SSH] Error', e.message));
conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
