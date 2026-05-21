import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';

const host = process.env.SSH_HOST || 'legalcoop.cn';
const username = process.env.SSH_USER || 'root';
const password = process.env.SSH_PASSWORD || 'Ckp800810';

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
    const cmd = [
      "echo START_TEST",
      "head -c 2411536 /dev/zero > /tmp/body2m.bin",
      "c1=$(curl --max-time 20 -k -s -o /dev/null -w '%{http_code}' -X POST --data-binary @/tmp/body2m.bin https://liangjian.legalcoop.cn/api/tenant/auth/status)",
      "echo CODE_2M:$c1",
      "head -c 24070816 /dev/zero > /tmp/body24m.bin",
      "c2=$(curl --max-time 30 -k -s -o /dev/null -w '%{http_code}' -X POST --data-binary @/tmp/body24m.bin https://liangjian.legalcoop.cn/api/tenant/auth/status)",
      "echo CODE_24M:$c2",
      "echo END_TEST"
    ].join('; ');
    const r = await exec(conn, cmd);
    if (r.out) process.stdout.write(r.out + '\n');
    if (r.errOut) process.stderr.write(r.errOut + '\n');
    process.exit(typeof r.code === 'number' ? r.code : 0);
  } catch (e) {
    console.error(String(e?.message || e));
    process.exit(1);
  } finally {
    conn.end();
  }
})();
