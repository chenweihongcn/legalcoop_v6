import { NodeSSH } from 'node-ssh';
const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
console.log('[1/3] Connected, uploading dist...');
const failed = await ssh.putDirectory('i:\\LegalCoop_v6\\legalcoop-web\\dist', '/tmp/dist_upload_p1a', {
  recursive: true, concurrency: 10,
  tick: (local, remote, err) => { if (err) console.error('FAIL:', local, err.message); }
});
console.log('[2/3] Upload done. Copying to production webroot...');
const r = await ssh.execCommand('rm -rf /opt/legalcoop/legalcoop-web/dist && cp -r /tmp/dist_upload_p1a /opt/legalcoop/legalcoop-web/dist && rm -rf /tmp/dist_upload_p1a && echo OK');
console.log(r.stdout, r.stderr);
console.log('[3/3] Frontend deployed.');
ssh.dispose();
