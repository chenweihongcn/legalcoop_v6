import apiClient from './client'
import type {
  ApiResponse,
  GraphDTO,
  GraphDeltaDTO,
  GraphExpandRequest,
  NodeDetailDTO,
  GraphDictsDTO,
  AddEdgeRequest,
  AddAssetEdgeRequest,
  PatchEdgeRequest,
  BatchVerifyRequest,
  BatchDeleteRequest,
  EdgeDTO,
} from '../types/graph'

/**
 * Graph API per docs/14-api-freeze-sheet.md §5.4–5.6.
 */
export const graphApi = {
  /**
   * GET /api/tenant/cases/{caseId}/graph?mode=penetration&depth=1
   */
  async getGraph(
    caseId: string,
    mode = 'penetration',
    depth = 1,
    filters?: string
  ): Promise<GraphDTO> {
    const params: Record<string, string | number> = { mode, depth }
    if (filters) params.filters = filters
    const res = await apiClient.get<ApiResponse<GraphDTO>>(
      `/api/tenant/cases/${caseId}/graph`,
      { params }
    )
    return res.data.data
  },

  /**
   * POST /api/tenant/cases/{caseId}/graph/expand
   */
  async expandGraph(
    caseId: string,
    request: GraphExpandRequest
  ): Promise<GraphDeltaDTO> {
    const res = await apiClient.post<ApiResponse<GraphDeltaDTO>>(
      `/api/tenant/cases/${caseId}/graph/expand`,
      request
    )
    return res.data.data
  },

  /**
   * GET /api/tenant/cases/{caseId}/graph/node/{nodeId}
   */
  async getNodeDetail(
    caseId: string,
    nodeId: string
  ): Promise<NodeDetailDTO> {
    const res = await apiClient.get<ApiResponse<NodeDetailDTO>>(
      `/api/tenant/cases/${caseId}/graph/node/${nodeId}`
    )
    return res.data.data
  },

  /**
   * GET /api/tenant/cases/{caseId}/graph/dicts
   * Returns relation type and asset ownership dictionaries from matter_dict.
   */
  async getDicts(caseId: string): Promise<GraphDictsDTO> {
    const res = await apiClient.get<ApiResponse<GraphDictsDTO>>(
      `/api/tenant/cases/${caseId}/graph/dicts`
    )
    return res.data.data
  },

  /**
   * POST /api/tenant/cases/{caseId}/graph/edges
   * Add a new subject→subject relation.
   */
  async addEdge(caseId: string, body: AddEdgeRequest): Promise<EdgeDTO> {
    const res = await apiClient.post<ApiResponse<EdgeDTO>>(
      `/api/tenant/cases/${caseId}/graph/edges`,
      body
    )
    return res.data.data
  },

  /**
   * DELETE /api/tenant/cases/{caseId}/graph/edges/{edgeId}
   */
  async deleteEdge(caseId: string, edgeId: string): Promise<void> {
    await apiClient.delete(`/api/tenant/cases/${caseId}/graph/edges/${edgeId}`)
  },

  /**
   * PATCH /api/tenant/cases/{caseId}/graph/edges/{edgeId}
   */
  async patchEdge(caseId: string, edgeId: string, body: PatchEdgeRequest): Promise<EdgeDTO> {
    const res = await apiClient.patch<ApiResponse<EdgeDTO>>(
      `/api/tenant/cases/${caseId}/graph/edges/${edgeId}`,
      body
    )
    return res.data.data
  },

  /**
   * POST /api/tenant/cases/{caseId}/graph/edges/batch-verify
   */
  async batchVerifyEdges(caseId: string, body: BatchVerifyRequest): Promise<{ updated: number }> {
    const res = await apiClient.post<ApiResponse<{ updated: number }>>(
      `/api/tenant/cases/${caseId}/graph/edges/batch-verify`,
      body
    )
    return res.data.data
  },

  /**
   * POST /api/tenant/cases/{caseId}/graph/edges/batch-delete
   */
  async batchDeleteEdges(caseId: string, body: BatchDeleteRequest): Promise<{ deleted: number }> {
    const res = await apiClient.post<ApiResponse<{ deleted: number }>>(
      `/api/tenant/cases/${caseId}/graph/edges/batch-delete`,
      body
    )
    return res.data.data
  },

  // ── Asset-to-Asset relation endpoints (genesis graph V098) ──

  async addAssetEdge(caseId: string, body: AddAssetEdgeRequest): Promise<EdgeDTO> {
    const res = await apiClient.post<ApiResponse<EdgeDTO>>(
      `/api/tenant/cases/${caseId}/graph/asset-edges`,
      body
    )
    return res.data.data
  },

  async patchAssetEdge(caseId: string, relId: string, body: Record<string, unknown>): Promise<EdgeDTO> {
    const res = await apiClient.patch<ApiResponse<EdgeDTO>>(
      `/api/tenant/cases/${caseId}/graph/asset-edges/${relId}`,
      body
    )
    return res.data.data
  },

  async deleteAssetEdge(caseId: string, relId: string): Promise<void> {
    await apiClient.delete(`/api/tenant/cases/${caseId}/graph/asset-edges/${relId}`)
  },
}
