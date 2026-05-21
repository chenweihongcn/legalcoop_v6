import apiClient from './client'
import type {
  SubjectProfile,
  SubjectCreateRequest,
  SubjectUpdateRequest,
  SubjectSearchParams,
  SubjectMatchResult,
  SubjectSyncRequest,
  CaseSubjectRelation,
  SubjectTypeLv1,
  CaseRoleCode,
  InfoSourceType,
  SubjectContact,
  SubjectAddress,
  LiabilityType,
  CaseSubjectRoleConvertRequest,
  CaseSubjectRoleConvertResult,
} from '../types/subjects'

export interface SubjectChangeLogItem {
  id: string
  subjectId: string
  fieldName: string
  fieldLabel: string
  oldValue: string
  newValue: string
  changedBy: string
  changedByUserId?: string | null
  changedAt: string
  reason?: string | null
  actionCode?: string
  actorRoleCode?: string | null
}

export interface SubjectSearchStats {
  total: number
  persons: number
  entities: number
  unincorporated: number
  multiCase: number
  inactive?: number
}

export interface SubjectDeletePrecheckIssue {
  code: string
  label: string
  count: number
}

function normalizeMatchedSubjectProfile(payload: any): SubjectProfile {
  return {
    subjectId: String(payload?.subjectId || payload?.id || '').trim(),
    tenantId: String(payload?.tenantId || '').trim(),
    subjectNo: payload?.subjectNo ? String(payload.subjectNo).trim() : undefined,
    activeFlag: payload?.activeFlag === undefined ? true : Boolean(payload.activeFlag),
    deletedFlag: payload?.deletedFlag === undefined ? undefined : Boolean(payload.deletedFlag),
    status: payload?.status ? String(payload.status).trim() : undefined,
    subjectType: (payload?.subjectType || 'NATURAL_PERSON') as SubjectTypeLv1,
    subjectTypeLv2: payload?.subjectTypeLv2,
    name: String(payload?.name || '').trim(),
    nameNormalized: payload?.nameNormalized ? String(payload.nameNormalized).trim() : undefined,
    shortName: payload?.shortName ? String(payload.shortName).trim() : undefined,
    anchorId: String(payload?.anchorId || payload?.idNumber || payload?.unifiedSocialCreditCode || '').trim(),
    idNumber: payload?.idNumber ? String(payload.idNumber).trim() : undefined,
    idNumberMasked: payload?.idNumberMasked ? String(payload.idNumberMasked).trim() : undefined,
    unifiedSocialCreditCode: payload?.unifiedSocialCreditCode ? String(payload.unifiedSocialCreditCode).trim() : undefined,
    subjectIdentityHash: payload?.subjectIdentityHash ? String(payload.subjectIdentityHash).trim() : undefined,
    identityAnchorLevel: payload?.identityAnchorLevel,
    contactMobile: payload?.contactMobile ? String(payload.contactMobile).trim() : undefined,
    contactPhone: payload?.contactPhone ? String(payload.contactPhone).trim() : undefined,
    contactEmail: payload?.contactEmail ? String(payload.contactEmail).trim() : undefined,
    contactWechat: payload?.contactWechat ? String(payload.contactWechat).trim() : undefined,
    contactAddress: payload?.contactAddress ? String(payload.contactAddress).trim() : undefined,
    representativeRoleType: payload?.representativeRoleType,
    representativeName: payload?.representativeName ? String(payload.representativeName).trim() : undefined,
    registeredCapital: payload?.registeredCapital ? String(payload.registeredCapital).trim() : undefined,
    establishmentDate: payload?.establishmentDate ? String(payload.establishmentDate).trim() : undefined,
    businessStatus: payload?.businessStatus,
    addresses: Array.isArray(payload?.addresses) ? payload.addresses : [],
    aliases: Array.isArray(payload?.aliases) ? payload.aliases : [],
    contacts: Array.isArray(payload?.contacts) ? payload.contacts : [],
    tags: Array.isArray(payload?.tags) ? payload.tags.map((tag: unknown) => String(tag)) : [],
    caseCount: Number(payload?.caseCount || 0),
    caseRoles: Array.isArray(payload?.caseRoles) ? payload.caseRoles : [],
    createdAt: String(payload?.createdAt || payload?.created_at || ''),
    updatedAt: String(payload?.updatedAt || payload?.updated_at || ''),
    createdBy: payload?.createdBy ? String(payload.createdBy).trim() : undefined,
  }
}

export async function normalizeSubjectMatchResult(
  payload: any,
  loadProfile?: (subjectId: string) => Promise<SubjectProfile>,
): Promise<SubjectMatchResult> {
  const data = payload || {}
  if (!data?.matched) {
    return {
      matched: false,
      matchType: data?.matchType || 'NONE',
      weakCandidates: Array.isArray(data?.weakCandidates) ? data.weakCandidates : [],
    }
  }

  if (data.profile) {
    return {
      matched: true,
      matchType: data.matchType || 'EXACT_ANCHOR',
      profile: data.profile,
      weakCandidates: Array.isArray(data.weakCandidates) ? data.weakCandidates : [],
    }
  }

  const subjectId = String(data.subjectId || data.id || '').trim()
  if (!subjectId) {
    return {
      matched: false,
      matchType: 'NONE',
      weakCandidates: [],
    }
  }

  if (loadProfile) {
    try {
      const profile = await loadProfile(subjectId)
      return {
        matched: true,
        matchType: data.matchType || 'EXACT_ANCHOR',
        profile,
        weakCandidates: Array.isArray(data.weakCandidates) ? data.weakCandidates : [],
      }
    } catch {
      // Fall back to the flat payload shape when detail loading is unavailable.
    }
  }

  return {
    matched: true,
    matchType: data.matchType || 'EXACT_ANCHOR',
    profile: normalizeMatchedSubjectProfile(data),
    weakCandidates: Array.isArray(data.weakCandidates) ? data.weakCandidates : [],
  }
}

export interface SubjectDeletePrecheckResult {
  subjectSummary: {
    subjectId: string
    name: string
    activeFlag: boolean
    mergeStatus?: string
    deletedFlag?: boolean
  }
  allowHardDelete: boolean
  requiresManualConfirmation: boolean
  blockingRefCount: number
  weakRefCount: number
  recommendedAction: 'HARD_DELETE' | 'DEACTIVATE' | 'MANUAL_REVIEW' | string
  blockingRefs: SubjectDeletePrecheckIssue[]
  reviewRefs: SubjectDeletePrecheckIssue[]
  precheckToken: string
  expiresAt: string
}

/**
 * 主体主档 API — 团队级主体 CRUD + 共享检索
 */
export const subjectApi = {
  /** 检索主体（关键词/锚点） */
  async search(params: SubjectSearchParams): Promise<{ items: SubjectProfile[]; total: number; stats?: SubjectSearchStats }> {
    const res = await apiClient.get('/api/subjects', { params })
    return res.data.data
  },

  /** 根据锚点精确命中（身份证号/统一社会信用代码） */
  async matchByAnchor(anchorId: string): Promise<SubjectMatchResult> {
    const res = await apiClient.get('/api/subjects/match', { params: { anchorId } })
    return normalizeSubjectMatchResult(res.data.data, (subjectId) => subjectApi.getProfile(subjectId))
  },

  /** 根据名称弱匹配候选 */
  async suggestByName(name: string): Promise<SubjectProfile[]> {
    const res = await apiClient.get('/api/subjects/suggest', { params: { name } })
    return res.data.data
  },

  /** 获取主体主档详情 */
  async getProfile(subjectId: string): Promise<SubjectProfile> {
    const res = await apiClient.get(`/api/subjects/${subjectId}`)
    return res.data.data
  },

  /** 创建主体主档 */
  async create(data: SubjectCreateRequest): Promise<SubjectProfile> {
    const res = await apiClient.post('/api/subjects', data)
    return res.data.data
  },

  /** 更新主体主档基础信息 */
  async update(subjectId: string, data: SubjectUpdateRequest): Promise<SubjectProfile> {
    const res = await apiClient.patch(`/api/subjects/${subjectId}`, data)
    return res.data.data
  },

  /** 更新主体状态（启用/停用） */
  async updateStatus(subjectId: string, data: { active?: boolean; status?: string; reason?: string }): Promise<{ subjectId: string; activeFlag: boolean; status: string }> {
    const res = await apiClient.patch(`/api/subjects/${subjectId}/status`, data)
    return res.data.data
  },

  /** 主体停用 */
  async deactivate(subjectId: string, reason?: string): Promise<{ subjectId: string; activeFlag: boolean; status: string }> {
    const res = await apiClient.post(`/api/subjects/${subjectId}/deactivate`, { reason })
    return res.data.data
  },

  /** 主体恢复 */
  async restore(subjectId: string, reason?: string): Promise<{ subjectId: string; activeFlag: boolean; status: string }> {
    const res = await apiClient.post(`/api/subjects/${subjectId}/restore`, { reason })
    return res.data.data
  },

  /** 删除前预检 */
  async deletePrecheck(subjectId: string, reason?: string): Promise<SubjectDeletePrecheckResult> {
    const res = await apiClient.post(`/api/subjects/${subjectId}/delete-precheck`, { reason })
    return res.data.data
  },

  /** 删除主体（必须附带预检 token） */
  async removeSubject(subjectId: string, data: { precheckToken: string; reason?: string }): Promise<{ subjectId: string; deleted: boolean }> {
    const res = await apiClient.delete(`/api/subjects/${subjectId}`, { data })
    return res.data.data
  },

  /** 获取主体字段变更记录 */
  async listChangeLogs(subjectId: string, params?: { pageNo?: number; pageSize?: number }): Promise<{ items: SubjectChangeLogItem[]; total: number }> {
    const res = await apiClient.get(`/api/subjects/${subjectId}/change-logs`, { params })
    return res.data.data
  },

  /** 向主体主档沉淀案件信息（受控同步） */
  async syncFromCase(subjectId: string, data: SubjectSyncRequest): Promise<SubjectProfile> {
    const res = await apiClient.post(`/api/subjects/${subjectId}/sync`, data)
    return res.data.data
  },

  /** 获取主体关联的所有案件关系 */
  async listCaseRelations(subjectId: string): Promise<CaseSubjectRelation[]> {
    const res = await apiClient.get(`/api/subjects/${subjectId}/cases`)
    return res.data.data
  },
}

/**
 * 案件-主体关系 API — 案件内主体引用管理
 */
export const caseSubjectApi = {
  /** 获取案件全部主体关系 */
  async list(caseId: string): Promise<CaseSubjectRelation[]> {
    const res = await apiClient.get(`/api/cases/${caseId}/subjects`)
    return res.data.data
  },

  /** 向案件添加主体关系（引用已有主档或新建并引用） */
  async add(caseId: string, data: {
    subjectId?: string
    name: string
    anchorId?: string
    subjectType: SubjectTypeLv1
    caseRoleCode: CaseRoleCode
    baseCategoryCode?: string
    mainProcedureCode?: string
    subProcedureCode?: string
    procedureRoleCode?: string
    relationTags?: string[]
    liabilityType?: LiabilityType
    obligationAmount?: number
    isCoreTarget?: boolean
    isControlTarget?: boolean
    contacts?: Omit<SubjectContact, 'contactId'>[]
    addresses?: Omit<SubjectAddress, 'addressId'>[]
    caseSpecificRemark?: string
    sourceType?: InfoSourceType
  }): Promise<CaseSubjectRelation> {
    const res = await apiClient.post(`/api/cases/${caseId}/subjects`, data)
    return res.data.data
  },

  /** 更新案件-主体角色/备注 */
  async update(caseId: string, relationId: string, data: {
    caseRoleCode?: CaseRoleCode
    roleInCase?: CaseRoleCode
    baseCategoryCode?: string
    mainProcedureCode?: string
    subProcedureCode?: string
    procedureRoleCode?: string
    relationTags?: string[]
    liabilityType?: LiabilityType
    obligationAmount?: number
    isCoreTarget?: boolean
    isControlTarget?: boolean
    caseSpecificRemark?: string
  }): Promise<CaseSubjectRelation> {
    const res = await apiClient.patch(`/api/cases/${caseId}/subjects/${relationId}`, data)
    return res.data.data
  },

  /** 移除案件-主体关系 */
  async remove(caseId: string, relationId: string): Promise<void> {
    await apiClient.delete(`/api/cases/${caseId}/subjects/${relationId}`)
  },

  /** 案件主体角色转换（保留旧关系并新增新关系） */
  async convertRole(caseId: string, subjectId: string, data: CaseSubjectRoleConvertRequest): Promise<CaseSubjectRoleConvertResult> {
    const res = await apiClient.post(`/api/cases/${caseId}/subjects/${subjectId}/convert-role`, data)
    return res.data.data
  },
}
