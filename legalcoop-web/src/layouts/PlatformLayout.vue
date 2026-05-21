<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'

const router = useRouter()
function handleLogout() {
  localStorage.removeItem('lc_platform_token')
  localStorage.removeItem('lc_platform_role')
  router.push('/platform/login')
}

// Account settings modal
const showPwdModal = ref(false)
const pwdTab = ref<'changePwd' | 'setEmail' | 'setMobile'>('changePwd')
const pwdForm = ref({ currentPassword: '', newPassword: '', confirmPassword: '' })
const pwdVisible = ref({ currentPassword: false, newPassword: false, confirmPassword: false })
const emailForm = ref({ currentPassword: '', email: '', code: '' })
const mobileForm = ref({ currentPassword: '', mobile: '', code: '' })
const pwdMsg = ref('')
const pwdLoading = ref(false)
const currentEmail = ref('')
const currentMobile = ref('')
const emailCodeCountdown = ref(0)
const mobileCodeCountdown = ref(0)
let emailCountdownTimer: ReturnType<typeof setInterval> | null = null
let mobileCountdownTimer: ReturnType<typeof setInterval> | null = null

function getToken() { return localStorage.getItem('lc_platform_token') || '' }

function openPwdModal() {
  showPwdModal.value = true
  pwdTab.value = 'changePwd'
  pwdForm.value = { currentPassword: '', newPassword: '', confirmPassword: '' }
  pwdVisible.value = { currentPassword: false, newPassword: false, confirmPassword: false }
  emailForm.value = { currentPassword: '', email: '', code: '' }
  mobileForm.value = { currentPassword: '', mobile: '', code: '' }
  pwdMsg.value = ''
  emailCodeCountdown.value = 0
  mobileCodeCountdown.value = 0
  loadProfile()
}

async function loadProfile() {
  try {
    const res = await fetch('/api/platform/auth/my-profile', {
      headers: { 'Authorization': `Bearer ${getToken()}` }
    })
    if (res.ok) {
      const data = await res.json()
      currentEmail.value = data.email || ''
      currentMobile.value = data.mobile || ''
    }
  } catch {}
}

async function handleChangePassword() {
  pwdMsg.value = ''
  if (!pwdForm.value.currentPassword || !pwdForm.value.newPassword) { pwdMsg.value = '请填写当前密码和新密码'; return }
  if (pwdForm.value.newPassword !== pwdForm.value.confirmPassword) { pwdMsg.value = '两次新密码不一致'; return }
  if (pwdForm.value.newPassword.length < 6) { pwdMsg.value = '新密码至少 6 位'; return }
  pwdLoading.value = true
  try {
    const res = await fetch('/api/platform/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
      body: JSON.stringify({ currentPassword: pwdForm.value.currentPassword, newPassword: pwdForm.value.newPassword })
    })
    const data = await res.json()
    if (res.ok) {
      pwdMsg.value = '✅ 密码修改成功'
      setTimeout(() => { showPwdModal.value = false; pwdMsg.value = '' }, 1500)
    } else { pwdMsg.value = data.message || '修改失败' }
  } catch { pwdMsg.value = '网络错误' }
  pwdLoading.value = false
}

async function sendEmailBindCode() {
  if (!emailForm.value.email.trim()) { pwdMsg.value = '请输入邮箱地址'; return }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailForm.value.email.trim())) { pwdMsg.value = '邮箱格式不正确'; return }
  if (emailCodeCountdown.value > 0) return
  pwdLoading.value = true; pwdMsg.value = ''
  try {
    const res = await fetch('/api/platform/auth/set-email/send-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
      body: JSON.stringify({ email: emailForm.value.email.trim() })
    })
    const data = await res.json()
    if (res.ok) {
      pwdMsg.value = '✅ 验证码已发送到邮箱'
      emailCodeCountdown.value = 60
      emailCountdownTimer = setInterval(() => {
        emailCodeCountdown.value--
        if (emailCodeCountdown.value <= 0 && emailCountdownTimer) { clearInterval(emailCountdownTimer); emailCountdownTimer = null }
      }, 1000)
    } else { pwdMsg.value = data.message || '发送失败' }
  } catch { pwdMsg.value = '网络错误' }
  pwdLoading.value = false
}

async function handleSetEmail() {
  pwdMsg.value = ''
  if (!emailForm.value.currentPassword) { pwdMsg.value = '请输入当前密码'; return }
  if (!emailForm.value.email.trim()) { pwdMsg.value = '请输入邮箱地址'; return }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailForm.value.email.trim())) { pwdMsg.value = '邮箱格式不正确'; return }
  pwdLoading.value = true
  try {
    const res = await fetch('/api/platform/auth/set-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
      body: JSON.stringify({
        currentPassword: emailForm.value.currentPassword,
        email: emailForm.value.email.trim(),
        code: emailForm.value.code.trim() || undefined
      })
    })
    const data = await res.json()
    if (res.ok) {
      pwdMsg.value = '✅ 邮箱绑定成功'
      currentEmail.value = emailForm.value.email.trim()
      setTimeout(() => { showPwdModal.value = false; pwdMsg.value = '' }, 1500)
    } else { pwdMsg.value = data.message || '绑定失败' }
  } catch { pwdMsg.value = '网络错误' }
  pwdLoading.value = false
}

async function sendMobileBindCode() {
  const mob = mobileForm.value.mobile.trim()
  if (!mob) { pwdMsg.value = '请输入手机号'; return }
  if (!/^1[3-9]\d{9}$/.test(mob)) { pwdMsg.value = '手机号格式不正确'; return }
  if (mobileCodeCountdown.value > 0) return
  pwdLoading.value = true; pwdMsg.value = ''
  try {
    const res = await fetch('/api/platform/auth/set-mobile/send-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
      body: JSON.stringify({ mobile: mob })
    })
    const data = await res.json()
    if (res.ok) {
      pwdMsg.value = '✅ 验证码已发送到手机'
      mobileCodeCountdown.value = 60
      mobileCountdownTimer = setInterval(() => {
        mobileCodeCountdown.value--
        if (mobileCodeCountdown.value <= 0 && mobileCountdownTimer) { clearInterval(mobileCountdownTimer); mobileCountdownTimer = null }
      }, 1000)
    } else { pwdMsg.value = data.message || '发送失败' }
  } catch { pwdMsg.value = '网络错误' }
  pwdLoading.value = false
}

async function handleSetMobile() {
  pwdMsg.value = ''
  if (!mobileForm.value.currentPassword) { pwdMsg.value = '请输入当前密码'; return }
  const mob = mobileForm.value.mobile.trim()
  if (!mob) { pwdMsg.value = '请输入手机号'; return }
  if (!/^1[3-9]\d{9}$/.test(mob)) { pwdMsg.value = '手机号格式不正确'; return }
  pwdLoading.value = true
  try {
    const res = await fetch('/api/platform/auth/set-mobile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${getToken()}` },
      body: JSON.stringify({
        currentPassword: mobileForm.value.currentPassword,
        mobile: mob,
        code: mobileForm.value.code.trim() || undefined
      })
    })
    const data = await res.json()
    if (res.ok) {
      pwdMsg.value = '✅ 手机号绑定成功'
      currentMobile.value = mob
      setTimeout(() => { showPwdModal.value = false; pwdMsg.value = '' }, 1500)
    } else { pwdMsg.value = data.message || '绑定失败' }
  } catch { pwdMsg.value = '网络错误' }
  pwdLoading.value = false
}
</script>

<template>
  <div class="platform-layout">
    <aside class="platform-sidebar">
      <div class="sidebar-logo">
        <span class="logo-icon">⚙</span>
        <h2>律谷</h2>
        <span class="logo-sub">平台控制台</span>
      </div>
      <nav class="sidebar-nav">
        <router-link to="/platform" class="nav-item" exact-active-class="active">
          <span class="nav-icon">📊</span><span class="nav-label">健康概览</span>
        </router-link>
        <router-link to="/platform/tenants" class="nav-item" active-class="active">
          <span class="nav-icon">🏢</span><span class="nav-label">租户管理</span>
        </router-link>
        <router-link to="/platform/audit" class="nav-item" active-class="active">
          <span class="nav-icon">📋</span><span class="nav-label">审计台账</span>
        </router-link>
        <router-link to="/platform/tickets" class="nav-item" active-class="active">
          <span class="nav-icon">🎫</span><span class="nav-label">工单工作台</span>
        </router-link>
        <router-link to="/platform/security" class="nav-item" active-class="active">
          <span class="nav-icon">🔐</span><span class="nav-label">安全管理</span>
        </router-link>
        <router-link to="/platform/rate-index" class="nav-item" active-class="active">
          <span class="nav-icon">💹</span><span class="nav-label">LPR利率维护</span>
        </router-link>
        <router-link to="/platform/config/workflows" class="nav-item" active-class="active">
          <span class="nav-icon">🧩</span><span class="nav-label">工作流模板中心</span>
        </router-link>
        <router-link to="/platform/config/releases" class="nav-item" active-class="active">
          <span class="nav-icon">🗂</span><span class="nav-label">发布与审计中心</span>
        </router-link>
        <router-link to="/platform/config/dicts" class="nav-item" active-class="active">
          <span class="nav-icon">🧱</span><span class="nav-label">字典与分类中心</span>
        </router-link>
        <router-link to="/platform/config/rule-ops" class="nav-item" active-class="active">
          <span class="nav-icon">🛠</span><span class="nav-label">规则治理与运维</span>
        </router-link>
      </nav>
      <div class="sidebar-footer">
        <span class="version">v0.1.0-M1R3</span>
      </div>
    </aside>
    <div class="platform-right">
      <header class="platform-topbar">
        <div></div>
        <div class="topbar-right">
          <router-link to="/platform/account" class="btn-account">⚙️ 个人中心</router-link>
          <button class="btn-changepwd" @click="openPwdModal">🔒 账号设置</button>
          <button class="btn-logout" @click="handleLogout">退出</button>
        </div>
      </header>
      <main class="platform-main">
        <router-view />
      </main>
    </div>

    <!-- Account Settings Modal -->
    <div v-if="showPwdModal" class="modal-overlay" @click.self="showPwdModal = false">
      <div class="modal-box">
        <div class="modal-tabs">
          <button :class="{ active: pwdTab === 'changePwd' }" @click="pwdTab = 'changePwd'; pwdMsg = ''">修改密码</button>
          <button :class="{ active: pwdTab === 'setEmail' }" @click="pwdTab = 'setEmail'; pwdMsg = ''">绑定邮箱</button>
          <button :class="{ active: pwdTab === 'setMobile' }" @click="pwdTab = 'setMobile'; pwdMsg = ''">绑定手机</button>
        </div>
        <!-- 修改密码 -->
        <template v-if="pwdTab === 'changePwd'">
          <div class="form-group">
            <label>当前密码</label>
            <div class="input-with-toggle">
              <input :type="pwdVisible.currentPassword ? 'text' : 'password'" v-model="pwdForm.currentPassword" placeholder="输入当前密码" />
              <button type="button" class="btn-toggle" @click="pwdVisible.currentPassword = !pwdVisible.currentPassword">{{ pwdVisible.currentPassword ? '隐藏' : '显密' }}</button>
            </div>
          </div>
          <div class="form-group">
            <label>新密码</label>
            <div class="input-with-toggle">
              <input :type="pwdVisible.newPassword ? 'text' : 'password'" v-model="pwdForm.newPassword" placeholder="至少 6 位" />
              <button type="button" class="btn-toggle" @click="pwdVisible.newPassword = !pwdVisible.newPassword">{{ pwdVisible.newPassword ? '隐藏' : '显密' }}</button>
            </div>
          </div>
          <div class="form-group">
            <label>确认新密码</label>
            <div class="input-with-toggle">
              <input :type="pwdVisible.confirmPassword ? 'text' : 'password'" v-model="pwdForm.confirmPassword" placeholder="再次输入新密码" />
              <button type="button" class="btn-toggle" @click="pwdVisible.confirmPassword = !pwdVisible.confirmPassword">{{ pwdVisible.confirmPassword ? '隐藏' : '显密' }}</button>
            </div>
          </div>
          <div v-if="pwdMsg" class="pwd-msg" :class="{ success: pwdMsg.includes('✅') }">{{ pwdMsg }}</div>
          <div class="modal-actions">
            <button @click="showPwdModal = false" class="btn-cancel">取消</button>
            <button @click="handleChangePassword" :disabled="pwdLoading" class="btn-confirm">{{ pwdLoading ? '提交中...' : '确认修改' }}</button>
          </div>
        </template>
        <!-- 绑定邮箱 -->
        <template v-if="pwdTab === 'setEmail'">
          <p class="tab-desc">绑定邮箱后可使用邮箱验证码登录和找回密码</p>
          <div v-if="currentEmail" class="form-group">
            <label>当前邮箱</label>
            <div style="padding:8px 12px;background:#f0fdf4;border-radius:8px;color:#16a34a;font-size:13px;">📧 {{ currentEmail }}</div>
          </div>
          <div class="form-group">
            <label>当前密码（验证身份）</label>
            <input type="password" v-model="emailForm.currentPassword" placeholder="输入当前密码" />
          </div>
          <div class="form-group">
            <label>{{ currentEmail ? '新邮箱地址' : '邮箱地址' }}</label>
            <input type="email" v-model="emailForm.email" placeholder="如：admin@example.com" />
          </div>
          <div class="form-group">
            <label>邮箱验证码</label>
            <div class="code-row">
              <input v-model="emailForm.code" placeholder="6位验证码" maxlength="6" />
              <button class="btn-send-code" @click="sendEmailBindCode" :disabled="emailCodeCountdown > 0 || pwdLoading">
                {{ emailCodeCountdown > 0 ? `${emailCodeCountdown}s` : '获取验证码' }}
              </button>
            </div>
          </div>
          <div v-if="pwdMsg" class="pwd-msg" :class="{ success: pwdMsg.includes('✅') }">{{ pwdMsg }}</div>
          <div class="modal-actions">
            <button @click="showPwdModal = false" class="btn-cancel">取消</button>
            <button @click="handleSetEmail" :disabled="pwdLoading" class="btn-confirm">{{ pwdLoading ? '提交中...' : '保存' }}</button>
          </div>
        </template>
        <!-- 绑定手机 -->
        <template v-if="pwdTab === 'setMobile'">
          <p class="tab-desc">绑定手机后可使用手机验证码登录和找回密码</p>
          <div v-if="currentMobile" class="form-group">
            <label>当前手机</label>
            <div style="padding:8px 12px;background:#f0fdf4;border-radius:8px;color:#16a34a;font-size:13px;">📱 {{ currentMobile }}</div>
          </div>
          <div class="form-group">
            <label>当前密码（验证身份）</label>
            <input type="password" v-model="mobileForm.currentPassword" placeholder="输入当前密码" />
          </div>
          <div class="form-group">
            <label>{{ currentMobile ? '新手机号' : '手机号' }}</label>
            <input v-model="mobileForm.mobile" placeholder="如：13800138000" maxlength="11" />
          </div>
          <div class="form-group">
            <label>短信验证码</label>
            <div class="code-row">
              <input v-model="mobileForm.code" placeholder="6位验证码" maxlength="6" />
              <button class="btn-send-code" @click="sendMobileBindCode" :disabled="mobileCodeCountdown > 0 || pwdLoading">
                {{ mobileCodeCountdown > 0 ? `${mobileCodeCountdown}s` : '获取验证码' }}
              </button>
            </div>
          </div>
          <div v-if="pwdMsg" class="pwd-msg" :class="{ success: pwdMsg.includes('✅') }">{{ pwdMsg }}</div>
          <div class="modal-actions">
            <button @click="showPwdModal = false" class="btn-cancel">取消</button>
            <button @click="handleSetMobile" :disabled="pwdLoading" class="btn-confirm">{{ pwdLoading ? '提交中...' : '保存' }}</button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.platform-layout {
  --lc-surface: var(--surface, #f9f9ff);
  --lc-surface-low: var(--surface-container-low, #f0f3ff);
  --lc-surface-lowest: var(--surface-container-lowest, #ffffff);
  --lc-surface-high: var(--surface-container-high, #dfe8ff);
  --lc-primary: var(--primary, #0037d0);
  --lc-primary-container: var(--primary_container, #1b4dff);
  --lc-on-surface: var(--on_surface, #111c2d);
  --lc-on-secondary: var(--on_secondary_container, #586579);
  --lc-danger: var(--tertiary_container, #c51d13);
  --lc-ghost-border: var(--border-default, rgba(196, 197, 217, 0.15));
  --lc-ambient-shadow: var(--ops-ambient-shadow, 0 0 24px rgba(17, 28, 45, 0.04));

  display: flex;
  min-height: 100vh;
  background: var(--lc-surface);
  font-family: "PingFang SC", "Manrope", "Microsoft YaHei", sans-serif;
}
.platform-sidebar {
  width: 224px;
  background: var(--lc-surface-low);
  display: flex; flex-direction: column;
}
.sidebar-logo { 
  height: 50px; display: flex; align-items: center; justify-content: center; gap: 8px;
  background: var(--lc-surface-low);
}
.logo-icon { font-size: 20px; color: var(--lc-primary); }
.sidebar-logo h2 {
  font-size: 1rem; margin: 0; color: var(--lc-on-surface); font-weight: 700;
}
.logo-sub { font-size: 0.6875rem; color: var(--lc-on-secondary); }
.sidebar-nav { flex: 1; padding: 12px 0; display: flex; flex-direction: column; overflow-y: auto; }
.nav-item {
  display: flex; align-items: center; gap: 10px; padding: 10px 20px;
  color: var(--lc-on-surface); text-decoration: none; font-size: 0.875rem; transition: background 0.2s;
}
.nav-item:hover { background: var(--lc-surface-high); color: var(--lc-primary); }
.nav-item.active { background: var(--lc-surface-lowest); color: var(--lc-primary); font-weight: 600; }
.nav-icon { font-size: 16px; width: 20px; text-align: center; }
.sidebar-footer { padding: 16px 20px; display: flex; flex-direction: column; gap: 10px; }
.btn-changepwd {
  padding: 4px 12px; background: var(--lc-surface-lowest); color: var(--lc-on-surface);
  border: 1px solid var(--lc-ghost-border); border-radius: 4px; cursor: pointer; font-size: 12px;
}
.btn-changepwd:hover { background: var(--lc-surface-high); border-color: var(--lc-primary); color: var(--lc-primary); }
.btn-logout {
  padding: 4px 12px; background: var(--lc-surface-lowest); color: var(--lc-on-surface);
  border: 1px solid var(--lc-ghost-border); border-radius: 4px; cursor: pointer; font-size: 12px;
}
.btn-logout:hover { background: var(--lc-danger); color: var(--lc-surface-lowest); border-color: var(--lc-danger); }

/* Modal */
.modal-overlay {
  position: fixed; top: 0; left: 0; width: 100%; height: 100%;
  background: rgba(17, 28, 45, 0.2); display: flex; align-items: center; justify-content: center; z-index: 999;
}
.modal-box {
  background: var(--lc-surface-lowest);
  border: 1px solid var(--lc-ghost-border);
  border-radius: 6px;
  padding: 24px;
  width: 400px;
  color: var(--lc-on-surface);
  box-shadow: var(--lc-ambient-shadow);
}
.modal-box h3 { margin: 0 0 20px; font-size: 1rem; color: var(--lc-on-surface); font-weight: 700; }
.form-group { margin-bottom: 16px; }
.form-group label { display: block; font-size: 0.75rem; color: var(--lc-on-secondary); margin-bottom: 6px; }
.form-group input {
  width: 100%; padding: 8px 12px; background: var(--lc-surface-lowest); border: 1px solid var(--lc-ghost-border);
  border-radius: 4px; color: var(--lc-on-surface); font-size: 0.875rem; box-sizing: border-box; transition: border-color 0.2s;
}
.form-group input:focus { outline: none; border: 2px solid var(--lc-primary); }
.input-with-toggle {
  display: flex;
  gap: 8px;
  align-items: center;
}
.input-with-toggle input {
  flex: 1;
}
.btn-toggle {
  min-width: 64px;
  height: 34px;
  border: 1px solid var(--lc-ghost-border);
  border-radius: 4px;
  background: var(--lc-surface-lowest);
  color: var(--lc-on-surface);
  font-size: 12px;
  cursor: pointer;
}
.btn-toggle:hover {
  border-color: var(--lc-primary);
  color: var(--lc-primary);
}
.pwd-msg { font-size: 0.75rem; color: var(--lc-danger); margin-bottom: 12px; }
.pwd-msg.success { color: var(--lc-on-secondary); }
.modal-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 24px; }
.btn-cancel {
  padding: 0 16px; height: 32px; background: var(--lc-surface-lowest); border: 1px solid var(--lc-ghost-border);
  border-radius: 4px; color: var(--lc-on-surface); cursor: pointer; font-size: 0.875rem;
}
.btn-cancel:hover { background: var(--lc-surface-high); color: var(--lc-primary); border-color: var(--lc-primary); }
.btn-confirm {
  padding: 0 16px;
  height: 32px;
  background: linear-gradient(135deg, var(--lc-primary) 0%, var(--lc-primary-container) 100%);
  border: none;
  border-radius: 4px;
  color: var(--lc-surface-lowest);
  cursor: pointer;
  font-size: 0.875rem;
}
.btn-confirm:hover { filter: brightness(0.98); }
.btn-confirm:disabled { opacity: 0.5; cursor: not-allowed; }
.modal-tabs { display: flex; gap: 0; margin-bottom: 16px; border-bottom: 1px solid var(--lc-ghost-border); }
.modal-tabs button {
  flex: 1; padding: 10px 0; border: none; background: none; font-size: 0.875rem; font-weight: 500;
  color: var(--lc-on-secondary); cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -2px; transition: all 0.2s;
}
.modal-tabs button.active { color: var(--lc-primary); border-bottom-color: var(--lc-primary); }
.modal-tabs button:hover { color: var(--lc-primary); }
.tab-desc { font-size: 0.75rem; color: var(--lc-on-secondary); margin: 0 0 12px; line-height: 1.5; }
.code-row { display: flex; gap: 8px; align-items: center; }
.code-row input { flex: 1; }
.btn-send-code {
  min-width: 100px; height: 34px; padding: 0 12px;
  border: 1px solid var(--lc-primary); border-radius: 4px;
  background: var(--lc-surface-lowest); color: var(--lc-primary);
  font-size: 0.75rem; cursor: pointer; white-space: nowrap; transition: all 0.15s;
}
.btn-send-code:hover:not(:disabled) { background: var(--lc-surface-high); }
.btn-send-code:disabled { opacity: 0.5; cursor: not-allowed; }
.platform-main { flex: 1; padding: 24px; overflow-y: auto; background: var(--lc-surface); }
.platform-right { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
.platform-topbar { height: 50px; display: flex; align-items: center; justify-content: space-between; padding: 0 24px; background: var(--lc-surface-lowest); border-bottom: 1px solid var(--lc-ghost-border); flex-shrink: 0; }
.topbar-right { display: flex; align-items: center; gap: 12px; }
.btn-account { padding: 4px 12px; border: 1px solid var(--lc-primary); border-radius: 4px; background: var(--lc-surface-lowest); color: var(--lc-primary); font-size: 12px; cursor: pointer; text-decoration: none; transition: all 0.15s; }
.btn-account:hover { background: var(--lc-surface-high); }
.version { font-size: 11px; color: var(--lc-on-secondary); opacity: 0.6; text-align: center; }
</style>
