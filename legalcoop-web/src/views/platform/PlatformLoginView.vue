<script setup lang="ts">
import { ref, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { platformAuthApi } from '../../api/platform'
import { normalizePlatformRole, readPlatformTokenPayload } from '../../utils/platformAuth'

const router = useRouter()
const loginMode = ref<'password' | 'email' | 'mobile'>('password')
const username = ref('')
const password = ref('')
const email = ref('')
const emailCode = ref('')
const mobile = ref('')
const mobileCode = ref('')
const errorMsg = ref('')
const loading = ref(false)
const devMode = ref(false)
const tokenInput = ref('')
const codeSending = ref(false)
const codeCountdown = ref(0)
const pendingCandidates = ref<Array<{ tenantSlug: string; tenantName: string; displayName?: string; loginName?: string }>>([])
const selectedTenantSlug = ref('')
let countdownTimer: ReturnType<typeof setInterval> | null = null

onUnmounted(() => {
  if (countdownTimer) {
    clearInterval(countdownTimer)
    countdownTimer = null
  }
})

function persistTenantSession(data: any) {
  const accessToken = data?.accessToken || data?.token
  const refreshToken = data?.refreshToken
  if (!accessToken) throw new Error('登录返回缺少 accessToken')
  localStorage.removeItem('lc_platform_token')
  localStorage.removeItem('lc_platform_role')
  localStorage.setItem('lc_token', accessToken)
  if (refreshToken) localStorage.setItem('lc_refresh_token', refreshToken)
  if (data?.tenantSlug) localStorage.setItem('lc_last_tenant', data.tenantSlug)
}

function clearCandidateState() {
  pendingCandidates.value = []
  selectedTenantSlug.value = ''
}

function resolveTenantSessionPayload(payload: any) {
  if (payload?.accessToken || payload?.token) return payload
  if (payload?.data?.accessToken || payload?.data?.token) return payload.data
  return null
}

async function handleLogin() {
  if (!username.value.trim() || !password.value.trim()) {
    errorMsg.value = '请输入用户名和密码'
    return
  }
  loading.value = true; errorMsg.value = ''
  try {
    const res = await platformAuthApi.login(username.value.trim(), password.value.trim())
    if (!res.accessToken) {
      errorMsg.value = '登录返回缺少 accessToken'
      return
    }
    const platformRole = normalizePlatformRole(res.platformRole)
    if (platformRole) {
      localStorage.setItem('lc_platform_token', res.accessToken)
      localStorage.setItem('lc_platform_role', platformRole)
      router.push('/platform')
    } else {
      persistTenantSession(res.raw?.data || res.raw)
      router.push('/app/cases')
    }
  } catch (e: unknown) {
    const status = (e as any)?.response?.status
    const msg = (e as any)?.response?.data?.message
    if (status === 401) errorMsg.value = msg || '用户名或密码错误'
    else if (status === 403) errorMsg.value = msg || '账号已被禁用'
    else errorMsg.value = '登录失败，请重试'
  } finally { loading.value = false }
}

async function sendCode() {
  if (!email.value.trim()) { errorMsg.value = '请输入邮箱地址'; return }
  if (codeCountdown.value > 0) return
  codeSending.value = true; errorMsg.value = ''
  try {
    clearCandidateState()
    await platformAuthApi.sendEmailCode(email.value.trim())
    codeCountdown.value = 60
    countdownTimer = setInterval(() => {
      codeCountdown.value--
      if (codeCountdown.value <= 0 && countdownTimer) { clearInterval(countdownTimer); countdownTimer = null }
    }, 1000)
  } catch (e: any) {
    const msg = e?.response?.data?.message
    errorMsg.value = msg || '发送失败，请重试'
  } finally { codeSending.value = false }
}

async function handleEmailLogin() {
  if (!email.value.trim() || !emailCode.value.trim()) {
    errorMsg.value = '请输入邮箱和验证码'; return
  }
  loading.value = true; errorMsg.value = ''
  try {
    const data = await platformAuthApi.emailLogin(email.value.trim(), emailCode.value.trim())
    const sessionPayload = resolveTenantSessionPayload(data)
    if (sessionPayload) {
      persistTenantSession(sessionPayload)
      clearCandidateState()
      router.push('/app/cases')
      return
    }
    errorMsg.value = data?.message || '登录失败'
  } catch (e: unknown) {
    const code = (e as any)?.response?.data?.code
    const data = (e as any)?.response?.data?.data
    const msg = (e as any)?.response?.data?.message
    if (code === 'TENANT_SELECTION_REQUIRED' && Array.isArray(data?.candidates)) {
      pendingCandidates.value = data.candidates
      selectedTenantSlug.value = data.candidates[0]?.tenantSlug || ''
      errorMsg.value = msg || '请选择团队'
    } else {
      errorMsg.value = msg || '登录失败，请重试'
    }
  } finally { loading.value = false }
}

async function sendMobileCode() {
  if (!mobile.value.trim()) { errorMsg.value = '请输入手机号'; return }
  if (codeCountdown.value > 0) return
  codeSending.value = true; errorMsg.value = ''
  try {
    clearCandidateState()
    await platformAuthApi.sendMobileCode(mobile.value.trim())
    codeCountdown.value = 60
    countdownTimer = setInterval(() => {
      codeCountdown.value--
      if (codeCountdown.value <= 0 && countdownTimer) { clearInterval(countdownTimer); countdownTimer = null }
    }, 1000)
  } catch (e: any) {
    const msg = e?.response?.data?.message
    errorMsg.value = msg || '发送失败，请重试'
  } finally { codeSending.value = false }
}

async function handleMobileLogin() {
  if (!mobile.value.trim() || !mobileCode.value.trim()) {
    errorMsg.value = '请输入手机号和验证码'; return
  }
  loading.value = true; errorMsg.value = ''
  try {
    const data = await platformAuthApi.mobileLogin(mobile.value.trim(), mobileCode.value.trim())
    const sessionPayload = resolveTenantSessionPayload(data)
    if (sessionPayload) {
      persistTenantSession(sessionPayload)
      clearCandidateState()
      router.push('/app/cases')
      return
    }
    errorMsg.value = data?.message || '登录失败'
  } catch (e: unknown) {
    const code = (e as any)?.response?.data?.code
    const data = (e as any)?.response?.data?.data
    const msg = (e as any)?.response?.data?.message
    if (code === 'TENANT_SELECTION_REQUIRED' && Array.isArray(data?.candidates)) {
      pendingCandidates.value = data.candidates
      selectedTenantSlug.value = data.candidates[0]?.tenantSlug || ''
      errorMsg.value = msg || '请选择团队'
    } else {
      errorMsg.value = msg || '登录失败，请重试'
    }
  } finally { loading.value = false }
}

function handleDevLogin() {
  if (!tokenInput.value.trim()) { errorMsg.value = '请输入平台 JWT Token'; return }
  try {
    const payload = readPlatformTokenPayload(tokenInput.value.trim())
    if (!payload || !payload.platform_role) { errorMsg.value = '此 Token 不是平台端 Token (缺少 platform_role)'; return }
    localStorage.setItem('lc_platform_token', tokenInput.value.trim())
    localStorage.setItem('lc_platform_role', normalizePlatformRole(payload.platform_role))
    router.push('/platform')
  } catch (e: unknown) { errorMsg.value = e instanceof Error ? e.message : 'Token 格式无效' }
}
</script>

<template>
  <div class="login-page">
    <div class="login-card">
      <div class="login-logo">
        <span class="logo-icon">⚙</span>
        <h1 class="logo-title">律谷</h1>
        <p class="logo-subtitle">平台控制台 · 管理入口</p>
      </div>

      <!-- Login mode tabs -->
      <div class="login-tabs">
        <button :class="{ active: loginMode === 'password' }" @click="loginMode = 'password'; errorMsg = ''">密码登录</button>
        <button :class="{ active: loginMode === 'email' }" @click="loginMode = 'email'; errorMsg = ''">邮箱验证码</button>
        <button :class="{ active: loginMode === 'mobile' }" @click="loginMode = 'mobile'; errorMsg = ''">手机验证码</button>
      </div>

      <!-- Password login form -->
      <div class="login-form" v-if="loginMode === 'password'">
        <label class="form-label">用户名</label>
        <input v-model="username" class="form-input" placeholder="请输入 用户名.slug；平台管理员请输入管理员账号"
          @keyup.enter="($refs.pwdInput as HTMLInputElement)?.focus()" />

        <label class="form-label" style="margin-top: 12px">密码</label>
        <input ref="pwdInput" v-model="password" type="password" class="form-input"
          placeholder="请输入密码" @keyup.enter="handleLogin" />

        <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>
        <button class="btn-login" :disabled="loading" @click="handleLogin">
          {{ loading ? '登录中...' : '登录控制台' }}
        </button>
      </div>

      <!-- Email code login form -->
      <div class="login-form" v-else-if="loginMode === 'email'">
        <label class="form-label">邮箱</label>
        <input v-model="email" type="email" class="form-input" placeholder="请输入邮箱，若关联多个团队将提示选择"
          @keyup.enter="sendCode" />

        <label class="form-label" style="margin-top: 12px">验证码</label>
        <div class="code-row">
          <input v-model="emailCode" class="form-input" placeholder="请输入验证码" maxlength="6"
            @keyup.enter="handleEmailLogin" />
          <button class="btn-send-code" @click="sendCode"
            :disabled="codeSending || codeCountdown > 0">
            {{ codeCountdown > 0 ? `${codeCountdown}s` : (codeSending ? '发送中...' : '获取验证码') }}
          </button>
        </div>

        <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>
        <button class="btn-login" :disabled="loading" @click="handleEmailLogin">
          {{ loading ? '登录中...' : '登录控制台' }}
        </button>

        <div v-if="pendingCandidates.length" class="candidate-panel">
          <label class="form-label">选择团队</label>
          <div class="candidate-list">
            <label v-for="candidate in pendingCandidates" :key="candidate.tenantSlug" class="candidate-item">
              <input v-model="selectedTenantSlug" type="radio" :value="candidate.tenantSlug" />
              <span>{{ candidate.tenantName }}（{{ candidate.tenantSlug }}）</span>
            </label>
          </div>
        </div>
      </div>

      <div class="login-form" v-else>
        <label class="form-label">手机号</label>
        <input v-model="mobile" type="tel" class="form-input" placeholder="请输入手机号，若关联多个团队将提示选择"
          @keyup.enter="sendMobileCode" />

        <label class="form-label" style="margin-top: 12px">验证码</label>
        <div class="code-row">
          <input v-model="mobileCode" class="form-input" placeholder="请输入验证码" maxlength="6"
            @keyup.enter="handleMobileLogin" />
          <button class="btn-send-code" @click="sendMobileCode"
            :disabled="codeSending || codeCountdown > 0">
            {{ codeCountdown > 0 ? `${codeCountdown}s` : (codeSending ? '发送中...' : '获取验证码') }}
          </button>
        </div>

        <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>
        <button class="btn-login" :disabled="loading" @click="handleMobileLogin">
          {{ loading ? '登录中...' : '登录团队工作台' }}
        </button>

        <div v-if="pendingCandidates.length" class="candidate-panel">
          <label class="form-label">选择团队</label>
          <div class="candidate-list">
            <label v-for="candidate in pendingCandidates" :key="candidate.tenantSlug" class="candidate-item">
              <input v-model="selectedTenantSlug" type="radio" :value="candidate.tenantSlug" />
              <span>{{ candidate.tenantName }}（{{ candidate.tenantSlug }}）</span>
            </label>
          </div>
        </div>
      </div>

      <!-- Dev token toggle -->
      <div class="dev-section">
        <button class="dev-toggle" @click="devMode = !devMode">
          🔧 {{ devMode ? '收起' : '开发模式专用' }}
        </button>
        <div v-if="devMode" class="dev-panel">
          <label class="form-label">平台 JWT Token (开发调试)</label>
          <textarea v-model="tokenInput" class="form-textarea"
            placeholder="粘贴包含 platform_role 的平台端 JWT token..." rows="3" />
          <button class="btn-dev" @click="handleDevLogin">使用 Token 登录</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.login-page {
  height: 100vh; display: flex; align-items: center; justify-content: center;
  background: #f5f7fa;
}
.login-card {
  width: 400px; padding: 40px; background: #ffffff;
  border: 1px solid #dcdfe6; border-radius: 4px;
  box-shadow: 0 4px 16px rgba(0,0,0,0.05);
}
.login-logo { text-align: center; margin-bottom: 32px; }
.logo-icon { font-size: 36px; color: #0064c8; }
.logo-title {
  font-size: 24px; font-weight: 600; margin: 8px 0 4px;
  color: #111111;
}
.logo-subtitle { font-size: 13px; color: #888888; }

/* Login tabs */
.login-tabs {
  display: flex; gap: 0; margin-bottom: 24px;
  border-bottom: 1px solid #ebeef5;
}
.login-tabs button {
  flex: 1; padding: 12px 0; border: none; background: none;
  font-size: 14px; font-weight: 500; color: #666666;
  cursor: pointer; border-bottom: 2px solid transparent;
  margin-bottom: -1px; transition: all 0.2s;
}
.login-tabs button.active { color: #0064c8; border-bottom-color: #0064c8; font-weight: 600; }
.login-tabs button:hover { color: #0064c8; }

.form-label { display: block; font-size: 13px; color: #333333; margin-bottom: 8px; font-weight: 500; }
.form-input {
  width: 100%; padding: 10px 12px; border: 1px solid #dcdfe6; border-radius: 2px;
  background: #ffffff; color: #333333; font-size: 13px; box-sizing: border-box; transition: border-color 0.2s;
}
.form-input:focus { outline: none; border-color: #0064c8; }

/* Code row */
.code-row { display: flex; gap: 8px; }
.code-row .form-input { flex: 1; }
.btn-send-code {
  white-space: nowrap; padding: 0 16px;
  border: 1px solid #dcdfe6; border-radius: 2px;
  background: #ffffff; color: #333333;
  font-size: 13px; cursor: pointer; transition: all 0.2s;
}
.btn-send-code:hover:not(:disabled) { color: #0064c8; border-color: #0064c8; }
.btn-send-code:disabled { opacity: 0.5; cursor: not-allowed; border-color: #dcdfe6; color: #888888; }

.form-error { color: #d93026; font-size: 13px; margin: 8px 0 0; }
.btn-login {
  width: 100%; padding: 10px; margin-top: 24px; border: 1px solid #0064c8; border-radius: 2px;
  background: #0064c8; color: white;
  font-size: 14px; cursor: pointer; transition: all 0.2s;
}
.btn-login:hover { background: #004ea1; border-color: #004ea1; }
.btn-login:disabled { opacity: 0.5; cursor: not-allowed; }
.candidate-panel { margin-top: 16px; text-align: left; }
.candidate-list { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; }
.candidate-item {
  display: flex; align-items: center; gap: 8px; padding: 10px 12px;
  border: 1px solid #dcdfe6; border-radius: 4px; background: #fafafa; font-size: 13px;
}

/* Dev section */
.dev-section { margin-top: 32px; border-top: 1px solid #ebeef5; padding-top: 16px; text-align: center; }
.dev-toggle { background: none; border: none; color: #888888; font-size: 12px; cursor: pointer; padding: 4px 8px; transition: color 0.15s; }
.dev-toggle:hover { color: #333333; }
.dev-panel { margin-top: 16px; text-align: left; }
.form-textarea {
  width: 100%; padding: 10px 12px; border: 1px solid #dcdfe6; border-radius: 2px;
  background: #fafafa; color: #333333; font-family: monospace; font-size: 12px;
  resize: vertical; box-sizing: border-box; transition: border-color 0.2s;
}
.form-textarea:focus { outline: none; border-color: #0064c8; }
.btn-dev {
  width: 100%; padding: 8px; margin-top: 12px; border: 1px solid #dcdfe6;
  border-radius: 2px; background: #ffffff; color: #333333; font-size: 13px; cursor: pointer; transition: all 0.2s;
}
.btn-dev:hover { color: #0064c8; border-color: #0064c8; }
</style>
