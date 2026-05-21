import apiClient from './client'

export interface DocumentListItem {
  documentId: string
  title: string
  documentType: string
  source: string
  category: string
  status: string
  summary: string | null
  fileId: string | null
  fileName: string | null
  fileContentType: string | null
  fileSize: number | null
  version: number
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface DocumentDetail extends DocumentListItem {
  caseId: string
  sensitivityLevel: string
}

export interface DocumentVersionItem {
  documentId: string
  version: number
  status: string
  title: string
  fileId: string | null
  fileName: string | null
  fileSize: number | null
  updatedAt: string
  createdBy: string
}

export interface DocumentVersionDetail extends DocumentVersionItem {
  caseId: string
  documentType: string
  source: string
  category: string
  summary: string | null
  fileContentType: string | null
}

export interface DocumentCreateRequest {
  title: string
  documentType: string
  source?: string
  category?: string
  summary?: string
  fileId?: string
  fileName?: string
  fileContentType?: string
  fileSize?: number
  attachmentIntent?: boolean
  attachmentOriginalName?: string
}

export interface DocumentUpdateRequest {
  title?: string
  category?: string
  summary?: string
}

export const documentApi = {
  async listDocuments(caseId: string): Promise<DocumentListItem[]> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/documents`)
    return res.data.data
  },
  async getDocumentDetail(caseId: string, docId: string): Promise<DocumentDetail> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/documents/${docId}`)
    return res.data.data
  },
  async createDocument(caseId: string, data: DocumentCreateRequest): Promise<DocumentListItem> {
    const res = await apiClient.post(`/api/tenant/cases/${caseId}/documents`, data)
    return res.data.data
  },
  async updateStatus(caseId: string, docId: string, status: string): Promise<DocumentListItem> {
    const res = await apiClient.patch(`/api/tenant/cases/${caseId}/documents/${docId}/status`, { status })
    return res.data.data
  },
  async updateDocument(caseId: string, docId: string, data: DocumentUpdateRequest): Promise<DocumentListItem> {
    const res = await apiClient.patch(`/api/tenant/cases/${caseId}/documents/${docId}`, data)
    return res.data.data
  },
  async deleteDocument(caseId: string, docId: string, reason?: string): Promise<void> {
    await apiClient.delete(`/api/tenant/cases/${caseId}/documents/${docId}`, {
      data: reason ? { reason } : undefined,
    })
  },
  async listDocumentVersions(caseId: string, docId: string): Promise<DocumentVersionItem[]> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/documents/${docId}/versions`)
    return res.data.data
  },
  async getDocumentVersionDetail(caseId: string, docId: string, version: number): Promise<DocumentVersionDetail> {
    const res = await apiClient.get(`/api/tenant/cases/${caseId}/documents/${docId}/versions/${version}`)
    return res.data.data
  },
}
