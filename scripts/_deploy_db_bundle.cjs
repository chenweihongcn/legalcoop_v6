// Deploy DB-backed bundle + verify
const { Client } = require('ssh2');
const path = require('path');
const conn = new Client();
const REMOTE = '/opt/legalcoop/legalcoop-api-node';

function ssh(client, cmd) {
  return new Promise((resolve, reject) => {
    client.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let out = '', errOut = '';
      stream.on('data', d => out += d);
      stream.stderr.on('data', d => errOut += d);
      stream.on('close', () => resolve({ out, errOut }));
    });
  });
}

conn.on('ready', async () => {
  console.log('SSH connected');
  
  // Backup
  await ssh(conn, 'cp ' + REMOTE + '/vite-config-bundle.mjs ' + REMOTE + '/vite-config-bundle.mjs.bak.dbmode');
  console.log('Backup done');
  
  // SFTP upload
  conn.sftp((err, sftp) => {
    if (err) { console.error(err); conn.end(); return; }
    const bundlePath = path.join(__dirname, '..', 'legalcoop-api-node', 'vite-config-bundle.mjs');
    sftp.fastPut(bundlePath, REMOTE + '/vite-config-bundle.mjs', async (err2) => {
      if (err2) { console.error('SFTP error:', err2); conn.end(); return; }
      console.log('Bundle uploaded');
      sftp.end();
      
      // Restart PM2
      const restart = await ssh(conn, 'pm2 restart legalcoop-api 2>&1');
      console.log('PM2 restart:', restart.out.substring(0, 300));
      
      // Wait 4s then health check
      await new Promise(r => setTimeout(r, 4000));
      
      const h1 = await ssh(conn, "curl -s http://127.0.0.1:3000/api/platform/interest-rate-index 2>/dev/null | head -c 500");
      console.log('\n=== interest-rate-index API (from DB) ===');
      console.log(h1.out);
      
      const h2 = await ssh(conn, "curl -s -w '\\nHTTP_CODE:%{http_code}' http://127.0.0.1:3000/api/tenant/cases 2>/dev/null | tail -1");
      console.log('\n=== /api/tenant/cases ===');
      console.log(h2.out);
      
      // Verify DB has the LPR data
      const dbCheck = await ssh(conn, "docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c \"SELECT id, index_code, effective_date, rate_value, rate_type, term_label FROM platform_app.interest_rate_index_entries ORDER BY effective_date DESC LIMIT 5\"");
      console.log('\n=== DB: interest_rate_index_entries (top 5) ===');
      console.log(dbCheck.out);
      
      // Verify frozen columns exist
      const colCheck = await ssh(conn, "docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c \"SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_claim_items' ORDER BY ordinal_position\"");
      console.log('\n=== case_claim_items columns ===');
      console.log(colCheck.out);
      
      conn.end();
    });
  });
});

const PASSWORD = process.env.SSH_PASSWORD;
if (!PASSWORD) { console.error('Set SSH_PASSWORD'); process.exit(1); }
conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: PASSWORD });
