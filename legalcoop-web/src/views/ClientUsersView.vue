<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

interface ClientUser {
  userId: string
  displayName: string
  loginName: string
  status: string
  boundCasesCount: number
  createdAt: string
  lastLoginAt: string | null
}

type StatusFilter = 'ALL' | 'ACTIVE' | 'DISABLED'
type BindingFilter = 'ALL' | 'BOUND' | 'UNBOUND'
type ActivityFilter = 'ALL' | 'ACTIVE_30' | 'EVER_LOGGED' | 'NEVER'

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000

const items = ref<ClientUser[]>([])
const loading = ref(true)
const keyword = ref('')
const statusFilter = ref<StatusFilter>('ALL')
const bindingFilter = ref<BindingFilter>('ALL')
const activityFilter = ref<ActivityFilter>('ALL')
const showCreate = ref(false)
const creating = ref(false)
const error = ref('')
const notice = ref('')
const form = ref({ displayName: '', loginName: '', password: '' })

function token() {
  return localStorage.getItem('lc_token') || ''
}

function resetBanner() {
  error.value = ''
  notice.value = ''
}

function setNotice(message: string) {
  error.value = ''
  notice.value = message
}

function setError(message: string) {
  notice.value = ''
  error.value = message
}

function normalizeText(value?: string | null) {
  return String(value || '').trim().toLowerCase()
}

function formatStatusLabel(status?: string) {
  return status === 'ACTIVE' ? '启用中' : '已停用'
}

function formatStatusNote(status?: string) {
  return status === 'ACTIVE' ? '客户可以登录并查看已授权项目' : '账号已关闭登录入口'
}

function formatDate(value?: string | null, withTime = false) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return withTime
    ? date.toLocaleString('zh-CN', { hour12: false })
    : date.toLocaleDateString('zh-CN')
}

function isRecentlyActive(lastLoginAt?: string | null) {
  if (!lastLoginAt) return false
  const time = new Date(lastLoginAt).getTime()
  if (Number.isNaN(time)) return false
  return Date.now() - time <= THIRTY_DAYS_MS
}

function formatActivityLabel(lastLoginAt?: string | null) {
  if (!lastLoginAt) return '从未登录'
  if (isRecentlyActive(lastLoginAt)) return '近 30 天活跃'
  return '已登录过'
}

function formatActivityNote(lastLoginAt?: string | null) {
  if (!lastLoginAt) return '尚未完成首次登录'
  return `最近登录：${formatDate(lastLoginAt, true)}`
}

const stats = computed(() => {
  const total = items.value.length
  const active = items.value.filter(item => item.status === 'ACTIVE').length
  const disabled = items.value.filter(item => item.status === 'DISABLED').length
  const boundUsers = items.value.filter(item => Number(item.boundCasesCount || 0) > 0).length
  const totalCaseLinks = items.value.reduce((sum, item) => sum + Number(item.boundCasesCount || 0), 0)
  const recentActive = items.value.filter(item => isRecentlyActive(item.lastLoginAt)).length
  const neverLogged = items.value.filter(item => !item.lastLoginAt).length
  return { total, active, disabled, boundUsers, totalCaseLinks, recentActive, neverLogged }
})

const filteredItems = computed(() => {
  const query = normalizeText(keyword.value)
  return [...items.value]
    .filter(item => {
      if (statusFilter.value !== 'ALL' && item.status !== statusFilter.value) return false
      if (bindingFilter.value === 'BOUND' && Number(item.boundCasesCount || 0) <= 0) return false
      if (bindingFilter.value === 'UNBOUND' && Number(item.boundCasesCount || 0) > 0) return false
      if (activityFilter.value === 'ACTIVE_30' && !isRecentlyActive(item.lastLoginAt)) return false
      if (activityFilter.value === 'EVER_LOGGED' && !item.lastLoginAt) return false
      if (activityFilter.value === 'NEVER' && item.lastLoginAt) return false
      if (!query) return true
      return [item.displayName, item.loginName].some(field => normalizeText(field).includes(query))
    })
    .sort((left, right) => {
      const rightTime = new Date(right.createdAt || 0).getTime()
      const leftTime = new Date(left.createdAt || 0).getTime()
      return rightTime - leftTime
    })
})

const filteredSummary = computed(() => {
  const rows = filteredItems.value
  return {
    count: rows.length,
    boundUsers: rows.filter(item => Number(item.boundCasesCount || 0) > 0).length,
    totalCaseLinks: rows.reduce((sum, item) => sum + Number(item.boundCasesCount || 0), 0),
  }
})

const canCreate = computed(() => {
  return !!form.value.displayName.trim() && !!form.value.loginName.trim() && !!form.value.password.trim()
})

function resetFilters() {
  keyword.value = ''
  statusFilter.value = 'ALL'
  bindingFilter.value = 'ALL'
  activityFilter.value = 'ALL'
}

function resetCreateForm() {
  form.value = { displayName: '', loginName: '', password: '' }
}

async function fetchList() {
  loading.value = true
  resetBanner()
  try {
    const res = await fetch('/api/tenant/client-users', {
      headers: { Authorization: `Bearer ${token()}` },
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.code !== 'OK') {
      throw new Error(data.message || '加载客户账号失败')
    }
    items.value = data.data?.items || []
  } catch (e: any) {
    items.value = []
    setError(e?.message || '加载客户账号失败')
  } finally {
    loading.value = false
  }
}

async function createUser() {
  if (!canCreate.value) {
    setError('请填写客户姓名、登录名和初始密码后再创建账号')
    return
  }
  creating.value = true
  resetBanner()
  try {
    const payload = {
      displayName: form.value.displayName.trim(),
      loginName: form.value.loginName.trim(),
      password: form.value.password.trim(),
    }
    const res = await fetch('/api/tenant/client-users', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.code !== 'OK') {
      throw new Error(data.message || '创建客户账号失败')
    }
    setNotice('客户账号已创建，可继续分配项目或通知客户登录')
    showCreate.value = false
    resetCreateForm()
    await fetchList()
  } catch (e: any) {
    setError(e?.message || '创建客户账号失败')
  } finally {
    creating.value = false
  }
}

async function toggleStatus(user: ClientUser) {
  resetBanner()
  const newStatus = user.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'
  try {
    const res = await fetch(`/api/tenant/client-users/${user.userId}/status`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: newStatus }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.code !== 'OK') {
      throw new Error(data.message || '更新客户账号状态失败')
    }
    setNotice(newStatus === 'ACTIVE' ? '客户账号已启用' : '客户账号已停用')
    await fetchList()
  } catch (e: any) {
    setError(e?.message || '更新客户账号状态失败')
  }
}

onMounted(fetchList)
</script>

<template>
  <div class="client-users-page theme-ops-density">
    <header class="page-header">
      <div class="page-header-main">
        <p class="page-eyebrow">客户协作与登录治理</p>
        <h1>客户账号</h1>
        <p class="page-desc">统一管理客户登录入口、项目绑定与最近活跃情况，开户、筛查和启停都在同一页完成。</p>
      </div>
      <div class="page-actions">
        <button class="btn-secondary" :disabled="loading" @click="fetchList">刷新列表</button>
        <button class="btn-primary" @click="showCreate = !showCreate">{{ showCreate ? '收起开户台' : '新建客户账号' }}</button>
      </div>
    </header>

    <section class="kpi-strip">
      <article class="kpi-card">
        <span class="kpi-label">客户账号总数</span>
        <strong class="kpi-value">{{ stats.total }}</strong>
        <span class="kpi-note">当前租户全部客户登录入口</span>
      </article>
      <article class="kpi-card">
        <span class="kpi-label">启用中账号</span>
        <strong class="kpi-value">{{ stats.active }}</strong>
        <span class="kpi-note">已停用 {{ stats.disabled }} 个</span>
      </article>
      <article class="kpi-card">
        <span class="kpi-label">已绑定项目</span>
        <strong class="kpi-value">{{ stats.boundUsers }}</strong>
        <span class="kpi-note">累计关联 {{ stats.totalCaseLinks }} 个项目</span>
      </article>
      <article class="kpi-card">
        <span class="kpi-label">近 30 天活跃</span>
        <strong class="kpi-value">{{ stats.recentActive }}</strong>
        <span class="kpi-note">从未登录 {{ stats.neverLogged }} 个</span>
      </article>
    </section>

    <p v-if="error" class="msg-banner msg-banner-error">{{ error }}</p>
    <p v-if="notice" class="msg-banner msg-banner-success">{{ notice }}</p>

    <section v-if="showCreate" class="create-panel">
      <div class="section-intro section-intro-compact">
        <div>
          <h2>开户台</h2>
          <p>为客户建立登录入口。账号创建完成后，可在案件协作中继续分配可见项目。</p>
        </div>
      </div>
      <div class="field-grid">
        <label class="field-card">
          <span class="field-label">客户姓名</span>
          <input v-model="form.displayName" class="ops-input" placeholder="例如：张女士" />
        </label>
        <label class="field-card">
          <span class="field-label">登录名</span>
          <input v-model="form.loginName" class="ops-input" placeholder="例如：zhang_client" />
        </label>
        <label class="field-card field-card-wide">
          <span class="field-label">初始密码</span>
          <input v-model="form.password" class="ops-input" type="password" placeholder="输入初始登录密码" />
          <span class="field-hint">建议使用可口头确认后立即修改的临时密码。</span>
        </label>
      </div>
      <div class="panel-actions">
        <div class="panel-note">客户首次登录后即可查看已授权项目和材料协作信息。</div>
        <div class="panel-btns">
          <button class="btn-secondary" @click="showCreate = false">取消</button>
          <button class="btn-primary" :disabled="creating || !canCreate" @click="createUser">{{ creating ? '创建中…' : '确认创建' }}</button>
        </div>
      </div>
    </section>

    <section class="filter-bar">
      <label class="filter-field">
        <span class="filter-label">账号状态</span>
        <select v-model="statusFilter" class="ops-input">
          <option value="ALL">全部状态</option>
          <option value="ACTIVE">启用中</option>
          <option value="DISABLED">已停用</option>
        </select>
      </label>
      <label class="filter-field">
        <span class="filter-label">项目绑定</span>
        <select v-model="bindingFilter" class="ops-input">
          <option value="ALL">全部账号</option>
          <option value="BOUND">已绑定项目</option>
          <option value="UNBOUND">待分配项目</option>
        </select>
      </label>
      <label class="filter-field">
        <span class="filter-label">登录活跃</span>
        <select v-model="activityFilter" class="ops-input">
          <option value="ALL">全部活跃状态</option>
          <option value="ACTIVE_30">近 30 天活跃</option>
          <option value="EVER_LOGGED">已登录过</option>
          <option value="NEVER">从未登录</option>
        </select>
      </label>
      <label class="filter-search">
        <span class="filter-label">检索账号</span>
        <input v-model="keyword" class="ops-input" placeholder="搜索客户姓名或登录名" />
      </label>
      <div class="filter-actions">
        <button class="btn-secondary" @click="resetFilters">重置</button>
        <button class="btn-secondary" :disabled="loading" @click="fetchList">同步最新数据</button>
      </div>
    </section>

    <section class="section-intro">
      <div>
        <h2>账号目录</h2>
        <p>以表格作为主操作面，直接查看客户状态、项目绑定和最近登录情况，并在行内完成启停。</p>
      </div>
      <div class="summary-cluster">
        <span class="summary-pill">当前 {{ filteredSummary.count }} 个账号</span>
        <span class="summary-pill">已绑定 {{ filteredSummary.boundUsers }} 个</span>
        <span class="summary-pill">项目关联 {{ filteredSummary.totalCaseLinks }} 个</span>
      </div>
    </section>

    <p v-if="loading" class="loading-msg">客户账号加载中…</p>

    <div v-else-if="filteredItems.length" class="ops-table-wrap">
      <table class="ops-table client-table">
        <thead>
          <tr>
            <th>客户账号</th>
            <th>账号状态</th>
            <th>项目绑定</th>
            <th>最近登录</th>
            <th>建档时间</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="user in filteredItems" :key="user.userId">
            <td>
              <div class="identity-cell">
                <div class="identity-avatar">{{ user.displayName?.slice(0, 1) || '客' }}</div>
                <div>
                  <div class="identity-name">{{ user.displayName || '未命名客户' }}</div>
                  <p class="identity-meta">登录名：{{ user.loginName || '—' }}</p>
                </div>
              </div>
            </td>
            <td>
              <div class="status-stack">
                <span :class="['status-chip', user.status === 'ACTIVE' ? 'status-chip-active' : 'status-chip-disabled']">{{ formatStatusLabel(user.status) }}</span>
                <span class="cell-note">{{ formatStatusNote(user.status) }}</span>
              </div>
            </td>
            <td>
              <div class="metric-stack">
                <strong class="cell-metric">{{ user.boundCasesCount || 0 }}</strong>
                <span class="cell-note">{{ user.boundCasesCount ? '已关联项目' : '待分配项目' }}</span>
              </div>
            </td>
            <td>
              <div class="activity-stack">
                <span :class="['activity-chip', isRecentlyActive(user.lastLoginAt) ? 'activity-chip-active' : (!user.lastLoginAt ? 'activity-chip-idle' : 'activity-chip-history')]">{{ formatActivityLabel(user.lastLoginAt) }}</span>
                <span class="cell-note">{{ formatActivityNote(user.lastLoginAt) }}</span>
              </div>
            </td>
            <td class="mono-text">{{ formatDate(user.createdAt, true) }}</td>
            <td>
              <div class="row-actions">
                <button
                  :class="['btn-sm', user.status === 'ACTIVE' ? 'btn-warning-lite' : 'btn-primary-lite']"
                  @click="toggleStatus(user)"
                >
                  {{ user.status === 'ACTIVE' ? '停用账号' : '启用账号' }}
                </button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <section v-else class="empty-state">
      <h2>当前没有符合条件的客户账号</h2>
      <p>可以先重置筛选，或直接新建客户账号建立登录入口。</p>
      <div class="empty-actions">
        <button class="btn-secondary" @click="resetFilters">重置筛选</button>
        <button class="btn-primary" @click="showCreate = true">新建客户账号</button>
      </div>
    </section>
  </div>
</template>

<style scoped>
.client-users-page {
  display: grid;
  gap: var(--ops-space-4);
  color: var(--text-primary);
}

.page-header,
.create-panel,
.filter-bar,
.ops-table-wrap,
.empty-state,
.msg-banner,
.kpi-card {
  background: var(--surface-container-lowest);
  border: 1px solid var(--border-default);
  box-shadow: var(--shadow-ambient);
}

.page-header,
.create-panel,
.filter-bar,
.empty-state,
.msg-banner,
.kpi-card,
.ops-table-wrap {
  border-radius: var(--radius-medium);
}

.page-header {
  display: flex;
  justify-content: space-between;
  gap: 20px;
  align-items: flex-start;
  padding: 20px 22px;
}

.page-header-main {
  display: grid;
  gap: 8px;
  max-width: 760px;
}

.page-eyebrow {
  margin: 0;
  font: 600 12px/1.4 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-secondary);
}

.page-header h1,
.section-intro h2,
.empty-state h2 {
  margin: 0;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-size: 28px;
  line-height: 1.1;
}

.page-desc,
.section-intro p,
.panel-note,
.empty-state p,
.cell-note,
.identity-meta,
.field-hint,
.kpi-note,
.msg-banner,
.loading-msg {
  margin: 0;
  font: 400 13px/1.6 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-secondary);
}

.page-actions,
.panel-btns,
.filter-actions,
.row-actions,
.empty-actions,
.summary-cluster {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}

.btn-primary,
.btn-secondary,
.btn-sm,
.btn-primary-lite,
.btn-warning-lite {
  min-height: var(--control-height-default);
  border-radius: var(--radius-default);
  padding: 0 14px;
  border: 1px solid transparent;
  cursor: pointer;
  transition: transform 120ms ease, box-shadow 120ms ease, border-color 120ms ease;
  font: 600 13px/1 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.btn-primary:hover,
.btn-secondary:hover,
.btn-sm:hover,
.btn-primary-lite:hover,
.btn-warning-lite:hover {
  transform: translateY(-1px);
}

.btn-primary:disabled,
.btn-secondary:disabled,
.btn-sm:disabled,
.btn-primary-lite:disabled,
.btn-warning-lite:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
}

.btn-primary {
  background: var(--button-primary-bg);
  color: #fff;
}

.btn-secondary {
  background: var(--surface-container-lowest);
  color: var(--text-primary);
  border-color: var(--border-default);
}

.btn-sm {
  min-height: var(--control-height-dense);
  padding: 0 12px;
  font-size: 12px;
}

.btn-primary-lite {
  background: rgba(10, 102, 255, 0.1);
  color: var(--primary);
  border-color: rgba(10, 102, 255, 0.16);
}

.btn-warning-lite {
  background: rgba(188, 92, 20, 0.1);
  color: #a84c10;
  border-color: rgba(168, 76, 16, 0.18);
}

.kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--ops-space-3);
}

.kpi-card {
  display: grid;
  gap: 10px;
  padding: 16px 18px;
}

.kpi-label,
.filter-label,
.field-label {
  font: 600 12px/1.4 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-secondary);
}

.kpi-value,
.cell-metric {
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-size: 28px;
  line-height: 1;
  color: var(--text-primary);
}

.msg-banner {
  padding: 12px 14px;
}

.msg-banner-error {
  color: #b42318;
  background: #fff3f2;
  border-color: rgba(180, 35, 24, 0.12);
}

.msg-banner-success {
  color: #157347;
  background: #f1fcf6;
  border-color: rgba(21, 115, 71, 0.12);
}

.create-panel {
  display: grid;
  gap: var(--ops-space-4);
  padding: 18px 20px;
}

.section-intro,
.section-intro-compact {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
}

.section-intro-compact h2,
.section-intro h2,
.empty-state h2 {
  font-size: 20px;
}

.field-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ops-space-3);
}

.field-card {
  display: grid;
  gap: 8px;
}

.field-card-wide {
  grid-column: 1 / -1;
}

.ops-input {
  width: 100%;
  min-height: var(--control-height-default);
  padding: 0 12px;
  border-radius: var(--radius-default);
  border: 1px solid var(--border-default);
  background: var(--surface-container-lowest);
  color: var(--text-primary);
  font: 400 13px/1 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.ops-input:focus {
  outline: none;
  border-color: rgba(10, 102, 255, 0.4);
  box-shadow: 0 0 0 3px rgba(10, 102, 255, 0.08);
}

.field-hint {
  font-size: 12px;
}

.panel-actions {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: center;
}

.filter-bar {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 180px)) minmax(260px, 1fr) auto;
  gap: var(--ops-space-3);
  align-items: end;
  padding: 14px 16px;
}

.filter-field,
.filter-search {
  display: grid;
  gap: 8px;
}

.summary-cluster {
  justify-content: flex-end;
}

.summary-pill {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  background: var(--surface-container-low);
  color: var(--text-secondary);
  font: 600 12px/1 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.loading-msg {
  padding: 18px 4px;
}

.ops-table-wrap {
  overflow: auto;
}

.ops-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  min-width: 980px;
}

.ops-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--surface-container-lowest);
  padding: 12px 14px;
  text-align: left;
  font: 600 12px/1.4 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-secondary);
}

.ops-table tbody td {
  min-height: var(--row-height-dense);
  padding: 14px;
  border-top: 1px solid rgba(196, 197, 217, 0.2);
  vertical-align: top;
  font: 400 13px/1.5 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-primary);
}

.identity-cell,
.status-stack,
.metric-stack,
.activity-stack {
  display: grid;
  gap: 6px;
}

.identity-cell {
  grid-template-columns: 40px minmax(0, 1fr);
  align-items: center;
}

.identity-avatar {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: linear-gradient(135deg, rgba(10, 102, 255, 0.14), rgba(57, 167, 255, 0.16));
  color: var(--primary);
  font: 700 16px/1 'Manrope', 'PingFang SC', sans-serif;
}

.identity-name {
  font: 600 14px/1.4 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-primary);
}

.identity-meta,
.mono-text {
  font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', monospace;
  font-size: 12px;
  color: var(--text-secondary);
}

.status-chip,
.activity-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 24px;
  width: fit-content;
  padding: 0 10px;
  border-radius: 999px;
  font: 600 11px/1 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.status-chip-active,
.activity-chip-active {
  background: rgba(21, 115, 71, 0.1);
  color: #157347;
}

.status-chip-disabled,
.activity-chip-idle {
  background: rgba(180, 35, 24, 0.08);
  color: #b42318;
}

.activity-chip-history {
  background: rgba(17, 28, 45, 0.08);
  color: var(--text-secondary);
}

.empty-state {
  display: grid;
  gap: 12px;
  justify-items: start;
  padding: 28px 24px;
}

@media (max-width: 1180px) {
  .kpi-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .filter-bar {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .filter-actions {
    justify-content: flex-start;
  }
}

@media (max-width: 760px) {
  .client-users-page {
    gap: 12px;
  }

  .page-header,
  .panel-actions,
  .section-intro,
  .section-intro-compact {
    grid-template-columns: 1fr;
    display: grid;
  }

  .page-header h1 {
    font-size: 24px;
  }

  .kpi-strip,
  .field-grid,
  .filter-bar {
    grid-template-columns: 1fr;
  }

  .panel-btns,
  .page-actions,
  .filter-actions,
  .empty-actions,
  .summary-cluster {
    width: 100%;
  }

  .btn-primary,
  .btn-secondary,
  .btn-sm,
  .btn-primary-lite,
  .btn-warning-lite {
    width: 100%;
    justify-content: center;
  }

  .ops-table {
    min-width: 760px;
  }
}
</style>
