import apiClient from './client'

export interface AuditListItem {
  auditId: string; caseId: string; actionCode: string; targetType: string
  targetId: string; operatorId: string; operatorName: string
  resultCode: string; requestId: string; createdAt: string; summary: string
}
export interface AuditDetail extends AuditListItem {
  detailJson: Record<string, unknown> | null
  actorRoleCode: string | null
}

export const auditApi = {
  async list(caseId: string, params: {
    actionCode?: string; operatorId?: string; page?: number; size?: number
  } = {}): Promise<AuditListItem[]> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/audit-events`, { params: { size: 50, ...params } })
    return res.data.data
  },
  async detail(caseId: string, auditId: string): Promise<AuditDetail> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/audit-events/${auditId}`)
    return res.data.data
  },
}
