import { NodeSSH } from 'node-ssh';
import path from 'path';
import { fileURLToPath } from 'url';
const ssh = new NodeSSH();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function run() {
  await ssh.connect({
    host: 'legalcoop.cn',
    username: 'root',
    password: 'Ckp800810'
  });

  const localSql = path.join(__dirname, 'sql', '_verify_subject_relation_tag_remote.sql');
  const remoteSql = '/tmp/_verify_subject_relation_tag_remote.sql';
  await ssh.putFile(localSql, remoteSql);

  const r = await ssh.execCommand(`bash -lc "sudo -u postgres psql -d legalcoop -f ${remoteSql}"`);
  if (r.stdout) console.log(r.stdout);
  if (r.stderr) console.error(r.stderr);

  ssh.dispose();
}

run().catch((err) => {
  console.error(err.message || err);
  ssh.dispose();
  process.exit(1);
});
