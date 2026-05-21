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

  const DB = "docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -t -A";
  const token = (await run(`${DB} -c "SELECT config_value FROM platform_app.system_config WHERE config_key='TUSHARE_TOKEN'"`)).trim();

  // Call without specifying fields to get ALL available fields
  const curlCmd = `curl -s -X POST https://api.tushare.pro -H 'Content-Type: application/json' -d '{"api_name":"shibor_lpr","token":"${token}","params":{}}'  | python3 -c "
import sys,json
d=json.load(sys.stdin)
fields = d.get('data',{}).get('fields',[])
items = d.get('data',{}).get('items',[])
print('ALL fields:', fields)
print('total items:', len(items))
if items:
    print('first 3 rows:')
    for r in items[:3]: print(' ', r)
"`;
  const r1 = await run(curlCmd);
  console.log('=== shibor_lpr (no field filter) ===');
  console.log(r1);

  // Also try the LPR-specific API
  const curlCmd2 = `curl -s -X POST https://api.tushare.pro -H 'Content-Type: application/json' -d '{"api_name":"cn_lpr","token":"${token}","params":{}}'  | python3 -c "
import sys,json
d=json.load(sys.stdin)
print('code:', d.get('code'))
fields = d.get('data',{}).get('fields',[])
items = d.get('data',{}).get('items',[])
print('ALL fields:', fields)
print('total items:', len(items))
if items:
    print('first 3 rows:')
    for r in items[:3]: print(' ', r)
"`;
  const r2 = await run(curlCmd2);
  console.log('=== cn_lpr ===');
  console.log(r2);

  conn.end();
});

conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: process.env.SSH_PASSWORD });
