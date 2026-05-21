import axios from 'axios'

const baseURL = process.env.SMOKE_BASE_URL || 'https://legalcoop.cn'
const username = process.env.SMOKE_USERNAME || ''
const password = process.env.SMOKE_PASSWORD || ''

function fail(message) {
  console.error(`FAIL: ${message}`)
  process.exit(1)
}

function pass(message) {
  console.log(`PASS: ${message}`)
}

function buildMessage(payload) {
  const code = String(payload?.code || '').trim()
  const message = String(payload?.message || '').trim()
  return [code, message].filter(Boolean).join(' ')
}

if (!username || !password) {
  fail('Missing SMOKE_USERNAME or SMOKE_PASSWORD')
}

const http = axios.create({
  baseURL,
  timeout: 15000,
  validateStatus: () => true,
})

async function login() {
  const response = await http.post('/api/auth/login', { username, password })
  if (response.status !== 200 || !response.data?.accessToken) {
    throw new Error(`tenant login failed: status=${response.status} ${buildMessage(response.data)}`.trim())
  }
  pass('tenant login is healthy')
  return String(response.data.accessToken)
}

async function verifySingleTeamBlock(accessToken) {
  const response = await http.get('/api/tenant/teams', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  const message = buildMessage(response.data)
  if (response.status !== 409) {
    throw new Error(`legacy teams endpoint status mismatch: expected 409, got ${response.status} ${message}`.trim())
  }
  if (!/SINGLE_TEAM_ONLY|单团队模型/.test(message)) {
    throw new Error(`legacy teams endpoint returned unexpected payload: ${message || JSON.stringify(response.data)}`)
  }
  pass('legacy teams endpoint is blocked by the single-team model')
}

async function verifyPublicLpr() {
  const response = await http.get('/api/platform/rates/lpr')
  if (response.status !== 200) {
    throw new Error(`public LPR endpoint failed: status=${response.status} ${buildMessage(response.data)}`.trim())
  }
  pass('public LPR endpoint is healthy')
}

(async () => {
  try {
    console.log(`Running single-team production smoke via ${baseURL}`)
    const accessToken = await login()
    await verifySingleTeamBlock(accessToken)
    await verifyPublicLpr()
    console.log('single-team production smoke completed.')
  } catch (error) {
    fail(error?.message || String(error))
  }
})()