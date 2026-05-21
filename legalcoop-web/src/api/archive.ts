import apiClient from './client'

export interface ChecklistItem { code: string; title: string; passed: boolean; message: string }
export interface ArchiveReadiness {
  caseId: string; canArchive: boolean; archiveStatus: string
  checklist: ChecklistItem[]; blockers: string[]; generatedAt: string
}
export interface RetrospectiveData {
  caseId: string; outcome: string | null; lessonsLearned: string | null
  nextActions: string | null; updatedBy: string | null; updatedAt: string | null
}

// ═══ Archive Snapshot Types ═══
export interface ManifestFileItem {
  docId: string; title: string; docType: string; section: string | null
  fileId: string | null; sha256: string | null; size: number; snapshotAt: string
}
export interface CompletenessInfo { total: number; included: number; missing: string[]; score: number }
export interface ArchiveSnapshot {
  id: string; caseId: string; archiveName: string; archiveType: 'STAGE' | 'FINAL'
  processStage: string | null; status: string
  fileManifest: ManifestFileItem[]; completeness: CompletenessInfo
  compiledPdfFileId: string | null; totalSizeBytes: number; manifestSha256: string
  retentionYears: number; retentionExpires: string | null
  sealed: boolean; sealedAt: string | null; sealedBy: string | null
  remark: string | null; createdBy: string; createdAt: string
}
export interface ArchiveSnapshotList { items: ArchiveSnapshot[]; total: number }
export interface CreateSnapshotRequest {
  archiveName: string; archiveType: 'STAGE' | 'FINAL'
  processStage?: string; documentIds: string[]; retentionYears: number; remark?: string
}
export interface IntegrityResult {
  snapshotId: string; intact: boolean; totalFiles: number; verifiedFiles: number
  mismatchFiles: number; manifestSha256: string; computedSha256: string
}
export interface ArchiveSuggestion {
  shouldArchive: boolean; reason: string; suggestedType: string | null
  suggestedStage: string | null; candidateDocIds: string[]; completenessScore: number
}

export const archiveApi = {
  async readiness(caseId: string): Promise<ArchiveReadiness> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/archive-readiness`); return r.data.data
  },
  async finalize(caseId: string, data: { summary: string; resultNote: string }): Promise<ArchiveReadiness> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/archive/finalize`, data); return r.data.data
  },
  async getRetro(caseId: string): Promise<RetrospectiveData> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/retrospective`); return r.data.data
  },
  async saveRetro(caseId: string, data: { outcome: string; lessonsLearned: string; nextActions: string }): Promise<RetrospectiveData> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/retrospective`, data); return r.data.data
  },

  // ═══ Archive Snapshots (文档归档) ═══
  async listSnapshots(caseId: string): Promise<ArchiveSnapshotList> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/archive-snapshots`); return r.data.data
  },
  async createSnapshot(caseId: string, data: CreateSnapshotRequest): Promise<ArchiveSnapshot> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/archive-snapshots`, data); return r.data.data
  },
  async getSnapshot(caseId: string, snapshotId: string): Promise<ArchiveSnapshot> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/archive-snapshots/${snapshotId}`); return r.data.data
  },
  async sealSnapshot(caseId: string, snapshotId: string, reason?: string): Promise<ArchiveSnapshot> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/archive-snapshots/${snapshotId}/seal`, { reason }); return r.data.data
  },
  async verifyIntegrity(caseId: string, snapshotId: string): Promise<IntegrityResult> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/archive-snapshots/${snapshotId}/verify`); return r.data.data
  },
  async getSuggestion(caseId: string): Promise<ArchiveSuggestion> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/archive-suggestion`); return r.data.data
  },
  async getStatistics(caseId: string): Promise<Record<string, unknown>> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/archive-statistics`); return r.data.data
  },
}
