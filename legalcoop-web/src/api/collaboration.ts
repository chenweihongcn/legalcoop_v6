import axios from 'axios'
import { resolveApiUrl } from './runtime'

const api = axios.create({ baseURL: resolveApiUrl('/api/tenant') })

api.interceptors.request.use(cfg => {
  const token = localStorage.getItem('lc_token')
  if (token) cfg.headers!.Authorization = `Bearer ${token}`
  return cfg
})

export interface CollaborationNote {
  noteId: string
  caseId: string
  noteType: string
  content: string
  nextAction: string | null
  nextActionDueAt: string | null
  createdBy: string
  createdAt: string
}

export interface CourtContact {
  contactId: string
  caseId: string
  courtName: string
  judgeName: string
  contactMethod: string
  summary: string
  contactedAt: string
  createdBy: string
  createdAt: string
}

export const collaborationApi = {
  async listNotes(caseId: string) {
    const res = await api.get(`/cases/${caseId}/collaboration-notes`)
    return res.data.data as CollaborationNote[]
  },

  async createNote(caseId: string, data: { noteType: string; content: string; nextAction?: string; nextActionDueAt?: string }) {
    const res = await api.post(`/cases/${caseId}/collaboration-notes`, data)
    return res.data.data
  },

  async listCourtContacts(caseId: string) {
    const res = await api.get(`/cases/${caseId}/court-contacts`)
    return res.data.data as CourtContact[]
  },

  async createCourtContact(caseId: string, data: { courtName: string; judgeName: string; contactMethod: string; summary: string; contactedAt: string }) {
    const res = await api.post(`/cases/${caseId}/court-contacts`, data)
    return res.data.data
  }
}
