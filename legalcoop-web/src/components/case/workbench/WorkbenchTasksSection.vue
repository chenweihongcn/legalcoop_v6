<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { alertApi, taskApi, type AlertItem, type TaskListItem } from '../../../api/tasks'
import { timelineApi, type TimelineEvent } from '../../../api/timeline'
import WorkbenchDataTable, { type WorkbenchTableColumn } from './WorkbenchDataTable.vue'
import WorkbenchInfoMatrix from './WorkbenchInfoMatrix.vue'
import WorkbenchSectionHint from './WorkbenchSectionHint.vue'
import WorkbenchSection from './WorkbenchSection.vue'
import WorkbenchStatusBadge from './WorkbenchStatusBadge.vue'
import { dash, formatDate, priorityTone, taskStatusTone, toNumber } from './workbenchShared'

const props = defineProps<{
  caseId: string
  approvals?: Array<{
    approvalId: string
    title: string
    actionLabel?: string
    status: 'PENDING' | 'APPROVED' | 'REJECTED'
    updatedAt: string
  }>
}>()

const emit = defineEmits<{
  (e: 'navigate', tab: string): void
}>()

const loading = ref(false)
const tasks = ref<TaskListItem[]>([])
const alerts = ref<AlertItem[]>([])
const timeline = ref<TimelineEvent[]>([])

function taskStatusLabel(value?: string | null): string {
  const code = String(value || '').trim().toUpperCase()
  const labels: Record<string, string> = {
    PENDING: '待开始',
    PENDING_REVIEW: '待审核',
    REVIEWING: '审核中',
    IN_PROGRESS: '进行中',
    WORKING: '进行中',
    STARTED: '已启动',
    ACTIVE: '处理中',
    PROCESSING: '处理中',
    COMPLETED: '已完成',
    DONE: '已完成',
    CLOSED: '已关闭',
    CANCELLED: '已取消',
    REJECTED: '已退回',
    OVERDUE: '已逾期',
  }
  return labels[code] || '处理中'
}

function priorityLabel(value?: string | null): string {
  const code = String(value || '').trim().toUpperCase()
  const labels: Record<string, string> = {
    HIGH: '高优先',
    MEDIUM: '中优先',
    NORMAL: '普通',
    LOW: '低优先',
    URGENT: '紧急',
  }
  return labels[code] || '普通'
}

function alertLevelLabel(value?: string | null): string {
  const code = String(value || '').trim().toUpperCase()
  const labels: Record<string, string> = {
    HIGH: '高风险',
    MEDIUM: '中风险',
    LOW: '提示',
    INFO: '提示',
  }
  return labels[code] || '提示'
}

function sourceTypeLabel(value?: string | null): string {
  const code = String(value || '').trim().toUpperCase()
  const labels: Record<string, string> = {
    CASE: '案件',
    TASK: '任务',
    DOCUMENT: '文书',
    EVIDENCE: '证据',
    FUND: '资金',
    SYSTEM: '系统',
  }
  return labels[code] || '系统'
}

function normalizeTimelineText(value?: string | null): string {
  const raw = String(value || '').trim()
  if (!raw) return ''
  return raw.replace(/([:：]\s*)([A-Z][A-Z0-9_]+)/g, (full, separator, code) => {
    const label = taskStatusLabel(code)
    if (label === '处理中' && !['ACTIVE', 'PROCESSING', 'WORKING'].includes(code)) return full
    return `${separator}${label}`
  })
}

const overdueCount = computed(() => tasks.value.filter((item) => {
  const status = String(item.status || '').toUpperCase()
  if (status === 'OVERDUE') return true
  if (!item.dueAt) return false
  return new Date(item.dueAt).getTime() < Date.now() && !['COMPLETED', 'DONE', 'CLOSED', 'CANCELLED'].includes(status)
}).length)

const pendingApprovalCount = computed(() => (props.approvals || []).filter((item) => item.status === 'PENDING').length)

const summaryRows = computed(() => [[
  { label: '未完任务', value: String(tasks.value.filter((item) => !['COMPLETED', 'DONE', 'CLOSED', 'CANCELLED'].includes(String(item.status || '').toUpperCase())).length) },
  { label: '逾期任务', value: String(overdueCount.value) },
  { label: '待审批', value: String(pendingApprovalCount.value) },
  { label: '系统预警', value: String(alerts.value.length) },
]])

const taskRows = computed(() => tasks.value
  .slice()
  .sort((left, right) => {
    const leftTime = left.dueAt ? new Date(left.dueAt).getTime() : Number.MAX_SAFE_INTEGER
    const rightTime = right.dueAt ? new Date(right.dueAt).getTime() : Number.MAX_SAFE_INTEGER
    return leftTime - rightTime
  })
  .map((item) => ({
    id: item.taskId,
    title: item.title || '未命名任务',
    status: item.status,
    priority: item.priority,
    assigneeName: item.assigneeName || '未分配负责人',
    dueAt: formatDate(item.dueAt),
    note: dash(item.note || item.resultSummary),
  })))

const timelineRows = computed(() => timeline.value.slice(0, 10).map((item) => ({
  id: item.eventId,
  title: dash(normalizeTimelineText(item.title), '案件节点'),
  summary: dash(normalizeTimelineText(item.summary)),
  occurredAt: formatDate(item.occurredAt),
  operatorName: item.operatorName || '系统',
  sourceType: sourceTypeLabel(item.sourceType),
})))

const hasTimelineRows = computed(() => timelineRows.value.length > 0)
const hasTaskRows = computed(() => taskRows.value.length > 0)
const showTaskHint = computed(() => !loading.value && !hasTimelineRows.value && !hasTaskRows.value && alerts.value.length === 0 && pendingApprovalCount.value === 0)

const taskColumns: WorkbenchTableColumn[] = [
  { key: 'title', label: '任务名称' },
  { key: 'status', label: '任务状态', width: '96px', align: 'center' },
  { key: 'priority', label: '优先级', width: '96px', align: 'center' },
  { key: 'assigneeName', label: '负责人', width: '110px', align: 'center' },
  { key: 'dueAt', label: '计划完成日期', width: '110px', align: 'center' },
  { key: 'note', label: '任务详情', width: '260px' },
]

const timelineColumns: WorkbenchTableColumn[] = [
  { key: 'title', label: '节点名称' },
  { key: 'summary', label: '节点内容' },
  { key: 'occurredAt', label: '完成日期', width: '110px', align: 'center' },
  { key: 'operatorName', label: '经手人', width: '100px', align: 'center' },
  { key: 'sourceType', label: '来源', width: '100px', align: 'center' },
]

async function fetchSection() {
  loading.value = true
  const [taskResult, alertResult, timelineResult] = await Promise.allSettled([
    taskApi.list(props.caseId),
    alertApi.list(props.caseId),
    timelineApi.listTimeline(props.caseId),
  ])
  tasks.value = taskResult.status === 'fulfilled' ? taskResult.value : []
  alerts.value = alertResult.status === 'fulfilled' ? alertResult.value : []
  timeline.value = timelineResult.status === 'fulfilled' ? timelineResult.value.events || [] : []
  loading.value = false
}

watch(() => props.caseId, fetchSection)
onMounted(fetchSection)
</script>

<template>
  <WorkbenchSection id="wb-tasks" number-label="十、" title="案件节点与待办任务" icon="🗓" action-label="进入任务面板" @action="emit('navigate', 'tasks')">
    <WorkbenchInfoMatrix :rows="summaryRows" />
    <p v-if="alerts.length > 0" class="wbt-alerts">当前预警：{{ alerts.slice(0, 3).map((item) => `${alertLevelLabel(item.severity)}·${item.title}`).join('；') }}</p>
    <div v-if="loading || hasTimelineRows" class="wbt-group">
      <h3 class="wbt-title">（一）案件关键节点</h3>
      <WorkbenchDataTable :columns="timelineColumns" :rows="timelineRows" :empty-text="loading ? '加载案件节点中…' : '暂无案件关键节点'" />
    </div>
    <div v-if="loading || hasTaskRows" class="wbt-group">
      <h3 class="wbt-title">（二）待办任务清单</h3>
      <WorkbenchDataTable :columns="taskColumns" :rows="taskRows" :empty-text="loading ? '加载待办任务中…' : '暂无待办任务'">
        <template #cell-status="{ row }">
          <WorkbenchStatusBadge :label="taskStatusLabel(row.status)" :tone="taskStatusTone(row.status)" />
        </template>
        <template #cell-priority="{ row }">
          <WorkbenchStatusBadge :label="priorityLabel(row.priority)" :tone="priorityTone(row.priority)" />
        </template>
      </WorkbenchDataTable>
    </div>
    <WorkbenchSectionHint v-if="showTaskHint" text="当前案件尚未形成待推进任务或关键节点更新。" />
  </WorkbenchSection>
</template>

<style scoped>
.wbt-group + .wbt-group {
  margin-top: 16px;
}

.wbt-title {
  margin: 12px 0 8px;
  font-size: 14px;
  font-weight: 700;
  color: var(--wb-text-body, #344054);
}

.wbt-alerts {
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--wb-danger, #de350b);
}
</style>