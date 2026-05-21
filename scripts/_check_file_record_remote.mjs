import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';

const host = process.env.SSH_HOST || 'legalcoop.cn';
const username = process.env.SSH_USER || 'root';
const password = process.env.SSH_PASSWORD || 'Ckp800810';
const fileId = process.argv[2] || 'FILE-BHPZ6RP4';
const caseId = process.argv[3] || 'CASE-4Q2BRXW7';

function connect(conn) {
  return new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host, port: 22, username, password });
  });
}

function exec(conn, command) {
  return new Promise((resolve, reject) => {
    conn.exec(command, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      let errOut = '';
      stream.on('data', (d) => out += String(d));
      stream.stderr.on('data', (d) => errOut += String(d));
      stream.on('close', (code) => resolve({ code, out, errOut }));
    });
  });
}

(async () => {
  const conn = new Client();
  try {
    await connect(conn);
    async function runSql(sql) {
      const escaped = sql.replace(/"/g, '\\"');
      const attempts = [
        `docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -P pager=off -c \"${escaped}\"`,
        `sudo -u postgres psql -d legalcoop -P pager=off -c \"${escaped}\"`,
        `PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d legalcoop -P pager=off -c \"${escaped}\"`
      ];
      let last = { code: 1, out: '', errOut: 'no attempt' };
      for (const cmd of attempts) {
        const r = await exec(conn, cmd);
        if (r.code === 0) return r;
        last = r;
      }
      return last;
    }

    const sql1 = `SELECT id,tenant_id,case_id,file_name,content_type,file_size,status,object_key,created_at,updated_at FROM tenant_app.files WHERE id='${fileId}';`;
    const r1 = await runSql(sql1);
    process.stdout.write('=== FILE RECORD ===\n');
    if (r1.out) process.stdout.write(r1.out + '\n');
    if (r1.errOut) process.stderr.write(r1.errOut + '\n');

    const sql2 = `SELECT id,case_id,title,file_id,file_name,file_content_type,file_size,created_at FROM tenant_app.documents WHERE file_id='${fileId}' ORDER BY created_at DESC LIMIT 5;`;
    const r2 = await runSql(sql2);
    process.stdout.write('=== DOCUMENT LINKS ===\n');
    if (r2.out) process.stdout.write(r2.out + '\n');
    if (r2.errOut) process.stderr.write(r2.errOut + '\n');

    const sql3 = `WITH d AS (
      SELECT jsonb_array_elements(COALESCE(stage_data->'intakeFallback'->'documents', '[]'::jsonb)) AS doc
      FROM tenant_app.cases
      WHERE id='${caseId}'
    )
    SELECT doc->>'documentId' AS document_id,
           doc->>'title' AS title,
           doc->>'fileId' AS file_id,
           doc->>'fileName' AS file_name,
           doc->>'fileContentType' AS file_content_type,
           doc->>'fileSize' AS file_size,
           doc->>'createdAt' AS created_at
    FROM d
    ORDER BY doc->>'createdAt' DESC
    LIMIT 20;`;
    const r3 = await runSql(sql3);
    process.stdout.write('=== FALLBACK DOCS (stage_data.intakeFallback.documents) ===\n');
    if (r3.out) process.stdout.write(r3.out + '\n');
    if (r3.errOut) process.stderr.write(r3.errOut + '\n');

    process.exit(0);
  } catch (e) {
    console.error(String(e?.message || e));
    process.exit(1);
  } finally {
    conn.end();
  }
})();
