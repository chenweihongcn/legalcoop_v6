import apiClient from './client'

export interface TimelineEvent {
  eventId: string
  caseId: string
  type: string
  title: string
  summary: string
  sourceType: string
  sourceId: string
  operatorId: string
  operatorName: string
  occurredAt: string
  sensitive: boolean
  extra: Record<string, unknown> | null
}

export interface TimelineDetail extends TimelineEvent {
  requestId: string | null
  resultCode: string | null
}

export interface StageInfo {
  code: string
  label: string
}

export interface StageTransition {
  id: string
  fromStage: string
  toStage: string
  at: string
}

export interface TimelineResponse {
  events: TimelineEvent[]
  currentStage: StageInfo | null
  stageHistory: StageTransition[]
}

export const timelineApi = {
  async listTimeline(caseId: string, params: {
    page?: number; size?: number; type?: string
  } = {}): Promise<TimelineResponse> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/timeline`, { params })
    const d = res.data.data
    // Backward compat: if data is an array, wrap it
    if (Array.isArray(d)) return { events: d, currentStage: null, stageHistory: [] }
    return d
  },
  async getTimelineEvent(caseId: string, eventId: string): Promise<TimelineDetail> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/timeline/${eventId}`)
    return res.data.data
  },
}
