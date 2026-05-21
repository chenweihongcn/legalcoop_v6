import apiClient from './client'
import type { ApiResponse } from '../types/graph'
import type {
  StageGuidanceResult,
  ExperienceItem,
  CreateExperiencePayload,
  ExperienceStatus,
} from '../types/stageGuidance'

export const stageGuidanceApi = {
  /** 获取案件的阶段推进指导（门控 + 经验推荐） */
  async getStageGuidance(caseId: string): Promise<StageGuidanceResult> {
    const res = await apiClient.get<ApiResponse<StageGuidanceResult>>(
      `/api/tenant/cases/${caseId}/stage-guidance`
    )
    return res.data.data
  },

  /** 采纳经验事项 → 自动创建案件任务 */
  async adoptExperienceItem(itemId: string, caseId: string): Promise<{ taskId: string }> {
    const res = await apiClient.post<ApiResponse<{ taskId: string }>>(
      `/api/tenant/experience-items/${itemId}/adopt`, { caseId }
    )
    return res.data.data
  },

  /** 新增经验事项（手动录入） */
  async createExperienceItem(payload: CreateExperiencePayload): Promise<ExperienceItem> {
    const res = await apiClient.post<ApiResponse<ExperienceItem>>(
      '/api/tenant/experience-items', payload
    )
    return res.data.data
  },

  /** 查询经验事项列表 */
  async listExperienceItems(params?: {
    stageCode?: string
    caseType?: string
    status?: string
    sourceId?: string
    sourceType?: string
  }): Promise<ExperienceItem[]> {
    const res = await apiClient.get<ApiResponse<ExperienceItem[]>>(
      '/api/tenant/experience-items', { params }
    )
    return res.data.data
  },

  /** 更新经验事项状态（候选 / 启用 / 停用） */
  async updateExperienceItemStatus(itemId: string, status: ExperienceStatus): Promise<{ id: string; status: ExperienceStatus }> {
    const res = await apiClient.patch<ApiResponse<{ id: string; status: ExperienceStatus }>>(
      `/api/tenant/experience-items/${itemId}/status`, { status }
    )
    return res.data.data
  },

  /** 更新阶段任务（状态/负责人/备注） */
  async updateStageTask(
    caseId: string,
    taskId: string,
    data: { status?: string; ownerUserId?: string; completionNote?: string }
  ): Promise<any> {
    const res = await apiClient.patch(
      `/api/tenant/cases/${caseId}/stage-tasks/${taskId}`, data
    )
    return res.data.data
  },
}
