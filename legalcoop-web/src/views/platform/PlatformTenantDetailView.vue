<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRoute } from 'vue-router'
import { platformTenantApi, platformSupportApi } from '../../api/platform'
import { readPlatformRole } from '../../utils/platformAuth'

const route = useRoute()
const tenantId = route.params.tenantId as string

// Detail
const detail = ref<Record<string, any> | null>(null)
const loading = ref(true)
const error = ref('')

// Activity summary
const activity = ref<Record<string, any> | null>(null)
const activityLoading = ref(false)
const activityError = ref('')

// Support notes
const notes = ref<any[]>([])
const notesLoading = ref(false)
const notesError = ref('')

// Create note form
const newCategory = ref('GENERAL')
const newContent = ref('')
const creating = ref(false)
const createMsg = ref('')

async function fetchDetail() {
  loading.value = true; error.value = ''
  try { detail.value = await platformTenantApi.getTenantDetail(tenantId) }
  catch (e: unknown) {
    const status = (e as any)?.response?.status
    if (status === 403) error.value = '无权限查看租户详情 (403 Forbidden)'
    else if (status === 404) error.value = '租户不存在 (404 Not Found)'
    else if (status === 500) error.value = '服务器内部错误，请稍后重试 (500)'
    else if (status === 502 || status === 503) error.value = '后端服务不可用，请检查服务状态'
    else error.value = e instanceof Error ? e.message : '加载失败'
  }
  finally { loading.value = false }
}

async function fetchActivity() {
  activityLoading.value = true; activityError.value = ''
  try { activity.value = await platformSupportApi.getActivitySummary(tenantId) }
  catch (e: unknown) { activityError.value = e instanceof Error ? e.message : '活动摘要加载失败' }
  finally { activityLoading.value = false }
}

async function fetchNotes() {
  notesLoading.value = true; notesError.value = ''
  try {
    const data = await platformSupportApi.listNotes(tenantId)
    notes.value = data?.items || []
  } catch (e: unknown) {
    notesError.value = e instanceof Error ? e.message : '加载失败'
  } finally { notesLoading.value = false }
}

async function createNote() {
  if (!newContent.value.trim()) return
  creating.value = true; createMsg.value = ''
  try {
    await platformSupportApi.createNote(tenantId, {
      category: newCategory.value,
      content: newContent.value.trim()
    })
    newContent.value = ''
    createMsg.value = '备注已添加'
    setTimeout(() => { createMsg.value = '' }, 2000)
    fetchNotes()
  } catch (e: unknown) {
    if ((e as any)?.response?.status === 403) createMsg.value = '无权限添加备注 (403)'
    else createMsg.value = '添加失败'
  } finally { creating.value = false }
}

// Tenant status
const tenantStatus = ref<Record<string, any> | null>(null)
const statusLoading = ref(false)
const statusUpdating = ref(false)
const statusMsg = ref('')
const statusError = ref('')
const statusReason = ref('')
const isAdmin = computed(() => readPlatformRole() === 'platform_admin')

async function fetchStatus() {
  statusLoading.value = true; statusError.value = ''
  try { tenantStatus.value = await platformTenantApi.getStatus(tenantId) }
  catch (e: unknown) { statusError.value = e instanceof Error ? e.message : '状态加载失败' }
  finally { statusLoading.value = false }
}

async function toggleStatus() {
  if (!tenantStatus.value) return
  const cur = tenantStatus.value.currentStatus
  const next = cur === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE'
  const msg = next === 'SUSPENDED'
    ? `确认要挂起租户 ${tenantId}？挂起后该租户所有操作将被阻止。`
    : `确认要恢复租户 ${tenantId} 为活跃状态？`
  if (!confirm(msg)) return
  statusUpdating.value = true; statusMsg.value = ''
  try {
    await platformTenantApi.updateStatus(tenantId, { status: next, reason: statusReason.value || '' })
    statusMsg.value = '状态已更新'
    statusReason.value = ''
    setTimeout(() => { statusMsg.value = '' }, 2000)
    fetchStatus()
    fetchDetail()
  } catch (e: unknown) {
    if ((e as any)?.response?.status === 403) statusMsg.value = '无权限更新状态 (403)'
    else statusMsg.value = '更新失败'
  } finally { statusUpdating.value = false }
}

// ── Profile ──
const profile = ref<Record<string, any> | null>(null)
const profileLoading = ref(false)
const profileEditing = ref(false)
const profileForm = ref<Record<string, string>>({})
const profileSaving = ref(false)
const profileMsg = ref('')
const profileError = ref('')

async function fetchProfile() {
  profileLoading.value = true; profileError.value = ''
  try {
    profile.value = await platformTenantApi.getProfile(tenantId)
    profileForm.value = {
      tenantName: profile.value?.tenantName || '',
      contactName: profile.value?.contactName || '',
      contactPhone: profile.value?.contactPhone || '',
      contactEmail: profile.value?.contactEmail || '',
    }
  } catch (e: unknown) { profileError.value = e instanceof Error ? e.message : '资料加载失败' }
  finally { profileLoading.value = false }
}

async function saveProfile() {
  profileSaving.value = true; profileMsg.value = ''
  try {
    await platformTenantApi.updateProfile(tenantId, profileForm.value)
    profileMsg.value = '已保存'
    profileEditing.value = false
    setTimeout(() => { profileMsg.value = '' }, 2000)
    fetchProfile()
  } catch (e: unknown) {
    if ((e as any)?.response?.status === 403) profileMsg.value = '无权限编辑 (403)'
    else profileMsg.value = '保存失败'
  } finally { profileSaving.value = false }
}

// ── Usage Summary ──
const usage = ref<Record<string, any> | null>(null)
const usageLoading = ref(false)
const usageError = ref('')

async function fetchUsage() {
  usageLoading.value = true; usageError.value = ''
  try { usage.value = await platformTenantApi.getUsageSummary(tenantId) }
  catch (e: unknown) { usageError.value = e instanceof Error ? e.message : '用量概览加载失败' }
  finally { usageLoading.value = false }
}

// ── Plan / Quota ──
const plan = ref<Record<string, any> | null>(null)
const planLoading = ref(false)
const planEditing = ref(false)
const planForm = ref<Record<string, any>>({})
const planSaving = ref(false)
const planMsg = ref('')
const quotaCheck = ref<Record<string, any> | null>(null)
const quotaLoading = ref(false)

const planError = ref('')

async function fetchPlan() {
  planLoading.value = true; planError.value = ''
  try {
    const data = await platformTenantApi.getPlan(tenantId)
    plan.value = data
    planForm.value = {
      planCode: data.planCode || 'basic',
      seatsLimit: data.seatsLimit || 10,
      storageQuotaMb: data.storageQuotaMb || 5120,
      caseQuota: data.caseQuota || 100
    }
  } catch (e: unknown) { planError.value = e instanceof Error ? e.message : '套餐加载失败' }
  finally { planLoading.value = false }
}

async function savePlan() {
  planSaving.value = true; planMsg.value = ''
  try {
    const data = await platformTenantApi.updatePlan(tenantId, {
      planCode: String(planForm.value.planCode || '').trim(),
      seatsLimit: Number(planForm.value.seatsLimit),
      storageQuotaMb: Number(planForm.value.storageQuotaMb),
      caseQuota: Number(planForm.value.caseQuota)
    })
    plan.value = data; planEditing.value = false
    planMsg.value = '已保存'; setTimeout(() => { planMsg.value = '' }, 2000)
    await Promise.allSettled([fetchPlan(), fetchQuotaCheck(), fetchUsage(), fetchPlanHistory()])
  } catch (e: unknown) {
    if ((e as any)?.response?.status === 403) planMsg.value = '无权限编辑 (403)'
    else planMsg.value = '保存失败'
  } finally { planSaving.value = false }
}

const quotaError = ref('')

async function fetchQuotaCheck() {
  quotaLoading.value = true; quotaError.value = ''
  try {
    quotaCheck.value = await platformTenantApi.getQuotaCheck(tenantId)
  } catch (e: unknown) { quotaError.value = e instanceof Error ? e.message : '配额检查失败' }
  finally { quotaLoading.value = false }
}

// ── Plan History ──
const planHistory = ref<any[]>([])
const planHistoryLoading = ref(false)

const planHistoryError = ref('')

async function fetchPlanHistory() {
  planHistoryLoading.value = true; planHistoryError.value = ''
  try {
    const data = await platformTenantApi.getPlanHistory(tenantId)
    planHistory.value = data?.items || []
  } catch (e: unknown) { planHistoryError.value = e instanceof Error ? e.message : '套餐变更历史加载失败' }
  finally { planHistoryLoading.value = false }
}

// ── Users ──
const users = ref<any[]>([])
const usersLoading = ref(false)
const usersTotal = ref(0)

const usersError = ref('')

async function fetchUsers() {
  usersLoading.value = true; usersError.value = ''
  try {
    const data = await platformTenantApi.listUsers(tenantId)
    users.value = data?.items || []
    usersTotal.value = data?.total || 0
  } catch (e: unknown) { usersError.value = e instanceof Error ? e.message : '用户列表加载失败' }
  finally { usersLoading.value = false }
}

// ── Force Password Change ──
const resetTarget = ref<any>(null)
const resetting = ref(false)
const resetMsg = ref('')
const showSetPwdModal = ref(false)
const setPwdTarget = ref<any>(null)
const setPwdSubmitting = ref(false)
const setPwdForm = ref({ newPassword: '', confirmPassword: '', mustResetAfterChange: false })
const setPwdVisible = ref({ newPassword: false, confirmPassword: false })
const toastVisible = ref(false)
const toastText = ref('')
const toastType = ref<'success' | 'error' | 'info'>('info')
let toastTimer: ReturnType<typeof setTimeout> | null = null

function showToast(message: string, type: 'success' | 'error' | 'info' = 'info', duration = 2600) {
  toastText.value = message
  toastType.value = type
  toastVisible.value = true
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastVisible.value = false }, duration)
}

async function resetPassword(user: any) {
  if (!confirm(`确认要对用户 "${user.displayName}" (${user.loginName || user.userId}) 触发强制改密？\n\n该操作不会生成新密码，也不会显示密码。`)) return
  resetTarget.value = user
  resetting.value = true; resetMsg.value = ''
  try {
    const result = await platformTenantApi.resetUserPassword(tenantId, user.userId)
    resetMsg.value = result?.message || '已触发强制改密流程'
    showToast(`已要求 ${result?.loginName || user.loginName || user.userId} 下次登录必须修改密码`, 'success')
  } catch (e: unknown) {
    const status = (e as any)?.response?.status
    const msg = (e as any)?.response?.data?.message
    if (status === 403) resetMsg.value = '无权限重置密码 (403)'
    else if (status === 404) resetMsg.value = '用户不存在'
    else resetMsg.value = msg || '重置失败'
    showToast(resetMsg.value, 'error')
  } finally { resetting.value = false }
}

function openSetPasswordModal(user: any) {
  setPwdTarget.value = user
  setPwdForm.value = { newPassword: '', confirmPassword: '', mustResetAfterChange: false }
  setPwdVisible.value = { newPassword: false, confirmPassword: false }
  showSetPwdModal.value = true
}

async function submitSetPassword() {
  if (!setPwdTarget.value) return
  resetMsg.value = ''

  const newPassword = setPwdForm.value.newPassword.trim()
  if (!newPassword) {
    resetMsg.value = '请输入新密码'
    return
  }
  if (newPassword.length < 6) {
    resetMsg.value = '新密码至少 6 位'
    return
  }
  if (newPassword !== setPwdForm.value.confirmPassword) {
    resetMsg.value = '两次输入的新密码不一致'
    return
  }

  setPwdSubmitting.value = true
  try {
    const result = await platformTenantApi.resetUserPassword(tenantId, setPwdTarget.value.userId, {
      newPassword,
      mustResetAfterChange: !!setPwdForm.value.mustResetAfterChange,
    })
    const targetName = result?.loginName || setPwdTarget.value.loginName || setPwdTarget.value.userId
    resetMsg.value = result?.message || '密码修改成功'
    showToast(`已更新 ${targetName} 的登录密码`, 'success')
    showSetPwdModal.value = false
  } catch (e: unknown) {
    const status = (e as any)?.response?.status
    const msg = (e as any)?.response?.data?.message
    if (status === 403) resetMsg.value = '无权限修改密码 (403)'
    else if (status === 404) resetMsg.value = '用户不存在'
    else resetMsg.value = msg || '修改失败'
    showToast(resetMsg.value, 'error')
  } finally {
    setPwdSubmitting.value = false
  }
}

onMounted(() => {
  fetchDetail()
  fetchActivity()
  fetchNotes()
  fetchStatus()
  fetchProfile()
  fetchUsage()
  fetchUsers()
  fetchPlan()
  fetchQuotaCheck()
  fetchPlanHistory()
})
</script>

<template>
  <div class="platform-tenant-detail">
    <div v-if="toastVisible" :class="['op-toast', toastType]">{{ toastText }}</div>
    <h1>租户详情: {{ tenantId }}</h1>

    <div v-if="loading" class="loading-state"><div class="spinner"></div><span>加载中...</span></div>

    <div v-else-if="error" class="error-state">
      <span class="error-icon">⚠</span><p>{{ error }}</p>
      <button class="btn-retry" @click="fetchDetail">重试</button>
    </div>

    <template v-else-if="detail">
      <!-- Basic Info + Stats -->
      <div class="detail-grid">
        <div class="detail-card">
          <h3>基本信息</h3>
          <dl>
            <dt>租户 ID</dt><dd>{{ detail.tenantId }}</dd>
            <dt>名称</dt><dd>{{ detail.tenantName }}</dd>
            <dt>状态</dt><dd><span :class="['status-badge', detail.status === 'ACTIVE' ? 'active' : 'inactive']">{{ detail.status === 'ACTIVE' ? '正常' : detail.status === 'SUSPENDED' ? '已挂起' : '已禁用' }}</span></dd>
            <dt>创建时间</dt><dd>{{ detail.createdAt?.substring(0, 19) }}</dd>
          </dl>
        </div>
        <div class="detail-card">
          <h3>业务统计</h3>
          <div class="stat-grid">
            <div class="stat"><span class="stat-val">{{ detail.casesCount }}</span><span class="stat-lbl">案件总数</span></div>
            <div class="stat"><span class="stat-val">{{ detail.cluesCount }}</span><span class="stat-lbl">线索</span></div>
            <div class="stat"><span class="stat-val">{{ detail.evidencesCount }}</span><span class="stat-lbl">证据</span></div>
            <div class="stat"><span class="stat-val">{{ detail.documentsCount }}</span><span class="stat-lbl">文书</span></div>
          </div>
        </div>
      </div>

      <!-- Tenant Status Management -->
      <div class="section-card" style="margin-top: 20px;">
        <h3>🔒 租户状态管理</h3>
        <div v-if="statusLoading" class="mini-loading"><div class="spinner-sm"></div></div>
        <div v-else-if="statusError" class="section-error">{{ statusError }} <button class="btn-retry-sm" @click="fetchStatus">重试</button></div>
        <template v-else-if="tenantStatus">
          <div class="status-info">
            <div class="status-current">
              <span class="status-label">当前状态</span>
              <span :class="['status-badge-lg', tenantStatus.currentStatus === 'ACTIVE' ? 'active' : 'suspended']">{{ tenantStatus.currentStatus === 'ACTIVE' ? '正常' : '已挂起' }}</span>
            </div>
            <div v-if="tenantStatus.reason" class="status-meta">
              <span class="meta-lbl">原因:</span> {{ tenantStatus.reason }}
            </div>
            <div v-if="tenantStatus.updatedBy" class="status-meta">
              <span class="meta-lbl">操作人:</span> {{ tenantStatus.updatedBy }}
              <span class="meta-lbl" style="margin-left: 16px">时间:</span> {{ tenantStatus.updatedAt?.substring(0, 19) }}
            </div>
          </div>
          <!-- Admin: status toggle -->
          <div v-if="isAdmin" class="status-form">
            <input v-model="statusReason" type="text" :placeholder="tenantStatus.currentStatus === 'ACTIVE' ? '挂起原因 (可选)...' : '恢复原因 (可选)...'" class="form-input" />
            <button @click="toggleStatus" :disabled="statusUpdating"
                    :class="['btn-status', tenantStatus.currentStatus === 'ACTIVE' ? 'danger' : 'success']">
              {{ statusUpdating ? '...' : (tenantStatus.currentStatus === 'ACTIVE' ? '⏸ 挂起租户' : '▶ 恢复租户') }}
            </button>
          </div>
          <div v-else class="status-readonly">仅管理员可更改租户状态</div>
          <span v-if="statusMsg" :class="['create-msg', statusMsg.includes('403') ? 'err' : 'ok']">{{ statusMsg }}</span>
        </template>
      </div>

      <!-- Activity Summary -->
      <div class="section-card" style="margin-top: 20px;">
        <h3>最近活动摘要</h3>
        <div v-if="activityLoading" class="mini-loading"><div class="spinner-sm"></div></div>
        <div v-else-if="activityError" class="section-error">{{ activityError }} <button class="btn-retry-sm" @click="fetchActivity">重试</button></div>
        <template v-else-if="activity">
          <div class="activity-stats">
            <div class="act-stat"><span class="act-val">{{ activity.recentCaseCount }}</span><span class="act-lbl">近30天案件</span></div>
            <div class="act-stat"><span class="act-val">{{ activity.recentAuditCount }}</span><span class="act-lbl">近7天操作</span></div>
            <div class="act-stat"><span class="act-val">{{ activity.lastActivityAt?.substring(0, 19) || '—' }}</span><span class="act-lbl">最近活动</span></div>
          </div>
          <div v-if="activity.highlights?.length" class="highlights">
            <h4>最近操作</h4>
            <div v-for="(h, i) in activity.highlights" :key="i" class="highlight-row">
              <span class="hl-time">{{ h.createdAt?.substring(11, 19) }}</span>
              <span class="hl-action">{{ h.actionCode }}</span>
              <span class="hl-actor">{{ h.actor }}</span>
              <span class="hl-target">{{ h.targetType === 'CASE' ? '案件' : h.targetType === 'USER' ? '用户' : h.targetType === 'TENANT' ? '团队' : h.targetType }}{{ h.targetId ? ':' + h.targetId : '' }}</span>
            </div>
          </div>
        </template>
      </div>

      <!-- Support Notes -->
      <div class="section-card" style="margin-top: 20px;">
        <h3>支持备注</h3>

        <!-- Create form -->
        <div class="note-form">
          <div class="form-row">
            <select v-model="newCategory" class="form-select">
              <option value="GENERAL">一般</option>
              <option value="ONBOARDING">新手引导</option>
              <option value="ISSUE">问题</option>
              <option value="FOLLOW_UP">跟进</option>
            </select>
            <input v-model="newContent" type="text" placeholder="输入支持备注..." class="form-input"
                   @keyup.enter="createNote" :disabled="creating" />
            <button @click="createNote" :disabled="creating || !newContent.trim()" class="btn-create">
              {{ creating ? '...' : '添加' }}
            </button>
          </div>
          <span v-if="createMsg" :class="['create-msg', createMsg.includes('403') ? 'err' : 'ok']">{{ createMsg }}</span>
        </div>

        <!-- Notes list -->
        <div v-if="notesLoading" class="mini-loading"><div class="spinner-sm"></div></div>
        <div v-else-if="notesError" class="notes-err">{{ notesError }}</div>
        <div v-else-if="notes.length === 0" class="notes-empty">暂无支持备注</div>
        <div v-else class="notes-list">
          <div v-for="n in notes" :key="n.noteId" class="note-item">
            <div class="note-meta">
              <span :class="['cat-badge', n.category?.toLowerCase()]">{{ n.category === 'GENERAL' ? '一般' : n.category === 'ONBOARDING' ? '引导' : n.category === 'ISSUE' ? '问题' : n.category === 'FOLLOW_UP' ? '跟进' : n.category }}</span>
              <span class="note-by">{{ n.createdBy }}</span>
              <span class="note-time">{{ n.createdAt?.substring(0, 16) }}</span>
            </div>
            <p class="note-content">{{ n.content }}</p>
          </div>
        </div>
      </div>

      <!-- Tenant Profile -->
      <div class="section-card" style="margin-top: 20px;">
        <h3>📝 租户基本资料</h3>
        <div v-if="profileLoading" class="mini-loading"><div class="spinner-sm"></div></div>
        <div v-else-if="profileError" class="section-error">{{ profileError }} <button class="btn-retry-sm" @click="fetchProfile">重试</button></div>
        <template v-else-if="profile">
          <div v-if="!profileEditing" class="profile-view">
            <dl class="profile-dl">
              <dt>租户名称</dt><dd>{{ profile.tenantName }}</dd>
              <dt>联系人</dt><dd>{{ profile.contactName || '—' }}</dd>
              <dt>电话</dt><dd>{{ profile.contactPhone || '—' }}</dd>
              <dt>邮箱</dt><dd>{{ profile.contactEmail || '—' }}</dd>
              <dt>套餐</dt><dd>{{ profile.planCode }}</dd>
              <dt>席位上限</dt><dd>{{ profile.seatsLimit }}</dd>
              <dt>存储配额</dt><dd>{{ profile.storageQuotaMb }} MB</dd>
            </dl>
            <button v-if="isAdmin" class="btn-edit" @click="profileEditing = true">✏️ 编辑</button>
          </div>
          <div v-else class="profile-edit">
            <div class="form-grid">
              <label>租户名称 <input v-model="profileForm.tenantName" class="form-input" /></label>
              <label>联系人 <input v-model="profileForm.contactName" class="form-input" /></label>
              <label>电话 <input v-model="profileForm.contactPhone" class="form-input" /></label>
              <label>邮箱 <input v-model="profileForm.contactEmail" class="form-input" /></label>
            </div>
            <div class="profile-actions">
              <button @click="saveProfile" :disabled="profileSaving" class="btn-create">
                {{ profileSaving ? '...' : '保存' }}
              </button>
              <button @click="profileEditing = false" class="btn-cancel">取消</button>
            </div>
            <span v-if="profileMsg" :class="['create-msg', profileMsg.includes('403') ? 'err' : 'ok']">{{ profileMsg }}</span>
          </div>
        </template>
      </div>

      <!-- Usage Summary -->
      <div class="section-card" style="margin-top: 20px;">
        <h3>📊 资源 / 配额概览</h3>
        <div v-if="usageLoading" class="mini-loading"><div class="spinner-sm"></div></div>
        <div v-else-if="usageError" class="section-error">{{ usageError }} <button class="btn-retry-sm" @click="fetchUsage">重试</button></div>
        <template v-else-if="usage">
          <div class="usage-grid">
            <div class="usage-item"><span class="usage-val">{{ usage.casesCount }}</span><span class="usage-lbl">案件总数</span></div>
            <div class="usage-item"><span class="usage-val">{{ usage.cluesCount }}</span><span class="usage-lbl">线索</span></div>
            <div class="usage-item"><span class="usage-val">{{ usage.evidencesCount }}</span><span class="usage-lbl">证据</span></div>
            <div class="usage-item"><span class="usage-val">{{ usage.documentsCount }}</span><span class="usage-lbl">文书</span></div>
            <div class="usage-item"><span class="usage-val">{{ usage.seatsUsed }} / {{ usage.seatsLimit }}</span><span class="usage-lbl">席位</span></div>
            <div class="usage-item"><span class="usage-val">{{ usage.storageUsedMb }} / {{ usage.storageQuotaMb }} MB</span><span class="usage-lbl">存储</span></div>
          </div>
          <div class="usage-meta">最近活动: {{ usage.lastActivityAt?.substring(0, 19) || '—' }}</div>
        </template>
      </div>

      <!-- Plan / Quota Management -->
      <div class="section-card" style="margin-top: 20px;">
        <h3>📦 套餐 / 配额管理</h3>
        <div v-if="planLoading" class="mini-loading"><div class="spinner-sm"></div></div>
        <div v-else-if="planError" class="section-error">{{ planError }} <button class="btn-retry-sm" @click="fetchPlan">重试</button></div>
        <template v-else-if="plan">
          <div v-if="!planEditing" class="profile-view">
            <dl class="profile-dl">
              <dt>套餐</dt><dd>{{ plan.planCode }}</dd>
              <dt>席位上限</dt><dd>{{ plan.seatsLimit }}</dd>
              <dt>存储配额</dt><dd>{{ plan.storageQuotaMb }} MB</dd>
              <dt>案件配额</dt><dd>{{ plan.caseQuota }}</dd>
              <dt>更新时间</dt><dd>{{ plan.updatedAt?.substring(0, 19) || '—' }}</dd>
              <dt>更新人</dt><dd>{{ plan.updatedBy || '—' }}</dd>
            </dl>
            <button v-if="isAdmin" class="btn-edit" @click="planEditing = true">✏️ 编辑配额</button>
            <span v-else class="status-readonly">仅管理员可编辑配额</span>
          </div>
          <div v-else class="profile-edit">
            <div class="form-grid">
              <label>套餐 <input v-model="planForm.planCode" class="form-input" /></label>
              <label>席位上限 <input v-model.number="planForm.seatsLimit" type="number" class="form-input" /></label>
              <label>存储配额 (MB) <input v-model.number="planForm.storageQuotaMb" type="number" class="form-input" /></label>
              <label>案件配额 <input v-model.number="planForm.caseQuota" type="number" class="form-input" /></label>
            </div>
            <div class="profile-actions">
              <button @click="savePlan" :disabled="planSaving" class="btn-create">{{ planSaving ? '...' : '保存' }}</button>
              <button @click="planEditing = false" class="btn-cancel">取消</button>
            </div>
            <span v-if="planMsg" :class="['create-msg', planMsg.includes('403') ? 'err' : 'ok']">{{ planMsg }}</span>
          </div>
        </template>
      </div>

      <!-- Quota Check Results -->
      <div class="section-card" style="margin-top: 20px;">
        <h3>⚠ 配额检查</h3>
        <div v-if="quotaLoading" class="mini-loading"><div class="spinner-sm"></div></div>
        <div v-else-if="quotaError" class="section-error">{{ quotaError }} <button class="btn-retry-sm" @click="fetchQuotaCheck">重试</button></div>
        <template v-else-if="quotaCheck">
          <div class="quota-summary">
            <div class="quota-item">
              <span class="quota-label">席位</span>
              <span :class="['quota-val', quotaCheck.seatsUsed > quotaCheck.seatsLimit ? 'over' : '']">{{ quotaCheck.seatsUsed }} / {{ quotaCheck.seatsLimit }}</span>
            </div>
            <div class="quota-item">
              <span class="quota-label">存储</span>
              <span :class="['quota-val', quotaCheck.storageUsedMb > quotaCheck.storageQuotaMb ? 'over' : '']">{{ quotaCheck.storageUsedMb }} / {{ quotaCheck.storageQuotaMb }} MB</span>
            </div>
            <div class="quota-item">
              <span class="quota-label">案件</span>
              <span :class="['quota-val', quotaCheck.casesCount > quotaCheck.caseQuota ? 'over' : '']">{{ quotaCheck.casesCount }} / {{ quotaCheck.caseQuota }}</span>
            </div>
          </div>
          <div v-if="quotaCheck.overLimit" class="violations">
            <div v-for="(v, i) in quotaCheck.violations" :key="i" class="violation-row">
              <span class="v-code">{{ v.code }}</span>
              <span class="v-msg">{{ v.message }}</span>
            </div>
          </div>
          <div v-else class="quota-ok">✅ 所有配额正常</div>
          <button class="btn-refresh" @click="fetchQuotaCheck" style="margin-top: 10px">↻ 刷新检查</button>
        </template>
      </div>

      <!-- Plan History -->
      <div class="section-card" style="margin-top: 20px;">
        <h3>📜 套餐变更记录</h3>
        <div v-if="planHistoryLoading" class="mini-loading"><div class="spinner-sm"></div></div>
        <div v-else-if="planHistoryError" class="section-error">{{ planHistoryError }} <button class="btn-retry-sm" @click="fetchPlanHistory">重试</button></div>
        <div v-else-if="planHistory.length === 0" class="notes-empty">暂无变更记录</div>
        <div v-else class="history-list">
          <div v-for="h in planHistory" :key="h.historyId" class="history-row">
            <div class="h-time">{{ h.changedAt?.substring(0, 16) }}</div>
            <div class="h-body">
              <span class="h-actor">{{ h.changedBy }}</span>
              <span v-if="h.previousSeatsLimit !== h.currentSeatsLimit" class="h-change">席位 {{ h.previousSeatsLimit ?? '—' }} → {{ h.currentSeatsLimit }}</span>
              <span v-if="h.previousStorageQuotaMb !== h.currentStorageQuotaMb" class="h-change">存储 {{ h.previousStorageQuotaMb ?? '—' }} → {{ h.currentStorageQuotaMb }} MB</span>
              <span v-if="h.previousCaseQuota !== h.currentCaseQuota" class="h-change">案件 {{ h.previousCaseQuota ?? '—' }} → {{ h.currentCaseQuota }}</span>
              <span v-if="h.previousPlanCode !== h.currentPlanCode" class="h-change">套餐 {{ h.previousPlanCode ?? '—' }} → {{ h.currentPlanCode }}</span>
              <span v-if="h.reason" class="h-reason">{{ h.reason }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Tenant Users -->
      <div class="section-card" style="margin-top: 20px;">
        <h3>👥 租户用户列表 ({{ usersTotal }})</h3>
        <p class="force-change-tip">支持管理员直接设置用户新密码（输入框可显密）。列表可查看当前保存的明文密码。</p>
        <div v-if="usersLoading" class="mini-loading"><div class="spinner-sm"></div></div>
        <div v-else-if="usersError" class="section-error">{{ usersError }} <button class="btn-retry-sm" @click="fetchUsers">重试</button></div>
        <div v-else-if="users.length === 0" class="notes-empty">暂无用户</div>
        <table v-else class="users-table">
          <thead><tr><th>用户 ID</th><th>姓名</th><th>登录名</th><th>明文密码</th><th>角色</th><th>状态</th><th>最后登录</th><th v-if="isAdmin">操作</th></tr></thead>
          <tbody>
            <tr v-for="u in users" :key="u.userId">
              <td>{{ u.userId }}</td>
              <td>{{ u.displayName }}</td>
              <td class="mono">{{ u.loginName || '—' }}</td>
              <td class="mono">{{ u.plainPassword || '—' }}</td>
              <td><span class="role-badge">{{ u.roleCode === 'team_admin' ? '团队管理' : u.roleCode === 'team_lead' ? '团队主管' : u.roleCode === 'senior_lawyer' ? '资深律师' : u.roleCode === 'assistant_lawyer' ? '初级律师' : u.roleCode === 'paralegal' ? '律师助理' : u.roleCode }}</span></td>
              <td><span :class="['status-badge', u.status === 'ACTIVE' ? 'active' : 'inactive']">{{ u.status === 'ACTIVE' ? '正常' : '已禁用' }}</span></td>
              <td>{{ u.lastLoginAt?.substring(0, 16) || '—' }}</td>
              <td v-if="isAdmin">
                <template v-if="u.loginName">
                  <button class="btn-set-pwd" :disabled="resetting || setPwdSubmitting" @click="openSetPasswordModal(u)">✏️ 修改密码</button>
                  <button class="btn-reset-pwd" :disabled="resetting || setPwdSubmitting" @click="resetPassword(u)">🔐 强制改密</button>
                </template>
                <span v-else class="no-login">未启用登录</span>
              </td>
            </tr>
          </tbody>
        </table>
        <span v-if="resetMsg" :class="['create-msg', resetMsg.includes('403') || resetMsg.includes('失败') ? 'err' : 'ok']">{{ resetMsg }}</span>
      </div>

      <div v-if="showSetPwdModal" class="modal-overlay" @click.self="showSetPwdModal = false">
        <div class="modal-box">
          <h3>修改用户密码</h3>
          <p class="modal-desc">
            账号：{{ setPwdTarget?.displayName || '—' }}（{{ setPwdTarget?.loginName || setPwdTarget?.userId || '—' }}）
          </p>
          <div class="modal-form-item">
            <label>新密码</label>
            <div class="pwd-row">
              <input v-model="setPwdForm.newPassword" :type="setPwdVisible.newPassword ? 'text' : 'password'" placeholder="至少 6 位" />
              <button type="button" class="btn-toggle" @click="setPwdVisible.newPassword = !setPwdVisible.newPassword">{{ setPwdVisible.newPassword ? '隐藏' : '显密' }}</button>
            </div>
          </div>
          <div class="modal-form-item">
            <label>确认新密码</label>
            <div class="pwd-row">
              <input v-model="setPwdForm.confirmPassword" :type="setPwdVisible.confirmPassword ? 'text' : 'password'" placeholder="再次输入新密码" @keyup.enter="submitSetPassword" />
              <button type="button" class="btn-toggle" @click="setPwdVisible.confirmPassword = !setPwdVisible.confirmPassword">{{ setPwdVisible.confirmPassword ? '隐藏' : '显密' }}</button>
            </div>
          </div>
          <label class="check-row">
            <input type="checkbox" v-model="setPwdForm.mustResetAfterChange" />
            <span>要求用户下次登录继续修改密码</span>
          </label>
          <div class="modal-actions">
            <button class="btn-cancel" @click="showSetPwdModal = false">取消</button>
            <button class="btn-create" :disabled="setPwdSubmitting" @click="submitSetPassword">{{ setPwdSubmitting ? '提交中...' : '确认修改' }}</button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.platform-tenant-detail h1 { font-size: 18px; font-weight: 600; color: #111111; margin: 0 0 24px 0; }
.op-toast {
  position: fixed; top: 24px; right: 24px; z-index: 1200; padding: 10px 16px;
  border-radius: 2px; font-size: 13px; font-weight: 500; border: 1px solid;
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
}
.op-toast.success { background: #f6ffed; color: #00a700; border-color: #b7eb8f; }
.op-toast.error { background: #fff1f0; color: #d93026; border-color: #ffa39e; }
.op-toast.info { background: #e6f0fa; color: #0064c8; border-color: #b3d8ff; }

.detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
.detail-card { background: #ffffff; border: 1px solid #dcdfe6; border-radius: 2px; padding: 24px; }
.detail-card h3 { font-size: 14px; font-weight: 600; margin: 0 0 16px; color: #111111; }
.detail-card dl { display: grid; grid-template-columns: 100px 1fr; gap: 12px; margin: 0; }
.detail-card dt { font-size: 12px; color: #666666; }
.detail-card dd { font-size: 13px; color: #111111; margin: 0; }

.stat-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.stat { text-align: center; padding: 12px 0; }
.stat-val { display: block; font-size: 24px; font-weight: 600; color: #0064c8; }
.stat-lbl { font-size: 12px; color: #666666; margin-top: 4px; display: block; }

.status-badge { padding: 2px 6px; border-radius: 2px; font-size: 12px; border: 1px solid currentColor; }
.status-badge.active { color: #00a700; background: #f6ffed; border-color: #b7eb8f; }
.status-badge.inactive, .status-badge.suspended { color: #d93026; background: #fff1f0; border-color: #ffa39e; }

/* Status management */
.status-info { margin-bottom: 16px; }
.status-current { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
.status-label { font-size: 12px; color: #666666; }
.status-badge-lg { padding: 2px 8px; border-radius: 2px; font-size: 13px; font-weight: 500; border: 1px solid currentColor; }
.status-badge-lg.active { color: #00a700; background: #f6ffed; border-color: #b7eb8f; }
.status-badge-lg.suspended { color: #d93026; background: #fff1f0; border-color: #ffa39e; }
.status-meta { font-size: 12px; color: #333333; margin-bottom: 6px; display: flex; gap: 4px; }
.meta-lbl { color: #666666; }
.status-form { display: flex; gap: 8px; margin-top: 16px; }
.btn-status { border: 1px solid; border-radius: 2px; padding: 6px 16px; cursor: pointer; font-size: 12px; font-weight: 500; white-space: nowrap; transition: all 0.2s; }
.btn-status.danger { background: #ffffff; color: #d93026; border-color: #dcdfe6; }
.btn-status.danger:hover { border-color: #d93026; }
.btn-status.success { background: #ffffff; color: #00a700; border-color: #dcdfe6; }
.btn-status.success:hover { border-color: #00a700; }
.btn-status:disabled { opacity: 0.5; cursor: not-allowed; }
.status-readonly { font-size: 12px; color: #888888; font-style: italic; margin-top: 8px; }

/* Section card */
.section-card { background: #ffffff; border: 1px solid #dcdfe6; border-radius: 2px; padding: 24px; }
.section-card h3 { font-size: 14px; font-weight: 600; margin: 0 0 16px; color: #111111; }

/* Activity */
.activity-stats { display: flex; gap: 24px; margin-bottom: 24px; }
.act-stat { text-align: center; flex: 1; padding: 16px; background: #f5f7fa; border-radius: 2px; border: 1px solid #ebeef5; }
.act-val { display: block; font-size: 20px; font-weight: 600; color: #111111; }
.act-lbl { font-size: 12px; color: #666666; margin-top: 6px; display: block; }
.highlights h4 { font-size: 13px; color: #111111; margin: 0 0 12px; font-weight: 600; }
.highlight-row { display: flex; gap: 16px; padding: 8px 0; font-size: 12px; border-bottom: 1px solid #ebeef5; }
.hl-time { color: #888888; font-family: Courier, monospace; min-width: 60px; }
.hl-action { color: #0064c8; min-width: 140px; font-weight: 500; }
.hl-actor { color: #333333; min-width: 80px; }
.hl-target { color: #666666; }

/* Notes form */
.note-form { margin-bottom: 20px; }
.form-row { display: flex; gap: 12px; }
.form-select { background: #ffffff; border: 1px solid #dcdfe6; color: #333333; border-radius: 2px; padding: 6px 12px; font-size: 12px; transition: border-color 0.2s; }
.form-input { flex: 1; background: #ffffff; border: 1px solid #dcdfe6; color: #333333; border-radius: 2px; padding: 6px 12px; font-size: 13px; transition: border-color 0.2s; }
.form-input:focus, .form-select:focus { border-color: #0064c8; outline: none; }
.btn-create { background: #0064c8; color: #ffffff; border: 1px solid #0064c8; border-radius: 2px; padding: 6px 16px; cursor: pointer; font-size: 12px; transition: all 0.2s; }
.btn-create:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-create:hover:not(:disabled) { background: #004ea1; border-color: #004ea1; }
.create-msg { font-size: 12px; display: block; margin-top: 6px; padding: 4px 8px; border-radius: 2px; }
.create-msg.ok { color: #00a700; background: #f6ffed; border: 1px solid #b7eb8f; display: inline-block; }
.create-msg.err { color: #d93026; background: #fff1f0; border: 1px solid #ffa39e; display: inline-block; }

/* Notes list */
.notes-list { display: flex; flex-direction: column; gap: 12px; }
.note-item { background: #fafafa; border: 1px solid #ebeef5; border-radius: 2px; padding: 16px; }
.note-meta { display: flex; gap: 12px; align-items: center; margin-bottom: 12px; }
.cat-badge { padding: 2px 6px; border-radius: 2px; font-size: 12px; border: 1px solid currentColor; }
.cat-badge.general { color: #0064c8; background: #e6f0fa; border-color: #b3d8ff; }
.cat-badge.onboarding { color: #00a700; background: #f6ffed; border-color: #b7eb8f; }
.cat-badge.issue { color: #d93026; background: #fff1f0; border-color: #ffa39e; }
.cat-badge.follow_up { color: #f59e0b; background: #fffbe6; border-color: #ffe58f; }
.note-by { font-size: 12px; color: #111111; font-weight: 500; }
.note-time { font-size: 12px; color: #888888; font-family: Courier, monospace; }
.note-content { font-size: 13px; color: #333333; line-height: 1.6; margin: 0; white-space: pre-wrap; }
.notes-empty { text-align: center; color: #888888; font-size: 13px; padding: 32px; }
.notes-err { color: #d93026; font-size: 13px; }\n.section-error { color: #d93026; font-size: 13px; padding: 12px 0; display: flex; align-items: center; gap: 8px; }\n.btn-retry-sm { border: 1px solid #dcdfe6; border-radius: 2px; padding: 2px 8px; font-size: 12px; cursor: pointer; background: #ffffff; color: #333333; }\n.btn-retry-sm:hover { border-color: #0064c8; color: #0064c8; }

/* Loading & Error */
.loading-state { display: flex; justify-content: center; align-items: center; gap: 8px; padding: 60px; color: #888888; font-size: 13px; }
.spinner { width: 16px; height: 16px; border: 2px solid #ebeef5; border-top-color: #0064c8; border-radius: 50%; animation: spin 0.8s linear infinite; }
.mini-loading { display: flex; justify-content: center; padding: 24px; }
.spinner-sm { width: 14px; height: 14px; border: 2px solid #ebeef5; border-top-color: #0064c8; border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.error-state { text-align: center; padding: 40px; background: #fff1f0; border: 1px solid #ffa39e; border-radius: 2px; }
.error-icon { font-size: 24px; color: #d93026; display: block; margin-bottom: 8px; }
.error-state p { color: #d93026; font-size: 13px; margin: 0 0 12px; }
.btn-retry { background: #ffffff; color: #333333; border: 1px solid #dcdfe6; border-radius: 2px; padding: 6px 16px; cursor: pointer; font-size: 12px; transition: all 0.2s; }
.btn-retry:hover { border-color: #0064c8; color: #0064c8; }

/* Profile */
.profile-dl { display: grid; grid-template-columns: 100px 1fr; gap: 12px; font-size: 13px; margin: 0; }
.profile-dl dt { color: #666666; }
.profile-dl dd { color: #111111; margin: 0; }
.btn-edit { margin-top: 16px; background: #ffffff; color: #333333; border: 1px solid #dcdfe6; border-radius: 2px; padding: 6px 16px; cursor: pointer; font-size: 12px; transition: all 0.2s; }
.btn-edit:hover { color: #0064c8; border-color: #0064c8; }
.profile-edit .form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.profile-edit label { font-size: 12px; color: #666666; display: flex; flex-direction: column; gap: 6px; }
.profile-actions { display: flex; gap: 8px; margin-top: 16px; }
.btn-cancel { background: #ffffff; color: #333333; border: 1px solid #dcdfe6; border-radius: 2px; padding: 6px 16px; cursor: pointer; font-size: 12px; transition: all 0.2s; }
.btn-cancel:hover { color: #0064c8; border-color: #0064c8; }

/* Usage */
.usage-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; }
.usage-item { text-align: center; padding: 16px; background: #fafafa; border: 1px solid #ebeef5; border-radius: 2px; }
.usage-val { display: block; font-size: 20px; font-weight: 600; color: #111111; }
.usage-lbl { font-size: 12px; color: #888888; margin-top: 6px; display: block; }
.usage-meta { font-size: 12px; color: #888888; margin-top: 16px; }

/* Users table */
.users-table { width: 100%; border-collapse: collapse; font-size: 12px; border: 1px solid #ebeef5; border-bottom: none; margin-top: 12px; }
.users-table th { text-align: left; font-size: 12px; color: #73777a; font-weight: 500; padding: 10px 16px; border-bottom: 1px solid #ebeef5; background: #f5f7fa; }
.users-table td { padding: 10px 16px; color: #333333; border-bottom: 1px solid #ebeef5; background: #ffffff; }
.users-table tr:hover td { background: #f5f7fa; }
.role-badge { padding: 2px 6px; border-radius: 2px; font-size: 12px; background: #f0f6ff; color: #0064c8; border: 1px solid #b3d8ff; }
.force-change-tip { margin: 0 0 12px; font-size: 12px; color: #666666; }

/* Quota check */
.quota-summary { display: flex; gap: 16px; margin-bottom: 16px; }
.quota-item { flex: 1; text-align: center; padding: 16px; background: #fafafa; border: 1px solid #ebeef5; border-radius: 2px; }
.quota-label { display: block; font-size: 12px; color: #666666; margin-bottom: 6px; }
.quota-val { display: block; font-size: 16px; font-weight: 600; color: #111111; }
.quota-val.over { color: #d93026; }
.violations { background: #fff1f0; border: 1px solid #ffa39e; border-radius: 2px; padding: 16px; }
.violation-row { display: flex; gap: 16px; padding: 8px 0; font-size: 12px; border-bottom: 1px solid #ffa39e; }
.violation-row:last-child { border-bottom: none; padding-bottom: 0; }
.v-code { color: #d93026; font-weight: 600; min-width: 180px; }
.v-msg { color: #d93026; }
.quota-ok { color: #00a700; font-size: 13px; padding: 8px 0; display: flex; align-items: center; gap: 6px; }
.btn-refresh { background: #ffffff; color: #333333; border: 1px solid #dcdfe6; border-radius: 2px; padding: 6px 12px; cursor: pointer; font-size: 12px; transition: all 0.2s; margin-top: 12px; }
.btn-refresh:hover { color: #0064c8; border-color: #0064c8; }

/* Plan history */
.history-list { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
.history-row { display: flex; gap: 16px; padding: 12px 16px; background: #fafafa; border: 1px solid #ebeef5; border-radius: 2px; border-left: 3px solid #dcdfe6; }
.h-time { font-size: 12px; color: #888888; min-width: 120px; flex-shrink: 0; font-family: Courier, monospace; }
.h-body { display: flex; flex-wrap: wrap; gap: 8px; font-size: 12px; align-items: center; }
.h-actor { color: #111111; font-weight: 500; }
.h-change { background: #f5f7fa; color: #333333; padding: 2px 8px; border-radius: 2px; border: 1px solid #ebeef5; }
.h-reason { color: #888888; font-style: italic; }

/* Password reset */
.mono { font-family: Courier, monospace; }
.btn-reset-pwd {
  background: #ffffff; color: #333333; border: 1px solid #dcdfe6;
  border-radius: 2px; padding: 4px 12px; cursor: pointer; font-size: 12px;
  transition: all 0.2s;
  margin-left: 8px;
}
.btn-reset-pwd:hover { color: #0064c8; border-color: #0064c8; }
.btn-reset-pwd:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-set-pwd {
  background: #ffffff;
  color: #333333;
  border: 1px solid #dcdfe6;
  border-radius: 2px;
  padding: 4px 12px;
  cursor: pointer;
  font-size: 12px;
  transition: all 0.2s;
}
.btn-set-pwd:hover {
  color: #0064c8;
  border-color: #0064c8;
}
.btn-set-pwd:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.no-login { font-size: 12px; color: #888888; font-style: italic; }

/* Password modal */
.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1300;
  background: rgba(0, 0, 0, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
}
.modal-box {
  width: 460px;
  max-width: calc(100vw - 32px);
  background: #ffffff;
  border: 1px solid #dcdfe6;
  border-radius: 2px;
  padding: 20px;
}
.modal-box h3 {
  margin: 0 0 8px;
  font-size: 16px;
  color: #111111;
}
.modal-desc {
  margin: 0 0 14px;
  font-size: 12px;
  color: #666666;
}
.modal-form-item {
  margin-bottom: 12px;
}
.modal-form-item label {
  display: block;
  margin-bottom: 6px;
  font-size: 12px;
  color: #666666;
}
.pwd-row {
  display: flex;
  gap: 8px;
}
.pwd-row input {
  flex: 1;
  border: 1px solid #dcdfe6;
  border-radius: 2px;
  padding: 8px 10px;
  font-size: 13px;
}
.pwd-row input:focus {
  outline: none;
  border-color: #0064c8;
}
.btn-toggle {
  min-width: 64px;
  border: 1px solid #dcdfe6;
  border-radius: 2px;
  background: #ffffff;
  font-size: 12px;
  color: #333333;
  cursor: pointer;
}
.btn-toggle:hover {
  border-color: #0064c8;
  color: #0064c8;
}
.check-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  font-size: 12px;
  color: #333333;
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}
</style>
