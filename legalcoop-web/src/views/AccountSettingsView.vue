<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()

/* ── state ── */
const activeTab = ref<'profile' | 'security' | 'logs' | 'notifPrefs'>('profile')

/* profile */
const profile = ref({ displayName: '', loginName: '', roleCode: '', email: '', mobile: '' })
const editingName = ref(false)
const nameInput = ref('')
const profileMsg = ref('')
const profileLoading = ref(false)

/* security */
const secTab = ref<'changePwd' | 'setEmail' | 'setMobile' | 'setQuestion'>('changePwd')
const pwdForm = ref({ currentPassword: '', newPassword: '', confirmPassword: '' })
const pwdVisible = ref({ currentPassword: false, newPassword: false, confirmPassword: false })
const emailForm = ref({ currentPassword: '', email: '', code: '' })
const mobileForm = ref({ currentPassword: '', mobile: '', code: '' })
const questionForm = ref({ currentPassword: '', question: '', answer: '' })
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

/* notification prefs */
const NOTIF_EMAIL_TYPES = [
  { key: 'TASK_ASSIGNED',     icon: '📋', label: '任务分配', desc: '有新任务分配给您时' },
  { key: 'TASK_OVERDUE',      icon: '⏰', label: '任务超期', desc: '您的任务已超过截止日时' },
  { key: 'TASK_RETURNED',     icon: '↩️', label: '任务退回', desc: '您创建的任务被退回时' },
  { key: 'AUTO_TASK_CREATED', icon: '⚙️', label: '系统自动任务', desc: '系统自动创建的任务通知' },
  { key: 'APPROVAL_PENDING',  icon: '📝', label: '待审批', desc: '有新的审批需要您处理时' },
  { key: 'APPROVAL_REJECTED', icon: '❌', label: '审批驳回', desc: '您提交的审批被驳回时' },
  { key: 'CASE_ALERT',        icon: '🚨', label: '案件提醒', desc: '案件出现高优先级提醒时' },
  { key: 'INSTALLMENT_DUE',   icon: '💰', label: '履行逾期', desc: '和解协议履行逾期时' },
  { key: 'FOLLOW_UP_ASSIGNED',icon: '📌', label: '跟进分配', desc: '有新的协作跟进分配给您时' },
  { key: 'FOLLOW_UP_OVERDUE', icon: '⚠️', label: '跟进超期', desc: '您的协作跟进超期时' },
] as const
const prefEmailTypes = ref<string[]>([])
const prefLoading = ref(false)
const prefMsg = ref('')
const prefInitialized = ref(false)

async function loadNotifPrefs() {
  prefLoading.value = true
  prefMsg.value = ''
  try {
    const r = await fetch('/api/auth/notification-prefs', { headers: getHeaders() })
    const d = await r.json()
    if (d.data?.emailTypes) {
      prefEmailTypes.value = d.data.emailTypes
    } else {
      // Default: all enabled
      prefEmailTypes.value = NOTIF_EMAIL_TYPES.map(t => t.key)
    }
    prefInitialized.value = true
  } catch { prefMsg.value = '加载失败' }
  prefLoading.value = false
}

function togglePrefType(key: string) {
  const idx = prefEmailTypes.value.indexOf(key)
  if (idx >= 0) prefEmailTypes.value.splice(idx, 1)
  else prefEmailTypes.value.push(key)
}

function togglePrefAll(on: boolean) {
  prefEmailTypes.value = on ? NOTIF_EMAIL_TYPES.map(t => t.key) : []
}

async function saveNotifPrefs() {
  prefLoading.value = true
  prefMsg.value = ''
  try {
    const r = await fetch('/api/auth/notification-prefs', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ emailTypes: prefEmailTypes.value }),
    })
    const d = await r.json()
    prefMsg.value = r.ok ? '✅ 偏好已保存' : (d.message || '保存失败')
  } catch { prefMsg.value = '网络错误' }
  prefLoading.value = false
}

const roleLabel = computed(() => {
  const m: Record<string, string> = { team_admin: '管理员', lead_lawyer: '主办律师', lawyer: '律师', assistant: '助理' }
  return m[profile.value.roleCode] || profile.value.roleCode || '-'
})

function getHeaders() {
  return { 'Authorization': `Bearer ${auth.token}`, 'Content-Type': 'application/json' }
}

async function loadProfile() {
  try {
    const r = await fetch('/api/auth/my-profile', { headers: getHeaders() })
    const d = await r.json()
    profile.value = {
      displayName: d.displayName || '',
      loginName: d.loginName || '',
      roleCode: d.roleCode || '',
      email: d.email || '',
      mobile: d.mobile || '',
    }
  } catch {}
}

async function saveDisplayName() {
  const v = nameInput.value.trim()
  if (!v) return
  profileLoading.value = true
  profileMsg.value = ''
  try {
    const r = await fetch('/api/auth/profile', {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ displayName: v }),
    })
    const d = await r.json()
    if (r.ok) {
      profile.value.displayName = v
      editingName.value = false
      profileMsg.value = '✅ 已保存'
    } else {
      profileMsg.value = d.message || '保存失败'
    }
  } catch { profileMsg.value = '网络错误' }
  profileLoading.value = false
}

async function loadLogs() {
  logLoading.value = true
  try {
    const r = await fetch(`/api/auth/my-login-logs?pageNo=${logPage.value}&pageSize=${logPageSize.value}`, { headers: getHeaders() })
    const d = await r.json()
    if (d.code === 'OK') {
      logs.value = d.data.items || []
      logTotal.value = d.data.total || 0
    }
  } catch {}
  logLoading.value = false
}

/* ── security handlers ── */
async function handleChangePassword() {
  if (pwdForm.value.newPassword !== pwdForm.value.confirmPassword) { secMsg.value = '两次密码不一致'; return }
  if (pwdForm.value.newPassword.length < 6) { secMsg.value = '新密码至少6位'; return }
  secLoading.value = true; secMsg.value = ''
  try {
    const r = await fetch('/api/auth/change-password', {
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
    const r = await fetch('/api/auth/set-email/send-code', {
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
    const r = await fetch('/api/auth/set-email', {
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
    const r = await fetch('/api/auth/set-mobile/send-code', {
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
    const r = await fetch('/api/auth/set-mobile', {
      method: 'POST', headers: getHeaders(),
      body: JSON.stringify({ mobile: mobileForm.value.mobile, code: mobileForm.value.code, currentPassword: mobileForm.value.currentPassword }),
    })
    const d = await r.json()
    secMsg.value = r.ok ? '✅ 手机绑定成功' : (d.message || '绑定失败')
    if (r.ok) { profile.value.mobile = mobileForm.value.mobile; mobileForm.value = { currentPassword: '', mobile: '', code: '' } }
  } catch { secMsg.value = '网络错误' }
  secLoading.value = false
}

async function handleSetQuestion() {
  if (!questionForm.value.currentPassword || !questionForm.value.question || !questionForm.value.answer) { secMsg.value = '请填写完整'; return }
  secLoading.value = true; secMsg.value = ''
  try {
    const r = await fetch('/api/auth/set-security-question', {
      method: 'POST', headers: getHeaders(),
      body: JSON.stringify(questionForm.value),
    })
    const d = await r.json()
    secMsg.value = r.ok ? '✅ 安全问题已设置' : (d.message || '设置失败')
    if (r.ok) questionForm.value = { currentPassword: '', question: '', answer: '' }
  } catch { secMsg.value = '网络错误' }
  secLoading.value = false
}

function fmtTime(t: string) {
  if (!t) return '-'
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`
}

onMounted(() => {
  loadProfile()
  loadLogs()
})
</script>

<template>
  <div class="account-settings">
    <div class="page-header">
      <h2>个人中心</h2>
    </div>

    <div class="tabs-bar">
      <button :class="{ active: activeTab === 'profile' }" @click="activeTab = 'profile'">个人信息</button>
      <button :class="{ active: activeTab === 'security' }" @click="activeTab = 'security'; secMsg = ''">账号安全</button>
      <button :class="{ active: activeTab === 'notifPrefs' }" @click="activeTab = 'notifPrefs'; if(!prefInitialized) loadNotifPrefs()">通知偏好</button>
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
          <div class="field-row">
            <span class="field-label">登录名</span>
            <span class="field-value">{{ profile.loginName || '-' }}</span>
          </div>
          <div class="field-row">
            <span class="field-label">角色</span>
            <span class="field-value">{{ roleLabel }}</span>
          </div>
          <div class="field-row">
            <span class="field-label">租户</span>
            <span class="field-value">{{ auth.tenantName || '-' }}</span>
          </div>
          <div class="field-row">
            <span class="field-label">邮箱</span>
            <span class="field-value">{{ profile.email || '未绑定' }}</span>
          </div>
          <div class="field-row">
            <span class="field-label">手机</span>
            <span class="field-value">{{ profile.mobile || '未绑定' }}</span>
          </div>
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
        <button :class="{ active: secTab === 'setQuestion' }" @click="secTab = 'setQuestion'; secMsg = ''">安全问题</button>
      </div>

      <div class="sec-content">
        <!-- 修改密码 -->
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
          <div class="form-actions">
            <button class="btn-primary" @click="handleChangePassword" :disabled="secLoading">{{ secLoading ? '提交中...' : '确认修改' }}</button>
          </div>
        </template>
        <!-- 绑定邮箱 -->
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
        <!-- 绑定手机 -->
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
        <!-- 安全问题 -->
        <template v-if="secTab === 'setQuestion'">
          <p class="sec-desc">设置安全问题后，忘记密码时可通过回答问题找回</p>
          <div class="form-group"><label>当前密码</label><input type="password" v-model="questionForm.currentPassword" placeholder="验证身份" /></div>
          <div class="form-group"><label>安全问题</label><input v-model="questionForm.question" placeholder="如：我的小学名字是什么？" /></div>
          <div class="form-group"><label>答案</label><input v-model="questionForm.answer" placeholder="请输入答案" /></div>
          <div class="form-actions"><button class="btn-primary" @click="handleSetQuestion" :disabled="secLoading">{{ secLoading ? '提交中...' : '保存' }}</button></div>
        </template>
        <div v-if="secMsg" class="msg" :class="{ success: secMsg.includes('✅') }">{{ secMsg }}</div>
      </div>
    </div>

    <!-- Tab 3: 通知偏好 -->
    <div v-if="activeTab === 'notifPrefs'" class="tab-content">
      <div class="pref-card">
        <div class="pref-intro">
          <h3>📧 邮件通知偏好</h3>
          <p>选择您希望通过邮件接收的通知类型。取消勾选后，对应类型只会在站内通知，不再发送邮件。</p>
        </div>
        <div v-if="prefLoading && !prefInitialized" class="loading-hint">加载中…</div>
        <template v-else>
          <div class="pref-toggle-all">
            <button class="btn-sm btn-primary" @click="togglePrefAll(true)">全选</button>
            <button class="btn-sm" @click="togglePrefAll(false)">全不选</button>
            <span class="pref-summary">已启用 {{ prefEmailTypes.length }} / {{ NOTIF_EMAIL_TYPES.length }} 项</span>
          </div>
          <div class="pref-list">
            <label v-for="t in NOTIF_EMAIL_TYPES" :key="t.key" class="pref-item" :class="{ on: prefEmailTypes.includes(t.key) }">
              <input type="checkbox" :checked="prefEmailTypes.includes(t.key)" @change="togglePrefType(t.key)" />
              <span class="pref-icon">{{ t.icon }}</span>
              <div class="pref-text">
                <span class="pref-label">{{ t.label }}</span>
                <span class="pref-desc">{{ t.desc }}</span>
              </div>
              <span class="pref-switch" :class="{ on: prefEmailTypes.includes(t.key) }">{{ prefEmailTypes.includes(t.key) ? '已开启' : '已关闭' }}</span>
            </label>
          </div>
          <div class="form-actions">
            <button class="btn-primary" @click="saveNotifPrefs" :disabled="prefLoading">{{ prefLoading ? '保存中...' : '保存偏好' }}</button>
          </div>
          <div v-if="prefMsg" class="msg" :class="{ success: prefMsg.includes('✅') }">{{ prefMsg }}</div>
        </template>
      </div>
    </div>

    <!-- Tab 4: 登录日志 -->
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

/* profile */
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

/* security */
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

/* msg */
.msg { margin-top: 12px; padding: 8px 12px; border-radius: 8px; font-size: 13px; background: #fef2f2; color: #dc2626; }
.msg.success { background: #f0fdf4; color: #16a34a; }

/* logs */
.log-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.log-table th { text-align: left; padding: 10px 12px; background: var(--lc-surface-high, #f8fafc); color: var(--lc-text-secondary, #64748b); border-bottom: 2px solid var(--lc-ghost-border, #e2e8f0); font-weight: 600; }
.log-table td { padding: 10px 12px; border-bottom: 1px solid var(--lc-ghost-border, #f1f5f9); color: var(--lc-text-primary, #1e293b); }
.tag-ok { color: #16a34a; font-weight: 600; }
.tag-fail { color: #dc2626; font-weight: 600; }
.loading-hint { text-align: center; padding: 40px; color: var(--lc-text-secondary, #64748b); }
.pager { display: flex; align-items: center; justify-content: center; gap: 16px; padding: 16px 0; font-size: 13px; }
.pager button { padding: 6px 14px; border: 1px solid var(--lc-ghost-border, #cbd5e1); border-radius: 6px; background: var(--lc-surface, #fff); cursor: pointer; }
.pager button:disabled { opacity: .4; cursor: not-allowed; }

/* notification prefs */
.pref-card { background: var(--lc-surface, #fff); border: 1px solid var(--lc-ghost-border, #e2e8f0); border-radius: 12px; padding: 24px; max-width: 640px; }
.pref-intro h3 { font-size: 16px; font-weight: 700; color: var(--lc-text-primary, #1e293b); margin: 0 0 6px; }
.pref-intro p { font-size: 13px; color: var(--lc-text-secondary, #64748b); margin: 0 0 16px; line-height: 1.5; }
.pref-toggle-all { display: flex; gap: 8px; align-items: center; margin-bottom: 12px; }
.pref-summary { font-size: 12px; color: var(--lc-text-secondary, #64748b); margin-left: auto; }
.pref-list { display: flex; flex-direction: column; gap: 2px; }
.pref-item { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 8px; cursor: pointer; transition: background .15s; border: 1px solid transparent; }
.pref-item:hover { background: var(--lc-surface-high, #f8fafc); }
.pref-item.on { background: #eff6ff; border-color: #bfdbfe; }
.pref-item input[type="checkbox"] { width: 16px; height: 16px; accent-color: var(--lc-primary, #2563eb); flex-shrink: 0; cursor: pointer; }
.pref-icon { font-size: 20px; flex-shrink: 0; }
.pref-text { flex: 1; min-width: 0; }
.pref-label { display: block; font-size: 14px; font-weight: 600; color: var(--lc-text-primary, #1e293b); }
.pref-desc { display: block; font-size: 12px; color: var(--lc-text-secondary, #64748b); margin-top: 2px; }
.pref-switch { font-size: 11px; padding: 2px 8px; border-radius: 10px; background: var(--lc-surface-high, #f1f5f9); color: var(--lc-text-secondary, #94a3b8); white-space: nowrap; flex-shrink: 0; }
.pref-switch.on { background: #dbeafe; color: var(--lc-primary, #2563eb); }
</style>
