<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '../stores'
import { resolveSlug } from '../utils/tenant'
import axios from 'axios'

const props = defineProps<{ slug?: string }>()

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const loginMode = ref<'password' | 'email' | 'mobile'>('password')
const username = ref('')
const password = ref('')
const email = ref('')
const emailCode = ref('')
const mobile = ref('')
const mobileCode = ref('')
const errorMsg = ref('')
const loading = ref(false)
const tenantName = ref('')
const tenantExists = ref<boolean | null>(null)
const tenantLoading = ref(false)
const codeSending = ref(false)
const codeCountdown = ref(0)
let countdownTimer: ReturnType<typeof setInterval> | null = null

const teamSlug = computed(() => props.slug || (route.params.slug as string) || resolveSlug())

// Fetch tenant info
onMounted(async () => {
  if (teamSlug.value) {
    tenantLoading.value = true
    try {
      const res = await fetch(`/api/public/tenants/check?slug=${encodeURIComponent(teamSlug.value)}`)
      const data = await res.json()
      if (data.exists) {
        tenantName.value = data.tenantName
        tenantExists.value = true
      } else {
        tenantExists.value = false
        errorMsg.value = `团队 ${teamSlug.value} 不存在或未启用`
      }
    } catch { /* ignore */ }
    finally { tenantLoading.value = false }
  }
})

async function handleLogin() {
  if (!username.value.trim() || !password.value.trim()) {
    errorMsg.value = '请输入账号和密码'; return
  }
  if (teamSlug.value && tenantExists.value === false) {
    errorMsg.value = `团队 ${teamSlug.value} 不存在或未启用`; return
  }
  loading.value = true; errorMsg.value = ''
  try {
    const payload: Record<string, string> = {
      identifier: username.value.trim(),
      username: username.value.trim(),
      password: password.value.trim(),
    }
    if (teamSlug.value) payload.tenantSlug = teamSlug.value
    const res = await axios.post('/api/auth/login', payload)
    const { accessToken, refreshToken: rt, mustResetPassword } = res.data
    auth.setToken(accessToken)
    if (rt) auth.setRefreshToken(rt)
    auth.setMustResetPassword(!!mustResetPassword)
    await auth.loadPermissions()
    if (teamSlug.value) localStorage.setItem('lc_last_tenant', teamSlug.value)
    const redirect = mustResetPassword ? '/app/force-change-password' : ((route.query.redirect as string) || '/app/cases')
    router.push(redirect)
  } catch (e: unknown) {
    const status = (e as any)?.response?.status
    const code = (e as any)?.response?.data?.code
    const msg = (e as any)?.response?.data?.message
    if (status === 404 || code === 'TENANT_NOT_FOUND') errorMsg.value = msg || '当前团队不存在或未启用'
    else if (status === 401) errorMsg.value = msg || '账号或密码错误'
    else if (status === 403) errorMsg.value = msg || '账号已被禁用或租户已暂停'
    else errorMsg.value = '登录失败，请重试'
  } finally { loading.value = false }
}

async function sendCode() {
  if (!email.value.trim()) { errorMsg.value = '请输入邮箱地址'; return }
  if (codeCountdown.value > 0) return
  codeSending.value = true; errorMsg.value = ''
  try {
    const payload: Record<string, string> = { email: email.value.trim(), purpose: 'login' }
    if (teamSlug.value) payload.tenantSlug = teamSlug.value
    await axios.post('/api/auth/send-email-code', payload)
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
    const payload: Record<string, string> = {
      email: email.value.trim(),
      code: emailCode.value.trim(),
    }
    if (teamSlug.value) payload.tenantSlug = teamSlug.value
    const res = await axios.post('/api/auth/email-login', payload)
    const { accessToken, refreshToken: rt, mustResetPassword } = res.data
    auth.setToken(accessToken)
    if (rt) auth.setRefreshToken(rt)
    auth.setMustResetPassword(!!mustResetPassword)
    await auth.loadPermissions()
    if (teamSlug.value) localStorage.setItem('lc_last_tenant', teamSlug.value)
    const redirect = mustResetPassword ? '/app/force-change-password' : ((route.query.redirect as string) || '/app/cases')
    router.push(redirect)
  } catch (e: unknown) {
    const code = (e as any)?.response?.data?.code
    const msg = (e as any)?.response?.data?.message
    if (code === 'TENANT_SELECTION_REQUIRED') {
      errorMsg.value = '该邮箱关联多个团队，请从平台入口登录后选择团队'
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
    const payload: Record<string, string> = { mobile: mobile.value.trim(), purpose: 'login' }
    if (teamSlug.value) payload.tenantSlug = teamSlug.value
    await axios.post('/api/auth/send-mobile-code', payload)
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
    const payload: Record<string, string> = {
      mobile: mobile.value.trim(),
      code: mobileCode.value.trim(),
    }
    if (teamSlug.value) payload.tenantSlug = teamSlug.value
    const res = await axios.post('/api/auth/mobile-login', payload)
    const { accessToken, refreshToken: rt, mustResetPassword } = res.data
    auth.setToken(accessToken)
    if (rt) auth.setRefreshToken(rt)
    auth.setMustResetPassword(!!mustResetPassword)
    await auth.loadPermissions()
    if (teamSlug.value) localStorage.setItem('lc_last_tenant', teamSlug.value)
    const redirect = mustResetPassword ? '/app/force-change-password' : ((route.query.redirect as string) || '/app/cases')
    router.push(redirect)
  } catch (e: unknown) {
    const code = (e as any)?.response?.data?.code
    const msg = (e as any)?.response?.data?.message
    if (code === 'TENANT_SELECTION_REQUIRED') {
      errorMsg.value = '该手机号关联多个团队，请从平台入口登录后选择团队'
    } else {
      errorMsg.value = msg || '登录失败，请重试'
    }
  } finally { loading.value = false }
}
</script>

<template>
  <div class="login-page theme-public-page">
    <!-- Left panel — team-first design -->
    <div class="login-left">
      <div class="left-content">
        <!-- Hero: team identity -->
        <div class="left-hero" v-if="teamSlug">
          <div class="team-avatar">{{ (tenantName || teamSlug).charAt(0) }}</div>
          <h1 class="team-name">{{ tenantName || teamSlug }}</h1>
          <p class="team-slug">团队代号：<span>{{ teamSlug }}</span></p>
        </div>
        <div class="left-hero" v-else>
          <h1 class="team-name">律谷 LegalCoop</h1>
        </div>

        <div class="left-divider"></div>

        <p class="left-slogan">专为执行而生的法律工作台</p>
        <div class="left-features">
          <span>📋 案件管理</span>
          <span>👥 团队协作</span>
          <span>📁 文件中心</span>
          <span>📊 数据统计</span>
        </div>

        <!-- Powered by -->
        <div class="powered-by">
          <span class="powered-dot">⚡</span> 律谷 LegalCoop
        </div>
      </div>
    </div>

    <!-- Right panel -->
    <div class="login-right">
      <div class="right-card">
        <h2 v-if="tenantName">登录<span class="team-highlight">{{ tenantName }}</span></h2>
        <h2 v-else-if="teamSlug">登录<span class="team-highlight">{{ teamSlug }}</span></h2>
        <h2 v-else>欢迎登录</h2>

        <!-- Login mode tabs -->
        <div class="login-tabs">
          <button :class="{ active: loginMode === 'password' }" @click="loginMode = 'password'; errorMsg = ''">密码登录</button>
          <button :class="{ active: loginMode === 'email' }" @click="loginMode = 'email'; errorMsg = ''">邮箱验证码</button>
          <button :class="{ active: loginMode === 'mobile' }" @click="loginMode = 'mobile'; errorMsg = ''">手机验证码</button>
        </div>

        <!-- Password login form -->
        <div class="login-form" v-if="loginMode === 'password'">
          <label>账号</label>
          <input v-model="username" placeholder="请输入用户名 / 手机号 / 邮箱" autofocus
            @keyup.enter="($refs.pwdInput as HTMLInputElement)?.focus()" />

          <label>密码</label>
          <input ref="pwdInput" v-model="password" type="password" placeholder="请输入密码"
            @keyup.enter="handleLogin" />

          <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>

          <button class="btn-login" :disabled="loading" @click="handleLogin">
            {{ loading ? '登录中...' : '登 录' }}
          </button>
        </div>

        <!-- Email code login form -->
        <div class="login-form" v-else-if="loginMode === 'email'">
          <label>邮箱</label>
          <input v-model="email" type="email" placeholder="请输入绑定的邮箱地址"
            @keyup.enter="sendCode" />

          <label>验证码</label>
          <div class="code-row">
            <input v-model="emailCode" placeholder="请输入验证码" maxlength="6"
              @keyup.enter="handleEmailLogin" />
            <button class="btn-send-code" @click="sendCode"
              :disabled="codeSending || codeCountdown > 0">
              {{ codeCountdown > 0 ? `${codeCountdown}s` : (codeSending ? '发送中...' : '获取验证码') }}
            </button>
          </div>

          <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>

          <button class="btn-login" :disabled="loading" @click="handleEmailLogin">
            {{ loading ? '登录中...' : '登 录' }}
          </button>
        </div>

        <div class="login-form" v-else>
          <label>手机号</label>
          <input v-model="mobile" type="tel" placeholder="请输入绑定的手机号"
            @keyup.enter="sendMobileCode" />

          <label>验证码</label>
          <div class="code-row">
            <input v-model="mobileCode" placeholder="请输入验证码" maxlength="6"
              @keyup.enter="handleMobileLogin" />
            <button class="btn-send-code" @click="sendMobileCode"
              :disabled="codeSending || codeCountdown > 0">
              {{ codeCountdown > 0 ? `${codeCountdown}s` : (codeSending ? '发送中...' : '获取验证码') }}
            </button>
          </div>

          <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>

          <button class="btn-login" :disabled="loading" @click="handleMobileLogin">
            {{ loading ? '登录中...' : '登 录' }}
          </button>
        </div>

        <div class="forgot-link">
          <router-link :to="teamSlug ? `/t/${teamSlug}/forgot-password` : '/forgot-password'">忘记密码？</router-link>
        </div>

        <div class="login-footer" v-if="teamSlug">
          <a href="https://legalcoop.cn/find-team" class="link-btn">不是这个团队？查找其他团队</a>
        </div>
        <div class="login-footer" v-else>
          <router-link to="/" class="link-btn">返回首页</router-link>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap');

.login-page {
  min-height: 100vh; display: flex;
  font-family: 'PingFang SC', -apple-system, 'Helvetica Neue', sans-serif;
}

/* ─── Left: team brand panel ─── */
.login-left {
  flex: 0 0 58%; display: flex; align-items: center; justify-content: center;
  background: linear-gradient(165deg,
    var(--pub-surface, #f9f9ff) 0%,
    var(--pub-surface-container-low, #f0f3ff) 50%,
    var(--pub-surface-container-high, #dfe8ff) 100%);
  color: var(--pub-on-surface, #111c2d); padding: 48px; position: relative;
}
.left-content { max-width: 380px; }

/* Team hero */
.left-hero { margin-bottom: 24px; }
.team-avatar {
  width: 64px; height: 64px;
  border-radius: var(--pub-radius-medium, 6px);
  background: var(--pub-primary-gradient, linear-gradient(135deg, #0037d0, #1b4dff));
  color: #fff; font-size: 28px; font-weight: 800;
  display: flex; align-items: center; justify-content: center;
  margin-bottom: 16px;
  box-shadow: 0 4px 16px rgba(0,55,208,0.2);
}
.team-name {
  font-family: 'Manrope', sans-serif;
  font-size: 32px; font-weight: 800; margin: 0 0 6px;
  color: var(--pub-on-surface, #111c2d);
  letter-spacing: var(--pub-letter-spacing-display, 0.1px);
}
.team-slug {
  font-size: 14px; color: var(--pub-text-muted, #8592a6); margin: 0;
}
.team-slug span { color: var(--pub-primary, #0037d0); font-weight: 500; }

.left-divider {
  width: 40px; height: 3px; border-radius: 2px;
  background: var(--pub-primary-gradient);
  margin: 24px 0;
}

.left-slogan {
  font-size: 16px; color: var(--pub-text-secondary, #586579);
  line-height: 1.6; margin-bottom: 20px;
}
.left-features { display: flex; flex-wrap: wrap; gap: 8px; }
.left-features span {
  padding: 6px 14px;
  background: rgba(255,255,255,0.8);
  border: 1px solid var(--pub-ghost-border, rgba(196,197,217,0.15));
  border-radius: var(--pub-radius-default, 4px);
  font-size: 13px; color: var(--pub-text-secondary, #586579);
  backdrop-filter: blur(4px);
}

/* Powered by footer */
.powered-by {
  position: absolute; bottom: 32px; left: 48px;
  font-size: 13px; color: var(--pub-text-muted, #8592a6); font-weight: 500;
  display: flex; align-items: center; gap: 4px;
}
.powered-dot { font-size: 14px; }

/* ─── Right ─── */
.login-right {
  flex: 0 0 42%; display: flex; align-items: center; justify-content: center;
  background: var(--pub-surface-container-lowest, #fff); padding: 48px;
}
.right-card { width: 100%; max-width: 380px; }
.right-card h2 {
  font-family: 'Manrope', sans-serif;
  font-size: 24px; font-weight: 700;
  color: var(--pub-on-surface, #111c2d);
  margin: 0 0 20px; line-height: 1.4;
}
.team-highlight {
  display: block; color: var(--pub-primary, #0037d0);
  font-size: 22px; font-weight: 800; margin-top: 4px;
}

/* ─── Login Tabs ─── */
.login-tabs {
  display: flex; gap: 0; margin-bottom: 20px;
  border-bottom: 1px solid var(--pub-ghost-border, rgba(196,197,217,0.15));
}
.login-tabs button {
  flex: 1; padding: 10px 0; border: none; background: none;
  font-size: 14px; font-weight: 500;
  color: var(--pub-text-muted, #8592a6);
  cursor: pointer; border-bottom: 2px solid transparent;
  margin-bottom: -1px; transition: all 0.2s;
}
.login-tabs button.active {
  color: var(--pub-primary, #0037d0);
  border-bottom-color: var(--pub-primary, #0037d0);
}
.login-tabs button:hover { color: var(--pub-primary, #0037d0); }

/* Form */
.login-form { display: flex; flex-direction: column; gap: 8px; }
.login-form label {
  font-size: 13px; color: var(--pub-text-secondary, #586579);
  font-weight: 500; margin-top: 8px;
  letter-spacing: var(--pub-letter-spacing-label, 0.05px);
}
.login-form label:first-child { margin-top: 0; }
.login-form input {
  padding: 12px 16px;
  border: 1px solid var(--pub-ghost-border, rgba(196,197,217,0.15));
  border-radius: var(--pub-radius-default, 4px);
  font-size: 15px; color: var(--pub-on-surface, #111c2d);
  background: var(--pub-surface-container-lowest, #fff);
  transition: border-color 0.15s;
}
.login-form input:focus {
  outline: none;
  border: 2px solid var(--pub-primary, #0037d0);
  padding: 11px 15px;
}

/* Code row */
.code-row { display: flex; gap: 8px; }
.code-row input { flex: 1; }
.btn-send-code {
  white-space: nowrap; padding: 0 16px;
  border: 1px solid var(--pub-primary, #0037d0);
  border-radius: var(--pub-radius-default, 4px);
  background: transparent; color: var(--pub-primary, #0037d0);
  font-size: 13px; font-weight: 500; cursor: pointer;
  transition: all 0.2s;
}
.btn-send-code:hover:not(:disabled) {
  background: var(--pub-surface-container-low, #f0f3ff);
}
.btn-send-code:disabled {
  opacity: 0.5; cursor: not-allowed;
  border-color: var(--pub-ghost-border);
  color: var(--pub-text-muted, #8592a6);
}

.form-error { color: var(--pub-error, #c51d13); font-size: 13px; margin: 4px 0 0; }
.btn-login {
  padding: 14px;
  border-radius: var(--pub-radius-default, 4px);
  border: none; margin-top: 12px;
  background: var(--pub-primary-gradient, linear-gradient(135deg, #0037d0, #1b4dff));
  color: #fff;
  font-size: 16px; font-weight: 600; cursor: pointer; transition: all 0.2s;
  letter-spacing: 4px;
}
.btn-login:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 20px rgba(0,55,208,0.2);
}
.btn-login:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

.forgot-link { text-align: center; margin-top: 12px; }
.forgot-link a {
  color: var(--pub-text-muted, #8592a6);
  font-size: 13px; text-decoration: none; transition: color 0.2s;
}
.forgot-link a:hover { color: var(--pub-primary, #0037d0); }

.login-footer { margin-top: 24px; text-align: center; }
.link-btn {
  background: none; border: none;
  color: var(--pub-text-muted, #8592a6);
  font-size: 13px; cursor: pointer; text-decoration: none;
}
.link-btn:hover { color: var(--pub-primary, #0037d0); }

/* Mobile responsive */
@media (max-width: 768px) {
  .login-page { flex-direction: column; }
  .login-left { flex: none; padding: 32px 24px; }
  .login-right { flex: none; padding: 32px 24px; }
  .powered-by { position: static; margin-top: 32px; }
}
</style>
