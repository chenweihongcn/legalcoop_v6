import apiClient from './client'

export interface EvidenceListItem {
  evidenceId: string
  title: string
  evidenceType: string
  caseId: string
  subjectId: string | null
  clueId: string | null
  fileId: string | null
  fileName: string | null
  status: string
  uploadedAt: string
  createdBy: string
}

export interface EvidenceDetail {
  evidenceId: string
  title: string
  evidenceType: string
  caseId: string
  subjectId: string | null
  clueId: string | null
  fileId: string | null
  fileName: string | null
  fileContentType: string | null
  fileSize: number | null
  summary: string | null
  status: string
  sensitivityLevel: string
  createdBy: string
  createdAt: string
}

export interface EvidenceCreateRequest {
  title: string
  evidenceType: string
  subjectId?: string
  clueId?: string
  fileId?: string
  summary?: string
}

export interface PresignUploadResponse {
  fileId: string
  objectKey: string
  uploadUrl: string
  expireAt: string
}

export interface PresignDownloadResponse {
  downloadUrl: string
  expireAt: string
}

export const evidenceApi = {
  async listEvidences(caseId: string): Promise<EvidenceListItem[]> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/evidences`)
    return res.data.data
  },

  async getEvidenceDetail(caseId: string, evidenceId: string): Promise<EvidenceDetail> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/evidences/${evidenceId}`)
    return res.data.data
  },

  async createEvidence(caseId: string, data: EvidenceCreateRequest): Promise<EvidenceListItem> {
    const res = await apiClient.post(`/api/tenant/cases/${caseId}/evidences`, data)
    return res.data.data
  },

  async presignUpload(fileName: string, contentType: string, size: number, bizType: string): Promise<PresignUploadResponse> {
    const res = await apiClient.post('/api/tenant/files/presign-upload', { fileName, contentType, size, bizType })
    return res.data.data
  },

  async completeUpload(fileId: string, etag: string, size: number): Promise<void> {
    await apiClient.post('/api/tenant/files/complete', { fileId, etag, size, status: 'COMPLETE' })
  },

  async presignDownload(fileId: string): Promise<PresignDownloadResponse> {
    const res = await apiClient.get(`/api/tenant/files/${fileId}/presign-download`)
    return res.data.data
  },
}
