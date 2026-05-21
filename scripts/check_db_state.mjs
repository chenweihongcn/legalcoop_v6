import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';

const HOST = '120.26.150.161';
const PASSWORD = 'Ckp800810';

function ssh(client, cmd) {
  return new Promise((resolve, reject) => {
    client.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '', errOut = '';
      stream.on('data', d => out += d);
      stream.stderr.on('data', d => errOut += d);
      stream.on('close', (code) => resolve({ code, out, errOut }));
    });
  });
}

async function main() {
  const conn = new Client();
  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: HOST, port: 22, username: 'root', password: PASSWORD });
  });

  const queries = [
    "SELECT schema_name FROM information_schema.schemata ORDER BY schema_name",
    "SELECT rolname FROM pg_roles WHERE rolname LIKE 'lc%' OR rolname = 'legalcoop'",
    "SELECT tablename FROM pg_tables WHERE schemaname='tenant_app' AND tablename LIKE 'case_delay%' ORDER BY tablename",
    "SELECT tablename FROM pg_tables WHERE schemaname='tenant_app' ORDER BY tablename",
    "\\\\du"
  ];

  for (const q of queries) {
    console.log(`\n=== ${q.substring(0, 60)} ===`);
    const r = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "${q}" 2>&1`);
    console.log(r.out.trim());
  }

  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
