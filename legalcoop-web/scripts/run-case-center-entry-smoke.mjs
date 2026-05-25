import { spawn, spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const webRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const baseUrl = process.env.CASE_CENTER_BASE_URL || 'http://127.0.0.1:5173'
const jwtSecret = process.env.JWT_SECRET || '0123456789abcdef0123456789abcdef'
const viteBin = process.platform === 'win32'
  ? path.join(webRoot, 'node_modules', '.bin', 'vite.cmd')
  : path.join(webRoot, 'node_modules', '.bin', 'vite')
const npxBin = process.platform === 'win32' ? 'npx.cmd' : 'npx'

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForUrl(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  let lastError = null
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)
      if (response.ok) return
      lastError = new Error(`unexpected status ${response.status}`)
    } catch (error) {
      lastError = error
    }
    await wait(500)
  }
  throw lastError || new Error(`timed out waiting for ${url}`)
}

function terminateProcess(child) {
  if (!child?.pid) return
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
    return
  }
  child.kill('SIGTERM')
}

function quoteWindowsArg(value) {
  const text = String(value)
  if (!/[\s"]/u.test(text)) return text
  return `"${text.replace(/"/g, '\\"')}"`
}

function spawnProcess(command, args, options = {}) {
  if (process.platform === 'win32') {
    const commandLine = [quoteWindowsArg(command), ...args.map(quoteWindowsArg)].join(' ')
    return spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', commandLine], options)
  }
  return spawn(command, args, options)
}

function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawnProcess(command, args, { stdio: 'inherit', ...options })
    child.on('error', reject)
    child.on('exit', (code) => {
      if (code === 0) {
        resolve()
        return
      }
      reject(new Error(`${command} ${args.join(' ')} exited with code ${code}`))
    })
  })
}

async function main() {
  const server = spawnProcess(viteBin, ['--host', '127.0.0.1', '--port', '5173', '--strictPort'], {
    cwd: webRoot,
    env: {
      ...process.env,
      JWT_SECRET: jwtSecret,
      VITE_LOCAL_API_PORT: '5173',
    },
    stdio: 'inherit',
  })

  try {
    await waitForUrl(baseUrl, 60_000)
    await runCommand(npxBin, [
      'playwright',
      'test',
      'e2e/case-center-entry-smoke.spec.ts',
      '--project=chromium',
      '--workers=1',
    ], {
      cwd: webRoot,
      env: {
        ...process.env,
        CASE_CENTER_BASE_URL: baseUrl,
        JWT_SECRET: jwtSecret,
      },
    })
  } finally {
    terminateProcess(server)
  }
}

main().catch((error) => {
  console.error('[case-center-smoke] failed')
  console.error(error?.stack || error?.message || String(error))
  process.exitCode = 1
})