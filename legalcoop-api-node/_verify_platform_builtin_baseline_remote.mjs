import { NodeSSH } from 'node-ssh';

const ssh = new NodeSSH();

async function run() {
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

  const sql = [
    "SELECT 'stage' AS t, count(*)::text AS c FROM platform_app.stage_dict",
    "SELECT 'matter', count(*)::text FROM platform_app.matter_dict",
    "SELECT 'property', count(*)::text FROM platform_app.property_dict",
    "SELECT 'clue', count(*)::text FROM platform_app.clue_dict",
    "SELECT 'gate', count(*)::text FROM platform_app.stage_gate_dict",
  ].join(' UNION ALL ');

  const dbAttempts = [
    `docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -At -F '|' -c \"${sql}\"`,
    `bash -lc "sudo -u postgres psql -d legalcoop -At -F '|' -c \"${sql}\""`,
    `bash -lc "PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d legalcoop -At -F '|' -c \"${sql}\""`,
  ];
  let db = { code: 1, stdout: '', stderr: '' };
  for (const cmd of dbAttempts) {
    db = await ssh.execCommand(cmd);
    if (db.code === 0 && String(db.stdout || '').trim()) break;
  }
  console.log('DB_COUNTS');
  console.log(db.stdout || db.stderr || '<empty>');

  const login = await ssh.execCommand("curl -s -X POST http://localhost:3000/api/auth/login -H 'Content-Type: application/json' -d '{\"username\":\"admin\",\"password\":\"admin123\"}'");
  let token = '';
  try {
    const parsed = JSON.parse(String(login.stdout || '{}'));
    token = parsed.accessToken || parsed?.data?.accessToken || '';
  } catch {
    token = '';
  }

  if (!token) {
    console.log('LOGIN_FAILED');
    console.log(login.stdout || login.stderr || '<empty>');
    ssh.dispose();
    process.exit(1);
  }

  const api = await ssh.execCommand(`curl -s 'http://localhost:3000/api/tenant/dicts/properties' -H 'Authorization: Bearer ${token}'`);
  console.log('API_PROPERTIES');
  console.log(api.stdout || api.stderr || '<empty>');

  const gates = await ssh.execCommand(`curl -s 'http://localhost:3000/api/tenant/dicts/stage-gates' -H 'Authorization: Bearer ${token}'`);
  console.log('API_STAGE_GATES');
  console.log(gates.stdout || gates.stderr || '<empty>');

  ssh.dispose();
}

run().catch((err) => {
  console.error(err.message || err);
  ssh.dispose();
  process.exit(1);
});
