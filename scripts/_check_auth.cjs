const { Client } = require('ssh2');
const conn = new Client();
function ssh(c, cmd) {
  return new Promise((r, j) => c.exec(cmd, (e, s) => {
    if (e) return j(e);
    let o = '';
    s.on('data', d => o += d);
    s.stderr.on('data', d => o += d);
    s.on('close', () => r(o));
  }));
}
conn.on('ready', async () => {
  // Find users
  const users = await ssh(conn, "docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c \"SELECT login_name, tenant_id FROM tenant_app.tenant_users WHERE status='ACTIVE' AND login_name IS NOT NULL LIMIT 5\"");
  console.log('Users:', users.trim());

  // Find tenants
  const tenants = await ssh(conn, "docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -t -c \"SELECT id, slug FROM platform_app.tenants LIMIT 5\"");
  console.log('Tenants:', tenants.trim());

  // Try login
  const login1 = await ssh(conn, "curl -s -X POST http://127.0.0.1:3000/api/auth/login -H 'Content-Type: application/json' -d '{\"username\":\"admin\",\"password\":\"admin123\"}'");
  console.log('\nLogin admin/admin123:', login1.substring(0, 500));

  // Try with tenantSlug
  const login2 = await ssh(conn, "curl -s -X POST http://127.0.0.1:3000/api/auth/login -H 'Content-Type: application/json' -d '{\"username\":\"admin\",\"password\":\"Ckp800810\",\"tenantSlug\":\"demo\"}'");
  console.log('\nLogin admin/Ckp800810/demo:', login2.substring(0, 500));

  conn.end();
});
conn.connect({ host: '120.26.150.161', port: 22, username: 'root', password: process.env.SSH_PASSWORD });
