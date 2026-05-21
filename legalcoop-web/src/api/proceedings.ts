import apiClient from './client'

// ── Types ──
export interface Proceeding {
  id: string
  caseId: string
  procedureCategoryL1: string | null
  procedureCategoryL2: string | null
  proceedingNo: string | null
  title: string | null
  filingCourt: string | null
  causeOfAction: string | null
  status: 'ACTIVE' | 'SUSPENDED' | 'CLOSED'
  stageCode: string | null
  isPrimary: boolean
  principalAmount: number | null
  currencyCode: string
  filedAt: string | null
  closedAt: string | null
  closeType: string | null
  extraData: Record<string, any>
  createdAt: string
  updatedAt: string
}

export interface ProceedingCreateRequest {
  procedureCategoryL1?: string
  procedureCategoryL2?: string
  proceedingNo?: string
  title?: string
  filingCourt?: string
  causeOfAction?: string
  status?: string
  isPrimary?: boolean
  principalAmount?: number
  currencyCode?: string
  filedAt?: string
}

export interface ProceedingUpdateRequest {
  procedureCategoryL1?: string
  procedureCategoryL2?: string
  proceedingNo?: string
  title?: string
  filingCourt?: string
  causeOfAction?: string
  status?: string
  stageCode?: string
  isPrimary?: boolean
  principalAmount?: number
  currencyCode?: string
  filedAt?: string
  closedAt?: string
  closeType?: string
}

export type ProceedingConvertTemplateKey =
  | 'nonlit_to_litigation'
  | 'nonlit_to_arbitration'
  | 'litigation_to_execution'
  | 'arbitration_to_execution'

export interface ProceedingConvertRequest {
  templateKey: ProceedingConvertTemplateKey
  sourceProceedingId: string
  promoteToPrimary: boolean
  executionBasisAnchor?: Record<string, unknown>
}

export interface ProceedingConvertResponse {
  createdProceedingId: string
  promotedToPrimary: boolean
  warnings: string[]
}

// ── Interest Summary Types ──
export interface ProceedingCalcSummary {
  runId: string
  calcDate: string
  status: string
  totalPrincipal: number
  totalInterest: number
  totalOverdue: number
  totalFees: number
  totalPaid: number
  grandTotal: number
  createdAt: string
}

export interface ProceedingSummaryItem {
  id: string
  title: string | null
  proceedingNo: string | null
  categoryL1: string | null
  status: string
  isPrimary: boolean
  principalAmount: number | null
  latestCalc: ProceedingCalcSummary | null
}

export interface InterestSummary {
  proceedings: ProceedingSummaryItem[]
  projectTotal: {
    totalPrincipal: number
    totalInterest: number
    totalOverdue: number
    totalFees: number
    totalPaid: number
    grandTotal: number
    calcCount: number
    lastCalcDate: string | null
  }
  unlinkedCalc: ProceedingCalcSummary | null
}

// ── API ──
export const proceedingApi = {
  async list(caseId: string): Promise<Proceeding[]> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/proceedings`)
    return res.data?.data ?? []
  },

  async get(caseId: string, proceedingId: string): Promise<Proceeding> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/proceedings/${proceedingId}`)
    return res.data?.data
  },

  async create(caseId: string, data: ProceedingCreateRequest): Promise<{ id: string }> {
    const res = await apiClient.post(`/api/tenant/cases/${caseId}/proceedings`, data)
    return res.data?.data
  },

  async convert(caseId: string, data: ProceedingConvertRequest): Promise<ProceedingConvertResponse> {
    const res = await apiClient.post(`/api/tenant/cases/${caseId}/proceedings/convert`, data)
    return res.data?.data
  },

  async update(caseId: string, proceedingId: string, data: ProceedingUpdateRequest): Promise<void> {
    await apiClient.patch(`/api/tenant/cases/${caseId}/proceedings/${proceedingId}`, data)
  },

  async remove(caseId: string, proceedingId: string): Promise<void> {
    await apiClient.delete(`/api/tenant/cases/${caseId}/proceedings/${proceedingId}`)
  },

  async getInterestSummary(caseId: string): Promise<InterestSummary> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/interest-summary`)
    return res.data?.data ?? { proceedings: [], projectTotal: { totalPrincipal: 0, totalInterest: 0, totalOverdue: 0, totalFees: 0, totalPaid: 0, grandTotal: 0, calcCount: 0, lastCalcDate: null }, unlinkedCalc: null }
  },
}

// ── Workflow Node Types ──
export interface WorkflowNodeInstance {
  id: string
  templateNodeId: string
  nodeCode: string
  nodeName: string
  status: 'PENDING' | 'ACTIVE' | 'COMPLETED' | 'SKIPPED'
  sortOrder: number
  weight: number
  reachedAt: string | null
  completedAt: string | null
  completedBy: string | null
  note: string | null
}

export interface ProceedingWorkflow {
  instanceId: string
  proceedingId: string
  templateId: string
  templateName: string
  procedureType: string
  currentNodeId: string | null
  progress: number
  status: 'ACTIVE' | 'COMPLETED' | 'SUSPENDED'
  startedAt: string
  completedAt: string | null
  nodes: WorkflowNodeInstance[]
}

export interface CaseWorkflowSummaryItem {
  instanceId: string
  proceedingId: string
  proceedingTitle: string | null
  proceedingNo: string | null
  progress: number
  status: string
  templateName: string
  procedureType: string
  currentNodeName: string | null
}

// ── Workflow API ──
export const proceedingWorkflowApi = {
  /** 获取程序分支的工作流实例 + 节点时间线 */
  async get(proceedingId: string): Promise<ProceedingWorkflow | null> {
    const res = await apiClient.get(`/api/tenant/proceedings/${proceedingId}/workflow`)
    return res.data?.data ?? null
  },

  /** 推进节点 */
  async advance(proceedingId: string, data: { targetNodeId?: string; note?: string; forceAdvance?: boolean } = {}): Promise<{
    instanceId: string; progress: number; status: string; currentNode: string; completedNodes: number
  }> {
    const res = await apiClient.post(`/api/tenant/proceedings/${proceedingId}/workflow/advance`, data)
    return res.data?.data
  },

  /** 手动初始化工作流（对已有程序分支补建） */
  async init(proceedingId: string, templateId?: string): Promise<{ instanceId: string; templateId: string; nodeCount: number; alreadyExists?: boolean }> {
    const res = await apiClient.post(`/api/tenant/proceedings/${proceedingId}/workflow/init`, { templateId })
    return res.data?.data
  },

  /** 案件级工作流总览 */
  async caseSummary(caseId: string): Promise<CaseWorkflowSummaryItem[]> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/workflow-summary`)
    return res.data?.data ?? []
  },
}

// ── §6 Project Progress ──
export interface ProjectProgressData {
  projectProgress: number
  activeCount: number
  completedCount: number
  totalCount: number
  proceedings: Array<{
    id: string; title: string | null; proceedingNo: string | null;
    isPrimary: boolean; status: string; progress: number; wfStatus: string;
  }>
}

export async function fetchProjectProgress(caseId: string): Promise<ProjectProgressData> {
  const res = await apiClient.get(`/api/tenant/cases/${caseId}/progress`)
  return res.data?.data
}

// ── Node Task Types (§10.2.2) ──
export interface NodeTaskItem {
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
  startedAt: string | null
  submittedAt: string | null
  completedAt: string | null
  resultSummary: string | null
  createdAt: string
}

export interface NodeWithTasks {
  id: string
  nodeCode: string
  nodeName: string
  status: string
  sortOrder: number
  weight: number
  gateType: 'NONE' | 'SOFT' | 'HARD'
  reachedAt: string | null
  completedAt: string | null
  tasks: NodeTaskItem[]
  taskStats: { total: number; done: number; pending: number }
}

export interface NodeTasksData {
  proceedingId: string
  nodes: NodeWithTasks[]
  unlinkedTasks: NodeTaskItem[]
}

export interface NodeTaskCreateRequest {
  nodeInstanceId?: string
  title: string
  taskType?: string
  priority?: string
  assigneeId?: string
  assigneeName?: string
  dueAt?: string
  note?: string
  needsReview?: boolean
  reviewerId?: string
  reviewerName?: string
}

// ── Node Task API ──
export const nodeTaskApi = {
  async list(proceedingId: string): Promise<NodeTasksData> {
    const res = await apiClient.get(`/api/tenant/proceedings/${proceedingId}/node-tasks`)
    return res.data?.data ?? { proceedingId, nodes: [], unlinkedTasks: [] }
  },

  async create(proceedingId: string, data: NodeTaskCreateRequest): Promise<{ taskId: string }> {
    const res = await apiClient.post(`/api/tenant/proceedings/${proceedingId}/node-tasks`, data)
    return res.data?.data
  },
}

// ── Team Member Types ──
export interface TeamMember {
  userId: string
  displayName: string
  roleCode: string
  roleLabel: string
}

export const teamMemberApi = {
  async list(): Promise<TeamMember[]> {
    const res = await apiClient.get('/api/tenant/team-members')
    return res.data?.data ?? []
  },
}
