import axios from 'axios'
import { resolveApiUrl } from './runtime'

const api = axios.create({ baseURL: resolveApiUrl('/api/tenant') })

api.interceptors.request.use(cfg => {
  const token = localStorage.getItem('lc_token')
  if (token) cfg.headers!.Authorization = `Bearer ${token}`
  return cfg
})

export interface UserListItem {
  userId: string
  displayName: string
  loginName: string
  mobile: string | null
  email: string | null
  roleCode: string
  roleCodes?: string[]
  orgRoleCode?: string
  orgRoleCodes?: string[]
  loginEnabled: boolean
  status: string
  lastLoginAt: string | null
  createdAt: string | null
}

export interface CreateUserRequest {
  displayName: string
  loginName: string
  password: string
  mobile?: string
  email?: string
  roleCode?: string
  roleCodes?: string[]
  orgRoleCode?: string
  orgRoleCodes?: string[]
  professionalIdentity?: 'PRACTICING_LAWYER' | 'INTERN_LAWYER' | 'LAWYER_ASSISTANT' | 'SUPPORT_STAFF'
  teamRank?: 'PARTNER' | 'MEMBER'
  isTeamLead?: boolean
  employmentType?: 'INTERNAL' | 'EXTERNAL'
  status?: 'ACTIVE' | 'DISABLED' | 'LEFT'
  capabilityTags?: string[]
}

export interface UpdateUserBasicInfoRequest {
  displayName: string
  loginName: string
  mobile?: string
  email?: string
}

export interface UserDeletePrecheckReference {
  key: string
  label: string
  count: number
  severity: 'blocking' | 'weak'
}

export interface UserDeletePrecheckData {
  userId: string
  displayName: string
  loginName: string
  status: string
  lastLoginAt: string | null
  allowDelete: boolean
  blockingCount: number
  weakRefCount: number
  recommendAction: 'DELETE' | 'DISABLE_AND_HANDOVER'
  references: UserDeletePrecheckReference[]
}

export interface DeleteUserResult {
  userId: string
  displayName: string
  loginName: string
  cleanup: {
    userRoles: number
    permissionOverrides: number
    capabilityTags: number
    memberProfiles: number
    teamMemberships: number
    permissionGrants: number
    permissionGrantVersions: number
  }
  message: string
}

export interface UserHandoverPrecheckData {
  sourceUserId: string
  displayName: string
  loginName: string
  status: string
  activeOwnedCases: number
  activeCaseMemberships: number
  totalActiveCases: number
  pendingTasks: number
  pendingApprovals: number
  roleCodes: string[]
  permissionOverrides: UserPermissionOverridePayload[]
  capabilityTags: string[]
  profile: TenantUserProfileV2Data['profile']
  deletePrecheck: UserDeletePrecheckData | null
}

export interface ExecuteUserHandoverPayload {
  targetUserId: string
  transferCaseAssignments?: boolean
  transferPendingTasks?: boolean
  transferPendingApprovals?: boolean
  copyRoleCodes?: boolean
  copyPermissionOverrides?: boolean
  copyCapabilityTags?: boolean
  copyProfile?: boolean
}

export interface ExecuteUserHandoverResult {
  sourceUserId: string
  sourceDisplayName: string
  targetUserId: string
  targetDisplayName: string
  scope: Required<Omit<ExecuteUserHandoverPayload, 'targetUserId'>>
  summary: {
    transferredOwnedCases: number
    transferredCaseMembers: number
    skippedCaseMemberConflicts: number
    transferredTasks: number
    transferredApprovals: number
    copiedRoleCodes: string[]
    copiedPermissionOverrides: number
    copiedCapabilityTags: number
    copiedProfile: boolean
  }
  message: string
}

export interface UserPermissionOverridePayload {
  permission: string
  type: 'GRANT' | 'DENY'
}

export interface UserImportRequestRow {
  rowNo?: number
  displayName: string
  loginName: string
  password: string
  mobile?: string
  email?: string
  roleCode?: string
  roleCodes?: string[]
  orgRoleCode?: string
  orgRoleCodes?: string[]
  professionalIdentity: 'PRACTICING_LAWYER' | 'INTERN_LAWYER' | 'LAWYER_ASSISTANT' | 'SUPPORT_STAFF'
  teamRank?: 'PARTNER' | 'MEMBER'
  isTeamLead?: boolean
  employmentType?: 'INTERNAL' | 'EXTERNAL'
  status?: 'ACTIVE' | 'DISABLED' | 'LEFT'
  capabilityTags?: string[]
  permissionOverrides?: UserPermissionOverridePayload[]
}

export interface UserImportResultItem {
  rowNo: number
  displayName: string
  loginName: string
  userId?: string
  status: 'SUCCESS' | 'FAILED'
  message: string
}

export interface UserImportResult {
  totalCount: number
  successCount: number
  failureCount: number
  items: UserImportResultItem[]
}

export interface UserExportItem {
  userId: string
  displayName: string
  loginName: string
  password: string
  mobile: string | null
  email: string | null
  roleCode: string | null
  roleCodes: string[]
  orgRoleCode?: string | null
  orgRoleCodes?: string[]
  professionalIdentity: string | null
  teamRank: string | null
  isTeamLead: boolean
  employmentType: string | null
  status: string
  capabilityTags: string[]
  permissionOverrides: UserPermissionOverridePayload[]
}

export interface UserExportResult {
  totalCount: number
  exportedAt: string
  items: UserExportItem[]
}

export interface UserCaseRoleSummary {
  userId: string
  orgRoleCode: string
  totalCases: number
  roles: Array<{ caseRole: string; caseCount: number }>
}

export interface UserCaseParticipationDetailData {
  userId: string
  totalCases: number
  items: Array<{
    caseId: string
    caseNo: string | null
    caseName: string | null
    caseRole: string | null
    stageCode: string | null
    status: string | null
    updatedAt: string | null
  }>
}

export interface TenantUserProfileV2Payload {
  professionalIdentity: 'PRACTICING_LAWYER' | 'INTERN_LAWYER' | 'LAWYER_ASSISTANT' | 'SUPPORT_STAFF'
  teamRank?: 'PARTNER' | 'MEMBER'
  isTeamLead?: boolean
  employmentType?: 'INTERNAL' | 'EXTERNAL'
  status?: 'ACTIVE' | 'DISABLED' | 'LEFT'
}

export interface TenantUserProfileV2Data {
  userId: string
  displayName: string
  loginName: string
  status: string
  profile: {
    professionalIdentity: string
    teamRank: string
    isTeamLead: boolean
    employmentType: string
    status: string
  } | null
  capabilityTags: string[]
  teams: Array<{
    teamId: string
    teamCode: string | null
    teamName: string
    teamRank: string
    isTeamLead: boolean
    status: string
  }>
}

export interface PermissionSnapshotV2Data {
  tenantId: string
  userId: string
  profile: {
    professionalIdentity: string
    teamRank: string
    isTeamLead: boolean
    employmentType: string
  }
  capabilityTags: string[]
  teamIds: string[]
  permissions: string[]
  version: number
}

export const userApi = {
  async listUsers(params?: { pageNo?: number; pageSize?: number; keyword?: string; status?: string; roleCode?: string }) {
    const res = await api.get('/users', { params })
    return res.data.data
  },

  async createUser(data: CreateUserRequest) {
    const normalizedRoleCodes = data.orgRoleCodes || data.roleCodes || [data.orgRoleCode || data.roleCode].filter(Boolean)
    const payload = {
      ...data,
      orgRoleCode: data.orgRoleCode || data.roleCode,
      roleCodes: normalizedRoleCodes,
      orgRoleCodes: normalizedRoleCodes,
    }
    const res = await api.post('/users', payload)
    return res.data.data
  },

  async importUsers(rows: UserImportRequestRow[]): Promise<UserImportResult> {
    const payload = {
      rows: rows.map((row) => {
        const normalizedRoleCodes = row.orgRoleCodes || row.roleCodes || [row.orgRoleCode || row.roleCode].filter(Boolean)
        return {
          ...row,
          orgRoleCode: row.orgRoleCode || row.roleCode,
          roleCodes: normalizedRoleCodes,
          orgRoleCodes: normalizedRoleCodes,
        }
      }),
    }
    const res = await api.post('/users/import', payload)
    return res.data.data
  },

  async exportUsers(): Promise<UserExportResult> {
    const res = await api.get('/users/export')
    return res.data.data
  },

  async updateUserStatus(userId: string, status: string) {
    const res = await api.patch(`/users/${userId}/status`, { status })
    return res.data.data
  },

  async updateUserBasicInfo(userId: string, payload: UpdateUserBasicInfoRequest) {
    const res = await api.patch(`/users/${encodeURIComponent(userId)}/basic-info`, payload)
    return res.data.data
  },

  async getUserDeletePrecheck(userId: string): Promise<UserDeletePrecheckData> {
    const res = await api.get(`/users/${encodeURIComponent(userId)}/delete-precheck`)
    return res.data.data
  },

  async deleteUser(userId: string): Promise<DeleteUserResult> {
    const res = await api.delete(`/users/${encodeURIComponent(userId)}`)
    return res.data.data
  },

  async getUserHandoverPrecheck(userId: string): Promise<UserHandoverPrecheckData> {
    const res = await api.get(`/users/${encodeURIComponent(userId)}/handover-precheck`)
    return res.data.data
  },

  async executeUserHandover(userId: string, payload: ExecuteUserHandoverPayload): Promise<ExecuteUserHandoverResult> {
    const res = await api.post(`/users/${encodeURIComponent(userId)}/handover`, payload)
    return res.data.data
  },

  async updateUserRole(userId: string, roleCode: string) {
    const res = await api.patch(`/users/${userId}/role`, { roleCode, orgRoleCode: roleCode, roleCodes: [roleCode], orgRoleCodes: [roleCode] })
    return res.data.data
  },

  async updateUserRoles(userId: string, roleCodes: string[]) {
    const uniqueCodes = [...new Set((roleCodes || []).filter(Boolean))]
    const res = await api.patch(`/users/${userId}/roles`, { roleCodes: uniqueCodes, orgRoleCodes: uniqueCodes })
    return res.data.data
  },

  async resetPassword(userId: string, newPassword: string) {
    const res = await api.post(`/users/${userId}/reset-password`, { newPassword })
    return res.data.data
  },

  async getUserCaseRoleSummary(userId: string): Promise<UserCaseRoleSummary> {
    const res = await api.get(`/users/${encodeURIComponent(userId)}/case-roles/summary`)
    return res.data.data
  },

  async getUserCaseParticipationDetails(userId: string): Promise<UserCaseParticipationDetailData> {
    const res = await api.get(`/users/${encodeURIComponent(userId)}/case-roles/details`)
    return res.data.data
  },

  async getUserProfileV2(userId: string): Promise<TenantUserProfileV2Data> {
    const res = await api.get(`/users/${encodeURIComponent(userId)}/profile`)
    return res.data.data
  },

  async updateUserProfileV2(userId: string, payload: TenantUserProfileV2Payload): Promise<TenantUserProfileV2Data> {
    const res = await api.patch(`/users/${encodeURIComponent(userId)}/profile`, payload)
    return res.data.data
  },

  async updateUserCapabilityTagsV2(userId: string, capabilityTags: string[]) {
    const res = await api.put(`/users/${encodeURIComponent(userId)}/capability-tags`, { capabilityTags })
    return res.data.data as { userId: string; capabilityTags: string[] }
  },

  async getMyPermissionSnapshotV2(): Promise<PermissionSnapshotV2Data> {
    const res = await api.get('/me/permission-snapshot')
    return res.data.data
  }
}
