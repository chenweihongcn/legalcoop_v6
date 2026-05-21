import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';

const conn = new Client();
conn.on('ready', async () => {
  function run(cmd) {
    return new Promise((resolve, reject) => {
      conn.exec(cmd, (err, stream) => {
        if (err) return reject(err);
        let out = '';
        stream.on('data', d => out += d);
        stream.stderr.on('data', d => {});
        stream.on('close', () => resolve(out));
      });
    });
  }

  // Check what the API actually returns
  const r = await run('curl -s "http://127.0.0.1:3000/api/platform/interest-rate-index?indexCode=LPR_5Y&page=1&pageSize=3"');
  console.log('=== API response (5Y, 3 items) ===');
  console.log(r);

  conn.end();
});

conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: process.env.SSH_PASSWORD });
