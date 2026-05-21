/**
 * DB Migration: add sub_type + attachment_file_id to case_fund_transactions
 * Run: node _migrate_fund.cjs
 */
const { Client: SshClient } = require('ssh2');
const conn = new SshClient();
conn.on('ready', () => {
  const cmd = 'docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT column_name FROM information_schema.columns WHERE table_schema=\'tenant_app\' AND table_name=\'cases\' ORDER BY ordinal_position"';
  conn.exec(cmd, (err, stream) => {
    if (err) { console.error(err); conn.end(); return; }
    stream.on('data', d => process.stdout.write(d));
    stream.stderr.on('data', d => process.stderr.write(d));
    stream.on('close', () => conn.end());
  });
});
conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: 'Ckp800810' });
