/**
 * 任务流 / 审批流 — API 层
 * Workflow API：任务生命周期 + 审批生命周期 + 模板 + 审计
 */
import apiClient from './client'
import type {
  WorkflowTask, WorkflowApproval, WorkflowAuditEntry, WorkflowOverview,
  TaskFlowStatus, ApprovalFlowStatus, ApprovalActionType,
  TaskType, TaskPriority, TaskSource,
} from '../types/workflow'

// ═══════════════════════════════════════════
// 请求 DTO
// ═══════════════════════════════════════════

export interface TaskCreateRequest {
  caseId: string
  title: string
  description?: string
  taskType: TaskType
  priority?: TaskPriority
  source?: TaskSource
  stageCode?: string
  matterCode?: string
  deliverable?: string
  blocksWhat?: string
  assigneeId?: string
  assigneeName?: string
  reviewerId?: string
  reviewerName?: string
  dueAt?: string
  templateCode?: string
  note?: string
}

export interface TaskTransitionRequest {
  toStatus: TaskFlowStatus
  comment?: string
  returnReason?: string
  correctionNote?: string
  reassigneeId?: string
  reassigneeName?: string
  resultSummary?: string
}

export interface ApprovalCreateRequest {
  caseId: string
  actionType: ApprovalActionType
  title?: string
  reason?: string
  approverId?: string
  approverName?: string
  relatedTaskId?: string
  followUpTasks?: Array<{
    taskType: TaskType
    title: string
    assigneeRole: string
  }>
}

export interface ApprovalDecisionRequest {
  comment?: string
  reason?: string
  returnComment?: string
  correctionNote?: string
}

// ═══════════════════════════════════════════
// 任务流 API
// ═══════════════════════════════════════════

export const workflowTaskApi = {
  /** 创建任务 */
  async create(data: TaskCreateRequest): Promise<WorkflowTask> {
    const res = await apiClient.post('/api/workflow/tasks', data)
    return res.data.data
  },

  /** 查询案件下的任务 */
  async listByCase(caseId: string, params: {
    status?: TaskFlowStatus; taskType?: TaskType; assigneeId?: string
  } = {}): Promise<WorkflowTask[]> {
    const res = await apiClient.get(`/api/workflow/cases/${caseId}/tasks`, { params })
    return res.data.data
  },

  /** 查询我的任务 */
  async listMy(params: {
    status?: TaskFlowStatus; priority?: TaskPriority
    bucket?: 'today' | 'week' | 'overdue' | 'returned'
    pageNo?: number; pageSize?: number
  } = {}): Promise<WorkflowTask[]> {
    const res = await apiClient.get('/api/workflow/tasks/my', { params })
    return res.data.data
  },

  /** 获取任务详情 */
  async get(taskId: string): Promise<WorkflowTask> {
    const res = await apiClient.get(`/api/workflow/tasks/${taskId}`)
    return res.data.data
  },

  /** 任务状态流转 */
  async transition(taskId: string, data: TaskTransitionRequest): Promise<WorkflowTask> {
    const res = await apiClient.post(`/api/workflow/tasks/${taskId}/transition`, data)
    return res.data.data
  },

  /** 接收任务 */
  async accept(taskId: string): Promise<WorkflowTask> {
    return this.transition(taskId, { toStatus: 'IN_PROGRESS' })
  },

  /** 提交任务 */
  async submit(taskId: string, resultSummary?: string): Promise<WorkflowTask> {
    return this.transition(taskId, { toStatus: 'PENDING_REVIEW', resultSummary })
  },

  /** 完成任务 */
  async complete(taskId: string, comment?: string): Promise<WorkflowTask> {
    return this.transition(taskId, { toStatus: 'COMPLETED', comment })
  },

  /** 退回任务 */
  async returnTask(taskId: string, reason: string): Promise<WorkflowTask> {
    return this.transition(taskId, { toStatus: 'RETURNED', returnReason: reason })
  },

  /** 重新分派 */
  async reassign(taskId: string, assigneeId: string, assigneeName?: string): Promise<WorkflowTask> {
    return this.transition(taskId, {
      toStatus: 'PENDING_ACCEPT',
      reassigneeId: assigneeId,
      reassigneeName: assigneeName,
    })
  },

  /** 取消任务 */
  async cancel(taskId: string, comment?: string): Promise<WorkflowTask> {
    return this.transition(taskId, { toStatus: 'CANCELLED', comment })
  },

  /** 关闭任务 */
  async close(taskId: string, comment?: string): Promise<WorkflowTask> {
    return this.transition(taskId, { toStatus: 'CLOSED', comment })
  },

  /** 我的任务摘要 */
  async mySummary(): Promise<{
    todayTodo: number; weekDue: number; overdue: number
    pendingReview: number; returned: number; total: number
  }> {
    const res = await apiClient.get('/api/workflow/tasks/my/summary')
    return res.data.data
  },
}

// ═══════════════════════════════════════════
// 审批流 API
// ═══════════════════════════════════════════

export const workflowApprovalApi = {
  /** 创建审批 */
  async create(data: ApprovalCreateRequest): Promise<WorkflowApproval> {
    const res = await apiClient.post('/api/workflow/approvals', data)
    return res.data.data
  },

  /** 提交审批（从草稿→待审批） */
  async submit(approvalId: string): Promise<WorkflowApproval> {
    const res = await apiClient.post(`/api/workflow/approvals/${approvalId}/submit`)
    return res.data.data
  },

  /** 审批通过 */
  async approve(approvalId: string, data: ApprovalDecisionRequest = {}): Promise<WorkflowApproval> {
    const res = await apiClient.post(`/api/workflow/approvals/${approvalId}/approve`, data)
    return res.data.data
  },

  /** 审批驳回 */
  async reject(approvalId: string, data: ApprovalDecisionRequest): Promise<WorkflowApproval> {
    const res = await apiClient.post(`/api/workflow/approvals/${approvalId}/reject`, data)
    return res.data.data
  },

  /** 退回补正 */
  async returnForCorrection(approvalId: string, data: ApprovalDecisionRequest): Promise<WorkflowApproval> {
    const res = await apiClient.post(`/api/workflow/approvals/${approvalId}/return`, data)
    return res.data.data
  },

  /** 补正后重提 */
  async resubmit(approvalId: string, data: { correctionNote?: string } = {}): Promise<WorkflowApproval> {
    const res = await apiClient.post(`/api/workflow/approvals/${approvalId}/resubmit`, data)
    return res.data.data
  },

  /** 撤回审批 */
  async withdraw(approvalId: string): Promise<WorkflowApproval> {
    const res = await apiClient.post(`/api/workflow/approvals/${approvalId}/withdraw`)
    return res.data.data
  },

  /** 查询案件下的审批 */
  async listByCase(caseId: string, params: {
    status?: ApprovalFlowStatus; actionType?: ApprovalActionType
  } = {}): Promise<WorkflowApproval[]> {
    const res = await apiClient.get(`/api/workflow/cases/${caseId}/approvals`, { params })
    return res.data.data
  },

  /** 查询我的待审批 */
  async listMyPending(): Promise<WorkflowApproval[]> {
    const res = await apiClient.get('/api/workflow/approvals/my-pending')
    return res.data.data
  },

  /** 获取审批详情 */
  async get(approvalId: string): Promise<WorkflowApproval> {
    const res = await apiClient.get(`/api/workflow/approvals/${approvalId}`)
    return res.data.data
  },
}

// ═══════════════════════════════════════════
// 审计 API
// ═══════════════════════════════════════════

export const workflowAuditApi = {
  /** 查询审计日志 */
  async list(params: {
    targetId?: string; targetType?: 'TASK' | 'APPROVAL'
    caseId?: string; operatorId?: string
    action?: string; pageNo?: number; pageSize?: number
  } = {}): Promise<WorkflowAuditEntry[]> {
    const res = await apiClient.get('/api/workflow/audit', { params })
    return res.data.data
  },

  /** 查询案件的工作流审计 */
  async listByCase(caseId: string): Promise<WorkflowAuditEntry[]> {
    const res = await apiClient.get(`/api/workflow/cases/${caseId}/audit`)
    return res.data.data
  },
}

// ═══════════════════════════════════════════
// 总览 API
// ═══════════════════════════════════════════

export const workflowOverviewApi = {
  /** 获取工作流总览统计 */
  async get(): Promise<WorkflowOverview> {
    const res = await apiClient.get('/api/workflow/overview')
    const payload = res.data.data || {}
    return {
      taskStats: {
        total: Number(payload.taskStats?.total ?? payload.tasks?.total ?? 0),
        pending: Number(payload.taskStats?.pending ?? payload.tasks?.pending ?? 0),
        inProgress: Number(payload.taskStats?.inProgress ?? payload.tasks?.inProgress ?? 0),
        completed: Number(payload.taskStats?.completed ?? payload.tasks?.completed ?? 0),
        overdue: Number(payload.taskStats?.overdue ?? payload.tasks?.overdue ?? 0),
        returned: Number(payload.taskStats?.returned ?? payload.tasks?.returned ?? 0),
      },
      approvalStats: {
        total: Number(payload.approvalStats?.total ?? payload.approvals?.total ?? 0),
        pending: Number(payload.approvalStats?.pending ?? payload.approvals?.pending ?? 0),
        approved: Number(payload.approvalStats?.approved ?? payload.approvals?.approved ?? 0),
        rejected: Number(payload.approvalStats?.rejected ?? payload.approvals?.rejected ?? 0),
        returned: Number(payload.approvalStats?.returned ?? payload.approvals?.returned ?? 0),
        avgProcessHours: Number(payload.approvalStats?.avgProcessHours ?? payload.approvals?.avgProcessHours ?? 0),
      },
      todayActivity: {
        tasksCreated: Number(payload.todayActivity?.tasksCreated ?? 0),
        tasksCompleted: Number(payload.todayActivity?.tasksCompleted ?? 0),
        approvalsSubmitted: Number(payload.todayActivity?.approvalsSubmitted ?? 0),
        approvalsProcessed: Number(payload.todayActivity?.approvalsProcessed ?? 0),
      },
    }
  },
}
