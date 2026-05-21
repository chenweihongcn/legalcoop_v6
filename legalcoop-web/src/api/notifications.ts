import apiClient from './client'

export interface NotificationItem {
  id: string; type: string; title: string; message: string
  sourceType: string; sourceId: string; caseId: string; caseName: string
  link: string; isRead: boolean; createdAt: string
}

export interface MyTaskItem {
  taskId: string; caseId: string; caseTitle: string; caseNumber: string
  title: string; taskType: string; status: string; priority: string
  assigneeId: string; assigneeName: string; dueAt: string | null
  startedAt: string | null; completedAt: string | null
  needsReview: boolean; note: string | null; createdBy: string
  createdByName: string | null; createdAt: string; reviewNote: string | null
}

export interface MonitorStats { total: number; done: number; active: number; overdue: number; completionRate: number }
export interface MonitorCaseGroup {
  caseId: string; caseTitle: string; caseNumber: string
  tasks: Array<{
    taskId: string; title: string; taskType: string; status: string; priority: string
    assigneeId: string; assigneeName: string; dueAt: string | null
    startedAt: string | null; completedAt: string | null; createdAt: string
    needsReview: boolean; reviewNote: string | null; note: string | null; resultSummary: string | null
  }>
}

export interface TeamMemberTasks {
  userId: string; name: string; total: number; done: number; active: number; overdue: number
}

export const myTaskApi = {
  async list(userId?: string): Promise<MyTaskItem[]> {
    const res = await apiClient.get('/api/tenant/my-tasks', { params: { userId } })
    return res.data.data
  },
  async monitor(userId?: string): Promise<{ stats: MonitorStats; cases: MonitorCaseGroup[] }> {
    const res = await apiClient.get('/api/tenant/tasks-monitor', { params: { userId } })
    return res.data.data
  },
  async teamTasks(): Promise<TeamMemberTasks[]> {
    const res = await apiClient.get('/api/tenant/team-tasks')
    return res.data.data
  },
}

export const notificationApi = {
  async list(userId?: string): Promise<{ unread: number; items: NotificationItem[] }> {
    const res = await apiClient.get('/api/tenant/notifications', { params: { userId } })
    return res.data.data
  },
  async markRead(notifId: string): Promise<void> {
    await apiClient.patch(`/api/tenant/notifications/${notifId}/read`)
  },
  async markAllRead(userId?: string): Promise<void> {
    await apiClient.patch('/api/tenant/notifications/read-all', { userId })
  },
}
