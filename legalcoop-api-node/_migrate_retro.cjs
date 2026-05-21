const SSH2 = require('ssh2');

const sqlLines = [
  "ALTER TABLE tenant_app.case_retrospectives ADD COLUMN IF NOT EXISTS rating INT NOT NULL DEFAULT 0;",
  "ALTER TABLE tenant_app.case_retrospectives ADD COLUMN IF NOT EXISTS success_tags JSONB NOT NULL DEFAULT '[]'::jsonb;",
  "ALTER TABLE tenant_app.case_retrospectives ADD COLUMN IF NOT EXISTS improvement_tags JSONB NOT NULL DEFAULT '[]'::jsonb;",
  "ALTER TABLE tenant_app.case_retrospectives ADD COLUMN IF NOT EXISTS followup_items JSONB NOT NULL DEFAULT '[]'::jsonb;",
  "ALTER TABLE tenant_app.case_retrospectives ADD COLUMN IF NOT EXISTS typical_issues TEXT NOT NULL DEFAULT '';",
];

const conn = new SSH2.Client();
conn.on('ready', () => {
  const sql = sqlLines.join('\n');
  const cmd = `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "${sql.replace(/"/g, '\\"')}"`;
  conn.exec(cmd, (err, stream) => {
    if (err) { console.error(err); conn.end(); return; }
    let out = '';
    stream.on('data', d => out += d.toString());
    stream.stderr.on('data', d => out += d.toString());
    stream.on('close', () => { console.log(out); conn.end(); });
  });
}).connect({ host:'120.26.150.161', port:22, username:'root', password:'Ckp800810' });
