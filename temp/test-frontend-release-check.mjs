import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const { NodeSSH } = require('../legalcoop-api-node/node_modules/node-ssh')

const ssh = new NodeSSH()
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' })
const command = [
  "bash -lc",
  "'grep -R \"server_name .*test\\.legalcoop\\.cn\" -n /etc/nginx/sites-enabled /etc/nginx/sites-available 2>/dev/null || true;",
  "echo ====;",
  "grep -R \"root /opt/legalcoop/legalcoop-web/dist\" -n /etc/nginx/sites-enabled /etc/nginx/sites-available 2>/dev/null || true;",
  "echo ====;",
  "ls -ld /opt/legalcoop/legalcoop-web/dist;",
  "echo ====;",
  "stat -c \"%y %n\" /opt/legalcoop/legalcoop-web/dist/index.html 2>/dev/null || true'"
].join(' ')
const result = await ssh.execCommand(command)
console.log(result.stdout || result.stderr)
ssh.dispose()
