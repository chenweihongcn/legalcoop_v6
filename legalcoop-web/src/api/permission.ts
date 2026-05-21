// ══════════════════════════════════════════════════════════════
// 权限体系 — API 层
// ══════════════════════════════════════════════════════════════

import apiClient from './client'
import type {
  OrgRoleCode,
  CaseRoleCode,
  PermAuditEntry,
  DataBoundary,
} from '../types/permission'

const CASE_MEMBER_ROLE_NAME_MAP: Record<string, string> = {
  CASE_MANAGER: '负责人',
  CASE_LEAD_LAWYER: '主办律师',
  CASE_ASSISTANT: '协作成员',
  CASE_LITIGATION: '诉讼律师',
  CASE_READONLY: '协作成员',
}

function normalizeCaseMemberRoleCode(rawValue: unknown): CaseRoleCode {
  const normalized = String(rawValue || '').trim().toUpperCase().replace(/[\s-]+/g, '_')
  if (!normalized) return 'CASE_READONLY'
  if (normalized === 'OWNER' || normalized === 'MANAGER' || normalized === 'CASE_MANAGER') return 'CASE_MANAGER'
  if (normalized === 'LEAD' || normalized === 'LEAD_LAWYER' || normalized === 'CASE_LEAD_LAWYER') return 'CASE_LEAD_LAWYER'
  if (normalized === 'ASSISTANT' || normalized === 'SUPPORT' || normalized === 'PARALEGAL' || normalized === 'CASE_ASSISTANT') return 'CASE_ASSISTANT'
  if (normalized === 'LITIGATION' || normalized === 'LITIGATOR' || normalized === 'CASE_LITIGATION') return 'CASE_LITIGATION'
  return 'CASE_READONLY'
}

function normalizeCaseMemberDto(raw: any): CaseMemberDTO {
  const roleCode = normalizeCaseMemberRoleCode(raw?.roleCode || raw?.memberRole || raw?.member_role)
  const userId = String(raw?.userId || raw?.user_id || '').trim()
  const userName = String(raw?.userName || raw?.displayName || raw?.display_name || raw?.name || userId).trim()

  return {
    id: String(raw?.id || raw?.memberId || raw?.member_id || userId).trim(),
    userId,
    userName,
    roleCode,
    roleName: String(raw?.roleName || raw?.role_name || CASE_MEMBER_ROLE_NAME_MAP[roleCode] || '协作成员').trim(),
    joinedAt: String(raw?.joinedAt || raw?.joined_at || '').trim(),
    memberRole: String(raw?.memberRole || raw?.member_role || '').trim(),
  }
}

// ── 组织角色 ────────────────────────────────────────────────
export interface OrgRoleDTO {
  id: string
  code: OrgRoleCode
  name: string
  description: string
  icon: string
  level: number
  isSystem: boolean
  permissions: string[]
  memberCount: number
  createdAt: string
  updatedAt: string
}

export const permApi = {
  // ── 组织角色 CRUD ──
  async listOrgRoles(): Promise<OrgRoleDTO[]> {
    const r = await apiClient.get('/api/tenant/roles/full')
    return r.data.data || r.data || []
  },
  async getOrgRole(id: string): Promise<OrgRoleDTO> {
    const r = await apiClient.get(`/api/tenant/roles/${id}`)
    return r.data.data || r.data
  },
  async createOrgRole(dto: Partial<OrgRoleDTO>): Promise<OrgRoleDTO> {
    const r = await apiClient.post('/api/tenant/roles', dto)
    return r.data.data || r.data
  },
  async updateOrgRole(id: string, dto: Partial<OrgRoleDTO>): Promise<void> {
    await apiClient.put(`/api/tenant/roles/${id}`, dto)
  },
  async updateOrgRolePermissions(id: string, permissions: string[]): Promise<void> {
    await apiClient.put(`/api/tenant/roles/${id}/permissions`, { permissions })
  },

  // ── 案件角色 ──
  async listCaseMembers(caseId: string): Promise<CaseMemberDTO[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/members`)
    const items = r.data.data || r.data || []
    return Array.isArray(items) ? items.map(normalizeCaseMemberDto) : []
  },
  async assignCaseRole(caseId: string, dto: { userId: string; roleCode: CaseRoleCode }): Promise<void> {
    await apiClient.post(`/api/tenant/cases/${caseId}/members`, dto)
  },
  async updateCaseRole(caseId: string, memberId: string, roleCode: CaseRoleCode): Promise<void> {
    await apiClient.put(`/api/tenant/cases/${caseId}/members/${memberId}`, { roleCode })
  },
  async removeCaseMember(caseId: string, memberId: string): Promise<void> {
    await apiClient.delete(`/api/tenant/cases/${caseId}/members/${memberId}`)
  },

  // ── 权限矩阵 ──
  async getRolePermissions(): Promise<RolePermMatrixDTO[]> {
    const r = await apiClient.get('/api/tenant/roles/permissions')
    return r.data.data || r.data || []
  },
  async saveRolePermissions(roleId: string, permissions: string[]): Promise<void> {
    await apiClient.put(`/api/tenant/roles/${roleId}/permissions`, { permissions })
  },

  // ── 数据边界 ──
  async getDataBoundaries(): Promise<Record<CaseRoleCode, DataBoundary>> {
    const r = await apiClient.get('/api/tenant/permissions/data-boundaries')
    return r.data.data || r.data
  },
  async saveDataBoundary(roleCode: CaseRoleCode, boundary: DataBoundary): Promise<void> {
    await apiClient.put(`/api/tenant/permissions/data-boundaries/${roleCode}`, boundary)
  },

  // ── 审计追责 ──
  async listAuditTrail(params: {
    page?: number
    size?: number
    userId?: string
    action?: string
    result?: string
  }): Promise<{ items: PermAuditEntry[]; total: number }> {
    const r = await apiClient.get('/api/tenant/permissions/audit-trail', { params })
    return r.data.data || r.data
  },

  // ── 概览统计 ──
  async getPermOverview(): Promise<PermOverviewDTO> {
    const r = await apiClient.get('/api/tenant/permissions/overview')
    return r.data.data || r.data
  },

  // ── 当前用户在案件中的权限 ──
  async getMyCasePermissions(caseId: string): Promise<string[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/my-permissions`)
    return r.data.data || r.data || []
  },
}

// ── DTO 类型 ────────────────────────────────────────────────
export interface CaseMemberDTO {
  id: string
  userId: string
  userName: string
  roleCode: CaseRoleCode
  roleName: string
  joinedAt: string
  memberRole?: string
}

export interface RolePermMatrixDTO {
  id: string
  roleCode: string
  roleName: string
  permissions: string[]
}

export interface PermOverviewDTO {
  orgRoleCount: number
  caseRoleCount: number
  permPointCount: number
  auditEntryCount: number
  recentDenied: number
}
