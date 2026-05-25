<script setup lang="ts">
/**
 * 案件首页总览 — 局势判断页
 * 五层信息架构：规模·结构·运行·风险·结果
 * 设计原则：图表形成整体感，清单形成动作感
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDashboard } from '../composables/useDashboard'
import { buildCaseListLocation } from '../utils/case-management-lens'
import '../styles/workbench-ledger.css'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import type { WorkbenchBadgeTone } from '../components/case/workbench/workbenchShared'
import {
  INFO_LAYER_META,
  DASHBOARD_ROLE_META,
  ALERT_LEVEL_META,
  RISK_CATEGORY_LABELS,
  HIGH_PRIORITY_TYPE_META,
  DECISION_TYPE_META,
  DASHBOARD_TABS,
  type DashboardTab,
  type StageDistribution,
  type RecoveryTrend,
} from '../types/dashboard'

const router = useRouter()
const {
  dashboardRole, isLeaderView,
  overview, loading, error,
  loadOverview,
  fmtAmount, fmtPercent, fmtDays, fmtHours,
  loadLevelColor, loadLevelLabel,
  sortAlerts,
} = useDashboard()

const activeTab = ref<DashboardTab>('OVERVIEW')

const roleVisibleTabMap: Record<string, DashboardTab[]> = {
  LEADER: ['OVERVIEW', 'WORKLOAD', 'RISK_CENTER', 'RESULTS'],
  LEAD_LAWYER: ['OVERVIEW', 'RISK_CENTER', 'RESULTS'],
  LAWYER: ['OVERVIEW', 'RISK_CENTER'],
  ASSISTANT: ['OVERVIEW'],
}

const visibleTabs = computed(() => {
  const allowed = roleVisibleTabMap[dashboardRole.value] || ['OVERVIEW']
  return DASHBOARD_TABS.filter(tab => allowed.includes(tab.key))
})

watch(visibleTabs, (tabs) => {
  if (!tabs.find(t => t.key === activeTab.value)) {
    activeTab.value = 'OVERVIEW'
  }
}, { immediate: true })

const canViewStructureLayer = computed(() => dashboardRole.value !== 'ASSISTANT')
const canViewRiskLayer = computed(() => dashboardRole.value !== 'ASSISTANT')
const canViewResultsLayer = computed(() => dashboardRole.value === 'LEADER' || dashboardRole.value === 'LEAD_LAWYER')
const canOpenAllCases = computed(() => dashboardRole.value === 'LEADER' || dashboardRole.value === 'LEAD_LAWYER')
const canSwitchToRiskCenter = computed(() => visibleTabs.value.some(tab => tab.key === 'RISK_CENTER'))

onMounted(() => { loadOverview(); loadMyFollowUps(); loadScheduleKpi() })

// ── P1-B: Follow-up widget ──
interface DashFollowUp {
  followUpId: string; caseId: string; parentCollabId: string
  actionRequired: string; dueDate: string | null; status: string; priority: string
  createdAt: string; caseNo: string; caseName: string; collabTitle: string; collabCategory: string
}
const myFollowUps = ref<DashFollowUp[]>([])
const fuLoading = ref(false)
async function loadMyFollowUps() {
  fuLoading.value = true
  try {
    const { default: apiClient } = await import('../api/client')
    const res = await apiClient.get('/api/tenant/follow-ups/my')
    myFollowUps.value = res.data?.data?.items || []
  } catch { myFollowUps.value = [] } finally { fuLoading.value = false }
}
const fuPriorityIcon: Record<string, string> = { URGENT: '🔴', HIGH: '🟠', NORMAL: '🔵', LOW: '⚪' }
const fuStatusIcon: Record<string, string> = { PENDING: '⏳', OVERDUE: '⚠️', DONE: '✅', CANCELLED: '🚫' }

// ── P1-E: Schedule KPI widget ──
interface ScheduleItem {
  eventType: string; sourceId: string; caseId: string; caseNo: string; caseName: string
  title: string; dueAt: string; eventStatus: string; subType: string; priority: string | null
}
const scheduleItems = ref<ScheduleItem[]>([])
const scheduleKpi = ref({ todayCount: 0, weekCount: 0, overdueCount: 0 })
const scheduleLoading = ref(false)
async function loadScheduleKpi() {
  scheduleLoading.value = true
  try {
    const { default: apiClient } = await import('../api/client')
    const start = new Date(Date.now() - 86400000).toISOString().slice(0,10)
    const end = new Date(Date.now() + 14*86400000).toISOString().slice(0,10)
    const res = await apiClient.get(`/api/tenant/calendar-events?startDate=${start}&endDate=${end}`)
    const d = res.data?.data
    scheduleItems.value = (d?.items || []).filter((i: ScheduleItem) => i.eventStatus !== 'DONE' && i.eventStatus !== 'CANCELLED').slice(0,8)
    scheduleKpi.value = d?.kpi || { todayCount: 0, weekCount: 0, overdueCount: 0 }
  } catch { scheduleItems.value = [] } finally { scheduleLoading.value = false }
}
const schedTypeLabel: Record<string, string> = { COLLAB_NEXT: '协作', FOLLOW_UP: '跟进', MEASURE_EXPIRE: '措施', TASK: '任务' }
const schedStatusClass: Record<string, string> = { OVERDUE: 'sched-overdue', TODAY: 'sched-today', UPCOMING: 'sched-upcoming' }

// ── Navigation helpers (主链路衔接：携带 from + intent) ──
function goCase(caseId?: string, intent?: string) {
  if (!caseId) return
  const query: Record<string, string> = { from: 'dashboard', workspace: 'overview', tab: 'overview' }
  if (intent) query.intent = intent
  router.push({ name: 'case-detail-tabs', params: { caseId }, query })
}
function goCaseRisk(caseId?: string) { goCase(caseId, 'risk_alert') }
function goCaseDecision(caseId?: string) { goCase(caseId, 'decision') }
function goMyTasks() { router.push('/app/personal-dashboard?tab=tasks') }
function goMyCases() { router.push(buildCaseListLocation('all', 'mine')) }
function goCases() { router.push(buildCaseListLocation('all', 'team')) }
function goMyWorkbench() { router.push('/app/personal-dashboard') }

type DashboardStripMetric = {
  key: string
  label: string
  value: string
  note: string
  tone?: WorkbenchBadgeTone
  clickable?: boolean
  active?: boolean
}

const overviewExecutionTotalAmount = computed(() => (
  overview.value?.scale.totalExecutionAmount ?? overview.value?.scale.totalPrincipal ?? 0
))

const overviewDashboardMetrics = computed<DashboardStripMetric[]>(() => {
  if (!overview.value) return []
  return [
    {
      key: 'totalCases',
      label: '案件总数',
      value: String(overview.value.scale.totalCases),
      note: canOpenAllCases.value ? '点击进入案件中心' : '当前快照纳入的案件总量',
      clickable: canOpenAllCases.value,
    },
    {
      key: 'activeCases',
      label: '进行中',
      value: String(overview.value.scale.activeCases),
      note: canOpenAllCases.value ? '点击查看在办案件' : '当前在办案件数量',
      clickable: canOpenAllCases.value,
      tone: overview.value.scale.activeCases > 0 ? 'success' as const : undefined,
    },
    {
      key: 'monthNew',
      label: '本月新增',
      value: `+${overview.value.scale.monthNewCases}`,
      note: '按当前月份累计新增案件',
    },
    {
      key: 'executionTotalAmount',
      label: '执行总金额',
      value: fmtAmount(overviewExecutionTotalAmount.value),
      note: '按总览快照累计统一执行总金额口径统计',
    },
    {
      key: 'overdueTasks',
      label: '逾期任务',
      value: String(overview.value.operations.overdueTasks),
      note: '点击查看我的待处理任务',
      clickable: true,
      tone: overview.value.operations.overdueTasks > 0 ? 'danger' : undefined,
    },
    {
      key: 'criticalAlerts',
      label: '严重告警',
      value: String(overview.value.risk.criticalAlerts),
      note: canSwitchToRiskCenter.value ? '点击切到风险中心' : '当前角色不展示风险中心',
      clickable: canSwitchToRiskCenter.value,
      tone: overview.value.risk.criticalAlerts > 0 ? 'danger' as const : undefined,
    },
  ]
})

function handleOverviewMetricClick(key: string) {
  if (key === 'totalCases' || key === 'activeCases') {
    if (canOpenAllCases.value) goCases()
    return
  }
  if (key === 'overdueTasks') {
    goMyTasks()
    return
  }
  if (key === 'criticalAlerts' && canSwitchToRiskCenter.value) {
    activeTab.value = 'RISK_CENTER'
  }
}

// ── Computed stage bar (max for proportion) ──
function stageBarWidth(dist: StageDistribution[], count: number): string {
  const maxCount = Math.max(...dist.map(d => d.count), 1)
  return `${Math.max((count / maxCount) * 100, 4)}%`
}
const stageColors: Record<string, string> = {
  INTAKE: '#8b5cf6', INVESTIGATION: '#3b82f6', LITIGATION: '#f59e0b',
  EXECUTION: '#10b981', DISTRIBUTION: '#06b6d4', CLOSING: '#6b7280',
  APPEAL: '#ec4899', ENFORCEMENT: '#f97316',
}
function stageColor(code: string): string {
  return stageColors[code] || '#6b7280'
}

// ── Trend sparkline (simple CSS bars) ──
function trendBarHeight(trends: RecoveryTrend[], amount: number): string {
  const maxAmt = Math.max(...trends.map(t => t.recoveredAmount), 1)
  return `${Math.max((amount / maxAmt) * 100, 5)}%`
}
</script>

<template>
  <div class="dashboard-page theme-ops-density theme-workbench-ledger">
    <!-- ═══ Header ═══ -->
    <header class="dashboard-header wb-print-surface">
      <div class="header-left">
        <h1 class="page-title">案件中心概况</h1>
        <span class="role-badge">{{ DASHBOARD_ROLE_META[dashboardRole].label }}</span>
      </div>
      <div class="header-right">
        <span v-if="overview" class="snapshot-time">
          数据更新于 {{ overview.snapshotAt?.substring(0, 16).replace('T', ' ') || '—' }}
        </span>
        <WorkbenchActionButton v-if="canOpenAllCases" class="header-action" variant="secondary" size="sm" @click="goCases">案件中心</WorkbenchActionButton>
        <WorkbenchActionButton class="header-action" variant="secondary" size="sm" :disabled="loading" @click="loadOverview">
          {{ loading ? '加载中…' : '刷新总览' }}
        </WorkbenchActionButton>
      </div>
    </header>

    <WorkbenchDashboardStrip
      v-if="overviewDashboardMetrics.length"
      class="overview-dashboard"
      :metrics="overviewDashboardMetrics"
      @metric-click="handleOverviewMetricClick"
    />

    <!-- ═══ Tab Bar ═══ -->
    <nav class="tab-bar wb-print-surface">
      <button
        v-for="tab in visibleTabs" :key="tab.key"
        class="tab-btn" :class="{ active: activeTab === tab.key }"
        @click="activeTab = tab.key"
      >
        <span class="tab-icon">{{ tab.icon }}</span>
        <span class="tab-label">{{ tab.label }}</span>
      </button>
    </nav>

    <!-- ═══ Loading / Error ═══ -->
    <div v-if="loading && !overview" class="loading-state">
      <div class="spinner" /> 正在加载总览数据...
    </div>
    <div v-else-if="error" class="error-state">
      ⚠️ {{ error }}
      <button class="retry-btn" @click="loadOverview">重试</button>
    </div>

    <!-- ═══ OVERVIEW TAB — 五层一屏 ═══ -->
    <template v-else-if="overview && activeTab === 'OVERVIEW'">
      <section class="layer-section role-guard-note wb-print-surface">
        <p>
          当前为{{ DASHBOARD_ROLE_META[dashboardRole].label }}，页面已按角色自动收敛信息层级与导航。
        </p>
      </section>

      <!-- 待拍板事项区（负责人专属） -->
      <section v-if="isLeaderView && overview.decisions?.length" class="layer-section decision-section">
        <h2 class="section-title">🔔 待拍板事项 <span class="count-badge urgent">{{ overview.decisions.length }}</span></h2>
        <div class="decision-list">
          <div
            v-for="d in overview.decisions" :key="d.id"
            class="decision-card" :class="{ urgent: d.urgency === 'URGENT' }"
            @click="goCaseDecision(d.caseId)"
          >
            <span class="decision-icon">{{ DECISION_TYPE_META[d.type]?.icon || '📋' }}</span>
            <div class="decision-body">
              <div class="decision-title">{{ d.title }}</div>
              <div class="decision-meta">
                <span>{{ DECISION_TYPE_META[d.type]?.label }}</span>
                <span v-if="d.caseName">· {{ d.caseName }}</span>
                <span>· {{ d.initiator }}</span>
              </div>
            </div>
            <span v-if="d.urgency === 'URGENT'" class="urgency-tag">紧急</span>
          </div>
        </div>
      </section>

      <!-- 高优先级清单 -->
      <section v-if="overview.highPriority.length" class="layer-section priority-section">
        <h2 class="section-title">🔴 高优先级事项 <span class="count-badge warn">{{ overview.highPriority.length }}</span></h2>
        <div class="priority-list">
          <div
            v-for="item in overview.highPriority" :key="item.id"
            class="priority-card"
            :style="{ borderLeftColor: HIGH_PRIORITY_TYPE_META[item.type]?.color || '#6b7280' }"
            @click="goCase(item.caseId)"
          >
            <span class="priority-icon">{{ HIGH_PRIORITY_TYPE_META[item.type]?.icon }}</span>
            <div class="priority-body">
              <div class="priority-title">{{ item.title }}</div>
              <div class="priority-meta">
                <span class="priority-type" :style="{ color: HIGH_PRIORITY_TYPE_META[item.type]?.color }">
                  {{ HIGH_PRIORITY_TYPE_META[item.type]?.label }}
                </span>
                <span v-if="item.caseName">· {{ item.caseName }}</span>
                <span v-if="item.overdueDays" class="overdue-days">逾期{{ item.overdueDays }}天</span>
              </div>
            </div>
            <span v-if="item.dueAt" class="due-tag">{{ item.dueAt.substring(0, 10) }}</span>
          </div>
        </div>
      </section>

      <!-- P1-B: 协作待跟进微件 -->
      <section v-if="myFollowUps.length" class="layer-section fu-widget-section">
        <h2 class="section-title">🔗 协作待跟进 <span class="count-badge warn">{{ myFollowUps.length }}</span></h2>
        <div class="fu-widget-list">
          <div v-for="fu in myFollowUps" :key="fu.followUpId"
               class="fu-widget-card" :class="fu.status.toLowerCase()"
               @click="goCase(fu.caseId, 'collaboration')">
            <div class="fu-widget-left">
              <span class="fu-widget-icon">{{ fuStatusIcon[fu.status] || '⏳' }}</span>
              <span class="fu-widget-priority">{{ fuPriorityIcon[fu.priority] || '' }}</span>
            </div>
            <div class="fu-widget-body">
              <div class="fu-widget-action">{{ fu.actionRequired }}</div>
              <div class="fu-widget-meta">
                <span v-if="fu.caseName">📁 {{ fu.caseName }}</span>
                <span v-if="fu.collabTitle"> · {{ fu.collabTitle }}</span>
              </div>
            </div>
            <div class="fu-widget-right">
              <span v-if="fu.dueDate" class="fu-widget-due" :class="{ overdue: fu.status === 'OVERDUE' }">
                {{ fu.dueDate }}
              </span>
            </div>
          </div>
        </div>
      </section>

      <!-- P1-E: 日程概览微件 -->
      <section v-if="scheduleItems.length || scheduleKpi.overdueCount" class="layer-section sched-widget-section">
        <h2 class="section-title">📅 日程概览
          <span v-if="scheduleKpi.overdueCount" class="count-badge danger">{{ scheduleKpi.overdueCount }} 超期</span>
          <span v-if="scheduleKpi.todayCount" class="count-badge warn">{{ scheduleKpi.todayCount }} 今日</span>
          <span v-if="scheduleKpi.weekCount" class="count-badge info">{{ scheduleKpi.weekCount }} 本周</span>
        </h2>
        <div class="sched-widget-list">
          <div v-for="it in scheduleItems" :key="it.sourceId"
               class="sched-widget-card" :class="schedStatusClass[it.eventStatus]"
               @click="goCase(it.caseId, 'schedule')">
            <div class="sched-widget-type">
              <span class="sched-type-chip">{{ schedTypeLabel[it.eventType] || it.eventType }}</span>
            </div>
            <div class="sched-widget-body">
              <div class="sched-widget-title">{{ it.title || '—' }}</div>
              <div class="sched-widget-meta">
                <span v-if="it.caseName">📁 {{ it.caseName }}</span>
                <span v-if="it.priority"> · {{ it.priority }}</span>
              </div>
            </div>
            <div class="sched-widget-due">
              {{ it.dueAt ? it.dueAt.substring(0, 10) : '—' }}
            </div>
          </div>
        </div>
      </section>

      <!-- ① 规模层 -->
      <section class="layer-section">
        <h2 class="section-title">{{ INFO_LAYER_META.SCALE.icon }} {{ INFO_LAYER_META.SCALE.label }}</h2>
        <div class="kpi-grid">
          <div class="kpi-card" @click="goCases()">
            <div class="kpi-icon">📊</div>
            <div class="kpi-value">{{ overview.scale.totalCases }}</div>
            <div class="kpi-label">案件总数</div>
          </div>
          <div class="kpi-card accent" @click="goCases()">
            <div class="kpi-icon">⚡</div>
            <div class="kpi-value">{{ overview.scale.activeCases }}</div>
            <div class="kpi-label">进行中</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon">📈</div>
            <div class="kpi-value">+{{ overview.scale.monthNewCases }}</div>
            <div class="kpi-label">本月新增</div>
          </div>
          <div class="kpi-card gold">
            <div class="kpi-icon">💰</div>
            <div class="kpi-value">{{ fmtAmount(overview.scale.totalExecutionAmount ?? overview.scale.totalPrincipal) }}</div>
            <div class="kpi-label">执行总金额</div>
          </div>
          <div class="kpi-card" :class="{ gold: (overview.scale.interestReceivable || 0) > 0 }">
            <div class="kpi-icon">📐</div>
            <div class="kpi-value">{{ fmtAmount(overview.scale.interestReceivable || 0) }}</div>
            <div class="kpi-label">利息应收</div>
          </div>
          <div class="kpi-card" v-if="isLeaderView">
            <div class="kpi-icon">👥</div>
            <div class="kpi-value">{{ overview.scale.teamMemberCount }}</div>
            <div class="kpi-label">团队成员</div>
          </div>
          <div class="kpi-card" v-if="isLeaderView">
            <div class="kpi-icon">📋</div>
            <div class="kpi-value">{{ overview.scale.avgCasesPerPerson.toFixed(1) }}</div>
            <div class="kpi-label">人均案件</div>
          </div>
        </div>
      </section>

      <!-- ② 结构层 -->
      <section v-if="canViewStructureLayer" class="layer-section">
        <h2 class="section-title">{{ INFO_LAYER_META.STRUCTURE.icon }} {{ INFO_LAYER_META.STRUCTURE.label }}</h2>
        <div class="structure-grid">
          <!-- 阶段分布 -->
          <div class="structure-card">
            <h3 class="card-subtitle">阶段分布</h3>
            <div class="stage-bars">
              <div
                v-for="sd in overview.structure.stageDistribution" :key="sd.stageCode"
                class="stage-bar-row"
              >
                <span class="bar-label">{{ sd.stageLabel }}</span>
                <div class="bar-track">
                  <div
                    class="bar-fill"
                    :style="{
                      width: stageBarWidth(overview.structure.stageDistribution, sd.count),
                      backgroundColor: stageColor(sd.stageCode),
                    }"
                  />
                </div>
                <span class="bar-count">{{ sd.count }}</span>
                <span class="bar-pct">{{ fmtPercent(sd.percentage) }}</span>
              </div>
            </div>
          </div>

          <!-- 案件类型 -->
          <div class="structure-card">
            <h3 class="card-subtitle">案件类型</h3>
            <div class="type-list">
              <div v-for="ct in overview.structure.caseTypeBreakdown" :key="ct.typeCode" class="type-row">
                <span class="type-name">{{ ct.typeLabel }}</span>
                <span class="type-count">{{ ct.count }}件</span>
                <span class="type-amount">{{ fmtAmount(ct.totalExecutionAmount ?? ct.totalPrincipal) }}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ③ 运行层 -->
      <section class="layer-section">
        <h2 class="section-title">{{ INFO_LAYER_META.OPERATIONS.icon }} {{ INFO_LAYER_META.OPERATIONS.label }}</h2>
        <div class="ops-grid">
          <div class="ops-card" @click="goMyTasks()">
            <div class="ops-value" :class="{ warn: overview.operations.pendingTasks > 10 }">
              {{ overview.operations.pendingTasks }}
            </div>
            <div class="ops-label">待处理任务</div>
          </div>
          <div class="ops-card">
            <div class="ops-value accent">{{ overview.operations.todayDueTasks }}</div>
            <div class="ops-label">今日到期</div>
          </div>
          <div class="ops-card">
            <div class="ops-value">{{ overview.operations.weekDueTasks }}</div>
            <div class="ops-label">本周到期</div>
          </div>
          <div class="ops-card" :class="{ alert: overview.operations.overdueTasks > 0 }">
            <div class="ops-value danger">{{ overview.operations.overdueTasks }}</div>
            <div class="ops-label">逾期任务</div>
          </div>
          <div class="ops-card">
            <div class="ops-value accent">{{ overview.operations.pendingApprovals }}</div>
            <div class="ops-label">待审批</div>
          </div>
          <div class="ops-card" :class="{ alert: overview.operations.stalledCases > 0 }">
            <div class="ops-value warn">{{ overview.operations.stalledCases }}</div>
            <div class="ops-label">停滞案件</div>
          </div>
        </div>
        <div class="ops-avg-row">
          <span>📐 平均任务时长 <strong>{{ fmtHours(overview.operations.avgTaskHours) }}</strong></span>
          <span>📐 平均审批时长 <strong>{{ fmtHours(overview.operations.avgApprovalHours) }}</strong></span>
        </div>
      </section>

      <!-- ④ 风险层（预览） -->
      <section v-if="canViewRiskLayer" class="layer-section">
        <h2 class="section-title">
          {{ INFO_LAYER_META.RISK.icon }} {{ INFO_LAYER_META.RISK.label }}
          <span v-if="overview.risk.criticalAlerts" class="count-badge urgent">{{ overview.risk.criticalAlerts }}严重</span>
          <span v-if="overview.risk.warningAlerts" class="count-badge warn">{{ overview.risk.warningAlerts }}警告</span>
        </h2>
        <div class="risk-summary-row">
          <div class="risk-stat">
            <span class="risk-num danger">{{ overview.risk.highRiskCases }}</span>
            <span class="risk-desc">高风险案件</span>
          </div>
          <div class="risk-stat">
            <span class="risk-num" style="color:#ef4444">{{ overview.risk.criticalAlerts }}</span>
            <span class="risk-desc">严重告警</span>
          </div>
          <div class="risk-stat">
            <span class="risk-num" style="color:#f59e0b">{{ overview.risk.warningAlerts }}</span>
            <span class="risk-desc">警告</span>
          </div>
        </div>
        <!-- Top 5 alerts -->
        <div v-if="overview.risk.alerts.length" class="alert-preview">
          <div
            v-for="alert in sortAlerts(overview.risk.alerts).slice(0, 5)" :key="alert.id"
            class="alert-row"
            :style="{ borderLeftColor: ALERT_LEVEL_META[alert.level]?.color }"
            @click="goCaseRisk(alert.caseId)"
          >
            <span class="alert-icon">{{ ALERT_LEVEL_META[alert.level]?.icon }}</span>
            <div class="alert-body">
              <span class="alert-title">{{ alert.title }}</span>
              <span class="alert-cat">{{ RISK_CATEGORY_LABELS[alert.category] }}</span>
            </div>
            <span v-if="alert.caseName" class="alert-case">{{ alert.caseName }}</span>
          </div>
          <button v-if="overview.risk.alerts.length > 5" class="view-all-btn" @click="activeTab = 'RISK_CENTER'">
            查看全部 {{ overview.risk.alerts.length }} 条 →
          </button>
        </div>
      </section>

      <!-- ⑤ 结果层 -->
      <section v-if="canViewResultsLayer" class="layer-section">
        <h2 class="section-title">{{ INFO_LAYER_META.RESULTS.icon }} {{ INFO_LAYER_META.RESULTS.label }}</h2>
        <div class="results-grid">
          <div class="result-card gold">
            <div class="result-value">{{ fmtAmount(overview.results.totalRecovered) }}</div>
            <div class="result-label">累计回收</div>
          </div>
          <div class="result-card">
            <div class="result-value accent">{{ fmtAmount(overview.results.monthRecovered) }}</div>
            <div class="result-label">本月回收</div>
          </div>
          <div class="result-card">
            <div class="result-value">{{ fmtPercent(overview.results.recoveryRate) }}</div>
            <div class="result-label">回收率</div>
          </div>
          <div class="result-card">
            <div class="result-value">{{ overview.results.monthClosedCases }}</div>
            <div class="result-label">本月结案</div>
          </div>
          <div class="result-card">
            <div class="result-value">{{ fmtDays(overview.results.avgCloseDays) }}</div>
            <div class="result-label">平均结案周期</div>
          </div>
        </div>
        <!-- 趋势 sparkline -->
        <div v-if="overview.results.trends.length" class="trend-section">
          <h3 class="card-subtitle">近 {{ overview.results.trends.length }} 月回收趋势</h3>
          <div class="trend-chart">
            <div
              v-for="t in overview.results.trends" :key="t.month"
              class="trend-bar-col"
            >
              <div class="trend-bar" :style="{ height: trendBarHeight(overview.results.trends, t.recoveredAmount) }" />
              <span class="trend-month">{{ t.month.substring(5) }}</span>
              <span class="trend-amt">{{ fmtAmount(t.recoveredAmount) }}</span>
            </div>
          </div>
        </div>
      </section>
    </template>

    <!-- ═══ WORKLOAD TAB — 团队负载 ═══ -->
    <template v-else-if="overview && activeTab === 'WORKLOAD'">
      <section class="layer-section">
        <h2 class="section-title">⚖️ 团队工作负载</h2>
        <div class="workload-table-wrap">
          <table class="workload-table">
            <thead>
              <tr>
                <th>成员</th>
                <th>角色</th>
                <th>在办案件</th>
                <th>待处理任务</th>
                <th>逾期任务</th>
                <th>负载等级</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="w in overview.structure.workloadBalance" :key="w.userId">
                <td class="member-name">{{ w.userName }}</td>
                <td>{{ w.roleLabel }}</td>
                <td>{{ w.activeCases }}</td>
                <td>{{ w.pendingTasks }}</td>
                <td :class="{ 'text-danger': w.overdueTasks > 0 }">{{ w.overdueTasks }}</td>
                <td>
                  <span class="load-badge" :style="{ backgroundColor: loadLevelColor(w.loadLevel) }">
                    {{ loadLevelLabel(w.loadLevel) }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="!overview.structure.workloadBalance.length" class="empty-state">暂无团队负载数据</div>
      </section>
    </template>

    <!-- ═══ RISK CENTER TAB ═══ -->
    <template v-else-if="overview && activeTab === 'RISK_CENTER'">
      <section class="layer-section">
        <h2 class="section-title">🔥 风险中心</h2>
        <div class="risk-summary-row" style="margin-bottom:16px">
          <div class="risk-stat"><span class="risk-num danger">{{ overview.risk.highRiskCases }}</span><span class="risk-desc">高风险案件</span></div>
          <div class="risk-stat"><span class="risk-num" style="color:#ef4444">{{ overview.risk.criticalAlerts }}</span><span class="risk-desc">严重告警</span></div>
          <div class="risk-stat"><span class="risk-num" style="color:#f59e0b">{{ overview.risk.warningAlerts }}</span><span class="risk-desc">警告</span></div>
        </div>
        <div v-if="overview.risk.alerts.length" class="alert-full-list">
          <div
            v-for="alert in sortAlerts(overview.risk.alerts)" :key="alert.id"
            class="alert-row full"
            :style="{ borderLeftColor: ALERT_LEVEL_META[alert.level]?.color }"
            @click="goCaseRisk(alert.caseId)"
          >
            <span class="alert-icon">{{ ALERT_LEVEL_META[alert.level]?.icon }}</span>
            <div class="alert-body">
              <span class="alert-title">{{ alert.title }}</span>
              <span class="alert-desc">{{ alert.description }}</span>
            </div>
            <div class="alert-right">
              <span class="alert-cat">{{ RISK_CATEGORY_LABELS[alert.category] }}</span>
              <span v-if="alert.caseName" class="alert-case">{{ alert.caseName }}</span>
              <span v-if="alert.stalledDays" class="stalled-tag">停滞{{ alert.stalledDays }}天</span>
            </div>
          </div>
        </div>
        <div v-else class="empty-state">🎉 当前无风险告警</div>
      </section>
    </template>

    <!-- ═══ RESULTS TAB ═══ -->
    <template v-else-if="overview && activeTab === 'RESULTS'">
      <section class="layer-section">
        <h2 class="section-title">💰 结果趋势</h2>
        <div class="results-grid" style="margin-bottom:20px">
          <div class="result-card gold">
            <div class="result-value">{{ fmtAmount(overview.results.totalRecovered) }}</div>
            <div class="result-label">累计回收</div>
          </div>
          <div class="result-card">
            <div class="result-value accent">{{ fmtAmount(overview.results.monthRecovered) }}</div>
            <div class="result-label">本月回收</div>
          </div>
          <div class="result-card">
            <div class="result-value">{{ fmtPercent(overview.results.recoveryRate) }}</div>
            <div class="result-label">回收率</div>
          </div>
          <div class="result-card">
            <div class="result-value">{{ overview.results.monthClosedCases }}</div>
            <div class="result-label">本月结案</div>
          </div>
          <div class="result-card">
            <div class="result-value">{{ fmtDays(overview.results.avgCloseDays) }}</div>
            <div class="result-label">平均结案周期</div>
          </div>
        </div>

        <!-- 详细趋势表 -->
        <div v-if="overview.results.trends.length" class="trend-detail-section">
          <h3 class="card-subtitle">月度趋势</h3>
          <div class="trend-chart large">
            <div v-for="t in overview.results.trends" :key="t.month" class="trend-bar-col large">
              <div class="trend-bar" :style="{ height: trendBarHeight(overview.results.trends, t.recoveredAmount) }" />
              <span class="trend-month">{{ t.month.substring(5) }}月</span>
              <span class="trend-amt">{{ fmtAmount(t.recoveredAmount) }}</span>
            </div>
          </div>
          <table class="trend-table">
            <thead>
              <tr><th>月份</th><th>回收金额</th><th>结案数</th><th>新增案件</th></tr>
            </thead>
            <tbody>
              <tr v-for="t in overview.results.trends" :key="t.month">
                <td>{{ t.month }}</td>
                <td>{{ fmtAmount(t.recoveredAmount) }}</td>
                <td>{{ t.casesClosed }}</td>
                <td>{{ t.newCases }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="empty-state">暂无趋势数据</div>
      </section>
    </template>

    <!-- ═══ 快捷入口 ═══ -->
    <section v-if="overview" class="quick-nav">
      <WorkbenchActionButton variant="secondary" size="sm" @click="goMyWorkbench()">我的工作台</WorkbenchActionButton>
      <WorkbenchActionButton variant="secondary" size="sm" @click="goMyCases()">我的案件</WorkbenchActionButton>
      <WorkbenchActionButton variant="secondary" size="sm" @click="goMyTasks()">我的任务</WorkbenchActionButton>
      <WorkbenchActionButton v-if="canOpenAllCases" variant="secondary" size="sm" @click="goCases()">案件中心</WorkbenchActionButton>
      <WorkbenchActionButton size="sm" @click="router.push('/app/cases/create')">新建案件</WorkbenchActionButton>
    </section>
  </div>
</template>

<style scoped>
/* ═══ Page ═══ */
.dashboard-page {
  --dash-surface: var(--wb-surface, #f9fafb);
  --dash-surface-low: var(--wb-rail-surface, #f3f6f8);
  --dash-surface-lowest: var(--wb-content-surface, #ffffff);
  --dash-surface-high: var(--wb-head-bg, #f2f4f7);
  --dash-text: var(--wb-text-strong, #101828);
  --dash-text-muted: var(--wb-text-muted, #667085);
  --dash-text-subtle: color-mix(in srgb, var(--dash-text-muted) 72%, white);
  --dash-primary: var(--wb-primary, #0f4c81);
  --dash-primary-container: var(--wb-info, #0065ff);
  --dash-primary-soft: var(--wb-primary-soft, rgba(15, 76, 129, 0.08));
  --dash-border: var(--wb-border, #e4e7ec);
  --dash-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04));
  --dash-shadow-strong: 0 10px 30px rgba(16, 24, 40, 0.08);
  --dash-radius: 8px;
  --dash-radius-tight: 8px;
  padding: 0 0 60px;
  font-family: 'PingFang SC', 'Manrope', 'Microsoft YaHei', sans-serif;
  color: var(--dash-text);
  background: var(--dash-surface);
}

.overview-dashboard { margin-bottom: 16px; }

.role-guard-note {
  padding: 10px 14px;
  background: var(--dash-primary-soft);
  border: 1px solid color-mix(in srgb, var(--dash-primary) 18%, white);
}

.role-guard-note p {
  margin: 0;
  font-size: 12px;
  color: var(--dash-text-muted);
}

/* ═══ Header ═══ */
.dashboard-header {
  display: flex; justify-content: space-between; align-items: center;
  margin-bottom: 16px; gap: 12px; flex-wrap: wrap;
  padding: 18px 20px; border: 1px solid var(--dash-border); border-radius: var(--dash-radius);
  background: linear-gradient(180deg, rgba(255,255,255,.98), rgba(249,250,251,.98)); box-shadow: var(--dash-shadow);
}
.header-left { display: flex; align-items: center; gap: 10px; }
.page-title { font-size: 24px; font-weight: 700; margin: 0; letter-spacing: var(--ops-letter-spacing-display); color: var(--dash-text); }
.role-badge {
  background: var(--dash-surface-high); color: var(--dash-primary); padding: 3px 10px; border-radius: 999px;
  border: 1px solid var(--dash-border);
  font-size: 12px; font-weight: 600;
}
.header-right { display: flex; align-items: center; gap: 10px; }
.snapshot-time { font-size: 12px; color: var(--dash-text-subtle); }
.header-action { min-width: 88px; }

/* ═══ Tab Bar ═══ */
.tab-bar {
  display: flex; gap: 4px; background: var(--dash-surface-high); border: 1px solid var(--dash-border);
  border-radius: var(--dash-radius); padding: 4px; margin-bottom: 20px;
}
.tab-btn {
  flex: 1; display: flex; align-items: center; justify-content: center; gap: 4px;
  padding: 8px 6px; border: none; background: transparent; border-radius: var(--dash-radius-tight);
  font-size: 13px; color: var(--dash-text-muted); cursor: pointer; transition: all .15s;
}
.tab-btn:hover { background: color-mix(in srgb, var(--dash-surface-high) 84%, white); }
.tab-btn.active { background: var(--dash-surface-lowest); color: var(--dash-text); font-weight: 600; box-shadow: var(--dash-shadow); }
.tab-icon { font-size: 15px; }

/* ═══ Loading / Error ═══ */
.loading-state, .error-state {
  text-align: center; padding: 48px 20px; color: var(--dash-text-muted); font-size: 15px;
}
.error-state { color: #c51d13; }
.spinner { display: inline-block; width: 20px; height: 20px; border: 2px solid color-mix(in srgb, var(--dash-primary) 14%, white); border-top-color: var(--dash-primary); border-radius: 50%; animation: spin .6s linear infinite; margin-right: 8px; vertical-align: middle; }
@keyframes spin { to { transform: rotate(360deg); } }
.retry-btn { margin-top: 12px; padding: 6px 16px; background: var(--wb-primary-gradient, linear-gradient(135deg, #0f4c81 0%, #1b5f99 100%)); color: #fff; border: none; border-radius: var(--dash-radius-tight); cursor: pointer; }

/* ═══ Section ═══ */
.layer-section {
  background: var(--dash-surface-lowest); border: 1px solid var(--dash-border); border-radius: var(--dash-radius); box-shadow: var(--dash-shadow);
  padding: 20px; margin-bottom: 16px;
}
.section-title {
  font-size: 16px; font-weight: 700; margin: 0 0 14px; display: flex; align-items: center; gap: 6px;
}
.count-badge {
  font-size: 11px; padding: 2px 8px; border-radius: 999px; font-weight: 600;
}
.count-badge.urgent { background: #fee2e2; color: #dc2626; }
.count-badge.warn { background: #fef3c7; color: #d97706; }
.card-subtitle { font-size: 14px; font-weight: 600; margin: 0 0 10px; color: var(--dash-text-muted); }

/* ═══ Decision Section ═══ */
.decision-section { border: 1px solid #f6d888; background: color-mix(in srgb, #f7e9b5 24%, white); }
.decision-list { display: flex; flex-direction: column; gap: 8px; }
.decision-card {
  display: flex; align-items: center; gap: 10px; padding: 10px 14px;
  background: var(--dash-surface-lowest); border-radius: var(--dash-radius); cursor: pointer; transition: all .15s;
}
.decision-card:hover { box-shadow: var(--dash-shadow-strong); }
.decision-card.urgent { border-left: 3px solid #ef4444; }
.decision-icon { font-size: 20px; }
.decision-body { flex: 1; min-width: 0; }
.decision-title { font-weight: 600; font-size: 14px; }
.decision-meta { font-size: 12px; color: var(--dash-text-muted); margin-top: 2px; }
.urgency-tag { background: #ef4444; color: #fff; padding: 2px 8px; border-radius: 4px; font-size: 11px; font-weight: 600; }

/* ═══ Priority Section ═══ */
.priority-list { display: flex; flex-direction: column; gap: 6px; }
.priority-card {
  display: flex; align-items: center; gap: 10px; padding: 10px 14px;
  background: var(--dash-surface-low); border-radius: var(--dash-radius); border-left: 3px solid var(--dash-text-muted);
  cursor: pointer; transition: all .15s;
}
.priority-card:hover { background: var(--dash-surface-high); }
.priority-icon { font-size: 18px; }
.priority-body { flex: 1; min-width: 0; }
.priority-title { font-weight: 600; font-size: 13px; }
.priority-meta { font-size: 12px; color: var(--dash-text-muted); margin-top: 2px; display: flex; gap: 4px; align-items: center; }
.priority-type { font-weight: 600; }
.overdue-days { color: #ef4444; font-weight: 600; }
.due-tag { font-size: 11px; color: var(--dash-text-subtle); white-space: nowrap; }

/* ═══ KPI Grid (Scale) ═══ */
.kpi-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 10px;
}
.kpi-card {
  background: var(--dash-surface-lowest); border-radius: var(--dash-radius); padding: 14px; text-align: center;
  cursor: pointer; transition: all .15s; border: 1px solid var(--dash-border);
}
.kpi-card:hover { box-shadow: var(--dash-shadow); border-color: color-mix(in srgb, var(--dash-primary) 20%, white); background: var(--dash-surface-high); }
.kpi-card.accent { border-color: color-mix(in srgb, var(--dash-primary) 28%, white); background: var(--dash-primary-soft); }
.kpi-card.gold { border-color: rgba(255, 140, 0, 0.24); background: var(--wb-warning-soft, rgba(255, 140, 0, 0.12)); }
.kpi-icon { font-size: 22px; margin-bottom: 4px; }
.kpi-value { font-size: 24px; font-weight: 800; color: var(--dash-text); letter-spacing: var(--ops-letter-spacing-display); }
.kpi-label { font-size: 12px; color: var(--dash-text-muted); margin-top: 2px; }

/* ═══ Structure Grid ═══ */
.structure-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
@media (max-width: 640px) { .structure-grid { grid-template-columns: 1fr; } }
.structure-card { background: var(--dash-surface-low); border-radius: var(--dash-radius); padding: 16px; }
.stage-bars { display: flex; flex-direction: column; gap: 8px; }
.stage-bar-row { display: flex; align-items: center; gap: 8px; }
.bar-label { font-size: 12px; width: 60px; text-align: right; color: var(--dash-text-muted); flex-shrink: 0; }
.bar-track { flex: 1; height: 18px; background: color-mix(in srgb, var(--dash-primary) 10%, white); border-radius: 4px; overflow: hidden; }
.bar-fill { height: 100%; border-radius: 4px; transition: width .3s; }
.bar-count { font-size: 13px; font-weight: 700; width: 28px; text-align: right; }
.bar-pct { font-size: 11px; color: var(--dash-text-subtle); width: 40px; text-align: right; }

.type-list { display: flex; flex-direction: column; gap: 6px; }
.type-row { display: flex; align-items: center; gap: 10px; padding: 6px 0; border-bottom: 1px solid var(--dash-border); }
.type-name { flex: 1; font-size: 13px; }
.type-count { font-size: 13px; font-weight: 600; }
.type-amount { font-size: 12px; color: var(--dash-text-muted); }

/* ═══ Operations Grid ═══ */
.ops-grid {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 10px;
}
.ops-card {
  background: var(--dash-surface-low); border-radius: var(--dash-radius); padding: 14px; text-align: center;
  cursor: pointer; transition: all .15s;
}
.ops-card:hover { background: var(--dash-surface-high); }
.ops-card.alert { background: #fef2f2; border: 1px solid #fecaca; }
.ops-value { font-size: 26px; font-weight: 800; }
.ops-value.accent { color: var(--dash-primary); }
.ops-value.warn { color: #d97706; }
.ops-value.danger { color: #dc2626; }
.ops-label { font-size: 12px; color: var(--dash-text-muted); margin-top: 2px; }
.ops-avg-row {
  display: flex; gap: 24px; margin-top: 12px; padding: 10px 14px;
  background: var(--dash-surface-low); border-radius: var(--dash-radius); font-size: 13px; color: var(--dash-text-muted);
}
.ops-avg-row strong { color: var(--dash-text); }

/* ═══ Risk ═══ */
.risk-summary-row { display: flex; gap: 20px; flex-wrap: wrap; }
.risk-stat { display: flex; align-items: baseline; gap: 6px; }
.risk-num { font-size: 28px; font-weight: 800; }
.risk-num.danger { color: #dc2626; }
.risk-desc { font-size: 13px; color: var(--dash-text-muted); }

.alert-preview, .alert-full-list { display: flex; flex-direction: column; gap: 6px; margin-top: 12px; }
.alert-row {
  display: flex; align-items: center; gap: 10px; padding: 10px 14px;
  background: var(--dash-surface-low); border-radius: var(--dash-radius); border-left: 3px solid var(--dash-text-muted);
  cursor: pointer; transition: all .15s;
}
.alert-row:hover { background: var(--dash-surface-high); }
.alert-row.full { min-height: 48px; }
.alert-icon { font-size: 16px; }
.alert-body { flex: 1; min-width: 0; }
.alert-title { font-weight: 600; font-size: 13px; }
.alert-desc { display: block; font-size: 12px; color: var(--dash-text-muted); margin-top: 2px; }
.alert-cat { font-size: 11px; color: var(--dash-text-subtle); }
.alert-case { font-size: 12px; color: var(--dash-text-muted); }
.alert-right { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.stalled-tag { font-size: 11px; color: #ef4444; font-weight: 600; }
.view-all-btn {
  background: none; border: none; color: var(--dash-primary); font-size: 13px;
  cursor: pointer; padding: 6px 0; text-align: center;
}
.view-all-btn:hover { text-decoration: underline; }

/* ═══ Results Grid ═══ */
.results-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
.result-card {
  background: var(--dash-surface-low); border-radius: var(--dash-radius); padding: 14px; text-align: center;
}
.result-card.gold { background: #fffbeb; border: 1px solid #fde68a; }
.result-value { font-size: 22px; font-weight: 800; color: var(--dash-text); letter-spacing: var(--ops-letter-spacing-display); }
.result-value.accent { color: var(--dash-primary); }
.result-label { font-size: 12px; color: var(--dash-text-muted); margin-top: 2px; }

/* ═══ Trend Chart ═══ */
.trend-section, .trend-detail-section { margin-top: 16px; }
.trend-chart {
  display: flex; gap: 6px; align-items: flex-end; height: 100px;
  padding: 8px 0;
}
.trend-chart.large { height: 140px; }
.trend-bar-col { display: flex; flex-direction: column; align-items: center; flex: 1; height: 100%; justify-content: flex-end; }
.trend-bar-col.large { min-width: 60px; }
.trend-bar {
  width: 100%; max-width: 40px; background: linear-gradient(180deg, var(--dash-primary), var(--dash-primary-container));
  border-radius: 4px 4px 0 0; transition: height .3s; min-height: 4px;
}
.trend-month { font-size: 11px; color: var(--dash-text-muted); margin-top: 4px; }
.trend-amt { font-size: 10px; color: var(--dash-text-subtle); }

.trend-table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 12px; }
.trend-table th { text-align: left; padding: 8px; border-bottom: 2px solid color-mix(in srgb, var(--dash-primary) 14%, white); color: var(--dash-text-muted); font-weight: 600; }
.trend-table td { padding: 8px; border-bottom: 1px solid var(--dash-border); }

/* ═══ Workload Table ═══ */
.workload-table-wrap { overflow-x: auto; }
.workload-table { width: 100%; border-collapse: collapse; font-size: 13px; }
.workload-table th {
  text-align: left; padding: 10px 12px; border-bottom: 2px solid color-mix(in srgb, var(--dash-primary) 14%, white);
  color: var(--dash-text-muted); font-weight: 600; background: var(--dash-surface-low);
}
.workload-table td { padding: 10px 12px; border-bottom: 1px solid var(--dash-border); }
.member-name { font-weight: 600; }
.text-danger { color: #dc2626; font-weight: 600; }
.load-badge {
  display: inline-block; padding: 2px 10px; border-radius: 999px;
  color: #fff; font-size: 11px; font-weight: 600;
}

/* ═══ Quick Nav ═══ */
.quick-nav {
  display: flex; gap: 10px; flex-wrap: wrap; margin-top: 8px; padding: 4px 0;
}

/* ═══ Empty State ═══ */
.empty-state { text-align: center; padding: 32px 20px; color: var(--dash-text-subtle); font-size: 14px; }

/* P1-B: Follow-up widget */
.fu-widget-section { }
.fu-widget-list { display: flex; flex-direction: column; gap: 6px; }
.fu-widget-card { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 8px; background: var(--dash-surface); border: 1px solid var(--dash-border); cursor: pointer; transition: all .15s; }
.fu-widget-card:hover { background: var(--dash-surface-high, rgba(255,255,255,0.06)); border-color: var(--dash-primary); }
.fu-widget-card.overdue { border-left: 3px solid #ff3b30; background: rgba(255,59,48,0.05); }
.fu-widget-left { display: flex; flex-direction: column; align-items: center; gap: 2px; font-size: 16px; min-width: 28px; }
.fu-widget-priority { font-size: 10px; }
.fu-widget-body { flex: 1; min-width: 0; }
.fu-widget-action { font-size: 13px; font-weight: 600; color: var(--dash-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fu-widget-meta { font-size: 11px; color: var(--dash-text-subtle); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fu-widget-due { font-size: 11px; color: var(--dash-text-subtle); white-space: nowrap; }
.fu-widget-due.overdue { color: #ff3b30; font-weight: 700; }

/* P1-E: Schedule widget */
.sched-widget-list { display: flex; flex-direction: column; gap: 6px; }
.sched-widget-card { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 8px; background: var(--dash-surface); border: 1px solid var(--dash-border); cursor: pointer; transition: all .15s; }
.sched-widget-card:hover { background: var(--dash-surface-high, rgba(255,255,255,0.06)); border-color: var(--dash-primary); }
.sched-widget-card.sched-overdue { border-left: 3px solid #ff3b30; background: rgba(255,59,48,0.05); }
.sched-widget-card.sched-today { border-left: 3px solid #f59e0b; background: rgba(245,158,11,0.05); }
.sched-type-chip { display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 600; background: var(--dash-primary-container, #e0e7ff); color: var(--dash-primary, #3b82f6); }
.sched-widget-body { flex: 1; min-width: 0; }
.sched-widget-title { font-size: 13px; font-weight: 600; color: var(--dash-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sched-widget-meta { font-size: 11px; color: var(--dash-text-subtle); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sched-widget-due { font-size: 11px; white-space: nowrap; color: var(--dash-text-subtle); font-family: 'Manrope', monospace; }
.sched-overdue .sched-widget-due { color: #ff3b30; font-weight: 700; }
.sched-today .sched-widget-due { color: #f59e0b; font-weight: 700; }
.count-badge.info { background: rgba(59,130,246,0.12); color: #3b82f6; }

@media (max-width: 700px) {
  .dashboard-header { flex-direction: column; align-items: flex-start; }
  .header-right { width: 100%; flex-wrap: wrap; }
  .tab-btn { min-width: 120px; flex: initial; }
}
</style>
