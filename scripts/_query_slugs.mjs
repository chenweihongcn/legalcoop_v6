import { Client } from '../legalcoop-api-node/node_modules/ssh2/lib/index.js';

function ssh(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '';
      stream.on('data', d => out += d.toString());
      stream.stderr.on('data', d => out += d.toString());
      stream.on('close', () => resolve(out));
    });
  });
}

const conn = new Client();
await new Promise((resolve, reject) => {
  conn.on('ready', resolve);
  conn.on('error', reject);
  conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
});

const cols = await ssh(conn, `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT id, slug FROM platform_app.tenants"`);
console.log(cols);

conn.end();
