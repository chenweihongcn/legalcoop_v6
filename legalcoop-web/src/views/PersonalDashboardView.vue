<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import apiClient from '../api/client'
import { caseApi } from '../api/cases'
import { buildCaseListLocation } from '../utils/case-management-lens'
import {
  resolveCaseAmountLabel,
  resolveCaseListLatestProgressText,
  resolveCasePartyDisplay,
  resolveCasePartyLabels,
  sanitizeCaseDisplayName,
} from '../utils/case-display-semantics'
import { resolveCaseExecutionTotalAmount } from '../utils/case-amount-summary'
import '../styles/workbench-ledger.css'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import { taskCenterApi, approvalApi, type TaskCenterItem, type TaskMySummary, type ApprovalItem } from '../api/tasks'
import { getTypeLabel, getTemplateByCode } from '../config/caseTypeLabels'
import { getCaseHandlingStatusLabel } from '../config/caseStageStatus'
import { useAuthStore } from '../stores'
import { extractApiError } from '../composables/useApiError'
import {
  TASK_FLOW_STATUS_META, TASK_TYPE_META, TASK_PRIORITY_META,
  type TaskFlowStatus, type TaskType, type TaskPriority,
} from '../types/workflow'
import type { CaseListItemDTO } from '../types/cases'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()

// ── Global state ──
const loading = ref(false)
const error = ref('')
type TabKey = 'overview' | 'tasks' | 'submissions' | 'stats'
const activeTab = ref<TabKey>((route.query.tab as TabKey) || 'overview')

watch(() => route.query.tab, (v) => { if (v && ['overview','tasks','submissions','stats'].includes(v as string)) activeTab.value = v as TabKey })

// ── Task & summary data ──
const myTasks = ref<TaskCenterItem[]>([])
const myCases = ref<CaseListItemDTO[]>([])
const summary = ref<TaskMySummary>({ todayTodo:0, weekDue:0, overdue:0, pendingApproval:0, returnedForFix:0, totalReminder:0 })

// ── Task filter (Tab 2) ──
const taskFilter = ref<'all'|'today'|'week'|'overdue'|'review'|'rejected'>('all')

// ── Approval modal ──
const approvalOpen = ref(false)
const approvalTask = ref<TaskCenterItem | null>(null)
const approvalList = ref<ApprovalItem[]>([])
const approvalLoading = ref(false)
const approvalSubmitting = ref(false)
const approvalComment = ref('')
const rejectReason = ref('')

// ── Submissions (Tab 3) ──
interface Submission { id:string; caseNo:string; caseName:string; caseType:string; clientName:string; principalAmount:string; status:string; rejectReason:string|null; updatedAt:string }
const submissions = ref<Submission[]>([])
const submissionTab = ref<'all'|'pending'|'approved'|'rejected'>('all')
const submissionTotal = ref(0)
const submissionCounts = ref<Record<string,number>>({})
const submissionLoading = ref(false)

// ── Follow-up widget ──
interface DashFollowUp { followUpId:string; caseId:string; actionRequired:string; dueDate:string|null; status:string; priority:string; caseNo:string; caseName:string; collabTitle:string }
const myFollowUps = ref<DashFollowUp[]>([])
const fuLoading = ref(false)
const fuPriorityIcon: Record<string,string> = { URGENT:'🔴', HIGH:'🟠', NORMAL:'🔵', LOW:'⚪' }
const fuStatusIcon: Record<string,string> = { PENDING:'⏳', OVERDUE:'⚠️', DONE:'✅', CANCELLED:'🚫' }

// ── Schedule widget ──
interface ScheduleItem { eventType:string; sourceId:string; caseId:string; caseNo:string; caseName:string; title:string; dueAt:string; eventStatus:string; subType:string; priority:string|null }
const scheduleItems = ref<ScheduleItem[]>([])
const scheduleKpi = ref({ todayCount:0, weekCount:0, overdueCount:0 })
const scheduleLoading = ref(false)
const schedTypeLabel: Record<string,string> = { COLLAB_NEXT:'协作', FOLLOW_UP:'跟进', MEASURE_EXPIRE:'措施', TASK:'任务' }

// ── Computed: greeting ──
const greeting = computed(() => {
  const h = new Date().getHours()
  const name = auth.displayName || auth.userId || ''
  if (h < 6) return `夜深了，${name}，注意休息`
  if (h < 12) return `早上好，${name}`
  if (h < 14) return `中午好，${name}`
  if (h < 18) return `下午好，${name}`
  return `晚上好，${name}`
})

const hasUrgent = computed(() => summary.value.overdue > 0 || summary.value.todayTodo > 0 || summary.value.pendingApproval > 0)
const urgentHints = computed(() => {
  const hints: string[] = []
  if (summary.value.overdue > 0) hints.push(`🔴 ${summary.value.overdue} 条逾期任务需优先处理`)
  if (summary.value.todayTodo > 0) hints.push(`🟡 ${summary.value.todayTodo} 条任务今日到期`)
  if (summary.value.pendingApproval > 0) hints.push(`🟣 ${summary.value.pendingApproval} 条待审批事项`)
  if (summary.value.returnedForFix > 0) hints.push(`↩ ${summary.value.returnedForFix} 条退回补正`)
  return hints
})

const canViewTeamOverview = computed(() => auth.isBusinessLead)
const topTasks = computed(() => myTasks.value.slice(0, 8))
const topCases = computed(() => myCases.value.slice(0, 6))
const submissionMetricTotal = computed(() => submissionTotal.value || myCases.value.length)

const personalDashboardMetrics = computed(() => ([
  {
    key: 'today',
    label: '今日待办',
    value: String(summary.value.todayTodo),
    note: '点击查看今天到期与待办事项',
    clickable: true,
    active: activeTab.value === 'tasks' && taskFilter.value === 'today',
    tone: summary.value.todayTodo > 0 ? 'warning' : undefined,
  },
  {
    key: 'week',
    label: '本周临期',
    value: String(summary.value.weekDue),
    note: '点击查看近一周内待处理任务',
    clickable: true,
    active: activeTab.value === 'tasks' && taskFilter.value === 'week',
    tone: summary.value.weekDue > 0 ? 'warning' : undefined,
  },
  {
    key: 'overdue',
    label: '已逾期',
    value: String(summary.value.overdue),
    note: '点击定位所有逾期事项',
    clickable: true,
    active: activeTab.value === 'tasks' && taskFilter.value === 'overdue',
    tone: summary.value.overdue > 0 ? 'danger' : undefined,
  },
  {
    key: 'review',
    label: '待审批',
    value: String(summary.value.pendingApproval),
    note: '点击切到审批相关任务',
    clickable: true,
    active: activeTab.value === 'tasks' && taskFilter.value === 'review',
    tone: summary.value.pendingApproval > 0 ? 'warning' : undefined,
  },
  {
    key: 'rejected',
    label: '退回补正',
    value: String(summary.value.returnedForFix),
    note: '点击查看需要补正的事项',
    clickable: true,
    active: activeTab.value === 'tasks' && taskFilter.value === 'rejected',
    tone: summary.value.returnedForFix > 0 ? 'danger' : undefined,
  },
  {
    key: 'submissions',
    label: '我的提交',
    value: String(submissionMetricTotal.value),
    note: '点击查看待审、已通过和已驳回记录',
    clickable: true,
    active: activeTab.value === 'submissions',
  },
]))

// ── Task helpers (from MyTasksView) ──
function getStatusMeta(status: string) {
  const meta = TASK_FLOW_STATUS_META[status as TaskFlowStatus]
  if (meta) return meta
  const fb: Record<string, { label:string; color:string; icon:string }> = {
    PENDING:{label:'待处理',color:'#94a3b8',icon:'⚪'}, ASSIGNED:{label:'待接收',color:'#f59e0b',icon:'📨'},
    WORKING:{label:'进行中',color:'#2563eb',icon:'🔄'}, SUBMITTED:{label:'已提交',color:'#0ea5e9',icon:'📤'},
    REVIEW:{label:'审核中',color:'#7c3aed',icon:'👁'}, DONE:{label:'已完成',color:'#16a34a',icon:'✅'},
    REJECTED:{label:'已退回',color:'#dc2626',icon:'↩'}, IN_PROGRESS:{label:'进行中',color:'#2563eb',icon:'🔄'},
    COMPLETED:{label:'已完成',color:'#16a34a',icon:'✅'}, CANCELLED:{label:'已取消',color:'#9ca3af',icon:'🚫'},
  }
  return fb[status] || { label:status, color:'#6b7280', icon:'📌' }
}
function getPriorityMeta(p: string) { return TASK_PRIORITY_META[p as TaskPriority] || { label:p, color:'#6b7280', weight:25 } }
function getTaskTypeLabel(tt: string) { const m = TASK_TYPE_META[tt as TaskType]; return m ? `${m.icon} ${m.label}` : tt }
function isTerminal(s: string) { return ['DONE','COMPLETED','CANCELLED','CLOSED'].includes(s) }
function isOverdue(t: TaskCenterItem) { return !!t.dueAt && new Date(t.dueAt) < new Date() && !isTerminal(t.status) }
function fmtDate(v?: string|null): string { return v ? v.substring(0,10) : '-' }

function parseObjectLike(value: unknown): Record<string, unknown> {
  if (!value) return {}
  if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>
  if (typeof value !== 'string') return {}
  try {
    const parsed = JSON.parse(value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

function numericValue(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (!text) return null
  const num = Number(text)
  return Number.isFinite(num) ? num : null
}

function firstNumeric(...values: unknown[]): number | null {
  for (const value of values) {
    const num = numericValue(value)
    if (num !== null) return num
  }
  return null
}

function fmtMoney(value: unknown, zeroAsDash = true): string {
  const num = numericValue(value)
  if (num === null) return '—'
  if (num === 0 && zeroAsDash) return '—'
  if (num >= 1e8) return `¥${(num / 1e8).toFixed(1)}亿`
  if (num >= 1e4) return `¥${num.toLocaleString('zh-CN', { maximumFractionDigits: 0 })}`
  return `¥${num.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`
}

function getCaseCardName(c: CaseListItemDTO): string {
  return sanitizeCaseDisplayName(c.caseName) || c.caseNo || '未命名案件'
}

function getCaseCardPartyText(c: CaseListItemDTO, side: 'primary' | 'opposite'): string {
  const labels = resolveCasePartyLabels(c)
  const summary = resolveCasePartyDisplay(c, side, { summaryLimit: 2 })
  if (!summary.summaryText) return side === 'primary' ? '主体待补录' : '相对方待补录'
  return `${side === 'primary' ? labels.primary : labels.opposite} ${summary.summaryText}`
}

function getCaseCardPartyTitle(c: CaseListItemDTO, side: 'primary' | 'opposite'): string {
  const labels = resolveCasePartyLabels(c)
  const summary = resolveCasePartyDisplay(c, side, { summaryLimit: 2 })
  return summary.fullText ? `${side === 'primary' ? labels.primary : labels.opposite} ${summary.fullText}` : ''
}

function getCaseCardStage(c: CaseListItemDTO): string {
  return getCaseHandlingStatusLabel(c.stageCode, c.status, c.mainStatusCode || undefined, c.lifecycleStatus || undefined, c.handlingStatus || undefined, c.handlingStatusLabel || undefined) || '待更新'
}

function getCaseCardRecoveredAmount(c: CaseListItemDTO): number | null {
  const stageData = parseObjectLike(c.stageData)
  const intakeSnapshot = parseObjectLike(stageData.intakeSnapshot)
  const fundSummary = parseObjectLike(stageData.fundSummary)
  const progressSummary = parseObjectLike(stageData.progressSummary)
  return firstNumeric(
    c.recoveredAmount,
    stageData.recoveredAmount,
    stageData.totalReceived,
    stageData.totalRecovered,
    fundSummary.totalReceived,
    fundSummary.totalRecovered,
    progressSummary.totalReceived,
    progressSummary.totalRecovered,
    intakeSnapshot.totalReceived,
  )
}

function getCaseCardAmountSummary(c: CaseListItemDTO): string {
  const totalAmount = resolveCaseExecutionTotalAmount(c)
  const receivedAmount = getCaseCardRecoveredAmount(c)
  return [
    `${resolveCaseAmountLabel(c)} ${fmtMoney(totalAmount, false)}`,
    `已回款 ${fmtMoney(receivedAmount, false)}`,
  ].join(' · ')
}

function getCaseCardProgress(c: CaseListItemDTO): string {
  return resolveCaseListLatestProgressText(c)
}

const now = new Date()
const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate()+1)
const weekEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate()+7)
const todayTasks = computed(() => myTasks.value.filter(t => !isTerminal(t.status) && t.dueAt && new Date(t.dueAt) < todayEnd))
const weekTasks = computed(() => myTasks.value.filter(t => !isTerminal(t.status) && t.dueAt && new Date(t.dueAt) >= todayEnd && new Date(t.dueAt) < weekEnd))
const overdueTasks = computed(() => myTasks.value.filter(t => isOverdue(t)))
const pendingReviewTasks = computed(() => myTasks.value.filter(t => ['SUBMITTED','REVIEW','PENDING_REVIEW'].includes(t.status)))
const rejectedTasks = computed(() => myTasks.value.filter(t => ['REJECTED','RETURNED'].includes(t.status)))
const filteredTasks = computed(() => {
  switch (taskFilter.value) {
    case 'today': return todayTasks.value; case 'week': return weekTasks.value
    case 'overdue': return overdueTasks.value; case 'review': return pendingReviewTasks.value
    case 'rejected': return rejectedTasks.value; default: return myTasks.value
  }
})

function actionLabel(status: string) {
  if (status === 'ASSIGNED' || status === 'PENDING_ACCEPT') return '📥 接收'
  if (status === 'WORKING' || status === 'IN_PROGRESS') return '📤 提交审核'
  if (status === 'REJECTED' || status === 'RETURNED') return '🔄 重新提交'
  if (['SUBMITTED','REVIEW','PENDING_REVIEW'].includes(status)) return '👁 审批'
  return ''
}

// ── Submission helpers ──
function getSubStatusLabel(status: string) {
  const map: Record<string,string> = { PENDING_REVIEW:'🟡 待审核', ACTIVE:'✅ 已通过', REJECTED:'❌ 已驳回' }
  return map[status] || status
}
function getSubStatusClass(status: string) {
  const map: Record<string,string> = { PENDING_REVIEW:'sub-pending', ACTIVE:'sub-approved', REJECTED:'sub-rejected' }
  return map[status] || ''
}
function getTemplateName(code: string) { return getTemplateByCode(code)?.name ?? code }
function getTemplateIcon(code: string) { return getTemplateByCode(code)?.icon ?? '📁' }

const filteredSubmissions = computed(() => {
  if (submissionTab.value === 'all') return submissions.value
  const m: Record<string,string[]> = { pending:['PENDING_REVIEW'], approved:['ACTIVE'], rejected:['REJECTED'] }
  return submissions.value.filter(s => m[submissionTab.value]?.includes(s.status))
})

// ── Navigation ──
function goCase(caseId?: string) {
  if (!caseId) return
  router.push({ name:'case-detail-tabs', params:{caseId}, query:{tab:'workbench',workspace:'workbench',from:'personal-dashboard'} })
}
function goMyCases() { router.push(buildCaseListLocation('all', 'mine')) }
function goCreateCase() { router.push('/app/cases/create') }
function goTeamOverview() { router.push('/app/dashboard') }
function gotoTaskCase(t: TaskCenterItem) { if (t.caseId) router.push({ path:`/app/cases/${t.caseId}`, query:{tab:'tasks'} }) }
function switchTab(tab: TabKey) { activeTab.value = tab; router.replace({ query: { ...route.query, tab } }) }
function kpiToTasks(filter?: string) { switchTab('tasks'); if (filter) taskFilter.value = filter as any }

function handleDashboardMetricClick(key: string) {
  if (key === 'submissions') {
    switchTab('submissions')
    return
  }
  kpiToTasks(key)
}

// ── Quick action on task ──
async function quickAction(t: TaskCenterItem) {
  try {
    if (t.status === 'ASSIGNED' || t.status === 'PENDING_ACCEPT') {
      await taskCenterApi.patchStatus(t.taskId, { status:'WORKING' })
    } else if (['WORKING','IN_PROGRESS','REJECTED','RETURNED'].includes(t.status)) {
      await taskCenterApi.patchStatus(t.taskId, { status:'SUBMITTED' })
    } else if (['SUBMITTED','REVIEW','PENDING_REVIEW'].includes(t.status)) {
      openApprovalModal(t); return
    }
    await loadTasks()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '操作失败' }
}

// ── Approval modal ──
async function openApprovalModal(task: TaskCenterItem) {
  if (!task.caseId) return
  approvalOpen.value = true; approvalTask.value = task
  approvalComment.value = ''; rejectReason.value = ''
  approvalLoading.value = true
  try {
    const list = await approvalApi.listByCase(task.caseId)
    approvalList.value = list.filter(x => x.taskId === task.taskId)
  } catch { error.value = '加载审批列表失败' }
  finally { approvalLoading.value = false }
}
function closeApproval() { approvalOpen.value = false; approvalTask.value = null; approvalList.value = [] }
const currentPendingApproval = computed(() => approvalList.value.find(a => a.status === 'PENDING'))

async function doApprove() {
  const target = currentPendingApproval.value; if (!target) return
  approvalSubmitting.value = true
  try { await approvalApi.approve(target.approvalId, { comment: approvalComment.value.trim() || undefined }); closeApproval(); await loadTasks() }
  catch (e: unknown) { error.value = e instanceof Error ? e.message : '审批失败' }
  finally { approvalSubmitting.value = false }
}
async function doReject() {
  const target = currentPendingApproval.value; if (!target) return
  if (!rejectReason.value.trim()) { error.value = '请填写退回原因'; return }
  approvalSubmitting.value = true
  try { await approvalApi.reject(target.approvalId, { reason: rejectReason.value.trim() }); closeApproval(); await loadTasks() }
  catch (e: unknown) { error.value = e instanceof Error ? e.message : '退回失败' }
  finally { approvalSubmitting.value = false }
}

// ── Data loaders ──
async function loadTasks() {
  const [list, sum] = await Promise.all([
    taskCenterApi.listMy({ pageNo:1, pageSize:100 }),
    taskCenterApi.summary(),
  ])
  myTasks.value = Array.isArray(list) ? list : (list as any).items || []
  summary.value = sum
}

async function loadCases() {
  const res = await caseApi.listMyCases({ pageNo:1, pageSize:12, sortBy:'updatedAt', sortDir:'desc' })
  myCases.value = res.items || []
}

async function loadSubmissions() {
  submissionLoading.value = true
  try {
    const res = await apiClient.get('/api/tenant/my-submissions', { params: { pageNo:1, pageSize:50 } })
    const d = res.data?.data || {}
    submissions.value = (d.items || []).map((c: any) => ({
      id: c.id, caseNo: c.caseNo, caseName: c.caseName, caseType: c.caseType || 'exec_first',
      clientName: c.clientName || '—', principalAmount: c.principalAmount || '0',
      status: c.status, rejectReason: c.rejectReason || null, updatedAt: c.updatedAt?.substring(0,16) || '—',
    }))
    submissionTotal.value = d.total || 0
    submissionCounts.value = d.statusCounts || {}
  } catch (e: unknown) { error.value = extractApiError(e).message }
  finally { submissionLoading.value = false }
}

async function loadFollowUps() {
  fuLoading.value = true
  try {
    const res = await apiClient.get('/api/tenant/follow-ups/my')
    myFollowUps.value = (res.data?.data?.items || []).slice(0,6)
  } catch { myFollowUps.value = [] } finally { fuLoading.value = false }
}

async function loadSchedule() {
  scheduleLoading.value = true
  try {
    const start = new Date(Date.now() - 86400000).toISOString().slice(0,10)
    const end = new Date(Date.now() + 14*86400000).toISOString().slice(0,10)
    const res = await apiClient.get(`/api/tenant/calendar-events?startDate=${start}&endDate=${end}`)
    const d = res.data?.data
    scheduleItems.value = (d?.items || []).filter((i: ScheduleItem) => i.eventStatus !== 'DONE' && i.eventStatus !== 'CANCELLED').slice(0,6)
    scheduleKpi.value = d?.kpi || { todayCount:0, weekCount:0, overdueCount:0 }
  } catch { scheduleItems.value = [] } finally { scheduleLoading.value = false }
}

async function loadAll() {
  loading.value = true; error.value = ''
  try {
    await Promise.all([loadTasks(), loadCases(), loadFollowUps(), loadSchedule()])
  } catch (e: any) { error.value = e?.message || '加载失败' }
  finally { loading.value = false }
  // Load submissions in background
  loadSubmissions()
}

function editRejected(id: string) { router.push({ name:'case-create', query:{ editId:id } }) }

onMounted(loadAll)
</script>

<template>
  <div class="pd-page theme-ops-density theme-workbench-ledger">
    <!-- Header -->
    <header class="pd-header wb-print-surface">
      <div>
        <h1 class="pd-title">{{ greeting }}</h1>
        <p class="pd-subtitle">先看紧急事项，再处理待办，再进入案件明细。</p>
      </div>
      <div class="pd-header-actions">
        <WorkbenchActionButton class="pd-header-action" variant="secondary" size="sm" :disabled="loading" @click="loadAll">{{ loading ? '刷新中…' : '刷新工作台' }}</WorkbenchActionButton>
        <WorkbenchActionButton class="pd-header-action" size="sm" @click="goCreateCase">新建案件</WorkbenchActionButton>
        <WorkbenchActionButton v-if="canViewTeamOverview" class="pd-header-action" variant="secondary" size="sm" @click="goTeamOverview">团队总览</WorkbenchActionButton>
      </div>
    </header>

    <!-- Error -->
    <div v-if="error" class="pd-error" @click="error=''">{{ error }} <span>✕</span></div>

    <WorkbenchDashboardStrip
      class="pd-dashboard"
      :metrics="personalDashboardMetrics"
      @metric-click="handleDashboardMetricClick"
    />

    <!-- Urgent alerts -->
    <section v-if="urgentHints.length" class="pd-urgent wb-print-surface" :class="{ danger: hasUrgent }">
      <span v-for="h in urgentHints" :key="h" class="urgent-chip" @click="kpiToTasks('all')">{{ h }}</span>
    </section>

    <!-- Tabs -->
    <nav class="pd-tabs wb-print-surface">
      <button v-for="t in ([
        { key:'overview', label:'📋 工作概览' },
        { key:'tasks', label:'📌 全部任务' },
        { key:'submissions', label:'📤 我的提交' },
        { key:'stats', label:'📊 我的数据' },
      ] as const)" :key="t.key" :class="['tab', { active: activeTab === t.key }]" @click="switchTab(t.key)">
        {{ t.label }}
        <span v-if="t.key === 'tasks' && summary.totalReminder" class="tab-badge">{{ summary.totalReminder }}</span>
      </button>
    </nav>

    <!-- ═══ Tab 1: Overview ═══ -->
    <div v-if="activeTab === 'overview'" class="tab-overview">
      <div class="ov-grid">
        <!-- Left: Top tasks -->
        <section class="ov-panel wb-print-surface">
          <div class="panel-head"><h3>我的待办</h3><WorkbenchActionButton variant="text" size="sm" @click="switchTab('tasks')">查看全部</WorkbenchActionButton></div>
          <div v-if="!topTasks.length" class="empty-sm">暂无任务</div>
          <div v-else class="ov-task-list">
            <div v-for="t in topTasks" :key="t.taskId" class="ov-task" :class="{ overdue: isOverdue(t), done: isTerminal(t.status) }">
              <div class="ov-task-top">
                <span class="priority-dot" :style="{ background: getPriorityMeta(t.priority).color }"></span>
                <span class="ov-task-title">{{ t.title }}</span>
                <span class="ov-status" :style="{ color: getStatusMeta(t.status).color }">{{ getStatusMeta(t.status).icon }} {{ getStatusMeta(t.status).label }}</span>
              </div>
              <div class="ov-task-meta">
                <span v-if="t.caseTitle">📁 {{ t.caseTitle }}</span>
                <span v-if="t.dueAt" :class="{ 'due-warn': isOverdue(t) }">📅 {{ fmtDate(t.dueAt) }}</span>
              </div>
              <div class="ov-task-actions">
                <WorkbenchActionButton v-if="actionLabel(t.status)" size="sm" @click="quickAction(t)">{{ actionLabel(t.status) }}</WorkbenchActionButton>
                <WorkbenchActionButton variant="secondary" size="sm" @click="gotoTaskCase(t)">进入案件</WorkbenchActionButton>
              </div>
            </div>
          </div>
        </section>

        <!-- Right column -->
        <div class="ov-right">
          <!-- Recent cases -->
          <section class="ov-panel wb-print-surface">
            <div class="panel-head"><h3>最近案件</h3><WorkbenchActionButton variant="text" size="sm" @click="goMyCases">查看全部</WorkbenchActionButton></div>
            <div v-if="!topCases.length" class="empty-sm">暂无案件</div>
            <ul v-else class="ov-case-list">
              <li v-for="c in topCases" :key="c.id" class="ov-case" @click="goCase(c.id)">
                <div class="ov-case-name" :title="getCaseCardName(c)">{{ getCaseCardName(c) }}</div>
                <div class="ov-case-party" :title="getCaseCardPartyTitle(c, 'primary') || getCaseCardPartyText(c, 'primary')">{{ getCaseCardPartyText(c, 'primary') }}</div>
                <div class="ov-case-party ov-case-party--secondary" :title="getCaseCardPartyTitle(c, 'opposite') || getCaseCardPartyText(c, 'opposite')">{{ getCaseCardPartyText(c, 'opposite') }}</div>
                <div class="ov-case-meta">
                  <span>{{ getCaseCardStage(c) }}</span>
                  <span>{{ getTypeLabel(c.caseType || '') }}</span>
                  <span v-if="c.caseNo">{{ c.caseNo }}</span>
                  <span>{{ fmtDate(c.updatedAt) }}</span>
                </div>
                <div class="ov-case-finance">{{ getCaseCardAmountSummary(c) }}</div>
                <div :class="['ov-case-progress', { 'ov-case-progress--muted': !getCaseCardProgress(c) }]" :title="getCaseCardProgress(c) || '暂无跟进摘要'">
                  {{ getCaseCardProgress(c) ? `最近动态 ${getCaseCardProgress(c)}` : '最近动态 暂无摘要' }}
                </div>
              </li>
            </ul>
          </section>

          <!-- Follow-ups -->
          <section class="ov-panel wb-print-surface">
            <div class="panel-head"><h3>📬 跟进事项</h3></div>
            <div v-if="fuLoading" class="empty-sm">加载中...</div>
            <div v-else-if="!myFollowUps.length" class="empty-sm">暂无跟进</div>
            <ul v-else class="ov-fu-list">
              <li v-for="fu in myFollowUps" :key="fu.followUpId" class="ov-fu" @click="goCase(fu.caseId)">
                <span class="fu-icon">{{ fuPriorityIcon[fu.priority] || '🔵' }} {{ fuStatusIcon[fu.status] || '⏳' }}</span>
                <div class="fu-body">
                  <div class="fu-action">{{ fu.actionRequired }}</div>
                  <div class="fu-meta">{{ fu.caseNo }} · {{ fu.dueDate ? fmtDate(fu.dueDate) : '无期限' }}</div>
                </div>
              </li>
            </ul>
          </section>

          <!-- Schedule -->
          <section class="ov-panel wb-print-surface">
            <div class="panel-head">
              <h3>📅 日程安排</h3>
              <div class="sched-kpi-row">
                <span v-if="scheduleKpi.overdueCount" class="sched-badge danger">逾期 {{ scheduleKpi.overdueCount }}</span>
                <span v-if="scheduleKpi.todayCount" class="sched-badge accent">今日 {{ scheduleKpi.todayCount }}</span>
                <span>本周 {{ scheduleKpi.weekCount }}</span>
              </div>
            </div>
            <div v-if="scheduleLoading" class="empty-sm">加载中...</div>
            <div v-else-if="!scheduleItems.length" class="empty-sm">近两周无日程</div>
            <ul v-else class="ov-sched-list">
              <li v-for="s in scheduleItems" :key="s.sourceId" class="ov-sched" :class="s.eventStatus === 'OVERDUE' ? 'sched-overdue' : s.eventStatus === 'TODAY' ? 'sched-today' : ''" @click="goCase(s.caseId)">
                <span class="sched-type">{{ schedTypeLabel[s.eventType] || s.eventType }}</span>
                <div class="sched-body">
                  <div class="sched-title">{{ s.title }}</div>
                  <div class="sched-meta">{{ s.caseNo }} · {{ fmtDate(s.dueAt) }}</div>
                </div>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>

    <!-- ═══ Tab 2: All Tasks ═══ -->
    <div v-if="activeTab === 'tasks'" class="tab-tasks">
      <div class="kpi-strip">
        <div v-for="f in ([
          { key:'all', label:'全部任务', count: myTasks.length },
          { key:'today', label:'今日待办', count: summary.todayTodo, accent: true },
          { key:'week', label:'本周临期', count: summary.weekDue },
          { key:'overdue', label:'已逾期', count: summary.overdue, danger: summary.overdue > 0 },
          { key:'review', label:'待审批', count: summary.pendingApproval },
          { key:'rejected', label:'退回补正', count: summary.returnedForFix, danger: summary.returnedForFix > 0 },
        ] as const)" :key="f.key"
          class="kpi-chip" :class="{ active: taskFilter === f.key, accent: (f as any).accent, danger: (f as any).danger }"
          @click="taskFilter = f.key">
          <span class="kpi-chip-num">{{ f.count }}</span>
          <span class="kpi-chip-label">{{ f.label }}</span>
        </div>
      </div>
      <div class="tf-bar">
        <span class="tf-label">{{ {all:'全部',today:'今日待办',week:'本周临期',overdue:'已逾期',review:'待审批',rejected:'退回补正'}[taskFilter] }}</span>
        <span class="tf-count">{{ filteredTasks.length }} 条</span>
      </div>
      <div v-if="loading" class="empty-sm">加载中...</div>
      <div v-else-if="!filteredTasks.length" class="empty-state"><div class="empty-icon">📋</div>{{ taskFilter === 'all' ? '暂无任务' : '该分类暂无任务' }}</div>
      <div v-else class="task-list">
        <div v-for="t in filteredTasks" :key="t.taskId" class="task-card wb-print-surface" :class="{ overdue: isOverdue(t), done: isTerminal(t.status) }">
          <div class="task-top">
            <span class="priority-dot" :style="{ background: getPriorityMeta(t.priority).color }"></span>
            <span class="type-badge">{{ getTaskTypeLabel(t.taskType) }}</span>
            <span class="task-title">{{ t.title }}</span>
            <span class="status-tag" :style="{ color: getStatusMeta(t.status).color }">{{ getStatusMeta(t.status).icon }} {{ getStatusMeta(t.status).label }}</span>
          </div>
          <div class="task-meta">
            <span v-if="t.caseTitle" class="meta-chip">📁 {{ t.caseTitle }}</span>
            <span v-if="t.caseNo" class="meta-chip case-no">{{ t.caseNo }}</span>
            <span v-if="t.dueAt" class="meta-chip" :class="{ 'due-warn': isOverdue(t) }">📅 {{ fmtDate(t.dueAt) }}</span>
            <span v-if="t.note" class="meta-chip" :title="t.note">💬 {{ t.note?.substring(0,30) }}</span>
          </div>
          <div class="task-actions">
            <WorkbenchActionButton v-if="actionLabel(t.status)" size="sm" @click="quickAction(t)">{{ actionLabel(t.status) }}</WorkbenchActionButton>
            <WorkbenchActionButton variant="secondary" size="sm" @click="gotoTaskCase(t)">进入案件</WorkbenchActionButton>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ Tab 3: Submissions ═══ -->
    <div v-if="activeTab === 'submissions'" class="tab-subs">
      <div class="sub-tabs">
        <button v-for="st in ([
          { key:'all', label:'全部' },
          { key:'pending', label:'🟡 待审核', status:'PENDING_REVIEW' },
          { key:'approved', label:'✅ 已通过', status:'ACTIVE' },
          { key:'rejected', label:'❌ 已驳回', status:'REJECTED' },
        ] as const)" :key="st.key"
          :class="['sub-tab', { active: submissionTab === st.key }]"
          @click="submissionTab = st.key">
          {{ st.label }}
          <span v-if="st.key !== 'all' && submissionCounts[(st as any).status]" class="sub-tab-count">{{ submissionCounts[(st as any).status] }}</span>
        </button>
        <WorkbenchActionButton class="sub-toolbar-action" size="sm" @click="goCreateCase">新建案件</WorkbenchActionButton>
      </div>
      <div v-if="submissionLoading" class="empty-sm">加载中...</div>
      <div v-else-if="!filteredSubmissions.length" class="empty-state"><div class="empty-icon">📤</div>暂无提交记录</div>
      <div v-else class="sub-list">
        <div v-for="item in filteredSubmissions" :key="item.id" class="sub-card wb-print-surface" :class="getSubStatusClass(item.status)">
          <div class="sub-top">
            <span class="sub-type">{{ getTemplateIcon(item.caseType) }} {{ getTemplateName(item.caseType) }}</span>
            <span class="sub-no">{{ item.caseNo }}</span>
            <span :class="['sub-badge', getSubStatusClass(item.status)]">{{ getSubStatusLabel(item.status) }}</span>
          </div>
          <h3 class="sub-name">{{ item.caseName }}</h3>
          <div class="sub-meta">
            <span>委托人：{{ item.clientName }}</span>
            <span>标的：¥{{ item.principalAmount }}</span>
            <span>{{ item.updatedAt }}</span>
          </div>
          <div v-if="item.status === 'REJECTED' && item.rejectReason" class="sub-reject">
            <div class="sub-reject-label">❌ 驳回原因</div>
            <div>{{ item.rejectReason }}</div>
          </div>
          <div class="sub-actions">
            <WorkbenchActionButton v-if="item.status === 'REJECTED'" size="sm" @click="editRejected(item.id)">修改并重新提交</WorkbenchActionButton>
            <WorkbenchActionButton v-if="item.status === 'ACTIVE'" variant="secondary" size="sm" @click="goCase(item.id)">查看案件</WorkbenchActionButton>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ Tab 4: Stats ═══ -->
    <div v-if="activeTab === 'stats'" class="tab-stats">
      <div class="stats-grid">
        <section class="stats-card wb-print-surface">
          <h3>📊 任务完成情况</h3>
          <div class="stats-row"><span>总任务</span><strong>{{ myTasks.length }}</strong></div>
          <div class="stats-row"><span>已完成</span><strong>{{ myTasks.filter(t => isTerminal(t.status)).length }}</strong></div>
          <div class="stats-row"><span>进行中</span><strong>{{ myTasks.filter(t => ['WORKING','IN_PROGRESS'].includes(t.status)).length }}</strong></div>
          <div class="stats-row"><span>逾期</span><strong class="danger-text">{{ overdueTasks.length }}</strong></div>
          <div class="stats-bar">
            <div class="bar-done" :style="{ width: myTasks.length ? (myTasks.filter(t => isTerminal(t.status)).length / myTasks.length * 100) + '%' : '0%' }"></div>
          </div>
          <div class="stats-pct">完成率 {{ myTasks.length ? Math.round(myTasks.filter(t => isTerminal(t.status)).length / myTasks.length * 100) : 0 }}%</div>
        </section>
        <section class="stats-card wb-print-surface">
          <h3>📁 案件提交统计</h3>
          <div class="stats-row"><span>总提交</span><strong>{{ submissionTotal }}</strong></div>
          <div class="stats-row"><span>待审核</span><strong>{{ submissionCounts['PENDING_REVIEW'] || 0 }}</strong></div>
          <div class="stats-row"><span>已通过</span><strong class="success-text">{{ submissionCounts['ACTIVE'] || 0 }}</strong></div>
          <div class="stats-row"><span>已驳回</span><strong class="danger-text">{{ submissionCounts['REJECTED'] || 0 }}</strong></div>
        </section>
        <section class="stats-card wb-print-surface">
          <h3>📅 日程概况</h3>
          <div class="stats-row"><span>今日事项</span><strong>{{ scheduleKpi.todayCount }}</strong></div>
          <div class="stats-row"><span>本周事项</span><strong>{{ scheduleKpi.weekCount }}</strong></div>
          <div class="stats-row"><span>逾期事项</span><strong class="danger-text">{{ scheduleKpi.overdueCount }}</strong></div>
          <div class="stats-row"><span>待跟进</span><strong>{{ myFollowUps.filter(f => f.status === 'PENDING' || f.status === 'OVERDUE').length }}</strong></div>
        </section>
      </div>
    </div>

    <!-- Approval Modal (Teleport) -->
    <Teleport to="body">
      <div v-if="approvalOpen" class="modal-overlay" @click.self="closeApproval">
        <div class="modal-panel wb-print-surface">
          <div class="modal-header"><h3>审批面板</h3><button class="btn-close" @click="closeApproval">✕</button></div>
          <div class="modal-body">
            <div class="modal-task-info">任务：{{ approvalTask?.title }}</div>
            <div v-if="approvalLoading" class="empty-sm">加载审批数据...</div>
            <template v-else>
              <div v-if="approvalList.length" class="approval-list">
                <div v-for="a in approvalList" :key="a.approvalId" class="approval-card">
                  <div class="approval-top"><strong>{{ a.actionLabel }}</strong><span class="approval-status" :style="{ color: getStatusMeta(a.status).color }">{{ a.status }}</span></div>
                  <div class="approval-meta">{{ a.createdAt ? new Date(a.createdAt).toLocaleString() : '' }}</div>
                  <div v-if="a.submitReason" class="approval-reason">提交说明：{{ a.submitReason }}</div>
                  <div v-if="a.rejectReason" class="approval-reason reject">退回原因：{{ a.rejectReason }}</div>
                </div>
              </div>
              <p v-else class="empty-sm">暂无审批记录</p>
              <div v-if="currentPendingApproval" class="decision-box">
                <div class="form-row"><label>审批意见</label><textarea v-model="approvalComment" rows="2" placeholder="审批意见（通过可选）"></textarea></div>
                <div class="form-row"><label>退回原因</label><textarea v-model="rejectReason" rows="2" placeholder="退回原因（退回必填）"></textarea></div>
                <div class="decision-actions">
                  <WorkbenchActionButton :disabled="approvalSubmitting" @click="doApprove">{{ approvalSubmitting ? '处理中…' : '审批通过' }}</WorkbenchActionButton>
                  <WorkbenchActionButton variant="danger" :disabled="approvalSubmitting" @click="doReject">退回补正</WorkbenchActionButton>
                </div>
              </div>
            </template>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.pd-page {
  --pd-surface: var(--wb-surface, #f9fafb);
  --pd-surface-low: var(--wb-rail-surface, #f3f6f8);
  --pd-surface-card: var(--wb-content-surface, #ffffff);
  --pd-surface-high: var(--wb-head-bg, #f2f4f7);
  --pd-border: var(--wb-border, #e4e7ec);
  --pd-text: var(--wb-text-strong, #101828);
  --pd-text-muted: var(--wb-text-muted, #667085);
  --pd-primary: var(--wb-primary, #0f4c81);
  --pd-primary-soft: var(--wb-primary-soft, rgba(15, 76, 129, 0.08));
  --pd-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04));
  padding: 14px;
  color: var(--pd-text);
  font-family: 'PingFang SC', 'Manrope', sans-serif;
  background: var(--pd-surface);
}

/* Header */
.pd-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 14px;
  padding: 18px 20px;
  border: 1px solid var(--pd-border);
  border-radius: 8px;
  background: linear-gradient(180deg, rgba(255,255,255,.98), rgba(249,250,251,.98));
  box-shadow: var(--pd-shadow);
}
.pd-title { margin:0; font-size:24px; font-weight:800; color:var(--pd-text); }
.pd-subtitle { margin:4px 0 0; color:var(--pd-text-muted); font-size:12px; }
.pd-header-actions { display:flex; gap:8px; flex-wrap:wrap; }
.pd-header-action { min-width:88px; }

.pd-dashboard { margin-bottom:12px; }

/* Error */
.pd-error {
  background: #fff1f0;
  color: #c51d13;
  padding: 8px 12px;
  border: 1px solid rgba(197, 29, 19, 0.14);
  border-radius: 8px;
  margin-bottom: 10px;
  font-size: 13px;
  cursor: pointer;
  display: flex;
  justify-content: space-between;
}

/* Urgent */
.pd-urgent {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px solid var(--pd-border);
  border-radius: 8px;
  background: var(--pd-surface-card);
}
.pd-urgent.danger {
  border-color: rgba(222, 53, 11, 0.18);
  background: var(--wb-danger-soft, rgba(222, 53, 11, 0.1));
}
.urgent-chip {
  padding: 5px 12px;
  border: 1px solid var(--pd-border);
  border-radius: 20px;
  font-size: 12px;
  cursor: pointer;
  background: var(--pd-surface-card);
  transition: all .15s;
}
.urgent-chip:hover { background: var(--wb-row-hover, #f9fafb); }

/* Tabs */
.pd-tabs {
  display: flex;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--pd-border);
  border-radius: 8px;
  background: var(--pd-surface-high);
  margin-bottom: 14px;
}
.tab {
  padding: 8px 16px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--pd-text-muted);
  font-size: 13px;
  cursor: pointer;
  transition: all .15s;
  position: relative;
}
.tab:hover { color: var(--pd-text); background: rgba(255,255,255,.6); }
.tab.active {
  color: var(--pd-primary);
  border-color: var(--pd-border);
  background: var(--pd-surface-card);
  font-weight: 700;
}
.tab-badge { position:absolute; top:2px; right:2px; background:#c51d13; color:#fff; font-size:9px; padding:1px 4px; border-radius:8px; font-weight:700; }

/* ── Tab 1: Overview ── */
.ov-grid { display:grid; grid-template-columns:1.2fr 1fr; gap:12px; }
.ov-panel {
  background: var(--pd-surface-card);
  border: 1px solid var(--pd-border);
  border-radius: 8px;
  padding: 12px 14px;
  box-shadow: var(--pd-shadow);
}
.panel-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; }
.panel-head h3 { margin:0; font-size:14px; font-weight:700; }
.empty-sm { text-align:center; padding:20px; color:var(--pd-text-muted); font-size:12px; }

.ov-task-list { display:flex; flex-direction:column; gap:6px; }
.ov-task { padding:8px 10px; border-radius:6px; transition:background .15s; cursor:default; }
.ov-task:hover { background:var(--wb-row-hover,#f9fafb); }
.ov-task.overdue { box-shadow:inset 3px 0 0 #c51d13; }
.ov-task.done { opacity:.55; }
.ov-task-top { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.priority-dot { width:7px; height:7px; border-radius:50%; flex-shrink:0; }
.ov-task-title { font-size:13px; font-weight:600; flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ov-status { font-size:11px; font-weight:700; white-space:nowrap; }
.ov-task-meta { display:flex; flex-wrap:wrap; gap:8px; font-size:11px; color:var(--pd-text-muted); margin-top:2px; }
.due-warn { color:#c51d13!important; font-weight:600; }
.ov-task-actions { display:flex; gap:4px; margin-top:4px; }

.ov-right { display:flex; flex-direction:column; gap:12px; }
.ov-case-list { list-style:none; margin:0; padding:0; }
.ov-case { padding:6px 0; border-bottom:1px solid rgba(0,0,0,.04); cursor:pointer; transition:background .15s; }
.ov-case:hover { background:var(--wb-row-hover,#f9fafb); }
.ov-case-name { font-size:13px; font-weight:600; }
.ov-case-party { margin-top:3px; font-size:11px; color:var(--pd-text); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ov-case-party--secondary { color:var(--pd-text-muted); }
.ov-case-meta { display:flex; gap:8px; font-size:11px; color:var(--pd-text-muted); margin-top:2px; }
.ov-case-finance { margin-top:3px; font-size:11px; color:var(--pd-text); }
.ov-case-progress { margin-top:3px; font-size:11px; color:var(--pd-text-muted); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.ov-case-progress--muted { color:var(--pd-text-muted); }

.ov-fu-list,.ov-sched-list { list-style:none; margin:0; padding:0; }
.ov-fu { display:flex; align-items:flex-start; gap:8px; padding:5px 0; border-bottom:1px solid rgba(0,0,0,.04); cursor:pointer; }
.fu-icon { font-size:14px; flex-shrink:0; }
.fu-body { flex:1; min-width:0; }
.fu-action { font-size:12px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.fu-meta { font-size:11px; color:var(--pd-text-muted); }

.ov-sched { display:flex; align-items:flex-start; gap:8px; padding:5px 0; border-bottom:1px solid rgba(0,0,0,.04); cursor:pointer; }
.sched-type { font-size:10px; padding:1px 6px; border-radius:3px; background:var(--pd-primary-soft); color:var(--pd-primary); font-weight:700; white-space:nowrap; }
.sched-body { flex:1; min-width:0; }
.sched-title { font-size:12px; font-weight:600; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.sched-meta { font-size:11px; color:var(--pd-text-muted); }
.sched-overdue .sched-type { background:#fff1f0; color:#c51d13; }
.sched-today .sched-type { background:#fffbe6; color:#d48806; }
.sched-kpi-row { display:flex; gap:8px; font-size:11px; color:var(--pd-text-muted); align-items:center; }
.sched-badge { padding:1px 6px; border-radius:3px; font-weight:600; }
.sched-badge.danger { background:#fff1f0; color:#c51d13; }
.sched-badge.accent { background:#fffbe6; color:#d48806; }

/* ── Tab 2: All Tasks ── */
.kpi-strip { display:grid; grid-template-columns:repeat(6,1fr); gap:6px; margin-bottom:12px; }
.kpi-chip { background:var(--pd-surface-card); border:1px solid var(--pd-border); padding:8px 6px; border-radius:6px; text-align:center; cursor:pointer; transition:all .15s; }
.kpi-chip:hover { background:var(--wb-row-hover,#f9fafb); }
.kpi-chip.active { outline:2px solid rgba(15, 76, 129, 0.22); outline-offset:-2px; border-color:rgba(15, 76, 129, 0.24); }
.kpi-chip-num { display:block; font-size:18px; font-weight:800; }
.kpi-chip-label { display:block; font-size:10px; color:var(--pd-text-muted); }
.kpi-chip.accent .kpi-chip-num { color:var(--pd-primary); }
.kpi-chip.danger .kpi-chip-num { color:#c51d13; }
.tf-bar { display:flex; align-items:center; gap:8px; margin-bottom:10px; }
.tf-label { font-size:14px; font-weight:700; }
.tf-count { font-size:12px; color:var(--pd-text-muted); }

.task-list { display:flex; flex-direction:column; gap:6px; }
.task-card { background:var(--pd-surface-card); border:1px solid var(--pd-border); border-radius:8px; padding:10px 14px; transition:background .15s; box-shadow:var(--pd-shadow); }
.task-card:hover { background:var(--wb-row-hover,#f9fafb); }
.task-card.overdue { box-shadow:inset 3px 0 0 #c51d13; }
.task-card.done { opacity:.55; }
.task-top { display:flex; align-items:center; gap:8px; margin-bottom:3px; flex-wrap:wrap; }
.type-badge { font-size:11px; padding:1px 6px; background:var(--pd-primary-soft); color:var(--pd-primary); border-radius:3px; font-weight:600; white-space:nowrap; }
.task-title { font-size:13px; font-weight:600; flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.status-tag { font-size:11px; font-weight:700; white-space:nowrap; }
.task-meta { display:flex; flex-wrap:wrap; gap:8px; font-size:11px; color:var(--pd-text-muted); margin-bottom:2px; }
.meta-chip { white-space:nowrap; }
.case-no { font-family:'Manrope',monospace; opacity:.7; }
.task-actions { display:flex; gap:4px; margin-top:4px; }
.empty-state { text-align:center; padding:40px; color:var(--pd-text-muted); }
.empty-icon { font-size:36px; margin-bottom:8px; }

/* ── Tab 3: Submissions ── */
.sub-tabs { display:flex; gap:4px; margin-bottom:14px; align-items:center; }
.sub-tab { padding:6px 14px; border:none; background:transparent; color:var(--pd-text-muted); font-size:13px; cursor:pointer; border-bottom:2px solid transparent; transition:all .15s; }
.sub-tab:hover { color:var(--pd-text); }
.sub-tab.active { color:var(--pd-primary); border-bottom-color:var(--pd-primary); font-weight:600; }
.sub-tab-count { font-size:10px; margin-left:4px; padding:1px 5px; background:var(--pd-primary-soft); border-radius:8px; }
.sub-toolbar-action { margin-left:auto; }
.sub-list { display:flex; flex-direction:column; gap:8px; }
.sub-card { background:var(--pd-surface-card); border:1px solid var(--pd-border); border-radius:8px; padding:12px 14px; box-shadow:var(--pd-shadow); }
.sub-top { display:flex; align-items:center; gap:8px; margin-bottom:4px; }
.sub-type { font-size:11px; font-weight:600; }
.sub-no { font-size:11px; font-family:'Manrope',monospace; color:var(--pd-text-muted); }
.sub-badge { font-size:11px; margin-left:auto; font-weight:700; }
.sub-badge.sub-pending { color:#d48806; }
.sub-badge.sub-approved { color:#16a34a; }
.sub-badge.sub-rejected { color:#c51d13; }
.sub-name { margin:0 0 4px; font-size:14px; font-weight:700; }
.sub-meta { display:flex; flex-wrap:wrap; gap:12px; font-size:11px; color:var(--pd-text-muted); }
.sub-reject { margin-top:8px; padding:8px 10px; background:#fff1f0; border-radius:4px; font-size:12px; }
.sub-reject-label { font-weight:700; margin-bottom:2px; }
.sub-actions { display:flex; gap:4px; margin-top:8px; }
.sub-card.sub-rejected { box-shadow:inset 3px 0 0 #c51d13; }

/* ── Tab 4: Stats ── */
.stats-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:12px; }
.stats-card { background:var(--pd-surface-card); border:1px solid var(--pd-border); border-radius:8px; padding:16px; box-shadow:var(--pd-shadow); }
.stats-card h3 { margin:0 0 12px; font-size:14px; }
.stats-row { display:flex; justify-content:space-between; padding:4px 0; font-size:13px; border-bottom:1px solid rgba(0,0,0,.04); }
.stats-row strong { font-weight:700; }
.danger-text { color:#c51d13; }
.success-text { color:#16a34a; }
.stats-bar { height:6px; background:var(--pd-surface-high); border-radius:3px; margin-top:10px; overflow:hidden; }
.bar-done { height:100%; background:var(--pd-primary); border-radius:3px; transition:width .3s; }
.stats-pct { font-size:11px; color:var(--pd-text-muted); margin-top:4px; text-align:right; }

/* ── Approval Modal ── */
.modal-overlay { position:fixed; inset:0; background:rgba(0,0,0,.3); z-index:1000; display:flex; align-items:center; justify-content:center; }
.modal-panel { background:var(--pd-surface-card); border:1px solid var(--pd-border); border-radius:8px; width:520px; max-width:90vw; max-height:80vh; overflow-y:auto; box-shadow:0 8px 32px rgba(0,0,0,.12); }
.modal-header { display:flex; justify-content:space-between; align-items:center; padding:16px 20px; border-bottom:1px solid var(--pd-border); }
.modal-header h3 { margin:0; font-size:15px; font-weight:700; }
.btn-close { background:none; border:none; font-size:18px; color:var(--pd-text-muted); cursor:pointer; }
.modal-body { padding:20px; }
.modal-task-info { font-weight:600; margin-bottom:16px; }
.approval-list { display:flex; flex-direction:column; gap:8px; margin-bottom:16px; }
.approval-card { padding:10px; background:var(--pd-surface-high); border-radius:4px; }
.approval-top { display:flex; justify-content:space-between; }
.approval-status { font-size:11px; font-weight:700; }
.approval-meta { font-size:11px; color:var(--pd-text-muted); margin-top:2px; }
.approval-reason { font-size:12px; margin-top:4px; }
.approval-reason.reject { color:#c51d13; }
.decision-box { border-top:1px solid var(--pd-border); padding-top:16px; }
.form-row { margin-bottom:8px; }
.form-row label { display:block; font-size:11px; color:var(--pd-text-muted); font-weight:600; margin-bottom:3px; }
.form-row textarea { width:100%; padding:6px 10px; border:1px solid var(--pd-border); border-radius:4px; background:var(--pd-surface-card); color:var(--pd-text); font-size:13px; font-family:inherit; box-sizing:border-box; }
.form-row textarea:focus { outline:none; border-color:var(--pd-primary); }
.decision-actions { display:flex; gap:8px; margin-top:8px; }

@media(max-width:900px) {
  .kpi-strip { grid-template-columns:repeat(3,1fr); }
  .ov-grid { grid-template-columns:1fr; }
  .stats-grid { grid-template-columns:1fr; }
}

@media(max-width:700px) {
  .pd-header { flex-direction:column; gap:10px; }
  .pd-tabs { flex-wrap:wrap; }
}
</style>
