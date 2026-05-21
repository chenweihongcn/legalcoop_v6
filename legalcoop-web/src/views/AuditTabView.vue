<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { extractApiError } from '../composables/useApiError'
import '../styles/workbench-ledger.css'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'

const props = defineProps<{ caseId: string }>()

interface AuditEvent {
  auditId: string; actionCode: string; targetType: string; targetId: string;
  operatorId: string; operatorName: string; actorRoleCode: string | null;
  resultCode: string; requestId: string; reason: string | null;
  createdAt: string; summary: string; detailJson: Record<string, unknown> | null;
}

// ── Config ──
const actionLabels: Record<string, string> = {
  CASE_CREATED: '创建项目', CASE_CREATE: '创建项目', CASE_UPDATE: '更新项目',
  CASE_VIEW: '查看项目', CASE_LIST_VIEW: '查看项目列表', CASE_DELETE: '删除项目',
  CLUE_CREATED: '新增线索', CLUE_UPDATED: '更新线索', CLUE_STATUS: '线索状态变更',
  TRACK_CREATED: '新增轨迹', TRACK_CREATE: '新增轨迹',
  EVIDENCE_CREATE: '登记证据', EVIDENCE_VIEW: '查看证据',
  DOCUMENT_CREATE: '新建文书', DOCUMENT_VIEW: '查看文书', DOCUMENT_STATUS_UPDATE: '文书状态变更',
  FILE_PRESIGN_UPLOAD: '上传文件', FILE_COMPLETE: '上传完成', FILE_PRESIGN_DOWNLOAD: '下载文件',
  TASK_CREATE: '新建任务', TASK_UPDATE: '更新任务', ALERT_VIEW: '查看预警',
  TIMELINE_VIEW: '查看时间线', TIMELINE_EVENT_VIEW: '查看活动',
  GRAPH_VIEW: '查看图谱', USER_LIST_VIEW: '查看用户列表',
  COLLAB_CREATE: '新增协作', COLLAB_VIEW: '查看协作',
  FUND_CREATE: '案款操作', FUND_VIEW: '查看案款',
}
const actionIcons: Record<string, string> = {
  CASE_CREATED: '📂', CASE_CREATE: '📂', CASE_UPDATE: '✏️', CASE_VIEW: '👁',
  CASE_LIST_VIEW: '📋', CASE_DELETE: '🗑️',
  CLUE_CREATED: '🔍', CLUE_UPDATED: '🔍', CLUE_STATUS: '🔄',
  TRACK_CREATED: '📍', TRACK_CREATE: '📍',
  EVIDENCE_CREATE: '📎', EVIDENCE_VIEW: '📎',
  DOCUMENT_CREATE: '📝', DOCUMENT_VIEW: '📝', DOCUMENT_STATUS_UPDATE: '📝',
  FILE_PRESIGN_UPLOAD: '⬆️', FILE_COMPLETE: '✅', FILE_PRESIGN_DOWNLOAD: '⬇️',
  TASK_CREATE: '✅', TASK_UPDATE: '✅', ALERT_VIEW: '⚠️',
  GRAPH_VIEW: '🕸', USER_LIST_VIEW: '👥',
  COLLAB_CREATE: '🤝', FUND_CREATE: '💰',
}
const roleLabels: Record<string, string> = {
  team_admin: '团队管理', team_lead: '团队主管', senior_lawyer: '资深律师',
  assistant_lawyer: '初级律师', paralegal: '律师助理', platform_admin: '平台管理',
}
const resultConfig: Record<string, { label: string; icon: string; color: string }> = {
  SUCCESS: { label: '成功', icon: '✅', color: '#34c759' },
  OK: { label: '成功', icon: '✅', color: '#34c759' },
  FAILURE: { label: '失败', icon: '❌', color: '#ff3b30' },
  DENIED: { label: '拒绝', icon: '⚠️', color: '#ff9500' },
  ERROR: { label: '错误', icon: '❌', color: '#ff3b30' },
}
const sensitiveActions = new Set(['CASE_DELETE', 'FILE_PRESIGN_DOWNLOAD', 'DOCUMENT_STATUS_UPDATE', 'CLUE_STATUS', 'CASE_UPDATE'])

// ── State ──
const events = ref<AuditEvent[]>([])
const loading = ref(false)
const error = ref('')
const selectedEvent = ref<AuditEvent | null>(null)
const filterAction = ref('')
const filterOperator = ref('')
const filterResult = ref('')

// ── Computed ──
const filteredEvents = computed(() => {
  let list = events.value
  if (filterAction.value) list = list.filter(e => e.actionCode === filterAction.value)
  if (filterOperator.value) list = list.filter(e => e.operatorId === filterOperator.value)
  if (filterResult.value) list = list.filter(e => e.resultCode === filterResult.value)
  return list
})

const stats = computed(() => {
  const s = { total: events.value.length, success: 0, failure: 0, denied: 0, operators: new Set<string>(), actions: new Map<string,number>() }
  for (const ev of events.value) {
    if (ev.resultCode === 'SUCCESS' || ev.resultCode === 'OK') s.success++
    else if (ev.resultCode === 'FAILURE' || ev.resultCode === 'ERROR') s.failure++
    else if (ev.resultCode === 'DENIED') s.denied++
    s.operators.add(ev.operatorId)
    s.actions.set(ev.actionCode, (s.actions.get(ev.actionCode)||0) + 1)
  }
  return s
})

const topActions = computed(() => {
  return [...stats.value.actions.entries()]
    .sort((a,b) => b[1]-a[1]).slice(0, 5)
    .map(([code, count]) => ({ code, label: actionLabels[code]||code, count }))
})

const actionOptions = computed(() => {
  const seen = new Set(events.value.map(e => e.actionCode))
  return Array.from(seen).map(a => ({ value: a, label: actionLabels[a] ?? a })).sort((a,b) => a.label.localeCompare(b.label))
})

const operatorOptions = computed(() => {
  const seen = new Map<string,string>()
  for (const e of events.value) seen.set(e.operatorId, e.operatorName || e.operatorId)
  return Array.from(seen.entries()).map(([id, name]) => ({ value: id, label: name }))
})

const resultOptions = computed(() => {
  const seen = new Set(events.value.map(e => e.resultCode))
  return Array.from(seen).map(r => ({ value: r, label: resultConfig[r]?.label || r }))
})

// Group events by date
const groupedEvents = computed(() => {
  const groups: { date: string; events: AuditEvent[] }[] = []
  let currentDate = ''
  for (const ev of filteredEvents.value) {
    const d = ev.createdAt?.substring(0, 10) || 'Unknown'
    if (d !== currentDate) {
      currentDate = d
      groups.push({ date: d, events: [] })
    }
    groups[groups.length-1]!.events.push(ev)
  }
  return groups
})

// Activity heatmap (last 7 days)
const activityDays = computed(() => {
  const days: { date: string; count: number; label: string }[] = []
  const now = new Date()
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86400000)
    const ds = d.toISOString().substring(0, 10)
    const weekday = ['日','一','二','三','四','五','六'][d.getDay()]
    const count = events.value.filter(e => e.createdAt?.startsWith(ds)).length
    days.push({ date: ds, count, label: `周${weekday}` })
  }
  return days
})
const maxDayCount = computed(() => Math.max(1, ...activityDays.value.map(d => d.count)))
const recentActivityCount = computed(() => activityDays.value.reduce((sum, day) => sum + day.count, 0))

const auditDashboardMetrics = computed(() => [
  {
    key: 'total',
    label: '总操作',
    value: String(stats.value.total),
    note: `${filteredEvents.value.length} 条当前可见`,
  },
  {
    key: 'success',
    label: '成功记录',
    value: String(stats.value.success),
    note: stats.value.success ? '成功完成的操作日志' : '当前无成功记录',
    tone: stats.value.success ? 'success' : undefined,
  },
  {
    key: 'failure',
    label: '失败记录',
    value: String(stats.value.failure),
    note: stats.value.failure ? '包含失败或错误日志' : '当前无失败记录',
    tone: stats.value.failure ? 'danger' : undefined,
  },
  {
    key: 'denied',
    label: '拒绝记录',
    value: String(stats.value.denied),
    note: stats.value.denied ? '含权限拒绝或审核拒绝' : '当前无拒绝记录',
    tone: stats.value.denied ? 'warning' : undefined,
  },
  {
    key: 'operators',
    label: '操作人',
    value: String(stats.value.operators.size),
    note: '参与当前案件操作的成员数',
  },
  {
    key: 'recent',
    label: '近7天活跃',
    value: String(recentActivityCount.value),
    note: recentActivityCount.value ? `单日峰值 ${maxDayCount.value} 条` : '近7天无审计活动',
    tone: recentActivityCount.value ? 'info' : undefined,
  },
])

// ── API ──
async function fetchAudit() {
  loading.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/cases/${props.caseId}/audit-events`, { params: { size: 200 } })
    events.value = (res.data.data || []).map((e: any) => ({
      ...e, actorRoleCode: e.actorRoleCode || null, detailJson: e.detailJson || null,
    }))
    if (events.value.length && !selectedEvent.value) selectedEvent.value = events.value[0] ?? null
  } catch (e: unknown) { const info = extractApiError(e); error.value = info.message }
  finally { loading.value = false }
}

function selectEvent(ev: AuditEvent) { selectedEvent.value = ev }
function fmtTime(s: string | null) { return s ? s.substring(11, 16) : '' }
function fmtDateTime(s: string | null) { return s ? s.substring(0, 19).replace('T', ' ') : '' }
function fmtDateLabel(s: string) {
  const today = new Date().toISOString().substring(0, 10)
  const yest = new Date(Date.now() - 86400000).toISOString().substring(0, 10)
  if (s === today) return '今天'
  if (s === yest) return '昨天'
  return s.substring(5)
}
function isSensitive(code: string) { return sensitiveActions.has(code) }
function clearFilters() { filterAction.value = ''; filterOperator.value = ''; filterResult.value = '' }

watch(() => props.caseId, fetchAudit)
onMounted(fetchAudit)
</script>

<template>
  <div class="audit-center theme-ops-density theme-workbench-ledger">
    <div class="audit-summary" v-if="stats.total">
      <WorkbenchDashboardStrip :metrics="auditDashboardMetrics" />
      <div class="activity-card">
        <div class="activity-label">近7天活跃</div>
        <div class="activity-bars">
          <div v-for="d in activityDays" :key="d.date" class="activity-day">
            <div class="bar-wrap"><div class="bar-fill" :style="{ height: (d.count / maxDayCount * 100) + '%' }"></div></div>
            <span class="day-label">{{ d.label }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- Top actions chips -->
    <div class="top-actions" v-if="topActions.length">
      <span class="top-label">高频操作:</span>
      <span v-for="ta in topActions" :key="ta.code" class="top-chip"
            :class="{ active: filterAction === ta.code }"
            @click="filterAction = filterAction === ta.code ? '' : ta.code">
        {{ ta.label }} <strong>{{ ta.count }}</strong>
      </span>
    </div>

    <!-- Filter bar -->
    <div class="filter-bar">
      <select v-model="filterAction"><option value="">全部操作</option>
        <option v-for="a in actionOptions" :key="a.value" :value="a.value">{{ a.label }}</option>
      </select>
      <select v-model="filterOperator"><option value="">全部操作人</option>
        <option v-for="o in operatorOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
      </select>
      <select v-model="filterResult"><option value="">全部结果</option>
        <option v-for="r in resultOptions" :key="r.value" :value="r.value">{{ r.label }}</option>
      </select>
      <span class="filter-count">{{ filteredEvents.length }} / {{ events.length }} 条</span>
      <button v-if="filterAction||filterOperator||filterResult" class="btn-clear" @click="clearFilters">✕ 清除</button>
    </div>

    <div v-if="error" class="error-banner">{{ error }}</div>
    <div v-if="loading" class="loading-state">加载中...</div>

    <!-- Split layout -->
    <div v-else class="audit-split">
      <!-- LEFT: Timeline -->
      <div class="audit-timeline">
        <div v-if="!filteredEvents.length" class="timeline-empty">暂无审计记录</div>
        <div v-for="group in groupedEvents" :key="group.date" class="timeline-group">
          <div class="group-date">{{ fmtDateLabel(group.date) }}</div>
          <div v-for="ev in group.events" :key="ev.auditId"
               class="timeline-item" :class="{ active: selectedEvent?.auditId === ev.auditId, sensitive: isSensitive(ev.actionCode) }"
               @click="selectEvent(ev)">
            <div class="tl-dot" :style="{ background: resultConfig[ev.resultCode]?.color || '#8e8e93' }"></div>
            <div class="tl-content">
              <div class="tl-top">
                <span class="tl-icon">{{ actionIcons[ev.actionCode] || '📌' }}</span>
                <span class="tl-action">{{ actionLabels[ev.actionCode] || ev.actionCode }}</span>
                <span class="tl-time">{{ fmtTime(ev.createdAt) }}</span>
              </div>
              <div class="tl-bottom">
                <span class="tl-operator">{{ ev.operatorName || ev.operatorId }}</span>
                <span class="tl-result" :style="{ color: resultConfig[ev.resultCode]?.color }">
                  {{ resultConfig[ev.resultCode]?.icon || '' }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- RIGHT: Detail -->
      <div class="audit-detail">
        <template v-if="selectedEvent">
          <div class="detail-header">
            <span class="detail-icon">{{ actionIcons[selectedEvent.actionCode] || '📌' }}</span>
            <div>
              <h4>{{ actionLabels[selectedEvent.actionCode] || selectedEvent.actionCode }}</h4>
              <span class="detail-time">{{ fmtDateTime(selectedEvent.createdAt) }}</span>
            </div>
            <span class="detail-result-badge"
                  :style="{ background: (resultConfig[selectedEvent.resultCode]?.color || '#8e8e93') + '20',
                            color: resultConfig[selectedEvent.resultCode]?.color || '#8e8e93' }">
              {{ resultConfig[selectedEvent.resultCode]?.icon }} {{ resultConfig[selectedEvent.resultCode]?.label || selectedEvent.resultCode }}
            </span>
          </div>

          <div class="detail-grid">
            <div class="dg-row">
              <span class="dg-label">操作人</span>
              <span class="dg-value">
                {{ selectedEvent.operatorName || selectedEvent.operatorId }}
                <span v-if="selectedEvent.actorRoleCode" class="role-tag">
                  {{ roleLabels[selectedEvent.actorRoleCode] || selectedEvent.actorRoleCode }}
                </span>
              </span>
            </div>
            <div class="dg-row">
              <span class="dg-label">操作对象</span>
              <span class="dg-value mono">{{ selectedEvent.targetType }}:{{ selectedEvent.targetId }}</span>
            </div>
            <div class="dg-row">
              <span class="dg-label">请求ID</span>
              <span class="dg-value mono">{{ selectedEvent.requestId || '—' }}</span>
            </div>
            <div class="dg-row" v-if="selectedEvent.reason || selectedEvent.summary">
              <span class="dg-label">摘要</span>
              <span class="dg-value">{{ selectedEvent.summary || selectedEvent.reason }}</span>
            </div>
          </div>

          <!-- Sensitive warning -->
          <div v-if="isSensitive(selectedEvent.actionCode)" class="sensitive-banner">
            ⚠️ 此操作属于<strong>敏感操作</strong>，已记录完整审计日志
          </div>

          <!-- Detail JSON -->
          <div v-if="selectedEvent.detailJson && Object.keys(selectedEvent.detailJson).length" class="detail-json">
            <h5>📋 详情数据</h5>
            <pre>{{ JSON.stringify(selectedEvent.detailJson, null, 2) }}</pre>
          </div>
        </template>

        <div v-else class="detail-empty">
          <div class="empty-icon">🛡️</div>
          <div>选择一条记录查看审计详情</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.audit-center { display: flex; flex-direction: column; height: 100%; gap: 12px; color: var(--wb-text-body, #344054); }
.audit-summary { display: flex; flex-direction: column; gap: 12px; }

/* Stats */
.stats-row { display: flex; gap: 8px; flex-wrap: wrap; }
.stat-card { min-width: 70px; background: var(--color-surface, #1e1e1e); border: 1px solid var(--color-border, #333); border-radius: 10px; padding: 10px 14px; text-align: center; }
.stat-value { font-size: 20px; font-weight: 800; font-family: 'SF Mono', monospace; }
.stat-label { font-size: 10px; color: var(--color-text-secondary, #aaa); margin-top: 2px; }
.stat-card.ok .stat-value { color: #34c759; }
.stat-card.fail .stat-value { color: #ff3b30; }
.stat-card.warn .stat-value { color: #ff9500; }

/* Activity heatmap */
.activity-card { min-width: 180px; background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 10px; padding: 10px 14px; display: flex; flex-direction: column; }
.activity-label { font-size: 10px; color: var(--wb-text-muted, #667085); margin-bottom: 4px; font-weight: 600; }
.activity-bars { display: flex; gap: 6px; align-items: flex-end; flex: 1; }
.activity-day { display: flex; flex-direction: column; align-items: center; flex: 1; }
.bar-wrap { width: 100%; height: 28px; display: flex; align-items: flex-end; }
.bar-fill { width: 100%; background: linear-gradient(to top, #5856d6, #818cf8); border-radius: 2px 2px 0 0; min-height: 2px; transition: height 0.3s ease; }
.day-label { font-size: 9px; color: var(--wb-text-muted, #667085); margin-top: 2px; }

/* Top actions */
.top-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.top-label { font-size: 11px; color: var(--wb-text-muted, #667085); font-weight: 600; }
.top-chip { font-size: 11px; padding: 3px 8px; border-radius: 12px; border: 1px solid var(--wb-border, #e4e7ec); cursor: pointer; transition: all 0.15s; }
.top-chip:hover { border-color: rgba(15, 76, 129, 0.22); }
.top-chip.active { background: rgba(15, 76, 129, 0.08); border-color: var(--wb-primary, #0f4c81); color: var(--wb-primary, #0f4c81); }
.top-chip strong { margin-left: 2px; color: var(--wb-primary, #0f4c81); }

/* Filter */
.filter-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.filter-bar select { padding: 5px 8px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 6px; background: var(--wb-content-surface, #fff); color: var(--wb-text-body, #344054); font-size: 12px; }
.filter-bar select:focus { border-color: var(--wb-primary, #0f4c81); outline: none; }
.filter-count { font-size: 11px; color: var(--wb-text-muted, #667085); margin-left: auto; }
.btn-clear { padding: 4px 10px; border: 1px solid rgba(255,59,48,0.2); border-radius: 4px; background: rgba(255,59,48,0.08); color: #ff3b30; font-size: 11px; cursor: pointer; }

.error-banner { background: rgba(255,59,48,0.1); color: #ff3b30; padding: 8px 12px; border-radius: 8px; font-size: 12px; }
.loading-state { text-align: center; padding: 40px; color: var(--color-text-secondary, #aaa); }

/* Split */
.audit-split { display: flex; flex: 1; gap: 1px; background: var(--wb-border, #e4e7ec); border-radius: 12px; overflow: hidden; min-height: 0; }
.audit-timeline { width: 300px; min-width: 260px; background: var(--wb-content-surface, #fff); overflow-y: auto; padding: 6px; flex-shrink: 0; }
.audit-detail { flex: 1; background: var(--wb-content-surface, #fff); padding: 16px; overflow-y: auto; }

/* Timeline */
.timeline-empty { text-align: center; padding: 40px; color: var(--wb-text-muted, #667085); font-size: 13px; }
.timeline-group { margin-bottom: 4px; }
.group-date { font-size: 10px; font-weight: 700; color: var(--wb-text-muted, #667085); padding: 6px 10px 3px; text-transform: uppercase; letter-spacing: 0.5px; }
.timeline-item { display: flex; gap: 8px; padding: 6px 10px; border-radius: 6px; cursor: pointer; transition: background 0.15s; position: relative; }
.timeline-item:hover { background: var(--wb-row-hover, #f9fafb); }
.timeline-item.active { background: rgba(15, 76, 129, 0.08); }
.timeline-item.sensitive .tl-action { color: #ff9500; }
.tl-dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 5px; flex-shrink: 0; }
.tl-content { flex: 1; min-width: 0; }
.tl-top { display: flex; align-items: center; gap: 4px; }
.tl-icon { font-size: 12px; }
.tl-action { font-size: 12px; font-weight: 600; flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tl-time { font-size: 10px; color: var(--wb-text-muted, #667085); flex-shrink: 0; }
.tl-bottom { display: flex; gap: 4px; font-size: 10px; color: var(--wb-text-muted, #667085); margin-top: 1px; }
.tl-operator { flex: 1; }
.tl-result { flex-shrink: 0; }

/* Detail */
.detail-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; color: var(--wb-text-muted, #667085); }
.empty-icon { font-size: 48px; margin-bottom: 8px; }

.detail-header { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px solid var(--wb-border, #e4e7ec); }
.detail-icon { font-size: 28px; }
.detail-header h4 { font-size: 16px; font-weight: 700; margin: 0; }
.detail-time { font-size: 11px; color: var(--wb-text-muted, #667085); }
.detail-result-badge { margin-left: auto; padding: 4px 12px; border-radius: 6px; font-size: 12px; font-weight: 700; white-space: nowrap; }

.detail-grid { display: flex; flex-direction: column; gap: 8px; margin-bottom: 14px; }
.dg-row { display: flex; gap: 10px; font-size: 13px; padding: 4px 0; }
.dg-label { color: var(--color-text-secondary, #aaa); min-width: 70px; flex-shrink: 0; font-weight: 600; font-size: 11px; }
.dg-value { flex: 1; }
.mono { font-family: 'SF Mono', monospace; font-size: 11px; word-break: break-all; }
.role-tag { margin-left: 6px; font-size: 10px; padding: 1px 6px; border-radius: 4px; background: rgba(88,86,214,0.12); color: #818cf8; font-weight: 600; }

.sensitive-banner { background: rgba(255,149,0,0.08); border: 1px solid rgba(255,149,0,0.2); border-radius: 6px; padding: 8px 12px; font-size: 12px; color: #ff9500; margin-bottom: 12px; }
.sensitive-banner strong { font-weight: 700; }

.detail-json { margin-top: 8px; }
.detail-json h5 { font-size: 11px; font-weight: 700; color: var(--color-text-secondary, #aaa); margin-bottom: 6px; }
.detail-json pre { background: var(--color-bg, #121212); border: 1px solid var(--color-border, #333); border-radius: 8px; padding: 10px; font-size: 11px; overflow-x: auto; font-family: 'SF Mono', monospace; line-height: 1.5; max-height: 240px; overflow-y: auto; }
</style>
