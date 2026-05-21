<script setup lang="ts">
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute, type RouteLocationRaw } from 'vue-router'
import { useAuthStore } from '../stores'
import { notificationApi, type NotificationItem } from '../api/notifications'
import { taskCenterApi } from '../api/tasks'
import ShortcutMenu from '../components/ShortcutMenu.vue'
import {
  type CaseLensView,
  type CaseScope,
  buildCaseListLocation,
  resolveCaseListBackLabel,
  resolveCaseListState,
  resolveCaseListStateFromPath,
  resolveDefaultCaseScope,
} from '../utils/case-management-lens'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const DEV_PREVIEW_TENANT_ID = 'T-DEMO-001'
const PREVIEW_DEV_PORTS = new Set(['4173', '5173'])

function isLocalPreviewTenant(): boolean {
  if (typeof window === 'undefined') return false
  if (window.location.hostname !== '127.0.0.1' || !PREVIEW_DEV_PORTS.has(window.location.port)) return false
  return String(auth.tenantId || '').trim() === DEV_PREVIEW_TENANT_ID
}

// ── User dropdown ──
const showUserMenu = ref(false)
function onDocClick(e: MouseEvent) {
  const wrapper = document.querySelector('.user-dropdown-wrapper')
  if (wrapper && !wrapper.contains(e.target as Node)) showUserMenu.value = false
}

type NavItem = {
  key: string
  path: string
  to: RouteLocationRaw
  label: string
  icon: string
  minRole: 'all' | 'manager' | 'system_governance' | 'business_governance'
  permission?: string
  module?: string
  matchLens?: string
  matchView?: CaseLensView
  matchScope?: CaseScope
}

const baseNavItems: NavItem[] = [
  { key: 'personal-dashboard', path: '/app/personal-dashboard', to: '/app/personal-dashboard', label: '我的工作台', icon: '🏠', minRole: 'all' },
  { key: 'dashboard', path: '/app/dashboard', to: '/app/dashboard', label: '智能总览', icon: '📊', minRole: 'manager' },
  { key: 'client-subjects', path: '/app/subjects', to: { path: '/app/subjects', query: { lens: 'client' } }, label: '客户管理', icon: '🤝', minRole: 'all', matchLens: 'client' },
  { key: 'debtor-subjects', path: '/app/subjects', to: { path: '/app/subjects', query: { lens: 'debtor' } }, label: '债务人管理', icon: '👤', minRole: 'all', matchLens: 'debtor' },
  { key: 'judges', path: '/app/judges', to: '/app/judges', label: '法院与法官', icon: '⚖️', minRole: 'all' },
  { key: 'assets', path: '/app/assets', to: '/app/assets', label: '财产台账', icon: '🏦', minRole: 'all' },
  { key: 'playbooks', path: '/app/playbooks', to: '/app/playbooks', label: '办案方法库', icon: '📚', minRole: 'all', permission: 'case_method:view', module: 'case_method' },
  { key: 'reviews', path: '/app/reviews', to: '/app/reviews', label: '收案审核', icon: '📝', minRole: 'manager', permission: 'case.intake.approve' },
  { key: 'users', path: '/app/users', to: '/app/users', label: '成员治理', icon: '👥', minRole: 'system_governance', permission: 'user.view' },
  { key: 'client-users', path: '/app/client-users', to: '/app/client-users', label: '客户账号', icon: '🪪', minRole: 'system_governance' },
  { key: 'roles', path: '/app/roles', to: '/app/roles', label: '角色权限', icon: '🔑', minRole: 'system_governance', permission: 'role.manage' },
  { key: 'dict-manage', path: '/app/dict-manage', to: '/app/dict-manage', label: '字典体系', icon: '📖', minRole: 'business_governance' },
  { key: 'lpr-manage', path: '/app/lpr-manage', to: '/app/lpr-manage', label: 'LPR利率', icon: '💹', minRole: 'business_governance' },
  { key: 'workflow-manage', path: '/app/workflow-manage', to: '/app/workflow-manage', label: '任务审批流', icon: '🔄', minRole: 'business_governance' },
]

const caseNavItems = computed<NavItem[]>(() => {
  const items: NavItem[] = [
    {
      key: 'cases-mine',
      path: '/app/cases',
      to: buildCaseListLocation('all', 'mine'),
      label: '我的案件',
      icon: '🗂️',
      minRole: 'all',
      matchScope: 'mine',
    },
  ]
  if (auth.isBusinessLead) {
    items.push({
      key: 'cases-team',
      path: '/app/cases',
      to: buildCaseListLocation('all', 'team'),
      label: '团队案件',
      icon: '👥',
      minRole: 'all',
      matchScope: 'team',
    })
  }
  if (auth.canViewAllBusinessCases) {
    items.push({
      key: 'cases-tenant',
      path: '/app/cases',
      to: buildCaseListLocation('all', 'tenant'),
      label: '所有案件',
      icon: '📚',
      minRole: 'all',
      matchScope: 'tenant',
    })
  }
  return items
})

const navItems = computed(() => {
  const allNavItems = [
    ...baseNavItems.slice(0, 2),
    ...caseNavItems.value,
    ...baseNavItems.slice(2),
  ]
  return allNavItems.filter(item => {
    if (item.module && !auth.hasModuleEnabled(item.module)) return false
    if (item.permission && !auth.hasPermission(item.permission)) return false
    if (item.minRole === 'all') return true
    if (item.minRole === 'system_governance') return auth.canManageSystemGovernance
    if (item.minRole === 'business_governance') return auth.canManageBusinessGovernance
    if (item.minRole === 'manager') return auth.canManageBusinessGovernance
    return false
  })
})

const isDictManageRoute = computed(() => route.path === '/app/dict-manage')

const currentCaseId = computed(() => route.params.caseId as string | undefined)
const currentCaseListState = computed(() => {
  const explicitBack = String(route.query.__back || '').trim()
  if (route.path.startsWith('/app/cases')) return resolveCaseListState(route.query, auth.isBusinessLead, auth.canViewAllBusinessCases)
  if (explicitBack.startsWith('/app/cases')) return resolveCaseListStateFromPath(explicitBack, auth.isBusinessLead, auth.canViewAllBusinessCases)
  // Legacy from-tag fallback for historical deep links captured before canonical cases routing.
  if (String(route.query.from || '').trim() === 'my-cases') return { view: 'all' as const, scope: 'mine' as const }
  return { view: 'all' as const, scope: resolveDefaultCaseScope(auth.isBusinessLead, auth.canViewAllBusinessCases) }
})
const caseWorkbenchPath = computed<RouteLocationRaw | string>(() => {
  const explicitBack = String(route.query.__back || '').trim()
  if (explicitBack.startsWith('/app/cases')) return explicitBack
  return buildCaseListLocation(currentCaseListState.value.view, currentCaseListState.value.scope)
})
const caseWorkbenchLabel = computed(() => {
  const explicitLabel = String(route.query.__backLabel || '').trim()
  if (explicitLabel) return explicitLabel.replace(/^返回/, '')
  return resolveCaseListBackLabel(currentCaseListState.value.view, currentCaseListState.value.scope)
})

function isNavItemActive(item: NavItem): boolean {
  if (item.matchScope) return route.path.startsWith('/app/cases') && currentCaseListState.value.scope === item.matchScope
  if (!route.path.startsWith(item.path)) return false
  if (item.matchView) return currentCaseListState.value.view === item.matchView
  if (item.matchLens) return String(route.query.lens || '').trim() === item.matchLens
  if (item.path === '/app/subjects') return !String(route.query.lens || '').trim()
  return route.path === item.path || route.path.startsWith(`${item.path}/`)
}

function handleLogout() {
  auth.logout()
  router.push('/login')  // subdomain mode: stays on {slug}.legalcoop.cn/login
}

function handleShortcutSelect(action: 'interest-tool' | 'case-create') {
  if (action === 'interest-tool') {
    router.push({ path: '/app/tools/interest-calc', query: { source: 'tools' } })
    return
  }
  router.push('/app/cases/create')
}

// Change password modal
const showPwdModal = ref(false)
const pwdTab = ref<'changePwd' | 'setQuestion' | 'setEmail' | 'setMobile'>('changePwd')
const pwdForm = ref({ currentPassword: '', newPassword: '', confirmPassword: '' })
const pwdVisible = ref({ currentPassword: false, newPassword: false, confirmPassword: false })
const questionForm = ref({ currentPassword: '', question: '', answer: '' })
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

function openPwdModal() {
  showPwdModal.value = true
  pwdTab.value = 'changePwd'
  pwdForm.value = { currentPassword: '', newPassword: '', confirmPassword: '' }
  pwdVisible.value = { currentPassword: false, newPassword: false, confirmPassword: false }
  questionForm.value = { currentPassword: '', question: '', answer: '' }
  emailForm.value = { currentPassword: '', email: '', code: '' }
  mobileForm.value = { currentPassword: '', mobile: '', code: '' }
  pwdMsg.value = ''
  emailCodeCountdown.value = 0
  mobileCodeCountdown.value = 0
  loadCurrentProfile()
}

async function loadCurrentProfile() {
  try {
    const res = await fetch('/api/auth/my-profile', {
      headers: { 'Authorization': `Bearer ${auth.token}` }
    })
    if (res.ok) {
      const data = await res.json()
      currentEmail.value = data.email || ''
      currentMobile.value = data.mobile || ''
    }
  } catch {}
}

async function sendEmailBindCode() {
  if (!emailForm.value.email.trim()) { pwdMsg.value = '请输入邮箱地址'; return }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailForm.value.email.trim())) { pwdMsg.value = '邮箱格式不正确'; return }
  if (emailCodeCountdown.value > 0) return
  pwdLoading.value = true; pwdMsg.value = ''
  try {
    const res = await fetch('/api/auth/set-email/send-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${auth.token}` },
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
    const res = await fetch('/api/auth/set-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${auth.token}` },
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
    } else {
      pwdMsg.value = data.message || '绑定失败'
    }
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
    const res = await fetch('/api/auth/set-mobile/send-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${auth.token}` },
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
    const res = await fetch('/api/auth/set-mobile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${auth.token}` },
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
    } else {
      pwdMsg.value = data.message || '绑定失败'
    }
  } catch { pwdMsg.value = '网络错误' }
  pwdLoading.value = false
}

async function handleChangePassword() {
  pwdMsg.value = ''
  if (!pwdForm.value.currentPassword || !pwdForm.value.newPassword) {
    pwdMsg.value = '请填写当前密码和新密码'; return
  }
  if (pwdForm.value.newPassword !== pwdForm.value.confirmPassword) {
    pwdMsg.value = '两次新密码不一致'; return
  }
  if (pwdForm.value.newPassword.length < 6) {
    pwdMsg.value = '新密码至少 6 位'; return
  }
  pwdLoading.value = true
  try {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${auth.token}` },
      body: JSON.stringify({ currentPassword: pwdForm.value.currentPassword, newPassword: pwdForm.value.newPassword })
    })
    const data = await res.json()
    if (res.ok) {
      auth.setMustResetPassword(false)
      pwdMsg.value = '✅ 密码修改成功'
      setTimeout(() => { showPwdModal.value = false; pwdMsg.value = '' }, 1500)
    } else {
      pwdMsg.value = data.message || '修改失败'
    }
  } catch { pwdMsg.value = '网络错误' }
  pwdLoading.value = false
}

async function handleSetQuestion() {
  pwdMsg.value = ''
  if (!questionForm.value.currentPassword) { pwdMsg.value = '请输入当前密码'; return }
  if (!questionForm.value.question.trim()) { pwdMsg.value = '请填写安全问题'; return }
  if (!questionForm.value.answer.trim()) { pwdMsg.value = '请填写答案'; return }
  pwdLoading.value = true
  try {
    const res = await fetch('/api/auth/set-security-question', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${auth.token}` },
      body: JSON.stringify(questionForm.value)
    })
    const data = await res.json()
    if (res.ok) {
      pwdMsg.value = '✅ 安全问题设置成功'
      setTimeout(() => { showPwdModal.value = false; pwdMsg.value = '' }, 1500)
    } else {
      pwdMsg.value = data.message || '设置失败'
    }
  } catch { pwdMsg.value = '网络错误' }
  pwdLoading.value = false
}

// ── Notifications ──
const notifications = ref<NotificationItem[]>([])
const unreadCount = ref(0)
const taskReminderCount = ref(0)
const showNotifPanel = ref(false)
let notifTimer: ReturnType<typeof setInterval> | null = null
const notifTab = ref<string>('ALL')

const NOTIF_TYPE_META: Record<string, { icon: string; label: string; group: string }> = {
  TASK_ASSIGNED:    { icon: '📋', label: '任务分配', group: 'TASK' },
  TASK_OVERDUE:     { icon: '⏰', label: '任务超期', group: 'TASK' },
  TASK_RETURNED:    { icon: '↩️', label: '任务退回', group: 'TASK' },
  AUTO_TASK_CREATED:{ icon: '⚙️', label: '自动任务', group: 'TASK' },
  APPROVAL_PENDING: { icon: '📝', label: '待审批', group: 'APPROVAL' },
  APPROVAL_APPROVED:{ icon: '✅', label: '审批通过', group: 'APPROVAL' },
  APPROVAL_REJECTED:{ icon: '❌', label: '审批驳回', group: 'APPROVAL' },
  CASE_STAGE_CHANGED:{ icon: '🔄', label: '阶段变更', group: 'CASE' },
  CASE_ALERT:       { icon: '🚨', label: '案件提醒', group: 'CASE' },
  INSTALLMENT_DUE:  { icon: '💰', label: '履行逾期', group: 'CASE' },
  FOLLOW_UP_ASSIGNED:{ icon: '📌', label: '跟进分配', group: 'COLLAB' },
  FOLLOW_UP_DONE:   { icon: '✔️', label: '跟进完成', group: 'COLLAB' },
  FOLLOW_UP_OVERDUE:{ icon: '⚠️', label: '跟进超期', group: 'COLLAB' },
}
function notifIcon(type: string) { return NOTIF_TYPE_META[type]?.icon || '🔔' }
function notifLabel(type: string) { return NOTIF_TYPE_META[type]?.label || type }

const NOTIF_TABS = [
  { key: 'ALL', label: '全部' },
  { key: 'TASK', label: '任务' },
  { key: 'APPROVAL', label: '审批' },
  { key: 'CASE', label: '案件' },
  { key: 'COLLAB', label: '协作' },
]

const filteredNotifications = computed(() => {
  if (notifTab.value === 'ALL') return notifications.value
  return notifications.value.filter(n => NOTIF_TYPE_META[n.type]?.group === notifTab.value)
})

const headerReminderCount = computed(() => taskReminderCount.value)

function isMyTasksItem(path: string): boolean {
  return path === '/app/personal-dashboard'
}

async function loadNotifications() {
  if (isLocalPreviewTenant()) {
    notifications.value = []
    unreadCount.value = 0
    taskReminderCount.value = 0
    return
  }

  const [notificationResult, summaryResult] = await Promise.allSettled([
    notificationApi.list(),
    taskCenterApi.summary(),
  ])

  if (notificationResult.status === 'fulfilled') {
    notifications.value = notificationResult.value.items
    unreadCount.value = notificationResult.value.unread
  }

  if (summaryResult.status === 'fulfilled') {
    taskReminderCount.value = summaryResult.value.totalReminder
  }
}

async function markAllRead() {
  await notificationApi.markAllRead()
  unreadCount.value = 0
  notifications.value.forEach(n => n.isRead = true)
}

function handleNotifClick(n: NotificationItem) {
  if (n.link) router.push(n.link)
  showNotifPanel.value = false
  if (!n.isRead) notificationApi.markRead(n.id)
}

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return '刚刚'
  if (mins < 60) return mins + '分钟前'
  const hours = Math.floor(mins / 60)
  if (hours < 24) return hours + '小时前'
  return Math.floor(hours / 24) + '天前'
}

onMounted(() => {
  if (!isLocalPreviewTenant()) {
    loadNotifications()
    notifTimer = setInterval(loadNotifications, 30000)
  }
  document.addEventListener('click', onDocClick)
})
onUnmounted(() => {
  if (notifTimer) clearInterval(notifTimer)
  document.removeEventListener('click', onDocClick)
})
</script>

<template>
  <div class="team-layout">
    <!-- Header -->
    <header class="team-header">
      <div class="header-left">
        <div class="logo">
          <span class="logo-icon">⚖</span>
          <span class="logo-text">律谷</span>
          <span v-if="auth.tenantName" class="logo-text" style="margin-left:4px;opacity:0.75">| {{ auth.tenantName }}</span>
          <span v-else class="logo-badge">团队端</span>
        </div>
      </div>
      <div class="header-center">
        <div v-if="currentCaseId" class="breadcrumb">
          <router-link :to="caseWorkbenchPath" class="breadcrumb-link">{{ caseWorkbenchLabel }}</router-link>
          <span class="breadcrumb-sep">›</span>
          <span class="breadcrumb-current">案件详情</span>
        </div>
      </div>
      <div class="header-right">
        <ShortcutMenu @select="handleShortcutSelect" />
        <!-- Notification bell -->
        <div class="notif-wrapper">
          <button class="btn-notif" @click="showNotifPanel = !showNotifPanel" title="通知">
            🔔
            <span v-if="headerReminderCount" class="notif-badge">{{ headerReminderCount > 9 ? '9+' : headerReminderCount }}</span>
          </button>
          <div v-if="showNotifPanel" class="notif-panel" @click.stop>
            <div class="notif-header">
              <span class="notif-title">🔔 提醒中心 <span v-if="unreadCount">({{ unreadCount }}条未读)</span></span>
              <button v-if="unreadCount" class="notif-mark-all" @click="markAllRead">全部已读</button>
            </div>
            <div class="notif-tabs">
              <button v-for="tab in NOTIF_TABS" :key="tab.key" class="notif-tab" :class="{ active: notifTab === tab.key }" @click="notifTab = tab.key">{{ tab.label }}</button>
            </div>
            <div class="notif-list" v-if="filteredNotifications.length">
              <div v-for="n in filteredNotifications" :key="n.id" class="notif-item" :class="{ unread: !n.isRead }" @click="handleNotifClick(n)">
                <span class="ni-icon">{{ notifIcon(n.type) }}</span>
                <div class="ni-body">
                  <div class="ni-title-row">
                    <span class="ni-title">{{ n.title }}</span>
                    <span class="ni-type-badge">{{ notifLabel(n.type) }}</span>
                  </div>
                  <div class="ni-msg">{{ n.message }}</div>
                  <div class="ni-meta">
                    <span v-if="n.caseName" class="ni-case">{{ n.caseName }}</span>
                    <span class="ni-time">{{ timeAgo(n.createdAt) }}</span>
                  </div>
                </div>
              </div>
            </div>
            <div v-else class="notif-empty">暂无通知</div>
          </div>
        </div>

        <!-- User dropdown -->
        <div class="user-dropdown-wrapper">
          <button class="user-trigger" @click.stop="showUserMenu = !showUserMenu">
            <span class="user-avatar-circle">{{ (auth.displayName || auth.userId || '?').charAt(0) }}</span>
            <span class="user-trigger-name">{{ auth.displayName || auth.userId || '未登录' }}</span>
            <span v-if="auth.roleLabel" class="user-trigger-role">({{ auth.roleLabel }})</span>
            <span class="dropdown-caret" :class="{ open: showUserMenu }">&#9662;</span>
          </button>
          <Transition name="dropdown-fade">
            <div v-if="showUserMenu" class="user-dropdown-panel">
              <div class="udp-header">
                <div class="udp-avatar">{{ (auth.displayName || auth.userId || '?').charAt(0) }}</div>
                <div class="udp-info">
                  <div class="udp-name">{{ auth.displayName || auth.userId }}</div>
                  <div class="udp-role">{{ auth.roleLabel || '用户' }}</div>
                </div>
              </div>
              <div class="udp-divider"></div>
              <router-link to="/app/account" class="udp-item" @click="showUserMenu = false">
                <span class="udp-item-icon">👤</span>个人中心
              </router-link>
              <button class="udp-item" @click="openPwdModal(); showUserMenu = false">
                <span class="udp-item-icon">🔒</span>账号设置
              </button>
              <div class="udp-divider"></div>
              <button class="udp-item udp-item--danger" @click="handleLogout">
                <span class="udp-item-icon">↪</span>退出登录
              </button>
            </div>
          </Transition>
        </div>
      </div>
    </header>

    <!-- Change Password Modal -->
    <div v-if="showPwdModal" class="modal-overlay" @click.self="showPwdModal = false">
      <div class="modal-box">
        <div class="modal-tabs">
          <button :class="{ active: pwdTab === 'changePwd' }" @click="pwdTab = 'changePwd'; pwdMsg = ''">修改密码</button>
          <button :class="{ active: pwdTab === 'setEmail' }" @click="pwdTab = 'setEmail'; pwdMsg = ''">绑定邮箱</button>
          <button :class="{ active: pwdTab === 'setMobile' }" @click="pwdTab = 'setMobile'; pwdMsg = ''">绑定手机</button>
          <button :class="{ active: pwdTab === 'setQuestion' }" @click="pwdTab = 'setQuestion'; pwdMsg = ''">安全问题</button>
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
            <button @click="handleChangePassword" :disabled="pwdLoading" class="btn-confirm">
              {{ pwdLoading ? '提交中...' : '确认修改' }}
            </button>
          </div>
        </template>
        <!-- 设置安全问题 -->
        <template v-if="pwdTab === 'setQuestion'">
          <p class="tab-desc">设置安全问题后，忘记密码时可通过回答问题找回</p>
          <div class="form-group">
            <label>当前密码（验证身份）</label>
            <input type="password" v-model="questionForm.currentPassword" placeholder="输入当前密码" />
          </div>
          <div class="form-group">
            <label>安全问题</label>
            <input v-model="questionForm.question" placeholder="如：我的小学名字是什么？" />
          </div>
          <div class="form-group">
            <label>答案</label>
            <input v-model="questionForm.answer" placeholder="请输入答案" />
          </div>
          <div v-if="pwdMsg" class="pwd-msg" :class="{ success: pwdMsg.includes('✅') }">{{ pwdMsg }}</div>
          <div class="modal-actions">
            <button @click="showPwdModal = false" class="btn-cancel">取消</button>
            <button @click="handleSetQuestion" :disabled="pwdLoading" class="btn-confirm">
              {{ pwdLoading ? '提交中...' : '保存' }}
            </button>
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
            <input type="email" v-model="emailForm.email" placeholder="如：zhangsan@example.com" />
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
            <button @click="handleSetEmail" :disabled="pwdLoading" class="btn-confirm">
              {{ pwdLoading ? '提交中...' : '保存' }}
            </button>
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
            <button @click="handleSetMobile" :disabled="pwdLoading" class="btn-confirm">
              {{ pwdLoading ? '提交中...' : '保存' }}
            </button>
          </div>
        </template>
      </div>
    </div>

    <div class="team-body">
      <!-- Left Sidebar Navigation -->
      <aside class="team-sidebar">
        <nav>
          <router-link
            v-for="item in navItems"
            :key="item.key"
            :to="item.to"
            :class="['nav-item', { 'nav-item--active': isNavItemActive(item) }]"
          >
            <span class="nav-icon">{{ item.icon }}</span>
            <span class="nav-label">{{ item.label }}</span>
            <span
              v-if="isMyTasksItem(item.path) && headerReminderCount"
              class="nav-reminder-badge"
            >
              {{ headerReminderCount > 99 ? '99+' : headerReminderCount }}
            </span>
          </router-link>
        </nav>
        <div class="sidebar-footer">
          <span class="version">v0.1.0-M1R3</span>
        </div>
      </aside>

      <!-- Main Content -->
      <main class="team-content" :class="{ 'team-content--fullbleed': isDictManageRoute }">
        <router-view />
      </main>
    </div>
  </div>
</template>

<style scoped>
.team-layout {
  --lc-surface: var(--surface, #f9f9ff);
  --lc-surface-low: var(--surface-container-low, #f0f3ff);
  --lc-surface-lowest: var(--surface-container-lowest, #ffffff);
  --lc-surface-high: var(--surface-container-high, #dfe8ff);
  --lc-primary: var(--primary, #0037d0);
  --lc-primary-container: var(--primary_container, #1b4dff);
  --lc-on-surface: var(--on_surface, #111c2d);
  --lc-on-secondary: var(--on_secondary_container, #586579);
  --lc-link: var(--on_primary_fixed_variant, #0032c3);
  --lc-danger: var(--tertiary_container, #c51d13);
  --lc-ghost-border: var(--border-default, rgba(196, 197, 217, 0.15));
  --lc-ambient-shadow: var(--ops-ambient-shadow, 0 0 24px rgba(17, 28, 45, 0.04));

  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--lc-surface);
  color: var(--lc-on-surface);
  font-family: 'PingFang SC', 'Manrope', 'Microsoft YaHei', sans-serif;
}

/* ─── Header ─── */
.team-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 52px;
  padding: 0 20px;
  background: var(--lc-surface-lowest);
  flex-shrink: 0;
  box-shadow: var(--lc-ambient-shadow);
}
.header-left { display: flex; align-items: center; }
.logo { display: flex; align-items: center; gap: 8px; }
.logo-icon { font-size: 22px; }
.logo-text {
  font-size: 16px;
  font-weight: 700;
  color: var(--lc-primary);
}
.logo-badge {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--lc-surface-high);
  color: var(--lc-primary);
  font-weight: 600;
}
.breadcrumb { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.breadcrumb-link { color: var(--lc-on-secondary); text-decoration: none; }
.breadcrumb-link:hover { color: var(--lc-primary); }
.breadcrumb-sep { color: var(--lc-ghost-border); }
.breadcrumb-current { color: var(--lc-on-surface); }
.header-right { display: flex; align-items: center; gap: 12px; }

/* ─── User Dropdown ─── */
.user-dropdown-wrapper { position: relative; }
.user-trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px 4px 4px;
  border: 1px solid var(--lc-ghost-border);
  border-radius: 4px;
  background: var(--lc-surface-lowest);
  color: var(--lc-on-surface);
  cursor: pointer;
  transition: all 0.15s;
  font-family: inherit;
}
.user-trigger:hover { background: var(--lc-surface-high); }
.user-avatar-circle {
  width: 28px;
  height: 28px;
  border-radius: 4px;
  background: linear-gradient(135deg, var(--lc-primary) 0%, var(--lc-primary-container) 100%);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 700;
  flex-shrink: 0;
}
.user-trigger-name { font-size: 13px; font-weight: 500; }
.user-trigger-role { font-size: 11px; color: var(--lc-on-secondary); }
.dropdown-caret {
  font-size: 10px;
  color: var(--lc-on-secondary);
  transition: transform 0.2s;
  margin-left: 2px;
}
.dropdown-caret.open { transform: rotate(180deg); }

.user-dropdown-panel {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  width: 220px;
  background: var(--lc-surface-lowest);
  border: 1px solid var(--lc-ghost-border);
  border-radius: 6px;
  box-shadow: 0 0 8px rgba(10,85,255,0.02), 0 0 24px rgba(10,85,255,0.04), 0 4px 8px rgba(10,85,255,0.06);
  z-index: 200;
  overflow: hidden;
}
.dropdown-fade-enter-active { transition: opacity 0.15s, transform 0.15s; }
.dropdown-fade-leave-active { transition: opacity 0.1s, transform 0.1s; }
.dropdown-fade-enter-from,
.dropdown-fade-leave-to { opacity: 0; transform: translateY(-4px); }

.udp-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
}
.udp-avatar {
  width: 36px;
  height: 36px;
  border-radius: 4px;
  background: linear-gradient(135deg, var(--lc-primary) 0%, var(--lc-primary-container) 100%);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 700;
  flex-shrink: 0;
}
.udp-info { min-width: 0; }
.udp-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--lc-on-surface);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.udp-role {
  font-size: 11px;
  color: var(--lc-on-secondary);
  margin-top: 2px;
}
.udp-divider {
  height: 1px;
  background: var(--lc-ghost-border);
  margin: 0;
}
.udp-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 10px 16px;
  border: none;
  background: none;
  color: var(--lc-on-surface);
  font-size: 13px;
  cursor: pointer;
  text-decoration: none;
  transition: background 0.12s;
  font-family: inherit;
  box-sizing: border-box;
}
.udp-item:hover { background: var(--lc-surface-high); }
.udp-item-icon { font-size: 14px; width: 18px; text-align: center; flex-shrink: 0; }
.udp-item--danger { color: var(--lc-danger); }
.udp-item--danger:hover { background: rgba(197, 29, 19, 0.06); }

/* ─── Change Password Modal ─── */
.modal-overlay {
  position: fixed; top: 0; left: 0; width: 100%; height: 100%;
  background: rgba(17, 28, 45, 0.2); display: flex; align-items: center; justify-content: center; z-index: 999;
}
.modal-box {
  background: var(--lc-surface-lowest); border: 1px solid var(--lc-ghost-border); border-radius: 6px;
  padding: 24px; width: 360px; color: var(--lc-on-surface);
  box-shadow: var(--lc-ambient-shadow);
}
.modal-box h3 { margin: 0 0 16px; font-size: 16px; color: var(--lc-on-surface); }
.modal-tabs { display: flex; gap: 0; margin-bottom: 16px; border-bottom: 1px solid var(--lc-ghost-border); }
.modal-tabs button {
  flex: 1; padding: 10px 0; border: none; background: none; font-size: 14px; font-weight: 500;
  color: var(--lc-on-secondary); cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -2px; transition: all 0.2s;
}
.modal-tabs button.active { color: var(--lc-primary); border-bottom-color: var(--lc-primary); }
.modal-tabs button:hover { color: var(--lc-primary); }
.tab-desc { font-size: 12px; color: var(--lc-on-secondary); margin: 0 0 12px; line-height: 1.5; }
.form-group { margin-bottom: 12px; }
.form-group label { display: block; font-size: 12px; color: var(--lc-on-secondary); margin-bottom: 4px; }
.form-group input {
  width: 100%; padding: 8px 10px; background: var(--lc-surface-lowest); border: 1px solid var(--lc-ghost-border);
  border-radius: 4px; color: var(--lc-on-surface); font-size: 13px; box-sizing: border-box;
}
.form-group input:focus { outline: none; border: 2px solid var(--lc-primary); box-shadow: none; }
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
  color: var(--lc-on-secondary);
  font-size: 12px;
  cursor: pointer;
}
.btn-toggle:hover {
  color: var(--lc-primary);
  border-color: var(--lc-primary);
}
.pwd-msg { font-size: 12px; color: var(--lc-danger); margin-bottom: 8px; }
.pwd-msg.success { color: var(--lc-on-secondary); }
.modal-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px; }
.btn-cancel {
  padding: 6px 16px; background: var(--lc-surface-lowest); border: 1px solid var(--lc-ghost-border);
  border-radius: 4px; color: var(--lc-on-secondary); cursor: pointer; font-size: 13px;
}
.btn-confirm {
  padding: 6px 16px; background: linear-gradient(135deg, var(--lc-primary) 0%, var(--lc-primary-container) 100%); border: none; border-radius: 4px;
  color: var(--lc-surface-lowest); cursor: pointer; font-size: 13px;
}
.btn-confirm:disabled { opacity: 0.5; cursor: not-allowed; }
.code-row { display: flex; gap: 8px; align-items: center; }
.code-row input { flex: 1; }
.btn-send-code {
  min-width: 100px; height: 34px; padding: 0 12px;
  border: 1px solid var(--lc-primary); border-radius: 4px;
  background: var(--lc-surface-lowest); color: var(--lc-primary);
  font-size: 12px; cursor: pointer; white-space: nowrap; transition: all 0.15s;
}
.btn-send-code:hover:not(:disabled) { background: var(--lc-surface-high); }
.btn-send-code:disabled { opacity: 0.5; cursor: not-allowed; }

/* ─── Body ─── */
.team-body {
  display: flex;
  flex: 1;
  overflow: hidden;
}

/* ─── Sidebar ─── */
.team-sidebar {
  width: 88px;
  background: var(--lc-surface-low);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 12px 0;
  flex-shrink: 0;
}
.team-sidebar nav {
  flex: 1;
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--lc-ghost-border) transparent;
}
.team-sidebar nav::-webkit-scrollbar { width: 3px; }
.team-sidebar nav::-webkit-scrollbar-thumb { background: var(--lc-ghost-border); border-radius: 3px; }
.team-sidebar nav::-webkit-scrollbar-track { background: transparent; }
.nav-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 12px 8px;
  color: var(--lc-on-secondary);
  text-decoration: none;
  font-size: 11px;
  transition: all 0.15s;
}
.nav-item:hover { background: var(--lc-surface-high); color: var(--lc-on-surface); }
.nav-item--active {
  background: var(--lc-surface-lowest);
  color: var(--lc-primary);
  font-weight: 600;
}
.nav-icon { font-size: 22px; }
.nav-label { text-align: center; line-height: 1.2; }
.nav-reminder-badge {
  margin-top: 2px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--lc-danger);
  color: var(--lc-surface-lowest);
  font-size: 10px;
  font-weight: 700;
  line-height: 1.2;
}
.sidebar-footer {
  padding: 8px;
  text-align: center;
  font-size: 10px;
  color: var(--lc-on-secondary);
}

/* ─── Content ─── */
.team-content {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
}

.team-content--fullbleed {
  padding-left: 0;
  padding-right: 0;
}

/* ─── Notification Bell ─── */
.notif-wrapper { position: relative; }
.btn-notif { position: relative; background: none; border: none; font-size: 18px; cursor: pointer; padding: 4px 8px; }
.notif-badge { position: absolute; top: -2px; right: 0; background: var(--lc-danger); color: var(--lc-surface-lowest); font-size: 10px; font-weight: 700; padding: 1px 5px; border-radius: 10px; min-width: 16px; text-align: center; line-height: 14px; }
.notif-panel { position: absolute; top: 42px; right: 0; width: 380px; max-height: 480px; background: var(--lc-surface-lowest); border: 1px solid var(--lc-ghost-border); border-radius: 8px; box-shadow: var(--lc-ambient-shadow); z-index: 100; overflow: hidden; display: flex; flex-direction: column; }
.notif-header { display: flex; align-items: center; justify-content: space-between; padding: 12px 16px; background: var(--lc-surface-low); }
.notif-title { font-size: 14px; font-weight: 600; }
.notif-title span { font-size: 12px; color: var(--lc-danger); }
.notif-mark-all { background: none; border: none; color: var(--lc-primary); font-size: 12px; cursor: pointer; }
.notif-tabs { display: flex; gap: 0; padding: 0 12px; background: var(--lc-surface-low); border-bottom: 1px solid var(--lc-ghost-border); }
.notif-tab { background: none; border: none; border-bottom: 2px solid transparent; padding: 6px 10px; font-size: 12px; color: var(--lc-on-secondary); cursor: pointer; transition: all .15s; }
.notif-tab:hover { color: var(--lc-primary); }
.notif-tab.active { color: var(--lc-primary); border-bottom-color: var(--lc-primary); font-weight: 600; }
.notif-list { flex: 1; max-height: 380px; overflow-y: auto; }
.notif-item { display: flex; gap: 10px; padding: 10px 16px; cursor: pointer; transition: background 0.15s; align-items: flex-start; }
.notif-item:hover { background: var(--lc-surface-high); }
.notif-item.unread { background: var(--lc-surface-high); border-left: 3px solid var(--lc-primary); }
.ni-icon { font-size: 18px; flex-shrink: 0; margin-top: 2px; }
.ni-body { flex: 1; min-width: 0; }
.ni-title-row { display: flex; align-items: center; gap: 6px; margin-bottom: 2px; }
.ni-title { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ni-type-badge { font-size: 10px; padding: 1px 6px; border-radius: 8px; background: var(--lc-surface-high); color: var(--lc-on-secondary); white-space: nowrap; flex-shrink: 0; }
.ni-msg { font-size: 12px; color: var(--lc-on-secondary); line-height: 1.4; margin-bottom: 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ni-meta { display: flex; justify-content: space-between; font-size: 11px; color: var(--lc-on-secondary); }
.ni-case { max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ni-time { opacity: 0.7; }
.notif-empty { padding: 30px; text-align: center; color: var(--lc-on-secondary); font-size: 13px; }
</style>
