<script setup lang="ts">
import { ref, onMounted } from 'vue'

function getToken() { return localStorage.getItem('lc_platform_token') || '' }
function getHeaders() { return { 'Authorization': `Bearer ${getToken()}`, 'Content-Type': 'application/json' } }

/* ── state ── */
const activeTab = ref<'profile' | 'security' | 'logs'>('profile')

/* profile */
const profile = ref({ displayName: '', loginName: '', email: '', mobile: '', roleName: '' })
const editingName = ref(false)
const nameInput = ref('')
const profileMsg = ref('')
const profileLoading = ref(false)

/* security */
const secTab = ref<'changePwd' | 'setEmail' | 'setMobile'>('changePwd')
const pwdForm = ref({ currentPassword: '', newPassword: '', confirmPassword: '' })
const pwdVisible = ref({ currentPassword: false, newPassword: false, confirmPassword: false })
const emailForm = ref({ currentPassword: '', email: '', code: '' })
const mobileForm = ref({ currentPassword: '', mobile: '', code: '' })
const secMsg = ref('')
const secLoading = ref(false)
const emailCodeCountdown = ref(0)
const mobileCodeCountdown = ref(0)

/* logs */
const logs = ref<any[]>([])
const logTotal = ref(0)
const logPage = ref(1)
const logPageSize = ref(20)
const logLoading = ref(false)

async function loadProfile() {
  try {
    const r = await fetch('/api/platform/auth/my-profile', { headers: getHeaders() })
    const d = await r.json()
    profile.value = {
      displayName: d.displayName || '',
      loginName: d.loginName || d.email || '',
      email: d.email || '',
      mobile: d.mobile || '',
      roleName: d.roleName || '平台管理员',
    }
  } catch {}
}

async function saveDisplayName() {
  const v = nameInput.value.trim()
  if (!v) return
  profileLoading.value = true; profileMsg.value = ''
  try {
    const r = await fetch('/api/platform/auth/profile', {
      method: 'PUT', headers: getHeaders(),
      body: JSON.stringify({ displayName: v }),
    })
    const d = await r.json()
    if (r.ok) { profile.value.displayName = v; editingName.value = false; profileMsg.value = '✅ 已保存' }
    else profileMsg.value = d.message || '保存失败'
  } catch { profileMsg.value = '网络错误' }
  profileLoading.value = false
}

async function loadLogs() {
  logLoading.value = true
  try {
    const r = await fetch(`/api/platform/auth/my-login-logs?pageNo=${logPage.value}&pageSize=${logPageSize.value}`, { headers: getHeaders() })
    const d = await r.json()
    if (d.code === 'OK') { logs.value = d.data.items || []; logTotal.value = d.data.total || 0 }
  } catch {}
  logLoading.value = false
}

async function handleChangePassword() {
  if (pwdForm.value.newPassword !== pwdForm.value.confirmPassword) { secMsg.value = '两次密码不一致'; return }
  if (pwdForm.value.newPassword.length < 6) { secMsg.value = '新密码至少6位'; return }
  secLoading.value = true; secMsg.value = ''
  try {
    const r = await fetch('/api/platform/auth/change-password', {
      method: 'POST', headers: getHeaders(),
      body: JSON.stringify({ currentPassword: pwdForm.value.currentPassword, newPassword: pwdForm.value.newPassword }),
    })
    const d = await r.json()
    secMsg.value = r.ok ? '✅ 密码修改成功' : (d.message || '修改失败')
    if (r.ok) pwdForm.value = { currentPassword: '', newPassword: '', confirmPassword: '' }
  } catch { secMsg.value = '网络错误' }
  secLoading.value = false
}

async function sendEmailBindCode() {
  if (!emailForm.value.email) { secMsg.value = '请输入邮箱'; return }
  secLoading.value = true; secMsg.value = ''
  try {
    const r = await fetch('/api/platform/auth/set-email/send-code', {
      method: 'POST', headers: getHeaders(),
      body: JSON.stringify({ email: emailForm.value.email, currentPassword: emailForm.value.currentPassword }),
    })
    const d = await r.json()
    if (r.ok) { secMsg.value = '✅ 验证码已发送'; emailCodeCountdown.value = 60; const t = setInterval(() => { emailCodeCountdown.value--; if (emailCodeCountdown.value <= 0) clearInterval(t) }, 1000) }
    else secMsg.value = d.message || '发送失败'
  } catch { secMsg.value = '网络错误' }
  secLoading.value = false
}

async function handleSetEmail() {
  if (!emailForm.value.code) { secMsg.value = '请输入验证码'; return }
  secLoading.value = true; secMsg.value = ''
  try {
    const r = await fetch('/api/platform/auth/set-email', {
      method: 'POST', headers: getHeaders(),
      body: JSON.stringify({ email: emailForm.value.email, code: emailForm.value.code, currentPassword: emailForm.value.currentPassword }),
    })
    const d = await r.json()
    secMsg.value = r.ok ? '✅ 邮箱绑定成功' : (d.message || '绑定失败')
    if (r.ok) { profile.value.email = emailForm.value.email; emailForm.value = { currentPassword: '', email: '', code: '' } }
  } catch { secMsg.value = '网络错误' }
  secLoading.value = false
}

async function sendMobileBindCode() {
  if (!mobileForm.value.mobile) { secMsg.value = '请输入手机号'; return }
  secLoading.value = true; secMsg.value = ''
  try {
    const r = await fetch('/api/platform/auth/set-mobile/send-code', {
      method: 'POST', headers: getHeaders(),
      body: JSON.stringify({ mobile: mobileForm.value.mobile, currentPassword: mobileForm.value.currentPassword }),
    })
    const d = await r.json()
    if (r.ok) { secMsg.value = '✅ 验证码已发送'; mobileCodeCountdown.value = 60; const t = setInterval(() => { mobileCodeCountdown.value--; if (mobileCodeCountdown.value <= 0) clearInterval(t) }, 1000) }
    else secMsg.value = d.message || '发送失败'
  } catch { secMsg.value = '网络错误' }
  secLoading.value = false
}

async function handleSetMobile() {
  if (!mobileForm.value.code) { secMsg.value = '请输入验证码'; return }
  secLoading.value = true; secMsg.value = ''
  try {
    const r = await fetch('/api/platform/auth/set-mobile', {
      method: 'POST', headers: getHeaders(),
      body: JSON.stringify({ mobile: mobileForm.value.mobile, code: mobileForm.value.code, currentPassword: mobileForm.value.currentPassword }),
    })
    const d = await r.json()
    secMsg.value = r.ok ? '✅ 手机绑定成功' : (d.message || '绑定失败')
    if (r.ok) { profile.value.mobile = mobileForm.value.mobile; mobileForm.value = { currentPassword: '', mobile: '', code: '' } }
  } catch { secMsg.value = '网络错误' }
  secLoading.value = false
}

function fmtTime(t: string) {
  if (!t) return '-'
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`
}

onMounted(() => { loadProfile(); loadLogs() })
</script>

<template>
  <div class="account-settings">
    <div class="page-header"><h2>个人中心</h2></div>

    <div class="tabs-bar">
      <button :class="{ active: activeTab === 'profile' }" @click="activeTab = 'profile'">个人信息</button>
      <button :class="{ active: activeTab === 'security' }" @click="activeTab = 'security'; secMsg = ''">账号安全</button>
      <button :class="{ active: activeTab === 'logs' }" @click="activeTab = 'logs'; loadLogs()">登录日志</button>
    </div>

    <!-- Tab 1: 个人信息 -->
    <div v-if="activeTab === 'profile'" class="tab-content">
      <div class="profile-card">
        <div class="avatar-circle">{{ (profile.displayName || profile.loginName || '?')[0] }}</div>
        <div class="profile-fields">
          <div class="field-row">
            <span class="field-label">显示名</span>
            <template v-if="editingName">
              <input v-model="nameInput" class="field-input" maxlength="50" @keyup.enter="saveDisplayName" />
              <button class="btn-sm btn-primary" @click="saveDisplayName" :disabled="profileLoading">保存</button>
              <button class="btn-sm" @click="editingName = false">取消</button>
            </template>
            <template v-else>
              <span class="field-value">{{ profile.displayName || '-' }}</span>
              <button class="btn-sm" @click="editingName = true; nameInput = profile.displayName">编辑</button>
            </template>
          </div>
          <div class="field-row"><span class="field-label">登录名</span><span class="field-value">{{ profile.loginName || '-' }}</span></div>
          <div class="field-row"><span class="field-label">角色</span><span class="field-value">{{ profile.roleName || '-' }}</span></div>
          <div class="field-row"><span class="field-label">邮箱</span><span class="field-value">{{ profile.email || '未绑定' }}</span></div>
          <div class="field-row"><span class="field-label">手机</span><span class="field-value">{{ profile.mobile || '未绑定' }}</span></div>
        </div>
        <div v-if="profileMsg" class="msg" :class="{ success: profileMsg.includes('✅') }">{{ profileMsg }}</div>
      </div>
    </div>

    <!-- Tab 2: 账号安全 -->
    <div v-if="activeTab === 'security'" class="tab-content">
      <div class="sec-tabs">
        <button :class="{ active: secTab === 'changePwd' }" @click="secTab = 'changePwd'; secMsg = ''">修改密码</button>
        <button :class="{ active: secTab === 'setEmail' }" @click="secTab = 'setEmail'; secMsg = ''">绑定邮箱</button>
        <button :class="{ active: secTab === 'setMobile' }" @click="secTab = 'setMobile'; secMsg = ''">绑定手机</button>
      </div>
      <div class="sec-content">
        <template v-if="secTab === 'changePwd'">
          <div class="form-group"><label>当前密码</label>
            <div class="input-row"><input :type="pwdVisible.currentPassword ? 'text' : 'password'" v-model="pwdForm.currentPassword" placeholder="输入当前密码" /><button class="btn-toggle" @click="pwdVisible.currentPassword = !pwdVisible.currentPassword">{{ pwdVisible.currentPassword ? '隐藏' : '显密' }}</button></div>
          </div>
          <div class="form-group"><label>新密码</label>
            <div class="input-row"><input :type="pwdVisible.newPassword ? 'text' : 'password'" v-model="pwdForm.newPassword" placeholder="至少6位" /><button class="btn-toggle" @click="pwdVisible.newPassword = !pwdVisible.newPassword">{{ pwdVisible.newPassword ? '隐藏' : '显密' }}</button></div>
          </div>
          <div class="form-group"><label>确认新密码</label>
            <div class="input-row"><input :type="pwdVisible.confirmPassword ? 'text' : 'password'" v-model="pwdForm.confirmPassword" placeholder="再次输入" /><button class="btn-toggle" @click="pwdVisible.confirmPassword = !pwdVisible.confirmPassword">{{ pwdVisible.confirmPassword ? '隐藏' : '显密' }}</button></div>
          </div>
          <div class="form-actions"><button class="btn-primary" @click="handleChangePassword" :disabled="secLoading">{{ secLoading ? '提交中...' : '确认修改' }}</button></div>
        </template>
        <template v-if="secTab === 'setEmail'">
          <p class="sec-desc">绑定邮箱后可使用邮箱验证码登录和找回密码</p>
          <div v-if="profile.email" class="form-group"><label>当前邮箱</label><div class="bound-badge">📧 {{ profile.email }}</div></div>
          <div class="form-group"><label>当前密码</label><input type="password" v-model="emailForm.currentPassword" placeholder="验证身份" /></div>
          <div class="form-group"><label>{{ profile.email ? '新邮箱' : '邮箱地址' }}</label><input type="email" v-model="emailForm.email" placeholder="zhangsan@example.com" /></div>
          <div class="form-group"><label>验证码</label>
            <div class="code-row"><input v-model="emailForm.code" placeholder="6位验证码" maxlength="6" /><button class="btn-send" @click="sendEmailBindCode" :disabled="emailCodeCountdown > 0 || secLoading">{{ emailCodeCountdown > 0 ? `${emailCodeCountdown}s` : '获取验证码' }}</button></div>
          </div>
          <div class="form-actions"><button class="btn-primary" @click="handleSetEmail" :disabled="secLoading">{{ secLoading ? '提交中...' : '保存' }}</button></div>
        </template>
        <template v-if="secTab === 'setMobile'">
          <p class="sec-desc">绑定手机后可使用手机验证码登录和找回密码</p>
          <div v-if="profile.mobile" class="form-group"><label>当前手机</label><div class="bound-badge">📱 {{ profile.mobile }}</div></div>
          <div class="form-group"><label>当前密码</label><input type="password" v-model="mobileForm.currentPassword" placeholder="验证身份" /></div>
          <div class="form-group"><label>{{ profile.mobile ? '新手机号' : '手机号' }}</label><input v-model="mobileForm.mobile" placeholder="13800138000" maxlength="11" /></div>
          <div class="form-group"><label>验证码</label>
            <div class="code-row"><input v-model="mobileForm.code" placeholder="6位验证码" maxlength="6" /><button class="btn-send" @click="sendMobileBindCode" :disabled="mobileCodeCountdown > 0 || secLoading">{{ mobileCodeCountdown > 0 ? `${mobileCodeCountdown}s` : '获取验证码' }}</button></div>
          </div>
          <div class="form-actions"><button class="btn-primary" @click="handleSetMobile" :disabled="secLoading">{{ secLoading ? '提交中...' : '保存' }}</button></div>
        </template>
        <div v-if="secMsg" class="msg" :class="{ success: secMsg.includes('✅') }">{{ secMsg }}</div>
      </div>
    </div>

    <!-- Tab 3: 登录日志 -->
    <div v-if="activeTab === 'logs'" class="tab-content">
      <div v-if="logLoading" class="loading-hint">加载中…</div>
      <table v-else class="log-table">
        <thead><tr><th>时间</th><th>登录方式</th><th>IP</th><th>结果</th><th>失败原因</th></tr></thead>
        <tbody>
          <tr v-for="l in logs" :key="l.id">
            <td>{{ fmtTime(l.createdAt) }}</td>
            <td>{{ l.loginMethod || '-' }}</td>
            <td>{{ l.ip || '-' }}</td>
            <td><span :class="l.result === 'SUCCESS' ? 'tag-ok' : 'tag-fail'">{{ l.result }}</span></td>
            <td>{{ l.failReason || '-' }}</td>
          </tr>
          <tr v-if="!logs.length"><td colspan="5" style="text-align:center;color:#999;">暂无日志</td></tr>
        </tbody>
      </table>
      <div v-if="logTotal > logPageSize" class="pager">
        <button :disabled="logPage <= 1" @click="logPage--; loadLogs()">上一页</button>
        <span>第 {{ logPage }} 页 / 共 {{ Math.ceil(logTotal / logPageSize) }} 页</span>
        <button :disabled="logPage >= Math.ceil(logTotal / logPageSize)" @click="logPage++; loadLogs()">下一页</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.account-settings { padding: 24px 32px; max-width: 900px; }
.page-header h2 { font-size: 20px; font-weight: 700; color: var(--lc-text-primary, #1e293b); margin: 0 0 16px; }
.tabs-bar { display: flex; gap: 0; border-bottom: 2px solid var(--lc-ghost-border, #e2e8f0); margin-bottom: 20px; }
.tabs-bar button { padding: 10px 20px; border: none; background: none; cursor: pointer; font-size: 14px; color: var(--lc-text-secondary, #64748b); border-bottom: 2px solid transparent; margin-bottom: -2px; transition: all .2s; }
.tabs-bar button.active { color: var(--lc-primary, #2563eb); border-bottom-color: var(--lc-primary, #2563eb); font-weight: 600; }
.tabs-bar button:hover { color: var(--lc-primary, #2563eb); }
.tab-content { animation: fadeIn .2s ease; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }
.profile-card { background: var(--lc-surface, #fff); border: 1px solid var(--lc-ghost-border, #e2e8f0); border-radius: 12px; padding: 24px; display: flex; gap: 24px; align-items: flex-start; }
.avatar-circle { width: 64px; height: 64px; border-radius: 50%; background: var(--lc-primary, #2563eb); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 700; flex-shrink: 0; }
.profile-fields { flex: 1; }
.field-row { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-bottom: 1px solid var(--lc-ghost-border, #f1f5f9); }
.field-row:last-child { border-bottom: none; }
.field-label { width: 70px; color: var(--lc-text-secondary, #64748b); font-size: 13px; flex-shrink: 0; }
.field-value { font-size: 14px; color: var(--lc-text-primary, #1e293b); }
.field-input { flex: 1; padding: 6px 10px; border: 1px solid var(--lc-ghost-border, #cbd5e1); border-radius: 6px; font-size: 14px; }
.btn-sm { padding: 4px 12px; font-size: 12px; border: 1px solid var(--lc-ghost-border, #cbd5e1); border-radius: 6px; background: var(--lc-surface, #fff); cursor: pointer; }
.btn-sm.btn-primary { background: var(--lc-primary, #2563eb); color: #fff; border-color: var(--lc-primary, #2563eb); }
.sec-tabs { display: flex; gap: 8px; margin-bottom: 16px; }
.sec-tabs button { padding: 6px 14px; border: 1px solid var(--lc-ghost-border, #cbd5e1); border-radius: 6px; background: var(--lc-surface, #fff); cursor: pointer; font-size: 13px; color: var(--lc-text-secondary, #64748b); }
.sec-tabs button.active { background: var(--lc-primary, #2563eb); color: #fff; border-color: var(--lc-primary, #2563eb); }
.sec-content { background: var(--lc-surface, #fff); border: 1px solid var(--lc-ghost-border, #e2e8f0); border-radius: 12px; padding: 24px; max-width: 480px; }
.sec-desc { font-size: 13px; color: var(--lc-text-secondary, #64748b); margin: 0 0 12px; }
.form-group { margin-bottom: 14px; }
.form-group label { display: block; font-size: 13px; color: var(--lc-text-secondary, #64748b); margin-bottom: 4px; }
.form-group input { width: 100%; padding: 8px 12px; border: 1px solid var(--lc-ghost-border, #cbd5e1); border-radius: 8px; font-size: 14px; box-sizing: border-box; }
.input-row { display: flex; gap: 8px; }
.input-row input { flex: 1; }
.btn-toggle { padding: 8px 10px; border: 1px solid var(--lc-ghost-border, #cbd5e1); border-radius: 8px; background: var(--lc-surface, #fff); cursor: pointer; font-size: 12px; white-space: nowrap; }
.code-row { display: flex; gap: 8px; }
.code-row input { flex: 1; }
.btn-send { padding: 8px 14px; border: 1px solid var(--lc-primary, #2563eb); border-radius: 8px; background: var(--lc-surface, #fff); color: var(--lc-primary, #2563eb); cursor: pointer; font-size: 13px; white-space: nowrap; }
.btn-send:disabled { opacity: .5; cursor: not-allowed; }
.bound-badge { padding: 8px 12px; background: #f0fdf4; border-radius: 8px; color: #16a34a; font-size: 13px; }
.form-actions { margin-top: 16px; }
.btn-primary { padding: 8px 20px; border: none; border-radius: 8px; background: var(--lc-primary, #2563eb); color: #fff; font-size: 14px; cursor: pointer; }
.btn-primary:disabled { opacity: .5; cursor: not-allowed; }
.msg { margin-top: 12px; padding: 8px 12px; border-radius: 8px; font-size: 13px; background: #fef2f2; color: #dc2626; }
.msg.success { background: #f0fdf4; color: #16a34a; }
.log-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.log-table th { text-align: left; padding: 10px 12px; background: var(--lc-surface-high, #f8fafc); color: var(--lc-text-secondary, #64748b); border-bottom: 2px solid var(--lc-ghost-border, #e2e8f0); font-weight: 600; }
.log-table td { padding: 10px 12px; border-bottom: 1px solid var(--lc-ghost-border, #f1f5f9); color: var(--lc-text-primary, #1e293b); }
.tag-ok { color: #16a34a; font-weight: 600; }
.tag-fail { color: #dc2626; font-weight: 600; }
.loading-hint { text-align: center; padding: 40px; color: var(--lc-text-secondary, #64748b); }
.pager { display: flex; align-items: center; justify-content: center; gap: 16px; padding: 16px 0; font-size: 13px; }
.pager button { padding: 6px 14px; border: 1px solid var(--lc-ghost-border, #cbd5e1); border-radius: 6px; background: var(--lc-surface, #fff); cursor: pointer; }
.pager button:disabled { opacity: .4; cursor: not-allowed; }
</style>
