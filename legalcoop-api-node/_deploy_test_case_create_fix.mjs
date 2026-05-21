import { NodeSSH } from 'node-ssh'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ssh = new NodeSSH()

const password = process.env.SSH_PASSWORD || ''
if (!password) {
  throw new Error('Missing SSH_PASSWORD')
}

const host = process.env.DEPLOY_HOST || 'legalcoop.cn'
const username = process.env.DEPLOY_USER || 'root'
const localBundle = path.join(__dirname, 'vite-config-bundle.mjs')
const remoteBundle = '/opt/legalcoop-test/legalcoop-api-node/vite-config-bundle.mjs'
const pm2Name = 'legalcoop-api-test'

async function run() {
  await ssh.connect({ host, username, password })
  console.log('SSH connected')

  await ssh.putFile(localBundle, remoteBundle)
  console.log('bundle uploaded')

  const check = await ssh.execCommand(`node --check ${remoteBundle}`)
  if (check.stdout) console.log(check.stdout)
  if (check.stderr) console.error(check.stderr)
  if (check.code !== 0) {
    throw new Error(`remote node --check failed: ${check.code}`)
  }

  const reload = await ssh.execCommand(`cd /opt/legalcoop-test/legalcoop-api-node && pm2 startOrReload ecosystem.config.cjs --only ${pm2Name} --update-env`)
  if (reload.stdout) console.log(reload.stdout)
  if (reload.stderr) console.error(reload.stderr)
  if (reload.code !== 0) {
    throw new Error(`pm2 reload failed: ${reload.code}`)
  }

  const probe = await ssh.execCommand("bash -lc 'curl -s -o /dev/null -w \"%{http_code}\\n\" https://test.legalcoop.cn; curl -s -o /dev/null -w \"%{http_code}\\n\" http://127.0.0.1:3100/api/public/tenants/check?slug=test'")
  if (probe.stdout) console.log(probe.stdout)
  if (probe.stderr) console.error(probe.stderr)

  ssh.dispose()
}

run().catch((error) => {
  console.error(error.message || String(error))
  process.exit(1)
})