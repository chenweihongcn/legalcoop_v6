import apiClient from './client'
import type { ApiResponse } from '../types/graph'
import type {
  PageDTO,
  CaseListItemDTO,
  CaseDetailDTO,
  CaseOverviewDTO,
  ClueListItemDTO,
  TrackDTO,
  ClueCreateRequest,
  CluePatchRequest,
  TrackCreateRequest,
  StageTransitionRequest,
  StageTransitionResult,
  StageTransitionHistoryItem,
  CaseCreateRequest,
  CaseBattleCenterDTO,
  CaseCurrentStatusDTO,
} from '../types/cases'

type ModuleStatusConfig = {
  tasksHotOverdue?: number
  minClues?: number
  minEvidence?: number
}

export interface CaseImportTemplateField {
  key: string
  label: string
  required: boolean
  requiredWhen?: string
  description: string
  example?: string
  options?: string[]
}

export interface CaseImportBatchConfig {
  agencyScope: string
  baseStatus?: string
  agencyStage?: string
  agencyMatter?: string
  defaultCaseCategory?: string
  defaultRiskLevel?: string
}

export interface CaseImportIssue {
  field: string
  message: string
  value?: string
}

export interface CaseImportRowResult {
  rowNo: number
  status: 'valid' | 'invalid'
  caseName: string
  clientName: string
  preview: {
    caseName: string
    clientName: string
    agencyScopeLabel: string
    stageOrMatterLabel: string
    caseCategoryLabel: string
    riskLevelLabel: string
    principalAmount: number
    applicantName: string
    respondentName: string
  }
  issues: CaseImportIssue[]
  warnings?: CaseImportIssue[]
}

export interface CaseImportTemplateMeta {
  version: string
  sheetName: string
  allowedExtensions: string[]
  maxFileSize: number
  maxRows: number
  fields: CaseImportTemplateField[]
  helperFields?: CaseImportTemplateField[]
  batchFields?: CaseImportTemplateField[]
  notes: string[]
}

export interface CaseImportPrecheckResult {
  templateVersion: string
  fileMeta: {
    name: string
    size: number
    ext: string
  }
  headerValidation: {
    valid: boolean
    expected: string[]
    actual: string[]
    missing: string[]
    unexpected: string[]
    misordered: Array<{ index: number; expected: string; actual: string }>
    ignoredTrailing?: string[]
  }
  fileIssues: CaseImportIssue[]
  summary: {
    totalRows: number
    validCount: number
    invalidCount: number
    fileIssueCount: number
    headerValid: boolean
    warningCount?: number
  }
  rows: CaseImportRowResult[]
  validRows: CaseImportRowResult[]
  invalidRows: CaseImportRowResult[]
}

export interface CaseImportCommitResult {
  totalRows: number
  attemptedCount: number
  successCount: number
  failedCount: number
  created: Array<{
    rowNo: number
    caseId: string | null
    caseNo: string | null
    caseName: string | null
  }>
  failedRows: CaseImportRowResult[]
  skippedInvalidRows: CaseImportRowResult[]
  precheckSummary: CaseImportPrecheckResult['summary']
}

function normalizeVisibleModules(raw: any): Array<string | { code: string; label?: string }> {
  if (!Array.isArray(raw)) return []
  return raw
    .map((m: any) => {
      if (typeof m === 'string') return m
      const code = String(m?.code || '')
      if (!code) return null
      return { code, label: m?.label ? String(m.label) : undefined }
    })
    .filter(Boolean) as Array<string | { code: string; label?: string }>
}

function normalizeModuleLayout(raw: any): { left: string[]; center: string[]; right: string[] } {
  const layout = raw || {}
  const toCodes = (v: any): string[] => Array.isArray(v) ? v.map((x: any) => String(x || '')).filter(Boolean) : []
  return {
    left: toCodes(layout.left),
    center: toCodes(layout.center),
    right: toCodes(layout.right),
  }
}

function normalizeModuleStatusConfig(raw: any): ModuleStatusConfig | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const cfg: ModuleStatusConfig = {}
  if (raw.tasksHotOverdue != null) cfg.tasksHotOverdue = Number(raw.tasksHotOverdue)
  if (raw.minClues != null) cfg.minClues = Number(raw.minClues)
  if (raw.minEvidence != null) cfg.minEvidence = Number(raw.minEvidence)
  return cfg
}

const DEV_PREVIEW_TENANT_ID = 'T-DEMO-001'

function decodeTenantTokenPayload(token: string | null): Record<string, any> | null {
  if (!token) return null
  try {
    const parts = token.split('.')
    if (parts.length < 2) return null
    const b64 = parts[1]!.replace(/-/g, '+').replace(/_/g, '/')
    const binary = atob(b64)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return null
  }
}

function shouldUsePreviewCaseCreateFallback() {
  if (typeof window === 'undefined') return false
  if (window.location.hostname !== '127.0.0.1' || !['4173', '5173'].includes(window.location.port)) return false
  const payload = decodeTenantTokenPayload(localStorage.getItem('lc_token'))
  return payload?.tenant_id === DEV_PREVIEW_TENANT_ID
}

function buildPreviewCaseDetail(req: Record<string, unknown>): CaseDetailDTO {
  const now = new Date().toISOString()
  const previewCaseId = `CASE-PREVIEW-${Math.random().toString(36).slice(2, 8).toUpperCase()}`
  const caseType = String(req.caseType || req.agencyScope || 'STAGE_PROCESS')
  const stageCode = String(req.stageCode || req.agencyStage || 'PRE_PROCEDURE_NOT_STARTED')
  const caseName = String(req.caseName || '示例建档案件')
  const clientName = String(req.clientName || '示例委托人')
  const principalAmount = String(req.principalAmount || '0')
  return {
    caseId: previewCaseId,
    caseNo: `LC-${new Date().getFullYear()}-${Date.now().toString(36).toUpperCase()}`,
    caseName,
    stageCode,
    status: String(req.status || 'ACTIVE'),
    lifecycleStatus: String(req.status || 'ACTIVE') === 'PENDING_REVIEW' ? 'INTAKE_REVIEWING' : 'PROCESSING',
    riskLevel: String(req.riskLevel || 'MEDIUM'),
    caseType,
    caseCategory: req.caseCategory ? String(req.caseCategory) : null,
    principalAmount,
    clientName,
    managerLawyer: null,
    filingCourt: req.filingCourt ? String(req.filingCourt) : null,
    respondentsCount: Array.isArray(req.subjects)
      ? req.subjects.filter((subject) => String((subject as Record<string, unknown>).type || '').toLowerCase() === 'respondent').length
      : 0,
    assetClueCount: 0,
    evidenceCount: 0,
    clientVisible: false,
    createdAt: now,
    updatedAt: now,
    processStage: req.processStage ? String(req.processStage) : undefined,
    triggerDocType: null,
    triggerDocNo: null,
    triggerDocDate: null,
  }
}

function normalizeBattleCenterDTO(raw: any): CaseBattleCenterDTO {
  return {
    ...raw,
    visibleModules: normalizeVisibleModules(raw?.visibleModules),
    moduleLayout: normalizeModuleLayout(raw?.moduleLayout),
    moduleStatusConfig: normalizeModuleStatusConfig(raw?.moduleStatusConfig),
  } as CaseBattleCenterDTO
}

/**
 * Case API per docs/14-api-freeze-sheet.md §5.2–5.3.
 */
export const caseApi = {
  async getIntakeConfig(): Promise<{
    modes: Array<{ code: string; label: string; description: string }>
    visibleFieldGroups: Record<string, string[]>
    requiredFields: Record<string, string[]>
  }> {
    const res = await apiClient.get<ApiResponse<{
      modes: Array<{ code: string; label: string; description: string }>
      visibleFieldGroups: Record<string, string[]>
      requiredFields: Record<string, string[]>
    }>>('/api/cases/intake-config')
    return res.data.data
  },

  async getStageOptions(intakeMode: string = 'STAGE_PROCESS'): Promise<{
    intakeMode: string
    defaultStage: string
    options: Array<{ stage: string; label: string; description: string; defaultTaskTemplates: string[] }>
  }> {
    const res = await apiClient.get<ApiResponse<{
      intakeMode: string
      defaultStage: string
      options: Array<{ stage: string; label: string; description: string; defaultTaskTemplates: string[] }>
    }>>('/api/cases/stage-options', { params: { intakeMode } })
    return res.data.data
  },

  async getStageFormConfig(stage: string, intakeMode: string = 'STAGE_PROCESS'): Promise<{
    stage: string
    intakeMode: string
    stageLabel?: string
    stageDescription?: string
    defaultTaskTemplates: string[]
    requiredFields: string[]
    visibleGroups: string[]
  }> {
    const res = await apiClient.get<ApiResponse<{
      stage: string
      intakeMode: string
      stageLabel?: string
      stageDescription?: string
      defaultTaskTemplates: string[]
      requiredFields: string[]
      visibleGroups: string[]
    }>>('/api/cases/stage-form-config', { params: { stage, intakeMode } })
    return res.data.data
  },

  async saveCaseDraft(req: {
    draftId?: string
    intakeMode: string
    caseType: string
    payload: Record<string, unknown>
  }): Promise<{ draftId: string; status: string; intakeMode: string; caseType: string; updatedAt: string }> {
    const res = await apiClient.post<ApiResponse<{ draftId: string; status: string; intakeMode: string; caseType: string; updatedAt: string }>>(
      '/api/cases/draft', req
    )
    return res.data.data
  },

  /** 获取保存的草案数据（如果存在） */
  async getCaseDraft(draftId: string): Promise<{ payload: Record<string, unknown>; intakeMode: string; caseType: string; updatedAt: string } | null> {
    try {
      const res = await apiClient.get<ApiResponse<{ payload: Record<string, unknown>; intakeMode: string; caseType: string; updatedAt: string }>>(
        `/api/cases/draft/${draftId}`
      )
      return res.data.data || null
    } catch (err) {
      // 草案不存在或已过期
      return null
    }
  },

  async submitIntakeCase(req: Record<string, unknown>): Promise<CaseDetailDTO> {
    if (shouldUsePreviewCaseCreateFallback()) {
      return buildPreviewCaseDetail(req)
    }
    const res = await apiClient.post<ApiResponse<CaseDetailDTO>>('/api/tenant/cases', req)
    return res.data.data
  },

  async getBatchImportTemplateMeta(): Promise<CaseImportTemplateMeta> {
    const res = await apiClient.get<ApiResponse<CaseImportTemplateMeta>>('/api/tenant/cases/import/template-meta')
    return res.data.data
  },

  async precheckBatchImport(req: {
    fileMeta: { name: string; size: number; ext: string }
    headers: string[]
    rows: Array<Record<string, unknown>>
    batchConfig: CaseImportBatchConfig
  }): Promise<CaseImportPrecheckResult> {
    const res = await apiClient.post<ApiResponse<CaseImportPrecheckResult>>('/api/tenant/cases/import/precheck', req)
    return res.data.data
  },

  async commitBatchImport(req: {
    fileMeta: { name: string; size: number; ext: string }
    headers: string[]
    rows: Array<Record<string, unknown>>
    batchConfig: CaseImportBatchConfig
    allowPartial?: boolean
  }): Promise<CaseImportCommitResult> {
    const res = await apiClient.post<ApiResponse<CaseImportCommitResult>>('/api/tenant/cases/import/commit', req)
    return res.data.data
  },

  /**
   * GET /api/tenant/cases
   */
  async listCases(params: {
    pageNo?: number
    pageSize?: number
    keyword?: string
    stageCodes?: string
    status?: string
    riskLevel?: string
    view?: string
    scope?: string
    sortBy?: 'caseNo' | 'principalAmount' | 'updatedAt' | 'intakeDate' | 'riskLevel' | 'currentStage'
    sortDir?: 'asc' | 'desc'
  } = {}): Promise<PageDTO<CaseListItemDTO>> {
    const res = await apiClient.get<ApiResponse<PageDTO<CaseListItemDTO>>>(
      '/api/tenant/cases',
      { params: { pageNo: 1, pageSize: 20, ...params } }
    )
    return res.data.data
  },

  async exportLiangjianCases(params: {
    keyword?: string
    stageCodes?: string
    status?: string
    riskLevel?: string
    view?: string
    scope?: string
  } = {}): Promise<{ blob: Blob; filename: string }> {
    const res = await apiClient.get<Blob>('/api/tenant/cases/export/liangjian.xlsx', {
      params,
      responseType: 'blob',
    })
    const disposition = String(res.headers?.['content-disposition'] || '')
    const match = disposition.match(/filename\*=UTF-8''([^;]+)/i)
    const filename = match?.[1] ? decodeURIComponent(match[1]) : '亮剑案件导出.xlsx'
    return {
      blob: res.data,
      filename,
    }
  },

  /**
   * GET /api/tenant/cases/my
   */
  async listMyCases(params: {
    pageNo?: number
    pageSize?: number
    keyword?: string
    stageCodes?: string
    caseType?: string
    myRole?: string
    status?: string
    view?: string
    sortBy?: 'caseNo' | 'principalAmount' | 'updatedAt' | 'intakeDate' | 'riskLevel' | 'currentStage'
    sortDir?: 'asc' | 'desc'
  } = {}): Promise<PageDTO<CaseListItemDTO>> {
    const res = await apiClient.get<ApiResponse<PageDTO<CaseListItemDTO>>>(
      '/api/tenant/cases/my',
      { params: { pageNo: 1, pageSize: 20, ...params } }
    )
    return res.data.data
  },

  /**
   * GET /api/tenant/cases/filter-options
   */
  async getFilterOptions(): Promise<Record<string, any>> {
    const res = await apiClient.get<ApiResponse<Record<string, any>>>(
      '/api/tenant/cases/filter-options'
    )
    return res.data.data
  },

  /**
   * GET /api/tenant/cases/{caseId}
   */
  async getCaseDetail(caseId: string): Promise<CaseDetailDTO> {
    const res = await apiClient.get<ApiResponse<CaseDetailDTO>>(
      `/api/tenant/cases/${caseId}`
    )
    return res.data.data
  },

  async getCaseCurrentStatus(caseId: string): Promise<CaseCurrentStatusDTO> {
    const res = await apiClient.get<ApiResponse<CaseCurrentStatusDTO>>(
      `/api/tenant/cases/${caseId}/current-status`
    )
    return res.data.data
  },

  async updateCaseCurrentStatus(caseId: string, req: Partial<CaseCurrentStatusDTO>): Promise<void> {
    await apiClient.patch<ApiResponse<{ caseId: string; updated: boolean }>>(
      `/api/tenant/cases/${caseId}/current-status`,
      req
    )
  },

  /**
   * GET /api/cases/{caseId}/battle-center
   */
  async getBattleCenter(caseId: string): Promise<CaseBattleCenterDTO> {
    const res = await apiClient.get<ApiResponse<CaseBattleCenterDTO>>(
      `/api/cases/${caseId}/battle-center`
    )
    return normalizeBattleCenterDTO(res.data.data)
  },

  async reportBattleCenterModuleClick(caseId: string, payload: {
    module: string
    role: string
    status: string
    sort: string
    scope: string
  }): Promise<void> {
    const note = JSON.stringify({
      scene: 'battle_center',
      ...payload,
    })
    await apiClient.post<ApiResponse<TrackDTO>>(`/api/tenant/cases/${caseId}/tracks`, {
      type: 'BATTLE_CENTER_MODULE_CLICK',
      title: `模块点击:${payload.module}`,
      note,
    })
  },

  async getCaseApprovals(caseId: string): Promise<Array<{
    approvalId: string
    caseId: string
    taskId: string
    taskTitle?: string
    taskStatus?: string
    actionType: string
    actionLabel: string
    title: string
    status: 'PENDING' | 'APPROVED' | 'REJECTED'
    submitReason?: string
    approveComment?: string
    rejectReason?: string
    createdAt: string
    updatedAt: string
  }>> {
    const res = await apiClient.get<ApiResponse<Array<{
      approvalId: string
      caseId: string
      taskId: string
      taskTitle?: string
      taskStatus?: string
      actionType: string
      actionLabel: string
      title: string
      status: 'PENDING' | 'APPROVED' | 'REJECTED'
      submitReason?: string
      approveComment?: string
      rejectReason?: string
      createdAt: string
      updatedAt: string
    }>>>(`/api/cases/${caseId}/approvals`)
    return res.data.data
  },

  /**
   * GET /api/tenant/cases/{caseId}/summary
   */
  async getCaseSummary(caseId: string): Promise<Record<string, any>> {
    const res = await apiClient.get<ApiResponse<Record<string, any>>>(
      `/api/tenant/cases/${caseId}/summary`
    )
    return res.data.data
  },

  /**
   * GET /api/tenant/cases/{caseId}/overview
   */
  async getCaseOverview(caseId: string): Promise<CaseOverviewDTO> {
    const res = await apiClient.get<ApiResponse<CaseOverviewDTO>>(
      `/api/tenant/cases/${caseId}/overview`
    )
    return res.data.data
  },

  /**
   * GET /api/tenant/cases/{caseId}/clues
   */
  async listClues(caseId: string): Promise<ClueListItemDTO[]> {
    const res = await apiClient.get<ApiResponse<ClueListItemDTO[]>>(
      `/api/tenant/cases/${caseId}/clues`
    )
    return res.data.data
  },

  /**
   * POST /api/tenant/cases/{caseId}/clues
   */
  async createClue(caseId: string, req: ClueCreateRequest): Promise<ClueListItemDTO> {
    const res = await apiClient.post<ApiResponse<ClueListItemDTO>>(
      `/api/tenant/cases/${caseId}/clues`, req
    )
    return res.data.data
  },

  /**
   * PATCH /api/tenant/cases/{caseId}/clues/{clueId}
   */
  async updateClue(caseId: string, clueId: string, req: CluePatchRequest): Promise<ClueListItemDTO> {
    const res = await apiClient.patch<ApiResponse<ClueListItemDTO>>(
      `/api/tenant/cases/${caseId}/clues/${clueId}`, req
    )
    return res.data.data
  },

  /**
   * POST /api/tenant/cases/{caseId}/clues/convert
   */
  async convertClues(caseId: string, req: {
    mode: 'NEW_ASSET' | 'LINK_EXISTING' | 'SPLIT'
    clueIds: string[]
    targetAssetId?: string
    newAssets?: Array<Record<string, unknown>>
    reason?: string
    evidenceSnapshot?: Record<string, unknown>
    linkType?: string
    confidenceScore?: string
    relationNote?: string
  }): Promise<{
    eventId: string
    conversionNo: string
    mode: string
    clueIds: string[]
    assetIds: string[]
    linkedCount: number
  }> {
    const res = await apiClient.post<ApiResponse<{
      eventId: string
      conversionNo: string
      mode: string
      clueIds: string[]
      assetIds: string[]
      linkedCount: number
    }>>(`/api/tenant/cases/${caseId}/clues/convert`, req)
    return res.data.data
  },

  /**
   * POST /api/tenant/cases/{caseId}/assets/{assetId}/link-clues
   */
  async linkCluesToAsset(caseId: string, assetId: string, req: {
    clueIds: string[]
    reason?: string
    evidenceSnapshot?: Record<string, unknown>
    linkType?: string
    confidenceScore?: string
    relationNote?: string
  }): Promise<{
    eventId: string
    conversionNo: string
    mode: string
    clueIds: string[]
    assetIds: string[]
    linkedCount: number
  }> {
    const res = await apiClient.post<ApiResponse<{
      eventId: string
      conversionNo: string
      mode: string
      clueIds: string[]
      assetIds: string[]
      linkedCount: number
    }>>(`/api/tenant/cases/${caseId}/assets/${assetId}/link-clues`, req)
    return res.data.data
  },

  /**
   * GET /api/tenant/cases/{caseId}/clues/{clueId}/linked-assets
   */
  async listLinkedAssets(caseId: string, clueId: string): Promise<Array<{
    clueId: string
    clueTitle: string | null
    assetId: string
    assetName: string | null
    linkType: string | null
    confidenceScore: string | null
    relationNote: string | null
    createdAt: string | null
  }>> {
    const res = await apiClient.get<ApiResponse<Array<{
      clueId: string
      clueTitle: string | null
      assetId: string
      assetName: string | null
      linkType: string | null
      confidenceScore: string | null
      relationNote: string | null
      createdAt: string | null
    }>>>(`/api/tenant/cases/${caseId}/clues/${clueId}/linked-assets`)
    return res.data.data
  },

  /**
   * GET /api/tenant/cases/{caseId}/assets/{assetId}/linked-clues
   */
  async listLinkedClues(caseId: string, assetId: string): Promise<Array<{
    clueId: string
    clueTitle: string | null
    assetId: string
    assetName: string | null
    linkType: string | null
    confidenceScore: string | null
    relationNote: string | null
    createdAt: string | null
  }>> {
    const res = await apiClient.get<ApiResponse<Array<{
      clueId: string
      clueTitle: string | null
      assetId: string
      assetName: string | null
      linkType: string | null
      confidenceScore: string | null
      relationNote: string | null
      createdAt: string | null
    }>>>(`/api/tenant/cases/${caseId}/assets/${assetId}/linked-clues`)
    return res.data.data
  },

  /**
   * GET /api/tenant/cases/{caseId}/tracks
   */
  async listTracks(caseId: string): Promise<TrackDTO[]> {
    const res = await apiClient.get<ApiResponse<TrackDTO[]>>(
      `/api/tenant/cases/${caseId}/tracks`
    )
    return res.data.data
  },

  /**
   * POST /api/tenant/cases/{caseId}/tracks
   */
  async createTrack(caseId: string, req: TrackCreateRequest): Promise<TrackDTO> {
    const res = await apiClient.post<ApiResponse<TrackDTO>>(
      `/api/tenant/cases/${caseId}/tracks`, req
    )
    return res.data.data
  },

  /**
   * POST /api/tenant/cases
   * status: 'ACTIVE' for direct create, 'PENDING_REVIEW' for review submission
   * intakeSnapshot: JSON string with all form fields for audit trail
   */
  async createCase(req: CaseCreateRequest): Promise<CaseDetailDTO> {
    const res = await apiClient.post<ApiResponse<CaseDetailDTO>>(
      '/api/tenant/cases', req
    )
    return res.data.data
  },

  /**
   * PATCH /api/tenant/cases/{caseId}
   */
  async updateCase(caseId: string, fields: any): Promise<CaseDetailDTO> {
    const res = await apiClient.patch<ApiResponse<CaseDetailDTO>>(
      `/api/tenant/cases/${caseId}`, fields
    )
    return res.data.data
  },

  /**
   * POST /api/tenant/cases/{caseId}/close
   */
  async closeCase(caseId: string, reason: string, resultNote?: string): Promise<CaseDetailDTO> {
    const res = await apiClient.post<ApiResponse<CaseDetailDTO>>(
      `/api/tenant/cases/${caseId}/close`, { reason, resultNote: resultNote || '' }
    )
    return res.data.data
  },

  /**
   * DELETE /api/tenant/cases/{caseId}  — physical delete (team_lead only)
   */
  async deleteCase(caseId: string): Promise<void> {
    await apiClient.delete(`/api/tenant/cases/${caseId}`)
  },

  /**
   * POST /api/tenant/cases/{caseId}/stage-transition
   * Execute a validated stage transition with trigger document.
   */
  async transitionStage(caseId: string, req: StageTransitionRequest): Promise<StageTransitionResult> {
    const res = await apiClient.post<ApiResponse<StageTransitionResult>>(
      `/api/tenant/cases/${caseId}/stage-transition`, req
    )
    return res.data.data
  },

  /**
   * GET /api/tenant/cases/{caseId}/stage-transitions
   * Fetch the stage transition history for a case.
   */
  async listStageTransitions(caseId: string): Promise<StageTransitionHistoryItem[]> {
    const res = await apiClient.get<ApiResponse<StageTransitionHistoryItem[]>>(
      `/api/tenant/cases/${caseId}/stage-transitions`
    )
    return res.data.data
  },

  /**
   * GET /api/tenant/cases/{caseId}/change-logs
   * Fetch field-level change history for a case.
   */
  async listChangeLog(caseId: string): Promise<{ items: CaseFieldChangeLogItem[]; total: number }> {
    const res = await apiClient.get<ApiResponse<{ items: CaseFieldChangeLogItem[]; total: number }>>(
      `/api/tenant/cases/${caseId}/change-logs`
    )
    return res.data.data || { items: [], total: 0 }
  },
}

export interface CaseFieldChangeLogItem {
  id: string
  fieldName: string
  fieldLabel: string
  oldValue: string | null
  newValue: string | null
  changeReason: string | null
  changedBy: string
  changedAt: string
}

// ── §2.5 Investigation Branches ──

export type InvestigationBranchStatus = 'INVESTIGATING' | 'PENDING_REVIEW' | 'CONFIRMED' | 'REJECTED'

export interface InvestigationBranch {
  id: string
  clueNo: string | null
  title: string
  clueType: string
  status: InvestigationBranchStatus
  rawStatus: string
  subjectId: string | null
  subjectName: string | null
  amount: number | null
  currency: string
  source: string
  scoreCode: string
  evidenceLevel: string
  summary: string | null
  evidenceCount: number
  linkedAssetCount: number
  createdBy: string | null
  createdAt: string | null
  verifiedBy: string | null
  verifiedAt: string | null
}

export interface InvestigationBranchSummary {
  total: number
  investigating: number
  pendingReview: number
  confirmed: number
  rejected: number
}

export const investigationBranchApi = {
  async list(caseId: string): Promise<{ branches: InvestigationBranch[]; summary: InvestigationBranchSummary }> {
    const res = await apiClient.get<ApiResponse<{ branches: InvestigationBranch[]; summary: InvestigationBranchSummary }>>(
      `/api/tenant/cases/${caseId}/investigation-branches`
    )
    return res.data.data || { branches: [], summary: { total: 0, investigating: 0, pendingReview: 0, confirmed: 0, rejected: 0 } }
  },
}

/* ═══ §10.2.3 Investigation Branch Tasks ═══ */
export interface InvestigationTaskItem {
  id: string
  title: string
  taskType: string
  status: string
  priority: string
  assigneeId: string | null
  assigneeName: string | null
  dueAt: string | null
  note: string | null
  needsReview: boolean
  reviewerName: string | null
  resultSummary: string | null
  deliverables: Array<{ type: string; evidenceId?: string; fileName?: string; content?: string }>
  startedAt: string | null
  submittedAt: string | null
  completedAt: string | null
  createdBy: string | null
  createdAt: string | null
}

export interface InvestigationTaskStats {
  total: number
  done: number
  pending: number
}

export interface InvestigationTaskCreateRequest {
  title: string
  priority?: string
  note?: string
  assigneeId?: string
  assigneeName?: string
  dueAt?: string
  needsReview?: boolean
}

export const investigationTaskApi = {
  async list(caseId: string, branchId: string): Promise<{ branchId: string; tasks: InvestigationTaskItem[]; stats: InvestigationTaskStats }> {
    const res = await apiClient.get<ApiResponse<{ branchId: string; tasks: InvestigationTaskItem[]; stats: InvestigationTaskStats }>>(
      `/api/tenant/cases/${caseId}/investigation-branches/${branchId}/tasks`
    )
    return res.data.data || { branchId, tasks: [], stats: { total: 0, done: 0, pending: 0 } }
  },
  async create(caseId: string, branchId: string, data: InvestigationTaskCreateRequest) {
    const res = await apiClient.post<ApiResponse<{ taskId: string; branchId: string; status: string }>>(
      `/api/tenant/cases/${caseId}/investigation-branches/${branchId}/tasks`, data
    )
    return res.data.data
  },
  async submit(caseId: string, branchId: string, taskId: string, data: { resultSummary?: string; deliverables?: any[] }) {
    const res = await apiClient.patch<ApiResponse<{ taskId: string; status: string }>>(
      `/api/tenant/cases/${caseId}/investigation-branches/${branchId}/tasks/${taskId}/submit`, data
    )
    return res.data.data
  },
}

/* ═══ §2.5.1 Two-Track Panorama ═══ */
export interface PanoramaProceedingItem {
  id: string
  categoryL1: string | null
  categoryL2: string | null
  proceedingNo: string | null
  title: string | null
  filingCourt: string | null
  status: string
  stageCode: string | null
  isPrimary: boolean
  principalAmount: number | null
  filedAt: string | null
  closedAt: string | null
  closeType: string | null
  createdAt: string | null
  progress: number | null
  wfStatus: string | null
  currentNode: string | null
}

export interface PanoramaInvestigationItem {
  id: string
  clueNo: string | null
  title: string
  clueType: string
  status: InvestigationBranchStatus
  subjectName: string | null
  amount: number | null
  source: string
  summary: string | null
  evidenceCount: number
  linkedAssetCount: number
  createdAt: string | null
}

export interface PanoramaWarning {
  level: 'red' | 'yellow'
  type: string
  message: string
  proceedingId?: string
  clueId?: string
}

export interface PanoramaData {
  proceedings: {
    items: PanoramaProceedingItem[]
    summary: { total: number; active: number; completed: number; avgProgress: number }
  }
  investigation: {
    items: PanoramaInvestigationItem[]
    summary: InvestigationBranchSummary
  }
  warnings: PanoramaWarning[]
}

export const panoramaApi = {
  async get(caseId: string): Promise<PanoramaData> {
    const res = await apiClient.get<ApiResponse<PanoramaData>>(
      `/api/tenant/cases/${caseId}/panorama`
    )
    return res.data.data
  },
}

/* ═══ §四 4.7 关联案件 ═══ */
export interface CaseRelationOutgoing {
  id: string
  caseId: string
  relatedCaseId: string
  relationType: string
  description: string | null
  relatedCaseNo: string | null
  relatedCaseTitle: string | null
  relatedCaseStatus: string | null
  createdAt: string
  createdBy: string | null
}

export interface CaseRelationIncoming {
  id: string
  sourceCaseId: string
  relationType: string
  description: string | null
  sourceCaseNo: string | null
  sourceCaseTitle: string | null
  sourceCaseStatus: string | null
  createdAt: string
  createdBy: string | null
}

export interface CaseRelationsData {
  outgoing: CaseRelationOutgoing[]
  incoming: CaseRelationIncoming[]
}

export interface CaseRelationCreateRequest {
  relatedCaseId: string
  relationType: string
  description?: string
}

export const caseRelationApi = {
  async list(caseId: string): Promise<CaseRelationsData> {
    const res = await apiClient.get<ApiResponse<CaseRelationsData>>(
      `/api/tenant/cases/${caseId}/relations`
    )
    return res.data.data || { outgoing: [], incoming: [] }
  },
  async create(caseId: string, data: CaseRelationCreateRequest) {
    const res = await apiClient.post<ApiResponse<CaseRelationOutgoing>>(
      `/api/tenant/cases/${caseId}/relations`,
      data
    )
    return res.data.data
  },
  async remove(caseId: string, relationId: string) {
    await apiClient.delete(`/api/tenant/cases/${caseId}/relations/${relationId}`)
  },
}
