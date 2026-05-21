import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { Client } = require('i:/LegalCoop_v6/legalcoop-api-node/node_modules/ssh2');
const c = new Client();
c.on('ready', () => {
const sql = `PGPASSWORD=legalcoop psql -h 127.0.0.1 -U legalcoop -d legalcoop -t -A -c "SELECT '--- columns ---'; SELECT column_name, data_type FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='clue_dict' ORDER BY ordinal_position; SELECT '--- all rows ---'; SELECT * FROM tenant_app.clue_dict LIMIT 10;"`;  
  c.exec(sql, (err, stream) => {
    if (err) { console.error(err); c.end(); return; }
    let out = '';
    stream.on('data', d => out += d);
    stream.stderr.on('data', d => console.error('ERR:', d.toString()));
    stream.on('close', () => { console.log(out); c.end(); });
  });
}).connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
