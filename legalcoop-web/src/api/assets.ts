import apiClient from './client'
import type { ApiResponse } from '../types/graph'

// ═══════════════════════════════════════════
// TypeScript 接口定义
// ═══════════════════════════════════════════

export interface AssetDictNode {
  code: string; name: string; level: number
  parentCode: string | null; rootCategoryCode: string | null
  sortOrder: number; enabled: boolean; builtIn: boolean
  description: string | null; extraConfigJson: Record<string, any> | null
  children: AssetDictNode[]
}

export interface AssetListItem {
  id: string; assetName: string
  level1Code: string; level1Name: string
  level2Code: string; level2Name: string
  level3Code: string | null; level3Name: string | null
  controlStatus: string; clueReliability: string
  liquidityLevel: string; disposalPriority: string
  execStatus: string | null
  estimatedValue: string | null; currency: string | null
  caseId: string; subjectId: string | null
  updatedAt: string | null
}

export interface AssetDetail extends AssetListItem {
  ownershipStatus: string
  sourceChannel: string | null; sourceNote: string | null
  sourceClue: { id: string; title: string | null; clueType: string | null; verificationStatus: string | null } | null
  propertyDescription: string | null; rightsBasis: string | null
  holderName: string | null; holderIdNo: string | null
  relatedPlatformName: string | null; relatedAccountIdentifier: string | null
  status: string; extData: Record<string, any> | null
  createdBy: string | null; updatedBy: string | null
  createdAt: string | null
}

export interface AssetAuditLog {
  id: string; assetId: string; actionType: string
  oldValues: Record<string, any> | null; newValues: Record<string, any> | null
  reason: string | null; operatorId: string | null; createdAt: string | null
}

export interface CategoryStat { code: string; name: string; count: number; totalAmount: string | null }
export interface LabelStat { label: string; count: number }
export interface CaseStat { caseId: string; assetCount: number; totalAmount: string }
export interface SubjectStat { subjectId: string; assetCount: number; totalAmount: string }

export interface AssetStats {
  byCategory: CategoryStat[]
  byCategoryAmount: CategoryStat[]
  byControlStatus: LabelStat[]
  byDisposalPriority: LabelStat[]
  byClueReliability: LabelStat[]
  byCase: CaseStat[]
  bySubject: SubjectStat[]
}

export interface PageDTO<T> { pageNo: number; pageSize: number; total: number; items: T[] }

export interface AssetCreateReq {
  caseId: string; subjectId?: string; assetName: string
  level1Code: string; level2Code: string; level3Code?: string
  ownershipStatus: string; controlStatus: string
  clueReliability: string; liquidityLevel: string; disposalPriority: string
  estimatedValue?: number; currency?: string
  sourceChannel?: string; sourceNote?: string
  propertyDescription?: string; rightsBasis?: string
  holderName?: string; holderIdNo?: string
  relatedPlatformName?: string; relatedAccountIdentifier?: string
  extData?: Record<string, any>
}

export interface AssetUpdateReq {
  assetName?: string; subjectId?: string
  ownershipStatus?: string; controlStatus?: string
  clueReliability?: string; liquidityLevel?: string; disposalPriority?: string
  estimatedValue?: number; currency?: string
  sourceChannel?: string; sourceNote?: string
  propertyDescription?: string; rightsBasis?: string
  holderName?: string; holderIdNo?: string
  relatedPlatformName?: string; relatedAccountIdentifier?: string
  extData?: Record<string, any>
}

export interface AssetReclassifyReq {
  level1Code: string; level2Code: string; level3Code?: string
  reason: string; extData?: Record<string, any>
}

export interface AssetOwnerLink {
  subjectId: string | null
  subjectName: string | null
  ownershipType: string | null
  sharePercentage: number | null
  isPrimary: boolean
  note: string | null
}

export interface CaseAssetLedgerItem {
  id: string
  caseId: string
  assetName: string
  level1Code: string | null
  level1Name?: string | null
  level2Code: string | null
  level2Name?: string | null
  level3Code: string | null
  level3Name?: string | null
  ownershipStatus: string | null
  controlStatus: string | null
  clueReliability: string | null
  liquidityLevel: string | null
  disposalPriority: string | null
  estimatedValue: string | null
  currency: string | null
  subjectId: string | null
  sourceType: 'MANUAL' | 'FROM_CLUE'
  sourceClueId: string | null
  dataSource: string | null
  execStatus: 'PENDING' | 'FROZEN' | 'AUCTION' | 'DISPOSED' | 'RETURNED'
  status: string
  ownerSummary: string | null
  owners: AssetOwnerLink[]
  propertyDescription: string | null
  rightsBasis: string | null
  sourceNote: string | null
  holderName: string | null
  holderIdNo: string | null
  relatedPlatformName: string | null
  relatedAccountIdentifier: string | null
  detail: Record<string, any>
  createdAt: string | null
  updatedAt: string | null
}

export interface CaseAssetLedgerList {
  items: CaseAssetLedgerItem[]
  summary: {
    count: number
    totalAmount: number
    totalCurrency: string
  }
}

export interface AvailableAssetClue {
  id: string
  clueType: string
  clueTypeName?: string | null
  title: string
  summary: string | null
  verificationStatus: string
  linkedSubjectId: string | null
  linkedSubjectName: string | null
  amount: string | null
  currency: string | null
  detail: Record<string, any>
  imported: boolean
  createdAt: string | null
}

export interface CaseAssetCreateReq {
  assetName: string
  level1Code: string
  level2Code?: string
  level3Code?: string
  subjectId?: string | null
  ownershipType?: string
  sharePercentage?: number | null
  ownershipStatus?: string
  controlStatus?: string
  clueReliability?: string
  liquidityLevel?: string
  disposalPriority?: string
  estimatedValue?: number | null
  currency?: string
  dataSource?: string | null
  propertyDescription?: string | null
  rightsBasis?: string | null
  holderName?: string | null
  holderIdNo?: string | null
  relatedPlatformName?: string | null
  relatedAccountIdentifier?: string | null
  detail?: Record<string, any>
  execStatus?: 'PENDING' | 'FROZEN' | 'AUCTION' | 'DISPOSED' | 'RETURNED'
}

export interface CaseAssetDetail extends CaseAssetLedgerItem {
  sourceClue?: {
    id: string
    title: string | null
    clueType: string | null
    verificationStatus: string | null
  } | null
}

// ═══════════════════════════════════════════
// API 调用
// ═══════════════════════════════════════════

export const assetApi = {

  /** 获取完整字典树 */
  async getDictTree(): Promise<AssetDictNode[]> {
    const res = await apiClient.get<ApiResponse<AssetDictNode[]>>('/api/tenant/asset-dicts/tree')
    return res.data.data
  },

  /** 获取按一级分类的子树 */
  async getDictSubTree(rootCode: string): Promise<AssetDictNode[]> {
    const res = await apiClient.get<ApiResponse<AssetDictNode[]>>(`/api/tenant/asset-dicts/tree/${rootCode}`)
    return res.data.data
  },

  /** 分页查询财产列表 */
  async listAssets(params: {
    pageNo?: number; pageSize?: number
    level1Code?: string; level2Code?: string; level3Code?: string
    controlStatus?: string; clueReliability?: string; liquidityLevel?: string
    disposalPriority?: string; execStatus?: string; caseId?: string; subjectId?: string; keyword?: string
  } = {}): Promise<PageDTO<AssetListItem>> {
    const res = await apiClient.get<ApiResponse<PageDTO<AssetListItem>>>('/api/tenant/assets', {
      params: { pageNo: 1, pageSize: 20, ...params }
    })
    return res.data.data
  },

  /** 获取财产详情 */
  async getDetail(assetId: string): Promise<AssetDetail> {
    const res = await apiClient.get<ApiResponse<AssetDetail>>(`/api/tenant/assets/${assetId}`)
    return res.data.data
  },

  /** 新增财产 */
  async create(req: AssetCreateReq): Promise<AssetDetail> {
    const res = await apiClient.post<ApiResponse<AssetDetail>>('/api/tenant/assets', req)
    return res.data.data
  },

  /** 编辑财产 (禁止修改分类) */
  async update(assetId: string, req: AssetUpdateReq): Promise<AssetDetail> {
    const res = await apiClient.put<ApiResponse<AssetDetail>>(`/api/tenant/assets/${assetId}`, req)
    return res.data.data
  },

  /** 删除财产 */
  async remove(assetId: string): Promise<void> {
    await apiClient.delete(`/api/tenant/assets/${assetId}`)
  },

  /** 分类调整 (reason 必填, 走专用接口) */
  async reclassify(assetId: string, req: AssetReclassifyReq): Promise<AssetDetail> {
    const res = await apiClient.post<ApiResponse<AssetDetail>>(`/api/tenant/assets/${assetId}/reclassify`, req)
    return res.data.data
  },

  /** 获取审计日志 */
  async getAuditLogs(assetId: string): Promise<AssetAuditLog[]> {
    const res = await apiClient.get<ApiResponse<AssetAuditLog[]>>(`/api/tenant/assets/${assetId}/audit-logs`)
    return res.data.data
  },

  /** 统计接口 */
  async getStats(params?: { caseId?: string; subjectId?: string }): Promise<AssetStats> {
    const res = await apiClient.get<ApiResponse<AssetStats>>('/api/tenant/assets/stats', { params })
    return res.data.data
  },

  async listCaseLedger(caseId: string, params: {
    execStatus?: string
    level1Code?: string
    keyword?: string
  } = {}): Promise<CaseAssetLedgerList> {
    const res = await apiClient.get<ApiResponse<CaseAssetLedgerList>>(
      `/api/tenant/cases/${caseId}/assets`,
      { params }
    )
    return res.data.data
  },

  async getCaseAssetDetail(caseId: string, assetId: string): Promise<CaseAssetDetail> {
    const res = await apiClient.get<ApiResponse<CaseAssetDetail>>(
      `/api/tenant/cases/${caseId}/assets/${assetId}`
    )
    return res.data.data
  },

  async createCaseAsset(caseId: string, body: CaseAssetCreateReq): Promise<CaseAssetDetail> {
    const res = await apiClient.post<ApiResponse<CaseAssetDetail>>(
      `/api/tenant/cases/${caseId}/assets`,
      body
    )
    return res.data.data
  },

  async updateCaseAssetStatus(
    caseId: string,
    assetId: string,
    execStatus: CaseAssetLedgerItem['execStatus']
  ): Promise<CaseAssetDetail> {
    const res = await apiClient.patch<ApiResponse<CaseAssetDetail>>(
      `/api/tenant/cases/${caseId}/assets/${assetId}/status`,
      { execStatus }
    )
    return res.data.data
  },

  async listAvailableClues(caseId: string): Promise<AvailableAssetClue[]> {
    const res = await apiClient.get<ApiResponse<AvailableAssetClue[]>>(
      `/api/tenant/cases/${caseId}/assets/available-clues`
    )
    return res.data.data
  },

  async importClues(caseId: string, clueIds: string[]): Promise<Array<{ clueId: string; assetId: string; skipped: boolean }>> {
    const res = await apiClient.post<ApiResponse<Array<{ clueId: string; assetId: string; skipped: boolean }>>>(
      `/api/tenant/cases/${caseId}/assets/import-clues`,
      { clueIds }
    )
    return res.data.data
  },
}
