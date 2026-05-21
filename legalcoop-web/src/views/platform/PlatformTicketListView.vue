<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { platformTicketApi, platformTenantApi } from '../../api/platform'

// Filters
const filterStatus = ref('')
const filterCategory = ref('')
const filterTenant = ref('')

// Data
const tickets = ref<any[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(true)
const error = ref('')

// Create form
const showCreate = ref(false)
const form = ref({ tenantId: '', title: '', category: 'ISSUE', content: '', priority: 'NORMAL', assigneeId: '' })
const creating = ref(false)
const createMsg = ref('')

// Detail drawer
const selectedTicket = ref<Record<string, any> | null>(null)
const detailLoading = ref(false)
const detailError = ref('')

// Update
const updateStatus = ref('')
const updateNote = ref('')
const updateAssignee = ref('')
const updating = ref(false)
const updateMsg = ref('')

// History
const history = ref<any[]>([])
const historyLoading = ref(false)
const historyError = ref('')
const quickNote = ref('')
const addingNote = ref(false)
const noteMsg = ref('')

// Tenants for dropdown
const tenants = ref<any[]>([])

async function fetchTickets() {
  loading.value = true; error.value = ''
  try {
    const params: any = { page: page.value, size: 20 }
    if (filterStatus.value) params.status = filterStatus.value
    if (filterCategory.value) params.category = filterCategory.value
    if (filterTenant.value) params.tenantId = filterTenant.value
    const data = await platformTicketApi.listTickets(params)
    tickets.value = data?.items || []
    total.value = data?.total || 0
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '工单列表加载失败' }
  finally { loading.value = false }
}

async function openDetail(ticketId: string) {
  detailLoading.value = true; selectedTicket.value = null; updateMsg.value = ''; detailError.value = ''
  try {
    selectedTicket.value = await platformTicketApi.getTicket(ticketId)
    updateStatus.value = ''
    updateNote.value = ''
    updateAssignee.value = selectedTicket.value?.assigneeId || ''
    fetchHistory(ticketId)
  } catch (e: unknown) { detailError.value = e instanceof Error ? e.message : '工单详情加载失败' }
  finally { detailLoading.value = false }
}

async function fetchHistory(ticketId: string) {
  historyLoading.value = true; historyError.value = ''
  try {
    const data = await platformTicketApi.listUpdates(ticketId)
    history.value = data?.items || []
  } catch (e: unknown) { historyError.value = e instanceof Error ? e.message : '跟进记录加载失败' }
  finally { historyLoading.value = false }
}

async function submitQuickNote() {
  if (!selectedTicket.value || !quickNote.value.trim()) return
  addingNote.value = true; noteMsg.value = ''
  try {
    await platformTicketApi.createUpdate(selectedTicket.value.ticketId, { note: quickNote.value })
    noteMsg.value = '\u5df2\u6dfb\u52a0'
    quickNote.value = ''
    openDetail(selectedTicket.value.ticketId)
    setTimeout(() => { noteMsg.value = '' }, 2000)
  } catch (e: unknown) { noteMsg.value = e instanceof Error ? e.message : '添加失败' }
  finally { addingNote.value = false }
}

async function submitCreate() {
  creating.value = true; createMsg.value = ''
  try {
    await platformTicketApi.createTicket(form.value)
    createMsg.value = '工单已创建'
    showCreate.value = false
    form.value = { tenantId: '', title: '', category: 'ISSUE', content: '', priority: 'NORMAL', assigneeId: '' }
    fetchTickets()
    setTimeout(() => { createMsg.value = '' }, 2000)
  } catch (e: unknown) {
    createMsg.value = (e as any)?.response?.data?.message || '创建失败'
  } finally { creating.value = false }
}

async function submitUpdate() {
  if (!selectedTicket.value) return
  updating.value = true; updateMsg.value = ''
  try {
    const body: Record<string, string> = {}
    if (updateStatus.value) body.status = updateStatus.value
    if (updateNote.value) body.latestNote = updateNote.value
    if (updateAssignee.value && updateAssignee.value !== selectedTicket.value.assigneeId) body.assigneeId = updateAssignee.value
    if (Object.keys(body).length === 0) { updateMsg.value = '无变更'; updating.value = false; return }
    await platformTicketApi.updateTicket(selectedTicket.value.ticketId, body)
    updateMsg.value = '已更新'
    openDetail(selectedTicket.value.ticketId)
    fetchTickets()
    setTimeout(() => { updateMsg.value = '' }, 2000)
  } catch (e: unknown) {
    updateMsg.value = (e as any)?.response?.data?.message || '更新失败'
  } finally { updating.value = false }
}

const statusColor = (s: string) => {
  if (s === 'OPEN') return '#f59e0b'
  if (s === 'IN_PROGRESS') return '#3b82f6'
  if (s === 'RESOLVED') return '#22c55e'
  if (s === 'CLOSED') return '#6b7280'
  return '#e2e4e9'
}

const priorityLabel = (p: string) => {
  if (p === 'HIGH') return '🔴'
  if (p === 'LOW') return '🟢'
  return '🟡'
}

const statusLabel = (s: string) => {
  const m: Record<string, string> = { OPEN: '待处理', IN_PROGRESS: '处理中', RESOLVED: '已解决', CLOSED: '已关闭' }
  return m[s] || s
}
const categoryLabel = (c: string) => {
  const m: Record<string, string> = { ONBOARDING: '新手引导', ISSUE: '问题', FOLLOW_UP: '跟进', ACCOUNT: '账户' }
  return m[c] || c
}
const priorityLabelText = (p: string) => {
  const m: Record<string, string> = { HIGH: '高', NORMAL: '中', LOW: '低' }
  return m[p] || p
}
const actionTypeLabel = (a: string) => {
  const m: Record<string, string> = { STATUS_CHANGED: '状态变更', ASSIGNEE_CHANGED: '分配变更', NOTE_ADDED: '添加备注' }
  return m[a] || a
}

// Available next statuses for current ticket
const nextStatuses = computed(() => {
  if (!selectedTicket.value) return []
  const cur = selectedTicket.value.status
  const map: Record<string, string[]> = {
    OPEN: ['IN_PROGRESS'],
    IN_PROGRESS: ['RESOLVED', 'OPEN'],
    RESOLVED: ['CLOSED'],
  }
  return map[cur] || []
})

const tenantLoadError = ref('')
async function loadTenants() {
  tenantLoadError.value = ''
  try {
    const d = await platformTenantApi.listTenants()
    tenants.value = d?.items || []
  } catch (e: unknown) {
    tenantLoadError.value = e instanceof Error ? e.message : '租户列表加载失败'
    tenants.value = []
  }
}
onMounted(() => {
  fetchTickets()
  loadTenants()
})
</script>

<template>
  <div class="platform-ticket-list">
    <div class="page-header">
      <h1>🎫 工单工作台</h1>
      <button @click="showCreate = true" class="btn-primary">+ 新建工单</button>
    </div>

    <span v-if="createMsg" class="global-msg ok">{{ createMsg }}</span>

    <!-- Filters -->
    <div class="filter-bar">
      <select v-model="filterStatus" @change="fetchTickets" class="filter-select">
        <option value="">全部状态</option>
        <option value="OPEN">待处理</option>
        <option value="IN_PROGRESS">处理中</option>
        <option value="RESOLVED">已解决</option>
        <option value="CLOSED">已关闭</option>
      </select>
      <select v-model="filterCategory" @change="fetchTickets" class="filter-select">
        <option value="">全部类型</option>
        <option value="ONBOARDING">新手引导</option>
        <option value="ISSUE">问题</option>
        <option value="FOLLOW_UP">跟进</option>
        <option value="ACCOUNT">账户</option>
      </select>
      <select v-model="filterTenant" @change="fetchTickets" class="filter-select">
        <option value="">全部租户</option>
        <option v-for="t in tenants" :key="t.tenantId" :value="t.tenantId">{{ t.tenantName }}</option>
      </select>
      <span v-if="tenantLoadError" class="tenant-load-error">
        租户列表加载失败 <button class="btn-retry-sm" @click="loadTenants">重试</button>
      </span>
    </div>

    <!-- Create Modal -->
    <div v-if="showCreate" class="modal-overlay" @click.self="showCreate = false">
      <div class="modal-box">
        <h3>新建工单</h3>
        <div class="form-grid">
          <label>租户
            <select v-model="form.tenantId" class="form-input">
              <option value="">—</option>
              <option v-for="t in tenants" :key="t.tenantId" :value="t.tenantId">{{ t.tenantName }}</option>
            </select>
          </label>
          <label>类型
            <select v-model="form.category" class="form-input">
              <option value="ONBOARDING">新手引导</option><option value="ISSUE">问题</option><option value="FOLLOW_UP">跟进</option><option value="ACCOUNT">账户</option>
            </select>
          </label>
          <label>优先级
            <select v-model="form.priority" class="form-input">
              <option value="LOW">低</option><option value="NORMAL">中</option><option value="HIGH">高</option>
            </select>
          </label>
          <label>分配给
            <select v-model="form.assigneeId" class="form-input">
              <option value="">未分配</option>
              <option value="P-ADMIN-001">平台管理员</option>
              <option value="P-SUPPORT-001">平台支持</option>
            </select>
          </label>
        </div>
        <label class="full-label">标题 <input v-model="form.title" class="form-input" placeholder="工单标题..." /></label>
        <label class="full-label">内容 <textarea v-model="form.content" class="form-input form-textarea" rows="3" placeholder="描述问题..."></textarea></label>
        <div class="modal-actions">
          <button @click="submitCreate" :disabled="creating || !form.title.trim()" class="btn-primary">{{ creating ? '...' : '创建' }}</button>
          <button @click="showCreate = false" class="btn-cancel">取消</button>
        </div>
      </div>
    </div>

    <!-- List -->
    <div v-if="loading" class="loading-state"><div class="spinner"></div></div>
    <div v-else-if="error" class="error-state"><span class="error-icon">⚠</span><p>{{ error }}</p><button class="btn-retry" @click="fetchTickets">重试</button></div>
    <div v-else-if="tickets.length === 0" class="empty-state">暂无工单</div>
    <table v-else class="ticket-table">
      <thead><tr>
        <th>工单</th><th>租户</th><th>类型</th><th>状态</th><th>优先级</th><th>分配</th><th>创建时间</th>
      </tr></thead>
      <tbody>
        <tr v-for="t in tickets" :key="t.ticketId" @click="openDetail(t.ticketId)" class="clickable">
          <td><span class="ticket-id">{{ t.ticketId }}</span><br/><span class="ticket-title">{{ t.title }}</span></td>
          <td>{{ t.tenantName || t.tenantId }}</td>
          <td><span class="cat-badge">{{ categoryLabel(t.category) }}</span></td>
          <td><span class="status-pill" :style="{ background: statusColor(t.status) + '22', color: statusColor(t.status) }">{{ statusLabel(t.status) }}</span></td>
          <td>{{ priorityLabel(t.priority) }} {{ priorityLabelText(t.priority) }}</td>
          <td>{{ t.assigneeName || '—' }}</td>
          <td>{{ t.createdAt?.substring(0, 16) }}</td>
        </tr>
      </tbody>
    </table>

    <!-- Detail Drawer -->
    <div v-if="selectedTicket || detailLoading || detailError" class="drawer-overlay" @click.self="selectedTicket = null; detailError = ''">
      <div class="drawer">
        <div v-if="detailLoading" class="loading-state"><div class="spinner"></div></div>
        <div v-else-if="detailError" class="error-state"><span class="error-icon">⚠</span><p>{{ detailError }}</p><button class="btn-close" @click="detailError = ''">关闭</button></div>
        <template v-else-if="selectedTicket">
          <div class="drawer-header">
            <h3>{{ selectedTicket.ticketId }}</h3>
            <button @click="selectedTicket = null" class="btn-close">✕</button>
          </div>
          <div class="drawer-body">
            <dl class="detail-dl">
              <dt>标题</dt><dd>{{ selectedTicket.title }}</dd>
              <dt>租户</dt><dd>{{ selectedTicket.tenantName || selectedTicket.tenantId }}</dd>
              <dt>类型</dt><dd>{{ categoryLabel(selectedTicket.category) }}</dd>
              <dt>优先级</dt><dd>{{ priorityLabel(selectedTicket.priority) }} {{ priorityLabelText(selectedTicket.priority) }}</dd>
              <dt>状态</dt><dd><span class="status-pill" :style="{ background: statusColor(selectedTicket.status) + '22', color: statusColor(selectedTicket.status) }">{{ statusLabel(selectedTicket.status) }}</span></dd>
              <dt>分配给</dt><dd>{{ selectedTicket.assigneeName || '—' }}</dd>
              <dt>创建人</dt><dd>{{ selectedTicket.createdBy }}</dd>
              <dt>创建时间</dt><dd>{{ selectedTicket.createdAt?.substring(0, 19) }}</dd>
              <dt>更新时间</dt><dd>{{ selectedTicket.updatedAt?.substring(0, 19) }}</dd>
            </dl>
            <div class="content-box">
              <h4>内容</h4>
              <p>{{ selectedTicket.content || '—' }}</p>
            </div>
            <div v-if="selectedTicket.latestNote" class="note-box">
              <h4>最新备注</h4>
              <p>{{ selectedTicket.latestNote }}</p>
            </div>

            <!-- Update Form -->
            <div v-if="nextStatuses.length > 0 || selectedTicket.status !== 'CLOSED'" class="update-section">
              <h4>更新工单</h4>
              <div class="update-row">
                <label v-if="nextStatuses.length">状态
                  <select v-model="updateStatus" class="form-input">
                    <option value="">不变</option>
                    <option v-for="s in nextStatuses" :key="s" :value="s">→ {{ statusLabel(s) }}</option>
                  </select>
                </label>
                <label>分配给
                  <select v-model="updateAssignee" class="form-input">
                    <option value="">未分配</option>
                    <option value="P-ADMIN-001">平台管理员</option>
                    <option value="P-SUPPORT-001">平台支持</option>
                  </select>
                </label>
              </div>
              <label class="full-label">备注 <input v-model="updateNote" class="form-input" placeholder="添加备注..." /></label>
              <div class="update-actions">
                <button @click="submitUpdate" :disabled="updating" class="btn-primary">{{ updating ? '...' : '提交更新' }}</button>
                <span v-if="updateMsg" :class="['global-msg', updateMsg.includes('失败') ? 'err' : 'ok']">{{ updateMsg }}</span>
              </div>
            </div>

            <!-- Update History Timeline -->
            <div class="history-section">
              <h4>📝 跟进历史</h4>
              <div v-if="historyLoading" class="mini-loading"><div class="spinner-sm"></div></div>
              <div v-else-if="historyError" class="section-error">{{ historyError }}</div>
              <div v-else-if="history.length === 0" class="history-empty">暂无跟进记录</div>
              <div v-else class="history-timeline">
                <div v-for="h in history" :key="h.updateId" class="history-item">
                  <div class="hi-header">
                    <span class="hi-type" :class="h.actionType?.toLowerCase()">{{ actionTypeLabel(h.actionType) }}</span>
                    <span class="hi-operator">{{ h.operatorId }}</span>
                    <span class="hi-time">{{ h.createdAt?.substring(0, 19) }}</span>
                  </div>
                  <p v-if="h.actionType === 'STATUS_CHANGED'" class="hi-detail">
                    {{ statusLabel(h.previousStatus) }} → {{ statusLabel(h.currentStatus) }}
                  </p>
                  <p v-if="h.actionType === 'ASSIGNEE_CHANGED'" class="hi-detail">
                    {{ h.previousAssigneeId || '未分配' }} → {{ h.currentAssigneeId || '未分配' }}
                  </p>
                  <p v-if="h.note" class="hi-note">{{ h.note }}</p>
                </div>
              </div>
              <!-- Quick note -->
              <div class="quick-note">
                <input v-model="quickNote" class="form-input" placeholder="追加跟进备注..." @keyup.enter="submitQuickNote" />
                <button @click="submitQuickNote" :disabled="addingNote || !quickNote.trim()" class="btn-primary btn-sm">
                  {{ addingNote ? '...' : '追加' }}
                </button>
                <span v-if="noteMsg" class="global-msg ok">{{ noteMsg }}</span>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.platform-ticket-list { max-width: 1200px; margin: 0 auto; }
.page-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; }
.page-header h1 { font-size: 18px; font-weight: 600; color: #111111; margin: 0; }
.btn-primary { background: #0064c8; color: #ffffff; border: 1px solid #0064c8; border-radius: 2px; padding: 6px 16px; font-size: 12px; cursor: pointer; transition: all 0.2s; }
.btn-primary:hover { background: #004ea1; border-color: #004ea1; }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-cancel { background: #ffffff; color: #333333; border: 1px solid #dcdfe6; border-radius: 2px; padding: 6px 16px; cursor: pointer; font-size: 12px; transition: all 0.2s; }
.btn-cancel:hover { color: #0064c8; border-color: #0064c8; }
.btn-close { background: transparent; color: #888888; border: none; font-size: 18px; cursor: pointer; transition: color 0.15s; }
.btn-close:hover { color: #333333; }
.filter-bar { display: flex; gap: 12px; margin-bottom: 16px; }
.filter-select { background: #ffffff; color: #333333; border: 1px solid #dcdfe6; border-radius: 2px; padding: 6px 12px; font-size: 12px; transition: border-color 0.2s; width: 140px; }
.filter-select:focus { border-color: #0064c8; outline: none; }
.global-msg { font-size: 12px; padding: 6px 14px; border-radius: 2px; margin-left: 12px; }
.global-msg.ok { color: #00a700; background: #f6ffed; border: 1px solid #b7eb8f; }
.global-msg.err { color: #d93026; background: #fff1f0; border: 1px solid #ffa39e; }

/* Table */
.ticket-table { width: 100%; border-collapse: collapse; border: 1px solid #ebeef5; border-bottom: none; }
.ticket-table th { text-align: left; font-size: 12px; color: #73777a; font-weight: 500; padding: 10px 16px; background: #f5f7fa; border-bottom: 1px solid #ebeef5; }
.ticket-table td { padding: 10px 16px; color: #333333; font-size: 12px; border-bottom: 1px solid #ebeef5; background: #ffffff; }
.ticket-table tr.clickable { cursor: pointer; transition: background 0.15s; }
.ticket-table tr.clickable:hover { background: #f5f7fa; }
.ticket-id { font-size: 12px; color: #888888; font-family: monospace; }
.ticket-title { font-weight: 500; color: #111111; }
.cat-badge { padding: 2px 6px; border-radius: 2px; font-size: 12px; background: #f0f6ff; color: #0064c8; border: 1px solid #b3d8ff; }
.status-pill { padding: 2px 6px; border-radius: 2px; font-size: 12px; border: 1px solid currentColor; }

/* Modal */
.modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.4); z-index: 100; display: flex; align-items: center; justify-content: center; }
.modal-box { background: #ffffff; border: 1px solid #dcdfe6; border-radius: 4px; padding: 24px; width: 560px; max-height: 80vh; overflow-y: auto; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
.modal-box h3 { font-size: 16px; font-weight: 600; margin: 0 0 20px 0; color: #111111; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; }
.form-grid label, .full-label { font-size: 12px; color: #666666; display: flex; flex-direction: column; gap: 6px; margin-bottom: 12px; }
.form-input { background: #ffffff; color: #333333; border: 1px solid #dcdfe6; border-radius: 2px; padding: 6px 12px; font-size: 13px; transition: border-color 0.2s; }
.form-input:focus { border-color: #0064c8; outline: none; }
.form-textarea { resize: vertical; }
.modal-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 24px; }

/* Drawer (Aliyun style slider) */
.drawer-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.4); z-index: 100; display: flex; justify-content: flex-end; }
.drawer { width: 560px; background: #ffffff; border-left: 1px solid #dcdfe6; padding: 24px; overflow-y: auto; height: 100%; box-shadow: -4px 0 12px rgba(0,0,0,0.05); }
.drawer-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 1px solid #f5f7fa; }
.drawer-header h3 { font-size: 18px; font-weight: 600; color: #111111; font-family: monospace; margin: 0; }
.detail-dl { display: grid; grid-template-columns: 80px 1fr; gap: 12px; font-size: 13px; margin-bottom: 24px; }
.detail-dl dt { color: #666666; }
.detail-dl dd { color: #111111; margin: 0; }
.content-box, .note-box { background: #fafafa; border: 1px solid #ebeef5; border-radius: 2px; padding: 16px; margin-bottom: 16px; }
.content-box h4, .note-box h4 { font-size: 13px; color: #111111; font-weight: 600; margin: 0 0 12px 0; }
.content-box p, .note-box p { font-size: 13px; color: #333333; line-height: 1.6; white-space: pre-wrap; margin: 0; }
.update-section { margin-top: 24px; border-top: 1px solid #ebeef5; padding-top: 24px; }
.update-section h4 { font-size: 14px; font-weight: 600; color: #111111; margin: 0 0 16px 0; }
.update-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; }
.update-row label { font-size: 12px; color: #666666; display: flex; flex-direction: column; gap: 6px; }
.update-actions { display: flex; gap: 8px; align-items: center; margin-top: 16px; }

/* Loading / Empty */
.loading-state, .empty-state { text-align: center; padding: 60px; color: #888888; font-size: 13px; }
.error-state { text-align: center; padding: 40px; color: #d93026; font-size: 13px; }
.error-state .error-icon { font-size: 24px; display: block; margin-bottom: 8px; }
.error-state .btn-retry { margin-top: 12px; border: 1px solid #dcdfe6; border-radius: 2px; padding: 4px 12px; cursor: pointer; background: #ffffff; }
.section-error { color: #d93026; font-size: 12px; padding: 8px 0; }
.tenant-load-error { color: #d93026; font-size: 12px; margin-left: 8px; }
.btn-retry-sm { border: 1px solid #dcdfe6; border-radius: 2px; padding: 2px 8px; cursor: pointer; background: #fff; font-size: 11px; margin-left: 4px; }
.btn-retry-sm:hover { background: #f5f7fa; }
.spinner { width: 24px; height: 24px; border: 2px solid #ebeef5; border-top-color: #0064c8; border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto; }
@keyframes spin { to { transform: rotate(360deg); } }

/* History */
.history-section { margin-top: 24px; border-top: 1px solid #ebeef5; padding-top: 24px; }
.history-section h4 { font-size: 14px; font-weight: 600; color: #111111; margin: 0 0 16px 0; }
.history-empty { font-size: 12px; color: #888888; }
.history-timeline { max-height: 300px; overflow-y: auto; margin-bottom: 16px; }
.history-item { padding: 0 0 16px 16px; border-left: 2px solid #ebeef5; margin-left: 6px; position: relative; }
.history-item::before { content: ""; position: absolute; left: -5px; top: 2px; width: 8px; height: 8px; border-radius: 50%; background: #ffffff; border: 2px solid #dcdfe6; }
.hi-header { display: flex; gap: 8px; align-items: center; font-size: 12px; margin-bottom: 6px; }
.hi-type { padding: 2px 6px; border-radius: 2px; font-size: 12px; border: 1px solid currentColor; }
.hi-type.status_changed { color: #0064c8; background: #e6f0fa; border-color: #b3d8ff; }
.hi-type.assignee_changed { color: #a855f7; background: #f3e8ff; border-color: #d8b4fe; }
.hi-type.note_added { color: #00a700; background: #f6ffed; border-color: #b7eb8f; }
.hi-operator { color: #111111; font-weight: 500; }
.hi-time { color: #888888; margin-left: auto; }
.hi-detail { font-size: 13px; color: #333333; margin: 0; }
.hi-note { font-size: 13px; color: #666666; margin: 4px 0 0 0; background: #fafafa; padding: 8px; border-radius: 2px; border: 1px solid #ebeef5; }
.quick-note { display: flex; gap: 8px; align-items: center; margin-top: 12px; }
.btn-sm { padding: 4px 12px; font-size: 12px; }
.mini-loading { text-align: center; padding: 16px; }
.spinner-sm { width: 14px; height: 14px; border: 2px solid #ebeef5; border-top-color: #0064c8; border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto; }
</style>
