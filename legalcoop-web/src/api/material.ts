import apiClient from './client'

export interface MaterialChecklistItem {
  code: string
  label: string
  type: 'document' | 'evidence'
  required: boolean
  present: boolean
}

export interface MaterialReadiness {
  caseId: string
  stage: string
  stageLabel: string
  checklist: MaterialChecklistItem[]
  readyCount: number
  totalRequired: number
  readinessScore: number
  nextStage: string | null
  nextStageChecklist: MaterialChecklistItem[]
}

export const materialApi = {
  async getReadiness(caseId: string): Promise<MaterialReadiness> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/material-readiness`)
    return r.data.data
  },
}
