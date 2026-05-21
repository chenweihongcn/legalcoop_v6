<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { taskCenterApi, approvalApi, type TaskCenterItem, type TaskMySummary, type ApprovalItem } from '../api/tasks'
import { extractApiError } from '../composables/useApiError'
import {
  TASK_FLOW_STATUS_META, TASK_TYPE_META, TASK_PRIORITY_META,
  type TaskFlowStatus, type TaskType, type TaskPriority,
} from '../types/workflow'

const router = useRouter()
const tasks = ref<TaskCenterItem[]>([])
const summary = ref<TaskMySummary>({ todayTodo: 0, weekDue: 0, overdue: 0, pendingApproval: 0, returnedForFix: 0, totalReminder: 0 })
const loading = ref(false)
const error = ref('')
const activeFilter = ref<'all' | 'today' | 'week' | 'overdue' | 'review' | 'rejected'>('all')

const approvalOpen = ref(false)
const approvalTask = ref<TaskCenterItem | null>(null)
const approvalList = ref<ApprovalItem[]>([])
const approvalLoading = ref(false)
const approvalSubmitting = ref(false)
const approvalComment = ref('')
const rejectReason = ref('')

function getStatusMeta(status: string) {
  const meta = TASK_FLOW_STATUS_META[status as TaskFlowStatus]
  if (meta) return meta
  const fb: Record<string, { label: string; color: string; icon: string }> = {
    PENDING: { label: '待处理', color: '#94a3b8', icon: '⚪' },
    ASSIGNED: { label: '待接收', color: '#f59e0b', icon: '📨' },
    WORKING: { label: '进行中', color: '#2563eb', icon: '🔄' },
    SUBMITTED: { label: '已提交', color: '#0ea5e9', icon: '📤' },
    REVIEW: { label: '审核中', color: '#7c3aed', icon: '👁' },
    DONE: { label: '已完成', color: '#16a34a', icon: '✅' },
    REJECTED: { label: '已退回', color: '#dc2626', icon: '↩' },
    IN_PROGRESS: { label: '进行中', color: '#2563eb', icon: '🔄' },
    COMPLETED: { label: '已完成', color: '#16a34a', icon: '✅' },
    CANCELLED: { label: '已取消', color: '#9ca3af', icon: '🚫' },
  }
  return fb[status] || { label: status, color: '#6b7280', icon: '📌' }
}
function getPriorityMeta(p: string) {
  return TASK_PRIORITY_META[p as TaskPriority] || { label: p, color: '#6b7280', weight: 25 }
}
function getTaskTypeLabel(tt: string) {
  const meta = TASK_TYPE_META[tt as TaskType]
  return meta ? `${meta.icon} ${meta.label}` : tt
}
function isTerminal(s: string) { return ['DONE', 'COMPLETED', 'CANCELLED', 'CLOSED'].includes(s) }
function isOverdue(t: TaskCenterItem) { return !!t.dueAt && new Date(t.dueAt) < new Date() && !isTerminal(t.status) }

const now = new Date()
const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
const weekEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7)

const todayTasks = computed(() => tasks.value.filter(t => !isTerminal(t.status) && t.dueAt && new Date(t.dueAt) < todayEnd))
const weekTasks = computed(() => tasks.value.filter(t => !isTerminal(t.status) && t.dueAt && new Date(t.dueAt) >= todayEnd && new Date(t.dueAt) < weekEnd))
const overdueTasks = computed(() => tasks.value.filter(t => isOverdue(t)))
const pendingReviewTasks = computed(() => tasks.value.filter(t => ['SUBMITTED', 'REVIEW', 'PENDING_REVIEW'].includes(t.status)))
const rejectedTasks = computed(() => tasks.value.filter(t => ['REJECTED', 'RETURNED'].includes(t.status)))

const filteredTasks = computed(() => {
  switch (activeFilter.value) {
    case 'today': return todayTasks.value
    case 'week': return weekTasks.value
    case 'overdue': return overdueTasks.value
    case 'review': return pendingReviewTasks.value
    case 'rejected': return rejectedTasks.value
    default: return tasks.value
  }
})

async function loadData() {
  loading.value = true; error.value = ''
  try {
    const [list, sum] = await Promise.all([
      taskCenterApi.listMy({ pageNo: 1, pageSize: 100 }),
      taskCenterApi.summary(),
    ])
    tasks.value = Array.isArray(list) ? list : (list as any).items || []
    summary.value = sum
  } catch (e: unknown) { error.value = extractApiError(e).message }
  finally { loading.value = false }
}

async function quickAction(t: TaskCenterItem) {
  try {
    if (t.status === 'ASSIGNED' || t.status === 'PENDING_ACCEPT') {
      await taskCenterApi.patchStatus(t.taskId, { status: 'WORKING' })
    } else if (['WORKING', 'IN_PROGRESS', 'REJECTED', 'RETURNED'].includes(t.status)) {
      await taskCenterApi.patchStatus(t.taskId, { status: 'SUBMITTED' })
    } else if (['SUBMITTED', 'REVIEW', 'PENDING_REVIEW'].includes(t.status)) {
      openApprovalModal(t); return
    }
    await loadData()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '操作失败' }
}

function actionLabel(status: string) {
  if (status === 'ASSIGNED' || status === 'PENDING_ACCEPT') return '📥 接收'
  if (status === 'WORKING' || status === 'IN_PROGRESS') return '📤 提交审核'
  if (status === 'REJECTED' || status === 'RETURNED') return '🔄 重新提交'
  if (['SUBMITTED', 'REVIEW', 'PENDING_REVIEW'].includes(status)) return '👁 审批'
  return ''
}

function gotoTaskCase(t: TaskCenterItem) {
  if (t.caseId) router.push({ path: `/app/cases/${t.caseId}`, query: { tab: 'tasks' } })
}

async function openApprovalModal(task: TaskCenterItem) {
  if (!task.caseId) return
  approvalOpen.value = true
  approvalTask.value = task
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
  const target = currentPendingApproval.value
  if (!target) return
  approvalSubmitting.value = true
  try {
    await approvalApi.approve(target.approvalId, { comment: approvalComment.value.trim() || undefined })
    closeApproval(); await loadData()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '审批失败' }
  finally { approvalSubmitting.value = false }
}
async function doReject() {
  const target = currentPendingApproval.value
  if (!target) return
  if (!rejectReason.value.trim()) { error.value = '请填写退回原因'; return }
  approvalSubmitting.value = true
  try {
    await approvalApi.reject(target.approvalId, { reason: rejectReason.value.trim() })
    closeApproval(); await loadData()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '退回失败' }
  finally { approvalSubmitting.value = false }
}

onMounted(loadData)
</script>

<template>
  <div class="my-tasks-page theme-ops-density">
    <div class="page-header">
      <h1 class="page-title">我的任务</h1>
      <span class="page-subtitle">专注任务处理与流转</span>
    </div>
    <div v-if="error" class="error-banner" @click="error = ''">{{ error }} <span class="dismiss-x">✕</span></div>
    <div class="kpi-strip">
      <div class="kpi-card" :class="{ active: activeFilter === 'all' }" @click="activeFilter = 'all'"><div class="kpi-num">{{ tasks.length }}</div><div class="kpi-label">全部任务</div></div>
      <div class="kpi-card accent" :class="{ active: activeFilter === 'today' }" @click="activeFilter = 'today'"><div class="kpi-num">{{ summary.todayTodo }}</div><div class="kpi-label">今日待办</div></div>
      <div class="kpi-card" :class="{ active: activeFilter === 'week' }" @click="activeFilter = 'week'"><div class="kpi-num">{{ summary.weekDue }}</div><div class="kpi-label">本周临期</div></div>
      <div class="kpi-card" :class="{ danger: summary.overdue > 0, active: activeFilter === 'overdue' }" @click="activeFilter = 'overdue'"><div class="kpi-num">{{ summary.overdue }}</div><div class="kpi-label">已逾期</div></div>
      <div class="kpi-card" :class="{ active: activeFilter === 'review' }" @click="activeFilter = 'review'"><div class="kpi-num">{{ summary.pendingApproval }}</div><div class="kpi-label">待审批</div></div>
      <div class="kpi-card" :class="{ danger: summary.returnedForFix > 0, active: activeFilter === 'rejected' }" @click="activeFilter = 'rejected'"><div class="kpi-num">{{ summary.returnedForFix }}</div><div class="kpi-label">退回补正</div></div>
    </div>
    <div v-if="loading" class="loading-state">加载中...</div>
    <template v-else>
      <div class="filter-bar">
        <span class="filter-label">{{ { all: '全部任务', today: '今日待办', week: '本周临期', overdue: '已逾期', review: '待审批', rejected: '退回补正' }[activeFilter] }}</span>
        <span class="filter-count">{{ filteredTasks.length }} 条</span>
      </div>
      <div v-if="filteredTasks.length" class="task-list">
        <div v-for="t in filteredTasks" :key="t.taskId" class="task-card" :class="{ overdue: isOverdue(t), done: isTerminal(t.status) }">
          <div class="task-top">
            <span class="priority-dot" :style="{ background: getPriorityMeta(t.priority).color }"></span>
            <span class="type-badge">{{ getTaskTypeLabel(t.taskType) }}</span>
            <span class="task-title">{{ t.title }}</span>
            <span class="status-tag" :style="{ color: getStatusMeta(t.status).color }">{{ getStatusMeta(t.status).icon }} {{ getStatusMeta(t.status).label }}</span>
          </div>
          <div class="task-meta">
            <span v-if="t.caseTitle" class="meta-chip">📁 {{ t.caseTitle }}</span>
            <span v-if="t.caseNo" class="meta-chip case-no">{{ t.caseNo }}</span>
            <span v-if="t.dueAt" class="meta-chip" :class="{ 'due-warn': isOverdue(t) }">📅 {{ t.dueAt?.substring(0, 10) }}</span>
            <span v-if="t.note" class="meta-chip" :title="t.note">💬 {{ t.note?.substring(0, 30) }}</span>
          </div>
          <div class="task-actions">
            <button v-if="actionLabel(t.status)" class="btn-act primary" @click="quickAction(t)">{{ actionLabel(t.status) }}</button>
            <button class="btn-act" @click="gotoTaskCase(t)">📂 进入案件</button>
          </div>
        </div>
      </div>
      <div v-else class="empty-state"><div class="empty-icon">📋</div><div>{{ activeFilter === 'all' ? '暂无任务' : '该分类暂无任务' }}</div></div>
    </template>
    <Teleport to="body">
      <div v-if="approvalOpen" class="modal-overlay" @click.self="closeApproval">
        <div class="modal-panel">
          <div class="modal-header"><h3>审批面板</h3><button class="btn-close" @click="closeApproval">✕</button></div>
          <div class="modal-body">
            <div class="modal-task-info">任务：{{ approvalTask?.title }}</div>
            <div v-if="approvalLoading" class="loading-state">加载审批数据...</div>
            <template v-else>
              <div v-if="approvalList.length" class="approval-list">
                <div v-for="a in approvalList" :key="a.approvalId" class="approval-card">
                  <div class="approval-top"><strong>{{ a.actionLabel }}</strong><span class="approval-status" :style="{ color: getStatusMeta(a.status).color }">{{ a.status }}</span></div>
                  <div class="approval-meta">{{ a.createdAt ? new Date(a.createdAt).toLocaleString() : '' }}</div>
                  <div v-if="a.submitReason" class="approval-reason">提交说明：{{ a.submitReason }}</div>
                  <div v-if="a.rejectReason" class="approval-reason reject">退回原因：{{ a.rejectReason }}</div>
                </div>
              </div>
              <p v-else class="empty-small">暂无审批记录</p>
              <div v-if="currentPendingApproval" class="decision-box">
                <div class="form-row"><label>审批意见</label><textarea v-model="approvalComment" rows="2" placeholder="审批意见（通过可选）"></textarea></div>
                <div class="form-row"><label>退回原因</label><textarea v-model="rejectReason" rows="2" placeholder="退回原因（退回必填）"></textarea></div>
                <div class="decision-actions">
                  <button class="btn-primary" :disabled="approvalSubmitting" @click="doApprove">{{ approvalSubmitting ? '处理中...' : '✅ 审批通过' }}</button>
                  <button class="btn-danger" :disabled="approvalSubmitting" @click="doReject">↩ 退回补正</button>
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
.my-tasks-page{position:relative;color:var(--on-surface);font-family:'PingFang SC','Manrope',sans-serif}
.page-header{display:flex;align-items:center;gap:8px;margin-bottom:16px}
.page-title{margin:0;font-size:22px;font-weight:800}
.page-subtitle{font-size:12px;color:var(--text-secondary,#586579)}
.error-banner{background:var(--surface-container-lowest);color:var(--tertiary_container,#c51d13);padding:8px 12px;border-radius:var(--radius-default,4px);margin-bottom:12px;font-size:.875rem;cursor:pointer;display:flex;justify-content:space-between}
.dismiss-x{opacity:.5}
.loading-state{text-align:center;padding:40px;color:var(--text-secondary)}
.kpi-strip{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-bottom:16px}
.kpi-card{background:var(--surface-container-lowest,#fff);padding:12px 10px;border-radius:var(--radius-default,4px);text-align:center;cursor:pointer;transition:all .15s}
.kpi-card:hover{background:var(--surface-container-high,#dfe8ff)}
.kpi-card.active{outline:2px solid var(--primary,#0037d0);outline-offset:-2px}
.kpi-num{font-size:22px;font-weight:800;color:var(--on-surface);line-height:1.2}
.kpi-label{font-size:11px;color:var(--text-secondary,#586579);margin-top:2px}
.kpi-card.accent .kpi-num{color:var(--primary,#0037d0)}
.kpi-card.danger .kpi-num{color:var(--tertiary_container,#c51d13)}
.filter-bar{display:flex;align-items:center;gap:8px;margin-bottom:12px}
.filter-label{font-size:15px;font-weight:700}
.filter-count{font-size:12px;color:var(--text-secondary)}
.task-list{display:flex;flex-direction:column;gap:6px}
.task-card{background:var(--surface-container-lowest,#fff);border-radius:var(--radius-default,4px);padding:12px 14px;transition:background .15s}
.task-card:hover{background:var(--surface-container-high,#dfe8ff)}
.task-card.overdue{box-shadow:inset 3px 0 0 var(--tertiary_container,#c51d13)}
.task-card.done{opacity:.6}
.task-top{display:flex;align-items:center;gap:8px;margin-bottom:4px;flex-wrap:wrap}
.priority-dot{width:7px;height:7px;border-radius:50%;flex-shrink:0}
.type-badge{font-size:11px;padding:1px 6px;background:var(--surface-container-high,#dfe8ff);color:var(--primary,#0037d0);border-radius:3px;font-weight:600;white-space:nowrap}
.task-title{font-size:13px;font-weight:600;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.status-tag{font-size:11px;font-weight:700;white-space:nowrap}
.task-meta{display:flex;flex-wrap:wrap;gap:8px;font-size:11px;color:var(--text-secondary);margin-bottom:2px}
.meta-chip{white-space:nowrap}
.case-no{font-family:'Manrope',monospace;opacity:.7}
.due-warn{color:var(--tertiary_container,#c51d13)!important;font-weight:600}
.overdue-badge{background:var(--tertiary_container,#c51d13);color:#fff;padding:0 4px;border-radius:3px;font-size:10px;margin-left:4px}
.soon-badge{background:#f59e0b;color:#fff;padding:0 4px;border-radius:3px;font-size:10px;margin-left:4px}
.task-actions{display:flex;gap:4px;margin-top:6px}
.btn-act{padding:4px 12px;border:1px solid var(--border-default,#e0e2e6);border-radius:var(--radius-default,4px);background:var(--surface-container-lowest,#fff);cursor:pointer;font-size:11px;font-weight:500;transition:all .15s}
.btn-act:hover{background:var(--surface-container-high,#dfe8ff)}
.btn-act.primary{color:var(--primary,#0037d0);border-color:var(--primary)}
.empty-state{text-align:center;padding:40px;color:var(--text-secondary)}
.empty-icon{font-size:36px;margin-bottom:8px}
.empty-small{text-align:center;color:var(--text-secondary);font-size:12px;padding:12px 0}
.modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,.3);z-index:1000;display:flex;align-items:center;justify-content:center}
.modal-panel{background:var(--surface-container-lowest,#fff);border-radius:8px;width:520px;max-width:90vw;max-height:80vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,.12)}
.modal-header{display:flex;justify-content:space-between;align-items:center;padding:16px 20px;border-bottom:1px solid var(--border-default,#e0e2e6)}
.modal-header h3{margin:0;font-size:15px;font-weight:700}
.btn-close{background:none;border:none;font-size:18px;color:var(--text-secondary);cursor:pointer}
.modal-body{padding:20px}
.modal-task-info{font-weight:600;margin-bottom:16px}
.approval-list{display:flex;flex-direction:column;gap:8px;margin-bottom:16px}
.approval-card{padding:10px;background:var(--surface-container-high,#dfe8ff);border-radius:var(--radius-default,4px)}
.approval-top{display:flex;justify-content:space-between}
.approval-status{font-size:11px;font-weight:700}
.approval-meta{font-size:11px;color:var(--text-secondary);margin-top:2px}
.approval-reason{font-size:12px;margin-top:4px}
.approval-reason.reject{color:var(--tertiary_container,#c51d13)}
.decision-box{border-top:1px solid var(--border-default,#e0e2e6);padding-top:16px}
.form-row{margin-bottom:8px}
.form-row label{display:block;font-size:11px;color:var(--text-secondary);font-weight:600;margin-bottom:3px}
.form-row textarea{width:100%;padding:6px 10px;border:1px solid var(--border-default,#e0e2e6);border-radius:var(--radius-default,4px);background:var(--surface-container-lowest,#fff);color:var(--on-surface);font-size:13px;font-family:inherit;box-sizing:border-box}
.form-row textarea:focus{outline:none;border-color:var(--primary,#0037d0)}
.decision-actions{display:flex;gap:8px;margin-top:8px}
.btn-primary{background:var(--button-primary-bg,#0037d0);color:#fff;border:none;border-radius:var(--radius-default,4px);min-height:32px;padding:0 16px;cursor:pointer;font-size:13px;font-weight:600}
.btn-primary:disabled{opacity:.5}
.btn-danger{background:var(--tertiary_container,#c51d13);color:#fff;border:none;border-radius:var(--radius-default,4px);min-height:32px;padding:0 16px;cursor:pointer;font-size:13px;font-weight:600}
.btn-danger:disabled{opacity:.5}
@media(max-width:900px){.kpi-strip{grid-template-columns:repeat(3,1fr)}}
</style>
