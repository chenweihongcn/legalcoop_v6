<script setup lang="ts">
import { ref, onMounted, watch, computed } from 'vue'
import { timelineApi, type TimelineEvent, type TimelineDetail, type StageInfo, type StageTransition } from '../api/timeline'
import { extractApiError } from '../composables/useApiError'
import { getStageLabel } from '../config/caseTypeLabels'
import { normalizeBusinessStageCode } from '../config/caseBusinessStage'
import { TASK_FLOW_STATUS_META, type TaskFlowStatus } from '../types/workflow'

const props = defineProps<{ caseId: string }>()
const emit = defineEmits<{ (e: 'navigate', tab: string, id?: string): void }>()

const events = ref<TimelineEvent[]>([])
const currentStage = ref<StageInfo | null>(null)
const stageHistory = ref<StageTransition[]>([])
const loading = ref(false)
const error = ref('')
const selectedEvent = ref<TimelineDetail | null>(null)
const detailLoading = ref(false)
const filterType = ref('')

// ── Milestone form ──
const showMilestone = ref(false)
const milestoneForm = ref({ title: '', content: '', category: 'GENERAL' })
const milestoneSubmitting = ref(false)

// ── Type labels ──
const typeLabels: Record<string, string> = {
  CASE_CREATED: '案件创建', CASE_STAGE_CHANGED: '阶段变更', CASE_ARCHIVED: '案件归档',
  CASE_CLOSED: '案件结案', CASE_UPDATED: '案件更新',
  STATUS_CHANGE: '状态变更', STAGE_CHANGE: '阶段变更',
  MILESTONE: '里程碑',
  CLUE_CREATED: '新增线索', CLUE_UPDATED: '更新线索',
  TRACK_CREATED: '调查轨迹',
  EVIDENCE_CREATE: '登记证据', EVIDENCE_VIEW: '查看证据',
  DOCUMENT_CREATE: '新建文书', DOCUMENT_VIEW: '查看文书', DOCUMENT_STATUS_UPDATE: '文书状态变更',
  FILE_PRESIGN_UPLOAD: '上传文件', FILE_COMPLETE: '上传完成',
  TASK_CREATED: '创建任务', TASK_ACCEPTED: '接收任务', TASK_COMPLETED: '完成任务',
  TASK_REVIEWED: '审核任务', TASK_REJECTED: '退回任务',
  FUND_RECEIPT: '资金入账', FUND_EXPENSE: '费用支出', FUND_ALLOCATION: '资金分配',
  FUND_RECEIVED: '案款到账', FUND_FROM_ASSET: '财产回款', FUND_CONFIRMED: '回款确认', FUND_REJECTED: '回款驳回', FUND_ALLOCATED: '案款分配',
  SUBJECT_ADDED: '新增当事人', GRAPH_EDGE_ADDED: '新增关系',
  COLLAB_NOTE: '协作备注', COURT_CONTACT: '法院联络', NOTE_CREATED: '添加备注',
  TASK_UPDATED: '任务更新',
  ALERT_CREATED: '创建提醒', ALERT_UPDATED: '提醒变更',
  GRAPH_VIEW: '图谱查看',
}

const typeIcons: Record<string, string> = {
  CASE_CREATED: '📋', CASE_STAGE_CHANGED: '🔄', CASE_ARCHIVED: '📦', CASE_CLOSED: '✅', CASE_UPDATED: '✏️',
  STATUS_CHANGE: '🔄', STAGE_CHANGE: '🔄',
  MILESTONE: '🏁',
  CLUE_CREATED: '🔍', CLUE_UPDATED: '🔍', TRACK_CREATED: '🗺️',
  EVIDENCE_CREATE: '📎', EVIDENCE_VIEW: '👁️',
  DOCUMENT_CREATE: '📄', DOCUMENT_VIEW: '👁️', DOCUMENT_STATUS_UPDATE: '📄',
  FILE_PRESIGN_UPLOAD: '📤', FILE_COMPLETE: '✅',
  TASK_CREATED: '📌', TASK_ACCEPTED: '▶️', TASK_COMPLETED: '✔️', TASK_REVIEWED: '🔎', TASK_REJECTED: '↩️',
  FUND_RECEIPT: '💰', FUND_EXPENSE: '💸', FUND_ALLOCATION: '💱',
  FUND_RECEIVED: '💰', FUND_FROM_ASSET: '🏠', FUND_CONFIRMED: '✅', FUND_REJECTED: '❌', FUND_ALLOCATED: '💱',
  SUBJECT_ADDED: '👤', GRAPH_EDGE_ADDED: '🔗',
  COLLAB_NOTE: '💬', COURT_CONTACT: '🏛️', NOTE_CREATED: '💬',
  TASK_UPDATED: '📝',
  ALERT_CREATED: '🔔', ALERT_UPDATED: '🔔',
  GRAPH_VIEW: '🕸️',
}

const typeColors: Record<string, string> = {
  CASE_CREATED: '#007aff', CASE_STAGE_CHANGED: '#ff3b30', CASE_ARCHIVED: '#8e8e93', CASE_CLOSED: '#34c759', CASE_UPDATED: '#007aff',
  STATUS_CHANGE: '#ff3b30', STAGE_CHANGE: '#ff3b30',
  MILESTONE: '#af52de',
  CLUE_CREATED: '#ff9500', CLUE_UPDATED: '#ff9500', TRACK_CREATED: '#34c759',
  EVIDENCE_CREATE: '#ff2d55', EVIDENCE_VIEW: '#8e8e93',
  DOCUMENT_CREATE: '#5856d6', DOCUMENT_VIEW: '#8e8e93', DOCUMENT_STATUS_UPDATE: '#af52de',
  FILE_PRESIGN_UPLOAD: '#30b0c7', FILE_COMPLETE: '#34c759',
  TASK_CREATED: '#007aff', TASK_ACCEPTED: '#34c759', TASK_COMPLETED: '#22c55e', TASK_REVIEWED: '#5856d6', TASK_REJECTED: '#ff3b30',
  FUND_RECEIPT: '#34c759', FUND_EXPENSE: '#ff9500', FUND_ALLOCATION: '#5856d6',
  FUND_RECEIVED: '#34c759', FUND_FROM_ASSET: '#ff9500', FUND_CONFIRMED: '#34c759', FUND_REJECTED: '#ff3b30', FUND_ALLOCATED: '#5856d6',
  SUBJECT_ADDED: '#007aff', GRAPH_EDGE_ADDED: '#30b0c7',
  COLLAB_NOTE: '#30b0c7', COURT_CONTACT: '#5856d6', NOTE_CREATED: '#30b0c7',
  TASK_UPDATED: '#007aff',
  ALERT_CREATED: '#ff9500', ALERT_UPDATED: '#ff9500',
  GRAPH_VIEW: '#5856d6',
}

const sourceTypeLabels: Record<string, string> = {
  CASE: '案件', CLUE: '线索', TRACK: '调查', EVIDENCE: '证据',
  DOCUMENT: '文书', FILE: '文件', TASK: '任务', FUND: '资金',
  COLLAB: '协作', NOTE: '备注', MILESTONE: '里程碑', GRAPH: '图谱',
  COURT: '法院', USER: '用户', ALERT: '提醒',
}

const legacyTaskStatusLabels: Record<string, string> = {
  PENDING: '待开始',
  ASSIGNED: '待接收',
  WORKING: '进行中',
  SUBMITTED: '已提交',
  REVIEW: '审核中',
  DONE: '已完成',
  REJECTED: '已退回',
  RETURNED: '已退回',
  ACTIVE: '处理中',
  PROCESSING: '处理中',
  STARTED: '已启动',
}

const resultLabels: Record<string, string> = {
  SUCCESS: '成功', OK: '成功', FAIL: '失败', ERROR: '错误', DENIED: '拒绝',
}

const milestoneCategories = [
  { value: 'GENERAL', label: '一般记录' },
  { value: 'COURT', label: '法院沟通' },
  { value: 'NEGOTIATE', label: '协商/和解' },
  { value: 'VISIT', label: '实地走访' },
  { value: 'KEY_EVENT', label: '关键节点' },
]

// ── Important event types (get highlighted) ──
const importantTypes = new Set(['CASE_STAGE_CHANGED', 'CASE_ARCHIVED', 'CASE_CLOSED', 'MILESTONE', 'TASK_COMPLETED', 'FUND_RECEIPT'])

// ── Computed ──
const typeOptions = computed(() => {
  const seen = new Set(events.value.map(e => e.type))
  return Array.from(seen).map(t => ({ value: t, label: typeLabels[t] ?? t }))
})

const filteredEvents = computed(() => {
  if (!filterType.value) return events.value
  return events.value.filter(e => e.type === filterType.value)
})

// Group events by date
const groupedEvents = computed(() => {
  const groups: { label: string; date: string; events: TimelineEvent[] }[] = []
  const today = new Date().toISOString().substring(0, 10)
  const yesterday = new Date(Date.now() - 86400000).toISOString().substring(0, 10)
  let currentDate = ''

  for (const ev of filteredEvents.value) {
    const evDate = ev.occurredAt?.substring(0, 10) || ''
    if (evDate !== currentDate) {
      currentDate = evDate
      let label = evDate
      if (evDate === today) label = '今天'
      else if (evDate === yesterday) label = '昨天'
      else {
        const d = new Date(evDate)
        label = `${d.getMonth() + 1}月${d.getDate()}日`
        if (d.getFullYear() !== new Date().getFullYear()) {
          label = `${d.getFullYear()}年${label}`
        }
      }
      groups.push({ label, date: evDate, events: [] })
    }
    groups[groups.length - 1]!.events.push(ev)
  }
  return groups
})

function getTaskStatusLabel(code?: string | null): string {
  const key = String(code || '').trim().toUpperCase()
  if (!key) return ''
  const meta = TASK_FLOW_STATUS_META[key as TaskFlowStatus]
  if (meta) return meta.label
  return legacyTaskStatusLabels[key] || key
}

function humanizeTimelineText(value?: string | null): string {
  const raw = String(value || '').trim()
  if (!raw) return ''
  return raw.replace(/([:：]\s*)([A-Z][A-Z0-9_]+)/g, (full, separator, code) => {
    const statusLabel = getTaskStatusLabel(code)
    if (statusLabel && statusLabel !== code) return `${separator}${statusLabel}`

    const businessStageCode = normalizeBusinessStageCode(code)
    if (businessStageCode) {
      const stageLabel = allStages.find((stage) => stage.code === businessStageCode)?.label || getStageLabel(code)
      if (stageLabel && stageLabel !== code) return `${separator}${stageLabel}`
    }

    const stageLabel = getStageLabel(code)
    if (stageLabel && stageLabel !== code) return `${separator}${stageLabel}`
    return full
  })
}

// ── API ──
async function fetchTimeline() {
  loading.value = true; error.value = ''
  try {
    const resp = await timelineApi.listTimeline(props.caseId, { size: 100 })
    events.value = resp.events
    currentStage.value = resp.currentStage
    stageHistory.value = resp.stageHistory
  }
  catch (e: unknown) { const info = extractApiError(e); error.value = info.message }
  finally { loading.value = false }
}

async function showDetail(ev: TimelineEvent) {
  detailLoading.value = true
  try { selectedEvent.value = await timelineApi.getTimelineEvent(props.caseId, ev.eventId) }
  catch { /* ignore */ }
  finally { detailLoading.value = false }
}

async function submitMilestone() {
  if (!milestoneForm.value.title.trim()) return
  milestoneSubmitting.value = true
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.post(`/api/tenant/cases/${props.caseId}/milestones`, {
      title: milestoneForm.value.title,
      content: milestoneForm.value.content,
      category: milestoneForm.value.category,
    })
    showMilestone.value = false
    milestoneForm.value = { title: '', content: '', category: 'GENERAL' }
    await fetchTimeline()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '记录失败' }
  finally { milestoneSubmitting.value = false }
}

function navigateToSource(ev: TimelineEvent | TimelineDetail) {
  const tabMap: Record<string, string> = {
    CLUE: 'clues', EVIDENCE: 'evidence', DOCUMENT: 'files', FILE: 'files',
    TASK: 'tasks', FUND: 'funds', COLLAB: 'collaboration', GRAPH: 'graph',
  }
  const tab = tabMap[ev.sourceType]
  if (tab) emit('navigate', tab, ev.sourceId)
}

function isStageChange(ev: TimelineEvent) {
  return ['CASE_STAGE_CHANGED', 'CASE_ARCHIVED', 'CASE_CLOSED', 'STATUS_CHANGE', 'STAGE_CHANGE'].includes(ev.type)
}

// ── Stage Progress Bar ──
const allStages = [
  { code: 'PRE_PROCEDURE_NOT_STARTED', label: '前置程序启动前', short: '前置启动前' },
  { code: 'PRE_PROCEDURE_ONGOING', label: '前置程序进行中', short: '前置进行中' },
  { code: 'PRE_EXECUTION', label: '执前准备', short: '执前准备' },
  { code: 'EXECUTION_APPLICATION', label: '执行立案中', short: '执行立案' },
  { code: 'FIRST_ENFORCEMENT', label: '首次执行中', short: '首次执行' },
  { code: 'POST_TERMINATION_THIS_TIME_MANAGING', label: '终本续管中', short: '终本续管' },
  { code: 'RESTORED_ENFORCEMENT', label: '恢复执行中', short: '恢复执行' },
  { code: 'POST_TERMINATED_EXECUTION', label: '执行终结', short: '执行终结' },
]

const normalizedCurrentStageCode = computed(() => normalizeBusinessStageCode(currentStage.value?.code) || '')
const currentStageDisplayLabel = computed(() => {
  const normalized = normalizedCurrentStageCode.value
  if (normalized) {
    return allStages.find((stage) => stage.code === normalized)?.label || getStageLabel(normalized)
  }
  return getStageLabel(currentStage.value?.code || '') || currentStage.value?.code || ''
})

const currentStageIndex = computed(() => {
  if (!normalizedCurrentStageCode.value) return -1
  return allStages.findIndex(s => s.code === normalizedCurrentStageCode.value)
})

watch(() => props.caseId, fetchTimeline)
onMounted(fetchTimeline)
</script>

<template>
  <div class="timeline-tab">
    <!-- ── Stage Progress Bar (Macro Timeline) ── -->
    <div class="stage-progress-bar" v-if="currentStage">
      <div class="progress-header">
        <span class="progress-title">📊 案件阶段进展</span>
        <span class="progress-current" v-if="currentStage">当前：{{ currentStageDisplayLabel }}</span>
      </div>
      <div class="progress-track">
        <div
          v-for="(stage, idx) in allStages" :key="stage.code"
          class="progress-node"
          :class="{
            completed: idx < currentStageIndex,
            active: idx === currentStageIndex,
            pending: idx > currentStageIndex
          }"
        >
          <div class="node-dot">
            <span v-if="idx < currentStageIndex" class="dot-check">✓</span>
            <span v-else-if="idx === currentStageIndex" class="dot-pulse"></span>
            <span v-else class="dot-empty"></span>
          </div>
          <div class="node-label">{{ stage.short }}</div>
          <div class="node-connector" v-if="idx < allStages.length - 1" :class="{ filled: idx < currentStageIndex }"></div>
        </div>
      </div>
    </div>

    <div class="tab-header">
      <h3>📅 时间线</h3>
      <div class="header-actions">
        <button class="btn-milestone" @click="showMilestone = true">🏁 记录里程碑</button>
        <select v-model="filterType" class="filter-select">
          <option value="">全部类型</option>
          <option v-for="t in typeOptions" :key="t.value" :value="t.value">{{ t.label }}</option>
        </select>
        <span class="event-count">{{ filteredEvents.length }} 条活动</span>
      </div>
    </div>

    <div v-if="error" class="error-banner">{{ error }}</div>
    <div v-if="loading" class="loading-state"><div class="spinner"></div><span>加载中...</span></div>

    <!-- Grouped Timeline -->
    <div v-else-if="groupedEvents.length" class="timeline-groups">
      <div v-for="group in groupedEvents" :key="group.date" class="date-group">
        <div class="date-label">
          <span class="date-text">{{ group.label }}</span>
          <span class="date-line"></span>
        </div>

        <div class="timeline-list">
          <div v-for="(ev, idx) in group.events" :key="ev.eventId">
            <!-- Stage change separator -->
            <div v-if="isStageChange(ev)" class="stage-separator">
              <div class="sep-line"></div>
              <span class="sep-badge">🔄 {{ ev.title }}</span>
              <div class="sep-line"></div>
            </div>

            <div
              class="timeline-item"
              :class="{ important: importantTypes.has(ev.type), milestone: ev.type === 'MILESTONE' }"
              @click="showDetail(ev)"
            >
              <div class="tl-line">
                <div class="tl-dot" :style="{ background: typeColors[ev.type] ?? '#8e8e93' }">
                  <span class="tl-icon">{{ typeIcons[ev.type] ?? '•' }}</span>
                </div>
                <div v-if="idx < group.events.length - 1" class="tl-connector"></div>
              </div>
              <div class="tl-content">
                <div class="tl-header">
                  <span class="tl-type-tag" :style="{ background: (typeColors[ev.type] ?? '#8e8e93') + '18', color: typeColors[ev.type] ?? '#8e8e93' }">
                    {{ typeLabels[ev.type] ?? ev.type }}
                  </span>
                  <span class="tl-time">{{ ev.occurredAt?.substring(11, 16) }}</span>
                </div>
                <div class="tl-title">{{ humanizeTimelineText(ev.title) }}</div>
                <div v-if="ev.summary" class="tl-summary" :class="{ sensitive: ev.sensitive }">{{ humanizeTimelineText(ev.summary) }}</div>
                <div class="tl-meta">
                  <span v-if="ev.operatorName || ev.operatorId">👤 {{ ev.operatorName || ev.operatorId }}</span>
                  <span v-if="ev.sourceType" class="tl-source" @click.stop="navigateToSource(ev)">
                    {{ sourceTypeLabels[ev.sourceType] ?? ev.sourceType }}
                    <span class="jump-icon">↗</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div v-else class="empty-state">
      <span class="empty-icon">📭</span>
      <p>暂无活动记录</p>
      <p class="empty-hint">案件的操作将自动记录在此，您也可以手动记录里程碑</p>
    </div>

    <!-- Milestone Modal -->
    <div v-if="showMilestone" class="modal-overlay" @click.self="showMilestone = false">
      <div class="modal-box">
        <h3>🏁 记录里程碑</h3>
        <p class="modal-desc">记录案件的重要节点，如与法官通话、收到裁定书、实地走访等</p>
        <div class="form-block">
          <label>类别</label>
          <select v-model="milestoneForm.category">
            <option v-for="c in milestoneCategories" :key="c.value" :value="c.value">{{ c.label }}</option>
          </select>
        </div>
        <div class="form-block">
          <label>标题 *</label>
          <input v-model="milestoneForm.title" placeholder="如：与法官张XX电话沟通执行方案" />
        </div>
        <div class="form-block">
          <label>详细记录</label>
          <textarea v-model="milestoneForm.content" rows="3" placeholder="具体情况记录..."></textarea>
        </div>
        <div class="modal-actions">
          <button class="btn-primary" :disabled="milestoneSubmitting || !milestoneForm.title.trim()" @click="submitMilestone">
            {{ milestoneSubmitting ? '记录中...' : '✓ 记录' }}
          </button>
          <button class="btn-cancel" @click="showMilestone = false">取消</button>
        </div>
      </div>
    </div>

    <!-- Detail Sidebar -->
    <Transition name="slide">
      <div v-if="selectedEvent || detailLoading" class="detail-sidebar" @click.self="selectedEvent = null">
        <div class="detail-panel">
          <div v-if="detailLoading" class="loading-state"><div class="spinner"></div></div>
          <template v-else-if="selectedEvent">
            <div class="detail-header">
              <h4>{{ typeIcons[selectedEvent.type] ?? '' }} {{ selectedEvent.title }}</h4>
              <button class="btn-close" @click="selectedEvent = null">✕</button>
            </div>
            <div class="detail-body">
              <div class="detail-row"><span class="dlabel">类型</span><span class="dvalue">
                <span class="tl-type-tag" :style="{ background: (typeColors[selectedEvent.type] ?? '#8e8e93') + '18', color: typeColors[selectedEvent.type] ?? '#8e8e93' }">
                  {{ typeLabels[selectedEvent.type] ?? selectedEvent.type }}
                </span>
              </span></div>
              <div class="detail-row"><span class="dlabel">时间</span><span class="dvalue">{{ selectedEvent.occurredAt?.substring(0, 19).replace('T', ' ') }}</span></div>
              <div class="detail-row" v-if="selectedEvent.summary"><span class="dlabel">摘要</span><span class="dvalue" :class="{ sensitive: selectedEvent.sensitive }">{{ selectedEvent.summary }}</span></div>
              <div class="detail-row" v-if="selectedEvent.operatorName || selectedEvent.operatorId"><span class="dlabel">操作人</span><span class="dvalue">{{ selectedEvent.operatorName || selectedEvent.operatorId }}</span></div>
              <div class="detail-row" v-if="selectedEvent.sourceType">
                <span class="dlabel">来源</span>
                <span class="dvalue tl-source" @click="navigateToSource(selectedEvent!)">
                  {{ sourceTypeLabels[selectedEvent.sourceType] ?? selectedEvent.sourceType }}
                  <span class="jump-icon">↗</span>
                </span>
              </div>
              <div class="detail-row" v-if="selectedEvent.resultCode"><span class="dlabel">结果</span><span class="dvalue">{{ resultLabels[selectedEvent.resultCode] ?? selectedEvent.resultCode }}</span></div>
              <div v-if="selectedEvent.sensitive" class="detail-row"><span class="dlabel">敏感</span><span class="dvalue" style="color:#ff3b30">是</span></div>
              <div v-if="selectedEvent.extra && !((selectedEvent.extra as Record<string,unknown>)['redacted'])" class="detail-extra">
                <span class="dlabel">详情数据</span>
                <pre>{{ JSON.stringify(selectedEvent.extra, null, 2) }}</pre>
              </div>
            </div>
          </template>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.timeline-tab { position: relative; }
.tab-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; flex-wrap: wrap; gap: 8px; }
.tab-header h3 { font-size: 18px; font-weight: 700; margin: 0; }
.header-actions { display: flex; align-items: center; gap: 10px; }

.btn-milestone {
  background: linear-gradient(135deg, rgba(175,82,222,0.15), rgba(88,86,214,0.15));
  color: #af52de; border: 1px solid rgba(175,82,222,0.3); border-radius: 8px;
  padding: 6px 14px; font-size: 12px; font-weight: 600; cursor: pointer; transition: all 0.15s;
}
.btn-milestone:hover { background: linear-gradient(135deg, rgba(175,82,222,0.25), rgba(88,86,214,0.25)); }

.filter-select { padding: 5px 10px; border: 1px solid var(--color-border, #333); border-radius: 6px; background: var(--color-surface, #1e1e1e); color: var(--color-text, #fff); font-size: 12px; }
.event-count { font-size: 12px; color: var(--color-text-secondary, #aaa); }
.error-banner { background: rgba(255,59,48,0.12); color: #ff3b30; padding: 8px 12px; border-radius: 8px; margin-bottom: 12px; font-size: 13px; }
.loading-state { display: flex; align-items: center; justify-content: center; gap: 10px; padding: 40px; color: var(--color-text-secondary, #aaa); }
.spinner { width: 20px; height: 20px; border: 2px solid rgba(88,86,214,0.2); border-top-color: #5856d6; border-radius: 50%; animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

/* ── Date Groups ── */
.date-group { margin-bottom: 8px; }
.date-label { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; margin-top: 4px; }
.date-text {
  font-size: 12px; font-weight: 700; color: var(--color-text-secondary, #aaa);
  background: var(--color-surface, #1e1e1e); padding: 3px 12px; border-radius: 12px;
  white-space: nowrap; border: 1px solid var(--color-border, #333);
}
.date-line { flex: 1; height: 1px; background: var(--color-border, #333); }

/* ── Stage Separator ── */
.stage-separator { display: flex; align-items: center; gap: 10px; margin: 12px 0; padding: 0 30px; }
.sep-line { flex: 1; height: 2px; background: linear-gradient(90deg, transparent, #ff3b30, transparent); }
.sep-badge {
  font-size: 12px; font-weight: 700; color: #ff3b30;
  background: rgba(255,59,48,0.08); padding: 4px 14px; border-radius: 16px;
  border: 1px solid rgba(255,59,48,0.2); white-space: nowrap;
}

/* ── Timeline Items ── */
.timeline-list { display: flex; flex-direction: column; }
.timeline-item { display: flex; gap: 12px; cursor: pointer; padding: 4px 0; transition: background 0.15s; border-radius: 8px; }
.timeline-item:hover .tl-content { background: var(--color-surface, #1e1e1e); }
.timeline-item.important .tl-content { border-left: 3px solid; border-image: linear-gradient(180deg, #ff3b30, #ff9500) 1; }
.timeline-item.milestone .tl-content { background: rgba(175,82,222,0.05); border: 1px solid rgba(175,82,222,0.15); border-radius: 10px; }

.tl-line { display: flex; flex-direction: column; align-items: center; width: 32px; flex-shrink: 0; }
.tl-dot {
  width: 28px; height: 28px; border-radius: 50%; flex-shrink: 0; margin-top: 4px;
  display: flex; align-items: center; justify-content: center;
}
.tl-icon { font-size: 14px; filter: brightness(0) invert(1); }
.tl-connector { width: 2px; flex: 1; background: var(--color-border, #333); min-height: 16px; }

.tl-content { flex: 1; padding: 8px 14px; border-radius: 8px; transition: all 0.15s; }
.tl-header { display: flex; align-items: center; gap: 8px; margin-bottom: 3px; }
.tl-type-tag { font-size: 11px; padding: 2px 8px; border-radius: 6px; font-weight: 600; }
.tl-time { font-size: 11px; color: var(--color-text-secondary, #aaa); margin-left: auto; }
.tl-title { font-size: 14px; font-weight: 600; margin-bottom: 2px; line-height: 1.4; }
.tl-summary { font-size: 13px; color: var(--color-text-secondary, #aaa); margin-bottom: 4px; line-height: 1.5; }
.tl-summary.sensitive { color: #ff3b30; font-style: italic; }
.tl-meta { display: flex; gap: 12px; font-size: 11px; color: var(--color-text-secondary, #aaa); align-items: center; }
.tl-source { cursor: pointer; display: inline-flex; align-items: center; gap: 2px; transition: color 0.15s; }
.tl-source:hover { color: #5856d6; }
.jump-icon { font-size: 10px; opacity: 0.5; }

/* ── Empty ── */
.empty-state { text-align: center; padding: 60px 20px; }
.empty-icon { font-size: 48px; display: block; margin-bottom: 12px; }
.empty-state p { font-size: 14px; color: var(--color-text-secondary, #aaa); margin: 4px 0; }
.empty-hint { font-size: 12px !important; }

/* ── Modal ── */
.modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 100; display: flex; align-items: center; justify-content: center; }
.modal-box {
  background: var(--color-bg, #121212); border: 1px solid rgba(175,82,222,0.2); border-radius: 16px;
  padding: 28px; width: 480px; max-width: 90vw; max-height: 80vh; overflow-y: auto;
}
.modal-box h3 { font-size: 18px; font-weight: 700; margin: 0 0 4px; color: #af52de; }
.modal-desc { font-size: 12px; color: var(--color-text-secondary, #aaa); margin: 0 0 16px; }
.form-block { margin-bottom: 12px; }
.form-block label { display: block; font-size: 12px; color: var(--color-text-secondary, #aaa); font-weight: 600; margin-bottom: 4px; }
.form-block input, .form-block textarea, .form-block select {
  width: 100%; padding: 8px 10px; border: 1px solid var(--color-border, #333); border-radius: 6px;
  background: var(--color-surface, #1e1e1e); color: var(--color-text, #fff); font-size: 13px; font-family: inherit;
}
.form-block textarea { resize: vertical; }
.form-block select { max-width: 200px; }
.modal-actions { display: flex; gap: 10px; margin-top: 16px; }
.btn-primary { padding: 8px 20px; border: none; border-radius: 8px; background: #af52de; color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-cancel { padding: 8px 20px; border: 1px solid var(--color-border, #333); border-radius: 8px; background: transparent; color: var(--color-text, #fff); font-size: 13px; cursor: pointer; }

/* ── Detail Sidebar ── */
.detail-sidebar { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); z-index: 100; display: flex; justify-content: flex-end; }
.detail-panel {
  width: 440px; max-width: 90vw; background: var(--color-bg, #121212); height: 100vh;
  overflow-y: auto; padding: 24px; box-shadow: -4px 0 24px rgba(0,0,0,0.3);
  border-left: 1px solid var(--color-border, #333);
}
.detail-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; gap: 12px; }
.detail-header h4 { font-size: 16px; font-weight: 700; margin: 0; line-height: 1.4; }
.btn-close { background: none; border: none; font-size: 18px; cursor: pointer; color: var(--color-text-secondary, #aaa); flex-shrink: 0; }
.detail-body { display: flex; flex-direction: column; gap: 12px; }
.detail-row { display: flex; gap: 10px; font-size: 13px; align-items: flex-start; }
.dlabel { color: var(--color-text-secondary, #aaa); min-width: 60px; flex-shrink: 0; font-weight: 500; }
.dvalue { flex: 1; }
.sensitive { color: #ff3b30; font-style: italic; }
.detail-extra { margin-top: 8px; }
.detail-extra .dlabel { display: block; margin-bottom: 6px; }
.detail-extra pre {
  background: var(--color-surface, #1e1e1e); border: 1px solid var(--color-border, #333); border-radius: 8px;
  padding: 10px; font-size: 11px; overflow-x: auto; font-family: 'JetBrains Mono', monospace; line-height: 1.5;
}

/* Slide transition */
.slide-enter-active, .slide-leave-active { transition: opacity 0.2s; }
.slide-enter-active .detail-panel, .slide-leave-active .detail-panel { transition: transform 0.25s ease; }
.slide-enter-from { opacity: 0; }
.slide-enter-from .detail-panel { transform: translateX(100%); }
.slide-leave-to { opacity: 0; }
.slide-leave-to .detail-panel { transform: translateX(100%); }

/* ── Stage Progress Bar ── */
.stage-progress-bar {
  background: var(--color-surface-container-lowest, #ffffff);
  border: 1px solid var(--color-border, #e0e0e0);
  border-radius: 12px;
  padding: 16px 20px;
  margin-bottom: 16px;
}
.progress-header {
  display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;
}
.progress-title { font-size: 13px; font-weight: 700; color: var(--color-text, #1a1a1a); }
.progress-current {
  font-size: 12px; color: #0037d0; font-weight: 600;
  background: rgba(0,55,208,0.08); padding: 2px 10px; border-radius: 10px;
}
.progress-track {
  display: flex; align-items: flex-start; position: relative;
}
.progress-node {
  flex: 1; display: flex; flex-direction: column; align-items: center; position: relative; min-width: 0;
}
.node-dot {
  width: 24px; height: 24px; border-radius: 50%; display: flex; align-items: center; justify-content: center;
  font-size: 12px; z-index: 1; transition: all 0.3s;
}
.progress-node.completed .node-dot {
  background: linear-gradient(135deg, #0037d0, #1b4dff); color: #fff;
}
.progress-node.active .node-dot {
  background: #fff; border: 2.5px solid #0037d0;
  box-shadow: 0 0 0 4px rgba(0,55,208,0.15);
}
.progress-node.pending .node-dot {
  background: var(--color-surface, #f0f0f0); border: 2px solid var(--color-border, #d0d0d0);
}
.dot-check { font-size: 11px; font-weight: 700; }
.dot-pulse {
  width: 8px; height: 8px; border-radius: 50%; background: #0037d0;
  animation: pulse-dot 1.5s ease-in-out infinite;
}
@keyframes pulse-dot {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.5; transform: scale(0.7); }
}
.dot-empty { width: 6px; height: 6px; border-radius: 50%; background: var(--color-border, #d0d0d0); }
.node-label {
  font-size: 10px; color: var(--color-text-secondary, #888); text-align: center;
  margin-top: 6px; line-height: 1.3; word-break: keep-all; max-width: 72px;
}
.progress-node.active .node-label { color: #0037d0; font-weight: 700; }
.progress-node.completed .node-label { color: var(--color-text, #1a1a1a); font-weight: 600; }
.node-connector {
  position: absolute; top: 12px; left: calc(50% + 12px); right: calc(-50% + 12px);
  height: 2px; background: var(--color-border, #d0d0d0); z-index: 0;
}
.node-connector.filled { background: linear-gradient(90deg, #0037d0, #1b4dff); }
</style>
