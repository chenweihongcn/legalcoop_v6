<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { proceedingApi, type Proceeding } from '../api/proceedings'
import { caseSubjectApi } from '../api/subjects'
import { useAuthStore } from '../stores/auth'
import type { CaseDetailDTO } from '../types/cases'
import type { CaseRoleCode, CaseSubjectRelation } from '../types/subjects'
import { extractApiError } from '../composables/useApiError'
import { getCaseHandlingStatusLabel, getMainStatusLabel, toCaseHandlingStatus } from '../config/caseStageStatus'
import {
  inferCaseBusinessDomain,
  resolveCaseAmountLabel,
  resolveCaseLatestProgressText,
  resolveCaseListLawyerNames,
  resolveCurrentProcedureDisplayLabel,
} from '../utils/case-display-semantics'
import { resolveCaseAmountSummary } from '../utils/case-amount-summary'
import CaseWorkbenchTabView from './CaseWorkbenchTabView.vue'

type BaseBranchKind = 'nonlit' | 'litigation' | 'arbitration' | 'execution'
type WorkspaceKind = BaseBranchKind | 'termination' | 'archived'

type WorkspaceFact = {
  label: string
  value: string
}

type WorkspaceFactTableCell = {
  label: string
  value: string
  valueColSpan?: number
}

type WorkspaceFactTableRow = WorkspaceFactTableCell[]

type WorkspaceModule = {
  title: string
  note: string
}

type BranchActionMode = 'select' | 'confirm' | 'coming-soon'
type BranchTemplateKey =
  | 'nonlit_to_litigation'
  | 'nonlit_to_arbitration'
  | 'litigation_to_execution'
  | 'arbitration_to_execution'
  | 'nonlit_to_execution'
  | 'execution_derivative'
  | 'restore_execution'
type ConvertBranchTemplateKey =
  | 'nonlit_to_litigation'
  | 'nonlit_to_arbitration'
  | 'litigation_to_execution'
  | 'arbitration_to_execution'
type ActionSourceKind = BaseBranchKind | 'termination'
type FutureViewKind = 'trial' | 'arbitration' | 'execution'

type BranchActionTemplate = {
  key: BranchTemplateKey
  label: string
  shortLabel: string
  sourceKind: ActionSourceKind
  targetKind?: BaseBranchKind
  futureView?: FutureViewKind
  launched: boolean
  defaultPromoteToPrimary: boolean
  summary: string
  switchNote: string
  placeholderNote?: string
}

type PreviewBranchDraft = {
  templateKey: ConvertBranchTemplateKey
  sourceKind: BaseBranchKind
  targetKind: BaseBranchKind
  promoteToPrimary: boolean
  createdAt: string
}

const props = defineProps<{
  caseId: string
  detail: CaseDetailDTO | null
}>()

const emit = defineEmits<{
  (e: 'navigate', tab: string, subView?: string): void
  (e: 'refresh-detail'): void
  (e: 'kpi-loaded', kpi: Record<string, any>): void
}>()

const CASE_FUNDS_TAB = 'funds'

const auth = useAuthStore()

const proceedings = ref<Proceeding[]>([])
const proceedingsLoading = ref(false)
const proceedingsError = ref('')
const subjects = ref<CaseSubjectRelation[]>([])
const branchDialogOpen = ref(false)
const branchDialogMode = ref<BranchActionMode>('select')
const branchDialogSource = ref<'timeline' | 'workspace'>('timeline')
const selectedBranchTemplateKey = ref<BranchTemplateKey | ''>('')
const previewPromoteToPrimary = ref(true)
const previewDraft = ref<PreviewBranchDraft | null>(null)
const branchSavePending = ref(false)
const branchSaveError = ref('')
const branchSaveNotice = ref('')

const PROCEEDING_L1_LABELS: Record<string, string> = {
  LITIGATION: '审判程序',
  ARBITRATION: '仲裁程序',
  NON_LITIGATION: '非诉程序',
  OTHER_PROCEDURE: '其他程序',
}

const PROCEEDING_L2_LABELS: Record<string, string> = {
  CIVIL_FIRST_INSTANCE: '民事一审',
  CIVIL_SECOND_INSTANCE: '民事二审',
  CIVIL_RETRIAL: '民事再审',
  CIVIL_LITIGATION: '民事诉讼',
  CRIMINAL_LITIGATION: '刑事诉讼',
  ADMIN_LITIGATION: '行政诉讼',
  MARITIME_LITIGATION: '海事诉讼',
  COMMERCIAL_ARBITRATION: '民商事仲裁',
  LABOR_ARBITRATION: '劳动仲裁',
  INTL_COMMERCIAL_ARBITRATION: '国际商事仲裁',
  PAYMENT_ORDER: '支付令',
  SECURITY_REALIZATION: '实现担保物权',
  NOTARIZED_DEBT_EXEC: '公证债权文书执行',
  JUDICIAL_CONFIRMATION: '司法确认',
  EXECUTION: '执行程序',
}

const PRE_PROCEDURE_TYPE_LABELS: Record<string, string> = {
  CIVIL_FIRST_INSTANCE: '民事一审',
  CIVIL_SECOND_INSTANCE: '民事二审',
  CIVIL_RETRIAL: '民事再审',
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

const EXECUTION_CLOSE_TYPE_LABELS: Record<string, string> = {
  TERMINATED_THIS_TIME: '终本',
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

const RISK_LABELS: Record<string, string> = {
  LOW: '低',
  MEDIUM: '中',
  NORMAL: '正常',
  HIGH: '高',
}

const FUTURE_VIEW_LABELS: Record<FutureViewKind, string> = {
  trial: '审判案件列表',
  arbitration: '仲裁案件列表',
  execution: '执行案件列表',
}

const BRANCH_ACTION_TEMPLATES: BranchActionTemplate[] = [
  {
    key: 'nonlit_to_litigation',
    label: '非诉转审判',
    shortLabel: '转审判',
    sourceKind: 'nonlit',
    targetKind: 'litigation',
    futureView: 'trial',
    launched: true,
    defaultPromoteToPrimary: true,
    summary: '在同一案件下追加新的审判分支，承接非诉后续法院程序。',
    switchNote: '默认预览为当前主分支，当前工作区会临时切换到审判工作区。',
  },
  {
    key: 'nonlit_to_arbitration',
    label: '非诉转仲裁',
    shortLabel: '转仲裁',
    sourceKind: 'nonlit',
    targetKind: 'arbitration',
    futureView: 'arbitration',
    launched: true,
    defaultPromoteToPrimary: true,
    summary: '在同一案件下追加新的仲裁分支，承接非诉后续仲裁程序。',
    switchNote: '默认预览为当前主分支，当前工作区会临时切换到仲裁工作区。',
  },
  {
    key: 'litigation_to_execution',
    label: '审判转执行',
    shortLabel: '转执行',
    sourceKind: 'litigation',
    targetKind: 'execution',
    futureView: 'execution',
    launched: true,
    defaultPromoteToPrimary: true,
    summary: '在同一案件下追加新的执行分支，承接裁判生效后的执行程序。',
    switchNote: '默认预览为当前主分支，当前工作区会临时切换到执行工作区。',
  },
  {
    key: 'arbitration_to_execution',
    label: '仲裁转执行',
    shortLabel: '转执行',
    sourceKind: 'arbitration',
    targetKind: 'execution',
    futureView: 'execution',
    launched: true,
    defaultPromoteToPrimary: true,
    summary: '在同一案件下追加新的执行分支，承接仲裁裁决或调解结果后的执行程序。',
    switchNote: '默认预览为当前主分支，当前工作区会临时切换到执行工作区。',
  },
  {
    key: 'nonlit_to_execution',
    label: '非诉转执行',
    shortLabel: '转执行',
    sourceKind: 'nonlit',
    targetKind: 'execution',
    futureView: 'execution',
    launched: false,
    defaultPromoteToPrimary: true,
    summary: '后续将支持从非诉直接衔接执行，但需要把执行依据和申请执行锚点补齐。',
    switchNote: '第一期仅展示流程方向，不生成预览分支。',
    placeholderNote: '当前只提供说明态，正式保存将在后续版本接入。',
  },
  {
    key: 'execution_derivative',
    label: '新增执行衍生事项',
    shortLabel: '新增执行衍生事项',
    sourceKind: 'execution',
    launched: false,
    defaultPromoteToPrimary: false,
    summary: '执行异议、执行复议、追加或变更被执行人等，第一期仍作为执行链内专项事项占位。',
    switchNote: '第一期不作为新顶层程序分支，不生成预览分支。',
    placeholderNote: '后续会按执行专项事项或 episode 继续细化。',
  },
  {
    key: 'restore_execution',
    label: '申请恢复执行',
    shortLabel: '申请恢复执行',
    sourceKind: 'termination',
    launched: false,
    defaultPromoteToPrimary: false,
    summary: '终本后的恢复执行，第一期先按执行分支内恢复阶段或 episode 设计，不新增顶层程序分支。',
    switchNote: '第一期仅展示说明态，不生成预览分支。',
    placeholderNote: '正式保存将在后续版本与恢复执行动作一并接入。',
  },
]

function isConvertBranchTemplateKey(value: BranchTemplateKey): value is ConvertBranchTemplateKey {
  return value === 'nonlit_to_litigation'
    || value === 'nonlit_to_arbitration'
    || value === 'litigation_to_execution'
    || value === 'arbitration_to_execution'
}

const TERMINATION_MAIN_STATUS = new Set([
  'POST_TERMINATION_THIS_TIME_MANAGING',
  'RESTORED_ENFORCEMENT',
  'POST_TERMINATED_EXECUTION',
])

const PRIMARY_ROLE_CODES = new Set<CaseRoleCode>(['CLIENT', 'APPLICANT_EXECUTION'])
const OPPOSITE_ROLE_CODES = new Set<CaseRoleCode>(['RESPONDENT', 'PERSON_SUBJECT_TO_EXECUTION'])

function upperText(value: unknown): string {
  return String(value || '').trim().toUpperCase()
}

function parseObjectLike(value: unknown): Record<string, any> {
  if (!value) return {}
  if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch {
      return {}
    }
  }
  return {}
}

function pickText(...values: unknown[]): string {
  for (const value of values) {
    if (value === null || value === undefined) continue
    const text = String(value).trim()
    if (text) return text
  }
  return ''
}

function uniqTexts(values: Array<unknown>): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const value of values) {
    const text = String(value || '').trim()
    if (!text || seen.has(text)) continue
    seen.add(text)
    result.push(text)
  }
  return result
}

function joinNames(values: Array<unknown>): string {
  return uniqTexts(values).join('、')
}

function normalizeSummaryValue(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) {
    return joinNames(value
      .map((item) => normalizeSummaryValue(item))
      .filter(Boolean))
  }
  if (typeof value === 'object') {
    const record = value as Record<string, any>
    const keys = ['label', 'name', 'title', 'text', 'value', 'summary', 'note', 'remark', 'displayName', 'plainText', 'description']
    for (const key of keys) {
      const text = normalizeSummaryValue(record[key])
      if (text) return text
    }
    return ''
  }
  const text = String(value).trim()
  return text === '[object Object]' ? '' : text
}

function pickSummaryText(...values: unknown[]): string {
  for (const value of values) {
    const text = normalizeSummaryValue(value)
    if (text) return text
  }
  return ''
}

function pendingText(...values: unknown[]): string {
  return dash(pickSummaryText(...values), '待补充')
}

function dash(value: unknown, fallback = '—'): string {
  const text = String(value || '').trim()
  return text || fallback
}

function normalizeText(value: unknown): string {
  return String(value || '').trim()
}

function formatDate(value: unknown): string {
  const text = String(value || '').trim()
  if (!text) return '—'
  const matched = text.match(/(\d{4})[-/](\d{2})[-/](\d{2})/)
  if (matched) return `${matched[1]}-${matched[2]}-${matched[3]}`
  return text.slice(0, 10)
}

function formatMoney(value: unknown): string {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return '—'
  return numeric.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

function humanizeCodeLabel(value: unknown): string {
  const raw = String(value || '').trim()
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

function meaningfulText(value: unknown): string {
  const text = String(value || '').trim()
  if (!text || text === '—' || text === '待补充') return ''
  return text
}

function resolveExecutionProgressLabel(value: unknown): string {
  const code = upperText(value)
  return EXECUTION_PROGRESS_STATUS_LABELS[code] || ''
}

function resolveExecutionCloseTypeLabel(value: unknown): string {
  const code = upperText(value)
  return EXECUTION_CLOSE_TYPE_LABELS[code] || ''
}

function resolveTerminationReasonLabel(value: unknown): string {
  const code = upperText(value)
  return TERMINATION_REASON_LABELS[code] || ''
}

function resolveLawyerEntryStageLabel(value: unknown): string {
  const code = upperText(value)
  return LAWYER_ENTRY_STAGE_LABELS[code] || ''
}

function resolveCloseTypeLabel(value: unknown): string {
  const code = upperText(value)
  return LEGACY_CLOSE_TYPE_LABELS[code] || EXECUTION_CLOSE_TYPE_LABELS[code] || humanizeCodeLabel(value)
}

function proceedingStatusLabel(status: unknown): string {
  const normalized = upperText(status)
  if (normalized === 'ACTIVE') return '进行中'
  if (normalized === 'SUSPENDED') return '中止'
  if (normalized === 'CLOSED') return '已结案'
  return dash(status)
}

function proceedingCategoryLabel(proceeding: Proceeding | null): string {
  if (!proceeding) return '未建程序分支'
  const l1 = upperText(proceeding.procedureCategoryL1)
  const l2 = upperText(proceeding.procedureCategoryL2)
  const l1Label = PROCEEDING_L1_LABELS[l1] || dash(proceeding.procedureCategoryL1)
  const l2Label = PROCEEDING_L2_LABELS[l2] || ''
  return l2Label ? `${l1Label} / ${l2Label}` : l1Label
}

function branchLabel(kind: BaseBranchKind): string {
  if (kind === 'nonlit') return '非诉'
  if (kind === 'litigation') return '审判'
  if (kind === 'arbitration') return '仲裁'
  return '执行'
}

function workspaceLabel(kind: WorkspaceKind): string {
  if (kind === 'termination') return '终本续管'
  if (kind === 'archived') return '归档信息'
  return `${branchLabel(kind)}工作区`
}

function futureViewLabel(value?: FutureViewKind): string {
  if (!value) return '当前主分支默认 view'
  return FUTURE_VIEW_LABELS[value] || value
}

function getBranchActionTemplate(key: BranchTemplateKey | ''): BranchActionTemplate | null {
  return BRANCH_ACTION_TEMPLATES.find((item) => item.key === key) || null
}

function proceedingL2Label(value: unknown): string {
  const code = upperText(value)
  return PROCEEDING_L2_LABELS[code] || PRE_PROCEDURE_TYPE_LABELS[code] || ''
}

function extractDisputeSummaryFromCaseName(value: unknown): string {
  const text = String(value || '').trim()
  if (!text) return ''
  const matched = text.match(/([\u4e00-\u9fa5A-Za-z0-9]+?(纠纷|争议))/)
  return matched?.[1] || ''
}

function isCodeLikeText(value: unknown): boolean {
  const text = String(value || '').trim()
  return /^[A-Z0-9_]+$/.test(text) && text.includes('_')
}

function mapProceedingToBaseKind(proceeding: Proceeding | null, fallbackKind: BaseBranchKind): BaseBranchKind {
  if (!proceeding) return fallbackKind
  const l1 = upperText(proceeding.procedureCategoryL1)
  const l2 = upperText(proceeding.procedureCategoryL2)
  const title = `${proceeding.title || ''} ${proceeding.proceedingNo || ''}`
  const stageCode = upperText(proceeding.stageCode)

  if (l1.includes('ARBITRATION') || l2.includes('ARBITRATION')) return 'arbitration'
  if (l1.includes('NON_LITIGATION')) return 'nonlit'
  if (l1.includes('LITIGATION') || l2.includes('LITIGATION')) return 'litigation'
  if (/(EXEC|ENFORCEMENT)/.test(l2) || /(EXEC|ENFORCEMENT)/.test(stageCode) || /执行/.test(title)) {
    return 'execution'
  }
  return fallbackKind
}

function matchesCurrentCaseUser(candidateIds: unknown[], candidateNames: unknown[] = []): boolean {
  const currentUserId = normalizeText(auth.userId)
  if (currentUserId && candidateIds.map(item => normalizeText(item)).includes(currentUserId)) return true
  const currentDisplayName = normalizeText(auth.displayName)
  return !!currentDisplayName && candidateNames.map(item => normalizeText(item)).includes(currentDisplayName)
}

async function fetchProceedings() {
  proceedingsLoading.value = true
  proceedingsError.value = ''
  try {
    proceedings.value = await proceedingApi.list(props.caseId)
  } catch (error) {
    proceedings.value = []
    proceedingsError.value = extractApiError(error).message || '程序分支加载失败'
  } finally {
    proceedingsLoading.value = false
  }
}

async function fetchSubjects() {
  try {
    subjects.value = await caseSubjectApi.list(props.caseId)
  } catch {
    subjects.value = []
  }
}

watch(
  () => props.caseId,
  () => {
    proceedings.value = []
    subjects.value = []
    fetchProceedings()
    fetchSubjects()
  },
  { immediate: true },
)

const stageData = computed(() => parseObjectLike(props.detail?.stageData))
const amountSummary = computed(() => resolveCaseAmountSummary(props.detail))
const lawyerNames = computed(() => resolveCaseListLawyerNames({
  stageData: props.detail?.stageData,
  managerLawyer: props.detail?.managerLawyer,
  supervisingLawyerName: (props.detail as any)?.supervisingLawyerName,
  leadLawyerName: (props.detail as any)?.leadLawyerName,
  sourceLawyerName: (props.detail as any)?.sourceLawyerName,
}))

const primaryProceeding = computed(() => proceedings.value.find((item) => item.isPrimary) || null)

const fallbackBaseBranch = computed<BaseBranchKind>(() => {
  const domain = inferCaseBusinessDomain({
    caseCategory: props.detail?.caseCategory,
    caseType: props.detail?.caseType,
    mainStatusCode: props.detail?.mainStatusCode,
    stageCode: props.detail?.stageCode,
  })
  if (domain === 'litigation') return 'litigation'
  if (domain === 'arbitration') return 'arbitration'
  if (domain === 'nonlit') return 'nonlit'

  const hasExecutionSignals = Boolean(
    props.detail?.executionBasisNo
    || props.detail?.creditorDocType
    || props.detail?.executionProgressStatusCode
    || props.detail?.executionCloseTypeCode
    || props.detail?.terminationReasonCode
    || props.detail?.isRecoverable
    || /(EXEC|ENFORCEMENT)/.test(upperText(props.detail?.mainStatusCode))
    || /(EXEC|ENFORCEMENT)/.test(upperText(props.detail?.stageCode)),
  )

  return hasExecutionSignals ? 'execution' : 'nonlit'
})

const currentHandlingStatus = computed(() => toCaseHandlingStatus(
  props.detail?.stageCode || '',
  props.detail?.status,
  props.detail?.mainStatusCode,
  props.detail?.lifecycleStatus,
  props.detail?.handlingStatus || undefined,
))

const currentHandlingStatusLabel = computed(() => props.detail?.handlingStatusLabel || getCaseHandlingStatusLabel(
  props.detail?.stageCode || '',
  props.detail?.status,
  props.detail?.mainStatusCode,
  props.detail?.lifecycleStatus,
  props.detail?.handlingStatus || undefined,
))

const isArchivedWorkspace = computed(() => currentHandlingStatus.value === 'ARCHIVED')

const isTerminationWorkspace = computed(() => {
  const baseKind = primaryProceeding.value
    ? mapProceedingToBaseKind(primaryProceeding.value, fallbackBaseBranch.value)
    : fallbackBaseBranch.value
  if (baseKind !== 'execution') return false

  const mainStatusCode = upperText(props.detail?.mainStatusCode)
  const closeType = upperText((props.detail as any)?.executionCloseTypeCode || props.detail?.closeType)
  return TERMINATION_MAIN_STATUS.has(mainStatusCode)
    || Boolean(props.detail?.terminationReasonCode)
    || Boolean(props.detail?.isRecoverable)
    || /TERMIN|终/.test(closeType)
})

const actualBranchContext = computed(() => {
  const source = primaryProceeding.value ? 'primary_proceeding' : 'semantics_fallback'
  const baseKind = primaryProceeding.value
    ? mapProceedingToBaseKind(primaryProceeding.value, fallbackBaseBranch.value)
    : fallbackBaseBranch.value

  let kind: WorkspaceKind = baseKind
  if (isArchivedWorkspace.value) {
    kind = 'archived'
  } else if (isTerminationWorkspace.value) {
    kind = 'termination'
  }

  return {
    source,
    baseKind,
    kind,
    proceeding: primaryProceeding.value,
    currentProcedureLabel: primaryProceeding.value?.title
      || primaryProceeding.value?.proceedingNo
      || proceedingCategoryLabel(primaryProceeding.value)
      || branchLabel(baseKind),
    currentStatusLabel: pickText(
      kind === 'termination' || kind === 'archived' ? '' : resolveCurrentProcedureDisplayLabel(props.detail),
      getMainStatusLabel(props.detail?.mainStatusCode),
      currentHandlingStatusLabel.value,
      props.detail?.stageCode,
    ),
  }
})

const selectedBranchTemplate = computed(() => getBranchActionTemplate(selectedBranchTemplateKey.value))
const previewDraftTemplate = computed(() => previewDraft.value
  ? getBranchActionTemplate(previewDraft.value.templateKey)
  : null)

const previewBranchContext = computed(() => {
  const draft = previewDraft.value
  if (!draft || !draft.promoteToPrimary) return null
  return {
    source: 'ui_preview',
    baseKind: draft.targetKind,
    kind: draft.targetKind as WorkspaceKind,
    proceeding: null,
    currentProcedureLabel: `${branchLabel(draft.targetKind)}分支预览`,
    currentStatusLabel: '未正式保存',
  }
})

const currentBranchContext = computed(() => previewBranchContext.value || actualBranchContext.value)
const isPreviewWorkspace = computed(() => currentBranchContext.value.source === 'ui_preview')

const actionableWorkspaceKind = computed<ActionSourceKind | ''>(() => {
  if (actualBranchContext.value.kind === 'archived') return ''
  if (actualBranchContext.value.kind === 'termination') return 'termination'
  return actualBranchContext.value.kind
})

const isPlatformAdminRole = computed(() => upperText(auth.roleCode) === 'PLATFORM_ADMIN')
const stageAssignment = computed(() => parseObjectLike(stageData.value.assignment))

const isCaseManagerPreviewUser = computed(() => matchesCurrentCaseUser(
  [
    props.detail?.managerLawyerId,
    stageAssignment.value.supervisingLawyerId,
    stageData.value.supervisingLawyerId,
  ],
  [
    props.detail?.managerLawyer,
    lawyerNames.value.supervisingLawyer,
    (props.detail as any)?.supervisingLawyerName,
  ],
))

const isLeadLawyerPreviewUser = computed(() => matchesCurrentCaseUser(
  [
    (props.detail as any)?.leadLawyerId,
    stageAssignment.value.leadLawyerId,
    stageData.value.leadLawyerId,
  ],
  [
    lawyerNames.value.leadLawyer,
    stageAssignment.value.leadLawyerName,
    (props.detail as any)?.leadLawyerName,
  ],
))

const canSeeBranchPrototypeActions = computed(() => {
  if (auth.isSystemAdmin || isPlatformAdminRole.value) return false
  if (auth.isClientViewer || auth.isFinance || auth.canViewAllBusinessCases) return false
  if (auth.isBusinessLead) return true
  if (isCaseManagerPreviewUser.value) return true
  if (isLeadLawyerPreviewUser.value) return true
  return false
})

const workspaceQuickActions = computed(() => {
  if (!canSeeBranchPrototypeActions.value || previewDraft.value) return []
  const sourceKind = actionableWorkspaceKind.value
  if (!sourceKind) return []
  return BRANCH_ACTION_TEMPLATES.filter((item) => item.sourceKind === sourceKind && item.launched)
})

const availableTimelineTemplates = computed(() => {
  if (!canSeeBranchPrototypeActions.value || previewDraft.value) return []
  const sourceKind = actionableWorkspaceKind.value
  if (!sourceKind || sourceKind === 'execution' || sourceKind === 'termination') return []
  return BRANCH_ACTION_TEMPLATES.filter((item) => item.launched && item.sourceKind === sourceKind)
})

const showTimelinePrototypeEntry = computed(() => availableTimelineTemplates.value.length > 0)

const previewTimelineItem = computed(() => {
  const draft = previewDraft.value
  if (!draft) return null
  return {
    id: `preview-${draft.templateKey}`,
    title: `${branchLabel(draft.targetKind)}分支预览`,
    branchKind: branchLabel(draft.targetKind),
    category: `${branchLabel(draft.sourceKind)}转${branchLabel(draft.targetKind)} · 未正式保存`,
    status: draft.promoteToPrimary ? '预览为主程序' : '预览为历史分支',
    filedAt: '本页预览',
    updatedAt: formatDate(draft.createdAt),
    closedAt: '—',
    isPrimary: draft.promoteToPrimary,
    isCurrent: draft.promoteToPrimary,
    isPreview: true,
  }
})

const previewWorkspaceFacts = computed<WorkspaceFact[]>(() => {
  const draft = previewDraft.value
  const template = previewDraftTemplate.value
  if (!draft || !template) return []
  return [
    { label: '来源分支', value: `${branchLabel(draft.sourceKind)}工作区` },
    { label: '目标分支', value: `${branchLabel(draft.targetKind)}工作区` },
    { label: '当前模式', value: '本页预览，未正式保存' },
    { label: '主分支切换', value: draft.promoteToPrimary ? '已预览为当前主分支' : '仅追加历史预览卡' },
    {
      label: '默认列表归属',
      value: draft.promoteToPrimary && template.futureView
        ? `正式保存后默认进入${futureViewLabel(template.futureView)}`
        : '正式保存前不改变当前列表归属',
    },
    { label: '历史分支处理', value: '原分支会保留为历史，不会被覆盖' },
  ]
})

const previewWorkspaceModules = computed<WorkspaceModule[]>(() => {
  const draft = previewDraft.value
  const template = previewDraftTemplate.value
  if (!draft || !template) return []
  return [
    {
      title: '原分支保留',
      note: `原${branchLabel(draft.sourceKind)}分支仍保留在程序分支时间线里，正式保存后也不会被覆盖。`,
    },
    {
      title: '当前工作区切换',
      note: draft.promoteToPrimary
        ? `当前页面已临时切换到${branchLabel(draft.targetKind)}工作区；刷新页面后会恢复真实数据。`
        : '本次只在时间线追加预览卡，当前工作区继续保持原主分支。',
    },
    {
      title: '未来列表归属',
      note: template.futureView
        ? `正式保存后，若仍设为主分支，案件默认会归入${futureViewLabel(template.futureView)}。`
        : '正式保存前不改变当前列表和导出归属。',
    },
    {
      title: '后续补录信息',
      note: '案号、受理机构、执行依据等明细不在本轮弹窗录入；正式保存只创建程序分支，后续版本再补正式表单。',
    },
  ]
})

const previewBannerText = computed(() => {
  const draft = previewDraft.value
  if (!draft) return ''
  return draft.promoteToPrimary
    ? `当前页面已临时切换到${branchLabel(draft.targetKind)}工作区；刷新页面后会恢复真实数据。`
    : '当前仅在时间线追加未正式保存的预览分支卡；刷新页面后会恢复真实数据。'
})

const previewVisibilityNote = computed(() => previewPromoteToPrimary.value
  ? '如果设为主分支，当前工作区会临时切换；未来正式保存后，默认列表也会按目标分支重算。'
  : '如果不设为主分支，本次只在时间线追加预览卡，当前工作区和默认列表都保持不变。')

const branchDialogTitle = computed(() => {
  if (branchDialogMode.value === 'select') return '选择新增程序分支模板'
  return selectedBranchTemplate.value?.label || '新增程序分支'
})

const branchDialogDescription = computed(() => {
  if (branchDialogMode.value === 'select') {
    return `当前主分支为${workspaceLabel(actualBranchContext.value.baseKind)}，请选择要追加的后续程序模板。`
  }
  if (!selectedBranchTemplate.value) return ''
  return selectedBranchTemplate.value.launched
    ? '这一步只生成本页预览，不会覆盖原分支，也不会立即保存。'
    : '第一期只展示说明态，不生成预览分支。'
})

const isExecutionWorkspace = computed(() => currentBranchContext.value.kind === 'execution')

const showExecutionWorkbench = computed(() => isExecutionWorkspace.value
  && currentBranchContext.value.source !== 'ui_preview')

const primaryPartyName = computed(() => {
  const grouped = joinNames(subjects.value
    .filter((item) => PRIMARY_ROLE_CODES.has(item.caseRoleCode))
    .map((item) => item.subjectName))
  return dash(pickText(grouped, stageData.value.clientInfo?.clientName, props.detail?.clientName))
})

const oppositePartyName = computed(() => {
  const grouped = joinNames(subjects.value
    .filter((item) => OPPOSITE_ROLE_CODES.has(item.caseRoleCode))
    .map((item) => item.subjectName))
  return dash(pickText(
    grouped,
    (props.detail as any)?.respondentName,
    stageData.value.respondentName,
    stageData.value.oppositePartyName,
    stageData.value.oppositeName,
    stageData.value.debtorName,
  ))
})

const managerLawyerName = computed(() => dash(pickText(
  lawyerNames.value.supervisingLawyer,
  props.detail?.managerLawyer,
)))

const leadLawyerName = computed(() => dash(pickText(
  lawyerNames.value.leadLawyer,
  stageData.value.assignment?.leadLawyerName,
)))

const sourceLawyerName = computed(() => dash(pickText(
  props.detail?.caseDeveloper,
  lawyerNames.value.sourceLawyer,
)))

const amountLabel = computed(() => resolveCaseAmountLabel({
  stageData: props.detail?.stageData,
  caseCategory: props.detail?.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))

const totalAmountDisplay = computed(() => {
  const total = amountSummary.value.executionTotalAmount ?? amountSummary.value.principalAmount
  return formatMoney(total)
})

const currentSourceLabel = computed(() => {
  if (currentBranchContext.value.source === 'ui_preview') return '本页预览'
  return currentBranchContext.value.source === 'primary_proceeding'
    ? '由程序分支决定'
    : '按案件信息补足'
})

const showDebugSemanticHint = computed(() => import.meta.env.DEV)

const summaryRiskLabel = computed(() => dash(RISK_LABELS[upperText(props.detail?.riskLevel)] || props.detail?.riskLevel))

const summaryLawyerLabel = computed(() => {
  const names = uniqTexts([
    meaningfulText(managerLawyerName.value),
    meaningfulText(leadLawyerName.value),
  ])
  return names.length ? names.join(' / ') : dash('')
})

const summaryProcedureLabel = computed(() => {
  const currentLabel = String(currentBranchContext.value.currentProcedureLabel || '').trim()
  if (currentLabel && currentLabel !== '未建程序分支') return currentLabel
  if (currentBranchContext.value.kind === 'termination') return '终本续管'
  if (currentBranchContext.value.kind === 'archived') return '归档信息'
  return branchLabel(currentBranchContext.value.baseKind)
})

const summaryPrimaryLine = computed(() => uniqTexts([
  `案件编号 ${dash(props.detail?.caseNo)}`,
  `当前程序 ${summaryProcedureLabel.value}`,
  `办理状态 ${dash(currentHandlingStatusLabel.value)}`,
  `风险等级 ${summaryRiskLabel.value}`,
  `${amountLabel.value} ${totalAmountDisplay.value}`,
]))

const summarySecondaryLine = computed(() => uniqTexts([
  meaningfulText(primaryPartyName.value) ? `委托人 ${primaryPartyName.value}` : '',
  meaningfulText(oppositePartyName.value) ? `相对方 ${oppositePartyName.value}` : '',
  meaningfulText(summaryLawyerLabel.value) ? `主管 / 主办律师 ${summaryLawyerLabel.value}` : '',
]))

const caseHeaderBadges = computed(() => {
  const items = [
    { label: `当前阶段 ${summaryProcedureLabel.value}`, accent: true },
    meaningfulText(currentHandlingStatusLabel.value)
      ? { label: `办理状态 ${dash(currentHandlingStatusLabel.value)}` }
      : null,
    { label: `风险 ${summaryRiskLabel.value}` },
  ]
  return items.filter((item): item is { label: string; accent?: boolean } => Boolean(item && meaningfulText(item.label)))
})

const casePartySummary = computed(() => {
  const items = uniqTexts([
    meaningfulText(primaryPartyName.value) ? `委托人 ${primaryPartyName.value}` : '',
    meaningfulText(oppositePartyName.value) ? `相对方 ${oppositePartyName.value}` : '',
  ])
  return items.length ? items.join(' · ') : dash('')
})

const caseHeaderFacts = computed(() => [
  { label: '案件编号', value: dash(props.detail?.caseNo) },
  { label: amountLabel.value, value: totalAmountDisplay.value },
  { label: '主要当事人', value: casePartySummary.value },
  { label: '负责律师', value: summaryLawyerLabel.value },
])

const workspaceTitle = computed(() => workspaceLabel(currentBranchContext.value.kind))

const workspaceLeadText = computed(() => {
  if (currentBranchContext.value.kind === 'execution') {
    return '直接进入执行推进、财产线索、任务协同和案件基础信息。'
  }
  if (currentBranchContext.value.kind === 'termination') {
    return '继续围绕终本续管、恢复执行条件和执行主线上下文办理。'
  }
  if (currentBranchContext.value.kind === 'archived') {
    return '查看归档状态，同时保留最后一个实质程序的历史工作区。'
  }
  return workspaceDescription.value
})

const timelineLeadText = computed(() => isExecutionWorkspace.value
  ? '先确认当前执行分支与历史链路，再进入下方业务模块。'
  : '程序推进只负责阶段链路和上下文，详细数据继续在下方业务模块中展示。')

const workspaceHeaderPills = computed(() => {
  if (currentBranchContext.value.source === 'ui_preview') {
    return ['本页预览']
  }
  if (currentBranchContext.value.kind === 'termination') {
    return uniqTexts([
      meaningfulText(terminationStatusText.value) ? `当前状态：${terminationStatusText.value}` : '',
      `程序口径：${branchLabel(currentBranchContext.value.baseKind)}`,
    ])
  }
  if (currentBranchContext.value.kind === 'archived') {
    return uniqTexts([
      meaningfulText(archivePlatformStatusText.value) ? `归档状态：${archivePlatformStatusText.value}` : '',
      `最后实质程序：${branchLabel(currentBranchContext.value.baseKind)}`,
    ])
  }
  return []
})

const latestProgressText = computed(() => pickSummaryText(
  resolveCaseLatestProgressText({ stageData: props.detail?.stageData }),
  currentBranchContext.value.proceeding?.extraData?.latestProgress,
  currentBranchContext.value.proceeding?.extraData?.latestNote,
  currentBranchContext.value.proceeding?.extraData?.summary,
))

const preProcedureTypeLabel = computed(() => proceedingL2Label(props.detail?.preProcedureTypeCode || props.detail?.procedureCategoryL2))

const proceedingNoText = computed(() => pickSummaryText(
  currentBranchContext.value.proceeding?.proceedingNo,
  stageData.value.trialCaseNo,
  stageData.value.litigationCaseNo,
  stageData.value.arbitrationCaseNo,
  props.detail?.relatedCaseNo,
))

const litigationInstitutionText = computed(() => pickSummaryText(
  currentBranchContext.value.proceeding?.filingCourt,
  stageData.value.trialCourt,
  stageData.value.trialCourtName,
  stageData.value.courtName,
  props.detail?.filingCourt,
))

const arbitrationInstitutionText = computed(() => pickSummaryText(
  currentBranchContext.value.proceeding?.filingCourt,
  stageData.value.arbitrationInstitution,
  stageData.value.arbitrationInstitutionName,
  props.detail?.filingCourt,
))

const disputeSummaryText = computed(() => {
  const direct = pickSummaryText(
    currentBranchContext.value.proceeding?.causeOfAction,
    props.detail?.causeOfAction,
    stageData.value.disputeSummary,
    stageData.value.requestSummary,
    props.detail?.specialGoals,
  )
  if (!direct) return extractDisputeSummaryFromCaseName(props.detail?.caseName)
  if (isCodeLikeText(direct)) {
    return pickSummaryText(
      extractDisputeSummaryFromCaseName(props.detail?.caseName),
      stageData.value.disputeSummaryText,
      stageData.value.causeRemark,
      direct,
    )
  }
  return direct
})

const branchSignalLabels = computed(() => {
  const labels: string[] = []
  const adviceText = pickSummaryText(
    stageData.value.nextProcedureAdvice,
    stageData.value.transferSuggestion,
    stageData.value.transferAdvice,
    stageData.value.nextStepAdvice,
    stageData.value.nextActionSuggestion,
  )
  const signalText = `${adviceText} ${props.detail?.specialGoals || ''}`

  for (const item of proceedings.value) {
    if (primaryProceeding.value && item.id === primaryProceeding.value.id) continue
    const kind = mapProceedingToBaseKind(item, fallbackBaseBranch.value)
    if (kind === 'litigation' || kind === 'arbitration' || kind === 'execution') {
      labels.push(branchLabel(kind))
    }
  }

  if (/(诉讼|审判|起诉|一审|二审|再审)/.test(signalText)) labels.push('审判')
  if (/仲裁/.test(signalText)) labels.push('仲裁')
  if (
    props.detail?.executionBasisNo
    || props.detail?.creditorDocType
    || props.detail?.triggerDocNo
    || props.detail?.triggerDocType
    || /(执行|强制)/.test(signalText)
  ) {
    labels.push('执行')
  }

  return uniqTexts(labels)
})

const nonlitSignalSummary = computed(() => branchSignalLabels.value.length
  ? `已出现${branchSignalLabels.value.join('、')}线索`
  : '')

const trialExecutionHint = computed(() => pickSummaryText(
  stageData.value.executionBasisStatus,
  stageData.value.enforcementReadiness,
  props.detail?.executionBasisNo ? `已形成执行依据：${props.detail.executionBasisNo}` : '',
  branchSignalLabels.value.includes('执行') ? '已出现转执行线索' : '',
  currentBranchContext.value.proceeding?.status === 'CLOSED' ? '审判程序已结束，待补是否生效 / 是否转执行' : '',
))

const trialPreservationHint = computed(() => pickSummaryText(
  stageData.value.preservationStatus,
  stageData.value.propertyPreservationStatus,
  stageData.value.preservationSummary,
  stageData.value.propertyPreservationSummary,
  props.detail?.triggerDocNo ? `已有触发文书：${props.detail.triggerDocNo}` : '',
))

const trialRequestText = computed(() => pendingText(
  stageData.value.requestSummary,
  stageData.value.claimSummary,
  stageData.value.lawsuitRequestSummary,
  stageData.value.claimsSummary,
  stageData.value.prayerSummary,
  '预留请求事项、举证重点和抗辩摘要。',
))

const trialHearingText = computed(() => pendingText(
  stageData.value.hearingSummary,
  stageData.value.hearingSchedule,
  stageData.value.hearingPlan,
  stageData.value.trialSchedule,
  stageData.value.judgeInfo,
  '预留开庭排期、举证期限和法官信息。',
))

const trialOutcomeText = computed(() => pendingText(
  stageData.value.judgmentSummary,
  stageData.value.trialOutcome,
  stageData.value.decisionResult,
  stageData.value.mediationResult,
  stageData.value.appealStatus,
  '预留判决、调解、生效和上诉状态。',
))

const nonlitCurrentStatusText = computed(() => pendingText(
  currentBranchContext.value.proceeding ? proceedingStatusLabel(currentBranchContext.value.proceeding.status) : '',
  currentBranchContext.value.currentStatusLabel,
))

const nonlitTransferAdviceText = computed(() => pendingText(
  stageData.value.nextProcedureAdvice,
  stageData.value.transferSuggestion,
  stageData.value.transferAdvice,
  stageData.value.nextStepAdvice,
  nonlitSignalSummary.value,
))

const nonlitDebtNegotiationText = computed(() => pendingText(
  stageData.value.debtConfirmationSummary,
  stageData.value.claimConfirmationSummary,
  stageData.value.evidenceSummary,
  stageData.value.negotiationSummary,
  stageData.value.settlementSummary,
  '预留非诉债权确认、证据整理和谈判结论。',
))

const nonlitAssetInvestigationText = computed(() => pendingText(
  stageData.value.assetInvestigationSummary,
  stageData.value.propertyInvestigationSummary,
  stageData.value.assetClueSummary,
  props.detail?.assetClueCount ? `当前案件已记录 ${props.detail.assetClueCount} 条财产线索` : '',
  '预留财产调查、资产摸排和线索判断。',
))

const nonlitNotarizationText = computed(() => pendingText(
  stageData.value.notarizationPreparation,
  stageData.value.notaryPreparation,
  stageData.value.notarizedDebtPreparation,
  stageData.value.compulsoryNotarizationPreparation,
  '预留赋强公证准备与材料齐套情况。',
))

const nonlitServiceOutcomeText = computed(() => pendingText(
  stageData.value.serviceOutcome,
  stageData.value.serviceResult,
  stageData.value.specialServiceOutcome,
  stageData.value.deliverableSummary,
  '预留专项服务成果、交付物和阶段结论。',
))

const arbitrationOutcomeHint = computed(() => pickSummaryText(
  stageData.value.awardStatus,
  stageData.value.mediationStatus,
  stageData.value.awardOrMediationSummary,
  currentBranchContext.value.proceeding?.status === 'CLOSED' ? '仲裁程序已结束，待补裁决或调解结果' : '',
))

const arbitrationAgreementText = computed(() => pendingText(
  stageData.value.arbitrationAgreement,
  stageData.value.arbitrationClause,
  stageData.value.arbitrationBasis,
  stageData.value.arbitrationRule,
  stageData.value.arbitrationRules,
  '预留仲裁依据、机构与适用规则。',
))

const arbitrationHearingArrangementText = computed(() => pendingText(
  stageData.value.hearingSummary,
  stageData.value.hearingSchedule,
  stageData.value.hearingPlan,
  stageData.value.writtenHearingSummary,
  stageData.value.writtenProcedureSummary,
  '预留组庭、听证及书面审理安排。',
))

const arbitrationSettlementText = computed(() => pendingText(
  stageData.value.mediationSummary,
  stageData.value.settlementSummary,
  stageData.value.settlementPlan,
  stageData.value.mediationStatus,
  stageData.value.mediationResult,
  '预留调解进程、和解方案与结果。',
))

const arbitrationOutcomeText = computed(() => pendingText(
  stageData.value.awardOrMediationSummary,
  stageData.value.awardSummary,
  stageData.value.awardStatus,
  stageData.value.mediationResult,
  '预留裁决、生效和执行可转化情况。',
))

const arbitrationExecutabilityHint = computed(() => pickSummaryText(
  stageData.value.enforcementReadiness,
  stageData.value.executionBasisStatus,
  props.detail?.executionBasisNo ? `已具备执行衔接依据：${props.detail.executionBasisNo}` : '',
  branchSignalLabels.value.includes('执行') ? '已出现转执行线索' : '',
))

const terminationStatusText = computed(() => pickSummaryText(
  upperText(props.detail?.mainStatusCode) === 'RESTORED_ENFORCEMENT' ? '已进入恢复执行' : '',
  upperText(props.detail?.mainStatusCode) === 'POST_TERMINATION_THIS_TIME_MANAGING' ? '终本续管中' : '',
  upperText(props.detail?.mainStatusCode) === 'POST_TERMINATED_EXECUTION' ? '终结本次执行' : '',
  resolveExecutionCloseTypeLabel(props.detail?.executionCloseTypeCode),
  resolveCloseTypeLabel(props.detail?.closeType),
  currentBranchContext.value.currentStatusLabel,
))

const terminationDateText = computed(() => pendingText(
  stageData.value.terminationDate,
  stageData.value.closeDate,
  currentBranchContext.value.proceeding?.closedAt ? formatDate(currentBranchContext.value.proceeding.closedAt) : '',
))

const terminationReasonText = computed(() => pendingText(
  resolveTerminationReasonLabel(props.detail?.terminationReasonCode),
  stageData.value.terminationReason,
  stageData.value.terminationReasonText,
  resolveExecutionCloseTypeLabel(props.detail?.executionCloseTypeCode),
  resolveCloseTypeLabel(props.detail?.closeType),
))

const terminationUnexecutedAmountText = computed(() => pendingText(
  stageData.value.unexecutedAmount != null ? formatMoney(stageData.value.unexecutedAmount) : '',
  stageData.value.remainingAmount != null ? formatMoney(stageData.value.remainingAmount) : '',
  stageData.value.remainingExecutionAmount != null ? formatMoney(stageData.value.remainingExecutionAmount) : '',
  stageData.value.residualAmount != null ? formatMoney(stageData.value.residualAmount) : '',
))

const terminationResumeText = computed(() => pendingText(
  upperText(props.detail?.mainStatusCode) === 'RESTORED_ENFORCEMENT' ? '已进入恢复执行' : '',
  props.detail?.isRecoverable ? '已标记具备恢复执行条件' : '',
  stageData.value.resumeStatus,
  stageData.value.resumeCondition,
  stageData.value.resumePreparation,
  stageData.value.resumePlan,
  stageData.value.recoveryPlan,
))

const terminationAssetClueText = computed(() => pendingText(
  Array.isArray(stageData.value.newAssets) && stageData.value.newAssets.length
    ? `已记录 ${stageData.value.newAssets.length} 条新增财产线索`
    : '',
  Array.isArray(stageData.value.newAssetClues) && stageData.value.newAssetClues.length
    ? `已记录 ${stageData.value.newAssetClues.length} 条新增财产线索`
    : '',
  stageData.value.newAssetClueSummary,
  stageData.value.newPropertyClueSummary,
  props.detail?.assetClueCount
    ? `当前案件已有 ${props.detail.assetClueCount} 条财产线索，是否为终本后新增待补充`
    : '',
))

const terminationFollowUpText = computed(() => pendingText(
  latestProgressText.value,
  stageData.value.followUpSummary,
  stageData.value.followUpNote,
  stageData.value.followUpPlan,
  stageData.value.recoveryPlan,
))

const terminationExecutionStageText = computed(() => pendingText(
  upperText(props.detail?.mainStatusCode) === 'RESTORED_ENFORCEMENT' ? '恢复执行中' : '',
  resolveExecutionProgressLabel(props.detail?.executionProgressStatusCode),
  resolveLawyerEntryStageLabel(props.detail?.lawyerEntryStageCode),
  stageData.value.resumeStage,
  stageData.value.followUpStage,
))

const archivePlatformStatusText = computed(() => pendingText(
  currentHandlingStatusLabel.value,
  stageData.value.platformArchiveStatus,
))

const archivePlatformReasonText = computed(() => pendingText(
  stageData.value.platformArchiveReason,
  stageData.value.archiveReason,
  stageData.value.archiveNote,
  stageData.value.closeReason,
  resolveCloseTypeLabel(props.detail?.closeType),
))

const archiveProcedureStatusText = computed(() => pendingText(
  currentBranchContext.value.proceeding?.status === 'CLOSED'
    ? `${branchLabel(currentBranchContext.value.baseKind)}程序已结案`
    : '',
  stageData.value.procedureClosureStatus,
  stageData.value.courtClosureStatus,
  stageData.value.arbitrationClosureStatus,
  stageData.value.executionClosureStatus,
  getMainStatusLabel(props.detail?.mainStatusCode),
  resolveExecutionCloseTypeLabel(props.detail?.executionCloseTypeCode),
  resolveCloseTypeLabel(props.detail?.closeType),
))

const archiveDossierStatusText = computed(() => pendingText(
  stageData.value.dossierArchiveStatus,
  stageData.value.fileArchiveStatus,
  stageData.value.documentArchiveStatus,
  stageData.value.archiveSnapshotStatus,
  stageData.value.archiveSnapshotState,
  stageData.value.archiveStatus,
))

const archiveDetailModeText = computed(() => pendingText(
  stageData.value.archiveReadonly ? '归档后只读' : '',
  stageData.value.detailReadonly ? '详情只读' : '',
  stageData.value.readOnly ? '详情只读' : '',
))

const archiveHistoryAccessText = computed(() => '仍可查看历史程序分支和材料')

const timelineHighlights = computed(() => {
  const items = [props.detail?.updatedAt ? `最后更新 ${formatDate(props.detail.updatedAt)}` : '']

  if (previewDraft.value) {
    items.unshift(
      previewDraft.value.promoteToPrimary
        ? `当前预览：已临时切换为${branchLabel(previewDraft.value.targetKind)}工作区`
        : `当前预览：已追加${branchLabel(previewDraft.value.targetKind)}历史分支卡`,
      '本页预览，刷新后恢复真实数据',
    )
  }

  if (currentBranchContext.value.kind === 'termination') {
    items.unshift(
      meaningfulText(terminationStatusText.value) ? `终本状态：${terminationStatusText.value}` : '',
      meaningfulText(terminationReasonText.value) ? `终本原因：${terminationReasonText.value}` : '',
      meaningfulText(terminationResumeText.value) ? `恢复执行：${terminationResumeText.value}` : '',
    )
  }

  if (currentBranchContext.value.kind === 'archived') {
    items.unshift(
      meaningfulText(archivePlatformStatusText.value) ? `平台归档：${archivePlatformStatusText.value}` : '',
      meaningfulText(archiveProcedureStatusText.value) ? `程序状态：${archiveProcedureStatusText.value}` : '',
      meaningfulText(archiveDossierStatusText.value) ? `卷宗：${archiveDossierStatusText.value}` : '',
    )
  }

  return uniqTexts(items)
})

const timelineItems = computed(() => {
  const items = [...proceedings.value]
    .sort((left, right) => {
      const leftTime = new Date(left.filedAt || left.createdAt || 0).getTime()
      const rightTime = new Date(right.filedAt || right.createdAt || 0).getTime()
      return leftTime - rightTime
    })
    .map((item) => ({
      id: item.id,
      title: item.title || item.proceedingNo || '未命名程序',
      branchKind: branchLabel(mapProceedingToBaseKind(item, fallbackBaseBranch.value)),
      category: proceedingCategoryLabel(item),
      status: proceedingStatusLabel(item.status),
      filedAt: formatDate(item.filedAt),
      updatedAt: formatDate(item.updatedAt),
      closedAt: formatDate(item.closedAt),
      isPrimary: previewDraft.value?.promoteToPrimary ? false : item.isPrimary,
      isCurrent: previewDraft.value?.promoteToPrimary ? false : primaryProceeding.value?.id === item.id,
      isPreview: false,
    }))

  return previewTimelineItem.value ? [...items, previewTimelineItem.value] : items
})

function buildSubstantiveWorkspaceFacts(kind: BaseBranchKind, currentProceeding: Proceeding | null): WorkspaceFact[] {
  if (kind === 'nonlit') {
    return [
      { label: '当前非诉类型', value: pendingText(preProcedureTypeLabel.value, proceedingL2Label(currentProceeding?.procedureCategoryL2), currentProceeding ? proceedingCategoryLabel(currentProceeding) : '', stageData.value.serviceDirection, stageData.value.serviceType) },
      { label: '服务事项 / 方向', value: pendingText(stageData.value.serviceDirection, stageData.value.serviceItems, stageData.value.serviceMatter, stageData.value.serviceType) },
      { label: '委托目标', value: pendingText(props.detail?.specialGoals, stageData.value.specialGoals, stageData.value.goalSummary, stageData.value.goal, stageData.value.target) },
      { label: '最近跟进', value: pendingText(latestProgressText.value) },
      { label: '转程序建议', value: pendingText(stageData.value.nextProcedureAdvice, stageData.value.transferSuggestion, stageData.value.transferAdvice, stageData.value.nextStepAdvice) },
      { label: '转程序线索', value: pendingText(nonlitSignalSummary.value) },
    ]
  }
  if (kind === 'litigation') {
    return [
      { label: '审判类型', value: pendingText(currentProceeding ? proceedingCategoryLabel(currentProceeding) : '', preProcedureTypeLabel.value) },
      { label: '审级 / 程序', value: pendingText(stageData.value.trialLevel, stageData.value.trialProcedure, preProcedureTypeLabel.value, currentProceeding?.stageCode) },
      { label: '受理法院', value: pendingText(litigationInstitutionText.value) },
      { label: '程序案号', value: pendingText(proceedingNoText.value) },
      { label: '案由', value: pendingText(disputeSummaryText.value) },
      { label: '当前审判状态', value: pendingText(currentProceeding ? proceedingStatusLabel(currentProceeding.status) : '', currentBranchContext.value.currentStatusLabel) },
      { label: '生效 / 转执行提示', value: pendingText(trialExecutionHint.value) },
      { label: '保全 / 执行依据提示', value: pendingText(trialPreservationHint.value) },
    ]
  }
  if (kind === 'arbitration') {
    return [
      { label: '仲裁类型', value: pendingText(currentProceeding ? proceedingCategoryLabel(currentProceeding) : '', preProcedureTypeLabel.value, stageData.value.arbitrationType) },
      { label: '仲裁机构', value: pendingText(arbitrationInstitutionText.value) },
      { label: '仲裁阶段', value: pendingText(stageData.value.arbitrationStage, currentProceeding?.stageCode, currentProceeding ? proceedingStatusLabel(currentProceeding.status) : '', currentBranchContext.value.currentStatusLabel) },
      { label: '仲裁案号', value: pendingText(proceedingNoText.value) },
      { label: '仲裁请求 / 争议摘要', value: pendingText(disputeSummaryText.value) },
      { label: '当前仲裁状态', value: pendingText(currentProceeding ? proceedingStatusLabel(currentProceeding.status) : '', currentBranchContext.value.currentStatusLabel) },
      { label: '裁决 / 调解提示', value: pendingText(arbitrationOutcomeHint.value) },
      { label: '可执行性提示', value: pendingText(arbitrationExecutabilityHint.value) },
    ]
  }
  return [
    { label: '程序类型', value: dash(proceedingCategoryLabel(currentProceeding)) },
    { label: '执行机构', value: dash(pickText(currentProceeding?.filingCourt, props.detail?.filingCourt)) },
    { label: amountLabel.value, value: totalAmountDisplay.value },
    { label: '执行依据', value: dash(pickText(props.detail?.executionBasisNo, props.detail?.creditorDocType, stageData.value.executionBasisNo)) },
  ]
}

function buildSubstantiveWorkspaceModules(kind: BaseBranchKind): WorkspaceModule[] {
  if (kind === 'nonlit') {
    return [
      { title: '函件催告', note: '预留非诉函件、催告与谈判动作摘要。' },
      { title: '谈判和解', note: '预留和解进度、方案版本和责任人。' },
      { title: '债权确认', note: '预留非诉债权确认、证据整理和结论。' },
      { title: '赋强公证准备', note: '预留赋强公证准备与材料齐套情况。' },
    ]
  }
  if (kind === 'litigation') {
    return [
      { title: '诉讼请求', note: '预留请求事项、举证重点和抗辩摘要。' },
      { title: '开庭信息', note: '预留开庭排期、举证期限和法官信息。' },
      { title: '裁判结果', note: '预留判决、调解、生效和上诉状态。' },
      { title: '衔接执行', note: '预留执行依据形成后的移交摘要。' },
    ]
  }
  if (kind === 'arbitration') {
    return [
      { title: '仲裁协议 / 条款', note: '预留仲裁依据、机构与适用规则。' },
      { title: '组庭 / 开庭 / 书面审理', note: '预留组庭、听证及书面审理安排。' },
      { title: '调解 / 和解', note: '预留调解进程、和解方案与结果。' },
      { title: '裁决结果', note: '预留裁决、生效和执行可转化情况。' },
    ]
  }
  return [
    { title: '执行依据', note: '继续复用现有执行工作台中的执行依据模块。' },
    { title: '财产线索 / 查控', note: '继续复用财产线索、查控与处置模块。' },
    { title: '案款 / 惩戒 / 异议', note: '继续复用案款、惩戒和异议复议模块。' },
    { title: '终本 / 恢复执行', note: '继续复用执行链条内的终本与恢复执行能力。' },
  ]
}

function buildSubstantiveWorkspaceDescription(kind: BaseBranchKind): string {
  if (kind === 'nonlit') {
    return '当前以非诉服务为主程序，仅展示非诉摘要与模块占位，不默认注入执行法院、查控、惩戒和案款字段。'
  }
  if (kind === 'litigation') {
    return '当前以审判程序为主程序，聚焦法院、案号、诉讼请求与裁判结果的骨架，不把审判详情做成执行页删减版。'
  }
  if (kind === 'arbitration') {
    return '当前以仲裁程序为主程序，聚焦仲裁机构、仲裁请求、开庭方式与裁决结果的骨架，不套用执行字段。'
  }
  return '当前展示执行分支工作区，直接复用现有执行 workbench，不重写既有执行模块。'
}

const workspaceFacts = computed<WorkspaceFact[]>(() => {
  if (isPreviewWorkspace.value) return previewWorkspaceFacts.value
  const currentProceeding = currentBranchContext.value.proceeding
  if (currentBranchContext.value.kind === 'termination') {
    return [
      { label: '当前终本状态', value: terminationStatusText.value },
      { label: '终本日期', value: terminationDateText.value },
      { label: '终本原因', value: terminationReasonText.value },
      { label: '未执行部分', value: terminationUnexecutedAmountText.value },
      { label: '恢复执行条件', value: terminationResumeText.value },
      { label: '新财产线索', value: terminationAssetClueText.value },
      { label: '最近续管跟进', value: terminationFollowUpText.value },
      { label: '恢复执行 / 准备状态', value: terminationExecutionStageText.value },
    ]
  }
  if (currentBranchContext.value.kind === 'archived') {
    return [
      { label: '平台归档状态', value: archivePlatformStatusText.value },
      { label: '平台归档原因 / 关闭类型', value: archivePlatformReasonText.value },
      { label: '法院 / 仲裁 / 执行程序状态', value: archiveProcedureStatusText.value },
      { label: '卷宗归档状态', value: archiveDossierStatusText.value },
      { label: '当前详情模式', value: archiveDetailModeText.value },
      { label: '历史查看能力', value: archiveHistoryAccessText.value },
      { label: '最后实质程序', value: workspaceLabel(currentBranchContext.value.baseKind) },
    ]
  }
  return buildSubstantiveWorkspaceFacts(currentBranchContext.value.kind as BaseBranchKind, currentProceeding)
})

const workspaceModules = computed<WorkspaceModule[]>(() => {
  if (isPreviewWorkspace.value) return previewWorkspaceModules.value
  if (currentBranchContext.value.kind === 'termination') {
    return [
      { title: '终本原因与依据', note: '单列记录终本原因、关闭类型和触发依据，不把终本写成案件类别。' },
      { title: '未执行部分续管', note: '单列查看未执行部分、剩余债权和后续管理口径。' },
      { title: '新财产线索与恢复条件', note: '单列保留终本后新增线索、恢复执行条件和准备状态。' },
      { title: '续管跟进与恢复执行', note: '单列保留最近续管跟进、恢复执行准备和恢复执行节点提示。' },
    ]
  }
  if (currentBranchContext.value.kind === 'archived') {
    return [
      { title: '平台归档状态', note: '单列记录平台是否已归档，以及归档原因或关闭类型，不等同于实质程序结束。' },
      { title: '实质程序结束状态', note: '单列展示法院 / 仲裁 / 执行程序是否结束，避免与平台归档混同。' },
      { title: '卷宗材料归档', note: '单列展示卷宗、材料或快照归档状态，不把卷宗归档混同为案件类别。' },
      { title: '历史查看与只读策略', note: '归档后仍保留历史程序分支和材料查看；具体只读策略按现有权限与模块规则展示。' },
    ]
  }
  return buildSubstantiveWorkspaceModules(currentBranchContext.value.kind as BaseBranchKind)
})

const structuredFactTableKind = computed<'nonlit' | 'litigation' | 'arbitration' | ''>(() => {
  if (isPreviewWorkspace.value) return ''
  const kind = currentBranchContext.value.kind
  if (kind === 'nonlit' || kind === 'litigation' || kind === 'arbitration') return kind
  return ''
})

const showStructuredFactTable = computed(() => structuredFactTableKind.value !== '')

const structuredFactTableRows = computed<WorkspaceFactTableRow[]>(() => {
  const kind = structuredFactTableKind.value
  if (!kind) return []
  const currentProceeding = currentBranchContext.value.proceeding

  if (kind === 'nonlit') {
    return [
      [
        {
          label: '非诉类型',
          value: pendingText(preProcedureTypeLabel.value, proceedingL2Label(currentProceeding?.procedureCategoryL2), currentProceeding ? proceedingCategoryLabel(currentProceeding) : '', stageData.value.serviceDirection, stageData.value.serviceType),
        },
        {
          label: '服务事项',
          value: pendingText(stageData.value.serviceDirection, stageData.value.serviceItems, stageData.value.serviceMatter, stageData.value.serviceType),
        },
        {
          label: '委托目标',
          value: pendingText(props.detail?.specialGoals, stageData.value.specialGoals, stageData.value.goalSummary, stageData.value.goal, stageData.value.target),
          valueColSpan: 3,
        },
        {
          label: '当前状态',
          value: nonlitCurrentStatusText.value,
        },
      ],
      [
        {
          label: '最近跟进',
          value: pendingText(latestProgressText.value),
          valueColSpan: 3,
        },
        {
          label: '转程序建议',
          value: nonlitTransferAdviceText.value,
          valueColSpan: 3,
        },
      ],
      [
        {
          label: '债权确认 / 谈判进展',
          value: nonlitDebtNegotiationText.value,
          valueColSpan: 3,
        },
        {
          label: '财产调查情况',
          value: nonlitAssetInvestigationText.value,
          valueColSpan: 3,
        },
      ],
      [
        {
          label: '赋强公证准备',
          value: nonlitNotarizationText.value,
          valueColSpan: 3,
        },
        {
          label: '专项服务成果',
          value: nonlitServiceOutcomeText.value,
          valueColSpan: 3,
        },
      ],
    ]
  }

  if (kind === 'litigation') {
    return [
      [
        {
          label: '审判类型',
          value: pendingText(currentProceeding ? proceedingCategoryLabel(currentProceeding) : '', preProcedureTypeLabel.value),
        },
        {
          label: '审级 / 程序',
          value: pendingText(stageData.value.trialLevel, stageData.value.trialProcedure, preProcedureTypeLabel.value, currentProceeding?.stageCode),
        },
        {
          label: '受理法院',
          value: pendingText(litigationInstitutionText.value),
        },
        {
          label: '程序案号',
          value: pendingText(proceedingNoText.value),
        },
      ],
      [
        {
          label: '案由',
          value: pendingText(disputeSummaryText.value),
          valueColSpan: 5,
        },
        {
          label: '当前审判状态',
          value: pendingText(currentProceeding ? proceedingStatusLabel(currentProceeding.status) : '', currentBranchContext.value.currentStatusLabel),
        },
      ],
      [
        {
          label: '生效 / 转执行提示',
          value: pendingText(trialExecutionHint.value),
          valueColSpan: 3,
        },
        {
          label: '保全 / 执行依据提示',
          value: pendingText(trialPreservationHint.value),
          valueColSpan: 3,
        },
      ],
      [
        {
          label: '诉讼请求',
          value: trialRequestText.value,
          valueColSpan: 7,
        },
      ],
      [
        {
          label: '开庭信息',
          value: trialHearingText.value,
          valueColSpan: 3,
        },
        {
          label: '裁判结果',
          value: trialOutcomeText.value,
          valueColSpan: 3,
        },
      ],
    ]
  }

  return [
    [
      {
        label: '仲裁类型',
        value: pendingText(currentProceeding ? proceedingCategoryLabel(currentProceeding) : '', preProcedureTypeLabel.value, stageData.value.arbitrationType),
      },
      {
        label: '仲裁机构',
        value: pendingText(arbitrationInstitutionText.value),
      },
      {
        label: '仲裁阶段',
        value: pendingText(stageData.value.arbitrationStage, currentProceeding?.stageCode, currentProceeding ? proceedingStatusLabel(currentProceeding.status) : '', currentBranchContext.value.currentStatusLabel),
      },
      {
        label: '仲裁案号',
        value: pendingText(proceedingNoText.value),
      },
    ],
    [
      {
        label: '仲裁请求 / 争议摘要',
        value: pendingText(disputeSummaryText.value),
        valueColSpan: 3,
      },
      {
        label: '仲裁协议 / 仲裁条款',
        value: arbitrationAgreementText.value,
        valueColSpan: 3,
      },
    ],
    [
      {
        label: '组庭 / 开庭 / 书面审理',
        value: arbitrationHearingArrangementText.value,
        valueColSpan: 3,
      },
      {
        label: '调解 / 和解情况',
        value: arbitrationSettlementText.value,
        valueColSpan: 3,
      },
    ],
    [
      {
        label: '裁决 / 调解结果',
        value: arbitrationOutcomeText.value,
        valueColSpan: 3,
      },
      {
        label: '可执行性提示',
        value: pendingText(arbitrationExecutabilityHint.value),
        valueColSpan: 3,
      },
    ],
  ]
})

function isWorkspacePlaceholderValue(value: string): boolean {
  const text = normalizeText(value)
  return !text || text === '待补充' || text === '—' || text.startsWith('预留')
}

const workspaceDescription = computed(() => {
  if (isPreviewWorkspace.value && previewDraft.value) {
    return `当前为${previewDraftTemplate.value?.label || '新增程序分支'}的本页预览。原${branchLabel(previewDraft.value.sourceKind)}分支不会被覆盖，刷新页面后会恢复真实数据。`
  }
  if (currentBranchContext.value.kind === 'termination') {
    return '当前展示执行分支下的终本续管专项工作区，上方集中呈现终本原因、未执行部分和恢复执行条件，下方继续保留执行主程序上下文。'
  }
  if (currentBranchContext.value.kind === 'archived') {
    return '当前展示归档信息覆盖工作区，上方区分平台归档、实质程序结束和卷宗归档，下方保留最后一个实质程序工作区，不让归档替代案件主体。'
  }
  return buildSubstantiveWorkspaceDescription(currentBranchContext.value.kind as BaseBranchKind)
})

const showOverlayExecutionWorkbench = computed(() => currentBranchContext.value.kind === 'termination'
  || (currentBranchContext.value.kind === 'archived' && currentBranchContext.value.baseKind === 'execution'))

const overlayExecutionWorkbenchDescription = computed(() => {
  if (currentBranchContext.value.kind === 'termination') {
    return '终本续管仍属于执行链；下方继续保留现有 execution workbench 作为执行主程序上下文。'
  }
  if (currentBranchContext.value.kind === 'archived') {
    return '平台归档不替代最后一个实质程序工作区；下方继续保留原 execution workbench 供历史回看。'
  }
  return ''
})

const showArchivedSubstantiveWorkspace = computed(() => currentBranchContext.value.kind === 'archived'
  && currentBranchContext.value.baseKind !== 'execution')

const archivedSubstantiveFacts = computed(() => showArchivedSubstantiveWorkspace.value
  ? buildSubstantiveWorkspaceFacts(currentBranchContext.value.baseKind, currentBranchContext.value.proceeding)
  : [])

const archivedSubstantiveModules = computed(() => showArchivedSubstantiveWorkspace.value
  ? buildSubstantiveWorkspaceModules(currentBranchContext.value.baseKind)
  : [])

const archivedSubstantiveDescription = computed(() => showArchivedSubstantiveWorkspace.value
  ? `平台归档信息只作为覆盖状态展示，下方保留最后一个实质程序工作区：${workspaceLabel(currentBranchContext.value.baseKind)}。`
  : '')

function goToProceedings() {
  emit('navigate', 'proceedings')
}

function goToProperty() {
  emit('navigate', 'property')
}

function goToFunds() {
  emit('navigate', CASE_FUNDS_TAB)
}

function goToArchive() {
  emit('navigate', 'archive')
}

function openBranchTemplatePicker() {
  if (!showTimelinePrototypeEntry.value) return
  branchSaveError.value = ''
  branchSaveNotice.value = ''
  branchDialogSource.value = 'timeline'
  branchDialogMode.value = 'select'
  selectedBranchTemplateKey.value = ''
  previewPromoteToPrimary.value = true
  branchDialogOpen.value = true
}

function openBranchAction(template: BranchActionTemplate, source: 'timeline' | 'workspace') {
  branchSaveError.value = ''
  branchSaveNotice.value = ''
  branchDialogSource.value = source
  branchDialogMode.value = template.launched ? 'confirm' : 'coming-soon'
  selectedBranchTemplateKey.value = template.key
  previewPromoteToPrimary.value = template.defaultPromoteToPrimary
  branchDialogOpen.value = true
}

function chooseBranchTemplate(template: BranchActionTemplate) {
  openBranchAction(template, 'timeline')
}

function returnToBranchTemplatePicker() {
  branchDialogMode.value = 'select'
  selectedBranchTemplateKey.value = ''
  previewPromoteToPrimary.value = true
}

function closeBranchDialog() {
  branchSaveError.value = ''
  branchDialogOpen.value = false
  branchDialogMode.value = 'select'
  selectedBranchTemplateKey.value = ''
  previewPromoteToPrimary.value = true
}

function applyBranchPreview() {
  const template = selectedBranchTemplate.value
  if (!template?.launched || !template.targetKind || !isConvertBranchTemplateKey(template.key)) return
  branchSaveError.value = ''
  branchSaveNotice.value = ''
  previewDraft.value = {
    templateKey: template.key,
    sourceKind: template.sourceKind as BaseBranchKind,
    targetKind: template.targetKind,
    promoteToPrimary: previewPromoteToPrimary.value,
    createdAt: new Date().toISOString(),
  }
  closeBranchDialog()
}

function clearBranchPreview() {
  branchSaveError.value = ''
  branchSaveNotice.value = ''
  previewDraft.value = null
}

function reopenBranchDialogForPreview() {
  const draft = previewDraft.value
  if (!draft) return
  branchDialogSource.value = 'workspace'
  branchDialogMode.value = 'confirm'
  selectedBranchTemplateKey.value = draft.templateKey
  previewPromoteToPrimary.value = draft.promoteToPrimary
  branchDialogOpen.value = true
}

async function savePreviewBranch() {
  const draft = previewDraft.value
  if (!draft || branchSavePending.value) return
  const sourceProceedingId = primaryProceeding.value?.id
  if (!sourceProceedingId) {
    branchSaveError.value = '未找到当前主分支，暂时无法正式保存'
    reopenBranchDialogForPreview()
    return
  }
  branchSavePending.value = true
  branchSaveError.value = ''
  branchSaveNotice.value = ''
  try {
    const result = await proceedingApi.convert(props.caseId, {
      templateKey: draft.templateKey,
      sourceProceedingId,
      promoteToPrimary: draft.promoteToPrimary,
    })
    const warningText = result.warnings?.filter(Boolean).join('；') || ''
    previewDraft.value = null
    closeBranchDialog()
    await fetchProceedings()
    emit('refresh-detail')
    if (warningText) {
      branchSaveNotice.value = warningText
      console.warn('[ProceedingConvert]', warningText)
    }
  } catch (error) {
    branchSaveError.value = extractApiError(error).message || '正式保存失败'
    reopenBranchDialogForPreview()
  } finally {
    branchSavePending.value = false
  }
}

function onTimelineCardClick(item: { isPreview?: boolean }) {
  if (item.isPreview) return
  goToProceedings()
}

function onExecutionNavigate(tab: string, subView?: string) {
  emit('navigate', tab, subView)
}
</script>

<template>
  <section class="ia-shell" :class="{ 'ia-shell--execution': isExecutionWorkspace }">
    <section class="ia-card ia-card--case-head">
      <div class="ia-case-head">
        <div class="ia-case-head__top">
          <div class="ia-case-head__copy">
            <p class="ia-kicker">案件头部</p>
            <h1 class="ia-case-head__title">{{ props.detail?.caseName || '未命名案件' }}</h1>
            <div v-if="caseHeaderBadges.length" class="ia-head-badges ia-case-head__badges">
              <span
                v-for="badge in caseHeaderBadges"
                :key="badge.label"
                class="ia-badge"
                :class="{ 'ia-badge--accent': badge.accent }"
              >
                {{ badge.label }}
              </span>
            </div>
          </div>

          <div class="ia-case-head__actions">
            <button class="ia-action ia-action--ghost" @click="goToProceedings">程序分支</button>
            <button class="ia-action ia-action--ghost" @click="goToProperty">财产线索</button>
            <button class="ia-action" @click="goToFunds">标的与回款</button>
            <button v-if="currentBranchContext.kind === 'archived'" class="ia-action ia-action--ghost" @click="goToArchive">归档复盘</button>
          </div>
        </div>

        <div class="ia-case-head__facts">
          <article v-for="fact in caseHeaderFacts" :key="fact.label" class="ia-case-head__fact">
            <span class="ia-case-head__fact-label">{{ fact.label }}</span>
            <strong class="ia-case-head__fact-value">{{ fact.value }}</strong>
          </article>
        </div>
      </div>
    </section>

    <p v-if="showDebugSemanticHint && currentBranchContext.source !== 'ui_preview'" class="ia-debug-hint">
      调试信息：{{ currentSourceLabel }}
    </p>

    <section class="ia-card" :class="{ 'ia-card--timeline-secondary': isExecutionWorkspace }">
      <div class="ia-section-head">
        <div>
          <p class="ia-kicker">程序分支</p>
          <h2 class="ia-title">程序演进</h2>
          <p class="ia-description">{{ timelineLeadText }}</p>
        </div>
        <div class="ia-head-actions">
          <button v-if="showTimelinePrototypeEntry" class="ia-action" @click="openBranchTemplatePicker">新增程序分支</button>
          <button v-if="previewDraft" class="ia-action ia-action--ghost" :disabled="branchSavePending" @click="clearBranchPreview">清除预览</button>
          <button class="ia-action" :class="{ 'ia-action--ghost': isExecutionWorkspace }" @click="goToProceedings">{{ isExecutionWorkspace ? '查看程序分支' : '进入分支管理' }}</button>
        </div>
      </div>

      <div v-if="branchSaveNotice || previewDraft || workspaceQuickActions.length" class="ia-branch-prototype">
        <div v-if="branchSaveNotice" class="ia-state">{{ branchSaveNotice }}</div>
        <div v-if="previewDraft" class="ia-preview-banner">
          <div>
            <p class="ia-kicker">新增程序分支预览</p>
            <h3 class="ia-preview-title">{{ previewDraftTemplate?.label || '新增程序分支' }}</h3>
            <p class="ia-preview-note">{{ previewBannerText }}</p>
            <p v-if="branchSaveError" class="ia-preview-note ia-preview-note--error">{{ branchSaveError }}</p>
          </div>
          <div class="ia-preview-actions">
            <button class="ia-action" :disabled="branchSavePending" @click="savePreviewBranch">
              {{ branchSavePending ? '正式保存中…' : '正式保存' }}
            </button>
            <button class="ia-action ia-action--ghost" :disabled="branchSavePending" @click="reopenBranchDialogForPreview">重新配置</button>
            <button class="ia-action ia-action--ghost" :disabled="branchSavePending" @click="clearBranchPreview">清除预览</button>
          </div>
        </div>

        <div v-if="workspaceQuickActions.length" class="ia-quick-actions">
          <button
            v-for="action in workspaceQuickActions"
            :key="action.key"
            class="ia-action"
            :class="{ 'ia-action--soon': !action.launched }"
            @click="openBranchAction(action, 'workspace')"
          >
            {{ action.shortLabel }}<span v-if="!action.launched"> · 即将支持</span>
          </button>
        </div>
      </div>

      <div v-if="timelineHighlights.length" class="ia-context-strip ia-context-strip--timeline">
        <span v-for="item in timelineHighlights" :key="item" class="ia-context-pill">{{ item }}</span>
      </div>

      <div v-if="proceedingsLoading" class="ia-state">程序分支加载中…</div>
      <div v-else-if="proceedingsError" class="ia-state ia-state--error">{{ proceedingsError }}</div>
      <div v-else-if="timelineItems.length" class="ia-timeline">
        <article
          v-for="item in timelineItems"
          :key="item.id"
          class="ia-timeline-card"
          :class="{
            'ia-timeline-card--primary': item.isPrimary,
            'ia-timeline-card--current': item.isCurrent,
            'ia-timeline-card--preview': item.isPreview,
          }"
          @click="onTimelineCardClick(item)"
        >
          <div class="ia-timeline-top">
            <span class="ia-timeline-title">{{ item.title }}</span>
            <span v-if="item.isPreview" class="ia-mini-badge ia-mini-badge--preview">未正式保存</span>
            <span v-else-if="item.isPrimary" class="ia-mini-badge">主程序</span>
            <span v-else class="ia-mini-badge ia-mini-badge--muted">历史分支</span>
          </div>
          <div class="ia-timeline-meta">
            <span>{{ item.branchKind }}分支</span>
            <span>{{ item.category }}</span>
            <span>{{ item.status }}</span>
          </div>
          <div class="ia-timeline-meta ia-timeline-meta--dates">
            <span>启动 {{ item.filedAt }}</span>
            <span>更新 {{ item.updatedAt }}</span>
            <span v-if="item.closedAt !== '—'">结束 {{ item.closedAt }}</span>
          </div>
        </article>
      </div>
      <div v-else class="ia-empty">
        <strong>尚未建程序分支时间线</strong>
        <p>当前先按已有案件信息进入“{{ branchLabel(currentBranchContext.baseKind) }}”工作区；后续新增程序分支后，会在这里保留历史链路。</p>
        <p v-if="showDebugSemanticHint" class="ia-empty-debug">调试信息：{{ currentSourceLabel }}</p>
      </div>
    </section>

    <CaseWorkbenchTabView
      v-if="showExecutionWorkbench"
      :caseId="caseId"
      :embedded="true"
      @navigate="onExecutionNavigate"
      @refresh-detail="emit('refresh-detail')"
      @kpi-loaded="emit('kpi-loaded', $event)"
    />

    <section v-else class="ia-card" :class="{ 'ia-card--execution': currentBranchContext.kind === 'execution' }">
      <div class="ia-section-head">
        <div>
          <p class="ia-kicker">程序推进</p>
          <h2 class="ia-title">{{ workspaceTitle }}</h2>
          <p class="ia-description">{{ workspaceLeadText }}</p>
        </div>
        <div class="ia-head-actions">
          <button v-if="currentBranchContext.kind === 'archived'" class="ia-action ia-action--ghost" @click="goToArchive">查看归档模块</button>
        </div>
      </div>

      <div v-if="workspaceHeaderPills.length" class="ia-context-strip">
        <span v-for="pill in workspaceHeaderPills" :key="pill" class="ia-context-pill">{{ pill }}</span>
      </div>

      <div class="ia-workspace-skeleton">
        <template v-if="showStructuredFactTable">
          <div class="ia-fact-table-shell">
            <table class="ia-fact-table">
              <tbody>
                <tr v-for="(row, rowIndex) in structuredFactTableRows" :key="`workspace-row-${rowIndex}`">
                  <template v-for="cell in row" :key="`${rowIndex}-${cell.label}`">
                    <th class="ia-fact-table-label" scope="row">{{ cell.label }}</th>
                    <td class="ia-fact-table-cell" :colspan="cell.valueColSpan || 1">
                      <span
                        class="ia-fact-table-value"
                        :class="{ 'ia-fact-table-value--placeholder': isWorkspacePlaceholderValue(cell.value) }"
                      >
                        {{ cell.value }}
                      </span>
                    </td>
                  </template>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <template v-else>
          <div class="ia-fact-grid">
            <article v-for="fact in workspaceFacts" :key="fact.label" class="ia-fact-card">
              <span class="ia-fact-label">{{ fact.label }}</span>
              <strong class="ia-fact-value">{{ fact.value }}</strong>
            </article>
          </div>

          <div class="ia-module-grid">
            <article v-for="module in workspaceModules" :key="module.title" class="ia-module-card">
              <h3 class="ia-module-title">{{ module.title }}</h3>
              <p class="ia-module-note">{{ module.note }}</p>
            </article>
          </div>
        </template>

        <section v-if="showOverlayExecutionWorkbench" class="ia-subworkspace">
          <div class="ia-subworkspace-head">
            <div>
              <p class="ia-kicker">{{ currentBranchContext.kind === 'termination' ? '执行主程序上下文' : '最后实质程序工作区' }}</p>
              <h3 class="ia-subworkspace-title">{{ workspaceLabel(currentBranchContext.baseKind) }}</h3>
              <p class="ia-subworkspace-description">{{ overlayExecutionWorkbenchDescription }}</p>
            </div>
          </div>

          <CaseWorkbenchTabView
            :caseId="caseId"
            :embedded="true"
            @navigate="onExecutionNavigate"
            @refresh-detail="emit('refresh-detail')"
            @kpi-loaded="emit('kpi-loaded', $event)"
          />
        </section>

        <section v-if="showArchivedSubstantiveWorkspace" class="ia-subworkspace">
          <div class="ia-subworkspace-head">
            <div>
              <p class="ia-kicker">最后实质程序工作区</p>
              <h3 class="ia-subworkspace-title">{{ workspaceLabel(currentBranchContext.baseKind) }}</h3>
              <p class="ia-subworkspace-description">{{ archivedSubstantiveDescription }}</p>
            </div>
          </div>

          <div class="ia-fact-grid">
            <article v-for="fact in archivedSubstantiveFacts" :key="`archived-substantive-${fact.label}`" class="ia-fact-card">
              <span class="ia-fact-label">{{ fact.label }}</span>
              <strong class="ia-fact-value">{{ fact.value }}</strong>
            </article>
          </div>

          <div class="ia-module-grid">
            <article v-for="module in archivedSubstantiveModules" :key="`archived-substantive-${module.title}`" class="ia-module-card">
              <h3 class="ia-module-title">{{ module.title }}</h3>
              <p class="ia-module-note">{{ module.note }}</p>
            </article>
          </div>
        </section>
      </div>
    </section>

    <div v-if="branchDialogOpen" class="ia-modal-backdrop" @click.self="closeBranchDialog">
      <section class="ia-modal">
        <div class="ia-modal-head">
          <div>
            <p class="ia-kicker">新增程序分支</p>
            <h3 class="ia-modal-title">{{ branchDialogTitle }}</h3>
            <p class="ia-modal-description">{{ branchDialogDescription }}</p>
          </div>
          <button class="ia-modal-close" @click="closeBranchDialog">×</button>
        </div>

        <div v-if="branchDialogMode === 'select'" class="ia-modal-body">
          <div class="ia-modal-grid">
            <button
              v-for="template in availableTimelineTemplates"
              :key="template.key"
              class="ia-modal-option"
              @click="chooseBranchTemplate(template)"
            >
              <strong class="ia-modal-option-title">{{ template.label }}</strong>
              <span class="ia-modal-option-note">{{ template.summary }}</span>
            </button>
          </div>
        </div>

        <div v-else-if="selectedBranchTemplate" class="ia-modal-body">
          <div class="ia-modal-facts">
            <article class="ia-modal-fact-card">
              <span class="ia-fact-label">来源分支</span>
              <strong class="ia-fact-value">{{ workspaceLabel(actualBranchContext.baseKind) }}</strong>
            </article>
            <article class="ia-modal-fact-card">
              <span class="ia-fact-label">目标分支</span>
              <strong class="ia-fact-value">{{ selectedBranchTemplate.targetKind ? workspaceLabel(selectedBranchTemplate.targetKind) : '专项事项占位' }}</strong>
            </article>
            <article class="ia-modal-fact-card">
              <span class="ia-fact-label">原分支处理</span>
              <strong class="ia-fact-value">保留为历史，不会覆盖</strong>
            </article>
            <article class="ia-modal-fact-card">
              <span class="ia-fact-label">正式保存</span>
              <strong class="ia-fact-value">生成预览后可真实写入</strong>
            </article>
          </div>

          <div v-if="selectedBranchTemplate.launched" class="ia-modal-copy">
            <p class="ia-modal-paragraph">{{ selectedBranchTemplate.summary }}</p>
            <label class="ia-toggle-row">
              <input v-model="previewPromoteToPrimary" type="checkbox">
              <span>预览为当前主分支</span>
            </label>
            <p class="ia-modal-paragraph">{{ previewPromoteToPrimary ? selectedBranchTemplate.switchNote : '当前仅在时间线追加预览卡，不临时切换当前工作区。' }}</p>
            <p class="ia-modal-paragraph">{{ previewVisibilityNote }}</p>
            <p class="ia-modal-paragraph">未来列表 view：{{ previewPromoteToPrimary && selectedBranchTemplate.futureView ? `正式保存后默认进入${futureViewLabel(selectedBranchTemplate.futureView)}` : '正式保存前不改变当前列表归属' }}</p>
            <p v-if="branchSaveError" class="ia-modal-paragraph ia-modal-paragraph--error">{{ branchSaveError }}</p>
          </div>

          <div v-else class="ia-modal-copy">
            <p class="ia-modal-paragraph">{{ selectedBranchTemplate.summary }}</p>
            <p class="ia-modal-paragraph">{{ selectedBranchTemplate.switchNote }}</p>
            <p class="ia-modal-paragraph">{{ selectedBranchTemplate.placeholderNote || '当前动作仍处于即将支持阶段。' }}</p>
          </div>
        </div>

        <div class="ia-modal-actions">
          <button class="ia-modal-btn ia-modal-btn--ghost" @click="closeBranchDialog">取消</button>
          <button
            v-if="branchDialogMode === 'confirm' && branchDialogSource === 'timeline'"
            class="ia-modal-btn ia-modal-btn--ghost"
            @click="returnToBranchTemplatePicker"
          >
            返回选择
          </button>
          <button
            v-if="branchDialogMode === 'confirm'"
            class="ia-modal-btn ia-modal-btn--primary"
            @click="applyBranchPreview"
          >
            {{ previewDraft ? '更新本页预览' : '生成本页预览' }}
          </button>
          <button
            v-else-if="branchDialogMode === 'coming-soon'"
            class="ia-modal-btn ia-modal-btn--primary"
            @click="closeBranchDialog"
          >
            我知道了
          </button>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.ia-shell {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.ia-shell--execution {
  gap: 14px;
}

.ia-card--case-head {
  padding: 18px 20px;
  background: linear-gradient(180deg, #ffffff 0%, #fbfdff 100%);
}

.ia-case-head {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.ia-case-head__top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.ia-case-head__copy {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}

.ia-case-head__title {
  margin: 0;
  font-size: 22px;
  line-height: 1.32;
  color: #0f172a;
}

.ia-case-head__badges,
.ia-case-head__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.ia-case-head__actions {
  justify-content: flex-end;
}

.ia-case-head__facts {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.ia-case-head__fact {
  border: 1px solid #e4e7ec;
  border-radius: 14px;
  background: #f8fafc;
  padding: 14px 16px;
}

.ia-case-head__fact-label {
  display: block;
  margin-bottom: 8px;
  font-size: 12px;
  font-weight: 700;
  color: #667085;
}

.ia-case-head__fact-value {
  display: block;
  font-size: 14px;
  line-height: 1.6;
  color: #101828;
  word-break: break-word;
}

.ia-identity-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.ia-identity-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.ia-identity-title {
  margin: 0;
  font-size: 22px;
  line-height: 1.32;
  color: #0f172a;
}

.ia-identity-meta {
  margin: 0;
  font-size: 13px;
  line-height: 1.65;
  color: #475467;
}

.ia-identity-meta--secondary {
  color: #667085;
}

.ia-identity-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.ia-card {
  background: #ffffff;
  border: 1px solid #dbe4ee;
  border-radius: 16px;
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.06);
  padding: 20px;
}

.ia-card--execution {
  padding: 20px 20px 8px;
}

.ia-card--summary {
  padding: 14px 20px 12px;
  background: linear-gradient(180deg, #ffffff 0%, #fbfdff 100%);
}

.ia-summary-head {
  display: block;
}

.ia-summary-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.ia-summary-title {
  margin: 0;
  font-size: 18px;
  line-height: 1.35;
  color: #0f172a;
}

.ia-summary-subtitle {
  margin: 0;
  max-width: none;
  font-size: 13px;
  line-height: 1.65;
  color: #475467;
}

.ia-summary-subtitle--secondary {
  color: #667085;
}

.ia-debug-hint {
  margin: 8px 0 0;
  font-size: 12px;
  line-height: 1.5;
  color: #667085;
}

.ia-debug-hint--execution {
  margin-top: -2px;
}

.ia-section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 12px;
}

.ia-kicker {
  margin: 0 0 6px;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #475467;
}

.ia-title {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
  color: #0f172a;
}

.ia-description {
  margin: 8px 0 0;
  max-width: 860px;
  font-size: 14px;
  line-height: 1.6;
  color: #475467;
}

.ia-head-badges,
.ia-head-actions,
.ia-context-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.ia-badge,
.ia-context-pill,
.ia-mini-badge {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 7px 12px;
  font-size: 12px;
  font-weight: 700;
  color: #344054;
  background: #f2f4f7;
  border: 1px solid #d0d5dd;
}

.ia-badge--accent,
.ia-timeline-card--current .ia-mini-badge,
.ia-timeline-card--primary .ia-mini-badge {
  color: #0b4a6f;
  background: #e0f2fe;
  border-color: #7dd3fc;
}

.ia-mini-badge--muted {
  color: #667085;
  background: #f8fafc;
  border-color: #d0d5dd;
}

.ia-action {
  appearance: none;
  border: 0;
  border-radius: 12px;
  padding: 10px 14px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  color: #ffffff;
  background: linear-gradient(135deg, #0f766e, #155eef);
}

.ia-action--ghost {
  color: #155eef;
  background: #eff4ff;
}

.ia-action--soon {
  color: #92400e;
  background: linear-gradient(135deg, #fffbeb, #fef3c7);
  border: 1px solid #f59e0b;
}

.ia-master-grid,
.ia-fact-grid,
.ia-module-grid,
.ia-timeline {
  display: grid;
  gap: 12px;
}

.ia-master-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.ia-master-cell,
.ia-fact-card,
.ia-module-card,
.ia-timeline-card {
  border: 1px solid #e4e7ec;
  border-radius: 14px;
  background: #f8fafc;
}

.ia-master-cell {
  padding: 14px 16px;
  min-height: 88px;
}

.ia-master-label,
.ia-fact-label {
  display: block;
  margin-bottom: 8px;
  font-size: 12px;
  font-weight: 700;
  color: #667085;
}

.ia-master-value,
.ia-fact-value {
  display: block;
  font-size: 16px;
  line-height: 1.5;
  color: #101828;
}

.ia-context-strip {
  margin-bottom: 12px;
}

.ia-context-strip--timeline {
  margin-bottom: 14px;
}

.ia-card--timeline-secondary {
  padding: 16px 20px 18px;
  background: linear-gradient(180deg, #ffffff 0%, #fbfdff 100%);
}

.ia-card--timeline-secondary .ia-title {
  font-size: 20px;
}

.ia-card--timeline-secondary .ia-description {
  max-width: 720px;
}

.ia-branch-prototype {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 16px;
}

.ia-branch-prototype--execution {
  margin-bottom: 4px;
}

.ia-preview-banner {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px dashed #98a2b3;
  background: linear-gradient(180deg, #f8fafc 0%, #eef4ff 100%);
}

.ia-preview-title {
  margin: 0;
  font-size: 18px;
  color: #101828;
}

.ia-preview-note {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: #475467;
}

.ia-preview-note--error {
  color: #b42318;
}

.ia-preview-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}

.ia-quick-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.ia-workspace-skeleton {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ia-subworkspace {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-top: 18px;
  margin-top: 4px;
  border-top: 1px dashed #d0d5dd;
}

.ia-subworkspace-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.ia-subworkspace-title {
  margin: 0;
  font-size: 18px;
  line-height: 1.3;
  color: #101828;
}

.ia-subworkspace-description {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: #475467;
}

.ia-fact-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.ia-fact-card {
  padding: 16px;
}

.ia-fact-table-shell {
  overflow-x: auto;
  border: 1px solid #d0d5dd;
  border-radius: 14px;
  background: #ffffff;
}

.ia-fact-table {
  width: 100%;
  min-width: 860px;
  border-collapse: separate;
  border-spacing: 0;
  table-layout: fixed;
}

.ia-fact-table-label,
.ia-fact-table-cell {
  padding: 14px 16px;
  vertical-align: top;
  border-right: 1px solid #eaecf0;
  border-bottom: 1px solid #eaecf0;
}

.ia-fact-table-label {
  width: 112px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.5;
  text-align: left;
  color: #667085;
  background: #f8fafc;
}

.ia-fact-table-cell {
  background: #ffffff;
}

.ia-fact-table tr:last-child .ia-fact-table-label,
.ia-fact-table tr:last-child .ia-fact-table-cell {
  border-bottom: 0;
}

.ia-fact-table tr > :last-child {
  border-right: 0;
}

.ia-fact-table-value {
  display: block;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.7;
  color: #101828;
  white-space: pre-wrap;
  word-break: break-word;
}

.ia-fact-table-value--placeholder {
  font-weight: 500;
  color: #98a2b3;
}

.ia-module-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.ia-module-card {
  padding: 16px;
}

.ia-module-title {
  margin: 0 0 8px;
  font-size: 16px;
  color: #101828;
}

.ia-module-note {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: #475467;
}

.ia-timeline {
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
}

.ia-timeline-card {
  padding: 16px;
  cursor: pointer;
  transition: transform 120ms ease, box-shadow 120ms ease, border-color 120ms ease;
}

.ia-timeline-card:hover {
  transform: translateY(-1px);
  box-shadow: 0 10px 18px rgba(15, 23, 42, 0.08);
}

.ia-timeline-card--preview {
  cursor: default;
  border-style: dashed;
  border-color: #98a2b3;
  background: linear-gradient(180deg, #fff7ed 0%, #f8fafc 100%);
}

.ia-timeline-card--preview:hover {
  transform: none;
  box-shadow: none;
}

.ia-timeline-card--primary,
.ia-timeline-card--current {
  border-color: #7dd3fc;
  background: linear-gradient(180deg, #f0f9ff 0%, #f8fafc 100%);
}

.ia-mini-badge--preview {
  color: #9a3412;
  background: #ffedd5;
  border-color: #fdba74;
}

.ia-timeline-top,
.ia-timeline-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.ia-timeline-top {
  margin-bottom: 10px;
}

.ia-timeline-title {
  font-size: 15px;
  font-weight: 700;
  color: #101828;
}

.ia-timeline-meta {
  font-size: 13px;
  color: #475467;
}

.ia-timeline-meta--dates {
  margin-top: 12px;
  color: #667085;
}

.ia-state,
.ia-empty {
  padding: 18px;
  border-radius: 14px;
  background: #f8fafc;
  color: #475467;
  border: 1px dashed #d0d5dd;
}

.ia-state--error {
  color: #b42318;
  background: #fef3f2;
  border-color: #fecdca;
}

.ia-empty strong {
  display: block;
  margin-bottom: 8px;
  color: #101828;
}

.ia-empty p {
  margin: 0;
  line-height: 1.6;
}

.ia-empty-debug {
  margin-top: 8px;
  font-size: 12px;
  color: #667085;
}

.ia-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(15, 23, 42, 0.48);
}

.ia-modal {
  width: min(720px, 100%);
  max-height: calc(100vh - 48px);
  overflow: auto;
  border-radius: 18px;
  background: #ffffff;
  border: 1px solid #dbe4ee;
  box-shadow: 0 22px 48px rgba(15, 23, 42, 0.2);
  padding: 22px;
}

.ia-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.ia-modal-title {
  margin: 0;
  font-size: 22px;
  color: #0f172a;
}

.ia-modal-description {
  margin: 8px 0 0;
  font-size: 14px;
  line-height: 1.6;
  color: #475467;
}

.ia-modal-close {
  appearance: none;
  border: 0;
  background: transparent;
  font-size: 28px;
  line-height: 1;
  color: #667085;
  cursor: pointer;
}

.ia-modal-body {
  margin-top: 18px;
}

.ia-modal-grid,
.ia-modal-facts {
  display: grid;
  gap: 12px;
}

.ia-modal-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.ia-modal-option,
.ia-modal-fact-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 14px;
  border: 1px solid #dbe4ee;
  background: #f8fafc;
}

.ia-modal-option {
  appearance: none;
  text-align: left;
  cursor: pointer;
}

.ia-modal-option:hover {
  border-color: #7dd3fc;
  background: #f0f9ff;
}

.ia-modal-option-title {
  font-size: 16px;
  color: #101828;
}

.ia-modal-option-note,
.ia-modal-paragraph {
  font-size: 14px;
  line-height: 1.7;
  color: #475467;
}

.ia-modal-paragraph--error {
  color: #b42318;
}

.ia-modal-copy {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 14px;
}

.ia-toggle-row {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid #dbe4ee;
  background: #f8fafc;
  color: #101828;
  font-size: 14px;
  font-weight: 700;
}

.ia-action:disabled,
.ia-modal-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.ia-toggle-row input {
  accent-color: #155eef;
}

.ia-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 20px;
}

.ia-modal-btn {
  appearance: none;
  border-radius: 12px;
  padding: 10px 14px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.ia-modal-btn--ghost {
  border: 1px solid #d0d5dd;
  color: #344054;
  background: #ffffff;
}

.ia-modal-btn--primary {
  border: 0;
  color: #ffffff;
  background: linear-gradient(135deg, #0f766e, #155eef);
}

@media (max-width: 1200px) {
  .ia-case-head__facts,
  .ia-master-grid,
  .ia-fact-grid,
  .ia-modal-grid,
  .ia-modal-facts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .ia-card,
  .ia-card--execution {
    padding: 16px;
  }

  .ia-card--case-head {
    padding: 16px;
  }

  .ia-card--summary {
    padding: 14px 16px 12px;
  }

  .ia-case-head__top {
    flex-direction: column;
  }

  .ia-case-head__title {
    font-size: 19px;
  }

  .ia-summary-title {
    font-size: 17px;
  }

  .ia-identity-head {
    flex-direction: column;
  }

  .ia-identity-title {
    font-size: 19px;
  }

  .ia-section-head {
    flex-direction: column;
  }

  .ia-preview-banner,
  .ia-modal-head,
  .ia-modal-actions {
    flex-direction: column;
    align-items: stretch;
  }

  .ia-master-grid,
  .ia-case-head__facts,
  .ia-fact-grid,
  .ia-module-grid,
  .ia-timeline,
  .ia-modal-grid,
  .ia-modal-facts {
    grid-template-columns: minmax(0, 1fr);
  }

  .ia-modal-backdrop {
    padding: 14px;
  }

  .ia-modal {
    padding: 18px;
  }

  .ia-fact-table {
    min-width: 720px;
  }
}
</style>