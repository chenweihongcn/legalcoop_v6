<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { caseApi } from '../api/cases'
import { extractApiError } from '../composables/useApiError'
import { usePermission } from '../composables/usePermission'
import { useWorkflow } from '../composables/useWorkflow'
import { useChainNav } from '../composables/useChainNav'
import type { CaseMemberInfo } from '../composables/usePermission'
import { APPROVAL_ACTION_META, type ApprovalActionType } from '../types/workflow'
import { resolveCaseCategoryDisplay, sanitizeCaseDisplayName } from '../utils/case-display-semantics'
import StageGuidancePanel from '../components/case/StageGuidancePanel.vue'
import { useToast } from '../composables/useToast'
import '../styles/workbench-ledger.css'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'

const route = useRoute()
const router = useRouter()
const { showToast } = useToast()
const caseId = computed(() => String(route.params.caseId || ''))

type RolePerspective = 'MANAGER' | 'EXECUTOR' | 'ASSISTANT' | 'LITIGATOR'
type BlockageItem = {
  id: string
  level: string
  type: string
  title: string
}
type ModuleCard = {
  key: string
  label: string
  tab: string
  icon: string
  count: number | string
  priority: number
  roles: RolePerspective[]
}
type ModuleCardView = ModuleCard & {
  order: number
  statusLabel: string
  statusClass: 'ok' | 'todo' | 'hot'
  statusReason: string
}
type ModuleColumnKey = 'left' | 'center' | 'right'

/* ─── 主链路导航 ─── */
const chainNav = useChainNav()

/* ─── state ─── */
const loading = ref(false)
const error = ref('')
const data = ref<any | null>(null)
const stageAdvancing = ref(false)
const approvals = ref<Array<{
  approvalId: string
  taskTitle?: string
  actionLabel: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  submitReason?: string
  rejectReason?: string
  updatedAt: string
}>>([])

/* ─── 角色视角 ─── */
const ROLE_META: Record<RolePerspective, { label: string; desc: string; icon: string }> = {
  MANAGER:   { label: '战略指挥盘', desc: '全局态势 · 团队调度 · 重大决策', icon: '🎯' },
  EXECUTOR:  { label: '战术推进盘', desc: '任务执行 · 资产追踪 · 进度推进', icon: '⚡' },
  ASSISTANT: { label: '执行支撑盘', desc: '文档准备 · 费用跟踪 · 材料整理', icon: '📋' },
  LITIGATOR: { label: '程序攻防盘', desc: '庭审安排 · 程序节点 · 证据组织', icon: '⚖️' },
}
const selectedRole = ref<RolePerspective>('MANAGER')
const moduleSort = ref<'priority' | 'value' | 'alpha'>('priority')
const moduleScope = ref<'CURRENT' | 'ALL'>('CURRENT')
const moduleLayoutMode = ref<'columns' | 'flow'>('columns')
const MODULE_TRACK_DEDUP_MS = 3000
const MODULE_TRACK_FLUSH_MS = 1200
const MODULE_TRACK_BATCH_SIZE = 5

const moduleTrackQueue: Array<{
  module: string
  role: string
  status: string
  sort: string
  scope: string
}> = []
const moduleTrackSeen = new Map<string, number>()
let moduleTrackTimer: ReturnType<typeof setTimeout> | null = null

/* ─── 权限体系集成 ─── */
const caseMembers = computed<CaseMemberInfo[]>(() => {
  const ROLE_MAP: Record<string, string> = {
    MANAGER: 'CASE_MANAGER', EXECUTOR: 'CASE_LEAD_LAWYER',
    ASSISTANT: 'CASE_ASSISTANT', LITIGATOR: 'CASE_LITIGATION',
  }
  return (data.value?.teamMembers || []).map((m: any) => ({
    userId: m.userId,
    roleCode: (ROLE_MAP[m.role] || 'CASE_READONLY') as any,
  }))
})
const permCtx = usePermission(caseMembers)
const workflowCtx = useWorkflow()

const currentUserRole = computed<RolePerspective>(() => {
  const me = (data.value?.teamMembers || []).find((m: any) => m.isCurrentUser)
  if (me) {
    const map: Record<string, RolePerspective> = { MANAGER: 'MANAGER', EXECUTOR: 'EXECUTOR', ASSISTANT: 'ASSISTANT', LITIGATOR: 'LITIGATOR' }
    return map[me.role] || 'MANAGER'
  }
  return 'MANAGER'
})

/* ─── 阶段感知行动 ─── */
const STAGE_ACTIONS: Record<string, Array<{ code: string; label: string }>> = {
  INTAKE:        [{ code: 'create_task', label: '创建任务' }, { code: 'add_material', label: '补充资料' }, { code: 'submit_approval', label: '发起审批' }],
  FILING:        [{ code: 'filing_apply', label: '立案申请' }, { code: 'assign_task', label: '分配任务' }, { code: 'add_evidence', label: '提交证据' }],
  INVESTIGATION: [{ code: 'start_investigation', label: '发起查控' }, { code: 'add_clue', label: '添加线索' }, { code: 'update_asset', label: '更新资产' }],
  DISPOSAL:      [{ code: 'apply_auction', label: '申请拍卖' }, { code: 'assess_asset', label: '评估资产' }, { code: 'update_progress', label: '更新进展' }],
  DISTRIBUTION:  [{ code: 'plan_distribution', label: '制定方案' }, { code: 'start_distribution', label: '发起分配' }, { code: 'notify_party', label: '通知当事人' }],
  CLOSURE:       [{ code: 'archive', label: '归档材料' }, { code: 'generate_report', label: '结案报告' }, { code: 'settle_fee', label: '费用结算' }],
}
const DEFAULT_ACTIONS = [{ code: 'create_task', label: '创建任务' }, { code: 'add_material', label: '添加材料' }, { code: 'submit_approval', label: '发起审批' }]

const stageActions = computed<Array<{ code: string; label: string }>>(() => {
  const code = data.value?.currentStage?.code?.toUpperCase() || ''
  if (data.value?.actions?.length) {
    return data.value.actions.filter((a: any) => a.enabled !== false).map((a: any) => ({ code: a.code, label: a.label }))
  }
  return STAGE_ACTIONS[code] || DEFAULT_ACTIONS
})

/* ─── 堵点排序 ─── */
const blockagesSorted = computed<BlockageItem[]>(() => {
  const items = data.value?.blockages || []
  const order: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 }
  return [...items].sort((a, b) => (order[a.level] ?? 3) - (order[b.level] ?? 3))
})

/* ─── 派生 ─── */
const isFullProcess = computed(() => data.value?.caseInfo?.closeRule !== 'ITEM_COMPLETION')
const isSingleMatter = computed(() => data.value?.caseInfo?.closeRule === 'ITEM_COMPLETION')
const pendingApprovals = computed(() => approvals.value.filter(a => a.status === 'PENDING'))
const battleDashboardMetrics = computed(() => {
  const kpi = data.value?.kpi || {}
  const todayEvents = Number(kpi.todayEvents || 0)
  const openTasks = Number(kpi.openTasks || 0)
  const overdueTasks = Number(kpi.overdueTasks || 0)
  const pendingCount = pendingApprovals.value.length

  return [
    {
      key: 'respondents',
      label: '当事人主体',
      value: String(Number(kpi.respondentsCount || 0)),
      note: '已接入主体与关系',
    },
    {
      key: 'clues',
      label: '资产线索',
      value: String(Number(kpi.assetClueCount || 0)),
      note: '已进入调查与核验入口',
    },
    {
      key: 'evidence',
      label: '证据数',
      value: String(Number(kpi.evidenceCount || 0)),
      note: '作战中心可引用证据',
    },
    {
      key: 'today',
      label: '今日事件',
      value: String(todayEvents),
      note: data.value?.nextDeadline?.date ? `最近节点：${formatDate(data.value.nextDeadline.date)}` : '今日待关注节点与事项',
    },
    {
      key: 'openTasks',
      label: '进行中任务',
      value: String(openTasks),
      note: '当前未办结任务数量',
    },
    {
      key: 'overdueTasks',
      label: '逾期任务',
      value: String(overdueTasks),
      note: overdueTasks > 0 ? `逾期 ${overdueTasks} 项，需优先清理` : '当前无逾期任务',
      tone: overdueTasks > 0 ? 'danger' : 'success',
    },
    {
      key: 'pendingApprovals',
      label: '待审批',
      value: String(pendingCount),
      note: pendingCount > 0 ? '审批链路仍有待处理节点' : '当前无待审批事项',
      tone: pendingCount > 0 ? 'warning' : undefined,
    },
  ]
})

const COLUMN_META_BY_ROLE: Record<RolePerspective, Record<ModuleColumnKey, string>> = {
  MANAGER: { left: '侦察区', center: '攻坚区', right: '收束区' },
  EXECUTOR: { left: '执行入口', center: '推进主线', right: '风险收口' },
  ASSISTANT: { left: '资料准备', center: '流程协同', right: '归集归档' },
  LITIGATOR: { left: '程序准备', center: '证据攻防', right: '结果沉淀' },
}
const columnTitles = computed<Record<ModuleColumnKey, string>>(() => COLUMN_META_BY_ROLE[selectedRole.value])

const statusConfig = computed(() => {
  const defaults = { tasksHotOverdue: 1, minClues: 1, minEvidence: 1 }
  const cfg = data.value?.moduleStatusConfig || {}
  return {
    tasksHotOverdue: Number(cfg.tasksHotOverdue ?? defaults.tasksHotOverdue),
    minClues: Number(cfg.minClues ?? defaults.minClues),
    minEvidence: Number(cfg.minEvidence ?? defaults.minEvidence),
  }
})

const visibleModuleCodes = computed<string[]>(() => {
  const raw = data.value?.visibleModules
  if (!Array.isArray(raw)) return []
  return raw
    .map((m: any) => (typeof m === 'string' ? m : String(m?.code || '')))
    .filter((code: string) => !!code)
})

const moduleLayoutOrder = computed<Record<string, number>>(() => {
  const layout = data.value?.moduleLayout || {}
  const seq = [
    ...(Array.isArray(layout.left) ? layout.left : []),
    ...(Array.isArray(layout.center) ? layout.center : []),
    ...(Array.isArray(layout.right) ? layout.right : []),
  ]
  return seq.reduce((acc: Record<string, number>, code: any, idx: number) => {
    const key = String(code || '')
    if (key && acc[key] == null) acc[key] = idx + 1
    return acc
  }, {})
})

const moduleCards = computed<ModuleCard[]>(() => {
  if (!data.value) return []
  const kpi = data.value.kpi || {}
  return [
    { key: 'clues', label: '线索调查', tab: 'clues', icon: '🧭', count: Number(kpi.assetClueCount || 0), priority: 1, roles: ['EXECUTOR', 'MANAGER'] },
    { key: 'evidence', label: '证据材料', tab: 'evidence', icon: '🧾', count: Number(kpi.evidenceCount || 0), priority: 2, roles: ['LITIGATOR', 'ASSISTANT', 'MANAGER'] },
    { key: 'tasks', label: '任务预警', tab: 'tasks', icon: '🚨', count: Number(kpi.openTasks || 0), priority: 3, roles: ['EXECUTOR', 'MANAGER'] },
    { key: 'files', label: '法律文书', tab: 'files', icon: '✍️', count: '-', priority: 4, roles: ['LITIGATOR', 'ASSISTANT', 'MANAGER'] },
    { key: 'funds', label: '案款费用', tab: 'funds', icon: '💰', count: '-', priority: 5, roles: ['ASSISTANT', 'MANAGER'] },
    { key: 'archive', label: '归档复盘', tab: 'archive', icon: '🗂️', count: '-', priority: 6, roles: ['MANAGER'] },
  ]
})

const battleCaseNameDisplay = computed(() => sanitizeCaseDisplayName(data.value?.caseInfo?.caseName) || '项目作战中心')

const battleCaseCategoryLabel = computed(() => {
  return resolveCaseCategoryDisplay({
    caseCategory: data.value?.caseInfo?.caseCategory,
    caseType: data.value?.caseInfo?.caseType,
    workflowType: data.value?.caseInfo?.workflowType,
    procedureType: data.value?.caseInfo?.procedureType,
    legacyType: data.value?.caseInfo?.legacyType,
  })
})

function getModuleStatus(card: ModuleCard): { statusLabel: string; statusClass: 'ok' | 'todo' | 'hot'; statusReason: string } {
  const overdue = Number(data.value?.kpi?.overdueTasks || 0)
  if (card.key === 'tasks' && overdue >= statusConfig.value.tasksHotOverdue) {
    return { statusLabel: '高优先', statusClass: 'hot', statusReason: `逾期任务 ${overdue} 项，达到阈值 ${statusConfig.value.tasksHotOverdue}` }
  }
  if (card.key === 'clues' && Number(card.count || 0) < statusConfig.value.minClues) {
    return { statusLabel: '待补齐', statusClass: 'todo', statusReason: `线索数量不足，阈值 ${statusConfig.value.minClues}` }
  }
  if (card.key === 'evidence' && Number(card.count || 0) < statusConfig.value.minEvidence) {
    return { statusLabel: '待补齐', statusClass: 'todo', statusReason: `证据数量不足，阈值 ${statusConfig.value.minEvidence}` }
  }
  if ((card.key === 'archive' && String(data.value?.currentStage?.code || '').toUpperCase() !== 'CLOSURE') || card.count === '-') {
    return { statusLabel: '待补齐', statusClass: 'todo', statusReason: '当前阶段或数据尚未满足完整归档条件' }
  }
  return { statusLabel: '正常', statusClass: 'ok', statusReason: '模块数据处于可推进状态' }
}

const modulesForDisplay = computed<ModuleCardView[]>(() => {
  let cards = moduleCards.value.filter(card => visibleModuleCodes.value.length === 0 || visibleModuleCodes.value.includes(card.key))
  if (moduleScope.value === 'CURRENT') {
    cards = cards.filter(card => card.roles.includes(selectedRole.value))
  }
  const enriched = cards.map((card) => {
    const state = getModuleStatus(card)
    return {
      ...card,
      order: moduleLayoutOrder.value[card.key] ?? card.priority,
      statusLabel: state.statusLabel,
      statusClass: state.statusClass,
      statusReason: state.statusReason,
    }
  })
  if (moduleSort.value === 'alpha') {
    return [...enriched].sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'))
  }
  if (moduleSort.value === 'value') {
    return [...enriched].sort((a, b) => {
      const aVal = typeof a.count === 'number' ? a.count : -1
      const bVal = typeof b.count === 'number' ? b.count : -1
      return bVal - aVal
    })
  }
  return [...enriched].sort((a, b) => a.order - b.order)
})

const modulesByColumns = computed<Record<ModuleColumnKey, ModuleCardView[]>>(() => {
  const columns: Record<ModuleColumnKey, ModuleCardView[]> = { left: [], center: [], right: [] }
  const cards = modulesForDisplay.value
  const pushed = new Set<string>()
  const colKeys: ModuleColumnKey[] = ['left', 'center', 'right']

  if (moduleSort.value === 'priority') {
    const layout = data.value?.moduleLayout || {}
    for (const col of colKeys) {
      const order = Array.isArray(layout[col]) ? layout[col] : []
      for (const code of order) {
        const card = cards.find(c => c.key === String(code))
        if (card && !pushed.has(card.key)) {
          columns[col].push(card)
          pushed.add(card.key)
        }
      }
    }
  }

  const remain = cards.filter(c => !pushed.has(c.key))
  for (const card of remain) {
    const first = colKeys
      .map(k => ({ key: k, len: columns[k].length }))
      .sort((a, b) => a.len - b.len)[0]
    const target: ModuleColumnKey = first?.key || 'left'
    columns[target].push(card)
  }
  return columns
})

watch(selectedRole, (role) => {
  moduleScope.value = 'CURRENT'
  moduleLayoutMode.value = 'columns'
  if (role === 'EXECUTOR') {
    moduleSort.value = 'value'
    return
  }
  if (role === 'ASSISTANT') {
    moduleSort.value = 'alpha'
    return
  }
  moduleSort.value = 'priority'
})

/* ─── helpers ─── */
function money(v?: string) {
  const n = Number(v || 0)
  if (Number.isNaN(n)) return '0.00'
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function riskClass(risk?: string) {
  if (!risk) return ''
  const r = risk.toUpperCase()
  return r === 'HIGH' ? 'high' : r === 'MEDIUM' ? 'medium' : ''
}
function riskLabel(risk?: string) {
  if (!risk) return '正常'
  const m: Record<string, string> = { HIGH: '高风险', MEDIUM: '中风险', LOW: '低风险', NORMAL: '正常' }
  return m[risk.toUpperCase()] || risk
}
function formatDate(d?: string) {
  if (!d) return '-'
  return new Date(d).toLocaleDateString('zh-CN')
}
function goBack() {
  // 主链路智能返回：根据来源回到正确节点
  chainNav.goBack()
}
function goToDetailTab(tab: string) {
  router.push({ path: `/app/cases/${caseId.value}/detail`, query: { tab } })
}
function goToInterestCalc(source: 'tools' | 'battle' = 'tools') {
  const principal = Number(data.value?.caseInfo?.principalAmount || 0)
  router.push({
    name: 'CaseInterestCalc',
    params: { caseId: caseId.value },
    query: {
      source,
      mode: source === 'battle' ? 'QUICK' : 'STANDARD',
      ...(principal > 0 ? { principal: String(principal) } : {}),
    },
  })
}

function scheduleModuleTrackFlush() {
  if (moduleTrackTimer || moduleTrackQueue.length === 0) return
  moduleTrackTimer = setTimeout(() => {
    void flushModuleTrackQueue(false)
  }, MODULE_TRACK_FLUSH_MS)
}

async function flushModuleTrackQueue(flushAll: boolean) {
  if (moduleTrackTimer) {
    clearTimeout(moduleTrackTimer)
    moduleTrackTimer = null
  }
  if (moduleTrackQueue.length === 0) return

  const count = flushAll ? moduleTrackQueue.length : Math.min(moduleTrackQueue.length, MODULE_TRACK_BATCH_SIZE)
  const batch = moduleTrackQueue.splice(0, count)

  await Promise.allSettled(
    batch.map((payload) => caseApi.reportBattleCenterModuleClick(caseId.value, payload))
  )

  if (moduleTrackQueue.length > 0) {
    scheduleModuleTrackFlush()
  }
}

function trackModuleClick(mod: ModuleCardView) {
  const payload = {
    module: mod.key,
    role: selectedRole.value,
    status: mod.statusLabel,
    sort: moduleSort.value,
    scope: moduleScope.value,
  }
  const signature = `${payload.module}|${payload.role}|${payload.status}|${payload.sort}|${payload.scope}`
  const now = Date.now()
  const last = moduleTrackSeen.get(signature) || 0
  if (now - last < MODULE_TRACK_DEDUP_MS) return
  moduleTrackSeen.set(signature, now)
  moduleTrackQueue.push(payload)
  scheduleModuleTrackFlush()
}
function openModule(mod: ModuleCardView) {
  trackModuleClick(mod)
  goToDetailTab(mod.tab)
}
function switchRole(role: RolePerspective) { selectedRole.value = role }
function handleAction(code: string) {
  // 行动分发 — 权限体系集成：先检查权限再执行
  if (!permCtx.can('ACTION.CASE.EDIT') && code !== 'add_material') {
    console.warn('[BattleCenter] permission denied for action:', code)
    return
  }
  // 审批流集成：submit_approval 走审批发起权校验
  if (code === 'submit_approval') {
    const canAny = (Object.keys(APPROVAL_ACTION_META) as ApprovalActionType[])
      .some(at => workflowCtx.canInitiateApproval(at))
    if (!canAny) {
      console.warn('[BattleCenter] no approval initiation rights')
      return
    }
  }
  if (code === 'add_material' || code === 'add_evidence') {
    goToDetailTab('evidence')
    return
  }
  console.log('[BattleCenter] action:', code, 'caseId:', caseId.value)
}

/* ─── 门控"去完成"导航 ─── */
async function handleStageAdvance(stage: string) {
  if (!stage || stageAdvancing.value) return
  stageAdvancing.value = true
  try {
    const updated = await caseApi.updateCase(caseId.value, { stageCode: stage })
    showToast(`已推进到阶段：${stage}`, 'success')
    if (updated?.matterRecalc?.currentMainItemCodeInvalid) {
      showToast('阶段切换后原事项已不适用，系统已清空该事项，请重新选择。', 'info')
    } else if (updated?.matterRecalc?.subItemsTrimmed) {
      showToast('阶段切换后事项配置已自动收敛，请确认当前事项。', 'info')
    }
    await fetchBattleCenter()
  } catch (e: any) {
    showToast(e?.response?.data?.message || e?.message || '阶段推进失败', 'error')
  } finally {
    stageAdvancing.value = false
  }
}

/* ─── fetch ─── */
async function fetchBattleCenter() {
  loading.value = true
  error.value = ''
  try {
    const [battleData, approvalData] = await Promise.all([
      caseApi.getBattleCenter(caseId.value),
      caseApi.getCaseApprovals(caseId.value),
    ])
    data.value = battleData
    approvals.value = approvalData
    // 主链路意图驱动角色选择：优先链路意图 > 用户在案件中的角色 > 默认MANAGER
    if (chainNav.suggestedRole.value) {
      selectedRole.value = chainNav.suggestedRole.value as RolePerspective
    } else {
      selectedRole.value = currentUserRole.value
    }
  } catch (e: any) {
    error.value = extractApiError(e).message || '加载作战中心失败'
  } finally {
    loading.value = false
  }
}

onBeforeUnmount(() => {
  void flushModuleTrackQueue(true)
})

onMounted(fetchBattleCenter)
</script>

<template>
  <div class="bc-page theme-ops-density theme-workbench-ledger">
    <!-- ═══════ Layer 1: 顶部案件头部 ═══════ -->
    <!-- 主链路面包屑 -->
    <nav v-if="chainNav.breadcrumbs.value.length > 1" class="chain-breadcrumb">
      <template v-for="(crumb, idx) in chainNav.breadcrumbs.value" :key="idx">
        <span v-if="idx > 0" class="crumb-sep">›</span>
        <a
          v-if="crumb.path && !crumb.active"
          class="crumb-link"
          @click.prevent="router.push(crumb.path)"
        >{{ crumb.icon }} {{ crumb.label }}</a>
        <span v-else class="crumb-current">{{ crumb.icon }} {{ crumb.label }}</span>
      </template>
    </nav>

    <header class="bc-header">
      <div class="header-left">
        <button class="btn-back" @click="goBack" :title="chainNav.originLabel.value">←</button>
        <div class="header-identity">
          <div class="header-title-row">
            <h1>{{ battleCaseNameDisplay }}</h1>
            <span class="pill stage-pill" v-if="data?.currentStage">{{ data.currentStage.label }}</span>
            <span class="pill type-pill" v-if="battleCaseCategoryLabel">{{ battleCaseCategoryLabel }}</span>
            <span class="pill risk-pill" :class="riskClass(data?.caseInfo?.riskLevel)" v-if="data?.caseInfo?.riskLevel">{{ riskLabel(data.caseInfo.riskLevel) }}</span>
            <span class="pill close-pill" v-if="isSingleMatter">单一事项</span>
          </div>
          <div class="header-meta">
            <span>{{ data?.caseInfo?.caseNo || '-' }}</span>
            <span>委托人：{{ data?.caseInfo?.clientName || '-' }}</span>
            <span>负责人：{{ data?.caseInfo?.managerLawyer || '-' }}</span>
            <span v-if="data?.caseInfo?.filingCourt">管辖法院：{{ data.caseInfo.filingCourt }}</span>
          </div>
        </div>
      </div>
      <div class="header-amount" v-if="data?.caseInfo?.principalAmount">
        <span class="amount-label">执行标的</span>
        <span class="amount-value">¥{{ money(data.caseInfo.principalAmount) }}</span>
      </div>
    </header>

    <!-- 角色视角选择器 -->
    <nav class="role-bar" v-if="data">
      <button
        v-for="(meta, role) in ROLE_META"
        :key="role"
        class="role-tab"
        :class="{ active: selectedRole === role }"
        @click="switchRole(role as RolePerspective)"
      >
        <span class="role-icon">{{ meta.icon }}</span>
        <span class="role-label">{{ meta.label }}</span>
      </button>
      <span class="role-hint">{{ ROLE_META[selectedRole].desc }}</span>
    </nav>

    <section class="unified-tools" v-if="data">
      <span class="tools-label">统一工具</span>
      <WorkbenchActionButton variant="secondary" size="sm" @click="goToInterestCalc('tools')">📐 利息计算引擎</WorkbenchActionButton>
    </section>

    <!-- Loading / Error -->
    <div v-if="loading" class="state-box">作战中心载入中…</div>
    <div v-else-if="error" class="state-box error">{{ error }}</div>

    <template v-else-if="data">
      <!-- ═══════ Layer 2: 首屏态势区 ═══════ -->
      <section class="situation-zone">
        <div class="situation-main">
          <!-- 态势 -->
          <div class="sit-left">
            <div class="sit-card sit-objective">
              <h3>当前态势</h3>
              <p class="objective-text" v-if="data.situationNote">{{ data.situationNote }}</p>
              <p class="objective-text muted" v-else>案件处于「{{ data.currentStage.label }}」阶段{{ isSingleMatter ? '，事项完成即办结' : '' }}</p>
              <div class="deadline-row" v-if="data.nextDeadline">
                <span class="deadline-icon">⏰</span>
                <span>{{ data.nextDeadline.label }}：{{ formatDate(data.nextDeadline.date) }}</span>
              </div>
            </div>
            <div class="sit-card sit-blockages" v-if="blockagesSorted.length">
              <h3>堵点与风险 <span class="badge danger">{{ blockagesSorted.length }}</span></h3>
              <ul class="blockage-list">
                <li v-for="b in blockagesSorted.slice(0, 5)" :key="b.id" class="blockage-item" :class="b.level.toLowerCase()">
                  <span class="blockage-type">{{ b.type === 'BLOCKAGE' ? '堵点' : '风险' }}</span>
                  <span>{{ b.title }}</span>
                </li>
              </ul>
            </div>
          </div>
          <!-- KPI -->
          <div class="sit-center">
            <WorkbenchDashboardStrip :metrics="battleDashboardMetrics" />
          </div>
        </div>

        <aside class="sit-right">
          <article class="tower-card">
            <h3>审批总览</h3>
            <div v-if="approvals.length" class="tower-stats">
              <div class="stat-cell"><b>{{ pendingApprovals.length }}</b><span>待处理</span></div>
              <div class="stat-cell"><b>{{ approvals.filter(a => a.status === 'APPROVED').length }}</b><span>已通过</span></div>
              <div class="stat-cell"><b>{{ approvals.filter(a => a.status === 'REJECTED').length }}</b><span>已退回</span></div>
            </div>
            <p v-else class="card-note">暂无审批记录</p>
          </article>

          <article class="tower-card risk-tower" :class="riskClass(data.caseInfo.riskLevel)">
            <h3>风险概览</h3>
            <div class="risk-overview">
              <span class="risk-indicator" :class="riskClass(data.caseInfo.riskLevel)">{{ riskLabel(data.caseInfo.riskLevel) }}</span>
              <p class="card-note" v-if="blockagesSorted.length">{{ blockagesSorted.length }} 个堵点/风险待关注</p>
              <p class="card-note" v-else>当前无堵点风险</p>
            </div>
          </article>

          <article class="tower-card">
            <h3>阶段里程碑</h3>
            <div class="milestone">
              <span class="milestone-stage">{{ data.currentStage.label }}</span>
              <span class="milestone-sub" v-if="data.caseInfo.processEntryStage">接入起点：{{ data.caseInfo.processEntryStage }}</span>
              <span class="milestone-sub">{{ isFullProcess ? '全流程阶段推进' : '事项完成即办结' }}</span>
            </div>
          </article>

          <article class="tower-card">
            <h3>团队配置</h3>
            <div v-if="data.teamMembers?.length" class="team-list compact">
              <div v-for="m in data.teamMembers.slice(0, 5)" :key="m.userId" class="team-member">
                <span class="member-avatar">{{ m.name.charAt(0) }}</span>
                <span class="member-name">{{ m.name }}</span>
              </div>
            </div>
            <p v-else class="card-note">暂无团队成员数据</p>
          </article>
        </aside>
      </section>

      <section class="guidance-strip">
        <StageGuidancePanel
          :case-id="caseId"
          @advance="handleStageAdvance"

        />
      </section>

      <!-- 快捷行动栏 -->
      <section class="action-bar">
        <WorkbenchActionButton
          v-for="(act, idx) in stageActions"
          :key="act.code"
          size="sm"
          :variant="idx === 0 ? 'primary' : 'secondary'"
          @click="handleAction(act.code)"
        >{{ act.label }}</WorkbenchActionButton>
      </section>

      <!-- ═══════ Layer 3: 主战区（角色感知） ═══════ -->
      <section class="battle-zone">
        <!-- 负责人 — 战略指挥盘 -->
        <template v-if="selectedRole === 'MANAGER'">
          <div class="bz-grid cols-2">
            <article class="bz-card wide">
              <h3>团队配置</h3>
              <div v-if="data.teamMembers?.length" class="team-list">
                <div v-for="m in data.teamMembers" :key="m.userId" class="team-member">
                  <span class="member-avatar">{{ m.name.charAt(0) }}</span>
                  <span class="member-name">{{ m.name }}</span>
                  <span class="member-role">{{ m.roleLabel }}</span>
                </div>
              </div>
              <p v-else class="empty-hint">暂无团队成员数据</p>
            </article>
            <article class="bz-card">
              <h3>审批总览</h3>
              <div v-if="approvals.length" class="stat-row">
                <div class="stat-cell"><b>{{ pendingApprovals.length }}</b><span>待处理</span></div>
                <div class="stat-cell"><b>{{ approvals.filter(a => a.status === 'APPROVED').length }}</b><span>已通过</span></div>
                <div class="stat-cell"><b>{{ approvals.filter(a => a.status === 'REJECTED').length }}</b><span>已退回</span></div>
              </div>
              <p v-else class="empty-hint">暂无审批记录</p>
            </article>
            <article class="bz-card">
              <h3>风险概览</h3>
              <div class="risk-overview">
                <span class="risk-indicator" :class="riskClass(data.caseInfo.riskLevel)">{{ riskLabel(data.caseInfo.riskLevel) }}</span>
                <p class="card-note" v-if="blockagesSorted.length">{{ blockagesSorted.length }} 个堵点/风险待关注</p>
                <p class="card-note" v-else>当前无堵点风险</p>
              </div>
            </article>
            <article class="bz-card">
              <h3>阶段里程碑</h3>
              <div class="milestone">
                <span class="milestone-stage">{{ data.currentStage.label }}</span>
                <span class="milestone-sub" v-if="data.caseInfo.processEntryStage">接入起点：{{ data.caseInfo.processEntryStage }}</span>
                <span class="milestone-sub">{{ isFullProcess ? '全流程阶段推进' : '事项完成即办结' }}</span>
              </div>
            </article>
          </div>
        </template>

        <!-- 执行律师 — 战术推进盘 -->
        <template v-else-if="selectedRole === 'EXECUTOR'">
          <div class="bz-grid cols-2">
            <article class="bz-card wide">
              <h3>执行任务</h3>
              <div class="stat-row">
                <div class="stat-cell"><b>{{ data.kpi.openTasks }}</b><span>进行中</span></div>
                <div class="stat-cell danger" v-if="data.kpi.overdueTasks > 0"><b>{{ data.kpi.overdueTasks }}</b><span>已逾期</span></div>
                <div class="stat-cell"><b>{{ data.kpi.todayEvents }}</b><span>今日事件</span></div>
              </div>
              <p class="card-note">任务详情将在后续模块中展开</p>
            </article>
            <article class="bz-card">
              <h3>线索调查</h3>
              <div class="big-number"><b>{{ data.kpi.assetClueCount }}</b><span>条线索</span></div>
              <p class="card-note">已接入线索调查工作台，可继续核验、冻结、回款与轨迹记录</p>
            </article>
            <article class="bz-card">
              <h3>执行进度</h3>
              <div class="milestone">
                <span class="milestone-stage">{{ data.currentStage.label }}</span>
                <span class="milestone-sub">标的 ¥{{ money(data.caseInfo.principalAmount) }}</span>
              </div>
            </article>
            <article class="bz-card wide">
              <h3>💰 金额计算引擎</h3>
              <div class="stat-row">
                <div class="stat-cell"><b>¥{{ money(data.caseInfo.principalAmount) }}</b><span>执行标的</span></div>
                <div class="stat-cell"><b>-</b><span>迟延利息</span></div>
                <div class="stat-cell"><b>-</b><span>剩余未清</span></div>
              </div>
              <button class="bz-link-btn" @click="goToInterestCalc('battle')">
                📐 打开利息计算引擎 →
              </button>
            </article>
          </div>
        </template>

        <!-- 协办人 — 执行支撑盘 -->
        <template v-else-if="selectedRole === 'ASSISTANT'">
          <div class="bz-grid cols-2">
            <article class="bz-card wide">
              <h3>文档与材料</h3>
              <div class="stat-row">
                <div class="stat-cell"><b>{{ data.kpi.evidenceCount }}</b><span>证据材料</span></div>
              </div>
              <p class="card-note">文档管理模块即将挂载</p>
            </article>
            <article class="bz-card" @click="goToDetailTab('funds')" style="cursor:pointer">
              <h3>💰 费用跟踪</h3>
              <div class="stat-row">
                <div class="stat-cell"><b>-</b><span>已回款</span></div>
                <div class="stat-cell"><b>-</b><span>已支出</span></div>
              </div>
              <p class="card-note">点击查看费用管理 →</p>
            </article>
            <article class="bz-card" @click="goToDetailTab('files')" style="cursor:pointer">
              <h3>📋 材料清单</h3>
              <p class="card-note">点击查看材料准备清单 →</p>
            </article>
          </div>
        </template>

        <!-- 诉讼律师 — 程序攻防盘 -->
        <template v-else-if="selectedRole === 'LITIGATOR'">
          <div class="bz-grid cols-2">
            <article class="bz-card wide">
              <h3>程序节点</h3>
              <div class="court-info">
                <span v-if="data.caseInfo.filingCourt">管辖法院：{{ data.caseInfo.filingCourt }}</span>
                <span>当前阶段：{{ data.currentStage.label }}</span>
              </div>
              <p class="card-note">庭审日历与程序节点即将上线</p>
            </article>
            <article class="bz-card" @click="goToDetailTab('evidence')" style="cursor:pointer">
              <h3>证据清单</h3>
              <div class="big-number"><b>{{ data.kpi.evidenceCount }}</b><span>份证据</span></div>
              <p class="card-note">点击查看证据组织面板 →</p>
            </article>
            <article class="bz-card" @click="goToDetailTab('files')" style="cursor:pointer">
              <h3>法律文书</h3>
              <p class="card-note">点击进入文书快速生成 →</p>
            </article>
          </div>
        </template>
      </section>

      <!-- ═══════ Layer 4: 动态流 + 快速入口 ═══════ -->
      <section class="ops-zone">
        <article class="ops-card modules-card">
          <div class="ops-head">
            <h3>模块捷径</h3>
            <div class="ops-actions">
              <select class="ops-select" v-model="moduleLayoutMode">
                <option value="columns">分栏视图</option>
                <option value="flow">流式视图</option>
              </select>
              <select class="ops-select" v-model="moduleScope">
                <option value="CURRENT">当前角色</option>
                <option value="ALL">全部模块</option>
              </select>
              <select class="ops-select" v-model="moduleSort">
                <option value="priority">按优先级</option>
                <option value="value">按数据量</option>
                <option value="alpha">按名称</option>
              </select>
              <button class="ops-link-btn" @click="goToDetailTab('overview')">进入完整详情</button>
            </div>
          </div>
          <div v-if="moduleLayoutMode === 'columns'" class="module-columns">
            <div class="module-column">
              <p class="module-col-title">{{ columnTitles.left }}</p>
              <button v-for="mod in modulesByColumns.left" :key="mod.key" class="module-item" :class="`domain-${mod.key}`" @click="openModule(mod)">
                <span class="module-status" :class="mod.statusClass" :title="mod.statusReason">{{ mod.statusLabel }}</span>
                <span class="module-icon">{{ mod.icon }}</span>
                <b>{{ mod.count }}</b><span>{{ mod.label }}</span>
              </button>
            </div>
            <div class="module-column">
              <p class="module-col-title">{{ columnTitles.center }}</p>
              <button v-for="mod in modulesByColumns.center" :key="mod.key" class="module-item" :class="`domain-${mod.key}`" @click="openModule(mod)">
                <span class="module-status" :class="mod.statusClass" :title="mod.statusReason">{{ mod.statusLabel }}</span>
                <span class="module-icon">{{ mod.icon }}</span>
                <b>{{ mod.count }}</b><span>{{ mod.label }}</span>
              </button>
            </div>
            <div class="module-column">
              <p class="module-col-title">{{ columnTitles.right }}</p>
              <button v-for="mod in modulesByColumns.right" :key="mod.key" class="module-item" :class="`domain-${mod.key}`" @click="openModule(mod)">
                <span class="module-status" :class="mod.statusClass" :title="mod.statusReason">{{ mod.statusLabel }}</span>
                <span class="module-icon">{{ mod.icon }}</span>
                <b>{{ mod.count }}</b><span>{{ mod.label }}</span>
              </button>
            </div>
          </div>
          <div v-else class="module-grid">
            <button v-for="mod in modulesForDisplay" :key="mod.key" class="module-item" :class="`domain-${mod.key}`" @click="openModule(mod)">
              <span class="module-status" :class="mod.statusClass" :title="mod.statusReason">{{ mod.statusLabel }}</span>
              <span class="module-icon">{{ mod.icon }}</span>
              <b>{{ mod.count }}</b><span>{{ mod.label }}</span>
            </button>
          </div>
          <p v-if="!modulesForDisplay.length" class="card-note">当前筛选条件下暂无可展示模块</p>
        </article>

        <article class="ops-card timeline-card">
          <div class="ops-head">
            <h3>审批动态</h3>
            <button class="ops-link-btn" @click="goToDetailTab('audit')">查看完整审计</button>
          </div>
          <div v-if="approvals.length" class="timeline-list">
            <div v-for="a in approvals.slice(0, 6)" :key="a.approvalId" class="timeline-item">
              <div class="timeline-title-row">
                <strong>{{ a.actionLabel }}</strong>
                <span class="approval-status" :class="a.status.toLowerCase()">{{ a.status === 'PENDING' ? '待审批' : a.status === 'APPROVED' ? '已通过' : '已退回' }}</span>
              </div>
              <p v-if="a.taskTitle" class="timeline-note">任务：{{ a.taskTitle }}</p>
              <p class="timeline-note">更新：{{ formatDate(a.updatedAt) }}</p>
            </div>
          </div>
          <p v-else class="card-note">暂无审批动态</p>
        </article>
      </section>
    </template>

    <router-view />
  </div>
</template>

<style scoped>
.bc-page { width: 100%; padding: 12px 10px 18px; color: var(--wb-text-body, #344054); }

/* ── Chain Breadcrumb ── */
.chain-breadcrumb {
  display: flex; align-items: center; gap: 6px; margin-bottom: 8px;
  font-size: 12px; color: var(--wb-text-muted, #667085);
}
.crumb-link { color: var(--wb-primary, #0f4c81); cursor: pointer; text-decoration: none; }
.crumb-link:hover { text-decoration: underline; }
.crumb-current { color: var(--wb-text-body, #344054); font-weight: 600; }
.crumb-sep { color: var(--wb-border, #e4e7ec); }

/* ── Layer 1: Header ── */
.bc-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 8px; padding-bottom: 12px; border-bottom: 1px solid var(--wb-border, #e4e7ec); }
.header-left { display: flex; gap: 12px; align-items: flex-start; flex: 1; min-width: 0; }
.btn-back { border: none; background: transparent; color: var(--wb-primary, #0f4c81); cursor: pointer; font-size: 18px; padding: 4px 6px; line-height: 1; border-radius: 6px; }
.btn-back:hover { background: rgba(15, 76, 129, 0.08); }
.header-identity { min-width: 0; }
.header-title-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.header-title-row h1 { margin: 0; font-size: 22px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 460px; }
.pill { font-size: 11px; padding: 2px 8px; border-radius: 999px; white-space: nowrap; font-weight: 500; }
.stage-pill { background: rgba(15, 76, 129, 0.08); color: var(--wb-primary, #0f4c81); }
.type-pill { background: var(--wb-surface-muted, #f8fafc); color: var(--wb-text-body, #344054); }
.risk-pill { background: var(--color-risk-low-soft); color: var(--color-risk-low); }
.risk-pill.high { background: var(--color-risk-high-soft); color: var(--color-risk-high); }
.risk-pill.medium { background: var(--color-risk-medium-soft); color: var(--color-risk-medium); }
.close-pill { background: var(--color-risk-resolved-soft); color: var(--color-risk-resolved); }
.header-meta { display: flex; gap: 14px; margin-top: 6px; font-size: 12px; color: var(--wb-text-muted, #667085); flex-wrap: wrap; }
.header-amount { text-align: right; flex-shrink: 0; }
.amount-label { display: block; font-size: 11px; color: var(--wb-text-muted, #667085); }
.amount-value { display: block; font-size: 26px; font-weight: 700; color: var(--wb-primary, #0f4c81); margin-top: 2px; }

/* ── Role Bar ── */
.role-bar { display: flex; align-items: center; gap: 4px; margin-bottom: 12px; padding: 6px 0; border-bottom: 1px solid var(--wb-border, #e4e7ec); }
.role-tab { display: flex; align-items: center; gap: 4px; border: 1px solid var(--wb-border, #e4e7ec); background: var(--wb-content-surface, #ffffff); padding: 6px 14px; border-radius: 8px; cursor: pointer; font-size: 13px; color: var(--wb-text-muted, #667085); transition: all .15s; }
.role-tab:hover { border-color: rgba(15, 76, 129, 0.24); color: var(--wb-text-body, #344054); }
.role-tab.active { background: var(--wb-primary, #0f4c81); color: #ffffff; border-color: var(--wb-primary, #0f4c81); }
.role-icon { font-size: 14px; }
.role-hint { margin-left: auto; font-size: 12px; color: var(--wb-text-muted, #667085); }

/* ── Unified Tools ── */
.unified-tools { display: flex; align-items: center; gap: 8px; margin: -4px 0 12px; }
.tools-label { font-size: 12px; color: var(--wb-text-muted, #667085); }
.tool-btn { font-size: 12px; font-weight: 500; }

/* ── State ── */
.state-box { border: 1px solid var(--wb-border, #e4e7ec); border-radius: 10px; padding: 20px; text-align: center; color: var(--wb-text-muted, #667085); background: var(--wb-content-surface, #ffffff); }
.state-box.error { color: var(--color-risk-high); border-color: var(--color-risk-high); background: var(--color-risk-high-soft); }

/* ── Layer 2: Situation Zone ── */
.situation-zone { display: grid; grid-template-columns: minmax(0, 2fr) minmax(320px, 1fr); gap: 12px; margin-bottom: 10px; }
.situation-main { display: grid; grid-template-columns: minmax(260px, 1fr) minmax(0, 2fr); gap: 12px; min-width: 0; }
.guidance-strip { margin-bottom: 10px; }
.sit-card { border: 1px solid var(--wb-border, #e4e7ec); border-radius: 10px; background: var(--wb-content-surface, #ffffff); padding: 12px; box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.sit-card h3 { margin: 0 0 8px; font-size: 14px; }
.sit-left { display: flex; flex-direction: column; gap: 10px; }
.sit-objective .objective-text { font-size: 13px; line-height: 1.5; margin: 0; }
.sit-objective .objective-text.muted { color: var(--wb-text-muted, #667085); }
.deadline-row { display: flex; align-items: center; gap: 6px; margin-top: 8px; font-size: 12px; color: var(--color-risk-medium); }
.deadline-icon { font-size: 14px; }
.blockage-list { list-style: none; padding: 0; margin: 0; }
.blockage-item { display: flex; gap: 6px; align-items: center; font-size: 12px; padding: 4px 0; border-bottom: 1px solid var(--wb-border, #e4e7ec); }
.blockage-item:last-child { border-bottom: none; }
.blockage-type { font-size: 10px; padding: 1px 5px; border-radius: 4px; font-weight: 600; }
.blockage-item.high .blockage-type { background: var(--color-risk-high-soft); color: var(--color-risk-high); }
.blockage-item.medium .blockage-type { background: var(--color-risk-medium-soft); color: var(--color-risk-medium); }
.blockage-item.low .blockage-type { background: var(--color-risk-low-soft); color: var(--color-risk-low); }
.badge { font-size: 10px; padding: 1px 6px; border-radius: 999px; font-weight: 600; }
.badge.danger { background: var(--color-risk-high-soft); color: var(--color-risk-high); }
.badge.warn { background: var(--color-risk-medium-soft); color: var(--color-risk-medium); }
.sit-center { min-width: 0; }
.kpi-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; width: 100%; }
.kpi-card { border: 1px solid var(--color-border); border-radius: 10px; padding: 10px; background: var(--color-surface); text-align: center; }
.kpi-card b { display: block; font-size: 22px; }
.kpi-card span { font-size: 11px; color: var(--color-text-secondary); }
.kpi-card.danger b { color: var(--color-risk-high); }
.sit-right { display: grid; gap: 10px; align-content: start; }
.tower-card { border: 1px solid var(--wb-border, #e4e7ec); border-radius: 10px; background: var(--wb-content-surface, #ffffff); padding: 12px; box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.tower-card h3 { margin: 0 0 8px; font-size: 14px; }
.tower-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.approval-mini-list { list-style: none; padding: 0; margin: 0; }
.approval-mini-list li { font-size: 12px; padding: 4px 0; border-bottom: 1px solid var(--color-border); }
.approval-mini-list li:last-child { border-bottom: none; }
.approval-mini-task { color: var(--color-text-secondary); }
.sit-status .status-ok { margin: 0; font-size: 14px; color: var(--color-risk-resolved); }

/* ── Action Bar ── */
.action-bar { display: flex; gap: 8px; margin-bottom: 14px; flex-wrap: wrap; }
.action-btn { border: 1px solid var(--btn-secondary-border); background: var(--btn-secondary-bg); color: var(--btn-secondary-fg); padding: 6px 16px; border-radius: 8px; cursor: pointer; font-size: 13px; font-weight: 500; transition: all .15s; }
.action-btn:hover { background: var(--btn-secondary-bg-hover); border-color: var(--color-primary-functional); }
.action-btn.primary { background: var(--btn-primary-bg); border-color: var(--btn-primary-bg); color: var(--btn-primary-fg); }
.action-btn.primary:hover { background: var(--btn-primary-bg-hover); border-color: var(--btn-primary-bg-hover); }

/* ── Layer 3: Battle Zone ── */
.battle-zone { margin-bottom: 14px; }
.bz-grid { display: grid; gap: 12px; }
.cols-2 { grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); }
.bz-card { border: 1px solid var(--wb-border, #e4e7ec); border-radius: 12px; background: var(--wb-content-surface, #ffffff); padding: 14px; box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.bz-card.wide { grid-column: span 2; }
.bz-card h3 { margin: 0 0 10px; font-size: 15px; }
.empty-hint, .card-note { margin: 8px 0 0; font-size: 12px; color: var(--wb-text-muted, #667085); }
.bz-link-btn { display: inline-flex; align-items: center; gap: 4px; margin-top: 10px; padding: 6px 14px; background: var(--color-primary-soft); border: 1px solid var(--btn-secondary-border); border-radius: 6px; color: var(--color-primary-functional); font-size: 13px; font-weight: 500; cursor: pointer; transition: background 0.15s; }
.bz-link-btn:hover { background: var(--color-primary-soft); }
.team-list { display: flex; gap: 12px; flex-wrap: wrap; }
.team-list.compact { gap: 8px; }
.team-member { display: flex; align-items: center; gap: 6px; }
.member-avatar { width: 28px; height: 28px; border-radius: 50%; background: var(--wb-primary, #0f4c81); color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 12px; font-weight: 600; flex-shrink: 0; }
.member-name { font-size: 13px; }
.member-role { font-size: 11px; color: var(--wb-text-muted, #667085); }
.stat-row { display: flex; gap: 20px; }
.stat-cell { text-align: center; }
.stat-cell b { display: block; font-size: 20px; }
.stat-cell span { font-size: 11px; color: var(--wb-text-muted, #667085); }
.stat-cell.danger b { color: var(--color-risk-high); }
.risk-overview { text-align: center; }
.risk-indicator { display: inline-block; padding: 6px 18px; border-radius: 8px; font-weight: 600; font-size: 14px; background: var(--color-risk-low-soft); color: var(--color-risk-low); }
.risk-indicator.high { background: var(--color-risk-high-soft); color: var(--color-risk-high); }
.risk-indicator.medium { background: var(--color-risk-medium-soft); color: var(--color-risk-medium); }
.risk-tower { border-left: 3px solid var(--color-risk-low); }
.risk-tower.high { border-left-color: var(--color-risk-high); }
.risk-tower.medium { border-left-color: var(--color-risk-medium); }
.milestone { display: flex; flex-direction: column; gap: 6px; }
.milestone-stage { font-size: 16px; font-weight: 600; }
.milestone-sub { font-size: 12px; color: var(--wb-text-muted, #667085); }
.big-number { display: flex; align-items: baseline; gap: 6px; }
.big-number b { font-size: 28px; color: var(--wb-primary, #0f4c81); }
.court-info { display: flex; flex-direction: column; gap: 6px; font-size: 13px; }

/* ── Layer 4: Ops Zone ── */
.ops-zone { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 12px; }
.ops-card { border: 1px solid var(--wb-border, #e4e7ec); border-radius: 12px; background: var(--wb-content-surface, #ffffff); padding: 12px; box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.ops-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 10px; }
.ops-head h3 { margin: 0; font-size: 14px; }
.ops-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.ops-link-btn { border: 1px solid var(--wb-border, #e4e7ec); background: var(--wb-content-surface, #ffffff); color: var(--wb-text-body, #344054); padding: 4px 10px; border-radius: 6px; cursor: pointer; font-size: 12px; }
.ops-link-btn:hover { border-color: rgba(15, 76, 129, 0.24); color: var(--wb-primary, #0f4c81); background: var(--wb-row-hover, #f9fafb); }
.ops-select { border: 1px solid var(--wb-border, #e4e7ec); border-radius: 6px; background: var(--wb-content-surface, #ffffff); color: var(--wb-text-body, #344054); font-size: 12px; padding: 4px 8px; }
.module-columns { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.module-column { display: flex; flex-direction: column; gap: 8px; }
.module-col-title { margin: 0; font-size: 12px; color: var(--wb-primary, #0f4c81); font-weight: 600; }
.module-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.module-item { position: relative; border: 1px solid var(--wb-border, #e4e7ec); border-top: 3px solid transparent; border-radius: 8px; background: var(--wb-content-surface, #ffffff); padding: 10px 8px; cursor: pointer; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; text-align: left; }
.module-item:hover { border-color: rgba(15, 76, 129, 0.24); background: var(--wb-row-hover, #f9fafb); }
.module-status { position: absolute; top: 6px; right: 6px; font-size: 10px; line-height: 1; padding: 2px 6px; border-radius: 999px; }
.module-status.ok { background: var(--color-risk-resolved-soft); color: var(--color-risk-resolved); }
.module-status.todo { background: var(--color-risk-low-soft); color: var(--color-risk-low); }
.module-status.hot { background: var(--color-risk-high-soft); color: var(--color-risk-high); }
.module-icon { font-size: 12px; line-height: 1; display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 6px; }
.module-item b { font-size: 18px; }
.module-item > span:not(.module-icon) { font-size: 12px; color: var(--color-text-secondary); }
.module-item.domain-clues { border-top-color: var(--domain-clues); }
.module-item.domain-clues .module-icon { background: var(--domain-clues-soft); color: var(--domain-clues); }
.module-item.domain-evidence { border-top-color: var(--domain-evidence); }
.module-item.domain-evidence .module-icon { background: var(--domain-evidence-soft); color: var(--domain-evidence); }
.module-item.domain-files { border-top-color: var(--domain-docs); }
.module-item.domain-files .module-icon { background: var(--domain-docs-soft); color: var(--domain-docs); }
.module-item.domain-tasks { border-top-color: var(--domain-tasks); }
.module-item.domain-tasks .module-icon { background: var(--domain-tasks-soft); color: var(--domain-tasks); }
.module-item.domain-funds { border-top-color: var(--domain-approval); }
.module-item.domain-funds .module-icon { background: var(--domain-approval-soft); color: var(--domain-approval); }
.module-item.domain-archive { border-top-color: var(--domain-archive); }
.module-item.domain-archive .module-icon { background: var(--domain-archive-soft); color: var(--domain-archive); }
.timeline-list { display: flex; flex-direction: column; gap: 8px; }
.timeline-item { border: 1px solid var(--color-border); border-radius: 8px; padding: 8px 10px; background: var(--color-bg); }
.timeline-title-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.timeline-note { margin: 4px 0 0; font-size: 12px; color: var(--color-text-secondary); }
.approval-head { display: flex; justify-content: space-between; gap: 8px; }
.approval-status { font-size: 11px; padding: 1px 6px; border-radius: 999px; }
.approval-status.pending { background: var(--color-risk-medium-soft); color: var(--color-risk-medium); }
.approval-status.approved { background: var(--color-risk-resolved-soft); color: var(--color-risk-resolved); }
.approval-status.rejected { background: var(--color-risk-high-soft); color: var(--color-risk-high); }

/* ── Responsive ── */
@media (max-width: 1100px) {
  .situation-zone { grid-template-columns: 1fr; }
  .situation-main { grid-template-columns: 1fr; }
  .kpi-grid { grid-template-columns: repeat(3, 1fr); }
  .cols-2 { grid-template-columns: 1fr; }
  .ops-zone { grid-template-columns: 1fr; }
  .ops-head { align-items: flex-start; flex-direction: column; }
  .ops-actions { width: 100%; justify-content: flex-start; }
  .module-columns { grid-template-columns: 1fr; }
  .module-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .bz-card.wide { grid-column: span 1; }
  .role-hint { display: none; }
  .header-title-row h1 { max-width: 280px; }
}
@media (max-width: 640px) {
  .kpi-grid { grid-template-columns: repeat(2, 1fr); }
  .role-bar { flex-wrap: wrap; }
  .unified-tools { flex-wrap: wrap; }
}
</style>

