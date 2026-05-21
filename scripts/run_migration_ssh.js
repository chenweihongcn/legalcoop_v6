/**
 * 通过 SSH 在生产服务器上执行 DB 迁移
 * 使用 ssh2 模块, 支持密码认证
 */
const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');

const SSH_HOST = process.env.PROD_SSH_HOST;
const SSH_USER = 'root';
const SSH_PASS = process.env.PROD_SSH_PASSWORD || '';
const SQL_FILE = path.join(__dirname, 'fix_prod_v013_v014.sql');

if (!SSH_PASS) { console.error('请设置 SSH_PASS 环境变量'); process.exit(1); }

const sqlContent = fs.readFileSync(SQL_FILE, 'utf8');

function sshExec(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let stdout = '', stderr = '';
      stream.on('data', d => { stdout += d; process.stdout.write(d); });
      stream.stderr.on('data', d => { stderr += d; process.stderr.write(d); });
      stream.on('close', (code) => resolve({ code, stdout, stderr }));
    });
  });
}

async function run() {
  const conn = new Client();

  await new Promise((resolve, reject) => {
    conn.on('ready', resolve);
    conn.on('error', reject);
    conn.connect({ host: SSH_HOST, port: 22, username: SSH_USER, password: SSH_PASS });
  });

  console.log('✅ SSH 连接成功\n');

  // Step 1: 上传 SQL 到 /tmp
  console.log('── 上传 SQL 文件 ──');
  await new Promise((resolve, reject) => {
    conn.sftp((err, sftp) => {
      if (err) return reject(err);
      sftp.writeFile('/tmp/fix_prod_v013_v014.sql', sqlContent, (err) => {
        if (err) return reject(err);
        console.log('✅ SQL 已上传到 /tmp/fix_prod_v013_v014.sql\n');
        resolve();
      });
    });
  });

  // Step 2: 执行 SQL
  console.log('── 执行迁移 SQL ──');
  const r1 = await sshExec(conn,
    'docker exec -i legalcoop-postgres psql -U legalcoop -d legalcoop -v ON_ERROR_STOP=1 < /tmp/fix_prod_v013_v014.sql'
  );
  console.log('\nexit code:', r1.code);

  if (r1.code !== 0) {
    console.error('❌ 迁移失败');
    conn.end();
    process.exit(1);
  }

  // Step 3: 验证
  console.log('\n── 验证结果 ──');
  await sshExec(conn,
    `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT tablename FROM pg_tables WHERE schemaname='tenant_app' ORDER BY tablename"`
  );

  await sshExec(conn,
    `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT column_name, is_nullable FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='cases' AND column_name='lifecycle_status'"`
  );

  await sshExec(conn,
    `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT relforcerowsecurity FROM pg_class WHERE relname='case_lifecycle_transitions'"`
  );

  await sshExec(conn,
    `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT policyname FROM pg_policies WHERE tablename='case_lifecycle_transitions'"`
  );

  // 检查 case_number_seq 和 next_case_no 函数
  await sshExec(conn,
    `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT proname FROM pg_proc WHERE proname='next_case_no'"`
  );

  await sshExec(conn,
    `docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "SELECT lifecycle_status, count(*) FROM tenant_app.cases GROUP BY 1 ORDER BY 1"`
  );

  // Step 4: 重启 Node.js 服务
  console.log('\n── 查找并重启 Node.js 服务 ──');
  await sshExec(conn, 'ps aux | grep -E "node|legalcoop" | grep -v grep');
  await sshExec(conn, 'systemctl restart legalcoop-node 2>/dev/null || pm2 restart all 2>/dev/null || echo "尝试手动重启..."');
  // 查看 pm2 / supervisord / docker 中的 node 进程
  await sshExec(conn, 'pm2 list 2>/dev/null || supervisorctl status 2>/dev/null || echo "未找到进程管理器"');

  console.log('\n✅ 全部完成');
  conn.end();
}

run().catch(err => { console.error('FATAL:', err.message); process.exit(1); });
