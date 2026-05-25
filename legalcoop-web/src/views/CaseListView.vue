<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'
import * as XLSX from 'xlsx'
import apiClient from '../api/client'
import { useAuthStore } from '../stores'
import { caseApi, type CaseImportTemplateMeta } from '../api/cases'
import { caseSubjectApi, subjectApi } from '../api/subjects'
import CaseBatchImportDialog from '../components/case/CaseBatchImportDialog.vue'
import {
  inferCaseBusinessDomain,
  resolveCaseAmountLabel,
  resolveCaseCategoryDisplay,
  resolveCaseCollectionAmountLabel,
  resolveCurrentProcedureEntryDisplayLabel,
  resolveCurrentProcedureDisplayLabel,
  resolveCaseCollectionAmountNote,
  resolveCaseListLatestProgressText,
  resolveCaseListLawyerNames,
  resolveCasePartyDisplay,
  resolveCasePartyLabels,
  sanitizeCaseDisplayName,
} from '../utils/case-display-semantics'
import { resolveCaseExecutionTotalAmount } from '../utils/case-amount-summary'
import {
  CASE_HANDLING_STATUSES,
  getCaseHandlingStatusLabel,
  getStatusFilterParams,
  getStatusLabel,
  toCaseHandlingStatus,
} from '../config/caseStageStatus'
import { getStageLabel } from '../config/caseTypeLabels'
import type { CaseDetailDTO } from '../types/cases'
import type { CaseSubjectRelation, SubjectProfile } from '../types/subjects'
import { extractApiError, resolvePageState, type PageState } from '../composables/useApiError'
import { useDashboard } from '../composables/useDashboard'
import { useToast } from '../composables/useToast'
import '../styles/workbench-ledger.css'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import {
  CASE_LENS_VIEW_OPTIONS,
  type CaseLensView,
  type CaseScope,
  buildCaseListLocation,
  resolveCaseListBackLabel,
  resolveCaseListState,
  resolveCaseListSubtitle,
  resolveCaseScopeLabel,
  resolveCaseListTitle,
  resolveCaseLensViewMeta,
  resolveDefaultCaseScope,
} from '../utils/case-management-lens'

const router = useRouter()
const route = useRoute()
const auth = useAuthStore()
const toast = useToast()

const currentLensState = computed(() => resolveCaseListState(route.query, auth.isBusinessLead, auth.canViewAllBusinessCases))
const currentView = computed(() => currentLensState.value.view)
const currentScope = computed(() => currentLensState.value.scope)
const pageTitle = computed(() => resolveCaseListTitle(currentView.value, currentScope.value))
const backLabel = computed(() => resolveCaseListBackLabel(currentView.value, currentScope.value))
const pageSubtitle = computed(() => resolveCaseListSubtitle(currentView.value, currentScope.value))
const {
  overview,
  loading: overviewLoading,
  error: overviewError,
  loadOverview,
  fmtAmount: fmtOverviewAmount,
} = useDashboard()

// ── Data ──
interface CaseItem {
  id: string; caseNo: string; caseName: string; stageCode: string; status: string
  lifecycleStatus?: string | null
  handlingStatus?: string | null
  handlingStatusLabel?: string | null
  lastActivityAt?: string | null
  stalledSince?: string | null
  mainStatusCode?: string | null
  processStage?: string | null
  closeType?: string | null
  preProcedureTypeCode?: string | null
  executionProgressStatusCode?: string | null
  executionCloseTypeCode?: string | null
  terminationReasonCode?: string | null
  lawyerEntryStageCode?: string | null
  isRecoverable?: boolean | null
  riskLevel: string; principalAmount: string; executionTotalAmount?: string | null; amountSummary?: unknown; clientName: string | null
  updatedAt: string | null; caseType: string; owner: { id: string; name: string } | null
  intakeDate?: string | null
  caseCategory?: string | null
  applicantName?: string | null; applicantNames?: string[] | null; applicantCount?: number
  respondentName?: string | null; respondentNames?: string[] | null; respondentCount?: number
  recoveredAmount?: string | null; managerLawyer?: string | null; filingCourt?: string | null
  supervisingLawyerName?: string | null; leadLawyerName?: string | null; sourceLawyerName?: string | null
  assistantLawyerName?: string | null; assistantLawyerNames?: string[] | null
  latestProgress?: string | null
  relatedCaseNo?: string | null; executionBasisNo?: string | null; closedAt?: string | null; archivedAt?: string | null
  stageData?: unknown
}

const cases = ref<CaseItem[]>([])
const total = ref(0)
const pageNo = ref(1)
const pageSize = ref(20)
const keyword = ref('')
const selectedStage = ref('')
const selectedRole = ref('')
const loading = ref(false)
const error = ref('')
const pageState = ref<PageState>('loading')
const exporting = ref(false)

type CenterQuickFilter = 'none' | 'todo' | 'monthNew' | 'highRisk'
type CenterQuickFilterDisplay = 'all' | 'active' | 'todo' | 'monthNew' | 'highRisk' | 'terminated' | 'archived'
type QueryQuickFilter = 'all' | 'active' | 'todo' | 'monthNew' | 'highRisk'
type ScopeTab = {
  key: string
  label: string
  note: string
  scope: CaseScope
}

const maxVisibleScope = computed(() => resolveDefaultCaseScope(auth.isBusinessLead, auth.canViewAllBusinessCases))
const focusFilter = ref<CenterQuickFilter>('none')
const syncingQuickFilterFromRoute = ref(false)
const taskLinkedCaseIds = ref<string[]>([])
const taskLinkedCaseIdSet = computed(() => new Set(taskLinkedCaseIds.value))
const overviewFallbackCases = ref<CaseItem[]>([])
const overviewFallbackLoaded = ref(false)
const overviewFallbackLoading = ref(false)
const scopeTabs = computed<ScopeTab[]>(() => {
  const scope = maxVisibleScope.value
  const items: ScopeTab[] = [
    {
      key: scope === 'mine' ? 'mine' : 'all',
      label: scope === 'mine' ? '我的案件' : '全部案件',
      note: scope === 'tenant'
        ? '当前租户权限范围'
        : scope === 'team'
          ? '当前团队管理范围'
          : '当前我可访问的全部案件',
      scope,
    },
  ]
  if (scope !== 'mine') {
    items.push({
      key: 'mine',
      label: '我的案件',
      note: '仅看我负责或参与的案件',
      scope: 'mine',
    })
  }
  return items
})
const quickFilterOptions: Array<{ key: CenterQuickFilterDisplay; label: string; note: string }> = [
  { key: 'all', label: '全部视图', note: '清空快捷筛选' },
  { key: 'active', label: '办理中', note: '切到办理中的案件' },
  { key: 'todo', label: '待办案件', note: '关联当前待处理任务' },
  { key: 'monthNew', label: '本月新增', note: '切到本月新增案件' },
  { key: 'highRisk', label: '高风险案件', note: '优先关注高风险案件' },
  { key: 'terminated', label: '终本案件', note: '切到终本管理视图' },
  { key: 'archived', label: '归档案件', note: '切到归档案件视图' },
]
const currentQuickFilterKey = computed<CenterQuickFilterDisplay>(() => {
  if (currentView.value === 'terminated') return 'terminated'
  if (currentView.value === 'archived') return 'archived'
  if (selectedStage.value === 'PROCESSING') return 'active'
  if (focusFilter.value === 'todo') return 'todo'
  if (focusFilter.value === 'monthNew') return 'monthNew'
  if (focusFilter.value === 'highRisk') return 'highRisk'
  return 'all'
})

const roleBuckets = [
  { code: '', label: '我的全部案件', hint: '查看我参与的全部案件' },
  { code: 'owner', label: '我主管的案件', hint: '当前由我担任主管律师的案件' },
  { code: 'lead', label: '我主办的案件', hint: '当前我主办推进的案件' },
  { code: 'member', label: '我协办的案件', hint: '当前我协办参与的案件' },
]
const activeRoleFilter = computed(() => currentScope.value === 'mine' ? selectedRole.value : '')
const currentLensMeta = computed(() => resolveCaseLensViewMeta(currentView.value))

function describeScopeRange(scope: CaseScope): string {
  if (scope === 'tenant') return '租户权限范围'
  if (scope === 'team') return '团队管理范围'
  return '我的权限范围'
}

function describeQuickFilter(key: CenterQuickFilterDisplay): string {
  if (key === 'active') return '办理中'
  if (key === 'todo') return '待办案件'
  if (key === 'monthNew') return '本月新增'
  if (key === 'highRisk') return '高风险案件'
  if (key === 'terminated') return '终本案件'
  if (key === 'archived') return '归档案件'
  return '全部视图'
}

function normalizeQuickFilterQuery(value: unknown): QueryQuickFilter {
  const raw = Array.isArray(value) ? value[0] : value
  const normalized = String(raw || '').trim()
  if (normalized === 'active' || normalized === 'todo' || normalized === 'monthNew' || normalized === 'highRisk') {
    return normalized
  }
  return 'all'
}

function resolveRouteQuickFilter(): QueryQuickFilter {
  if (currentView.value === 'terminated' || currentView.value === 'archived') return 'all'
  return normalizeQuickFilterQuery(route.query.quick)
}

function buildCaseListLocationWithQuick(
  view: CaseLensView,
  scope: CaseScope,
  quick: CenterQuickFilterDisplay = currentQuickFilterKey.value,
): RouteLocationRaw {
  const routeQuick = view === 'all' || view === 'trial' || view === 'arbitration' || view === 'nonlitigation' || view === 'execution'
    ? normalizeQuickFilterQuery(quick)
    : 'all'

  return {
    name: 'cases',
    query: routeQuick === 'all'
      ? { view, scope }
      : { view, scope, quick: routeQuick },
  }
}

function applyQuickFilterStateFromRoute() {
  const nextQuick = resolveRouteQuickFilter()
  syncingQuickFilterFromRoute.value = true
  focusFilter.value = nextQuick === 'todo' || nextQuick === 'monthNew' || nextQuick === 'highRisk' ? nextQuick : 'none'
  selectedStage.value = nextQuick === 'active' ? 'PROCESSING' : ''
  syncingQuickFilterFromRoute.value = false
}

function getHandlingStatus(item: CaseItem) {
  return toCaseHandlingStatus(
    item.stageCode,
    item.status,
    item.mainStatusCode || undefined,
    item.lifecycleStatus || undefined,
    item.handlingStatus || undefined,
  )
}

function getHandlingStatusLabel(item: CaseItem): string {
  return getCaseHandlingStatusLabel(
    item.stageCode,
    item.status,
    item.mainStatusCode || undefined,
    item.lifecycleStatus || undefined,
    item.handlingStatus || undefined,
    item.handlingStatusLabel || undefined,
  )
}

function isProcessingCase(item: CaseItem): boolean {
  return getHandlingStatus(item) === 'PROCESSING'
}

// ── Sort ──
type SortKey = 'caseNo' | 'intakeDate' | 'riskLevel' | 'currentStage'
const sortKey = ref<SortKey>('intakeDate')
const sortDir = ref<'asc' | 'desc'>('desc')

type TableColumnKey = 'case' | 'parties' | 'amount' | 'assignment' | 'procedure' | 'status' | 'focusPrimary' | 'focusSecondary' | 'updated'
type FocusCell = { primary: string; secondary: string }
type TableColumn = {
  key: TableColumnKey
  label: string
  className: string
  sortKey?: SortKey
}

function toggleSort(key: SortKey) {
  sortDir.value = sortKey.value === key
    ? (sortDir.value === 'desc' ? 'asc' : 'desc')
    : (key === 'caseNo' ? 'asc' : 'desc')
  sortKey.value = key
  handleSearch()
}

const sortedCases = computed(() => cases.value)

// ── Stages ──
const stages = [
  { code: '', label: '全部' },
  ...CASE_HANDLING_STATUSES,
]

const riskLabels: Record<string, string> = { CRITICAL: '重大风险', HIGH: '高风险', MEDIUM: '中风险', NORMAL: '中风险', LOW: '低风险' }
const EXECUTION_BASIS_TYPE_LABELS: Record<string, string> = {
  JUDGMENT: '民事判决书',
  RULING: '民事裁定书',
  MEDIATION: '民事调解书',
  ARBITRATION_AWARD: '仲裁裁决书',
  NOTARIAL_DEBT_DOC: '公证债权文书',
  PAYMENT_ORDER: '支付令',
  JUDICIAL_CONFIRMATION: '司法确认',
  SECURITY_RIGHTS_RULING: '实现担保物权裁定',
  ADMIN_DECISION: '行政决定书',
  OTHER: '执行依据文书',
}
const APPLICANT_ROLE_CODES = new Set(['CLIENT', 'APPLICANT_EXECUTION'])
const RESPONDENT_ROLE_CODES = new Set(['RESPONDENT', 'PERSON_SUBJECT_TO_EXECUTION'])
const EXECUTION_MAIN_STATUSES = new Set([
  'PRE_EXECUTION',
  'EXECUTION_APPLICATION',
  'FIRST_ENFORCEMENT',
  'POST_TERMINATION_THIS_TIME_MANAGING',
  'RESTORED_ENFORCEMENT',
  'POST_TERMINATED_EXECUTION',
])
const PRE_PROCEDURE_TYPE_LABELS: Record<string, string> = {
  CIVIL_LITIGATION: '民事诉讼',
  ADMIN_LITIGATION: '行政诉讼',
  CRIMINAL_LITIGATION: '刑事诉讼',
  LABOR_ARBITRATION: '劳动仲裁',
  COMMERCIAL_ARBITRATION: '民商事仲裁',
  PAYMENT_ORDER: '支付令',
  JUDICIAL_CONFIRMATION: '司法确认',
  SECURITY_REALIZATION: '实现担保物权',
  OTHER_PROCEDURE: '其他程序',
}
const EXECUTION_PROGRESS_STATUS_LABELS: Record<string, string> = {
  BEFORE_ENFORCEMENT_FILING: '执行立案前',
  IN_ENFORCEMENT: '执行推进中',
  POST_TERMINATION: '终本后跟进',
}
const EXECUTION_PROCEDURE_TYPE_LABELS: Record<string, string> = {
  PRE_EXECUTION: '申请执行前',
  EXECUTION_APPLICATION: '申请执行',
  FIRST_ENFORCEMENT: '首次执行',
  POST_TERMINATION_THIS_TIME_MANAGING: '终本续管',
  RESTORED_ENFORCEMENT: '恢复执行',
  POST_TERMINATED_EXECUTION: '执行终结',
  FIRST_EXEC: '首次执行',
  RESUME_EXEC: '恢复执行',
  RESUMED_EXEC: '恢复执行',
  BEFORE_ENFORCEMENT_FILING: '执行立案前',
  IN_ENFORCEMENT: '执行推进',
  POST_TERMINATION: '终本续管',
}
const EXECUTION_CLOSE_TYPE_LABELS: Record<string, string> = {
  TERMINATED_THIS_TIME: '终本',
  TERMINATED_CLOSE: '终本',
  TERMINATED_EXECUTION: '终结执行',
  EXECUTED_COMPLETE: '执行完毕',
  ADMINISTRATIVE_CLOSED: '销案',
  NON_ENFORCEMENT: '不予执行',
  APPLICATION_REJECTED: '驳回申请',
}
const TERMINATION_REASON_LABELS: Record<string, string> = {
  SETTLEMENT_WITHDRAWAL: '因执行和解撤回',
  APPLICANT_WITHDRAWAL: '申请人主动撤回',
  LEGAL_BASIS_REVOKED: '据以执行文书被撤销',
  DEBTOR_DEAD_NO_ESTATE: '被执行人死亡且无遗产无义务承担人',
  OTHER_STATUTORY_REASON: '其他法定原因',
}
const LAWYER_ENTRY_STAGE_LABELS: Record<string, string> = {
  PRE_PROCEDURE_NOT_STARTED_ENTRY: '前置程序启动前介入',
  PRE_PROCEDURE_ONGOING_ENTRY: '前置程序进行中介入',
  PRE_EXECUTION_ENTRY: '申请执行前介入',
  EXECUTION_APPLICATION_ENTRY: '申请执行中介入',
  FIRST_ENFORCEMENT_ENTRY: '首次执行中介入',
  POST_TERMINATION_THIS_TIME_MANAGING_ENTRY: '终本续管中介入',
  RESTORED_ENFORCEMENT_ENTRY: '恢复执行中介入',
  POST_TERMINATED_EXECUTION_ENTRY: '终结执行后介入',
}
const LEGACY_CLOSE_TYPE_LABELS: Record<string, string> = {
  TERMINATED_CLOSE: '终本结案',
  SETTLED: '和解结案',
  SETTLED_CLOSE: '和解结案',
  ENFORCE_SUCCESS: '执行完毕',
  CLOSED: '已办结',
  ARCHIVED: '已归档',
}
const VIEW_FOCUS_LABELS: Record<CaseLensView, { primary: string; secondary: string }> = {
  all: { primary: '程序焦点', secondary: '机构 / 跟进' },
  trial: { primary: '审判程序', secondary: '法院 / 转执行' },
  arbitration: { primary: '仲裁程序', secondary: '机构 / 裁决' },
  nonlitigation: { primary: '非诉事项', secondary: '转程序状态' },
  execution: { primary: '执行推进', secondary: '机构 / 恢复' },
  terminated: { primary: '终本管理', secondary: '恢复执行' },
  archived: { primary: '归档信息', secondary: '办结方式' },
}

// ── KPI ──
const kpi = computed(() => {
  const all = cases.value
  const inProgress = all.filter(c => getHandlingStatus(c) === 'PROCESSING')
  const totalAmount = all.reduce((sum, item) => sum + getCaseExecutionTotalAmount(item), 0)
  const highRisk = all.filter(c => c.riskLevel === 'HIGH').length
  const stageCounts: Record<string, number> = {}
  all.forEach(c => {
    const stage = getHandlingStatus(c)
    stageCounts[stage] = (stageCounts[stage] || 0) + 1
  })
  const topStages = Object.entries(stageCounts).sort((a, b) => b[1] - a[1]).slice(0, 2)
  return { total: total.value, active: inProgress.length, totalAmount, highRisk, topStages }
})

const listDashboardMetrics = computed(() => {
  const primaryStage = kpi.value.topStages[0]
  const secondaryStage = kpi.value.topStages[1]
  const amountLabel = resolveCaseCollectionAmountLabel(cases.value)
  const amountNote = resolveCaseCollectionAmountNote(cases.value, '当前列表')

  return [
    {
      key: 'total',
      label: '案件总数',
      value: String(kpi.value.total),
      note: '当前视图筛选结果中的案件总量',
    },
    {
      key: 'active',
      label: '办理中',
      value: String(kpi.value.active),
      note: '处于办理中的案件数量',
      tone: kpi.value.active > 0 ? 'success' as const : undefined,
    },
    {
      key: 'amount',
      label: amountLabel,
      value: fmtAmount(kpi.value.totalAmount),
      note: amountNote,
    },
    {
      key: 'risk',
      label: '高风险',
      value: String(kpi.value.highRisk),
      note: kpi.value.highRisk > 0 ? '需优先关注高风险案件' : '当前无高风险案件',
      tone: kpi.value.highRisk > 0 ? 'danger' as const : 'success' as const,
    },
    {
      key: 'stagePrimary',
      label: primaryStage ? getStatusLabel(primaryStage[0]) : '主阶段分布',
      value: primaryStage ? String(primaryStage[1]) : '—',
      note: primaryStage ? '当前案件量最高阶段' : '暂无阶段分布',
    },
    {
      key: 'stageSecondary',
      label: secondaryStage ? getStatusLabel(secondaryStage[0]) : '次阶段分布',
      value: secondaryStage ? String(secondaryStage[1]) : '—',
      note: secondaryStage ? '当前案件量第二阶段' : '暂无第二阶段分布',
    },
  ]
})

type OverviewStats = {
  totalCases: number
  activeCases: number
  monthNewCases: number
  executionTotalAmount: number
  highRiskCases: number
  overdueTasks: number
  source: 'dashboard' | 'fallback'
}

const overviewStats = computed<OverviewStats | null>(() => {
  if (overview.value) {
    return {
      totalCases: Number(overview.value.scale.totalCases || 0),
      activeCases: Number(overview.value.scale.activeCases || 0),
      monthNewCases: Number(overview.value.scale.monthNewCases || 0),
      executionTotalAmount: Number(overview.value.scale.totalExecutionAmount ?? overview.value.scale.totalPrincipal ?? 0),
      highRiskCases: Number(overview.value.risk.highRiskCases || 0),
      overdueTasks: Number(overview.value.operations.overdueTasks || 0),
      source: 'dashboard',
    }
  }
  if (!overviewFallbackLoaded.value) return null

  const all = overviewFallbackCases.value
  return {
    totalCases: all.length,
    activeCases: all.filter(isProcessingCase).length,
    monthNewCases: all.filter(item => isCurrentMonth(item.intakeDate || item.updatedAt || null)).length,
    executionTotalAmount: all.reduce((sum, item) => sum + getCaseExecutionTotalAmount(item), 0),
    highRiskCases: all.filter((item) => String(item.riskLevel || '').trim().toUpperCase() === 'HIGH').length,
    overdueTasks: all.filter((item) => taskLinkedCaseIdSet.value.has(String(item.id || ''))).length,
    source: 'fallback',
  }
})

const overviewUsingFallback = computed(() => overviewStats.value?.source === 'fallback')
const overviewSectionNote = computed(() => overviewUsingFallback.value
  ? '统计口径：独立总览接口不可用时，自动回退为当前可见案件范围汇总，不随下方列表筛选变化。'
  : '统计口径：仅基于后端权限返回的可见案件范围，不随下方列表筛选变化。')

const overviewDashboardMetrics = computed(() => {
  if (!overviewStats.value) return []
  return [
    {
      key: 'totalCases',
      label: '案件总数',
      value: String(overviewStats.value.totalCases),
      note: `${describeScopeRange(maxVisibleScope.value)}内可访问案件`,
      clickable: true,
      active: currentScope.value === maxVisibleScope.value && currentView.value === 'all' && currentQuickFilterKey.value === 'all',
    },
    {
      key: 'activeCases',
      label: '办理中',
      value: String(overviewStats.value.activeCases),
      note: '点击切到办理中的案件',
      clickable: true,
      active: currentQuickFilterKey.value === 'active',
      tone: overviewStats.value.activeCases > 0 ? 'success' as const : undefined,
    },
    {
      key: 'monthNew',
      label: '本月新增',
      value: `+${overviewStats.value.monthNewCases}`,
      note: '点击切到本月新增案件',
      clickable: true,
      active: currentQuickFilterKey.value === 'monthNew',
    },
    {
      key: 'executionTotalAmount',
      label: '执行总金额',
      value: fmtOverviewAmount(overviewStats.value.executionTotalAmount),
      note: '当前权限范围内的统一执行金额口径',
    },
    {
      key: 'highRiskCases',
      label: '高风险',
      value: String(overviewStats.value.highRiskCases),
      note: '点击筛到高风险案件',
      clickable: true,
      active: currentQuickFilterKey.value === 'highRisk',
      tone: overviewStats.value.highRiskCases > 0 ? 'danger' as const : undefined,
    },
    {
      key: 'overdueTasks',
      label: '待处理任务',
      value: String(overviewStats.value.overdueTasks),
      note: '点击筛到关联待办的案件',
      clickable: true,
      active: currentQuickFilterKey.value === 'todo',
      tone: overviewStats.value.overdueTasks > 0 ? 'warning' as const : undefined,
    },
  ]
})

const overviewScopeLabel = computed(() => `全局概况 · ${describeScopeRange(maxVisibleScope.value)}`)
const currentResultLabel = computed(() => {
  const parts = [resolveCaseScopeLabel(currentScope.value)]
  if (currentView.value !== 'all') parts.push(resolveCaseLensViewMeta(currentView.value).label)
  if (currentQuickFilterKey.value !== 'all') parts.push(describeQuickFilter(currentQuickFilterKey.value))
  return parts.join(' / ')
})
const currentResultNote = computed(() => `列表口径：${describeScopeRange(currentScope.value)}内当前搜索、状态、类型与快捷筛选后的结果。`)

function handleOverviewMetricClick(key: string) {
  if (key === 'totalCases') {
    focusFilter.value = 'none'
    selectedStage.value = ''
    pageNo.value = 1
    if (currentScope.value !== maxVisibleScope.value || currentView.value !== 'all') {
      router.push(buildCaseListLocationWithQuick('all', maxVisibleScope.value, 'all'))
      return
    }
    handleSearch()
    return
  }
  if (key === 'activeCases') {
    applyQuickFilter('active')
    return
  }
  if (key === 'monthNew') {
    applyQuickFilter('monthNew')
    return
  }
  if (key === 'highRiskCases') {
    applyQuickFilter('highRisk')
    return
  }
  if (key === 'overdueTasks') {
    applyQuickFilter('todo')
  }
}

const currentPartyColumnLabel = computed(() => {
  if (currentView.value === 'execution' || currentView.value === 'terminated') {
    return '申请执行人 / 被执行人'
  }
  return '委托人 / 相对方'
})

const currentAmountColumnLabel = computed(() => {
  const baseLabel = (() => {
    if (currentView.value === 'execution' || currentView.value === 'terminated') return '标的金额'
    if (currentView.value === 'trial' || currentView.value === 'arbitration' || currentView.value === 'nonlitigation') return '主张金额'
    return resolveCaseCollectionAmountLabel(cases.value)
  })()
  return `${baseLabel} / 回款金额`
})

const focusColumnLabels = computed(() => VIEW_FOCUS_LABELS[currentView.value])

const tableColumns = computed<TableColumn[]>(() => [
  { key: 'case', label: '案件', className: 'col-case', sortKey: 'caseNo' },
  { key: 'parties', label: currentPartyColumnLabel.value, className: 'col-parties' },
  { key: 'amount', label: currentAmountColumnLabel.value, className: 'col-amount' },
  { key: 'assignment', label: '承办人员', className: 'col-assignment' },
  { key: 'procedure', label: '当前程序', className: 'col-procedure' },
  { key: 'status', label: '当前状态', className: 'col-status', sortKey: 'currentStage' },
  { key: 'focusPrimary', label: focusColumnLabels.value.primary, className: 'col-focus-primary' },
  { key: 'focusSecondary', label: focusColumnLabels.value.secondary, className: 'col-focus-secondary' },
  { key: 'updated', label: '收案 / 更新', className: 'col-updated', sortKey: 'intakeDate' },
])

// ── Format ──
function fmtAmount(val: string | number, options: { zeroAsDash?: boolean } = {}): string {
  const { zeroAsDash = true } = options
  const n = typeof val === 'string' ? parseFloat(val) : val
  if (isNaN(n)) return '—'
  if (n === 0 && zeroAsDash) return '—'
  if (n >= 1e8) return '¥' + (n / 1e8).toFixed(1) + '亿'
  if (n >= 1e4) return '¥' + n.toLocaleString('zh-CN', { maximumFractionDigits: 0 })
  return '¥' + n.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}

function fmtDate(dt: string | null): string {
  if (!dt) return '—'
  return dt.slice(0, 10)
}

function isCurrentMonth(value: string | null | undefined): boolean {
  const text = String(value || '').trim()
  if (!text) return false
  const parsed = new Date(text)
  if (Number.isNaN(parsed.getTime())) return false
  const now = new Date()
  return parsed.getFullYear() === now.getFullYear() && parsed.getMonth() === now.getMonth()
}

function parseNumeric(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (!text) return null
  const num = Number(text)
  return Number.isFinite(num) ? num : null
}

function firstNumeric(...values: unknown[]): number | null {
  for (const value of values) {
    const num = parseNumeric(value)
    if (num !== null) return num
  }
  return null
}

function getCaseExecutionTotalAmount(item: CaseItem): number {
  return resolveCaseExecutionTotalAmount(item) ?? 0
}

function applyLocalFocusFilter(items: CaseItem[]): CaseItem[] {
  if (focusFilter.value === 'highRisk') {
    return items.filter((item) => String(item.riskLevel || '').trim().toUpperCase() === 'HIGH')
  }
  if (focusFilter.value === 'monthNew') {
    return items.filter((item) => isCurrentMonth(item.intakeDate || item.updatedAt || null))
  }
  if (focusFilter.value === 'todo') {
    return items.filter((item) => taskLinkedCaseIdSet.value.has(String(item.id || '')))
  }
  return items
}

function getCaseAmountLabel(item: CaseItem): string {
  return resolveCaseAmountLabel(item)
}

function sortIndicator(key: SortKey): string {
  return sortKey.value === key ? (sortDir.value === 'asc' ? '↑' : '↓') : '↕'
}

function getDisplayCaseName(c: CaseItem): string {
  return sanitizeCaseDisplayName(c.caseName) || c.caseNo || '未命名案件'
}

function getCategoryDisplay(c: CaseItem): string {
  return resolveCaseCategoryDisplay({
    caseCategory: c.caseCategory,
    caseType: c.caseType,
  }) || '案件类别待补录'
}

function getRecoveryAmount(c: CaseItem): number | null {
  const stageData = parseObjectLike(c.stageData)
  const intakeSnapshot = parseObjectLike(stageData.intakeSnapshot)
  const fundSummary = parseObjectLike(stageData.fundSummary)
  const progressSummary = parseObjectLike(stageData.progressSummary)
  const financialSummary = parseObjectLike(stageData.financialSummary)
  return firstNumeric(
    c.recoveredAmount,
    stageData.recoveredAmount,
    stageData.totalReceived,
    stageData.totalRecovered,
    fundSummary.totalReceived,
    fundSummary.totalRecovered,
    financialSummary.totalReceived,
    financialSummary.totalRecovered,
    progressSummary.totalReceived,
    progressSummary.totalRecovered,
    intakeSnapshot.totalReceived,
  )
}

function getRecoveryAmountText(c: CaseItem): string {
  const amount = getRecoveryAmount(c)
  return amount === null ? '' : `回款金额 ${fmtAmount(amount, { zeroAsDash: false })}`
}

function getPartyLabel(c: CaseItem, side: 'primary' | 'opposite'): string {
  const labels = resolveCasePartyLabels(c)
  return side === 'primary' ? labels.primary : labels.opposite
}

function getPartySummary(c: CaseItem, side: 'primary' | 'opposite') {
  return resolveCasePartyDisplay(c, side, { summaryLimit: 2 })
}

function getPartyTitleText(c: CaseItem, side: 'primary' | 'opposite'): string {
  const summary = getPartySummary(c, side)
  return summary.fullText ? `${getPartyLabel(c, side)}：${summary.fullText}` : ''
}

function getStageDisplay(c: CaseItem): string {
  return getHandlingStatusLabel(c) || '待更新'
}

function getRiskDisplay(c: CaseItem): string {
  return riskLabels[String(c.riskLevel || '').trim().toUpperCase()] || '未评估'
}

function getCaseLawyers(c: CaseItem) {
  return resolveCaseListLawyerNames(c)
}

function getSupervisingLawyerName(c: CaseItem): string {
  return getCaseLawyers(c).supervisingLawyer || '—'
}

function getLeadLawyerName(c: CaseItem): string {
  return getCaseLawyers(c).leadLawyer || '—'
}

function getAssistantLawyerText(c: CaseItem): string {
  const names = getCaseLawyers(c).assistantLawyers
  return names.length ? names.join('、') : '—'
}

function getLatestProgress(c: CaseItem): string {
  return resolveCaseListLatestProgressText(c)
}

function getLatestProgressDisplay(c: CaseItem): string {
  return getLatestProgress(c) || '暂无跟进摘要'
}

function humanizeCodeLabel(value: unknown): string {
  const raw = normalizeText(value)
  if (!raw) return ''
  if (/[\u4e00-\u9fa5]/.test(raw)) return raw
  return raw
    .split('_')
    .filter(Boolean)
    .map((token) => token.length <= 3
      ? token.toUpperCase()
      : token.charAt(0).toUpperCase() + token.slice(1).toLowerCase())
    .join(' ')
}

function resolveCaseListViewForItem(c: CaseItem): CaseLensView {
  const handlingStatus = getHandlingStatus(c)
  const lifecycle = normalizeText(c.lifecycleStatus).toUpperCase()
  const mainStatus = normalizeText(c.mainStatusCode).toUpperCase()
  const closeType = normalizeText(c.closeType).toUpperCase()
  const executionCloseType = normalizeText(c.executionCloseTypeCode).toUpperCase()

  if (currentView.value === 'archived' || handlingStatus === 'ARCHIVED' || lifecycle === 'ARCHIVED') {
    return 'archived'
  }

  if (
    currentView.value === 'terminated'
    || mainStatus === 'POST_TERMINATION_THIS_TIME_MANAGING'
    || mainStatus === 'POST_TERMINATED_EXECUTION'
    || executionCloseType === 'TERMINATED_THIS_TIME'
    || executionCloseType === 'TERMINATED_CLOSE'
    || closeType === 'TERMINATED_THIS_TIME'
    || closeType === 'TERMINATED_CLOSE'
    || !!normalizeText(c.terminationReasonCode)
  ) {
    return 'terminated'
  }

  if (currentView.value !== 'all') return currentView.value

  const domain = inferCaseBusinessDomain(c)
  if (domain === 'litigation') return 'trial'
  if (domain === 'arbitration') return 'arbitration'
  if (domain === 'nonlit') return 'nonlitigation'
  if (domain === 'execution' || hasEnteredExecution(c)) return 'execution'
  return 'all'
}

function hasEnteredExecution(c: CaseItem): boolean {
  const mainStatus = normalizeText(c.mainStatusCode).toUpperCase()
  const processStage = normalizeText(c.processStage || c.stageCode).toUpperCase()
  if (EXECUTION_MAIN_STATUSES.has(mainStatus) || EXECUTION_MAIN_STATUSES.has(processStage)) return true
  if (normalizeText(c.executionProgressStatusCode) || normalizeText(c.executionCloseTypeCode)) return true
  return inferCaseBusinessDomain(c) === 'execution'
}

function resolvePreProcedureTypeLabel(c: CaseItem): string {
  const code = normalizeText(c.preProcedureTypeCode).toUpperCase()
  return PRE_PROCEDURE_TYPE_LABELS[code] || ''
}

function resolveExecutionProgressLabel(c: CaseItem): string {
  const code = normalizeText(c.executionProgressStatusCode).toUpperCase()
  return EXECUTION_PROGRESS_STATUS_LABELS[code] || ''
}

function resolveExecutionCloseTypeLabel(c: CaseItem): string {
  const code = normalizeText(c.executionCloseTypeCode).toUpperCase()
  return EXECUTION_CLOSE_TYPE_LABELS[code] || ''
}

function resolveTerminationReasonLabel(c: CaseItem): string {
  const code = normalizeText(c.terminationReasonCode).toUpperCase()
  return TERMINATION_REASON_LABELS[code] || ''
}

function resolveLawyerEntryStageLabel(c: CaseItem): string {
  const code = normalizeText(c.lawyerEntryStageCode).toUpperCase()
  return LAWYER_ENTRY_STAGE_LABELS[code] || ''
}

function resolveCloseTypeLabel(c: CaseItem): string {
  const closeType = normalizeText(c.closeType).toUpperCase()
  return LEGACY_CLOSE_TYPE_LABELS[closeType] || resolveExecutionCloseTypeLabel(c) || humanizeCodeLabel(c.closeType)
}

function resolvePartyPrimaryText(c: CaseItem): string {
  const summary = getPartySummary(c, 'primary')
  return `${getPartyLabel(c, 'primary')}：${summary.summaryText || '—'}`
}

function resolvePartyOppositeText(c: CaseItem): string {
  const summary = getPartySummary(c, 'opposite')
  return `${getPartyLabel(c, 'opposite')}：${summary.summaryText || '—'}`
}

function getDisplayedAmount(c: CaseItem): number {
  const principalAmount = Number.parseFloat(String(c.principalAmount || '0'))
  const executionAmount = getCaseExecutionTotalAmount(c)
  const rowView = resolveCaseListViewForItem(c)
  if (rowView === 'execution' || rowView === 'terminated') return executionAmount || principalAmount || 0
  return principalAmount || executionAmount || 0
}

function getAmountSupportingText(c: CaseItem): string {
  const recoveryText = getRecoveryAmountText(c)
  if (recoveryText) return recoveryText
  const principalAmount = Number.parseFloat(String(c.principalAmount || '0'))
  const executionAmount = getCaseExecutionTotalAmount(c)
  const rowView = resolveCaseListViewForItem(c)
  if (rowView === 'execution' || rowView === 'terminated') {
    if (principalAmount > 0 && executionAmount > 0 && Math.abs(principalAmount - executionAmount) > 0.01) {
      return `主张金额 ${fmtAmount(principalAmount)}`
    }
    return '回款金额待更新'
  }
  if (executionAmount > 0) return `执行口径 ${fmtAmount(executionAmount)}`
  return '回款金额待更新'
}

function resolveProcedureLabel(c: CaseItem): string {
  return resolveCaseLensViewMeta(resolveCaseListViewForItem(c)).shortLabel
}

function resolveProcedureTone(c: CaseItem): CaseLensView {
  return resolveCaseLensViewMeta(resolveCaseListViewForItem(c)).tone
}

function resolveExecutionTrackLabel(c: CaseItem): string {
  const rowView = resolveCaseListViewForItem(c)
  if (rowView === 'terminated') return '终本管理中'
  if (rowView === 'execution') return '执行程序中'
  if (rowView === 'archived') return hasEnteredExecution(c) ? '执行后归档' : '普通程序归档'
  return hasEnteredExecution(c) ? '已进入执行' : '未进入执行'
}

function resolveProcedureBranchLabel(c: CaseItem): string {
  const rowView = resolveCaseListViewForItem(c)
  if (rowView === 'trial' || rowView === 'arbitration' || rowView === 'nonlitigation') {
    return pickFirstText(
      resolvePreProcedureTypeLabel(c),
      resolveCurrentProcedureDisplayLabel(c),
      getStageLabel(pickFirstText(c.processStage, c.mainStatusCode, c.stageCode)),
      getCategoryDisplay(c),
      '程序待确认',
    )
  }
  if (rowView === 'execution') {
    return pickFirstText(
      resolveExecutionProgressLabel(c),
      resolveCurrentProcedureDisplayLabel(c),
      getStageLabel(pickFirstText(c.mainStatusCode, c.processStage, c.stageCode)),
      '执行程序推进中',
    )
  }
  if (rowView === 'terminated') {
    return pickFirstText(getStageLabel(pickFirstText(c.mainStatusCode, c.processStage, c.stageCode)), resolveExecutionCloseTypeLabel(c), '终本管理中')
  }
  if (rowView === 'archived') {
    return pickFirstText(resolveCloseTypeLabel(c), '已归档')
  }
  return pickFirstText(
    resolveCurrentProcedureDisplayLabel(c),
    getStageLabel(pickFirstText(c.mainStatusCode, c.processStage, c.stageCode)),
    getCategoryDisplay(c),
    '案件推进中',
  )
}

function resolveProcedureSupportingText(c: CaseItem): string {
  return pickFirstText(resolveCurrentProcedureEntryDisplayLabel(c), resolveLawyerEntryStageLabel(c), getLatestProgress(c), '待补程序说明')
}

function resolveStatusMetaText(c: CaseItem): string {
  const rowView = resolveCaseListViewForItem(c)
  if (rowView === 'terminated') {
    return pickFirstText(resolveTerminationReasonLabel(c), resolveCloseTypeLabel(c), '持续终本后续管')
  }
  if (rowView === 'archived') {
    return pickFirstText(resolveCloseTypeLabel(c), '已归档')
  }
  return pickFirstText(resolveCurrentProcedureEntryDisplayLabel(c), resolveLawyerEntryStageLabel(c), resolveProcedureBranchLabel(c), '持续跟进中')
}

function resolveInstitutionDisplay(c: CaseItem): string {
  const stageData = parseObjectLike(c.stageData)
  const intakeSnapshot = parseObjectLike(stageData.intakeSnapshot)
  return pickFirstText(
    stageData.executionCourt,
    stageData.executionCourtName,
    stageData.arbitrationInstitution,
    stageData.arbitrationInstitutionName,
    stageData.makingCourt,
    intakeSnapshot.executionCourt,
    intakeSnapshot.filingCourt,
    c.filingCourt,
    '机构待补录',
  )
}

function getStageDataContext(c: CaseItem) {
  const stageData = parseObjectLike(c.stageData)
  const intakeSnapshot = parseObjectLike(stageData.intakeSnapshot)
  return {
    stageData,
    intakeSnapshot,
    stageFields: parseObjectLike(stageData.stageFields),
    intakeStageFields: parseObjectLike(intakeSnapshot.stageFields),
    legalBasis: parseObjectLike(stageData.legalBasis),
    executionBasis: parseObjectLike(stageData.executionBasis),
    progressSummary: parseObjectLike(stageData.progressSummary),
    importData: parseObjectLike(intakeSnapshot.importData),
  }
}

function formatListDate(value: unknown, fallback: string): string {
  const raw = pickFirstText(value)
  if (!raw) return fallback
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10)
  if (/^\d{4}\/\d{1,2}\/\d{1,2}/.test(raw)) return raw.replace(/\//g, '-').slice(0, 10)
  const date = new Date(raw)
  if (!Number.isNaN(date.getTime())) return date.toISOString().slice(0, 10)
  return raw.slice(0, 10)
}

function resolveExecutionCourtText(c: CaseItem): string {
  const { stageData, intakeSnapshot, stageFields, intakeStageFields, legalBasis, executionBasis, importData } = getStageDataContext(c)
  return pickFirstText(
    stageFields.enforcementCourt,
    stageFields.executionCourt,
    stageData.enforcementCourt,
    stageData.executionCourt,
    stageData.executionCourtName,
    executionBasis.makingCourt,
    legalBasis.makingCourt,
    intakeStageFields.enforcementCourt,
    intakeStageFields.executionCourt,
    intakeSnapshot.executionCourt,
    intakeSnapshot.filingCourt,
    importData.executionBasisOrg,
    c.filingCourt,
    '执行法院待补录',
  )
}

function resolveExecutionCaseNoText(c: CaseItem): string {
  const { stageData, intakeSnapshot, stageFields, intakeStageFields, importData } = getStageDataContext(c)
  return pickFirstText(
    stageFields.enforcementCaseNo,
    stageFields.executionCaseNo,
    stageData.enforcementCaseNo,
    stageData.executionCaseNo,
    stageData.executionCaseNumber,
    stageData.relatedCaseNo,
    intakeStageFields.enforcementCaseNo,
    intakeStageFields.executionCaseNo,
    intakeSnapshot.executionCaseNo,
    c.relatedCaseNo,
    importData.externalCaseNo,
    '执行案号待补录',
  )
}

function resolveExecutionFilingDateText(c: CaseItem): string {
  const { stageData, intakeSnapshot, stageFields, intakeStageFields, importData } = getStageDataContext(c)
  return formatListDate(
    pickFirstText(
      stageFields.enforcementFilingDate,
      stageFields.executionFilingDate,
      stageFields.executionFiledAt,
      stageFields.enforcementFiledAt,
      stageData.enforcementFilingDate,
      stageData.executionFilingDate,
      stageData.executionFiledAt,
      stageData.filingDate,
      intakeStageFields.enforcementFilingDate,
      intakeStageFields.executionFilingDate,
      intakeSnapshot.executionFilingDate,
      importData.executionFilingDate,
    ),
    '执行立案时间待补录',
  )
}

function resolveTerminationDateText(c: CaseItem): string {
  const { stageData, stageFields, progressSummary } = getStageDataContext(c)
  return formatListDate(
    pickFirstText(
      stageFields.terminationDate,
      stageFields.terminatedAt,
      stageData.terminationDate,
      stageData.terminatedAt,
      stageData.terminationAt,
      progressSummary.terminationDate,
      c.closedAt,
      c.archivedAt,
    ),
    '终本时间待补录',
  )
}

function resolveExecutionProcedureTypeLabel(c: CaseItem): string {
  const { stageData, intakeSnapshot } = getStageDataContext(c)
  const code = pickFirstText(
    c.mainStatusCode,
    c.processStage,
    c.stageCode,
    stageData.executionProcedureStatus,
    intakeSnapshot.executionProcedureStatus,
    c.executionProgressStatusCode,
  ).toUpperCase()
  return EXECUTION_PROCEDURE_TYPE_LABELS[code] || resolveExecutionProgressLabel(c) || '执行程序待确认'
}

function resolveRecoveryPrompt(c: CaseItem): string {
  const mainStatus = normalizeText(c.mainStatusCode).toUpperCase()
  if (mainStatus === 'RESTORED_ENFORCEMENT') return '已恢复执行'
  if (c.isRecoverable) return '可申请恢复执行'
  if (mainStatus === 'POST_TERMINATION_THIS_TIME_MANAGING') return '持续跟进恢复执行线索'
  return '待评估恢复执行条件'
}

function isExecutionOrTerminatedRow(c: CaseItem): boolean {
  const rowView = resolveCaseListViewForItem(c)
  return rowView === 'execution' || rowView === 'terminated'
}

function makeFocusCell(primary: string, secondary: string): FocusCell {
  return {
    primary: primary || '—',
    secondary: secondary || '—',
  }
}

function getFocusPrimaryCell(c: CaseItem): FocusCell {
  const latestProgress = getLatestProgress(c)
  switch (currentView.value) {
    case 'trial':
      return makeFocusCell(
        pickFirstText(resolvePreProcedureTypeLabel(c), '审判路径待确认'),
        resolveProcedureBranchLabel(c),
      )
    case 'arbitration':
      return makeFocusCell(
        pickFirstText(resolvePreProcedureTypeLabel(c), '仲裁路径待确认'),
        resolveProcedureBranchLabel(c),
      )
    case 'nonlitigation':
      return makeFocusCell(
        pickFirstText(resolvePreProcedureTypeLabel(c), getCategoryDisplay(c), '非诉事项待补录'),
        latestProgress,
      )
    case 'execution':
      return makeFocusCell(
        `执行案号：${resolveExecutionCaseNoText(c)}`,
        `执行立案时间：${resolveExecutionFilingDateText(c)}`,
      )
    case 'terminated':
      return makeFocusCell(
        `终本时间：${resolveTerminationDateText(c)}`,
        pickFirstText(resolveTerminationReasonLabel(c), latestProgress, '待补终本原因'),
      )
    case 'archived':
      return makeFocusCell(
        fmtDate(c.updatedAt || c.intakeDate || null),
        pickFirstText(resolveCloseTypeLabel(c), latestProgress, '已归档'),
      )
    default:
      return makeFocusCell(resolveProcedureBranchLabel(c), latestProgress)
  }
}

function getFocusSecondaryCell(c: CaseItem): FocusCell {
  const institution = resolveInstitutionDisplay(c)
  switch (currentView.value) {
    case 'trial':
      return makeFocusCell(institution, hasEnteredExecution(c) ? '已进入执行' : '待裁判生效后可转执行')
    case 'arbitration':
      return makeFocusCell(institution, hasEnteredExecution(c) ? '已转执行' : '待裁决后可转执行')
    case 'nonlitigation':
      return makeFocusCell(resolveExecutionTrackLabel(c), hasEnteredExecution(c) ? '已转入执行或终本管理' : '当前仍为非诉推进')
    case 'execution':
      return makeFocusCell(`执行法院：${resolveExecutionCourtText(c)}`, `执行程序类型：${resolveExecutionProcedureTypeLabel(c)}`)
    case 'terminated':
      return makeFocusCell(resolveRecoveryPrompt(c), `执行案号：${resolveExecutionCaseNoText(c)}`)
    case 'archived':
      return makeFocusCell(
        pickFirstText(resolveExecutionCloseTypeLabel(c), resolveExecutionTrackLabel(c), '已办结'),
        hasEnteredExecution(c) ? '执行程序结束后归档' : '普通程序办结归档',
      )
    default:
      return makeFocusCell(institution, resolveExecutionTrackLabel(c))
  }
}

// ── Hover actions ──
const showImportDialog = ref(false)
const canImportCases = computed(() => auth.hasPermission('case.import'))
const canExportCases = computed(() => (
  canImportCases.value
  && !loading.value
  && !exporting.value
))

function switchScopeFilter(scope: CaseScope) {
  if (scope === currentScope.value) return
  pageNo.value = 1
  router.push(buildCaseListLocationWithQuick(currentView.value, scope))
}

function switchView(view: CaseLensView) {
  if (view === currentView.value) return
  router.push(buildCaseListLocationWithQuick(view, currentScope.value, 'all'))
}

function applyQuickFilter(key: CenterQuickFilterDisplay) {
  pageNo.value = 1
  if (key === 'terminated' || key === 'archived') {
    router.push(buildCaseListLocationWithQuick(key, currentScope.value, 'all'))
    return
  }

  const targetView = currentView.value === 'terminated' || currentView.value === 'archived'
    ? 'all'
    : currentView.value
  router.push(buildCaseListLocationWithQuick(targetView, currentScope.value, key))
}

function selectRoleBucket(code: string) {
  if (currentScope.value !== 'mine') return
  if (selectedRole.value === code) return
  pageNo.value = 1
  selectedRole.value = code
}

function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

function parseObjectLike(value: unknown): Record<string, any> {
  if (!value) return {}
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  }
  return typeof value === 'object' ? value as Record<string, any> : {}
}

function pickFirstText(...values: unknown[]): string {
  for (const value of values) {
    const text = normalizeText(value)
    if (text) return text
  }
  return ''
}

function formatExportDate(value: unknown): string {
  const raw = normalizeText(value)
  if (!raw) return ''
  const normalized = raw.replace(/\./g, '/').replace(/-/g, '/')
  if (/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(normalized)) return normalized
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw)) {
    const datePart = raw.slice(0, 10)
    return datePart.replace(/-/g, '/')
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw.replace(/-/g, '/')
  return raw
}

function mapExecutionBasisTypeLabel(value: unknown, legalBasisDocName: unknown): string {
  const raw = pickFirstText(value, legalBasisDocName)
  if (!raw) return ''
  return EXECUTION_BASIS_TYPE_LABELS[raw] || raw
}

function isApplicantRelation(relation: CaseSubjectRelation): boolean {
  const code = normalizeText(relation.caseRoleCode || relation.roleInCase).toUpperCase()
  const label = pickFirstText(relation.roleLabel, relation.caseRoleNameOverride)
  return APPLICANT_ROLE_CODES.has(code) || /申请执行人|申请人|委托人/.test(label)
}

function isRespondentRelation(relation: CaseSubjectRelation): boolean {
  const code = normalizeText(relation.caseRoleCode || relation.roleInCase).toUpperCase()
  const label = pickFirstText(relation.roleLabel, relation.caseRoleNameOverride)
  return RESPONDENT_ROLE_CODES.has(code) || /被执行人|被告/.test(label)
}

function getSubjectIdentity(profile: SubjectProfile | null | undefined): string {
  return pickFirstText(profile?.idNumber, profile?.unifiedSocialCreditCode)
}

function uniqueNonEmpty(values: string[]): string[] {
  const seen = new Set<string>()
  return values.filter((value) => {
    const text = normalizeText(value)
    if (!text || seen.has(text)) return false
    seen.add(text)
    return true
  })
}

function joinRelationNames(relations: CaseSubjectRelation[], fallback = ''): string {
  const values = uniqueNonEmpty(relations.map(item => item.subjectName))
  if (values.length) return values.join('；')
  return fallback
}

function joinRelationIdentities(relations: CaseSubjectRelation[], subjectMap: Map<string, SubjectProfile | null>): string {
  return uniqueNonEmpty(relations.map(item => getSubjectIdentity(subjectMap.get(item.subjectId)))).join('；')
}

function buildLiangjianExportRow(
  detail: CaseDetailDTO,
  relations: CaseSubjectRelation[],
  subjectMap: Map<string, SubjectProfile | null>,
  templateMeta: CaseImportTemplateMeta,
): Record<string, string> {
  const stageData = parseObjectLike(detail.stageData)
  const intakeSnapshot = parseObjectLike(stageData.intakeSnapshot)
  const importData = parseObjectLike(intakeSnapshot.importData)
  const legalBasis = parseObjectLike(detail.legalBasis)
  const applicantRelations = relations.filter(isApplicantRelation)
  const respondentRelations = relations.filter(isRespondentRelation)

  const rowByKey: Record<string, string> = {
    externalCaseNo: pickFirstText(importData.externalCaseNo, detail.relatedCaseNo, detail.caseNo),
    caseCategory: resolveCaseCategoryDisplay({ caseCategory: detail.caseCategory, caseType: detail.caseType }) || '',
    clientGroup: joinRelationNames(applicantRelations, detail.clientName || ''),
    clientIdentityGroup: joinRelationIdentities(applicantRelations, subjectMap),
    respondentGroup: joinRelationNames(respondentRelations),
    respondentIdentityGroup: joinRelationIdentities(respondentRelations, subjectMap),
    causeCode: pickFirstText(detail.causeOfAction, importData.causeCode),
    caseName: pickFirstText(detail.caseName),
    executionBasisType: pickFirstText(importData.executionBasisTypeLabel, mapExecutionBasisTypeLabel(detail.creditorDocType, legalBasis.docName)),
    executionBasisNo: pickFirstText(detail.executionBasisNo, legalBasis.docNo, importData.executionBasisNo, detail.triggerDocNo),
    executionBasisOrg: pickFirstText(legalBasis.makingCourt, importData.executionBasisOrg, detail.filingCourt),
    executionBasisDate: formatExportDate(pickFirstText(legalBasis.makingDate, importData.executionBasisDateRaw, detail.triggerDocDate)),
    performanceDueDays: pickFirstText(importData.performanceDueDays),
    debtAmountRaw: pickFirstText(importData.debtAmountRaw, detail.principalAmount),
    executionBasisText: pickFirstText(legalBasis.judgmentContent, importData.executionBasisText),
    intakeDate: formatExportDate(pickFirstText(detail.intakeDate, importData.intakeDateRaw, detail.createdAt)),
    sourceLawyerName: pickFirstText(stageData.sourceLawyerId, detail.caseDeveloper),
    managerLawyerName: pickFirstText(detail.managerLawyer, detail.managerLawyerId, stageData.supervisingLawyerId),
    leadLawyerName: pickFirstText(stageData.leadLawyerId),
  }

  const record: Record<string, string> = {}
  templateMeta.fields.forEach((field) => {
    record[field.label] = pickFirstText(rowByKey[field.key])
  })
  return record
}

async function exportFilteredCases() {
  exporting.value = true
  try {
    if (focusFilter.value !== 'none') {
      const items = applyLocalFocusFilter(await fetchAllVisibleCases())
      await exportCasesLocally(items)
      toast.success(`已导出当前筛选结果，共 ${items.length} 件案件`)
      return
    }

    const filterParams = selectedStage.value ? getStatusFilterParams(selectedStage.value) : {}
    const { blob, filename } = await caseApi.exportLiangjianCases({
      keyword: keyword.value || undefined,
      status: filterParams.statusFilter,
      view: currentView.value,
      scope: currentScope.value,
    })
    const objectUrl = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = objectUrl
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(objectUrl)
    toast.success(`已导出当前筛选结果，共 ${total.value} 件案件`)
  } catch (e: unknown) {
    toast.error(extractApiError(e).message || '导出案件失败')
  } finally {
    exporting.value = false
  }
}

async function exportCasesLocally(items: CaseItem[]) {
  const templateMeta = await caseApi.getBatchImportTemplateMeta()
  const rows: Array<Record<string, string>> = []
  for (const item of items) {
    const detail = await caseApi.getCaseDetail(item.id)
    const relations = await caseSubjectApi.list(item.id).catch(() => [] as CaseSubjectRelation[])
    const subjectIds = uniqueNonEmpty(relations.map((relation) => String(relation.subjectId || '')))
    const subjectEntries = await Promise.all(subjectIds.map(async (subjectId) => {
      try {
        return [subjectId, await subjectApi.getProfile(subjectId)] as const
      } catch {
        return [subjectId, null] as const
      }
    }))
    const subjectMap = new Map(subjectEntries)
    rows.push(buildLiangjianExportRow(detail, relations, subjectMap, templateMeta))
  }

  const header = templateMeta.fields.map((field) => field.label)
  const worksheet = XLSX.utils.json_to_sheet(rows, { header })
  XLSX.utils.sheet_add_aoa(worksheet, [header], { origin: 'A1' })
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, templateMeta.sheetName || '案件导出')
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  XLSX.writeFile(workbook, `亮剑案件导出_${stamp}.xlsx`)
}

async function loadCenterTaskCases() {
  try {
    const startDate = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
    const endDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
    const [followUpRes, calendarRes] = await Promise.all([
      apiClient.get('/api/tenant/follow-ups/my'),
      apiClient.get(`/api/tenant/calendar-events?startDate=${startDate}&endDate=${endDate}`),
    ])
    const ids = new Set<string>()
    const followUps = Array.isArray(followUpRes.data?.data?.items) ? followUpRes.data.data.items : []
    const calendarItems = Array.isArray(calendarRes.data?.data?.items) ? calendarRes.data.data.items : []

    followUps.forEach((item: any) => {
      const status = String(item?.status || '').toUpperCase()
      const caseId = String(item?.caseId || '').trim()
      if (caseId && status !== 'DONE' && status !== 'CANCELLED') ids.add(caseId)
    })
    calendarItems.forEach((item: any) => {
      const status = String(item?.eventStatus || '').toUpperCase()
      const caseId = String(item?.caseId || '').trim()
      if (caseId && status !== 'DONE' && status !== 'CANCELLED') ids.add(caseId)
    })

    taskLinkedCaseIds.value = Array.from(ids)
  } catch {
    taskLinkedCaseIds.value = []
  }
}

function refreshCaseCenter() {
  loadCaseCenterOverview()
  loadCenterTaskCases()
  fetchCases()
}

async function requestOverviewScopePage(requestPageNo: number, requestPageSize: number) {
  const baseParams = {
    pageNo: requestPageNo,
    pageSize: requestPageSize,
    view: 'all' as const,
    sortBy: 'intakeDate' as const,
    sortDir: 'desc' as const,
  }
  if (maxVisibleScope.value === 'mine') {
    return caseApi.listMyCases(baseParams)
  }
  return caseApi.listCases({
    ...baseParams,
    scope: maxVisibleScope.value,
  })
}

async function fetchOverviewVisibleCases(): Promise<CaseItem[]> {
  let page = await requestOverviewScopePage(1, 500)
  if (page.total > 500) {
    page = await requestOverviewScopePage(1, Math.min(page.total, 2000))
  }
  return page.items as CaseItem[]
}

async function ensureOverviewFallback() {
  if (overview.value || overviewFallbackLoaded.value || overviewFallbackLoading.value) return
  overviewFallbackLoading.value = true
  try {
    overviewFallbackCases.value = await fetchOverviewVisibleCases()
  } catch {
    overviewFallbackCases.value = []
  } finally {
    overviewFallbackLoaded.value = true
    overviewFallbackLoading.value = false
  }
}

async function loadCaseCenterOverview() {
  await loadOverview()
  if (!overview.value) {
    await ensureOverviewFallback()
  }
}

async function requestCasesPage(requestPageNo: number, requestPageSize: number) {
  const filterParams = selectedStage.value ? getStatusFilterParams(selectedStage.value) : {}
  const baseParams = {
    pageNo: requestPageNo,
    pageSize: requestPageSize,
    keyword: keyword.value || undefined,
    status: filterParams.statusFilter,
    view: currentView.value,
    sortBy: sortKey.value,
    sortDir: sortDir.value,
  }
  if (currentScope.value === 'mine') {
    if (!activeRoleFilter.value) {
      return caseApi.listCases({
        ...baseParams,
        scope: 'mine',
      })
    }
    return caseApi.listMyCases({
      ...baseParams,
      myRole: activeRoleFilter.value || undefined,
    })
  }
  return caseApi.listCases({
    ...baseParams,
    scope: currentScope.value,
  })
}

async function fetchAllVisibleCases(): Promise<CaseItem[]> {
  let page = await requestCasesPage(1, 500)
  if (page.total > 500) {
    page = await requestCasesPage(1, Math.min(page.total, 2000))
  }
  return page.items as CaseItem[]
}

// ── Fetch ──
async function fetchCases() {
  loading.value = true; error.value = ''; pageState.value = 'loading'
  try {
    if (focusFilter.value !== 'none') {
      const items = applyLocalFocusFilter(await fetchAllVisibleCases())
      total.value = items.length
      const start = (pageNo.value - 1) * pageSize.value
      cases.value = items.slice(start, start + pageSize.value)
      pageState.value = items.length === 0 ? 'empty' : 'success'
    } else {
      const page = await requestCasesPage(pageNo.value, pageSize.value)
      const items = page.items as CaseItem[]
      cases.value = items
      total.value = page.total
      pageState.value = items.length === 0 ? 'empty' : 'success'
    }
  } catch (e: unknown) {
    pageState.value = resolvePageState(e)
    const info = extractApiError(e)
    error.value = info.message
  }
  finally { loading.value = false }
}

function handleSearch() { pageNo.value = 1; fetchCases() }
function goToCase(id: string) {
  router.push({
    name: 'case-detail-tabs',
    params: { caseId: id },
    query: {
      tab: 'workbench',
      workspace: 'workbench',
      from: currentScope.value === 'mine' ? 'my-cases' : 'case-list',
      __back: route.fullPath,
      __backLabel: `返回${backLabel.value}`,
    },
  })
}

watch(currentScope, (scope) => {
  if (scope !== 'mine' && selectedRole.value) {
    selectedRole.value = ''
  }
})

watch(() => taskLinkedCaseIds.value.join('|'), () => {
  if (focusFilter.value === 'todo') handleSearch()
})
watch(
  () => [currentView.value, currentScope.value, String(route.query.quick || '')].join('|'),
  () => {
    applyQuickFilterStateFromRoute()
    handleSearch()
  },
  { immediate: true },
)
watch([selectedStage, activeRoleFilter, focusFilter], () => {
  if (syncingQuickFilterFromRoute.value) return
  handleSearch()
})
onMounted(() => {
  loadCaseCenterOverview()
  loadCenterTaskCases()
})
</script>

<template>
  <div class="case-workbench theme-ops-density theme-workbench-ledger">
    <!-- Header -->
    <header class="wb-header">
      <div class="wb-header-left">
        <div class="wb-title-group">
          <h1>{{ pageTitle }}</h1>
          <p class="wb-subtitle">{{ pageSubtitle }}</p>
        </div>
        <span class="wb-total">共 {{ total }} 件</span>
      </div>
      <div class="wb-header-actions">
        <WorkbenchActionButton v-if="canImportCases" class="header-action" variant="secondary" size="sm" @click="showImportDialog = true">批量导入案件</WorkbenchActionButton>
        <WorkbenchActionButton v-if="canImportCases" class="header-action" variant="secondary" size="sm" :disabled="!canExportCases" @click="exportFilteredCases">
          {{ exporting ? '导出中…' : '导出筛选结果' }}
        </WorkbenchActionButton>
        <WorkbenchActionButton class="header-action" variant="primary" size="sm" @click="router.push({ name: 'case-create' })">＋ 新建案件</WorkbenchActionButton>
      </div>
    </header>

    <section class="dashboard-section wb-print-surface">
      <div class="dashboard-section__head">
        <div>
          <p class="dashboard-section__eyebrow">全局概况</p>
          <h2 class="dashboard-section__title">{{ overviewScopeLabel }}</h2>
          <p class="dashboard-section__note">{{ overviewSectionNote }}</p>
        </div>
        <WorkbenchActionButton class="header-action" variant="secondary" size="sm" :disabled="overviewLoading" @click="refreshCaseCenter">
          {{ overviewLoading ? '刷新中…' : '刷新概况' }}
        </WorkbenchActionButton>
      </div>
      <WorkbenchDashboardStrip
        v-if="overviewDashboardMetrics.length"
        class="overview-dashboard"
        :metrics="overviewDashboardMetrics"
        @metric-click="handleOverviewMetricClick"
      />
      <div v-else class="dashboard-section__empty">
        {{ (overviewLoading || overviewFallbackLoading) ? '正在加载全局概况…' : (overviewError || '暂无全局概况数据') }}
      </div>
    </section>

    <div class="scope-tabs wb-print-surface">
      <button
        v-for="item in scopeTabs"
        :key="item.key"
        :class="['scope-tab', { 'scope-tab--active': currentScope === item.scope }]"
        @click="switchScopeFilter(item.scope)"
      >
        <span class="scope-tab__label">{{ item.label }}</span>
        <span class="scope-tab__note">{{ item.note }}</span>
      </button>
    </div>

    <div class="quick-filter-tabs wb-print-surface">
      <button
        v-for="item in quickFilterOptions"
        :key="item.key"
        :class="['quick-filter-tab', { 'quick-filter-tab--active': currentQuickFilterKey === item.key }]"
        @click="applyQuickFilter(item.key)"
      >
        <span class="quick-filter-tab__label">{{ item.label }}</span>
        <span class="quick-filter-tab__note">{{ item.note }}</span>
      </button>
    </div>

    <div v-if="currentScope === 'mine'" class="role-buckets wb-print-surface">
      <button
        v-for="bucket in roleBuckets"
        :key="bucket.code || 'all'"
        :class="['role-bucket', { 'role-bucket--active': selectedRole === bucket.code }]"
        @click="selectRoleBucket(bucket.code)"
      >
        <span class="role-bucket__label">{{ bucket.label }}</span>
        <span class="role-bucket__hint">{{ bucket.hint }}</span>
      </button>
    </div>

    <div class="lens-tabs wb-print-surface">
      <button
        v-for="item in CASE_LENS_VIEW_OPTIONS"
        :key="item.key"
        :class="['lens-tab', { 'lens-tab--active': currentView === item.key }]"
        @click="switchView(item.key)"
      >
        <span class="lens-tab__icon">{{ item.icon }}</span>
        <span class="lens-tab__label">{{ item.label }}</span>
      </button>
    </div>

    <div :class="['view-emphasis', 'wb-print-surface', `view-emphasis--${currentLensMeta.tone}`]">
      <span class="view-emphasis__badge">{{ currentLensMeta.shortLabel }}</span>
      <p class="view-emphasis__text">
        当前列表重点展示{{ focusColumnLabels.primary }}、{{ focusColumnLabels.secondary }}，并保留程序标签、执行进入状态和承办人员。
      </p>
    </div>

    <section class="dashboard-section wb-print-surface">
      <div class="dashboard-section__head">
        <div>
          <p class="dashboard-section__eyebrow">当前筛选结果</p>
          <h2 class="dashboard-section__title">{{ currentResultLabel }}</h2>
          <p class="dashboard-section__note">{{ currentResultNote }}</p>
        </div>
      </div>
      <WorkbenchDashboardStrip class="list-dashboard" :metrics="listDashboardMetrics" />
    </section>

    <!-- Filters -->
    <div class="filter-bar">
      <div class="filter-bar__top">
        <div class="search-box">
          <span class="search-icon">🔍</span>
          <input v-model="keyword" placeholder="搜索案件标题 / 案号 / 当事人..." @keyup.enter="handleSearch" />
          <button class="btn-search" @click="handleSearch">搜索</button>
        </div>
      </div>
      <div class="stage-tabs">
        <button v-for="s in stages" :key="s.code" :class="['stage-tab', { active: selectedStage === s.code }]" @click="selectedStage = s.code">
          {{ s.label }}
        </button>
      </div>
    </div>

    <!-- Error -->
    <div v-if="error && pageState === 'forbidden'" class="err-banner err-forbidden">🔒 {{ error }}</div>
    <div v-else-if="error && pageState === 'not_found'" class="err-banner err-notfound">📭 {{ error }}</div>
    <div v-else-if="error && pageState === 'cross_scope_error'" class="err-banner err-scope">⚠️ {{ error }}</div>
    <div v-else-if="error" class="err-banner">{{ error }}</div>

    <!-- Content Area — fixed-height skeleton prevents layout jumping -->
    <div class="content-skeleton">
      <!-- Loading overlay -->
      <div v-if="loading" class="loading-box"><div class="spinner"></div><span>加载中...</span></div>

      <!-- Table (always rendered for stable header) -->
      <div v-else>
        <div class="table-wrap">
          <table class="case-tbl">
          <thead>
            <tr>
              <th
                v-for="column in tableColumns"
                :key="column.key"
                :class="['table-col', column.className, { 'table-col--sortable': column.sortKey }]"
                @click="column.sortKey && toggleSort(column.sortKey)"
              >
                <span>{{ column.label }}</span>
                <span v-if="column.sortKey" class="sort-icon" :class="{ active: sortKey === column.sortKey }">{{ sortIndicator(column.sortKey) }}</span>
              </th>
            </tr>
          </thead>
          <tbody v-if="sortedCases.length > 0">
            <tr v-for="c in sortedCases" :key="c.id" class="case-row" @click="goToCase(c.id)">
              <td v-for="column in tableColumns" :key="column.key" :class="['table-col', column.className]">
                <template v-if="column.key === 'case'">
                  <div class="cell-stack cell-stack--case">
                    <span class="cell-main cell-main--case" :title="getDisplayCaseName(c)">{{ getDisplayCaseName(c) }}</span>
                    <div class="cell-tag-row">
                      <span class="cell-code" :title="c.caseNo || '待补案件编号'">{{ c.caseNo || '待补案件编号' }}</span>
                      <span class="case-pill case-pill--ghost" :title="getCategoryDisplay(c)">{{ getCategoryDisplay(c) }}</span>
                      <span :class="['risk-badge', `risk-${String(c.riskLevel || '').toUpperCase()}`]">{{ getRiskDisplay(c) }}</span>
                    </div>
                  </div>
                </template>

                <template v-else-if="column.key === 'parties'">
                  <div class="cell-stack">
                    <span class="cell-main" :title="getPartyTitleText(c, 'primary') || resolvePartyPrimaryText(c)">{{ resolvePartyPrimaryText(c) }}</span>
                    <span class="cell-note" :title="getPartyTitleText(c, 'opposite') || resolvePartyOppositeText(c)">{{ resolvePartyOppositeText(c) }}</span>
                  </div>
                </template>

                <template v-else-if="column.key === 'amount'">
                  <div class="cell-stack cell-stack--amount">
                    <span class="cell-main">{{ fmtAmount(getDisplayedAmount(c)) }}</span>
                    <span :class="['cell-note', { 'cell-note--accent': !!getRecoveryAmountText(c) }]">{{ getAmountSupportingText(c) }}</span>
                  </div>
                </template>

                <template v-else-if="column.key === 'assignment'">
                  <div class="cell-stack">
                    <span class="cell-main" :title="`负责人：${getSupervisingLawyerName(c)}`">负责人：{{ getSupervisingLawyerName(c) }}</span>
                    <span class="cell-note" :title="`主办人：${getLeadLawyerName(c)}`">主办人：{{ getLeadLawyerName(c) }}</span>
                    <span class="cell-note" :title="`协办人：${getAssistantLawyerText(c)}`">协办人：{{ getAssistantLawyerText(c) }}</span>
                  </div>
                </template>

                <template v-else-if="column.key === 'procedure'">
                  <div class="cell-stack">
                    <div class="cell-tag-row">
                      <span :class="['case-pill', `case-pill--tone-${resolveProcedureTone(c)}`]">{{ resolveProcedureLabel(c) }}</span>
                      <span :class="['case-pill', 'case-pill--execution-track', { 'case-pill--entered': hasEnteredExecution(c), 'case-pill--terminated': resolveCaseListViewForItem(c) === 'terminated' }]">
                        {{ resolveExecutionTrackLabel(c) }}
                      </span>
                    </div>
                    <span class="cell-main" :title="resolveProcedureBranchLabel(c)">{{ resolveProcedureBranchLabel(c) }}</span>
                    <span class="cell-note" :title="resolveProcedureSupportingText(c)">{{ resolveProcedureSupportingText(c) }}</span>
                  </div>
                </template>

                <template v-else-if="column.key === 'status'">
                  <div class="cell-stack">
                    <span :class="['stage-tag', `stage-${getHandlingStatus(c)}`]">{{ getStageDisplay(c) }}</span>
                    <span :class="['cell-main', { 'cell-main--placeholder': !getLatestProgress(c) }]" :title="getLatestProgress(c) || '暂无跟进摘要'">{{ getLatestProgressDisplay(c) }}</span>
                    <span class="cell-note" :title="resolveStatusMetaText(c)">{{ resolveStatusMetaText(c) }}</span>
                  </div>
                </template>

                <template v-else-if="column.key === 'focusPrimary'">
                  <div class="cell-stack">
                    <span class="cell-main" :title="getFocusPrimaryCell(c).primary">{{ getFocusPrimaryCell(c).primary }}</span>
                    <span class="cell-note" :title="getFocusPrimaryCell(c).secondary">{{ getFocusPrimaryCell(c).secondary }}</span>
                  </div>
                </template>

                <template v-else-if="column.key === 'focusSecondary'">
                  <div class="cell-stack">
                    <span class="cell-main" :title="getFocusSecondaryCell(c).primary">{{ getFocusSecondaryCell(c).primary }}</span>
                    <span class="cell-note" :title="getFocusSecondaryCell(c).secondary">{{ getFocusSecondaryCell(c).secondary }}</span>
                  </div>
                </template>

                <template v-else-if="column.key === 'updated'">
                  <div class="cell-stack">
                    <span class="cell-main">{{ fmtDate(c.updatedAt || c.intakeDate || null) }}</span>
                    <span class="cell-note">收案：{{ fmtDate(c.intakeDate || null) }}</span>
                  </div>
                </template>
              </td>
            </tr>
          </tbody>
          <tbody v-else>
            <tr>
              <td :colspan="tableColumns.length" class="empty-cell">
                <div class="empty-box">
                  <span class="empty-icon">📂</span>
                  <p>{{ currentScope === 'mine' ? '当前筛选范围暂无我的案件' : '当前筛选范围暂无案件数据' }}</p>
                  <div class="empty-actions">
                    <button v-if="canImportCases" class="btn-import-sm" @click="showImportDialog = true">先批量导入</button>
                    <button class="btn-create-sm" @click="router.push({ name: 'case-create' })">创建第一个案件</button>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
          </table>
        </div>

        <div v-if="sortedCases.length > 0" class="mobile-case-list">
          <article v-for="c in sortedCases" :key="`${c.id}-mobile`" class="mobile-case-card wb-print-surface" @click="goToCase(c.id)">
            <div class="mobile-case-card__head">
              <div class="mobile-case-card__title-group">
                <h3 class="mobile-case-card__title" :title="getDisplayCaseName(c)">{{ getDisplayCaseName(c) }}</h3>
                <div class="mobile-case-card__chips">
                  <span class="cell-code" :title="c.caseNo || '待补案件编号'">{{ c.caseNo || '待补案件编号' }}</span>
                  <span class="case-pill case-pill--ghost" :title="getCategoryDisplay(c)">{{ getCategoryDisplay(c) }}</span>
                  <span :class="['risk-badge', `risk-${String(c.riskLevel || '').toUpperCase()}`]">{{ getRiskDisplay(c) }}</span>
                </div>
              </div>
              <span :class="['stage-tag', `stage-${getHandlingStatus(c)}`]">{{ getStageDisplay(c) }}</span>
            </div>

            <div class="mobile-case-card__section">
              <div class="mobile-case-card__line" :title="getPartyTitleText(c, 'primary') || resolvePartyPrimaryText(c)">{{ resolvePartyPrimaryText(c) }}</div>
              <div class="mobile-case-card__line mobile-case-card__line--secondary" :title="getPartyTitleText(c, 'opposite') || resolvePartyOppositeText(c)">{{ resolvePartyOppositeText(c) }}</div>
            </div>

            <div class="mobile-case-card__finance">
              <span class="mobile-case-card__finance-main">{{ fmtAmount(getDisplayedAmount(c)) }}</span>
              <span :class="['mobile-case-card__finance-note', { 'mobile-case-card__finance-note--accent': !!getRecoveryAmountText(c) }]">{{ getAmountSupportingText(c) }}</span>
            </div>

            <div class="mobile-case-card__people">
              <span>负责人：{{ getSupervisingLawyerName(c) }}</span>
              <span>主办人：{{ getLeadLawyerName(c) }}</span>
              <span>协办人：{{ getAssistantLawyerText(c) }}</span>
            </div>

            <div v-if="isExecutionOrTerminatedRow(c)" class="mobile-case-card__meta-grid">
              <span>执行法院：{{ resolveExecutionCourtText(c) }}</span>
              <span>执行案号：{{ resolveExecutionCaseNoText(c) }}</span>
              <span>执行立案时间：{{ resolveExecutionFilingDateText(c) }}</span>
              <span>执行程序类型：{{ resolveExecutionProcedureTypeLabel(c) }}</span>
              <span v-if="resolveCaseListViewForItem(c) === 'terminated'">终本时间：{{ resolveTerminationDateText(c) }}</span>
              <span v-if="resolveCaseListViewForItem(c) === 'terminated'">{{ resolveRecoveryPrompt(c) }}</span>
            </div>

            <div class="mobile-case-card__progress" :class="{ 'mobile-case-card__progress--placeholder': !getLatestProgress(c) }" :title="getLatestProgress(c) || '暂无跟进摘要'">
              {{ getLatestProgressDisplay(c) }}
            </div>

            <div class="mobile-case-card__footer">
              <span>{{ resolveProcedureBranchLabel(c) }}</span>
              <span>{{ fmtDate(c.updatedAt || c.intakeDate || null) }}</span>
            </div>
          </article>
        </div>

        <div v-else class="mobile-empty-box wb-print-surface">
          <span class="empty-icon">📂</span>
          <p>{{ currentScope === 'mine' ? '当前筛选范围暂无我的案件' : '当前筛选范围暂无案件数据' }}</p>
          <div class="empty-actions">
            <button v-if="canImportCases" class="btn-import-sm" @click="showImportDialog = true">先批量导入</button>
            <button class="btn-create-sm" @click="router.push({ name: 'case-create' })">创建第一个案件</button>
          </div>
        </div>

        <div class="pager" v-if="total > pageSize">
          <button :disabled="pageNo <= 1" @click="pageNo--; fetchCases()">‹ 上一页</button>
          <span class="pager-info">{{ pageNo }} / {{ Math.ceil(total / pageSize) }}</span>
          <button :disabled="pageNo >= Math.ceil(total / pageSize)" @click="pageNo++; fetchCases()">下一页 ›</button>
        </div>
      </div>
    </div>
    <CaseBatchImportDialog v-model="showImportDialog" @imported="fetchCases" />
  </div>
</template>

<style scoped>
/* ── Layout ── */
.case-workbench {
  font-family: 'PingFang SC', 'Manrope', sans-serif;
  color: var(--wb-text-body, #344054);
}

/* ── Header ── */
.wb-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; }
.wb-header-left { display: flex; align-items: center; gap: 10px; }
.wb-header-actions { display: flex; align-items: center; gap: 10px; }
.wb-header h1 { font-size: 1.375rem; font-weight: 700; margin: 0; }
.wb-title-group { display: flex; flex-direction: column; gap: 4px; }
.wb-subtitle { margin: 0; font-size: 0.8125rem; color: var(--text-secondary); }
.wb-total { font-size: 0.6875rem; color: var(--wb-text-muted, #667085); background: var(--wb-surface-muted, #f8fafc); padding: 2px 10px; border-radius: var(--radius-default); border: 1px solid var(--wb-border, #e4e7ec); }
.header-action { min-width: 0; }

/* ── KPI Dashboard ── */
.list-dashboard { margin-bottom: 20px; }

.dashboard-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 16px;
}

.dashboard-section__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.dashboard-section__eyebrow,
.dashboard-section__title,
.dashboard-section__note,
.dashboard-section__empty {
  margin: 0;
}

.dashboard-section__eyebrow {
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--primary);
}

.dashboard-section__title {
  margin-top: 4px;
  font-size: 1rem;
  font-weight: 700;
  color: var(--wb-text-strong, #101828);
}

.dashboard-section__note,
.dashboard-section__empty {
  margin-top: 4px;
  font-size: 0.75rem;
  color: var(--wb-text-muted, #667085);
}

.overview-dashboard,
.list-dashboard {
  margin-bottom: 0;
}

.scope-tabs,
.quick-filter-tabs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}

.scope-tab,
.quick-filter-tab {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-height: 64px;
  padding: 12px 14px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-default);
  background: var(--surface-container-lowest);
  color: var(--wb-text-body, #344054);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}

.scope-tab:hover,
.quick-filter-tab:hover {
  border-color: rgba(15, 76, 129, 0.24);
  box-shadow: 0 10px 24px rgba(15, 76, 129, 0.08);
}

.scope-tab--active,
.quick-filter-tab--active {
  border-color: rgba(15, 76, 129, 0.42);
  background: linear-gradient(180deg, rgba(15, 76, 129, 0.1), rgba(15, 76, 129, 0.03));
  box-shadow: 0 12px 28px rgba(15, 76, 129, 0.12);
}

.scope-tab__label,
.quick-filter-tab__label {
  font-size: 0.95rem;
  font-weight: 700;
}

.scope-tab__note,
.quick-filter-tab__note {
  font-size: 0.75rem;
  color: var(--wb-text-muted, #667085);
}

.role-buckets {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.role-bucket {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-height: 72px;
  padding: 12px 14px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-default);
  background: var(--surface-container-lowest);
  color: var(--wb-text-body, #344054);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
}

.role-bucket:hover {
  border-color: rgba(15, 76, 129, 0.28);
  box-shadow: 0 10px 24px rgba(15, 76, 129, 0.08);
}

.role-bucket--active {
  border-color: rgba(15, 76, 129, 0.42);
  background: linear-gradient(180deg, rgba(15, 76, 129, 0.1), rgba(15, 76, 129, 0.03));
  box-shadow: 0 12px 28px rgba(15, 76, 129, 0.12);
}

.role-bucket__label {
  font-size: 0.95rem;
  font-weight: 700;
}

.role-bucket__hint {
  font-size: 0.75rem;
  color: var(--wb-text-muted, #667085);
}

.lens-tabs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
  gap: 10px;
  margin-bottom: 16px;
}

.lens-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 0 14px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-default);
  background: var(--surface-container-lowest);
  color: var(--text-secondary);
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}

.lens-tab:hover {
  border-color: rgba(15, 76, 129, 0.24);
  color: var(--primary);
}

.lens-tab--active {
  border-color: var(--primary);
  background: rgba(15, 76, 129, 0.08);
  color: var(--primary);
  box-shadow: 0 8px 20px rgba(15, 76, 129, 0.1);
}

.lens-tab__icon {
  font-size: 0.9rem;
}

.lens-tab__label {
  white-space: nowrap;
}

.view-emphasis {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 12px 14px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-default);
}

.view-emphasis__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 56px;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 700;
}

.view-emphasis__text {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--wb-text-body, #344054);
}

.view-emphasis--all {
  background: linear-gradient(135deg, rgba(102, 112, 133, 0.08), rgba(102, 112, 133, 0.03));
}

.view-emphasis--all .view-emphasis__badge {
  background: rgba(102, 112, 133, 0.14);
  color: #475467;
}

.view-emphasis--trial {
  background: linear-gradient(135deg, rgba(15, 76, 129, 0.12), rgba(15, 76, 129, 0.04));
}

.view-emphasis--trial .view-emphasis__badge {
  background: rgba(15, 76, 129, 0.16);
  color: var(--primary);
}

.view-emphasis--arbitration {
  background: linear-gradient(135deg, rgba(76, 29, 149, 0.12), rgba(76, 29, 149, 0.04));
}

.view-emphasis--arbitration .view-emphasis__badge {
  background: rgba(76, 29, 149, 0.16);
  color: #5b21b6;
}

.view-emphasis--nonlitigation {
  background: linear-gradient(135deg, rgba(4, 120, 87, 0.12), rgba(4, 120, 87, 0.04));
}

.view-emphasis--nonlitigation .view-emphasis__badge {
  background: rgba(4, 120, 87, 0.16);
  color: #047857;
}

.view-emphasis--execution {
  background: linear-gradient(135deg, rgba(168, 75, 47, 0.14), rgba(168, 75, 47, 0.05));
}

.view-emphasis--execution .view-emphasis__badge {
  background: rgba(168, 75, 47, 0.18);
  color: #8a3d1f;
}

.view-emphasis--terminated {
  background: linear-gradient(135deg, rgba(159, 24, 24, 0.12), rgba(159, 24, 24, 0.04));
}

.view-emphasis--terminated .view-emphasis__badge {
  background: rgba(159, 24, 24, 0.16);
  color: #9f1239;
}

.view-emphasis--archived {
  background: linear-gradient(135deg, rgba(79, 99, 130, 0.12), rgba(79, 99, 130, 0.04));
}

.view-emphasis--archived .view-emphasis__badge {
  background: rgba(79, 99, 130, 0.16);
  color: #4f6382;
}

/* ── Filter Bar ── */
.filter-bar { margin-bottom: 16px; display: flex; flex-direction: column; gap: 10px; }
.filter-bar__top { display: flex; align-items: center; gap: 10px; }
.search-box { display: flex; align-items: center; gap: 0; background: var(--surface-container-lowest); border: 1px solid var(--border-default); border-radius: var(--radius-default); overflow: hidden; min-height: var(--control-height-default); }
.search-icon { padding: 0 4px 0 12px; font-size: 14px; opacity: 0.5; }
.search-box input {
  flex: 1; background: transparent; border: none; padding: 9px 8px; color: var(--on-surface); font-size: 0.875rem; outline: none;
}
.btn-search {
  background: var(--button-primary-bg); color: #fff; border: none; min-height: var(--control-height-default); padding: 0 16px; font-size: 0.875rem; cursor: pointer;
  transition: filter 0.15s;
}
.btn-search:hover { filter: brightness(0.98); }
.stage-tabs { display: flex; flex-wrap: wrap; gap: 5px; min-height: 30px; align-items: flex-start; }
.stage-tab {
  background: var(--surface-container-lowest); color: var(--text-secondary); border: 1px solid var(--border-default);
  border-radius: var(--radius-default); padding: 0 12px; min-height: var(--control-height-dense); font-size: 0.75rem; cursor: pointer; transition: all 0.15s;
}
.stage-tab.active, .stage-tab:hover {
  background: var(--surface-container-high); color: var(--primary); border-color: var(--primary);
}

/* ── Error / Loading / Empty ── */
.err-banner { background: var(--surface-container-lowest); color: var(--tertiary_container, #c51d13); padding: 10px 16px; border-radius: var(--radius-default); margin-bottom: 12px; font-size: 0.875rem; border: 1px solid var(--border-default); }
/* Content skeleton — prevents layout jumping between loading / empty / table states */
.content-skeleton { min-height: 320px; }
.loading-box { text-align: center; padding: 80px 20px; color: var(--text-secondary); display: flex; flex-direction: column; align-items: center; gap: 10px; }
.spinner { width: 28px; height: 28px; border: 3px solid var(--border-default); border-top-color: var(--primary); border-radius: 50%; animation: spin 0.7s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.empty-cell { border-bottom: none !important; }
.empty-box { text-align: center; padding: 50px 20px; color: var(--text-secondary); }
.empty-icon { font-size: 48px; display: block; margin-bottom: 12px; }
.empty-box p { margin: 0 0 16px; }
.empty-actions { display: inline-flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center; }
.btn-import-sm,
.btn-create-sm { min-height: var(--control-height-default); padding: 0 20px; border-radius: var(--radius-default); font-size: 0.875rem; cursor: pointer; }
.btn-import-sm { background: var(--surface-container-lowest); color: var(--on-surface); border: 1px solid rgba(196, 197, 217, 0.22); }
.btn-create-sm { background: var(--button-primary-bg); color: #fff; border: none; }

/* ── Table ── */
.table-wrap {
  overflow-x: auto;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-medium);
  background: var(--surface-container-lowest);
}

.mobile-case-list,
.mobile-empty-box {
  display: none;
}

.mobile-case-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  cursor: pointer;
}

.mobile-case-card__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.mobile-case-card__title-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.mobile-case-card__title {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 700;
  color: var(--wb-text-body, #344054);
}

.mobile-case-card__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mobile-case-card__section {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.mobile-case-card__line {
  font-size: 0.8125rem;
  color: var(--wb-text-body, #344054);
  line-height: 1.45;
}

.mobile-case-card__line--secondary {
  color: var(--wb-text-muted, #667085);
}

.mobile-case-card__finance {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.mobile-case-card__finance-main {
  font-size: 0.9375rem;
  font-weight: 700;
  color: var(--wb-text-body, #344054);
}

.mobile-case-card__finance-note {
  font-size: 0.75rem;
  color: var(--wb-text-muted, #667085);
}

.mobile-case-card__finance-note--accent {
  color: var(--primary);
  font-weight: 600;
}

.mobile-case-card__people,
.mobile-case-card__meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px 12px;
  font-size: 0.75rem;
  color: var(--wb-text-muted, #667085);
  line-height: 1.45;
}

.mobile-case-card__people span,
.mobile-case-card__meta-grid span {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mobile-case-card__progress {
  font-size: 0.75rem;
  color: var(--wb-text-body, #344054);
  line-height: 1.45;
}

.mobile-case-card__progress--placeholder {
  color: var(--wb-text-muted, #667085);
}

.mobile-case-card__footer {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 0.75rem;
  color: var(--wb-text-muted, #667085);
}
.case-tbl { width: 100%; min-width: 1480px; border-collapse: separate; border-spacing: 0; font-size: 13px; }
.case-tbl th {
  padding: 8px 12px; font-weight: 600; font-size: 0.6875rem;
  color: var(--text-secondary); border-bottom: 1px solid var(--border-default);
  white-space: nowrap; user-select: none; overflow: hidden;
  text-transform: none; letter-spacing: 0.2px;
  background: var(--surface-container-low); position: sticky; top: 0; z-index: 1;
}
.case-tbl th.table-col--sortable { cursor: pointer; }
.case-tbl th.table-col--sortable:hover .sort-icon { opacity: 1; }
.sort-icon { font-size: 11px; opacity: 0.3; margin-left: 2px; transition: opacity 0.15s; }
.sort-icon.active { opacity: 1; color: var(--primary); }
.case-tbl td { padding: 8px 12px; border-bottom: 1px solid var(--border-default); vertical-align: top; overflow: hidden; }
.case-row { cursor: pointer; transition: background 0.12s; position: relative; }
.case-row:hover { background: var(--surface-container-high); }
.case-row:nth-child(even) { background: var(--surface); }
.case-row:nth-child(even):hover { background: var(--surface-container-high); }

.col-case { min-width: 260px; text-align: left; }
.col-parties { min-width: 210px; text-align: left; }
.col-amount { min-width: 150px; text-align: right; }
.col-assignment { min-width: 180px; text-align: left; }
.col-procedure { min-width: 190px; text-align: left; }
.col-status { min-width: 190px; text-align: left; }
.col-focus-primary,
.col-focus-secondary { min-width: 190px; text-align: left; }
.col-updated { min-width: 120px; text-align: left; }

.cell-stack {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.cell-stack--amount {
  align-items: flex-end;
  text-align: right;
}

.cell-main,
.cell-note {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cell-main {
  font-size: 0.8125rem;
  color: var(--wb-text-body, #344054);
  line-height: 1.4;
}

.cell-main--case {
  font-weight: 700;
}

.cell-main--placeholder {
  color: var(--wb-text-muted, #667085);
  font-weight: 500;
}

.cell-note {
  font-size: 0.75rem;
  color: var(--wb-text-muted, #667085);
  line-height: 1.4;
}

.cell-note--accent {
  color: var(--primary);
  font-weight: 600;
}

.cell-tag-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.cell-code {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  min-height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--surface-container-high);
  color: var(--text-secondary);
  font-family: 'Manrope', 'JetBrains Mono', monospace;
  font-size: 0.6875rem;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.case-pill {
  display: inline-flex;
  align-items: center;
  min-height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 0.6875rem;
  font-weight: 600;
  white-space: nowrap;
}

.case-pill--ghost {
  background: rgba(102, 112, 133, 0.1);
  color: var(--text-secondary);
}

.case-pill--execution-track {
  background: rgba(102, 112, 133, 0.12);
  color: var(--text-secondary);
}

.case-pill--entered {
  background: rgba(168, 75, 47, 0.14);
  color: #8a3d1f;
}

.case-pill--terminated {
  background: rgba(159, 24, 24, 0.12);
  color: #9f1239;
}

.case-pill--tone-all {
  background: rgba(102, 112, 133, 0.1);
  color: #475467;
}

.case-pill--tone-trial {
  background: rgba(15, 76, 129, 0.12);
  color: var(--primary);
}

.case-pill--tone-arbitration {
  background: rgba(76, 29, 149, 0.12);
  color: #5b21b6;
}

.case-pill--tone-nonlitigation {
  background: rgba(4, 120, 87, 0.12);
  color: #047857;
}

.case-pill--tone-execution {
  background: rgba(168, 75, 47, 0.14);
  color: #8a3d1f;
}

.case-pill--tone-terminated {
  background: rgba(159, 24, 24, 0.12);
  color: #9f1239;
}

.case-pill--tone-archived {
  background: rgba(79, 99, 130, 0.12);
  color: #4f6382;
}

/* Stage tags */
.stage-tag { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 0.6875rem; font-weight: 600; }
.stage-STARTING { background: var(--surface-container-high); color: var(--primary); }
.stage-PROCESSING { background: var(--surface-container-high); color: var(--primary); }
.stage-STALLED { background: rgba(245, 158, 11, 0.12); color: #b45309; }
.stage-PAUSED { background: rgba(79, 99, 130, 0.12); color: #4f6382; }
.stage-HANDLING_TERMINATED { background: rgba(197, 29, 19, 0.12); color: var(--tertiary_container, #c51d13); }
.stage-COMPLETED { background: var(--surface-container-lowest); color: var(--tertiary_container, #c51d13); border: 1px solid var(--border-default); }
.stage-ARCHIVED { background: var(--surface-container-low); color: var(--text-secondary); }

/* Risk badges */
.risk-badge { display: inline-flex; align-items: center; padding: 3px 8px; border-radius: 999px; font-size: 0.6875rem; font-weight: 600; background: rgba(102, 112, 133, 0.12); color: var(--text-secondary); }
.risk-CRITICAL, .risk-HIGH { background: rgba(197, 29, 19, 0.12); color: var(--tertiary_container, #c51d13); }
.risk-MEDIUM, .risk-NORMAL { background: rgba(15, 76, 129, 0.12); color: var(--primary); }
.risk-LOW { background: rgba(102, 112, 133, 0.12); color: var(--text-secondary); }

/* Pagination */
.pager { display: flex; align-items: center; justify-content: center; gap: 12px; padding: 12px 0; }
.pager button {
  background: var(--surface-container-lowest); color: var(--on-surface); border: 1px solid var(--border-default);
  border-radius: var(--radius-default); padding: 6px 14px; font-size: 0.875rem; cursor: pointer;
}
.pager button:disabled { opacity: 0.35; cursor: not-allowed; }
.pager-info { font-size: 0.875rem; color: var(--text-secondary); }

/* Responsive */
@media (max-width: 900px) {
  .wb-header { flex-direction: column; align-items: flex-start; gap: 12px; }
  .wb-header-actions { width: 100%; flex-wrap: wrap; }
  .header-action { width: 100%; }
  .dashboard-section__head { flex-direction: column; }
  .scope-tabs,
  .quick-filter-tabs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .lens-tabs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .role-buckets { grid-template-columns: 1fr; }
  .view-emphasis { flex-direction: column; align-items: flex-start; }
  .table-wrap { display: none; }
  .mobile-case-list { display: grid; gap: 12px; }
  .mobile-empty-box { display: block; text-align: center; padding: 40px 20px; color: var(--text-secondary); }
  .mobile-case-card__people,
  .mobile-case-card__meta-grid { grid-template-columns: 1fr; }
}

@media (max-width: 640px) {
  .scope-tabs,
  .quick-filter-tabs { grid-template-columns: 1fr; }
}
</style>
