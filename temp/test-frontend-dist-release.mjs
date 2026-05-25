import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { createRequire } from 'module'
import { fileURLToPath } from 'url'

const require = createRequire(import.meta.url)
const { NodeSSH } = require('../legalcoop-api-node/node_modules/node-ssh')

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const workspaceRoot = path.resolve(__dirname, '..')
const localDist = path.join(workspaceRoot, 'legalcoop-web', 'dist')
const localIndex = path.join(localDist, 'index.html')

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex')
}

function fileStat(filePath) {
  const stat = fs.statSync(filePath)
  return {
    path: filePath,
    size: stat.size,
    mtime: stat.mtime.toISOString(),
    hash: sha256(filePath),
  }
}

function formatStamp(date = new Date()) {
  const pad = value => String(value).padStart(2, '0')
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    'T',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('')
}

function parsePm2(stdout) {
  try {
    const list = JSON.parse(stdout)
    return list.map(item => ({
      name: item.name,
      pid: item.pid,
      pm_id: item.pm_id,
      status: item.pm2_env?.status,
      restart_time: item.pm2_env?.restart_time,
      pm_uptime: item.pm2_env?.pm_uptime,
    }))
  } catch {
    return []
  }
}

function comparablePm2(list) {
  return list.map(item => ({
    name: item.name,
    pid: item.pid,
    pm_id: item.pm_id,
    status: item.status,
    restart_time: item.restart_time,
  }))
}

async function execStrict(ssh, command, label) {
  const result = await ssh.execCommand(command)
  if (result.code !== 0) {
    throw new Error(`${label} failed: ${result.stderr || result.stdout || 'unknown error'}`)
  }
  return result.stdout
}

async function main() {
  if (!fs.existsSync(localIndex)) {
    throw new Error(`local dist missing: ${localIndex}`)
  }

  const stamp = formatStamp()
  const localMeta = fileStat(localIndex)
  const localAssetCount = fs.readdirSync(path.join(localDist, 'assets')).length
  const ssh = new NodeSSH()

  await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' })

  const testConfig = await execStrict(ssh, 'cat /etc/nginx/sites-enabled/legalcoop-test', 'read nginx test config')
  const rootMatch = testConfig.match(/root\s+([^;]+);/)
  if (!rootMatch) {
    throw new Error('cannot determine test nginx root')
  }

  const remoteRoot = rootMatch[1].trim()
  const backupRoot = `/opt/legalcoop/backups/frontend-dist-only-${stamp}`
  const remoteTemp = `${remoteRoot}.__release_${stamp}`
  const remotePrevious = `${remoteRoot}.__previous_${stamp}`

  const pm2Before = parsePm2(await execStrict(ssh, 'pm2 jlist', 'pm2 before'))
  const beforeIndexHash = await execStrict(ssh, `sha256sum ${remoteRoot}/index.html | awk '{print $1}'`, 'remote before hash')
  const beforeIndexMtime = await execStrict(ssh, `stat -c '%y' ${remoteRoot}/index.html`, 'remote before mtime')
  const beforeAssetCount = await execStrict(ssh, `find ${remoteRoot}/assets -maxdepth 1 -type f | wc -l`, 'remote before asset count')

  await execStrict(ssh, `bash -lc 'rm -rf ${remoteTemp} ${remotePrevious} ${backupRoot}; mkdir -p ${backupRoot}'`, 'prepare remote staging')
  await ssh.putDirectory(localDist, remoteTemp, {
    recursive: true,
    concurrency: 8,
    validate: itemPath => {
      const name = path.basename(itemPath)
      return !name.startsWith('.') && name !== 'node_modules'
    },
  })
  await execStrict(
    ssh,
    [
      'bash -lc',
      `'test -d ${remoteTemp} && test -f ${remoteTemp}/index.html &&`,
      ` mv ${remoteRoot} ${remotePrevious} &&`,
      ` cp -a ${remotePrevious} ${backupRoot}/dist-before &&`,
      ` mv ${remoteTemp} ${remoteRoot}'`,
    ].join(' '),
    'switch remote dist'
  )

  const afterIndexHash = await execStrict(ssh, `sha256sum ${remoteRoot}/index.html | awk '{print $1}'`, 'remote after hash')
  const afterIndexMtime = await execStrict(ssh, `stat -c '%y' ${remoteRoot}/index.html`, 'remote after mtime')
  const afterAssetCount = await execStrict(ssh, `find ${remoteRoot}/assets -maxdepth 1 -type f | wc -l`, 'remote after asset count')
  const pm2After = parsePm2(await execStrict(ssh, 'pm2 jlist', 'pm2 after'))

  const report = {
    releasedAt: new Date().toISOString(),
    host: 'legalcoop.cn',
    testBaseUrl: 'https://test.legalcoop.cn',
    remoteRoot,
    backupRoot,
    remotePrevious,
    local: {
      index: localMeta,
      assetCount: localAssetCount,
    },
    remoteBefore: {
      indexHash: beforeIndexHash.trim(),
      indexMtime: beforeIndexMtime.trim(),
      assetCount: Number(beforeAssetCount.trim()),
    },
    remoteAfter: {
      indexHash: afterIndexHash.trim(),
      indexMtime: afterIndexMtime.trim(),
      assetCount: Number(afterAssetCount.trim()),
    },
    pm2Before,
    pm2After,
    pm2Touched: JSON.stringify(comparablePm2(pm2Before)) !== JSON.stringify(comparablePm2(pm2After)),
    indexMatchesLocal: afterIndexHash.trim() === localMeta.hash,
  }

  console.log(JSON.stringify(report, null, 2))
  ssh.dispose()
}

main().catch(error => {
  console.error(error.stack || error.message)
  process.exit(1)
})
