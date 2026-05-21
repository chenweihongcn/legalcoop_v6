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

  // Check specific tables from later migrations
  const checks = [
    ["asset_clues (V9600)", "SELECT to_regclass('tenant_app.asset_clues')"],
    ["case_delay_rules (V9800)", "SELECT to_regclass('tenant_app.case_delay_rules')"],
    ["case_delay_debts (V9800)", "SELECT to_regclass('tenant_app.case_delay_debts')"],
    ["case_delay_payment_events (V9800)", "SELECT to_regclass('tenant_app.case_delay_payment_events')"],
    ["case_participant_roles (V0100)", "SELECT to_regclass('tenant_app.case_participant_roles')"],
    ["case_stage_records (V0200)", "SELECT to_regclass('tenant_app.case_stage_records')"],
    ["task_center tables (V0300)", "SELECT to_regclass('tenant_app.case_tasks')"],
    ["platform_app tables count", "SELECT count(*) FROM pg_tables WHERE schemaname='platform_app'"],
    ["ops_app tables count", "SELECT count(*) FROM pg_tables WHERE schemaname='ops_app'"],
    ["platform_app tables", "SELECT tablename FROM pg_tables WHERE schemaname='platform_app' ORDER BY tablename"],
    ["ops_app tables", "SELECT tablename FROM pg_tables WHERE schemaname='ops_app' ORDER BY tablename"],
  ];

  for (const [label, q] of checks) {
    const r = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c "${q}" 2>&1`);
    console.log(`${label}: ${r.out.trim()}`);
  }

  conn.end();
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });
