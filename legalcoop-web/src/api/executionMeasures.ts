import apiClient from './client'

export interface ExecutionMeasureItem {
  measureId: string
  caseId: string
  measureType: string
  targetDescription: string | null
  relatedClueId: string | null
  relatedCollabId: string | null
  status: string
  rulingNo: string | null
  appliedAt: string | null
  approvedAt: string | null
  executedAt: string | null
  effectiveUntil: string | null
  disposedAt: string | null
  amountInvolved: string | null
  resultNote: string | null
  detailJson: Record<string, unknown> | null
  createdBy: string | null
  updatedBy: string | null
  createdAt: string | null
  updatedAt: string | null
  amountApplied: string | null
  amountActual: string | null
  amountRecovered: string | null
  legalDeadlineDays: number | null
  autoEffectiveUntil: string | null
  renewalCount: number | null
  parentMeasureId: string | null
  attachmentIds: string[] | null
}

export interface ExecutionMeasureList {
  items: ExecutionMeasureItem[]
  total: number
  page: number
  pageSize: number
}

export interface ExecutionMeasureSummary {
  totalCount: number
  expiringCount: number
  totalApplied: number
  totalActual: number
  totalRecovered: number
  byStatus: Array<{ status: string; count: number }>
  byType: Array<{ measureType: string; count: number }>
}

export const executionMeasuresApi = {
  async list(caseId: string, params: { page?: number; pageSize?: number; status?: string; measureType?: string } = {}): Promise<ExecutionMeasureList> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/execution-measures`, { params })
    return res.data.data
  },

  async summary(caseId: string): Promise<ExecutionMeasureSummary> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/execution-measures-summary`)
    return res.data.data
  },
}