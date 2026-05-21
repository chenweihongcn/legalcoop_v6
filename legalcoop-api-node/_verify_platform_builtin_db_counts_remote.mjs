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

  const attempts = [
    `docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -At -F '|' -c \"${sql}\"`,
    `bash -lc "sudo -u postgres psql -d legalcoop -At -F '|' -c \"${sql}\""`,
    `bash -lc "PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d legalcoop -At -F '|' -c \"${sql}\""`,
  ];

  for (const cmd of attempts) {
    const result = await ssh.execCommand(cmd);
    if (result.code === 0) {
      console.log(result.stdout || '<empty>');
      ssh.dispose();
      return;
    }
  }

  console.error('DB count verification failed');
  ssh.dispose();
  process.exit(1);
}

run().catch((err) => {
  console.error(err.message || err);
  ssh.dispose();
  process.exit(1);
});
