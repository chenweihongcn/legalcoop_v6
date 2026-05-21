import apiClient from './client'

export interface TaskListItem {
  taskId: string; caseId: string; title: string; taskType: string
  status: string; priority: string; assigneeId: string; assigneeName: string
  dueAt: string | null; assignedAt: string | null; startedAt: string | null
  submittedAt: string | null; completedAt: string | null
  relatedType: string | null; relatedId: string | null
  note: string | null; source: string | null; playbookId: string | null
  needsReview: boolean; reviewerId: string | null; reviewerName: string | null
  reviewNote: string | null; resultSummary: string | null
  createdBy: string; createdByName: string | null; createdAt: string; updatedAt: string
}
export interface TaskCreateRequest {
  title: string; taskType: string; priority?: string
  assigneeId?: string; assigneeName?: string
  dueAt?: string; relatedType?: string; relatedId?: string; note?: string
  needsReview?: boolean; reviewerId?: string; reviewerName?: string
  createdByName?: string
}
export interface TaskUpdateRequest {
  status?: string; assigneeId?: string; assigneeName?: string
  dueAt?: string; note?: string; priority?: string
  resultSummary?: string; reviewNote?: string; needsReview?: boolean
}
export interface AlertItem {
  alertId: string; caseId: string; alertType: string; severity: string
  title: string; message: string; sourceType: string; sourceId: string
  triggeredAt: string; status: string
}

export interface TaskCenterItem {
  taskId: string
  caseId: string | null
  caseTitle: string | null
  caseNo: string | null
  title: string
  taskType: string
  status: string
  priority: string
  roleInTask: string | null
  relatedType: string | null
  relatedId: string | null
  note: string | null
  dueAt: string | null
  updatedAt: string | null
}

export interface TaskMySummary {
  todayTodo: number
  weekDue: number
  overdue: number
  pendingApproval: number
  returnedForFix: number
  totalReminder: number
}

export interface TaskCenterCreateRequest {
  caseId: string
  title: string
  taskType: string
  assigneeId?: string
  priority?: string
  dueAt?: string
  note?: string
}

export interface ApprovalItem {
  approvalId: string
  caseId: string
  taskId: string
  taskTitle?: string
  taskStatus?: string
  actionType: string
  actionLabel: string
  title: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  submitterId: string
  approverId?: string
  approverName?: string
  submitReason?: string
  approveComment?: string
  rejectReason?: string
  approvedAt?: string
  rejectedAt?: string
  createdAt: string
  updatedAt: string
}

export interface ApprovalCreateRequest {
  caseId: string
  taskId: string
  actionType: 'FILE_EXECUTION_CASE' | 'RESUME_EXECUTION' | 'TRANSFER_TO_LITIGATION' | 'START_AUCTION' | 'CHANGE_SUBJECT'
  title?: string
  reason?: string
  approverId?: string
  approverName?: string
}

export const taskApi = {
  async list(caseId: string, params: { status?: string } = {}): Promise<TaskListItem[]> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/tasks`, { params })
    return res.data.data
  },
  async create(caseId: string, data: TaskCreateRequest): Promise<TaskListItem> {
    const res = await apiClient.post(`/api/tenant/cases/${caseId}/tasks`, data)
    return res.data.data
  },
  async update(caseId: string, taskId: string, data: TaskUpdateRequest): Promise<TaskListItem> {
    const res = await apiClient.patch(`/api/tenant/cases/${caseId}/tasks/${taskId}`, data)
    return res.data.data
  },
}
export const alertApi = {
  async list(caseId: string): Promise<AlertItem[]> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/alerts`)
    return res.data.data
  },
  async create(caseId: string, data: { title: string; alertType?: string; severity?: string; message?: string; sourceType?: string; sourceId?: string }): Promise<AlertItem> {
    const res = await apiClient.post(`/api/tenant/cases/${caseId}/alerts`, data)
    return res.data.data
  },
  async dismiss(caseId: string, alertId: string): Promise<void> {
    await apiClient.patch(`/api/tenant/cases/${caseId}/alerts/${alertId}`, { status: 'DISMISSED' })
  },
}

export const taskCenterApi = {
  async create(data: TaskCenterCreateRequest): Promise<TaskCenterItem> {
    const res = await apiClient.post('/api/tasks', data)
    return res.data.data
  },
  async listMy(params: {
    status?: string
    taskType?: string
    bucket?: 'today' | 'week' | 'overdue' | 'approval' | 'rework'
    pageNo?: number
    pageSize?: number
  } = {}): Promise<TaskCenterItem[]> {
    const res = await apiClient.get('/api/tasks/my', { params })
    return res.data.data
  },
  async summary(): Promise<TaskMySummary> {
    const res = await apiClient.get('/api/tasks/my/summary')
    return res.data.data
  },
  async patchStatus(taskId: string, data: { status: string; comment?: string }): Promise<TaskCenterItem> {
    const res = await apiClient.patch(`/api/tasks/${taskId}/status`, data)
    return res.data.data
  },
  async comment(taskId: string, data: { content: string }): Promise<{ id: string; taskId: string; userId: string; content: string; createdAt: string }> {
    const res = await apiClient.post(`/api/tasks/${taskId}/comment`, data)
    return res.data.data
  },
}

export const approvalApi = {
  async create(data: ApprovalCreateRequest): Promise<ApprovalItem> {
    const res = await apiClient.post('/api/approvals', data)
    return res.data.data
  },
  async approve(approvalId: string, data: { comment?: string } = {}): Promise<ApprovalItem> {
    const res = await apiClient.post(`/api/approvals/${approvalId}/approve`, data)
    return res.data.data
  },
  async reject(approvalId: string, data: { reason: string }): Promise<ApprovalItem> {
    const res = await apiClient.post(`/api/approvals/${approvalId}/reject`, data)
    return res.data.data
  },
  async listByCase(caseId: string): Promise<ApprovalItem[]> {
    const res = await apiClient.get(`/api/cases/${caseId}/approvals`)
    return res.data.data
  },
}
