<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { resolveSlug } from '../utils/tenant'
import axios from 'axios'

const router = useRouter()
const route = useRoute()

const teamSlug = computed(() => (route.params.slug as string) || resolveSlug() || '')
const hasTeamContext = computed(() => !!teamSlug.value)
const tenantName = ref('')

// Recovery method: 'email' or 'question' or 'mobile'
const method = ref<'email' | 'question' | 'mobile'>('email')

// Steps: 1=enter info, 2=verify, 3=set password, 4=done
const step = ref(1)
const username = ref('')
const email = ref('')
const emailCode = ref('')
const question = ref('')
const answer = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const errorMsg = ref('')
const loading = ref(false)
const codeSending = ref(false)
const codeCountdown = ref(0)
let countdownTimer: ReturnType<typeof setInterval> | null = null

onMounted(async () => {
  if (teamSlug.value) {
    try {
      const res = await fetch(`/api/public/tenants/check?slug=${encodeURIComponent(teamSlug.value)}`)
      const data = await res.json()
      if (data.exists) tenantName.value = data.tenantName
    } catch { /* ignore */ }
  }
})

// ── Email method ──
async function sendResetCode() {
  if (!hasTeamContext.value) { errorMsg.value = '请先进入团队专属登录入口，再找回密码'; return }
  if (!email.value.trim()) { errorMsg.value = '请输入邮箱地址'; return }
  if (codeCountdown.value > 0) return
  codeSending.value = true; errorMsg.value = ''
  try {
    await axios.post('/api/auth/forgot/send-email-code', {
      email: email.value.trim(),
      tenantSlug: teamSlug.value || undefined,
    })
    step.value = 2
    codeCountdown.value = 60
    countdownTimer = setInterval(() => {
      codeCountdown.value--
      if (codeCountdown.value <= 0 && countdownTimer) { clearInterval(countdownTimer); countdownTimer = null }
    }, 1000)
  } catch (e: any) {
    errorMsg.value = e.response?.data?.message || '发送失败'
  } finally { codeSending.value = false }
}

async function handleEmailReset() {
  if (!hasTeamContext.value) { errorMsg.value = '请先进入团队专属登录入口，再找回密码'; return }
  errorMsg.value = ''
  if (!emailCode.value.trim()) { errorMsg.value = '请输入验证码'; return }
  if (!newPassword.value || newPassword.value.length < 6) { errorMsg.value = '新密码至少 6 位'; return }
  if (newPassword.value !== confirmPassword.value) { errorMsg.value = '两次密码不一致'; return }
  loading.value = true
  try {
    await axios.post('/api/auth/forgot/email-reset', {
      email: email.value.trim(),
      code: emailCode.value.trim(),
      newPassword: newPassword.value,
      tenantSlug: teamSlug.value || undefined,
    })
    step.value = 4
  } catch (e: any) {
    errorMsg.value = e.response?.data?.message || '重置失败'
  } finally { loading.value = false }
}

// ── Security question method ──
async function handleGetQuestion() {
  if (!hasTeamContext.value) { errorMsg.value = '请先进入团队专属登录入口，再找回密码'; return }
  if (!username.value.trim()) { errorMsg.value = '请输入用户名'; return }
  loading.value = true; errorMsg.value = ''
  try {
    const res = await axios.post('/api/auth/forgot/get-question', {
      username: username.value.trim(),
      tenantSlug: teamSlug.value || undefined,
    })
    question.value = res.data.data.question
    step.value = 2
  } catch (e: any) {
    errorMsg.value = e.response?.data?.message || '查询失败'
  } finally { loading.value = false }
}

async function handleVerifyAndReset() {
  if (!hasTeamContext.value) { errorMsg.value = '请先进入团队专属登录入口，再找回密码'; return }
  errorMsg.value = ''
  if (!answer.value.trim()) { errorMsg.value = '请输入答案'; return }
  if (!newPassword.value || newPassword.value.length < 6) { errorMsg.value = '新密码至少 6 位'; return }
  if (newPassword.value !== confirmPassword.value) { errorMsg.value = '两次密码不一致'; return }
  loading.value = true
  try {
    await axios.post('/api/auth/forgot/verify-and-reset', {
      username: username.value.trim(),
      tenantSlug: teamSlug.value || undefined,
      answer: answer.value.trim(),
      newPassword: newPassword.value,
    })
    step.value = 4
  } catch (e: any) {
    errorMsg.value = e.response?.data?.message || '重置失败'
  } finally { loading.value = false }
}

// ── Mobile method ──
const mobile = ref('')
const mobileCode = ref('')
const mobileCodeCountdown = ref(0)
const mobileSending = ref(false)
let mobileCountdownTimer: ReturnType<typeof setInterval> | null = null

async function sendMobileResetCode() {
  if (!hasTeamContext.value) { errorMsg.value = '请先进入团队专属登录入口，再找回密码'; return }
  const mob = mobile.value.trim()
  if (!mob) { errorMsg.value = '请输入手机号'; return }
  if (mobileCodeCountdown.value > 0) return
  mobileSending.value = true; errorMsg.value = ''
  try {
    await axios.post('/api/auth/forgot/send-mobile-code', {
      mobile: mob,
      tenantSlug: teamSlug.value || undefined,
    })
    step.value = 2
    mobileCodeCountdown.value = 60
    mobileCountdownTimer = setInterval(() => {
      mobileCodeCountdown.value--
      if (mobileCodeCountdown.value <= 0 && mobileCountdownTimer) { clearInterval(mobileCountdownTimer); mobileCountdownTimer = null }
    }, 1000)
  } catch (e: any) {
    errorMsg.value = e.response?.data?.message || '发送失败'
  } finally { mobileSending.value = false }
}

async function handleMobileReset() {
  if (!hasTeamContext.value) { errorMsg.value = '请先进入团队专属登录入口，再找回密码'; return }
  errorMsg.value = ''
  if (!mobileCode.value.trim()) { errorMsg.value = '请输入验证码'; return }
  if (!newPassword.value || newPassword.value.length < 6) { errorMsg.value = '新密码至少 6 位'; return }
  if (newPassword.value !== confirmPassword.value) { errorMsg.value = '两次密码不一致'; return }
  loading.value = true
  try {
    await axios.post('/api/auth/forgot/mobile-reset', {
      mobile: mobile.value.trim(),
      code: mobileCode.value.trim(),
      newPassword: newPassword.value,
      tenantSlug: teamSlug.value || undefined,
    })
    step.value = 4
  } catch (e: any) {
    errorMsg.value = e.response?.data?.message || '重置失败'
  } finally { loading.value = false }
}

function switchMethod(m: 'email' | 'question' | 'mobile') {
  method.value = m; step.value = 1; errorMsg.value = ''
}

function goLogin() {
  if (teamSlug.value) router.push(`/t/${teamSlug.value}/login`)
  else router.push('/login')
}
</script>

<template>
  <div class="forgot-page">
    <div class="forgot-left">
      <div class="left-content">
        <div class="left-brand">
          <span class="left-icon">⚖</span>
          <h1>律谷</h1>
          <p class="left-eng">LegalCoop</p>
        </div>
        <p class="left-slogan">找回密码</p>
        <div class="left-steps" v-if="method === 'email' || method === 'mobile'">
          <div class="step-item" :class="{ active: step >= 1, done: step > 1 }">
            <span class="step-num">1</span><span>{{ method === 'email' ? '输入邮箱' : '输入手机号' }}</span>
          </div>
          <div class="step-item" :class="{ active: step >= 2, done: step > 2 }">
            <span class="step-num">2</span><span>验证码 + 新密码</span>
          </div>
        </div>
        <div class="left-steps" v-else>
          <div class="step-item" :class="{ active: step >= 1, done: step > 1 }">
            <span class="step-num">1</span><span>输入用户名</span>
          </div>
          <div class="step-item" :class="{ active: step >= 2, done: step > 2 }">
            <span class="step-num">2</span><span>回答安全问题</span>
          </div>
          <div class="step-item" :class="{ active: step >= 3, done: step > 3 }">
            <span class="step-num">3</span><span>设置新密码</span>
          </div>
        </div>
      </div>
    </div>

    <div class="forgot-right">
      <div class="right-card">
        <!-- Method selector -->
        <div class="method-tabs" v-if="step <= 1">
          <button :class="{ active: method === 'email' }" @click="switchMethod('email')">📧 邮箱验证码</button>
          <button :class="{ active: method === 'mobile' }" @click="switchMethod('mobile')">📱 手机验证码</button>
          <button :class="{ active: method === 'question' }" @click="switchMethod('question')">🔒 安全问题</button>
        </div>

        <!-- ═══ Email Method ═══ -->
        <template v-if="method === 'email'">
          <!-- Email Step 1 -->
          <template v-if="step === 1">
            <h2>邮箱找回密码</h2>
            <p class="right-desc" v-if="tenantName">{{ tenantName }}</p>
            <p v-if="!hasTeamContext" class="form-error">请先进入团队专属登录入口，再找回密码。</p>
            <div class="forgot-form">
              <label>邮箱地址</label>
              <input v-model="email" type="email" placeholder="请输入绑定的邮箱地址" autofocus
                @keyup.enter="sendResetCode" />
              <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>
              <button class="btn-primary" :disabled="codeSending" @click="sendResetCode">
                {{ codeSending ? '发送中...' : '获取验证码' }}
              </button>
            </div>
          </template>

          <!-- Email Step 2: code + new password -->
          <template v-if="step === 2">
            <h2>设置新密码</h2>
            <p class="right-desc">验证码已发送至 {{ email }}</p>
            <div class="forgot-form">
              <label>验证码</label>
              <div class="code-row">
                <input v-model="emailCode" placeholder="6位验证码" maxlength="6" autofocus />
                <button class="btn-resend" @click="sendResetCode" :disabled="codeCountdown > 0">
                  {{ codeCountdown > 0 ? `${codeCountdown}s` : '重新发送' }}
                </button>
              </div>
              <label>新密码</label>
              <input v-model="newPassword" type="password" placeholder="至少 6 位" />
              <label>确认新密码</label>
              <input v-model="confirmPassword" type="password" placeholder="再次输入新密码"
                @keyup.enter="handleEmailReset" />
              <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>
              <button class="btn-primary" :disabled="loading" @click="handleEmailReset">
                {{ loading ? '提交中...' : '确认重置' }}
              </button>
              <button class="btn-secondary" @click="step = 1; errorMsg = ''">返回</button>
            </div>
          </template>
        </template>

        <!-- ═══ Question Method ═══ -->
        <template v-if="method === 'question'">
          <!-- Q Step 1 -->
          <template v-if="step === 1">
            <h2>安全问题找回</h2>
            <p class="right-desc" v-if="tenantName">{{ tenantName }}</p>
            <div class="forgot-form">
              <label>用户名</label>
              <input v-model="username" placeholder="请输入您的用户名" autofocus
                @keyup.enter="handleGetQuestion" />
              <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>
              <button class="btn-primary" :disabled="loading" @click="handleGetQuestion">
                {{ loading ? '查询中...' : '下一步' }}
              </button>
            </div>
          </template>

          <!-- Q Step 2 -->
          <template v-if="step === 2">
            <h2>回答安全问题</h2>
            <div class="forgot-form">
              <label>安全问题</label>
              <div class="question-display">{{ question }}</div>
              <label>您的答案</label>
              <input v-model="answer" placeholder="请输入答案" autofocus @keyup.enter="step = 3" />
              <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>
              <button class="btn-primary" @click="step = 3; errorMsg = ''">下一步</button>
              <button class="btn-secondary" @click="step = 1; errorMsg = ''">返回</button>
            </div>
          </template>

          <!-- Q Step 3 -->
          <template v-if="step === 3">
            <h2>设置新密码</h2>
            <div class="forgot-form">
              <label>新密码</label>
              <input v-model="newPassword" type="password" placeholder="至少 6 位" autofocus />
              <label>确认新密码</label>
              <input v-model="confirmPassword" type="password" placeholder="再次输入新密码"
                @keyup.enter="handleVerifyAndReset" />
              <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>
              <button class="btn-primary" :disabled="loading" @click="handleVerifyAndReset">
                {{ loading ? '提交中...' : '确认重置' }}
              </button>
              <button class="btn-secondary" @click="step = 2; errorMsg = ''">返回</button>
            </div>
          </template>
        </template>

        <!-- ═══ Mobile Method ═══ -->
        <template v-if="method === 'mobile'">
          <!-- Mobile Step 1 -->
          <template v-if="step === 1">
            <h2>手机找回密码</h2>
            <p class="right-desc" v-if="tenantName">{{ tenantName }}</p>
            <p v-if="!hasTeamContext" class="form-error">请先进入团队专属登录入口，再找回密码。</p>
            <div class="forgot-form">
              <label>手机号</label>
              <input v-model="mobile" type="tel" placeholder="请输入绑定的手机号" maxlength="11" autofocus
                @keyup.enter="sendMobileResetCode" />
              <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>
              <button class="btn-primary" :disabled="mobileSending" @click="sendMobileResetCode">
                {{ mobileSending ? '发送中...' : '获取验证码' }}
              </button>
            </div>
          </template>

          <!-- Mobile Step 2: code + new password -->
          <template v-if="step === 2">
            <h2>设置新密码</h2>
            <p class="right-desc">验证码已发送至 {{ mobile }}</p>
            <div class="forgot-form">
              <label>验证码</label>
              <div class="code-row">
                <input v-model="mobileCode" placeholder="6位验证码" maxlength="6" autofocus />
                <button class="btn-resend" @click="sendMobileResetCode" :disabled="mobileCodeCountdown > 0">
                  {{ mobileCodeCountdown > 0 ? `${mobileCodeCountdown}s` : '重新发送' }}
                </button>
              </div>
              <label>新密码</label>
              <input v-model="newPassword" type="password" placeholder="至少 6 位" />
              <label>确认新密码</label>
              <input v-model="confirmPassword" type="password" placeholder="再次输入新密码"
                @keyup.enter="handleMobileReset" />
              <p v-if="errorMsg" class="form-error">{{ errorMsg }}</p>
              <button class="btn-primary" :disabled="loading" @click="handleMobileReset">
                {{ loading ? '提交中...' : '确认重置' }}
              </button>
              <button class="btn-secondary" @click="step = 1; errorMsg = ''">返回</button>
            </div>
          </template>
        </template>

        <!-- Success -->
        <template v-if="step === 4">
          <h2>✅ 密码重置成功</h2>
          <p class="right-desc">您的密码已成功重置，请使用新密码登录。</p>
          <div class="forgot-form">
            <button class="btn-primary" @click="goLogin">去登录</button>
          </div>
        </template>

        <div class="forgot-footer">
          <button class="link-btn" @click="goLogin">← 返回登录</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Sans+SC:wght@400;500;600;700&display=swap');

.forgot-page {
  min-height: 100vh; display: flex;
  font-family: 'Inter', 'Noto Sans SC', sans-serif;
}
.forgot-left {
  flex: 0 0 50%; display: flex; align-items: center; justify-content: center;
  background: linear-gradient(165deg, #f8fafc 0%, #eef2ff 50%, #e0e7ff 100%);
  color: #1e293b; padding: 48px;
}
.left-content { max-width: 340px; }
.left-brand { margin-bottom: 40px; }
.left-icon { font-size: 48px; }
.left-brand h1 { font-size: 36px; font-weight: 800; margin: 12px 0 4px; color: #4f46e5; }
.left-eng { font-size: 14px; color: #94a3b8; }
.left-slogan { font-size: 22px; font-weight: 600; color: #475569; margin-bottom: 32px; }

.left-steps { display: flex; flex-direction: column; gap: 16px; }
.step-item {
  display: flex; align-items: center; gap: 12px;
  padding: 14px 18px; border-radius: 12px;
  background: rgba(255,255,255,0.5); border: 1.5px solid #e2e8f0;
  font-size: 14px; color: #94a3b8; transition: all 0.3s;
}
.step-item.active { color: #4f46e5; border-color: #c7d2fe; background: rgba(238,242,255,0.8); }
.step-item.done { color: #22c55e; border-color: #86efac; background: rgba(220,252,231,0.5); }
.step-num {
  width: 28px; height: 28px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  background: #e2e8f0; color: #94a3b8; font-weight: 700; font-size: 13px; flex-shrink: 0;
}
.step-item.active .step-num { background: #4f46e5; color: white; }
.step-item.done .step-num { background: #22c55e; color: white; }

.forgot-right {
  flex: 0 0 50%; display: flex; align-items: center; justify-content: center;
  background: #ffffff; padding: 48px;
}
.right-card { width: 100%; max-width: 400px; }
.right-card h2 { font-size: 26px; font-weight: 700; color: #0f172a; margin: 0 0 8px; }
.right-desc { font-size: 14px; color: #64748b; margin: 0 0 28px; }

/* Method tabs */
.method-tabs {
  display: flex; gap: 0; margin-bottom: 20px;
  border-bottom: 2px solid #e2e8f0;
}
.method-tabs button {
  flex: 1; padding: 10px 0; border: none; background: none;
  font-size: 14px; font-weight: 500; color: #94a3b8;
  cursor: pointer; border-bottom: 2px solid transparent;
  margin-bottom: -2px; transition: all 0.2s;
}
.method-tabs button.active { color: #4f46e5; border-bottom-color: #4f46e5; }
.method-tabs button:hover { color: #4f46e5; }

.forgot-form { display: flex; flex-direction: column; gap: 8px; }
.forgot-form label { font-size: 13px; color: #475569; font-weight: 500; margin-top: 8px; }
.forgot-form label:first-child { margin-top: 0; }
.forgot-form input {
  padding: 12px 16px; border: 1.5px solid #e2e8f0; border-radius: 10px;
  font-size: 15px; color: #1e293b; background: #f8fafc;
}
.forgot-form input:focus {
  outline: none; border-color: #4f46e5; background: white;
  box-shadow: 0 0 0 3px rgba(79,70,229,0.1);
}
.question-display {
  padding: 14px 18px; background: linear-gradient(135deg, #eef2ff, #e8e0ff);
  border-radius: 10px; font-size: 15px; color: #4f46e5; font-weight: 600;
  border: 1px solid #c7d2fe;
}
.code-row { display: flex; gap: 8px; }
.code-row input { flex: 1; }
.btn-resend {
  white-space: nowrap; padding: 0 14px;
  border: 1.5px solid #4f46e5; border-radius: 10px;
  background: transparent; color: #4f46e5;
  font-size: 13px; font-weight: 500; cursor: pointer; transition: all 0.2s;
}
.btn-resend:hover:not(:disabled) { background: #eef2ff; }
.btn-resend:disabled { opacity: 0.5; cursor: not-allowed; border-color: #cbd5e1; color: #94a3b8; }

.form-error { color: #ef4444; font-size: 13px; margin: 4px 0 0; }
.btn-primary {
  padding: 14px; border-radius: 10px; border: none; margin-top: 12px;
  background: linear-gradient(135deg, #4f46e5, #6366f1); color: white;
  font-size: 16px; font-weight: 600; cursor: pointer; transition: all 0.2s;
}
.btn-primary:hover { transform: translateY(-1px); box-shadow: 0 6px 20px rgba(79,70,229,0.25); }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
.btn-secondary {
  padding: 12px; border-radius: 10px; border: 1.5px solid #e2e8f0;
  background: white; color: #64748b; font-size: 14px; cursor: pointer; transition: all 0.2s;
}
.btn-secondary:hover { border-color: #4f46e5; color: #4f46e5; }

.forgot-footer { margin-top: 32px; text-align: center; }
.link-btn {
  background: none; border: none; color: #94a3b8; font-size: 13px;
  cursor: pointer; text-decoration: none;
}
.link-btn:hover { color: #4f46e5; }
</style>
