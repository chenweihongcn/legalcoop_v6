const { Client: SshClient } = require('ssh2');
const queries = [
  `SELECT case_title,case_no,client_name,filing_court,cause_of_action,principal_amount,stage_code FROM tenant_app.cases LIMIT 1`,
  `SELECT id,name,category,content_html FROM tenant_app.doc_templates WHERE id='TPL-001'`,
  `SELECT display_name FROM tenant_app.tenant_users LIMIT 1`,
  `SELECT tenant_name FROM tenant_app.tenants LIMIT 1`,
];
const conn = new SshClient();
conn.on('ready', () => {
  let idx = 0;
  function next() {
    if (idx >= queries.length) { conn.end(); return; }
    const sql = queries[idx];
    const cmd = `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "${sql.replace(/"/g, '\\"')}"`;
    conn.exec(cmd, (err, stream) => {
      if (err) { console.error(err.message); idx++; next(); return; }
      let out = '';
      stream.on('data', d => out += d.toString());
      stream.stderr.on('data', d => out += d.toString());
      stream.on('close', () => { console.log(`--- Q${idx+1} ---\n${out.trim()}`); idx++; next(); });
    });
  }
  next();
});
conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
