/**
 * Case & Clue API types matching backend DTOs.
 * Per docs/14-api-freeze-sheet.md §5.2–5.3 and §3.1.
 */

import type {
  BaseStatus,
  CurrentProcedureNode,
  CurrentTrackCode,
  ExecutionProcedureStatus,
} from './case-engine'

export interface PageDTO<T> {
  pageNo: number
  pageSize: number
  total: number
  items: T[]
}

export interface OwnerDTO {
  id: string
  name: string
}

export interface CaseListItemDTO {
  id: string
  caseNo: string
  caseName: string
  stageCode: string
  status: string
  riskLevel: string
  principalAmount: string
  executionTotalAmount?: string | null
  amountSummary?: CaseAmountSummarySnapshot | null
  owner: OwnerDTO | null
  clientName: string | null
  clientVisible: boolean
  intakeDate?: string | null
  updatedAt: string
  caseType?: string
  caseCategory?: string | null
  applicantName?: string | null
  applicantNames?: string[] | null
  applicantCount?: number
  respondentName?: string | null
  respondentNames?: string[] | null
  respondentCount?: number
  managerLawyer?: string | null
  supervisingLawyerName?: string | null
  leadLawyerName?: string | null
  sourceLawyerName?: string | null
  assistantLawyerName?: string | null
  assistantLawyerNames?: string[] | null
  latestProgress?: string | null
  recoveredAmount?: string | null
  filingCourt?: string | null
  relatedCaseNo?: string | null
  executionBasisNo?: string | null
  closedAt?: string | null
  archivedAt?: string | null
  processStage?: string
  closeType?: string | null
  lifecycleStatus?: string
  handlingStatus?: string | null
  handlingStatusLabel?: string | null
  lastActivityAt?: string | null
  stalledSince?: string | null
  mainStatusCode?: string
  preProcedureTypeCode?: string | null
  executionProgressStatusCode?: string | null
  executionCloseTypeCode?: string | null
  terminationReasonCode?: string | null
  lawyerEntryStageCode?: string | null
  isRecoverable?: boolean
  stageData?: Record<string, unknown> | string | null
}

export interface CaseDetailDTO {
  caseId: string
  caseNo: string
  caseName: string
  stageCode: string
  status: string
  lifecycleStatus?: string
  handlingStatus?: string | null
  handlingStatusLabel?: string | null
  lastActivityAt?: string | null
  stalledSince?: string | null
  riskLevel: string
  caseType: string
  agencyScope?: string | null
  baseStatus?: BaseStatus | null
  agencyStage?: string | null
  agencyMatter?: string | null
  autoCaseTrack?: string | null
  caseCategory?: string | null
  principalAmount: string
  clientName: string | null
  managerLawyer: string | null
  managerLawyerId?: string | null
  filingCourt: string | null
  respondentsCount: number
  assetClueCount: number
  evidenceCount: number
  clientVisible: boolean
  createdAt: string
  updatedAt: string
  stageData?: Record<string, unknown> | string | null
  rejectReason?: string | null
  processStage?: string
  closeType?: string | null
  mainStatusCode?: string
  preProcedureTypeCode?: string | null
  procedureCategoryL2?: string | null
  executionProgressStatusCode?: string | null
  executionCloseTypeCode?: string | null
  terminationReasonCode?: string | null
  lawyerEntryStageCode?: string | null
  isRecoverable?: boolean
  triggerDocType?: string | null
  triggerDocNo?: string | null
  triggerDocDate?: string | null
  matterRecalc?: MatterRecalcResult | null
  causeOfAction?: string | null
  intakeDate?: string | null
  calculationBaseDate?: string | null
  caseDeveloper?: string | null
  specialGoals?: string | null
  relatedCaseNo?: string | null
  creditorDocType?: string | null
  caseSourceStatus?: string | null
  applicantSameAsClient?: boolean
  interestAmount?: string | null
  penaltyAmount?: string | null
  delayInterestAmount?: string | null
  otherFeeAmount?: string | null
  executionTotalAmount?: string | null
  amountSourceType?: string | null
  amountSourceNote?: string | null
  amountSummary?: CaseAmountSummarySnapshot | null
  executionBasisType?: string | null
  executionBasisTypeLabel?: string | null
  executionBasisDocType?: string | null
  executionBasisDocTypeLabel?: string | null
  executionBasisName?: string | null
  executionBasisNo?: string | null
  dueDiligenceMemo?: string | null
  legalBasis?: Record<string, unknown> | null
  claimItems?: ClaimItemInput[]
  currencyCode?: string
}

export interface CaseAmountSummaryDisplay {
  principalAmount?: number | string | null
  interestAmount?: number | string | null
  penaltyAmount?: number | string | null
  delayInterestAmount?: number | string | null
  otherFeeAmount?: number | string | null
  executionTotalAmount?: number | string | null
  calculationBaseDate?: string | null
}

export interface CaseAmountSummaryDetailed {
  principalAmount?: number | string | null
  generalInterestAmount?: number | string | null
  overdueInterestAmount?: number | string | null
  penaltyAmount?: number | string | null
  delayOrdinaryInterestAmount?: number | string | null
  doubledDelayInterestAmount?: number | string | null
  realizationCostAmount?: number | string | null
  proceedingsCostAmount?: number | string | null
  executionCostAmount?: number | string | null
  otherCostAmount?: number | string | null
  otherFeeAmount?: number | string | null
  executionTotalAmount?: number | string | null
}

export interface CaseAmountSummarySnapshot {
  version?: number
  sourceType?: string | null
  sourceNote?: string | null
  calculationBaseDate?: string | null
  display?: CaseAmountSummaryDisplay | null
  detailed?: CaseAmountSummaryDetailed | null
  sources?: Record<string, string> | null
  claimCategories?: Record<string, number> | null
  engineRefs?: {
    interestCalcRunId?: string | null
    delayCalcRunId?: string | null
  } | null
}

export interface CaseCurrentStatusDTO {
  caseId: string
  mainStatusCode: string
  preProcedureTypeCode?: string | null
  executionProgressStatusCode?: string | null
  executionCloseTypeCode?: string | null
  terminationReasonCode?: string | null
  lawyerEntryStageCode?: string | null
  isRecoverable?: boolean
  updatedAt?: string | null
  updatedBy?: string | null
}

export interface MatterRecalcResult {
  caseType: string
  currentMatterCodes?: string[]
  currentMatterCode?: string | null
  allowedMatterCodes?: string[]
  currentMatterCodeInvalid?: boolean
  removedMatterCodes?: string[]
  previousMatterCode?: string | null
  currentMainItemCode: string | null
  allowedMainItemCodes: string[]
  currentMainItemCodeInvalid: boolean
  subItemsTrimmed: boolean
  cleared: boolean
  previousMainItemCode: string | null
  skipped: boolean
}

export interface CaseOverviewDTO {
  caseId: string
  caseNo: string
  caseName: string
  stageCode: string
  status: string
  lifecycleStatus?: string
  handlingStatus?: string | null
  handlingStatusLabel?: string | null
  lastActivityAt?: string | null
  stalledSince?: string | null
  riskLevel: string
  principalAmount: string
  clientName: string | null
  managerLawyer: string | null
  filingCourt: string | null
  respondentsCount: number
  assetClueCount: number
  eventCount: number
  createdAt: string
  updatedAt: string
}

export interface ClueListItemDTO {
  clueId: string
  clueType: string
  title: string
  subjectId: string | null
  subjectName: string | null
  status: string
  amount: string | null
  source: string
  evidenceLevel: string
  scoreCode: string
  discoveredAt: string | null
}

export interface TrackDTO {
  trackId: string
  type: string
  title: string
  note: string | null
  status: string
  operator: string
  relatedClueId: string | null
  createdAt: string
}

export interface ClueCreateRequest {
  clueType: string
  title?: string
  subjectId?: string
  amount?: string
  currency?: string
  source: string
  summary?: string
  discoveredAt?: string
}

export interface CluePatchRequest {
  status?: string
  summary?: string
  amount?: string
}

export interface TrackCreateRequest {
  type: string
  title: string
  note?: string
  relatedClueId?: string
}

export interface StageTransitionRequest {
  toStage: string
  closeType?: string
  triggerDocType: string
  triggerDocNo: string
  triggerDocDate: string
  remark?: string
}

export interface StageTransitionResult {
  caseId: string
  fromStage: string
  toStage: string
  closeType: string | null
  triggerDocType: string
  triggerDocNo: string
  triggerDocDate: string
  transitionId: string
  matterRecalc?: MatterRecalcResult | null
}

export interface StageTransitionHistoryItem {
  id: string
  fromStage: string
  toStage: string
  closeType: string | null
  triggerDocType: string
  triggerDocNo: string
  triggerDocDate: string
  operatorId: string
  operatorName: string
  remark: string | null
  createdAt: string
}

/**
 * ClaimItemInput — new claim item for case creation,
 * aligned with tenant_app.case_claim_items.
 */
export type AmountMode = 'FIXED' | 'RATE_CALC' | 'FORMULA'

export interface ClaimItemInput {
  itemKey?: string      // 前端联动主键
  parentInterestKey?: string // 若为加倍部分债务利息，指向对应一般利息
  doubledFollowParent?: boolean // 加倍部分债务利息是否跟随对应一般利息字段
  category: string       // e.g. PRINCIPAL, CONFIRMED_INTEREST, RATE_INTEREST, ...
  label: string          // 债权名称
  amountMode: AmountMode // 计算方式
  amount: string         // 固定金额 (FIXED mode)
  baseAmount: string     // 计息基数 (RATE_CALC mode)
  rateRefType: string    // 利率依据: DOCUMENT | LPR | BENCHMARK | CUSTOM
  rateValue: string      // 年利率 (RATE_CALC mode)
  startDate: string      // 起算日 (RATE_CALC mode)
  dueDate: string        // 暂计至 (RATE_CALC mode)
  formulaDesc: string    // 金额说明/计算说明 (FORMULA mode)
  formulaAmount: string  // 暂记金额 (FORMULA mode, optional)
  note: string           // 备注
}

export interface LegalBasisSummarySnapshot {
  sourceType?: string
  docTypeCode?: string
  issuingOrg?: string
  docNo?: string
}

export interface IntakeSnapshotCompatState {
  currentProcedureNode?: CurrentProcedureNode
  currentTrackCode?: CurrentTrackCode
  executionProcedureStatus?: ExecutionProcedureStatus
  compatDerivedBaseStatus?: BaseStatus | null
  compatDerivedAgencyStage?: string | null
  compatDerivedMainStatusCode?: string | null
  compatDerivedStageCode?: string | null
  legalBasisSummary?: LegalBasisSummarySnapshot | null
}

/**
 * 收案阶段创建案件请求。
 * 产品约束：保全信息不在收案页采集，因此此类型不包含任何 preservation 字段。
 */
export interface CaseCreateRequest {
  caseName: string
  clientName: string
  stageCode?: string
  currentProcedureNode?: CurrentProcedureNode
  currentTrackCode?: CurrentTrackCode
  executionProcedureStatus?: ExecutionProcedureStatus
  mainStatusCode?: string
  lawyerEntryStageCode?: string
  riskLevel?: string
  filingCourt?: string
  managerLawyerId?: string
  caseType?: string
  principalAmount?: string
  interestAmount?: string
  penaltyAmount?: string
  delayInterestAmount?: string
  otherFeeAmount?: string
  executionTotalAmount?: string
  calculationBaseDate?: string
  status?: string
  intakeSnapshot?: string
  basicInfo?: Record<string, unknown>
  members?: Array<Record<string, unknown>>
  subjects?: Array<Record<string, unknown>>
  amountItems?: Array<Record<string, unknown>>
  claimItems?: ClaimItemInput[]
  interestAsOfDate?: string
  clues?: Array<Record<string, unknown>>
  legalBasis?: Record<string, unknown>
  legalBasisSummary?: LegalBasisSummarySnapshot
  compatDerivedBaseStatus?: BaseStatus | null
  compatDerivedMainStatusCode?: string | null
  compatDerivedStageCode?: string | null
  feeAgreement?: Record<string, unknown>
}

export interface CaseBattleCenterMemberDTO {
  userId: string
  name: string
  memberRoleKey?: string
  role: 'MANAGER' | 'EXECUTOR' | 'ASSISTANT' | 'LITIGATOR' | string
  roleLabel?: string
  isCurrentUser?: boolean
}

export interface CaseBattleCenterDTO {
  caseInfo: {
    caseId: string
    caseNo: string
    caseName: string
    clientName: string | null
    caseType: string
    status: string
    riskLevel: string
    principalAmount: string
    managerLawyer: string | null
    filingCourt: string | null
    updatedAt: string
  }
  currentStage: {
    code: string
    label: string
  }
  kpi: {
    respondentsCount: number
    assetClueCount: number
    evidenceCount: number
    todayEvents: number
    openTasks: number
    overdueTasks: number
  }
  teamMembers?: CaseBattleCenterMemberDTO[]
  // 兼容后端两种返回：['tasks','evidence'] 或 [{ code:'tasks', label:'任务' }]
  visibleModules: Array<string | { code: string; label?: string }>
  moduleLayout: {
    left: string[]
    center: string[]
    right: string[]
  }
  // 模块状态阈值，可由后端按租户/角色下发
  moduleStatusConfig?: {
    tasksHotOverdue?: number
    minClues?: number
    minEvidence?: number
  }
}

export type RolePerspective = 'MANAGER' | 'EXECUTOR' | 'ASSISTANT' | 'LITIGATOR'
