<script setup lang="ts">
import { ref, onMounted } from 'vue'
import axios from 'axios'
import { platformSystemConfigApi } from '../../api/platform'

const activeTab = ref<'users' | 'logs' | 'proxy'>('users')

// ── Admin Users ──
interface Admin { id: string; username: string; email: string | null; roleCode: string; roleName: string; status: string; lastLoginAt: string | null; createdAt: string | null }
const admins = ref<Admin[]>([])
const adminLoading = ref(false)
const adminError = ref('')

async function loadAdmins() {
  adminLoading.value = true; adminError.value = ''
  try {
    const token = localStorage.getItem('lc_platform_token') || ''
    const res = await axios.get('/api/platform/admins', { headers: { Authorization: `Bearer ${token}` } })
    admins.value = res.data.data || []
  } catch (e: any) { adminError.value = e?.response?.data?.message || e?.message || '管理员列表加载失败' }
  finally { adminLoading.value = false }
}

// Create admin
const showCreateModal = ref(false)
const createForm = ref({ username: '', password: '', email: '', roleId: 'PROLE-001' })
const createMsg = ref('')
const createLoading = ref(false)

async function handleCreateAdmin() {
  createMsg.value = ''
  if (!createForm.value.username.trim() || !createForm.value.password.trim()) { createMsg.value = '用户名和密码不能为空'; return }
  if (createForm.value.password.length < 6) { createMsg.value = '密码至少6位'; return }
  createLoading.value = true
  try {
    const token = localStorage.getItem('lc_platform_token') || ''
    await axios.post('/api/platform/admins', createForm.value, { headers: { Authorization: `Bearer ${token}` } })
    showCreateModal.value = false
    createForm.value = { username: '', password: '', email: '', roleId: 'PROLE-001' }
    await loadAdmins()
  } catch (e: any) { createMsg.value = e?.response?.data?.message || '创建失败' }
  finally { createLoading.value = false }
}

const statusMsg = ref('')

async function toggleStatus(admin: Admin) {
  const newStatus = admin.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'
  statusMsg.value = ''
  try {
    const token = localStorage.getItem('lc_platform_token') || ''
    await axios.patch(`/api/platform/admins/${admin.id}/status`, { status: newStatus }, { headers: { Authorization: `Bearer ${token}` } })
    admin.status = newStatus
  } catch (e: any) { statusMsg.value = e?.response?.data?.message || '状态更新失败'; setTimeout(() => { statusMsg.value = '' }, 3000) }
}

// Reset password
const showResetPwdModal = ref(false)
const resetTarget = ref<Admin | null>(null)
const newPassword = ref('')
const resetMsg = ref('')

async function handleResetPassword() {
  resetMsg.value = ''
  if (!newPassword.value || newPassword.value.length < 6) { resetMsg.value = '密码至少6位'; return }
  try {
    const token = localStorage.getItem('lc_platform_token') || ''
    await axios.post(`/api/platform/admins/${resetTarget.value?.id}/reset-password`, { newPassword: newPassword.value }, { headers: { Authorization: `Bearer ${token}` } })
    resetMsg.value = '✅ 密码已重置'
    setTimeout(() => { showResetPwdModal.value = false; newPassword.value = ''; resetMsg.value = '' }, 1200)
  } catch (e: any) { resetMsg.value = e?.response?.data?.message || '操作失败' }
}

// Edit email
const showEmailModal = ref(false)
const emailTarget = ref<Admin | null>(null)
const newEmail = ref('')
const emailMsg = ref('')

async function handleUpdateEmail() {
  emailMsg.value = ''
  if (!newEmail.value.trim()) { emailMsg.value = '邮箱不能为空'; return }
  try {
    const token = localStorage.getItem('lc_platform_token') || ''
    await axios.put(`/api/platform/admins/${emailTarget.value?.id}/email`, { email: newEmail.value.trim() }, { headers: { Authorization: `Bearer ${token}` } })
    emailMsg.value = '✅ 邮箱已更新'
    await loadAdmins()
    setTimeout(() => { showEmailModal.value = false; newEmail.value = ''; emailMsg.value = '' }, 1000)
  } catch (e: any) { emailMsg.value = e?.response?.data?.message || '操作失败' }
}

// ── Login Logs ──
interface LogEntry { id: string; userType: string; userId: string; username: string; loginMethod: string; ipAddress: string; userAgent: string; result: string; failReason: string; tenantId: string; tenantName: string; createdAt: string }
const logs = ref<LogEntry[]>([])
const logLoading = ref(false)
const logError = ref('')
const logTotal = ref(0)
const logPage = ref(1)
const logFilter = ref({ userType: '', username: '', result: '' })

async function loadLogs() {
  logLoading.value = true; logError.value = ''
  try {
    const token = localStorage.getItem('lc_platform_token') || ''
    const params = new URLSearchParams()
    params.set('pageNo', String(logPage.value))
    params.set('pageSize', '30')
    if (logFilter.value.userType) params.set('userType', logFilter.value.userType)
    if (logFilter.value.username) params.set('username', logFilter.value.username)
    if (logFilter.value.result) params.set('result', logFilter.value.result)
    const res = await axios.get(`/api/platform/login-logs?${params}`, { headers: { Authorization: `Bearer ${token}` } })
    const data = res.data.data
    logs.value = data.items || []
    logTotal.value = data.total || 0
  } catch (e: any) { logError.value = e?.response?.data?.message || e?.message || '登录日志加载失败' }
  finally { logLoading.value = false }
}

function searchLogs() { logPage.value = 1; loadLogs() }
function logPageChange(dir: number) { logPage.value += dir; loadLogs() }
function fmt(d: string | null) { return d ? new Date(d).toLocaleString('zh-CN') : '-' }
function methodLabel(m: string) { return m === 'email_code' ? '📧 邮箱验证码' : '🔑 密码' }
function resultBadge(r: string) { return r === 'SUCCESS' ? '✅' : '❌' }

// ── AI Proxy Config ──
type ProxyType = 'HTTP' | 'SOCKS5'
const proxyLoading = ref(false)
const proxySaving = ref(false)
const proxyTesting = ref<ProxyType | ''>('')
const proxyMsg = ref('')
const proxyEnabled = ref(false)
const proxyActiveType = ref<ProxyType>('HTTP')
const proxyTimeoutMs = ref(15000)

const httpProxy = ref({ host: '', port: 7890, username: '', password: '' })
const socks5Proxy = ref({ host: '', port: 7891, username: '', password: '' })

const openAiApiKey = ref('')
const openAiBaseUrl = ref('https://api.openai.com/v1')
const openAiModel = ref('gpt-4.1-mini')

const proxyTestResult = ref<{ reachable: boolean; statusCode?: number; activeType?: string; proxyHost?: string | null; proxyPort?: number | null; message?: string } | null>(null)

function cfgVal(rows: Array<{ configKey: string; configValue: string }>, key: string, dft = '') {
  return rows.find(r => r.configKey === key)?.configValue || dft
}

function parseNum(v: string, dft: number) {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : dft
}

function normalizeProxyHost(v: string) {
  return String(v || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^socks5?:\/\//i, '')
    .replace(/\/.*$/, '')
}

function boolStr(v: boolean) { return v ? 'true' : 'false' }

function isMasked(v: string) {
  return v.includes('****')
}

async function loadProxyConfig() {
  proxyLoading.value = true
  proxyMsg.value = ''
  try {
    const keys = [
      'OPENAI_API_KEY',
      'OPENAI_PROXY_ENABLED', 'OPENAI_PROXY_ACTIVE_TYPE', 'OPENAI_PROXY_TIMEOUT_MS',
      'OPENAI_HTTP_PROXY_HOST', 'OPENAI_HTTP_PROXY_PORT', 'OPENAI_HTTP_PROXY_USERNAME', 'OPENAI_HTTP_PROXY_PASSWORD',
      'OPENAI_SOCKS5_PROXY_HOST', 'OPENAI_SOCKS5_PROXY_PORT', 'OPENAI_SOCKS5_PROXY_USERNAME', 'OPENAI_SOCKS5_PROXY_PASSWORD',
      'OPENAI_BASE_URL', 'OPENAI_MODEL'
    ]
    const rows = await platformSystemConfigApi.list(keys)
    openAiApiKey.value = cfgVal(rows, 'OPENAI_API_KEY', '')
    proxyEnabled.value = ['true', '1', 'yes', 'on'].includes(cfgVal(rows, 'OPENAI_PROXY_ENABLED', 'false').toLowerCase())
    proxyActiveType.value = cfgVal(rows, 'OPENAI_PROXY_ACTIVE_TYPE', 'HTTP').toUpperCase() === 'SOCKS5' ? 'SOCKS5' : 'HTTP'
    proxyTimeoutMs.value = parseNum(cfgVal(rows, 'OPENAI_PROXY_TIMEOUT_MS', '15000'), 15000)

    httpProxy.value.host = cfgVal(rows, 'OPENAI_HTTP_PROXY_HOST', '')
    httpProxy.value.port = parseNum(cfgVal(rows, 'OPENAI_HTTP_PROXY_PORT', '7890'), 7890)
    httpProxy.value.username = cfgVal(rows, 'OPENAI_HTTP_PROXY_USERNAME', '')
    httpProxy.value.password = cfgVal(rows, 'OPENAI_HTTP_PROXY_PASSWORD', '')

    socks5Proxy.value.host = cfgVal(rows, 'OPENAI_SOCKS5_PROXY_HOST', '')
    socks5Proxy.value.port = parseNum(cfgVal(rows, 'OPENAI_SOCKS5_PROXY_PORT', '7891'), 7891)
    socks5Proxy.value.username = cfgVal(rows, 'OPENAI_SOCKS5_PROXY_USERNAME', '')
    socks5Proxy.value.password = cfgVal(rows, 'OPENAI_SOCKS5_PROXY_PASSWORD', '')

    openAiBaseUrl.value = cfgVal(rows, 'OPENAI_BASE_URL', openAiBaseUrl.value)
    openAiModel.value = cfgVal(rows, 'OPENAI_MODEL', openAiModel.value)
  } catch (e: any) {
    proxyMsg.value = e?.response?.data?.message || e?.message || '代理配置加载失败'
  } finally {
    proxyLoading.value = false
  }
}

async function saveProxyConfig() {
  proxySaving.value = true
  proxyMsg.value = ''
  try {
    const items: Array<{ configKey: string; configValue: string; description?: string }> = [
      { configKey: 'OPENAI_BASE_URL', configValue: openAiBaseUrl.value.trim() || 'https://api.openai.com/v1', description: 'OpenAI API Base URL' },
      { configKey: 'OPENAI_MODEL', configValue: openAiModel.value.trim() || 'gpt-4.1-mini', description: 'OpenAI 模型名' },
      { configKey: 'OPENAI_PROXY_ENABLED', configValue: boolStr(proxyEnabled.value), description: 'OpenAI 出网代理总开关' },
      { configKey: 'OPENAI_PROXY_ACTIVE_TYPE', configValue: proxyActiveType.value, description: '当前生效代理类型 HTTP/SOCKS5' },
      { configKey: 'OPENAI_PROXY_TIMEOUT_MS', configValue: String(proxyTimeoutMs.value || 15000), description: 'OpenAI 代理请求超时毫秒' },
      { configKey: 'OPENAI_HTTP_PROXY_HOST', configValue: normalizeProxyHost(httpProxy.value.host), description: 'HTTP 代理地址' },
      { configKey: 'OPENAI_HTTP_PROXY_PORT', configValue: String(httpProxy.value.port || 0), description: 'HTTP 代理端口' },
      { configKey: 'OPENAI_HTTP_PROXY_USERNAME', configValue: httpProxy.value.username.trim(), description: 'HTTP 代理用户名' },
      { configKey: 'OPENAI_SOCKS5_PROXY_HOST', configValue: normalizeProxyHost(socks5Proxy.value.host), description: 'SOCKS5 代理地址' },
      { configKey: 'OPENAI_SOCKS5_PROXY_PORT', configValue: String(socks5Proxy.value.port || 0), description: 'SOCKS5 代理端口' },
      { configKey: 'OPENAI_SOCKS5_PROXY_USERNAME', configValue: socks5Proxy.value.username.trim(), description: 'SOCKS5 代理用户名' }
    ]

    if (openAiApiKey.value.trim() && !isMasked(openAiApiKey.value.trim())) {
      items.unshift({ configKey: 'OPENAI_API_KEY', configValue: openAiApiKey.value.trim(), description: '平台级 OpenAI API Key（全团队/全用户共用）' })
    }
    if (httpProxy.value.password.trim() && !isMasked(httpProxy.value.password.trim())) {
      items.push({ configKey: 'OPENAI_HTTP_PROXY_PASSWORD', configValue: httpProxy.value.password.trim(), description: 'HTTP 代理密码（敏感）' })
    }
    if (socks5Proxy.value.password.trim() && !isMasked(socks5Proxy.value.password.trim())) {
      items.push({ configKey: 'OPENAI_SOCKS5_PROXY_PASSWORD', configValue: socks5Proxy.value.password.trim(), description: 'SOCKS5 代理密码（敏感）' })
    }

    await platformSystemConfigApi.setBatch(items)
    proxyMsg.value = '✅ 代理配置已保存'
    await loadProxyConfig()
  } catch (e: any) {
    proxyMsg.value = e?.response?.data?.message || e?.message || '保存失败'
  } finally {
    proxySaving.value = false
  }
}

async function testProxy(type: ProxyType) {
  proxyTesting.value = type
  proxyMsg.value = ''
  proxyTestResult.value = null
  try {
    const target = type === 'SOCKS5' ? socks5Proxy.value : httpProxy.value
    const result = await platformSystemConfigApi.proxyTest({
      proxyEnabled: proxyEnabled.value,
      activeType: type,
      host: normalizeProxyHost(target.host),
      port: Number(target.port),
      username: target.username,
      password: !isMasked(target.password) ? target.password : '',
      timeoutMs: Number(proxyTimeoutMs.value || 15000),
      baseUrl: openAiBaseUrl.value,
      model: openAiModel.value
    })
    proxyTestResult.value = {
      reachable: !!result?.reachable,
      statusCode: result?.statusCode,
      activeType: result?.activeType,
      proxyHost: result?.proxyHost,
      proxyPort: result?.proxyPort,
      message: result?.reachable ? '连接成功' : '连接失败'
    }
    proxyMsg.value = result?.reachable ? '✅ 代理连通性测试通过' : '❌ 代理连通性测试失败'
  } catch (e: any) {
    proxyTestResult.value = { reachable: false, message: e?.response?.data?.message || e?.message || '测试失败' }
    proxyMsg.value = `❌ ${proxyTestResult.value.message}`
  } finally {
    proxyTesting.value = ''
  }
}

onMounted(() => { loadAdmins(); loadLogs(); loadProxyConfig() })
</script>

<template>
  <div class="security-page">
    <h1 class="page-title">🔐 安全管理</h1>

    <!-- Tabs -->
    <div class="tabs">
      <button :class="{ active: activeTab === 'users' }" @click="activeTab = 'users'">👥 用户管理</button>
      <button :class="{ active: activeTab === 'logs' }" @click="activeTab = 'logs'">📋 登录日志</button>
      <button :class="{ active: activeTab === 'proxy' }" @click="activeTab = 'proxy'">🌐 AI出网代理</button>
    </div>

    <!-- Users Tab -->
    <div v-if="activeTab === 'users'" class="tab-content">
      <div class="toolbar">
        <span class="toolbar-title">平台管理员（{{ admins.length }}）</span>
        <button class="btn-primary" @click="showCreateModal = true">+ 添加管理员</button>
      </div>
      <div v-if="adminError" class="section-error">{{ adminError }} <button class="btn-retry-sm" @click="loadAdmins">重试</button></div>
      <div v-if="statusMsg" class="section-error">{{ statusMsg }}</div>
      <table v-if="!adminError" class="data-table">
        <thead>
          <tr><th>用户名</th><th>邮箱</th><th>角色</th><th>状态</th><th>最后登录</th><th>创建时间</th><th>操作</th></tr>
        </thead>
        <tbody>
          <tr v-for="a in admins" :key="a.id">
            <td class="cell-name">{{ a.username }}</td>
            <td>{{ a.email || '—' }}</td>
            <td><span class="role-badge">{{ a.roleName }}</span></td>
            <td><span class="status-dot" :class="a.status === 'ACTIVE' ? 'active' : 'disabled'">{{ a.status === 'ACTIVE' ? '正常' : '已禁用' }}</span></td>
            <td>{{ fmt(a.lastLoginAt) }}</td>
            <td>{{ fmt(a.createdAt) }}</td>
            <td class="cell-actions">
              <button class="btn-sm" @click="emailTarget = a; newEmail = a.email || ''; showEmailModal = true">邮箱</button>
              <button class="btn-sm" @click="resetTarget = a; showResetPwdModal = true">重置密码</button>
              <button class="btn-sm" :class="a.status === 'ACTIVE' ? 'danger' : 'success'" @click="toggleStatus(a)">
                {{ a.status === 'ACTIVE' ? '禁用' : '启用' }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Logs Tab -->
    <div v-if="activeTab === 'logs'" class="tab-content">
      <div class="toolbar">
        <select v-model="logFilter.userType" class="filter-select">
          <option value="">全部来源</option>
          <option value="platform">平台端</option>
          <option value="tenant">团队端</option>
        </select>
        <select v-model="logFilter.result" class="filter-select">
          <option value="">全部结果</option>
          <option value="SUCCESS">成功</option>
          <option value="FAILED">失败</option>
        </select>
        <input v-model="logFilter.username" class="filter-input" placeholder="搜索用户名..." @keyup.enter="searchLogs" />
        <button class="btn-primary" @click="searchLogs">查询</button>
        <span class="toolbar-total">共 {{ logTotal }} 条</span>
      </div>
      <div v-if="logError" class="section-error">{{ logError }} <button class="btn-retry-sm" @click="loadLogs">重试</button></div>
      <table v-if="!logError" class="data-table">
        <thead>
          <tr><th>时间</th><th>来源</th><th>用户</th><th>方式</th><th>结果</th><th>失败原因</th><th>IP</th><th>租户</th></tr>
        </thead>
        <tbody>
          <tr v-for="l in logs" :key="l.id">
            <td>{{ fmt(l.createdAt) }}</td>
            <td><span class="source-badge" :class="l.userType">{{ l.userType === 'platform' ? '平台' : '团队' }}</span></td>
            <td class="cell-name">{{ l.username }}</td>
            <td>{{ methodLabel(l.loginMethod) }}</td>
            <td>{{ resultBadge(l.result) }}</td>
            <td class="cell-reason">{{ l.failReason || '-' }}</td>
            <td class="cell-ip">{{ l.ipAddress || '-' }}</td>
            <td>{{ l.tenantName || '-' }}</td>
          </tr>
          <tr v-if="!logs.length"><td colspan="8" class="empty">暂无数据</td></tr>
        </tbody>
      </table>
      <div class="pagination" v-if="logTotal > 30">
        <button :disabled="logPage <= 1" @click="logPageChange(-1)">上一页</button>
        <span>第 {{ logPage }} 页</span>
        <button :disabled="logPage * 30 >= logTotal" @click="logPageChange(1)">下一页</button>
      </div>
    </div>

    <!-- Proxy Tab -->
    <div v-if="activeTab === 'proxy'" class="tab-content">
      <div class="toolbar">
        <span class="toolbar-title">OpenAI 出网代理配置</span>
        <button class="btn-primary" :disabled="proxySaving || proxyLoading" @click="saveProxyConfig">{{ proxySaving ? '保存中...' : '保存配置' }}</button>
      </div>

      <div class="proxy-global">
        <div class="proxy-shared-note">
          平台级共享配置：这里维护的 OpenAI Key、Base URL 和代理，会对所有团队、所有用户的 AI 文书能力统一生效。
        </div>
        <div class="form-grid global-grid">
          <div class="form-group global-span-2">
            <label>OpenAI API Key</label>
            <input v-model="openAiApiKey" type="password" placeholder="sk-...，留空则继续使用当前已保存值" />
          </div>
          <div class="form-group">
            <label>OpenAI Base URL</label>
            <input v-model="openAiBaseUrl" placeholder="https://api.openai.com/v1" />
          </div>
          <div class="form-group">
            <label>OpenAI 模型</label>
            <input v-model="openAiModel" placeholder="gpt-4.1-mini" />
          </div>
        </div>
        <label class="proxy-check"><input v-model="proxyEnabled" type="checkbox" /> 启用代理出网</label>
        <div class="form-grid">
          <div class="form-group">
            <label>当前生效类型</label>
            <select v-model="proxyActiveType">
              <option value="HTTP">HTTP / HTTPS</option>
              <option value="SOCKS5">SOCKS5</option>
            </select>
          </div>
          <div class="form-group">
            <label>超时（毫秒）</label>
            <input v-model="proxyTimeoutMs" type="number" min="3000" step="1000" />
          </div>
        </div>
      </div>

      <div class="proxy-sections">
        <section class="proxy-card">
          <div class="proxy-card-head">
            <h3>HTTP / HTTPS 代理</h3>
            <button class="btn-sm success" :disabled="proxyTesting === 'HTTP'" @click="testProxy('HTTP')">{{ proxyTesting === 'HTTP' ? '测试中...' : '测试连接' }}</button>
          </div>
          <div class="form-grid">
            <div class="form-group"><label>Host</label><input v-model="httpProxy.host" placeholder="127.0.0.1" /></div>
            <div class="form-group"><label>Port</label><input v-model="httpProxy.port" type="number" min="1" max="65535" /></div>
            <div class="form-group"><label>Username</label><input v-model="httpProxy.username" placeholder="可选" /></div>
            <div class="form-group"><label>Password</label><input v-model="httpProxy.password" type="password" placeholder="可选" /></div>
          </div>
        </section>

        <section class="proxy-card">
          <div class="proxy-card-head">
            <h3>SOCKS5 代理</h3>
            <button class="btn-sm success" :disabled="proxyTesting === 'SOCKS5'" @click="testProxy('SOCKS5')">{{ proxyTesting === 'SOCKS5' ? '测试中...' : '测试连接' }}</button>
          </div>
          <div class="form-grid">
            <div class="form-group"><label>Host</label><input v-model="socks5Proxy.host" placeholder="127.0.0.1" /></div>
            <div class="form-group"><label>Port</label><input v-model="socks5Proxy.port" type="number" min="1" max="65535" /></div>
            <div class="form-group"><label>Username</label><input v-model="socks5Proxy.username" placeholder="可选" /></div>
            <div class="form-group"><label>Password</label><input v-model="socks5Proxy.password" type="password" placeholder="可选" /></div>
          </div>
        </section>
      </div>

      <div v-if="proxyMsg" class="proxy-msg" :class="{ ok: proxyMsg.includes('✅'), err: proxyMsg.includes('❌') }">{{ proxyMsg }}</div>
      <div v-if="proxyTestResult" class="proxy-test-result">
        <div>结果：{{ proxyTestResult.reachable ? '可达' : '不可达' }}</div>
        <div v-if="proxyTestResult.statusCode">HTTP 状态：{{ proxyTestResult.statusCode }}</div>
        <div v-if="proxyTestResult.activeType">类型：{{ proxyTestResult.activeType }}</div>
        <div v-if="proxyTestResult.proxyHost">代理：{{ proxyTestResult.proxyHost }}:{{ proxyTestResult.proxyPort }}</div>
      </div>
    </div>

    <!-- Create Admin Modal -->
    <div v-if="showCreateModal" class="modal-overlay" @click.self="showCreateModal = false">
      <div class="modal-box">
        <h3>添加管理员</h3>
        <div class="form-group"><label>用户名</label><input v-model="createForm.username" placeholder="登录用户名" /></div>
        <div class="form-group"><label>密码</label><input v-model="createForm.password" type="password" placeholder="至少6位" /></div>
        <div class="form-group"><label>邮箱（可选）</label><input v-model="createForm.email" placeholder="用于验证码登录" /></div>
        <div v-if="createMsg" class="modal-err">{{ createMsg }}</div>
        <div class="modal-actions">
          <button class="btn-cancel" @click="showCreateModal = false">取消</button>
          <button class="btn-confirm" :disabled="createLoading" @click="handleCreateAdmin">{{ createLoading ? '创建中...' : '创建' }}</button>
        </div>
      </div>
    </div>

    <!-- Reset Password Modal -->
    <div v-if="showResetPwdModal" class="modal-overlay" @click.self="showResetPwdModal = false">
      <div class="modal-box">
        <h3>重置密码 — {{ resetTarget?.username }}</h3>
        <div class="form-group"><label>新密码</label><input v-model="newPassword" type="password" placeholder="至少6位" /></div>
        <div v-if="resetMsg" class="modal-msg" :class="{ success: resetMsg.includes('✅') }">{{ resetMsg }}</div>
        <div class="modal-actions">
          <button class="btn-cancel" @click="showResetPwdModal = false">取消</button>
          <button class="btn-confirm" @click="handleResetPassword">确认重置</button>
        </div>
      </div>
    </div>

    <!-- Email Modal -->
    <div v-if="showEmailModal" class="modal-overlay" @click.self="showEmailModal = false">
      <div class="modal-box">
        <h3>修改邮箱 — {{ emailTarget?.username }}</h3>
        <div class="form-group"><label>新邮箱</label><input v-model="newEmail" placeholder="email@example.com" /></div>
        <div v-if="emailMsg" class="modal-msg" :class="{ success: emailMsg.includes('✅') }">{{ emailMsg }}</div>
        <div class="modal-actions">
          <button class="btn-cancel" @click="showEmailModal = false">取消</button>
          <button class="btn-confirm" @click="handleUpdateEmail">保存</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.security-page { color: #333333; max-width: 1200px; margin: 0 auto; }
.page-title { font-size: 18px; margin: 0 0 16px; font-weight: 600; color: #111111; }

/* Tabs */
.tabs { display: flex; gap: 24px; border-bottom: 1px solid #ebeef5; margin-bottom: 16px; }
.tabs button {
  padding: 10px 0; border: none; background: none; color: #666666; font-size: 14px; font-weight: 500;
  cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; transition: all 0.2s;
}
.tabs button.active { color: #0064c8; border-bottom-color: #0064c8; font-weight: 600; }
.tabs button:hover { color: #0064c8; }

.tab-content { animation: fadeIn 0.2s ease; }
@keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

/* Toolbar */
.toolbar { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
.toolbar-title { font-size: 14px; font-weight: 600; flex: 1; color: #111111; }
.toolbar-total { font-size: 12px; color: #888888; margin-left: auto; }
.filter-select, .filter-input {
  padding: 6px 12px; background: #ffffff; border: 1px solid #dcdfe6;
  border-radius: 2px; color: #333333; font-size: 12px; transition: border-color 0.2s;
}
.filter-input { width: 160px; }
.filter-select:focus, .filter-input:focus { outline: none; border-color: #0064c8; }

.btn-primary {
  padding: 6px 16px; background: #0064c8; border: 1px solid #0064c8;
  border-radius: 2px; color: white; font-size: 12px; cursor: pointer; transition: all 0.2s;
}
.btn-primary:hover { background: #004ea1; border-color: #004ea1; }

.proxy-global {
  border: 1px solid #ebeef5;
  border-radius: 4px;
  padding: 12px;
  margin-bottom: 12px;
  background: #ffffff;
}
.proxy-shared-note {
  margin-bottom: 12px;
  padding: 10px 12px;
  border-radius: 4px;
  background: #f5f7fa;
  color: #555;
  font-size: 12px;
  line-height: 1.6;
}
.proxy-check { display: inline-flex; align-items: center; gap: 8px; font-size: 13px; margin-bottom: 10px; color: #111111; }
.proxy-sections { display: grid; gap: 12px; }
.proxy-card { border: 1px solid #ebeef5; border-radius: 4px; background: #ffffff; padding: 12px; }
.proxy-card-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.proxy-card-head h3 { margin: 0; font-size: 14px; color: #111111; }
.form-grid { display: grid; grid-template-columns: repeat(2, minmax(220px, 1fr)); gap: 10px; }
.global-grid { margin-bottom: 10px; }
.global-span-2 { grid-column: span 2; }
.proxy-msg { margin-top: 10px; font-size: 13px; }
.proxy-msg.ok { color: #067647; }
.proxy-msg.err { color: #d93026; }
.proxy-test-result {
  margin-top: 8px;
  font-size: 12px;
  color: #555;
  border-left: 3px solid #dcdfe6;
  padding-left: 10px;
}

/* Table */
.data-table { width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid #ebeef5; border-bottom: none; }
.data-table th {
  text-align: left; padding: 10px 16px; border-bottom: 1px solid #ebeef5; background: #f5f7fa;
  color: #73777a; font-weight: 500;
}
.data-table td { padding: 10px 16px; border-bottom: 1px solid #ebeef5; background: #ffffff; }
.data-table tr:hover td { background: #f5f7fa; }
.cell-name { font-weight: 500; color: #111111; }
.cell-reason { color: #d93026; }
.cell-ip { font-family: Courier, monospace; color: #888888; }
.cell-actions { display: flex; gap: 8px; }
.empty { text-align: center; color: #888888; padding: 60px !important; }
.section-error { color: #d93026; font-size: 13px; padding: 12px 0; display: flex; align-items: center; gap: 8px; }
.btn-retry-sm { border: 1px solid #dcdfe6; border-radius: 2px; padding: 2px 8px; font-size: 12px; cursor: pointer; background: #ffffff; color: #333333; }
.btn-retry-sm:hover { border-color: #0064c8; color: #0064c8; }

.btn-sm {
  padding: 0; border: none; background: transparent; color: #0064c8; font-size: 12px; cursor: pointer; transition: color 0.15s;
}
.btn-sm:hover { color: #004ea1; text-decoration: underline; }
.btn-sm.danger { color: #d93026; }
.btn-sm.danger:hover { color: #b02319; }
.btn-sm.success { color: #00a700; }
.btn-sm.success:hover { color: #007a00; }

.role-badge { padding: 2px 6px; border-radius: 2px; font-size: 12px; background: #f0f6ff; color: #0064c8; border: 1px solid #b3d8ff; }
.status-dot { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: #333333; }
.status-dot::before { content: ""; display: inline-block; width: 6px; height: 6px; border-radius: 50%; }
.status-dot.active::before { background: #00a700; }
.status-dot.disabled::before { background: #d93026; }

.source-badge { padding: 2px 6px; border-radius: 2px; font-size: 12px; border: 1px solid currentColor; }
.source-badge.platform { color: #0064c8; background: #e6f0fa; border-color: #b3d8ff; }
.source-badge.tenant { color: #a855f7; background: #f3e8ff; border-color: #d8b4fe; }

/* Pagination */
.pagination { display: flex; align-items: center; gap: 16px; margin-top: 16px; justify-content: center; }
.pagination button {
  padding: 6px 12px; border: 1px solid #dcdfe6; border-radius: 2px;
  background: #ffffff; color: #333333; font-size: 12px; cursor: pointer; transition: all 0.2s;
}
.pagination button:hover { color: #0064c8; border-color: #0064c8; }
.pagination button:disabled { opacity: 0.5; cursor: not-allowed; border-color: #dcdfe6; color: #333333; }
.pagination span { font-size: 12px; color: #666666; }

/* Modals */
.modal-overlay {
  position: fixed; top: 0; left: 0; width: 100%; height: 100%;
  background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 999;
}
.modal-box {
  background: #ffffff; border: 1px solid #dcdfe6; border-radius: 4px; box-shadow: 0 4px 12px rgba(0,0,0,0.1);
  padding: 24px; width: 420px; color: #333333;
}
.modal-box h3 { margin: 0 0 20px; font-size: 16px; font-weight: 600; color: #111111; }
.form-group { margin-bottom: 16px; }
.form-group label { display: block; font-size: 12px; color: #666666; margin-bottom: 6px; }
.form-group input, .form-group select {
  width: 100%; padding: 8px 12px; background: #ffffff; border: 1px solid #dcdfe6;
  border-radius: 2px; color: #333333; font-size: 13px; box-sizing: border-box; transition: border-color 0.2s;
}
.form-group input:focus, .form-group select:focus { outline: none; border-color: #0064c8; }
.modal-err { color: #d93026; font-size: 12px; margin-bottom: 12px; }
.modal-msg { color: #d93026; font-size: 12px; margin-bottom: 12px; }
.modal-msg.success { color: #00a700; }
.modal-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 24px; }
.btn-cancel {
  padding: 6px 16px; background: #ffffff; border: 1px solid #dcdfe6;
  border-radius: 2px; color: #333333; cursor: pointer; font-size: 12px; transition: all 0.2s;
}
.btn-cancel:hover { color: #0064c8; border-color: #0064c8; background: #f5f7fa; }
.btn-confirm {
  padding: 6px 16px; background: #0064c8; border: 1px solid #0064c8; border-radius: 2px;
  color: white; cursor: pointer; font-size: 12px; transition: all 0.2s;
}
.btn-confirm:hover { background: #004ea1; border-color: #004ea1; }
.btn-confirm:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
