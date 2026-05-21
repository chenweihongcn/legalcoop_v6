<template>
  <div class="schedule-tab">
    <!-- KPI strip -->
    <div class="kpi-strip">
      <div class="kpi-card kpi-overdue">
        <span class="kpi-num">{{ kpi.overdueCount }}</span>
        <span class="kpi-label">已超期</span>
      </div>
      <div class="kpi-card kpi-today">
        <span class="kpi-num">{{ kpi.todayCount }}</span>
        <span class="kpi-label">今日到期</span>
      </div>
      <div class="kpi-card kpi-week">
        <span class="kpi-num">{{ kpi.weekCount }}</span>
        <span class="kpi-label">本周待办</span>
      </div>
      <div class="kpi-card kpi-total">
        <span class="kpi-num">{{ events.length }}</span>
        <span class="kpi-label">日程总数</span>
      </div>
    </div>

    <!-- Filter bar -->
    <div class="filter-bar">
      <div class="filter-row">
        <label class="filter-item">
          <span class="filter-label">日期</span>
          <input type="date" v-model="filters.startDate" class="filter-input" />
          <span class="filter-sep">至</span>
          <input type="date" v-model="filters.endDate" class="filter-input" />
        </label>
        <label class="filter-item">
          <span class="filter-label">类型</span>
          <select v-model="filters.type" class="filter-select">
            <option value="">全部</option>
            <option value="COLLAB_NEXT">协作跟进</option>
            <option value="FOLLOW_UP">待办跟进</option>
            <option value="MEASURE_EXPIRE">措施到期</option>
            <option value="TASK">任务</option>
          </select>
        </label>
        <label class="filter-item">
          <span class="filter-label">状态</span>
          <select v-model="filters.status" class="filter-select">
            <option value="">全部</option>
            <option value="OVERDUE">已超期</option>
            <option value="TODAY">今日</option>
            <option value="UPCOMING">即将到期</option>
            <option value="DONE">已完成</option>
          </select>
        </label>
        <button class="btn-reset" @click="resetFilters">重置</button>
      </div>
    </div>

    <!-- Schedule table -->
    <div class="schedule-table-wrap">
      <table class="schedule-table" v-if="events.length">
        <thead>
          <tr>
            <th class="col-status">状态</th>
            <th class="col-date" @click="toggleSort">
              到期日 <span class="sort-icon">{{ sortAsc ? '↑' : '↓' }}</span>
            </th>
            <th class="col-type">类型</th>
            <th class="col-title">标题</th>
            <th v-if="!caseId" class="col-case">案件</th>
            <th class="col-sub">详情</th>
            <th class="col-priority">优先级</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="ev in sortedEvents" :key="ev.sourceId" :class="['row-' + ev.eventStatus.toLowerCase()]">
            <td><span :class="['status-chip', 'chip-' + ev.eventStatus.toLowerCase()]">{{ statusLabel(ev.eventStatus) }}</span></td>
            <td class="cell-date">{{ fmtDate(ev.dueAt) }}</td>
            <td><span :class="['type-chip', 'type-' + ev.eventType.toLowerCase()]">{{ typeLabel(ev.eventType) }}</span></td>
            <td class="cell-title">{{ ev.title || '—' }}</td>
            <td v-if="!caseId" class="cell-case">
              <a class="case-link" @click.prevent="goToCase(ev.caseId)">{{ ev.caseNo || ev.caseName }}</a>
            </td>
            <td class="cell-sub">{{ subLabel(ev) }}</td>
            <td><span v-if="ev.priority" :class="['priority-chip', 'p-' + (ev.priority||'').toLowerCase()]">{{ ev.priority }}</span></td>
          </tr>
        </tbody>
      </table>
      <div v-else class="empty-state">
        <p>📅 当前筛选条件下暂无日程事项</p>
        <p class="empty-hint">调整日期范围或清除筛选条件查看更多</p>
      </div>
    </div>

    <div v-if="loading" class="loading-mask">加载中…</div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import apiClient from '../api/client'

const props = defineProps<{ caseId?: string }>()
const router = useRouter()

interface CalendarEvent {
  eventType: string
  sourceId: string
  caseId: string
  caseNo: string
  caseName: string
  title: string
  dueAt: string
  eventStatus: string
  subType: string
  sourceStatus: string
  assigneeId: string | null
  priority: string | null
}

const events = ref<CalendarEvent[]>([])
const kpi = ref({ todayCount: 0, weekCount: 0, overdueCount: 0 })
const loading = ref(false)
const sortAsc = ref(true)

const today = new Date()
const filters = ref({
  startDate: new Date(today.getTime() - 7 * 86400000).toISOString().slice(0, 10),
  endDate: new Date(today.getTime() + 30 * 86400000).toISOString().slice(0, 10),
  type: '',
  status: ''
})

function resetFilters() {
  const t = new Date()
  filters.value.startDate = new Date(t.getTime() - 7 * 86400000).toISOString().slice(0, 10)
  filters.value.endDate = new Date(t.getTime() + 30 * 86400000).toISOString().slice(0, 10)
  filters.value.type = ''
  filters.value.status = ''
}

function toggleSort() {
  sortAsc.value = !sortAsc.value
}

const sortedEvents = computed(() => {
  const arr = [...events.value]
  arr.sort((a, b) => {
    const da = new Date(a.dueAt).getTime()
    const db = new Date(b.dueAt).getTime()
    return sortAsc.value ? da - db : db - da
  })
  return arr
})

async function fetchEvents() {
  loading.value = true
  try {
    const params = new URLSearchParams()
    params.set('startDate', filters.value.startDate)
    params.set('endDate', filters.value.endDate)
    if (filters.value.type) { params.set('type', filters.value.type) }
    if (filters.value.status) { params.set('status', filters.value.status) }
    const base = props.caseId
      ? `/api/tenant/cases/${props.caseId}/calendar-events`
      : `/api/tenant/calendar-events`
    const resp = await apiClient.get(`${base}?${params.toString()}`)
    const d = resp.data?.data
    if (d) {
      events.value = d.items || []
      kpi.value = d.kpi || { todayCount: 0, weekCount: 0, overdueCount: 0 }
    }
  } catch (e) {
    console.error('[ScheduleTab] fetch error:', e)
  } finally {
    loading.value = false
  }
}

function statusLabel(s: string) {
  const m: Record<string, string> = { OVERDUE: '超期', TODAY: '今日', UPCOMING: '待办', DONE: '完成', CANCELLED: '取消' }
  return m[s] || s
}

function typeLabel(t: string) {
  const m: Record<string, string> = { COLLAB_NEXT: '协作跟进', FOLLOW_UP: '待办跟进', MEASURE_EXPIRE: '措施到期', TASK: '任务' }
  return m[t] || t
}

function subLabel(ev: CalendarEvent) {
  if (ev.eventType === 'COLLAB_NEXT') {
    const cm: Record<string, string> = { JUDGE: '法官', AGENCY: '协助', PARTY: '当事人' }
    return cm[ev.subType] || ev.subType || ''
  }
  if (ev.eventType === 'FOLLOW_UP') { return ev.sourceStatus || '' }
  if (ev.eventType === 'MEASURE_EXPIRE') { return ev.subType || '' }
  if (ev.eventType === 'TASK') { return ev.subType || '' }
  return ''
}

function fmtDate(d: string) {
  if (!d) { return '—' }
  return new Date(d).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit', weekday: 'short' })
}

function goToCase(caseId: string) {
  if (caseId) { router.push({ name: 'CaseDetail', params: { id: caseId }, query: { tab: 'schedule' } }) }
}

let debounceTimer: ReturnType<typeof setTimeout> | null = null
watch(filters, () => {
  if (debounceTimer) { clearTimeout(debounceTimer) }
  debounceTimer = setTimeout(fetchEvents, 300)
}, { deep: true })

onMounted(fetchEvents)
</script>

<style scoped>
.schedule-tab {
  position: relative;
  padding: 0 0 16px;
}

/* KPI Strip */
.kpi-strip {
  display: flex;
  gap: 12px;
  padding: 16px 0;
}
.kpi-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 8px;
  border-radius: 8px;
  background: var(--color-bg-secondary, #f8f9fa);
  border: 1px solid var(--color-border, #e0e0e0);
}
.kpi-num {
  font-family: 'Manrope', sans-serif;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.2;
}
.kpi-label {
  font-size: 12px;
  color: var(--color-text-tertiary, #8c8c8c);
  margin-top: 4px;
}
.kpi-overdue .kpi-num { color: #e53e3e; }
.kpi-today .kpi-num { color: #dd6b20; }
.kpi-week .kpi-num { color: #3182ce; }
.kpi-total .kpi-num { color: var(--color-text-secondary, #4a5568); }

/* Filter Bar */
.filter-bar {
  padding: 12px 0;
  border-bottom: 1px solid var(--color-border, #e5e7eb);
}
.filter-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-end;
}
.filter-item {
  display: flex;
  align-items: center;
  gap: 6px;
}
.filter-label {
  font-size: 13px;
  color: var(--color-text-secondary, #6b7280);
  white-space: nowrap;
}
.filter-input, .filter-select {
  padding: 5px 8px;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  font-size: 13px;
  background: var(--color-bg, #fff);
  color: var(--color-text, #1a1a1a);
}
.filter-sep {
  font-size: 12px;
  color: var(--color-text-tertiary, #aaa);
}
.btn-reset {
  padding: 5px 12px;
  border: 1px solid var(--color-border, #d1d5db);
  border-radius: 4px;
  background: var(--color-bg, #fff);
  font-size: 13px;
  cursor: pointer;
  color: var(--color-text-secondary, #6b7280);
}
.btn-reset:hover { background: var(--color-bg-secondary, #f3f4f6); }

/* Table */
.schedule-table-wrap {
  margin-top: 12px;
  overflow-x: auto;
}
.schedule-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.schedule-table th {
  position: sticky;
  top: 0;
  background: var(--color-bg-secondary, #f8f9fa);
  text-align: left;
  padding: 8px 10px;
  font-weight: 600;
  font-size: 12px;
  color: var(--color-text-secondary, #6b7280);
  border-bottom: 2px solid var(--color-border, #e5e7eb);
  white-space: nowrap;
  cursor: default;
  user-select: none;
}
.col-date { cursor: pointer !important; }
.sort-icon { font-size: 11px; opacity: 0.6; }
.schedule-table td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--color-border-light, #f0f0f0);
  vertical-align: middle;
}
.row-overdue { background: #fff5f5; }
.row-today { background: #fffbeb; }
.row-done td { opacity: 0.6; }

/* Status chips */
.status-chip {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
}
.chip-overdue { background: #fed7d7; color: #c53030; }
.chip-today { background: #fefcbf; color: #975a16; }
.chip-upcoming { background: #bee3f8; color: #2b6cb0; }
.chip-done { background: #c6f6d5; color: #276749; }
.chip-cancelled { background: #e2e8f0; color: #718096; }

/* Type chips */
.type-chip {
  display: inline-block;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 11px;
  white-space: nowrap;
}
.type-collab_next { background: #e9d8fd; color: #553c9a; }
.type-follow_up { background: #feebc8; color: #c05621; }
.type-measure_expire { background: #fed7e2; color: #97266d; }
.type-task { background: #bee3f8; color: #2b6cb0; }

/* Priority chips */
.priority-chip {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 3px;
  font-size: 10px;
  font-weight: 600;
}
.p-urgent { background: #e53e3e; color: #fff; }
.p-high { background: #dd6b20; color: #fff; }
.p-normal { background: #718096; color: #fff; }
.p-low { background: #e2e8f0; color: #4a5568; }

.cell-date { font-family: 'Manrope', monospace; white-space: nowrap; }
.cell-title { max-width: 240px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cell-case { max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cell-sub { max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-text-tertiary, #8c8c8c); }
.case-link { color: var(--color-primary, #3182ce); cursor: pointer; text-decoration: none; }
.case-link:hover { text-decoration: underline; }

/* Empty */
.empty-state {
  text-align: center;
  padding: 40px 20px;
  color: var(--color-text-tertiary, #aaa);
}
.empty-hint { font-size: 12px; margin-top: 8px; }

/* Loading mask */
.loading-mask {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255,255,255,0.7);
  font-size: 14px;
  color: var(--color-text-secondary, #6b7280);
  z-index: 10;
}
</style>
