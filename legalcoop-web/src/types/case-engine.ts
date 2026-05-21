/**
 * 沉浸式业务调度引擎 — 类型定义
 * Immersive Business Engine type contracts
 */

// ── 统一枚举 ──
export type AgencyScope = 'FULL_PROCESS' | 'STAGE_PROCESS' | 'MATTER_PROCESS'
export type CaseType = AgencyScope | 'SINGLE_MATTER'
export type BaseStatus = 'HAS_ENFORCEMENT_BASIS' | 'NO_ENFORCEMENT_BASIS'
export type CurrentProcedureNode = 'FRONTEND_ACTIVE' | 'NONLITIGATION_ACTIVE' | 'LITIGATION_ACTIVE' | 'ARBITRATION_ACTIVE' | 'PRE_EXECUTION_READY' | 'EXECUTION_ACTIVE' | 'SPECIAL_SERVICE_ACTIVE'
export type CurrentTrackCode = 'FRONTEND' | 'EXECUTION_PREP' | 'EXECUTION' | 'SPECIAL_SERVICE'
export type ExecutionProcedureStatus = 'READY_TO_APPLY' | 'ACTIVE_FIRST' | 'SPECIAL_SERVICE'
export type IntakeMode = 'QUICK' | 'STANDARD' | 'PROFESSIONAL'
export type SectionStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'ERROR'
export type CardState = 'default' | 'hover' | 'active' | 'selected' | 'disabled' | 'invalid'
export type SubmitIntent = 'GO_BATTLE_CENTER' | 'GO_MATTER_PANEL' | 'CONTINUE_APPEND' | 'RETURN_LIST'
export type DraftSaveState = 'IDLE' | 'SAVING' | 'SAVED' | 'CONFLICT' | 'FAILED'
export type EnginePhase = 'CONFIG' | 'WORKSPACE' | 'CHECKOUT' | 'SUBMITTING' | 'SUCCESS'
export type AmountValueType = 'EXACT' | 'ESTIMATE'
export type PartyRole = 'CLIENT' | 'APPLICANT' | 'RESPONDENT' | 'THIRD_PARTY' | 'OUTSIDER' | 'GUARANTOR' | 'RELATED_ENTITY'
export type AssetCategory = 'REAL_ESTATE' | 'VEHICLE' | 'BANK_DEPOSIT' | 'EQUITY_SECURITIES' | 'DUE_RECEIVABLE' | 'INCOME' | 'NETWORK_ACCOUNT' | 'OTHER_ASSET'

// ── 新增枚举：证件类型和线索来源 ──
export type IdType = 'ID_CARD' | 'BUSINESS_LICENSE' | 'PASSPORT' | 'OTHER_ID'
export type ClueSourceCategory = 'PARTY_PROVIDED' | 'COURT_PUBLIC' | 'LAWYER_SURVEY' | 'THIRD_PARTY_PLATFORM' | 'OTHER'

// ── 案件结案规则 ──
/** 全流程=阶段推进结果；单一事项=事项完成 */
export type CaseCloseRule = 'STAGE_PROGRESSION' | 'ITEM_COMPLETION'
/** 事项完成状态 */
export type ItemCompletionStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'

/** 事项包快照：主事项集合 + 状态 + 结案规则 */
export interface ItemPackSummary {
  mainItemCodes: string[]
  /** 兼容字段：历史数据仍可能使用单主事项 */
  mainItemCode?: string
  /** 兼容字段：历史数据仍可能使用附属事项 */
  subItemCodes?: string[]
  closeRule: CaseCloseRule
  collectionGoal: boolean
  itemStatuses: Record<string, ItemCompletionStatus>
}

/** 案件类型转换记录（单一事项→全流程派生新案） */
export interface CaseConversionRecord {
  fromCaseId: string
  toCaseId: string
  convertedAt: string
  reason: string
}

// ── 引擎配置相 ──
export interface EngineConfigState {
  caseType?: CaseType
  baseStatus?: BaseStatus
  currentProcedureNode?: CurrentProcedureNode
  currentTrackCode?: CurrentTrackCode
  executionProcedureStatus?: ExecutionProcedureStatus
  agencyStage?: string
  processEntryStage?: string
  agencyMatter?: string
  mainItemCodes: string[]
  /** 兼容字段：提交给旧后端时的主事项 */
  mainItemCode?: string
  /** 兼容字段：提交给旧后端时的附属事项 */
  subItemCodes: string[]
  intakeMode?: IntakeMode
}

function normalizeToken(value?: string) {
  return String(value || '').trim().toUpperCase()
}

export function normalizeEngineCaseType(value?: string): AgencyScope | '' {
  const token = normalizeToken(value)
  if (token === 'SINGLE_MATTER') return 'MATTER_PROCESS'
  if (token === 'FULL_PROCESS' || token === 'STAGE_PROCESS' || token === 'MATTER_PROCESS') {
    return token as AgencyScope
  }
  return ''
}

export function getEngineAgencyStage(config: Pick<EngineConfigState, 'agencyStage' | 'processEntryStage'>): string | undefined {
  const normalized = normalizeToken(config.agencyStage || config.processEntryStage)
  return normalized || undefined
}

export function getEngineAgencyMatter(
  config: Pick<EngineConfigState, 'agencyMatter' | 'mainItemCodes' | 'mainItemCode' | 'subItemCodes'>,
): string | undefined {
  const firstSelected = Array.isArray(config.mainItemCodes) && config.mainItemCodes.length > 0
    ? config.mainItemCodes[0]
    : config.agencyMatter || config.mainItemCode || (config.subItemCodes || [])[0]
  const normalized = normalizeToken(firstSelected)
  return normalized || undefined
}

export function resolveEngineAgencyScope(
  config: Pick<EngineConfigState, 'caseType' | 'baseStatus' | 'agencyStage' | 'processEntryStage' | 'agencyMatter' | 'mainItemCodes' | 'mainItemCode' | 'subItemCodes'>,
): AgencyScope | '' {
  const explicitScope = normalizeEngineCaseType(config.caseType)
  const baseStatus = normalizeToken(config.baseStatus)
  const agencyStage = getEngineAgencyStage(config)
  const agencyMatter = getEngineAgencyMatter(config)

  if (explicitScope === 'FULL_PROCESS' && !baseStatus) {
    if (agencyStage) return 'STAGE_PROCESS'
    if (agencyMatter) return 'MATTER_PROCESS'
  }
  if (explicitScope) return explicitScope
  if (baseStatus) return 'FULL_PROCESS'
  if (agencyStage) return 'STAGE_PROCESS'
  if (agencyMatter) return 'MATTER_PROCESS'
  return ''
}

export type LegacyCaseCategoryCode = 'EXECUTION' | 'LITIGATION_EXECUTION' | 'ARBITRATION_EXECUTION' | 'NON_LITIGATION_EXECUTION'
export type RecommendedProceedingFamily = 'EXECUTION' | null
type ExecutionActiveMainStatus =
  | 'EXECUTION_APPLICATION'
  | 'FIRST_ENFORCEMENT'
  | 'POST_TERMINATION_THIS_TIME_MANAGING'
  | 'RESTORED_ENFORCEMENT'
  | 'POST_TERMINATED_EXECUTION'

export interface CurrentProcedureLegacyCompatInput {
  agencyScope?: AgencyScope | ''
  currentProcedureNode?: CurrentProcedureNode | ''
  currentTrackCode?: CurrentTrackCode | ''
  executionProcedureStatus?: ExecutionProcedureStatus | ''
  agencyStage?: string
  processEntryStage?: string
  agencyMatter?: string
  agencyMatterFamily?: string | null
}

export interface CurrentProcedureLegacyCompatResult {
  currentTrackCode: CurrentTrackCode
  executionProcedureStatus?: ExecutionProcedureStatus
  baseStatus?: BaseStatus
  agencyStage?: string
  caseCategory: LegacyCaseCategoryCode
  mainStatusCode: string
  lawyerEntryStageCode: string
  stageCode: string
  shouldRequireLegalBasis: boolean
  allowExecutionCourt: boolean
  allowExecutionCaseNo: boolean
  recommendPrimaryProceeding: boolean
  recommendedProceedingFamily: RecommendedProceedingFamily
}

const MAIN_STATUS_TO_ENTRY_STAGE = {
  PRE_PROCEDURE_NOT_STARTED: 'PRE_PROCEDURE_NOT_STARTED_ENTRY',
  PRE_PROCEDURE_ONGOING: 'PRE_PROCEDURE_ONGOING_ENTRY',
  PRE_EXECUTION: 'PRE_EXECUTION_ENTRY',
  EXECUTION_APPLICATION: 'EXECUTION_APPLICATION_ENTRY',
  FIRST_ENFORCEMENT: 'FIRST_ENFORCEMENT_ENTRY',
  POST_TERMINATION_THIS_TIME_MANAGING: 'POST_TERMINATION_THIS_TIME_MANAGING_ENTRY',
  RESTORED_ENFORCEMENT: 'RESTORED_ENFORCEMENT_ENTRY',
  POST_TERMINATED_EXECUTION: 'POST_TERMINATED_EXECUTION_ENTRY',
} as const

const MAIN_STATUS_TO_STAGE_CODE = {
  PRE_PROCEDURE_NOT_STARTED: 'PRE_LIT_PREP',
  PRE_PROCEDURE_ONGOING: 'PRE_LIT_PREP',
  PRE_EXECUTION: 'PRE_EXEC_REVIEW',
  EXECUTION_APPLICATION: 'APPLY_EXEC',
  FIRST_ENFORCEMENT: 'FIRST_EXEC',
  POST_TERMINATION_THIS_TIME_MANAGING: 'FIRST_EXEC',
  RESTORED_ENFORCEMENT: 'RESUME_EXEC',
  POST_TERMINATED_EXECUTION: 'CLOSED',
} as const

function resolveTrackCodeForNode(node?: CurrentProcedureNode | ''): CurrentTrackCode {
  switch (node) {
    case 'NONLITIGATION_ACTIVE':
    case 'LITIGATION_ACTIVE':
    case 'ARBITRATION_ACTIVE':
      return 'FRONTEND'
    case 'PRE_EXECUTION_READY':
      return 'EXECUTION_PREP'
    case 'EXECUTION_ACTIVE':
      return 'EXECUTION'
    case 'SPECIAL_SERVICE_ACTIVE':
      return 'SPECIAL_SERVICE'
    case 'FRONTEND_ACTIVE':
    default:
      return 'FRONTEND'
  }
}

function resolveExecutionProcedureStatusForNode(
  node?: CurrentProcedureNode | '',
  explicitStatus?: ExecutionProcedureStatus | '',
): ExecutionProcedureStatus | undefined {
  const normalized = normalizeToken(explicitStatus)
  if (normalized === 'READY_TO_APPLY' || normalized === 'ACTIVE_FIRST' || normalized === 'SPECIAL_SERVICE') {
    return normalized as ExecutionProcedureStatus
  }
  switch (node) {
    case 'PRE_EXECUTION_READY':
      return 'READY_TO_APPLY'
    case 'EXECUTION_ACTIVE':
      return 'ACTIVE_FIRST'
    case 'SPECIAL_SERVICE_ACTIVE':
      return 'SPECIAL_SERVICE'
    default:
      return undefined
  }
}

function resolveExecutionActiveMainStatus(
  agencyScope?: AgencyScope | '',
  agencyStage?: string,
  processEntryStage?: string,
): ExecutionActiveMainStatus {
  if (normalizeEngineCaseType(agencyScope) !== 'STAGE_PROCESS') {
    return 'FIRST_ENFORCEMENT'
  }
  const normalized = normalizeToken(agencyStage || processEntryStage)
  if (
    normalized === 'EXECUTION_APPLICATION'
    || normalized === 'FIRST_ENFORCEMENT'
    || normalized === 'POST_TERMINATION_THIS_TIME_MANAGING'
    || normalized === 'RESTORED_ENFORCEMENT'
    || normalized === 'POST_TERMINATED_EXECUTION'
  ) {
    return normalized as ExecutionActiveMainStatus
  }
  return 'FIRST_ENFORCEMENT'
}

function deriveMatterCaseCategory(agencyMatterFamily?: string | null): LegacyCaseCategoryCode {
  const normalized = normalizeToken(agencyMatterFamily || undefined)
  if (normalized === 'EXECUTION') return 'EXECUTION'
  if (normalized === 'ARBITRATION') return 'ARBITRATION_EXECUTION'
  if (normalized === 'NON_LITIGATION' || normalized === 'NONLITIGATION' || normalized === 'NON_LIT' || normalized === 'NONLIT') {
    return 'NON_LITIGATION_EXECUTION'
  }
  return 'LITIGATION_EXECUTION'
}

export function mapCurrentProcedureNodeToLegacyCompat(
  input: CurrentProcedureLegacyCompatInput,
): CurrentProcedureLegacyCompatResult {
  const agencyScope = normalizeEngineCaseType(input.agencyScope)
  const currentProcedureNode = normalizeToken(input.currentProcedureNode) as CurrentProcedureNode | ''
  const resolvedTrackCode = resolveTrackCodeForNode(currentProcedureNode)
  const executionProcedureStatus = resolveExecutionProcedureStatusForNode(currentProcedureNode, input.executionProcedureStatus)

  const base = {
    currentTrackCode: resolvedTrackCode,
    executionProcedureStatus,
    baseStatus: undefined as BaseStatus | undefined,
    agencyStage: undefined as string | undefined,
    caseCategory: 'LITIGATION_EXECUTION' as LegacyCaseCategoryCode,
    mainStatusCode: 'PRE_PROCEDURE_NOT_STARTED',
    lawyerEntryStageCode: MAIN_STATUS_TO_ENTRY_STAGE.PRE_PROCEDURE_NOT_STARTED,
    stageCode: MAIN_STATUS_TO_STAGE_CODE.PRE_PROCEDURE_NOT_STARTED,
    shouldRequireLegalBasis: false,
    allowExecutionCourt: false,
    allowExecutionCaseNo: false,
    recommendPrimaryProceeding: false,
    recommendedProceedingFamily: null as RecommendedProceedingFamily,
  }

  if (currentProcedureNode === 'NONLITIGATION_ACTIVE') {
    return {
      ...base,
      baseStatus: agencyScope === 'FULL_PROCESS' ? 'NO_ENFORCEMENT_BASIS' : undefined,
      agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_PROCEDURE_ONGOING' : undefined,
      caseCategory: 'NON_LITIGATION_EXECUTION',
      mainStatusCode: 'PRE_PROCEDURE_ONGOING',
      lawyerEntryStageCode: MAIN_STATUS_TO_ENTRY_STAGE.PRE_PROCEDURE_ONGOING,
      stageCode: MAIN_STATUS_TO_STAGE_CODE.PRE_PROCEDURE_ONGOING,
    }
  }

  if (currentProcedureNode === 'LITIGATION_ACTIVE') {
    return {
      ...base,
      baseStatus: agencyScope === 'FULL_PROCESS' ? 'NO_ENFORCEMENT_BASIS' : undefined,
      agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_PROCEDURE_ONGOING' : undefined,
      caseCategory: 'LITIGATION_EXECUTION',
      mainStatusCode: 'PRE_PROCEDURE_ONGOING',
      lawyerEntryStageCode: MAIN_STATUS_TO_ENTRY_STAGE.PRE_PROCEDURE_ONGOING,
      stageCode: MAIN_STATUS_TO_STAGE_CODE.PRE_PROCEDURE_ONGOING,
    }
  }

  if (currentProcedureNode === 'ARBITRATION_ACTIVE') {
    return {
      ...base,
      baseStatus: agencyScope === 'FULL_PROCESS' ? 'NO_ENFORCEMENT_BASIS' : undefined,
      agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_PROCEDURE_ONGOING' : undefined,
      caseCategory: 'ARBITRATION_EXECUTION',
      mainStatusCode: 'PRE_PROCEDURE_ONGOING',
      lawyerEntryStageCode: MAIN_STATUS_TO_ENTRY_STAGE.PRE_PROCEDURE_ONGOING,
      stageCode: MAIN_STATUS_TO_STAGE_CODE.PRE_PROCEDURE_ONGOING,
    }
  }

  if (currentProcedureNode === 'PRE_EXECUTION_READY') {
    return {
      ...base,
      baseStatus: agencyScope === 'FULL_PROCESS' ? 'HAS_ENFORCEMENT_BASIS' : undefined,
      agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_EXECUTION' : undefined,
      caseCategory: 'EXECUTION',
      mainStatusCode: 'PRE_EXECUTION',
      lawyerEntryStageCode: MAIN_STATUS_TO_ENTRY_STAGE.PRE_EXECUTION,
      stageCode: MAIN_STATUS_TO_STAGE_CODE.PRE_EXECUTION,
      shouldRequireLegalBasis: true,
    }
  }

  if (currentProcedureNode === 'EXECUTION_ACTIVE') {
    const executionMainStatus = resolveExecutionActiveMainStatus(
      agencyScope,
      input.agencyStage,
      input.processEntryStage,
    )
    return {
      ...base,
      currentTrackCode: 'EXECUTION',
      executionProcedureStatus: executionProcedureStatus || 'ACTIVE_FIRST',
      baseStatus: agencyScope === 'FULL_PROCESS' ? 'HAS_ENFORCEMENT_BASIS' : undefined,
      agencyStage: agencyScope === 'STAGE_PROCESS' ? executionMainStatus : undefined,
      caseCategory: 'EXECUTION',
      mainStatusCode: executionMainStatus,
      lawyerEntryStageCode: MAIN_STATUS_TO_ENTRY_STAGE[executionMainStatus],
      stageCode: MAIN_STATUS_TO_STAGE_CODE[executionMainStatus],
      shouldRequireLegalBasis: executionMainStatus === 'EXECUTION_APPLICATION' || executionMainStatus === 'FIRST_ENFORCEMENT' || executionMainStatus === 'RESTORED_ENFORCEMENT',
      allowExecutionCourt: true,
      allowExecutionCaseNo: true,
      recommendPrimaryProceeding: true,
      recommendedProceedingFamily: 'EXECUTION',
    }
  }

  if (currentProcedureNode === 'SPECIAL_SERVICE_ACTIVE') {
    return {
      ...base,
      currentTrackCode: 'SPECIAL_SERVICE',
      executionProcedureStatus: executionProcedureStatus || 'SPECIAL_SERVICE',
      caseCategory: deriveMatterCaseCategory(input.agencyMatterFamily || input.agencyMatter || null),
    }
  }

  return {
    ...base,
    baseStatus: agencyScope === 'FULL_PROCESS' ? 'NO_ENFORCEMENT_BASIS' : undefined,
    agencyStage: agencyScope === 'STAGE_PROCESS' ? 'PRE_PROCEDURE_NOT_STARTED' : undefined,
    caseCategory: 'LITIGATION_EXECUTION',
  }
}

export interface StageOption {
  code: string
  name: string
  desc?: string
  icon?: string
  tags?: string[]
}

export interface ItemOption {
  code: string
  name: string
  desc?: string
  icon?: string
  tags?: string[]
  disabled?: boolean
  reason?: string
}

/** 主事项→附属事项组合规则 */
export interface ComboRule {
  mainItemCode: string
  validSubCodes: string[]
}

/** 阶段历史条目：记录每次阶段变迁 */
export interface StageHistoryEntry {
  fromStage: string | null
  toStage: string
  changedAt: string
  reason: string
}

// ── 填报相 ──
export interface SectionDef {
  key: string
  title: string
  icon?: string
  status: SectionStatus
  errorCount?: number
}

export interface PartyItem {
  role: PartyRole
  name: string
  idType?: IdType  // 新增：证件类型
  idNumber: string
  phone: string
  address: string
  baseCategoryCode?: string
  mainProcedureCode?: string
  subProcedureCode?: string
  procedureRoleCode?: string
  relationTags?: string[]
  isLegalPerson?: boolean
  matchedHistoryId?: string
}

export interface ClaimItem {
  id: string
  category: string
  label: string
  amountMode: 'FIXED' | 'RATE_CALC'
  valueType: AmountValueType
  amount: string
  note: string
}

export interface ClueItem {
  category: string
  detail: string
  source: string
  sourceCategory?: ClueSourceCategory  // 新增：线索来源大类
  sourceRemark?: string                // 新增：线索来源说明
}

export interface AssetItem {
  id: string
  category: AssetCategory
  description: string
  estimatedValue: string
  location: string
  note: string
}

export interface MaterialItem {
  id: string
  name: string
  type: string
  fileUrl: string
  note: string
}

// ── 终审 ──
export interface TaskPreview {
  total: number
  templates: string[]
}

export interface QuotaInfo {
  currentUsed: number
  total: number
  willConsume: number
}

export interface ValidationItem {
  section: string
  field: string
  message: string
  severity: 'error' | 'warning'
}

// ── 里程碑 ──
export interface MilestoneData {
  caseId?: string
  caseNo: string
  caseType: CaseType
  stageOrItem: string
  initializedTasks: number
  battleCenterReady: boolean
  nextRoute?: string
  submitIntent?: SubmitIntent
}

// ── 页面级状态 ──
export interface CreateCasePageState {
  phase: EnginePhase
  configLocked: boolean
  config: EngineConfigState
  formModel: Record<string, any>
  sectionStatuses: Record<string, SectionStatus>
  draft: {
    id?: string
    version?: number
    state: DraftSaveState
    lastSavedAt?: string
  }
}

// ── 作战中心 ──

/** 作战中心角色视角 */
export type BattleRole = 'LEADER' | 'ENFORCEMENT_LAWYER' | 'ASSISTANT' | 'LITIGATION_LAWYER'
/** 阻塞/风险来源 */
export type IssueSource = 'HUMAN_REPORTED' | 'SYSTEM_IDENTIFIED'
/** 阻塞严重级别 */
export type IssueSeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'

/** 阻塞项 */
export interface BlockerItem {
  id: string
  source: IssueSource
  severity: IssueSeverity
  title: string
  description: string
  reportedAt: string
  reportedBy?: string
  resolved: boolean
  resolvedAt?: string
}

/** 风险项 */
export interface RiskItem {
  id: string
  source: IssueSource
  severity: IssueSeverity
  title: string
  description: string
  identifiedAt: string
  mitigation?: string
}

/** 当前阶段态势目标 */
export interface SituationObjective {
  stage: string
  stageLabel: string
  primaryGoal: string
  subGoals: string[]
  deadline?: string
  completionRate: number
}

/** 高频快捷动作 */
export interface QuickAction {
  code: string
  label: string
  icon?: string
  category: 'STAGE_ADVANCE' | 'TASK_CREATE' | 'DOCUMENT' | 'COMMUNICATION' | 'APPROVAL'
  roleRequired?: BattleRole[]
  disabled?: boolean
  disabledReason?: string
}

/** 作战任务条目 */
export interface BattleTaskItem {
  id: string
  title: string
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'OVERDUE' | 'BLOCKED'
  assignee?: string
  deadline?: string
  priority: 'HIGH' | 'MEDIUM' | 'LOW'
  category: string
}

/** 决策记录 */
export interface DecisionRecord {
  id: string
  title: string
  type: 'STRATEGY' | 'RESOURCE' | 'RISK_RESPONSE' | 'STAGE_DECISION'
  status: 'PROPOSED' | 'APPROVED' | 'EXECUTED' | 'DEFERRED'
  decidedBy?: string
  decidedAt?: string
  description: string
}

/** 沉淀日志条目 */
export interface SedimentLogEntry {
  id: string
  type: 'OPERATION' | 'STAGE_CHANGE' | 'TASK_COMPLETE' | 'DOCUMENT_UPLOAD' | 'DECISION' | 'COMMENT'
  content: string
  operator: string
  createdAt: string
}

/** 关键数据聚合块 */
export interface KeyDataBlock {
  code: string
  label: string
  value: string | number
  unit?: string
  trend?: 'UP' | 'DOWN' | 'STABLE'
  highlight?: boolean
}

// ── API 请求 / 响应 ──
export interface CreateByEngineRequest {
  caseType: AgencyScope
  agencyScope: AgencyScope
  baseStatus?: BaseStatus
  agencyStage?: string
  agencyMatter?: string
  processEntryStage?: string
  currentStage: string
  stageHistory: StageHistoryEntry[]
  mainItemCodes?: string[]
  mainItemCode?: string
  subItemCodes?: string[]
  closeRule: CaseCloseRule
  collectionGoal: boolean
  itemPack?: ItemPackSummary
  intakeMode: IntakeMode
  submitIntent: SubmitIntent
  basicInfo: Record<string, unknown>
  parties: unknown[]
  businessProfile: Record<string, unknown>
  clues: unknown[]
  assets: unknown[]
  amounts: Record<string, unknown>
  materials: unknown[]
  draftId?: string
  draftVersion?: number
}

export interface CreateByEngineResponse {
  caseId: string
  caseNo: string
  caseType: CaseType
  stageOrMainItem: string
  nextRoute: string
  taskInit: { initialized: boolean; count: number }
  battleCenterInit: boolean
  submitIntent?: SubmitIntent
}
