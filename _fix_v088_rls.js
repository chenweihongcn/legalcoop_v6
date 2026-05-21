// Fix RLS policy for task_comments (pg_policies uses policyname not polname)
const { NodeSSH } = require('./legalcoop-api-node/node_modules/node-ssh');
(async () => {
  const ssh = new NodeSSH();
  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });
  console.log('[SSH] Connected');

  const sql = `
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE policyname = 'task_comments_tenant_rls' AND tablename = 'task_comments'
  ) THEN
    ALTER TABLE tenant_app.task_comments ENABLE ROW LEVEL SECURITY;
    CREATE POLICY task_comments_tenant_rls ON tenant_app.task_comments
      USING ((tenant_id::text = current_setting('app.current_tenant', true)) OR (current_setting('app.platform_bypass', true) = 'true'));
  END IF;
END $$;
`;

  // Write to temp file on server
  await ssh.execCommand(`cat > /tmp/V088_fix.sql << 'EOSQL'\n${sql}\nEOSQL`);
  const r = await ssh.execCommand('PGPASSWORD=legalcoop psql -h localhost -U legalcoop -d legalcoop -f /tmp/V088_fix.sql 2>&1');
  console.log('[SQL]', r.stdout);
  if (r.stderr) console.log('[ERR]', r.stderr);

  ssh.dispose();
  console.log('[DONE]');
})();
