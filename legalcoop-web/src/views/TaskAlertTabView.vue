<script setup lang="ts">
/**
 * TaskAlertTabView — 全面重设计
 * 阶段驱动 + 模板自动生成 + 手动增删改 + 甘特图 + 预警 + 任务详情抽屉
 */
import { ref, onMounted, watch, computed } from 'vue'
import { taskApi, alertApi, type TaskListItem, type AlertItem } from '../api/tasks'
import { dictApi } from '../api/dictionary'
import { userApi, type UserListItem } from '../api/users'
import { extractApiError } from '../composables/useApiError'
import '../styles/workbench-ledger.css'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import {
  TASK_FLOW_STATUS_META, TASK_TYPE_META, TASK_PRIORITY_META,
  type TaskFlowStatus, type TaskType, type TaskPriority,
} from '../types/workflow'
import type { CaseStatusDictItem, StageTaskTemplateDictItem } from '../types/dictionary'

const props = defineProps<{ caseId: string }>()

// ── Core state ──
const tasks = ref<TaskListItem[]>([])
const alerts = ref<AlertItem[]>([])
const teamMembers = ref<UserListItem[]>([])
const stageTemplates = ref<StageTaskTemplateDictItem[]>([])
const caseStages = ref<CaseStatusDictItem[]>([])
const loading = ref(false)
const error = ref('')
const activeView = ref<'tasks' | 'gantt' | 'alerts'>('tasks')
const selectedStage = ref('')  // '' = all stages
const kpiFilter = ref('')  // '' = none, 'active' | 'done' | 'overdue' | 'review'

// ── Task detail drawer ──
const drawerTask = ref<TaskListItem | null>(null)
const drawerOpen = ref(false)

// ── Create task ──
const showCreate = ref(false)
const creating = ref(false)
const createForm = ref({
  title: '', taskType: 'CASE_EXECUTION' as string, priority: 'NORMAL' as string,
  assigneeId: '', dueAt: '', note: '', needsReview: false, reviewerId: '',
})

// ── Create alert ──
const showAlertForm = ref(false)
const alertForm = ref({ title: '', alertType: 'custom', severity: 'MEDIUM', message: '' })

// ── Alert types ──
const alertTypes = [
  { value: 'deadline_approaching', label: '⏳ 期限临近' },
  { value: 'deadline_overdue', label: '🔴 期限超过' },
  { value: 'exec_period_expire', label: '⚠️ 执行期限临近' },
  { value: 'case_idle', label: '💤 案件停滞' },
  { value: 'fund_pending', label: '💳 案款待确认' },
  { value: 'fund_overdue', label: '📉 回款异常' },
  { value: 'clue_expire', label: '📍 线索时效' },
  { value: 'doc_missing', label: '📁 文件缺失' },
  { value: 'stage_review', label: '🔎 阶段审查' },
  { value: 'client_report', label: '📋 需客户汇报' },
  { value: 'custom', label: '📌 自定义提醒' },
]
const alertTypeLabels: Record<string, string> = Object.fromEntries(alertTypes.map(t => [t.value, t.label]))

const severityMap: Record<string, { label: string; color: string }> = {
  HIGH: { label: '严重', color: 'var(--tertiary_container, #c51d13)' },
  MEDIUM: { label: '警告', color: 'var(--primary-container, #1b4dff)' },
  LOW: { label: '提示', color: 'var(--on_secondary_container, #586579)' },
}

const LEGACY_TASK_TYPE_META: Record<string, { label: string; icon: string }> = {
  REVIEW: { label: '审核事项', icon: '🔎' },
  PREPARE: { label: '准备事项', icon: '🧾' },
  FOLLOW_UP: { label: '跟进事项', icon: '📌' },
  COURT_ACTION: { label: '法院动作', icon: '🏛️' },
  SUBMISSION: { label: '提交事项', icon: '📤' },
  STRATEGY: { label: '策略事项', icon: '🧭' },
  RISK_CONTROL: { label: '风险控制', icon: '🛡️' },
  COMMUNICATION: { label: '沟通事项', icon: '💬' },
}

// ── Computed ──
const taskTypeEntries = computed(() =>
  Object.entries(TASK_TYPE_META) as [TaskType, (typeof TASK_TYPE_META)[TaskType]][]
)
const priorityEntries = computed(() =>
  Object.entries(TASK_PRIORITY_META) as [TaskPriority, (typeof TASK_PRIORITY_META)[TaskPriority]][]
)

// Stages from dict → sorted by MAIN_STATUS
const sortedStages = computed(() => {
  return [...caseStages.value]
    .filter(s => s.dictType === 'MAIN_STATUS')
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
})

// Group tasks by stageCode (cast to any; field may be absent in older data)
const tasksByStage = computed(() => {
  const map = new Map<string, TaskListItem[]>()
  map.set('_unassigned', [])
  for (const stage of sortedStages.value) {
    map.set(stage.code, [])
  }
  for (const t of tasks.value) {
    const sc = (t as any).stageCode || '_unassigned'
    if (!map.has(sc)) map.set(sc, [])
    map.get(sc)!.push(t)
  }
  return map
})

// Filtered tasks (by selected stage + KPI filter)
const filteredTasks = computed(() => {
  let list = tasks.value
  if (selectedStage.value) {
    list = tasksByStage.value.get(selectedStage.value) || []
  }
  if (kpiFilter.value === 'active') return list.filter(t => isInProgressStatus(t.status))
  if (kpiFilter.value === 'done') return list.filter(t => t.status === 'DONE' || t.status === 'COMPLETED')
  if (kpiFilter.value === 'overdue') return list.filter(t => isOverdue(t))
  if (kpiFilter.value === 'review') return list.filter(t => ['SUBMITTED', 'REVIEW', 'PENDING_REVIEW'].includes(t.status))
  return list
})

// KPI numbers
const kpiTotal = computed(() => tasks.value.length)
const kpiActive = computed(() => tasks.value.filter(t => isInProgressStatus(t.status)).length)
const kpiDone = computed(() => tasks.value.filter(t => t.status === 'DONE' || t.status === 'COMPLETED').length)
const kpiOverdue = computed(() => tasks.value.filter(t => isOverdue(t)).length)
const kpiPendingReview = computed(() => tasks.value.filter(t => ['SUBMITTED', 'REVIEW', 'PENDING_REVIEW'].includes(t.status)).length)
const activeAlerts = computed(() => alerts.value.filter(a => a.status === 'ACTIVE').length)

const dashboardMetrics = computed(() => [
  {
    key: 'all',
    label: '总任务',
    value: String(kpiTotal.value),
    note: activeView.value === 'tasks' && kpiFilter.value === '' ? '当前查看全部任务' : '切换到全部任务',
    clickable: true,
    active: activeView.value === 'tasks' && kpiFilter.value === '',
  },
  {
    key: 'active',
    label: '进行中',
    value: String(kpiActive.value),
    note: kpiActive.value ? '含待接收与处理中任务' : '当前无进行中任务',
    clickable: true,
    active: activeView.value === 'tasks' && kpiFilter.value === 'active',
    tone: kpiActive.value ? 'info' : undefined,
  },
  {
    key: 'done',
    label: '已完成',
    value: String(kpiDone.value),
    note: kpiDone.value ? '已闭环的任务事项' : '当前无已完成任务',
    clickable: true,
    active: activeView.value === 'tasks' && kpiFilter.value === 'done',
    tone: kpiDone.value ? 'success' : undefined,
  },
  {
    key: 'overdue',
    label: '已逾期',
    value: String(kpiOverdue.value),
    note: kpiOverdue.value ? '需立即推进处理' : '当前无逾期任务',
    clickable: true,
    active: activeView.value === 'tasks' && kpiFilter.value === 'overdue',
    tone: kpiOverdue.value ? 'danger' : undefined,
  },
  {
    key: 'review',
    label: '待审批',
    value: String(kpiPendingReview.value),
    note: kpiPendingReview.value ? '等待审核或审批通过' : '当前无待审批任务',
    clickable: true,
    active: activeView.value === 'tasks' && kpiFilter.value === 'review',
    tone: kpiPendingReview.value ? 'warning' : undefined,
  },
  {
    key: 'alerts',
    label: '活动预警',
    value: String(activeAlerts.value),
    note: activeAlerts.value ? '存在活动预警需处置' : '当前无活动预警',
    clickable: true,
    active: activeView.value === 'alerts',
    tone: activeAlerts.value ? 'danger' : undefined,
  },
])

function handleMetricClick(metricKey: string) {
  if (metricKey === 'alerts') {
    activeView.value = 'alerts'
    kpiFilter.value = ''
    return
  }
  activeView.value = 'tasks'
  kpiFilter.value = metricKey === 'all' ? '' : metricKey
}

// ── Helpers ──
function isInProgressStatus(status: string) {
  return ['IN_PROGRESS', 'WORKING', 'STARTED', 'ACTIVE', 'PROCESSING'].includes(status)
}
function isTerminal(status: string) {
  return ['DONE', 'COMPLETED', 'CANCELLED', 'CLOSED'].includes(status)
}
function isOverdue(t: TaskListItem) {
  return !!t.dueAt && new Date(t.dueAt) < new Date() && !isTerminal(t.status)
}
function getStatusMeta(status: string) {
  const meta = TASK_FLOW_STATUS_META[status as TaskFlowStatus]
  if (meta) return meta
  const fallbacks: Record<string, { label: string; color: string; icon: string; terminal: boolean }> = {
    PENDING: { label: '未指派', color: '#94a3b8', icon: '⚪', terminal: false },
    ASSIGNED: { label: '待接收', color: '#f59e0b', icon: '📨', terminal: false },
    WORKING: { label: '进行中', color: '#2563eb', icon: '🔄', terminal: false },
    SUBMITTED: { label: '已提交', color: '#0ea5e9', icon: '📤', terminal: false },
    REVIEW: { label: '审核中', color: '#7c3aed', icon: '👁️', terminal: false },
    DONE: { label: '已完成', color: '#16a34a', icon: '✅', terminal: true },
    REJECTED: { label: '已退回', color: '#dc2626', icon: '↩️', terminal: false },
    IN_PROGRESS: { label: '进行中', color: '#2563eb', icon: '🔄', terminal: false },
    COMPLETED: { label: '已完成', color: '#16a34a', icon: '✅', terminal: true },
    CANCELLED: { label: '已取消', color: '#9ca3af', icon: '🚫', terminal: true },
    CLOSED: { label: '已关闭', color: '#6b7280', icon: '🔒', terminal: true },
  }
  return fallbacks[status] || { label: status, color: '#6b7280', icon: '📌', terminal: false }
}
function getPriorityMeta(p: string) {
  const meta = TASK_PRIORITY_META[p as TaskPriority]
  if (meta) return meta
  return { label: p, color: '#6b7280', weight: 25 }
}
function getTaskTypeLabel(tt: string) {
  const meta = TASK_TYPE_META[tt as TaskType]
  if (meta) return `${meta.icon} ${meta.label}`
  const legacy = LEGACY_TASK_TYPE_META[String(tt || '').trim().toUpperCase()]
  return legacy ? `${legacy.icon} ${legacy.label}` : tt
}
function getStageName(code: string) {
  if (code === '_unassigned' || !code) return '未分配阶段'
  const stage = caseStages.value.find(s => s.code === code)
  return stage?.name || code
}
function getAssigneeName(userId: string) {
  return teamMembers.value.find(u => u.userId === userId)?.displayName || userId || '未指派'
}
function formatDate(d: string | null) {
  return d ? d.substring(0, 10) : '-'
}
function daysUntilDue(d: string | null) {
  if (!d) return null
  return Math.ceil((new Date(d).getTime() - Date.now()) / 86400000)
}

// ── Gantt helpers ──
const ganttRange = computed(() => {
  const active = tasks.value.filter(t => t.startedAt || t.assignedAt || t.createdAt)
  if (!active.length) return { start: new Date(), days: 14 }
  let minDate = Infinity, maxDate = -Infinity
  active.forEach(t => {
    const s = new Date(t.startedAt || t.assignedAt || t.createdAt).getTime()
    const e = t.completedAt ? new Date(t.completedAt).getTime() : (t.dueAt ? new Date(t.dueAt).getTime() : Date.now())
    if (s < minDate) minDate = s
    if (e > maxDate) maxDate = e
  })
  const start = new Date(minDate - 86400000)
  const days = Math.max(14, Math.ceil((maxDate - minDate) / 86400000) + 4)
  return { start, days }
})

function ganttBarStyle(t: TaskListItem) {
  const { start, days } = ganttRange.value
  const totalMs = days * 86400000
  const taskStart = new Date(t.startedAt || t.assignedAt || t.createdAt).getTime()
  const taskEnd = t.completedAt ? new Date(t.completedAt).getTime() : (t.dueAt ? new Date(t.dueAt).getTime() : Date.now())
  const left = Math.max(0, (taskStart - start.getTime()) / totalMs * 100)
  const width = Math.max(2, (taskEnd - taskStart) / totalMs * 100)
  const sm = getStatusMeta(t.status)
  return { left: left + '%', width: Math.min(width, 100 - left) + '%', background: sm.color }
}
function ganttDateLabel(dayIndex: number): string {
  const d = new Date(ganttRange.value.start.getTime() + dayIndex * 86400000)
  return `${d.getMonth() + 1}/${d.getDate()}`
}

function calcDuration(start: string | null, end: string | null): string {
  if (!start) return '-'
  const s = new Date(start).getTime(), e = end ? new Date(end).getTime() : Date.now()
  const h = Math.floor((e - s) / 3600000)
  if (h < 24) return h + '小时'
  return Math.floor(h / 24) + '天' + (h % 24) + '小时'
}

// ── API calls ──
async function fetchAll() {
  loading.value = true; error.value = ''
  try {
    const [t, a] = await Promise.all([taskApi.list(props.caseId), alertApi.list(props.caseId)])
    tasks.value = t; alerts.value = a
  } catch (e: unknown) { const info = extractApiError(e); error.value = info.message }
  finally { loading.value = false }
}

async function loadTeam() {
  try { const page = await userApi.listUsers({ pageSize: 50 }); teamMembers.value = page.items || page as any } catch {}
}

async function loadDicts() {
  try {
    const [stages, templates] = await Promise.all([
      dictApi.listCaseStatusDict(),
      dictApi.listStageTaskTemplates(),
    ])
    caseStages.value = stages
    stageTemplates.value = templates
  } catch {}
}

async function handleCreate() {
  creating.value = true
  try {
    const member = teamMembers.value.find(u => u.userId === createForm.value.assigneeId)
    const reviewer = teamMembers.value.find(u => u.userId === createForm.value.reviewerId)
    await taskApi.create(props.caseId, {
      title: createForm.value.title, taskType: createForm.value.taskType, priority: createForm.value.priority,
      assigneeId: createForm.value.assigneeId || undefined, assigneeName: member?.displayName || undefined,
      dueAt: createForm.value.dueAt || undefined, note: createForm.value.note || undefined,
      needsReview: createForm.value.needsReview,
      reviewerId: createForm.value.needsReview ? (createForm.value.reviewerId || undefined) : undefined,
      reviewerName: createForm.value.needsReview ? (reviewer?.displayName || undefined) : undefined,
      stageCode: selectedStage.value || undefined,
    } as any)
    showCreate.value = false
    createForm.value = { title: '', taskType: 'CASE_EXECUTION', priority: 'NORMAL', assigneeId: '', dueAt: '', note: '', needsReview: false, reviewerId: '' }
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '创建失败' }
  finally { creating.value = false }
}

async function handleCreateAlert() {
  creating.value = true
  try {
    await alertApi.create(props.caseId, {
      title: alertForm.value.title, alertType: alertForm.value.alertType,
      severity: alertForm.value.severity, message: alertForm.value.message || undefined,
    })
    showAlertForm.value = false
    alertForm.value = { title: '', alertType: 'custom', severity: 'MEDIUM', message: '' }
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '创建失败' }
  finally { creating.value = false }
}

async function updateStatus(taskId: string, status: string, extras?: Record<string, unknown>) {
  try { await taskApi.update(props.caseId, taskId, { status, ...extras }); await fetchAll() }
  catch (e: unknown) { error.value = e instanceof Error ? e.message : '更新失败' }
}

async function dismissAlert(alertId: string) {
  try { await alertApi.dismiss(props.caseId, alertId); await fetchAll() }
  catch (e: unknown) { error.value = e instanceof Error ? e.message : '操作失败' }
}

// ── Drawer ──
function openDrawer(t: TaskListItem) {
  drawerTask.value = { ...t }
  drawerOpen.value = true
}
function closeDrawer() {
  drawerOpen.value = false
  drawerTask.value = null
}

// ── Template generation ──
async function generateFromTemplate(stageCode: string) {
  const tpls = stageTemplates.value.filter(t => t.mainStatusCode === stageCode && t.enabled)
  if (!tpls.length) { error.value = '该阶段暂无模板配置'; return }
  creating.value = true
  try {
    for (const tpl of tpls) {
      await taskApi.create(props.caseId, {
        title: tpl.taskName,
        taskType: tpl.taskType || 'CASE_EXECUTION',
        priority: tpl.requiredFlag ? 'HIGH' : 'NORMAL',
        dueAt: tpl.defaultDueDays ? new Date(Date.now() + tpl.defaultDueDays * 86400000).toISOString() : undefined,
        note: `从模板生成 [${stageCode}/${tpl.taskCode}]`,
        stageCode: stageCode,
        source: 'TEMPLATE',
      } as any)
    }
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '模板生成失败' }
  finally { creating.value = false }
}

watch(() => props.caseId, fetchAll)
onMounted(() => { fetchAll(); loadTeam(); loadDicts() })
</script>

<template>
  <div class="task-alert-tab theme-ops-density theme-workbench-ledger">
    <div v-if="error" class="error-banner" @click="error = ''">{{ error }} <span class="dismiss-x">✕</span></div>

    <WorkbenchDashboardStrip :metrics="dashboardMetrics" @metric-click="handleMetricClick" />

    <!-- ═══ View Switcher ═══ -->
    <div class="view-switcher">
      <button :class="{ active: activeView === 'tasks' }" @click="activeView = 'tasks'">📋 任务列表</button>
      <button :class="{ active: activeView === 'gantt' }" @click="activeView = 'gantt'">📊 甘特图</button>
      <button :class="{ active: activeView === 'alerts' }" @click="activeView = 'alerts'">
        🔔 预警 <span v-if="activeAlerts" class="badge-count">{{ activeAlerts }}</span>
      </button>
      <div class="view-actions">
        <WorkbenchActionButton variant="primary" @click="showCreate = !showCreate">{{ showCreate ? '取消' : '+ 新建任务' }}</WorkbenchActionButton>
      </div>
    </div>

    <div v-if="loading" class="loading-state">加载中...</div>
    <template v-else>
      <!-- ═══════════ TASKS VIEW ═══════════ -->
      <div v-if="activeView === 'tasks'" class="tasks-view">
        <div class="tasks-layout">
          <!-- Left: Stage nav -->
          <div class="stage-nav">
            <div class="stage-nav-title">案件阶段</div>
            <div class="stage-item" :class="{ active: selectedStage === '' }" @click="selectedStage = ''">
              <span class="stage-dot" style="background: var(--primary)"></span>
              <span class="stage-name">全部</span>
              <span class="stage-count">{{ tasks.length }}</span>
            </div>
            <div v-for="stage in sortedStages" :key="stage.code"
              class="stage-item" :class="{ active: selectedStage === stage.code }"
              @click="selectedStage = stage.code">
              <span class="stage-dot" :style="{ background: selectedStage === stage.code ? 'var(--primary)' : 'var(--on_secondary_container, #586579)' }"></span>
              <span class="stage-name">{{ stage.name }}</span>
              <span class="stage-count">{{ (tasksByStage.get(stage.code) || []).length }}</span>
            </div>
            <div v-if="selectedStage && selectedStage !== '_unassigned'" class="stage-actions">
              <button class="btn-tpl" @click="generateFromTemplate(selectedStage)" :disabled="creating">
                ⚙ 从模板生成
              </button>
            </div>
          </div>

          <!-- Right: Task list -->
          <div class="task-panel">
            <!-- Create form -->
            <div v-if="showCreate" class="create-form">
              <div class="form-title">新建任务</div>
              <div class="form-row"><label>标题 *</label><input v-model="createForm.title" placeholder="例如：联系法院执行局" /></div>
              <div class="form-grid-3">
                <div class="form-row"><label>类型</label>
                  <select v-model="createForm.taskType">
                    <option v-for="[k, v] in taskTypeEntries" :key="k" :value="k">{{ v.icon }} {{ v.label }}</option>
                  </select>
                </div>
                <div class="form-row"><label>优先级</label>
                  <select v-model="createForm.priority">
                    <option v-for="[k, v] in priorityEntries" :key="k" :value="k">{{ v.label }} (权重 {{ v.weight }})</option>
                  </select>
                </div>
                <div class="form-row"><label>截止日期</label><input type="date" v-model="createForm.dueAt" /></div>
              </div>
              <div class="form-grid-2">
                <div class="form-row"><label>指派给</label>
                  <select v-model="createForm.assigneeId">
                    <option value="">暂不指派</option>
                    <option v-for="u in teamMembers.filter(u => u.status === 'ACTIVE')" :key="u.userId" :value="u.userId">{{ u.displayName }}</option>
                  </select>
                </div>
                <div class="form-row"><label>审核人</label>
                  <select v-model="createForm.reviewerId">
                    <option value="">无需审核</option>
                    <option v-for="u in teamMembers.filter(u => u.status === 'ACTIVE')" :key="u.userId" :value="u.userId">{{ u.displayName }}</option>
                  </select>
                </div>
              </div>
              <div class="form-row"><label>备注</label><textarea v-model="createForm.note" rows="2" placeholder="任务说明"></textarea></div>
              <div class="form-actions">
                <button class="btn-secondary" @click="showCreate = false">取消</button>
                <button class="btn-primary" :disabled="creating || !createForm.title.trim()" @click="handleCreate">{{ creating ? '创建中...' : '创建任务' }}</button>
              </div>
            </div>

            <!-- Stage section header (when filtered) -->
            <div v-if="selectedStage && selectedStage !== '_unassigned'" class="section-header">
              <span class="section-title">{{ getStageName(selectedStage) }}</span>
              <span class="section-count">{{ filteredTasks.length }} 个任务</span>
            </div>

            <!-- Task cards -->
            <div v-if="filteredTasks.length" class="task-list">
              <div v-for="t in filteredTasks" :key="t.taskId"
                class="task-card" :class="{ overdue: isOverdue(t), done: isTerminal(t.status) }"
                @click="openDrawer(t)">
                <div class="task-top">
                  <span class="priority-dot" :style="{ background: getPriorityMeta(t.priority).color }"></span>
                  <span class="type-badge">{{ getTaskTypeLabel(t.taskType) }}</span>
                  <span class="task-title">{{ t.title }}</span>
                  <span class="status-tag" :style="{ color: getStatusMeta(t.status).color }">
                    {{ getStatusMeta(t.status).icon }} {{ getStatusMeta(t.status).label }}
                  </span>
                </div>
                <div class="task-meta">
                  <span class="meta-chip" v-if="t.assigneeName || t.assigneeId">👤 {{ t.assigneeName || getAssigneeName(t.assigneeId) }}</span>
                  <span class="meta-chip" v-if="t.dueAt" :class="{ 'due-warn': isOverdue(t) }">
                    📅 {{ formatDate(t.dueAt) }}
                    <template v-if="!isTerminal(t.status)">
                      <span v-if="daysUntilDue(t.dueAt)! < 0" class="overdue-badge">超期{{ Math.abs(daysUntilDue(t.dueAt)!) }}天</span>
                      <span v-else-if="daysUntilDue(t.dueAt)! <= 2" class="soon-badge">{{ daysUntilDue(t.dueAt) }}天后</span>
                    </template>
                  </span>
                  <span class="meta-chip" v-if="t.needsReview">🔍 需审核</span>
                  <span class="meta-chip" v-if="t.note" :title="t.note">💬 {{ t.note?.substring(0, 30) }}{{ (t.note?.length || 0) > 30 ? '...' : '' }}</span>
                </div>
                <div class="task-actions" @click.stop>
                  <template v-if="t.status === 'ASSIGNED' || t.status === 'PENDING_ACCEPT'">
                    <button class="btn-act accept" @click="updateStatus(t.taskId, 'WORKING')">📥 接收</button>
                  </template>
                  <template v-if="t.status === 'WORKING' || t.status === 'IN_PROGRESS'">
                    <button class="btn-act submit" @click="updateStatus(t.taskId, t.needsReview ? 'SUBMITTED' : 'DONE')">
                      📤 {{ t.needsReview ? '提交审核' : '完成' }}
                    </button>
                  </template>
                  <template v-if="t.status === 'SUBMITTED' || t.status === 'REVIEW' || t.status === 'PENDING_REVIEW'">
                    <button class="btn-act approve" @click="updateStatus(t.taskId, 'DONE')">✅ 通过</button>
                    <button class="btn-act reject" @click="updateStatus(t.taskId, 'REJECTED', { reviewNote: '需要补充' })">↩️ 退回</button>
                  </template>
                  <template v-if="t.status === 'REJECTED' || t.status === 'RETURNED'">
                    <button class="btn-act submit" @click="updateStatus(t.taskId, 'WORKING')">🔄 重新处理</button>
                  </template>
                  <template v-if="t.status === 'PENDING'">
                    <button class="btn-act accept" @click="updateStatus(t.taskId, 'WORKING')">▶ 开始</button>
                  </template>
                  <button v-if="!isTerminal(t.status)" class="btn-act cancel" @click="updateStatus(t.taskId, 'CANCELLED')">取消</button>
                </div>
                <div v-if="isTerminal(t.status) && t.completedAt" class="done-info">
                  ✅ 完成于 {{ formatDate(t.completedAt) }} · 用时 {{ calcDuration(t.startedAt || t.assignedAt, t.completedAt) }}
                </div>
              </div>
            </div>
            <div v-else class="empty-state">
              <div class="empty-icon">📋</div>
              <div>{{ selectedStage ? '当前阶段暂无任务' : '暂无任务' }}</div>
              <div class="empty-hint">点击"+ 新建任务"添加 或 从模板生成</div>
            </div>
          </div>
        </div>
      </div>

      <!-- ═══════════ GANTT VIEW ═══════════ -->
      <div v-if="activeView === 'gantt'" class="gantt-view">
        <div v-if="tasks.length" class="gantt-chart">
          <div class="gantt-header">
            <div class="gantt-label-col">任务</div>
            <div class="gantt-bar-col">
              <div class="gantt-dates">
                <span v-for="d in Math.min(ganttRange.days, 21)" :key="d" class="gantt-date"
                  :style="{ left: ((d - 1) / ganttRange.days * 100) + '%' }">
                  {{ ganttDateLabel(d - 1) }}
                </span>
              </div>
            </div>
          </div>
          <div v-for="t in tasks" :key="t.taskId" class="gantt-row" @click="openDrawer(t)">
            <div class="gantt-label-col">
              <span class="gantt-task-name">{{ t.title }}</span>
              <span class="gantt-assignee">{{ t.assigneeName || '' }}</span>
            </div>
            <div class="gantt-bar-col">
              <div class="gantt-bar" :style="ganttBarStyle(t)" :title="`${getStatusMeta(t.status).label} · ${t.title}`">
                <span class="gantt-bar-text">{{ getStatusMeta(t.status).icon }}</span>
              </div>
              <div v-if="t.dueAt" class="gantt-due-marker"
                :style="{ left: Math.max(0, Math.min(100, (new Date(t.dueAt).getTime() - ganttRange.start.getTime()) / (ganttRange.days * 86400000) * 100)) + '%' }"
                :class="{ warn: isOverdue(t) }" title="截止日期">▼</div>
            </div>
          </div>
          <div class="gantt-legend">
            <span class="legend-item"><span class="legend-dot" style="background:#f59e0b"></span>待接收</span>
            <span class="legend-item"><span class="legend-dot" style="background:#2563eb"></span>进行中</span>
            <span class="legend-item"><span class="legend-dot" style="background:#0ea5e9"></span>已提交</span>
            <span class="legend-item"><span class="legend-dot" style="background:#16a34a"></span>已完成</span>
            <span class="legend-item"><span class="legend-dot" style="background:#dc2626"></span>已退回</span>
            <span class="legend-item">▼ 截止日期</span>
          </div>
        </div>
        <div v-else class="empty-state"><div class="empty-icon">📊</div><div>暂无任务数据</div></div>
      </div>

      <!-- ═══════════ ALERTS VIEW ═══════════ -->
      <div v-if="activeView === 'alerts'" class="alerts-view">
        <div class="section-header">
          <span class="section-title">预警列表</span>
          <WorkbenchActionButton variant="primary" @click="showAlertForm = !showAlertForm">{{ showAlertForm ? '取消' : '+ 新建预警' }}</WorkbenchActionButton>
        </div>
        <div v-if="showAlertForm" class="create-form">
          <div class="form-row"><label>标题 *</label><input v-model="alertForm.title" placeholder="例如：执行申请时效即将届满" /></div>
          <div class="form-grid-2">
            <div class="form-row"><label>类型</label>
              <select v-model="alertForm.alertType"><option v-for="t in alertTypes" :key="t.value" :value="t.value">{{ t.label }}</option></select>
            </div>
            <div class="form-row"><label>严重级别</label>
              <select v-model="alertForm.severity"><option value="HIGH">🔴 严重</option><option value="MEDIUM">🟡 警告</option><option value="LOW">🟢 提示</option></select>
            </div>
          </div>
          <div class="form-row"><label>说明</label><textarea v-model="alertForm.message" rows="2" placeholder="预警详情"></textarea></div>
          <div class="form-actions">
            <button class="btn-secondary" @click="showAlertForm = false">取消</button>
            <button class="btn-primary" :disabled="creating || !alertForm.title.trim()" @click="handleCreateAlert">提交预警</button>
          </div>
        </div>
        <div v-if="alerts.length" class="alert-list">
          <div v-for="a in alerts" :key="a.alertId" class="alert-card" :class="[a.severity?.toLowerCase(), { dismissed: a.status === 'DISMISSED' }]">
            <div class="alert-top">
              <span class="alert-sev" :style="{ color: severityMap[a.severity]?.color }">{{ severityMap[a.severity]?.label ?? a.severity }}</span>
              <span class="alert-type">{{ alertTypeLabels[a.alertType] ?? a.alertType }}</span>
              <span class="alert-time">{{ formatDate(a.triggeredAt) }}</span>
              <button v-if="a.status === 'ACTIVE'" class="btn-dismiss" @click="dismissAlert(a.alertId)" title="关闭">✕</button>
            </div>
            <div class="alert-title">{{ a.title }}</div>
            <div v-if="a.message" class="alert-msg">{{ a.message }}</div>
          </div>
        </div>
        <div v-else class="empty-state"><div class="empty-icon">🔔</div><div>暂无预警</div></div>
      </div>
    </template>

    <!-- ═══════════ DRAWER ═══════════ -->
    <Teleport to="body">
      <div v-if="drawerOpen" class="drawer-overlay" @click.self="closeDrawer">
        <div class="drawer-panel">
          <div class="drawer-header">
            <h3>任务详情</h3>
            <button class="btn-close" @click="closeDrawer">✕</button>
          </div>
          <template v-if="drawerTask">
            <div class="drawer-body">
              <div class="drawer-title">{{ drawerTask.title }}</div>
              <div class="drawer-meta-grid">
                <div class="dm-item"><span class="dm-label">状态</span>
                  <span class="dm-value" :style="{ color: getStatusMeta(drawerTask.status).color }">
                    {{ getStatusMeta(drawerTask.status).icon }} {{ getStatusMeta(drawerTask.status).label }}
                  </span>
                </div>
                <div class="dm-item"><span class="dm-label">优先级</span>
                  <span class="dm-value" :style="{ color: getPriorityMeta(drawerTask.priority).color }">{{ getPriorityMeta(drawerTask.priority).label }}</span>
                </div>
                <div class="dm-item"><span class="dm-label">类型</span>
                  <span class="dm-value">{{ getTaskTypeLabel(drawerTask.taskType) }}</span>
                </div>
                <div class="dm-item"><span class="dm-label">负责人</span>
                  <span class="dm-value">{{ drawerTask.assigneeName || getAssigneeName(drawerTask.assigneeId) }}</span>
                </div>
                <div class="dm-item"><span class="dm-label">截止</span>
                  <span class="dm-value" :class="{ 'due-warn': isOverdue(drawerTask) }">{{ formatDate(drawerTask.dueAt) }}</span>
                </div>
                <div class="dm-item" v-if="drawerTask.reviewerName || drawerTask.reviewerId"><span class="dm-label">审核人</span>
                  <span class="dm-value">{{ drawerTask.reviewerName || drawerTask.reviewerId }}</span>
                </div>
              </div>
              <div v-if="drawerTask.note" class="drawer-section">
                <div class="ds-label">备注</div>
                <div class="ds-content">{{ drawerTask.note }}</div>
              </div>
              <div v-if="drawerTask.resultSummary" class="drawer-section">
                <div class="ds-label">成果</div>
                <div class="ds-content">{{ drawerTask.resultSummary }}</div>
              </div>
              <div v-if="drawerTask.reviewNote" class="drawer-section">
                <div class="ds-label">审核意见</div>
                <div class="ds-content">{{ drawerTask.reviewNote }}</div>
              </div>
              <div class="drawer-section">
                <div class="ds-label">时间线</div>
                <div class="timeline-items">
                  <div class="tl-item" v-if="drawerTask.createdAt"><span class="tl-dot"></span> 创建 {{ drawerTask.createdAt?.substring(0, 16).replace('T', ' ') }}</div>
                  <div class="tl-item" v-if="drawerTask.assignedAt"><span class="tl-dot"></span> 分配 {{ drawerTask.assignedAt?.substring(0, 16).replace('T', ' ') }}</div>
                  <div class="tl-item" v-if="drawerTask.startedAt"><span class="tl-dot accent"></span> 开始 {{ drawerTask.startedAt?.substring(0, 16).replace('T', ' ') }}</div>
                  <div class="tl-item" v-if="drawerTask.submittedAt"><span class="tl-dot"></span> 提交 {{ drawerTask.submittedAt?.substring(0, 16).replace('T', ' ') }}</div>
                  <div class="tl-item" v-if="drawerTask.completedAt"><span class="tl-dot success"></span> 完成 {{ drawerTask.completedAt?.substring(0, 16).replace('T', ' ') }}</div>
                </div>
              </div>
              <div class="drawer-actions">
                <template v-if="drawerTask.status === 'ASSIGNED' || drawerTask.status === 'PENDING_ACCEPT'">
                  <button class="btn-primary" @click="updateStatus(drawerTask.taskId, 'WORKING'); closeDrawer()">📥 接收任务</button>
                </template>
                <template v-if="drawerTask.status === 'WORKING' || drawerTask.status === 'IN_PROGRESS'">
                  <button class="btn-primary" @click="updateStatus(drawerTask.taskId, drawerTask.needsReview ? 'SUBMITTED' : 'DONE'); closeDrawer()">
                    📤 {{ drawerTask.needsReview ? '提交审核' : '完成任务' }}
                  </button>
                </template>
                <template v-if="['SUBMITTED', 'REVIEW', 'PENDING_REVIEW'].includes(drawerTask.status)">
                  <button class="btn-primary" @click="updateStatus(drawerTask.taskId, 'DONE'); closeDrawer()">✅ 审核通过</button>
                  <button class="btn-danger" @click="updateStatus(drawerTask.taskId, 'REJECTED'); closeDrawer()">↩️ 退回</button>
                </template>
                <template v-if="drawerTask.status === 'REJECTED' || drawerTask.status === 'RETURNED'">
                  <button class="btn-primary" @click="updateStatus(drawerTask.taskId, 'WORKING'); closeDrawer()">🔄 重新处理</button>
                </template>
                <button v-if="!isTerminal(drawerTask.status)" class="btn-secondary" @click="updateStatus(drawerTask.taskId, 'CANCELLED'); closeDrawer()">取消任务</button>
              </div>
            </div>
          </template>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.task-alert-tab { position: relative; color: var(--wb-text-body, var(--on-surface)); font-family: 'PingFang SC', 'Manrope', sans-serif; }
.error-banner { background: var(--surface-container-lowest); color: var(--tertiary_container, #c51d13); padding: 8px 12px; border-radius: var(--radius-default, 4px); margin-bottom: 12px; font-size: 0.875rem; cursor: pointer; display: flex; justify-content: space-between; }
.dismiss-x { opacity: 0.5; }
.loading-state { text-align: center; padding: 40px; color: var(--text-secondary); }

/* ── KPI Strip ── */
.kpi-strip { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin-bottom: 12px; }
.kpi-card { background: var(--surface-container-lowest, #fff); padding: 12px 10px; border-radius: var(--radius-default, 4px); text-align: center; cursor: pointer; transition: background 0.15s; }
.kpi-card:hover { background: var(--surface-container-high, #dfe8ff); }
.kpi-card.active { background: var(--primary-container, #dfe8ff); outline: 2px solid var(--primary, #0037d0); }
.kpi-num { font-size: 22px; font-weight: 800; color: var(--on-surface); line-height: 1.2; }
.kpi-label { font-size: 11px; color: var(--text-secondary, #586579); margin-top: 2px; letter-spacing: 0.1px; }
.kpi-card.accent .kpi-num { color: var(--primary, #0037d0); }
.kpi-card.success .kpi-num { color: #16a34a; }
.kpi-card.danger .kpi-num { color: var(--tertiary_container, #c51d13); }

/* ── View Switcher ── */
.view-switcher { display: flex; align-items: center; gap: 4px; margin-bottom: 16px; padding: 6px; background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.view-switcher button { padding: 6px 14px; border: 1px solid transparent; background: none; border-radius: 6px; font-size: 13px; font-weight: 600; color: var(--wb-text-muted, #667085); cursor: pointer; transition: all 0.15s; }
.view-switcher button:hover { background: var(--wb-row-hover, #f9fafb); color: var(--wb-text-strong, #101828); }
.view-switcher button.active { background: var(--wb-primary, #0f4c81); color: #fff; }
.badge-count { font-size: 10px; background: var(--wb-danger, #de350b); color: #fff; padding: 1px 5px; border-radius: 8px; margin-left: 4px; }
.view-actions { margin-left: auto; display: flex; align-items: center; }

/* ── Tasks Layout ── */
.tasks-layout { display: grid; grid-template-columns: 180px 1fr; gap: 12px; }

/* Stage nav */
.stage-nav { background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; padding: 12px 8px; }
.stage-nav-title { font-size: 11px; font-weight: 700; color: var(--wb-text-muted, #667085); text-transform: uppercase; letter-spacing: 0.5px; padding: 0 8px 8px; }
.stage-item { display: flex; align-items: center; gap: 6px; padding: 7px 8px; border-radius: var(--radius-default, 4px); cursor: pointer; font-size: 13px; transition: background 0.15s; }
.stage-item:hover { background: var(--wb-row-hover, #f9fafb); }
.stage-item.active { background: rgba(15, 76, 129, 0.08); font-weight: 600; }
.stage-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
.stage-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.stage-count { font-size: 11px; color: var(--wb-text-muted, #667085); font-weight: 600; }
.stage-actions { padding: 8px; margin-top: 4px; }
.btn-tpl { width: 100%; padding: 6px; border: 1px dashed var(--wb-primary, #0f4c81); border-radius: 6px; background: none; color: var(--wb-primary, #0f4c81); font-size: 12px; cursor: pointer; font-weight: 600; transition: background 0.15s; }
.btn-tpl:hover { background: var(--wb-row-hover, #f9fafb); }
.btn-tpl:disabled { opacity: 0.5; }

/* Task panel */
.task-panel { min-width: 0; }
.section-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.section-title { font-size: 15px; font-weight: 700; }
.section-count { font-size: 12px; color: var(--wb-text-muted, #667085); }

/* Create form */
.create-form { background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; padding: 16px; margin-bottom: 12px; }
.form-title { font-size: 14px; font-weight: 700; margin-bottom: 12px; }
.form-row { margin-bottom: 8px; }
.form-row label { display: block; font-size: 11px; color: var(--wb-text-muted, #667085); font-weight: 600; margin-bottom: 3px; }
.form-row input, .form-row select, .form-row textarea { width: 100%; min-height: 32px; padding: 6px 10px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 6px; background: var(--wb-content-surface, #fff); color: var(--wb-text-body, #344054); font-size: 13px; font-family: inherit; box-sizing: border-box; }
.form-row input:focus, .form-row select:focus, .form-row textarea:focus { outline: none; border-color: var(--wb-primary, #0f4c81); }
.form-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.form-grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
.form-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 8px; }

/* Buttons */
.btn-primary { background: var(--button-primary-bg, #0037d0); color: #fff; border: none; border-radius: var(--radius-default, 4px); min-height: 32px; padding: 0 16px; cursor: pointer; font-size: 13px; font-weight: 600; transition: filter 0.15s; }
.btn-primary:hover { filter: brightness(1.1); }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-secondary { background: var(--surface-container-lowest, #fff); color: var(--on-surface); border: 1px solid var(--border-default, #e0e2e6); border-radius: var(--radius-default, 4px); min-height: 32px; padding: 0 16px; cursor: pointer; font-size: 13px; font-weight: 500; }
.btn-danger { background: var(--tertiary_container, #c51d13); color: #fff; border: none; border-radius: var(--radius-default, 4px); min-height: 32px; padding: 0 16px; cursor: pointer; font-size: 13px; font-weight: 600; }

/* Task cards */
.task-list { display: flex; flex-direction: column; gap: 6px; }
.task-card { background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; padding: 12px 14px; cursor: pointer; transition: background 0.15s, border-color 0.15s; }
.task-card:hover { background: var(--wb-row-hover, #f9fafb); border-color: rgba(15, 76, 129, 0.18); }
.task-card.overdue { box-shadow: inset 3px 0 0 var(--wb-danger, #de350b); }
.task-card.done { opacity: 0.6; }
.task-top { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; flex-wrap: wrap; }
.priority-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
.type-badge { font-size: 11px; padding: 1px 6px; background: rgba(15, 76, 129, 0.08); color: var(--wb-primary, #0f4c81); border-radius: 3px; font-weight: 600; white-space: nowrap; }
.task-title { font-size: 13px; font-weight: 600; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.status-tag { font-size: 11px; font-weight: 700; white-space: nowrap; }
.task-meta { display: flex; flex-wrap: wrap; gap: 8px; font-size: 11px; color: var(--wb-text-muted, #667085); margin-bottom: 2px; }
.meta-chip { white-space: nowrap; }
.due-warn { color: var(--tertiary_container, #c51d13) !important; font-weight: 600; }
.overdue-badge { background: var(--tertiary_container, #c51d13); color: #fff; padding: 0 4px; border-radius: 3px; font-size: 10px; margin-left: 4px; }
.soon-badge { background: #f59e0b; color: #fff; padding: 0 4px; border-radius: 3px; font-size: 10px; margin-left: 4px; }
.task-actions { display: flex; gap: 4px; margin-top: 6px; flex-wrap: wrap; }
.btn-act { padding: 3px 10px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 6px; background: var(--wb-content-surface, #fff); cursor: pointer; font-size: 11px; font-weight: 500; transition: all 0.15s; }
.btn-act:hover { background: var(--wb-row-hover, #f9fafb); }
.btn-act.accept { color: var(--wb-primary, #0f4c81); border-color: var(--wb-primary, #0f4c81); }
.btn-act.submit { color: #1d4ed8; border-color: #1d4ed8; }
.btn-act.approve { color: #15803d; border-color: #15803d; }
.btn-act.reject { color: var(--wb-danger, #de350b); border-color: var(--wb-danger, #de350b); }
.btn-act.cancel { color: var(--wb-text-muted, #667085); }
.done-info { font-size: 11px; color: var(--wb-text-muted, #667085); margin-top: 4px; }

/* ── Gantt ── */
.gantt-view { background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; padding: 16px; }
.gantt-chart { overflow-x: auto; }
.gantt-header { display: flex; border-bottom: 1px solid var(--border-default, #e0e2e6); padding-bottom: 6px; margin-bottom: 4px; }
.gantt-label-col { width: 200px; min-width: 200px; font-size: 11px; font-weight: 600; color: var(--text-secondary); padding-right: 8px; }
.gantt-bar-col { flex: 1; position: relative; min-width: 400px; height: 24px; }
.gantt-dates { position: relative; height: 100%; }
.gantt-date { position: absolute; font-size: 10px; color: var(--text-secondary); transform: translateX(-50%); }
.gantt-row { display: flex; align-items: center; border-bottom: 1px solid color-mix(in srgb, var(--border-default, #e0e2e6) 50%, transparent); padding: 3px 0; cursor: pointer; }
.gantt-row:hover { background: var(--surface-container-high, #dfe8ff); }
.gantt-task-name { font-size: 12px; font-weight: 600; display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gantt-assignee { font-size: 10px; color: var(--text-secondary); }
.gantt-bar { position: absolute; height: 16px; border-radius: 3px; top: 4px; opacity: 0.85; transition: all 0.2s; display: flex; align-items: center; justify-content: center; min-width: 14px; }
.gantt-bar:hover { opacity: 1; transform: scaleY(1.2); }
.gantt-bar-text { font-size: 10px; color: white; }
.gantt-due-marker { position: absolute; top: -2px; font-size: 8px; color: var(--primary-container, #1b4dff); transform: translateX(-50%); }
.gantt-due-marker.warn { color: var(--tertiary_container, #c51d13); }
.gantt-legend { display: flex; gap: 12px; margin-top: 10px; padding-top: 8px; border-top: 1px solid var(--border-default, #e0e2e6); flex-wrap: wrap; }
.legend-item { font-size: 11px; color: var(--text-secondary); display: flex; align-items: center; gap: 4px; }
.legend-dot { width: 10px; height: 10px; border-radius: 3px; }

/* ── Alerts ── */
.alert-list { display: flex; flex-direction: column; gap: 6px; }
.alert-card { background: var(--surface-container-lowest, #fff); border-radius: var(--radius-default, 4px); padding: 12px 14px; box-shadow: inset 3px 0 0 var(--primary-container, #1b4dff); }
.alert-card.high { box-shadow: inset 3px 0 0 var(--tertiary_container, #c51d13); }
.alert-card.low { box-shadow: inset 3px 0 0 var(--on_secondary_container, #586579); }
.alert-card.dismissed { opacity: 0.5; }
.alert-top { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.alert-sev { font-size: 11px; font-weight: 700; }
.alert-type { font-size: 11px; color: var(--text-secondary); }
.alert-time { font-size: 11px; color: var(--text-secondary); margin-left: auto; }
.btn-dismiss { background: none; border: 1px solid var(--border-default, #e0e2e6); border-radius: 3px; width: 22px; height: 22px; cursor: pointer; color: var(--text-secondary); font-size: 11px; }
.btn-dismiss:hover { border-color: var(--tertiary_container, #c51d13); color: var(--tertiary_container); }
.alert-title { font-size: 13px; font-weight: 600; }
.alert-msg { font-size: 12px; color: var(--text-secondary); line-height: 1.5; margin-top: 2px; }

/* ── Drawer ── */
.drawer-overlay { position: fixed; inset: 0; background: rgba(0, 0, 0, 0.3); z-index: 1000; display: flex; justify-content: flex-end; }
.drawer-panel { width: 420px; max-width: 90vw; background: var(--surface-container-lowest, #fff); height: 100vh; overflow-y: auto; box-shadow: -4px 0 20px rgba(0, 0, 0, 0.08); }
.drawer-header { display: flex; justify-content: space-between; align-items: center; padding: 16px 20px; border-bottom: 1px solid var(--border-default, #e0e2e6); }
.drawer-header h3 { margin: 0; font-size: 15px; font-weight: 700; }
.btn-close { background: none; border: none; font-size: 18px; color: var(--text-secondary); cursor: pointer; padding: 4px; }
.drawer-body { padding: 20px; }
.drawer-title { font-size: 17px; font-weight: 700; margin-bottom: 16px; }
.drawer-meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 20px; }
.dm-label { display: block; font-size: 11px; color: var(--text-secondary); font-weight: 600; margin-bottom: 2px; }
.dm-value { font-size: 13px; font-weight: 600; }
.drawer-section { margin-bottom: 16px; }
.ds-label { font-size: 11px; color: var(--text-secondary); font-weight: 600; margin-bottom: 4px; }
.ds-content { font-size: 13px; line-height: 1.5; padding: 8px 10px; background: var(--surface-container-high, #dfe8ff); border-radius: var(--radius-default, 4px); }
.timeline-items { padding-left: 12px; border-left: 2px solid var(--border-default, #e0e2e6); }
.tl-item { font-size: 12px; padding: 4px 0 4px 12px; position: relative; }
.tl-dot { position: absolute; left: -17px; top: 8px; width: 8px; height: 8px; border-radius: 50%; background: var(--border-default, #e0e2e6); }
.tl-dot.accent { background: var(--primary, #0037d0); }
.tl-dot.success { background: #16a34a; }
.drawer-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--border-default, #e0e2e6); }

/* ── Empty ── */
.empty-state { text-align: center; padding: 40px; color: var(--text-secondary); }
.empty-icon { font-size: 36px; margin-bottom: 8px; }
.empty-hint { font-size: 12px; margin-top: 4px; opacity: 0.6; }

/* ── Responsive ── */
@media (max-width: 900px) {
  .kpi-strip { grid-template-columns: repeat(3, 1fr); }
  .tasks-layout { grid-template-columns: 1fr; }
  .stage-nav { display: flex; gap: 4px; flex-wrap: wrap; padding: 8px; }
  .stage-nav-title { display: none; }
  .stage-actions { display: none; }
  .drawer-panel { width: 100vw; }
}
</style>
