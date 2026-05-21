import axios from 'axios'
import { resolveApiUrl } from './runtime'

/**
 * 平台管理端 (platform-side) API 客户端
 *
 * 仅用于 /api/platform/* 接口。
 * 团队端页面禁止导入此模块。
 *
 * @scope platform-only
 */
const platformApi = axios.create({
  baseURL: resolveApiUrl('/api/platform'),
})

platformApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('lc_platform_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Response interceptor: handle 401 (expired/invalid token) and 403 (permission denied)
platformApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('lc_platform_token')
      localStorage.removeItem('lc_platform_role')
      window.location.href = '/platform/login'
    }
    return Promise.reject(error)
  }
)

export const platformHealthApi = {
  getSummary: () => platformApi.get('/health/summary').then(r => r.data.data),
}

export const platformAuthApi = {
  login: (username: string, password: string) =>
    axios.post(resolveApiUrl('/api/platform/auth/login'), { username, password }).then(r => {
      const body = r.data || {}
      const accessToken = body.accessToken || body?.data?.accessToken || body?.data?.token
      const usernameOut = body?.user?.username || body?.data?.username
      const platformRole = body?.user?.platformRole || body?.data?.role
      return { accessToken, username: usernameOut, platformRole, raw: body }
    }),
  sendEmailCode: (email: string) =>
    axios.post(resolveApiUrl('/api/platform/auth/send-email-code'), { email }).then(r => r.data),
  emailLogin: (email: string, code: string) =>
    axios.post(resolveApiUrl('/api/platform/auth/email-login'), { email, code }).then(r => r.data),
  sendMobileCode: (mobile: string) =>
    axios.post(resolveApiUrl('/api/platform/auth/send-mobile-code'), { mobile }).then(r => r.data),
  mobileLogin: (mobile: string, code: string) =>
    axios.post(resolveApiUrl('/api/platform/auth/mobile-login'), { mobile, code }).then(r => r.data),
  forgotSendEmailCode: (email: string) =>
    axios.post(resolveApiUrl('/api/platform/auth/forgot/send-email-code'), { email }).then(r => r.data),
  forgotEmailReset: (email: string, code: string, newPassword: string) =>
    axios.post(resolveApiUrl('/api/platform/auth/forgot/email-reset'), { email, code, newPassword }).then(r => r.data),
  forgotSendMobileCode: (mobile: string) =>
    axios.post(resolveApiUrl('/api/platform/auth/forgot/send-mobile-code'), { mobile }).then(r => r.data),
  forgotMobileReset: (mobile: string, code: string, newPassword: string) =>
    axios.post(resolveApiUrl('/api/platform/auth/forgot/mobile-reset'), { mobile, code, newPassword }).then(r => r.data),
  setEmailSendCode: (email: string) =>
    platformApi.post('/auth/set-email/send-code', { email }).then(r => r.data),
  setEmail: (currentPassword: string, email: string, code: string) =>
    platformApi.post('/auth/set-email', { currentPassword, email, code }).then(r => r.data),
  setMobileSendCode: (mobile: string) =>
    platformApi.post('/auth/set-mobile/send-code', { mobile }).then(r => r.data),
  setMobile: (currentPassword: string, mobile: string, code: string) =>
    platformApi.post('/auth/set-mobile', { currentPassword, mobile, code }).then(r => r.data),
  getMe: () => platformApi.get('/auth/me').then(r => r.data),
}

export const platformDashboardApi = {
  getSummary: () => platformApi.get('/dashboard/summary').then(r => r.data.data),
  getAttentionTenants: () => platformApi.get('/dashboard/attention-tenants').then(r => r.data.data),
  getRecentTickets: () => platformApi.get('/dashboard/recent-tickets').then(r => r.data.data),
}

export const platformTenantApi = {
  listTenants: (params?: { keyword?: string; status?: string }) =>
    platformApi.get('/tenants', { params }).then(r => r.data.data),
  getTenantDetail: (tenantId: string) =>
    platformApi.get(`/tenants/${tenantId}`).then(r => r.data.data),
  createTenant: (body: { tenantName: string; slug: string; adminLoginName?: string; adminPassword?: string; adminDisplayName?: string }) =>
    platformApi.post('/tenants', body).then(r => r.data),
  deleteTenant: (tenantId: string, options?: { hard?: boolean }) =>
    platformApi.delete(`/tenants/${tenantId}`, { params: { hard: options?.hard === true } }).then(r => r.data),
  getStatus: (tenantId: string) =>
    platformApi.get(`/tenants/${tenantId}/status`).then(r => r.data.data),
  updateStatus: (tenantId: string, body: { status: string; reason: string }) =>
    platformApi.patch(`/tenants/${tenantId}/status`, body).then(r => r.data.data),
  getProfile: (tenantId: string) =>
    platformApi.get(`/tenants/${tenantId}/profile`).then(r => r.data.data),
  updateProfile: (tenantId: string, body: Record<string, string>) =>
    platformApi.patch(`/tenants/${tenantId}/profile`, body).then(r => r.data.data),
  getPlan: (tenantId: string) =>
    platformApi.get(`/tenants/${tenantId}/plan`).then(r => r.data.data),
  updatePlan: (tenantId: string, body: { planCode: string; seatsLimit: number; storageQuotaMb: number; caseQuota: number }) =>
    platformApi.patch(`/tenants/${tenantId}/plan`, body).then(r => r.data.data),
  getQuotaCheck: (tenantId: string) =>
    platformApi.get(`/tenants/${tenantId}/quota-check`).then(r => r.data.data),
  getPlanHistory: (tenantId: string) =>
    platformApi.get(`/tenants/${tenantId}/plan-history`).then(r => r.data.data),
  getUsageSummary: (tenantId: string) =>
    platformApi.get(`/tenants/${tenantId}/usage-summary`).then(r => r.data.data),
  listUsers: (tenantId: string, params?: { page?: number; size?: number }) =>
    platformApi.get(`/tenants/${tenantId}/users`, { params }).then(r => r.data.data),
  resetUserPassword: (
    tenantId: string,
    userId: string,
    body?: { newPassword?: string; mustResetAfterChange?: boolean }
  ) =>
    platformApi.post(`/tenants/${tenantId}/users/${userId}/reset-password`, body || {}).then(r => r.data.data),
}

export const platformSupportApi = {
  listNotes: (tenantId: string, params?: { page?: number; size?: number }) =>
    platformApi.get(`/tenants/${tenantId}/support-notes`, { params }).then(r => r.data.data),
  createNote: (tenantId: string, body: { category: string; content: string }) =>
    platformApi.post(`/tenants/${tenantId}/support-notes`, body).then(r => r.data.data),
  getActivitySummary: (tenantId: string) =>
    platformApi.get(`/tenants/${tenantId}/activity-summary`).then(r => r.data.data),
}

export const platformAuditApi = {
  listEvents: (params?: {
    actionCode?: string; operatorId?: string; resultCode?: string;
    from?: string; to?: string; page?: number; size?: number
  }) => platformApi.get('/audit-events', { params }).then(r => r.data.data),
  getDetail: (auditId: string) =>
    platformApi.get(`/audit-events/${auditId}`).then(r => r.data.data),
}

export const platformTicketApi = {
  listTickets: (params?: {
    tenantId?: string; status?: string; assigneeId?: string;
    category?: string; keyword?: string; page?: number; size?: number
  }) => platformApi.get('/tickets', { params }).then(r => r.data.data),
  getTicket: (ticketId: string) =>
    platformApi.get(`/tickets/${ticketId}`).then(r => r.data.data),
  createTicket: (body: Record<string, string>) =>
    platformApi.post('/tickets', body).then(r => r.data.data),
  updateTicket: (ticketId: string, body: Record<string, string>) =>
    platformApi.patch(`/tickets/${ticketId}`, body).then(r => r.data.data),
  listUpdates: (ticketId: string) =>
    platformApi.get(`/tickets/${ticketId}/updates`).then(r => r.data.data),
  createUpdate: (ticketId: string, body: { note: string }) =>
    platformApi.post(`/tickets/${ticketId}/updates`, body).then(r => r.data.data),
}

export type LprProduct = '1Y' | '5Y'
export type LprIndexCode = 'LPR_1Y' | 'LPR_5Y'

export interface LprRateHistoryEntry {
  id: string
  product: LprProduct
  indexCode: LprIndexCode
  productLabel: string
  effectiveDate: string
  rateValue: number
  ratePercent: number
  source: string
  sourceLabel: string
  sourceDate: string
  createdAt?: string | null
  updatedAt?: string | null
}

export interface LprSyncResult {
  rawCount: number
  changePoints: number
  changesByProduct: Record<LprProduct, number>
  skippedSameByProduct?: Record<LprProduct, number>
  inserted: number
  updated: number
  startDate?: string | null
  endDate?: string | null
  latestEffectiveDates?: Record<LprProduct, string | null>
}

export interface LprClearResult {
  deletedHistory: number
  deletedLegacy: number
}

export const platformLprApi = {
  list: (params?: { product?: LprProduct; indexCode?: LprIndexCode; startDate?: string; endDate?: string; limit?: number }) =>
    platformApi.get('/rates/lpr', { params }).then(r => r.data.data as LprRateHistoryEntry[]),
  getEffective: (params: { product?: LprProduct; indexCode?: LprIndexCode; date: string }) =>
    platformApi.get('/rates/lpr/effective', { params }).then(r => r.data.data as LprRateHistoryEntry | null),
  syncTushare: (body?: { startDate?: string; endDate?: string }) =>
    platformApi.post('/rates/lpr/sync-tushare', body || {}).then(r => r.data.data as LprSyncResult),
  rebuild: (body?: { startDate?: string; endDate?: string }) =>
    platformApi.post('/rates/lpr/rebuild', body || {}).then(r => r.data.data as LprSyncResult & { cleared: LprClearResult }),
  clear: () =>
    platformApi.delete('/rates/lpr').then(r => r.data.data as LprClearResult),
}

// ── System Config ──

export const platformSystemConfigApi = {
  get: (key: string) =>
    platformApi.get(`/system-config/${key}`).then(r => r.data.data),
  set: (key: string, configValue: string, description?: string) =>
    platformApi.put(`/system-config/${key}`, { configValue, description }).then(r => r.data.data),
  list: (keys?: string[]) =>
    platformApi.get('/system-config', { params: keys?.length ? { keys: keys.join(',') } : {} }).then(r => r.data.data as Array<{ configKey: string; configValue: string; description?: string; updatedAt?: string }>),
  setBatch: (items: Array<{ configKey: string; configValue: string; description?: string }>) =>
    platformApi.put('/system-config/batch', { items }).then(r => r.data.data),
  proxyTest: (body: {
    proxyEnabled?: boolean
    activeType?: 'HTTP' | 'SOCKS5'
    host?: string
    port?: number
    username?: string
    password?: string
    timeoutMs?: number
    apiKey?: string
    baseUrl?: string
    model?: string
  }) =>
    platformApi.post('/system-config/proxy-test', body).then(r => r.data.data),
}

export interface PlatformWorkflowConfigNode {
  nodeCode: string
  nodeName: string
  description?: string | null
  weight: number
  sortOrder: number
  gateMode: 'NONE' | 'SOFT' | 'HARD'
}

export interface PlatformWorkflowConfigVersion {
  id: string
  objectKey: string
  templateId?: string | null
  versionNo: number
  procedureType: string
  templateName: string
  description?: string | null
  isDefault: boolean
  status: 'DRAFT' | 'PENDING_REVIEW' | 'ACTIVE' | 'ARCHIVED'
  changeNote?: string | null
  nodes: PlatformWorkflowConfigNode[]
  createdBy?: string | null
  approvedBy?: string | null
  publishedBy?: string | null
  createdAt?: string
  updatedAt?: string
  approvedAt?: string | null
  publishedAt?: string | null
  scheduledAt?: string | null
  rollbackFromId?: string | null
  versionCount?: number
}

export const platformWorkflowConfigApi = {
  list: (params?: { procedureType?: string; status?: string; keyword?: string }) =>
    platformApi.get('/config/workflows', { params }).then(r => r.data.data as PlatformWorkflowConfigVersion[]),
  listVersions: (objectKey: string) =>
    platformApi.get(`/config/workflows/${encodeURIComponent(objectKey)}/versions`).then(r => r.data.data as PlatformWorkflowConfigVersion[]),
  createDraft: (body: {
    procedureType: string
    templateName: string
    description?: string
    isDefault?: boolean
    changeNote?: string
    nodes: PlatformWorkflowConfigNode[]
  }) => platformApi.post('/config/workflows', body).then(r => r.data.data as PlatformWorkflowConfigVersion),
  updateDraft: (versionId: string, body: {
    procedureType?: string
    templateName?: string
    description?: string
    isDefault?: boolean
    changeNote?: string
    nodes?: PlatformWorkflowConfigNode[]
  }) => platformApi.put(`/config/workflows/${encodeURIComponent(versionId)}`, body).then(r => r.data.data as PlatformWorkflowConfigVersion),
  submit: (versionId: string) =>
    platformApi.post(`/config/workflows/${encodeURIComponent(versionId)}/submit`, {}).then(r => r.data.data as PlatformWorkflowConfigVersion),
  publish: (versionId: string, body?: { runAt?: string }) =>
    platformApi.post(`/config/workflows/${encodeURIComponent(versionId)}/publish`, body || {}).then(r => r.data.data),
  archive: (versionId: string) =>
    platformApi.post(`/config/workflows/${encodeURIComponent(versionId)}/archive`, {}).then(r => r.data.data as PlatformWorkflowConfigVersion),
  rollback: (versionId: string, targetVersionId: string) =>
    platformApi.post(`/config/workflows/${encodeURIComponent(versionId)}/rollback`, { targetVersionId }).then(r => r.data.data),
  impact: (versionId: string) =>
    platformApi.get(`/config/workflows/${encodeURIComponent(versionId)}/impact`).then(r => r.data.data as {
      versionId: string
      templateId?: string | null
      activeInstanceCount: number
      tenantForkCount: number
      procedureType: string
    }),
}

export interface PlatformConfigReleaseJob {
  domain: 'workflow'
  jobId: string
  objectKey: string
  versionId: string
  status: 'SCHEDULED' | 'DONE' | 'FAILED' | 'CANCELLED'
  runAt?: string
  executedAt?: string | null
  errorMessage?: string | null
  createdBy?: string | null
  createdAt?: string
}

export interface PlatformConfigAuditEvent {
  domain: 'workflow'
  versionId: string
  objectKey: string
  versionNo: number
  action: 'CREATED' | 'SUBMITTED' | 'PUBLISHED'
  operator?: string | null
  eventAt?: string | null
  note?: string | null
}

export const platformConfigOpsApi = {
  listReleases: (params?: { domain?: 'workflow'; status?: string }) =>
    platformApi.get('/config/releases', { params }).then(r => r.data.data as PlatformConfigReleaseJob[]),
  cancelRelease: (domain: 'workflow', jobId: string) =>
    platformApi.post(`/config/releases/${domain}/${encodeURIComponent(jobId)}/cancel`, {}).then(r => r.data.data),
  listAudits: (params?: { domain?: 'workflow'; objectKey?: string }) =>
    platformApi.get('/config/audits', { params }).then(r => r.data.data as PlatformConfigAuditEvent[]),
}

export interface PlatformProcedureCategoryDictItem {
  code: string
  name: string
  parentCode?: string | null
  level: number
  sortOrder: number
  status: 'ENABLED' | 'DISABLED' | string
  description?: string | null
  builtIn: boolean
}

export interface PlatformCauseOfActionDictItem {
  code: string
  name: string
  parentCode?: string | null
  level: number
  category?: string | null
  applicableProcedureCodes: string[]
  sortOrder: number
  status: 'ENABLED' | 'DISABLED' | string
  description?: string | null
  builtIn: boolean
}

export interface PlatformPrincipalNatureDictItem {
  code: string
  name: string
  sortOrder: number
  status: 'ENABLED' | 'DISABLED' | string
  description?: string | null
  builtIn: boolean
}

export interface PlatformRuleOpsSnapshotPreview {
  sections: {
    procedureCategories: number
    causeOfActions: number
    principalNatures: number
    workflowTemplateVersions: number
  }
  totalItems: number
}

export interface PlatformRuleOpsExportSnapshot {
  meta: {
    schemaVersion: number
    source: string
    exportedAt: string
    exportedBy?: string | null
  }
  dicts: {
    procedureCategories: PlatformProcedureCategoryDictItem[]
    causeOfActions: PlatformCauseOfActionDictItem[]
    principalNatures: PlatformPrincipalNatureDictItem[]
  }
  workflows: {
    templateVersions: PlatformWorkflowConfigVersion[]
  }
}

export interface PlatformRuleOpsImportValidation {
  batchId: string
  mode: string
  status: string
  payloadHash: string
  confirmToken: string
  canCommit: boolean
  issues: string[]
  warnings: string[]
  preview: PlatformRuleOpsSnapshotPreview
  createdAt: string
}

export interface PlatformRuleOpsSectionImportResult {
  processed: number
  inserted: number
  updated: number
}

export interface PlatformRuleOpsWorkflowImportResult extends PlatformRuleOpsSectionImportResult {
  activated: number
  preservedActive: number
}

export interface PlatformRuleOpsCommitResult {
  procedureCategories?: PlatformRuleOpsSectionImportResult
  causeOfActions?: PlatformRuleOpsSectionImportResult
  principalNatures?: PlatformRuleOpsSectionImportResult
  workflowTemplateVersions?: PlatformRuleOpsWorkflowImportResult
  summary?: PlatformRuleOpsSnapshotPreview
}

export interface PlatformRuleOpsImportBatch {
  batchId: string
  mode: string
  status: string
  payloadHash: string
  confirmToken?: string
  preview?: PlatformRuleOpsSnapshotPreview | null
  validation?: {
    canCommit?: boolean
    issues?: string[]
    warnings?: string[]
    preview?: PlatformRuleOpsSnapshotPreview
  } | null
  result?: PlatformRuleOpsCommitResult | null
  errorMessage?: string | null
  createdBy?: string | null
  committedBy?: string | null
  createdAt?: string
  committedAt?: string | null
}

export const platformDictConfigApi = {
  listProcedureCategories: () =>
    platformApi.get('/config/dicts/procedure-categories').then(r => r.data.data as PlatformProcedureCategoryDictItem[]),
  createProcedureCategory: (body: {
    code: string
    name: string
    parentCode?: string | null
    level?: number
    sortOrder?: number
    status?: string
    description?: string
  }) => platformApi.post('/config/dicts/procedure-categories', body).then(r => r.data.data),
  updateProcedureCategory: (code: string, body: {
    name?: string
    parentCode?: string | null
    level?: number
    sortOrder?: number
    status?: string
    description?: string
  }) => platformApi.put(`/config/dicts/procedure-categories/${encodeURIComponent(code)}`, body).then(r => r.data.data),
  patchProcedureCategoryStatus: (code: string, status: string) =>
    platformApi.patch(`/config/dicts/procedure-categories/${encodeURIComponent(code)}/status`, { status }).then(r => r.data.data),
  reorderProcedureCategories: (items: Array<{ code: string }>) =>
    platformApi.put('/config/dicts/procedure-categories/reorder', { items }).then(r => r.data.data),

  listCauseOfActions: () =>
    platformApi.get('/config/dicts/cause-of-action').then(r => r.data.data as PlatformCauseOfActionDictItem[]),
  createCauseOfAction: (body: {
    code: string
    name: string
    parentCode?: string | null
    level?: number
    category?: string | null
    applicableProcedureCodes?: string[] | string
    sortOrder?: number
    status?: string
    description?: string
  }) => platformApi.post('/config/dicts/cause-of-action', body).then(r => r.data.data),
  updateCauseOfAction: (code: string, body: {
    name?: string
    parentCode?: string | null
    level?: number
    category?: string | null
    applicableProcedureCodes?: string[] | string
    sortOrder?: number
    status?: string
    description?: string
  }) => platformApi.put(`/config/dicts/cause-of-action/${encodeURIComponent(code)}`, body).then(r => r.data.data),
  patchCauseOfActionStatus: (code: string, status: string) =>
    platformApi.patch(`/config/dicts/cause-of-action/${encodeURIComponent(code)}/status`, { status }).then(r => r.data.data),
  reorderCauseOfActions: (items: Array<{ code: string }>) =>
    platformApi.put('/config/dicts/cause-of-action/reorder', { items }).then(r => r.data.data),

  listPrincipalNatures: () =>
    platformApi.get('/config/dicts/principal-nature').then(r => r.data.data as PlatformPrincipalNatureDictItem[]),
  createPrincipalNature: (body: {
    code: string
    name: string
    sortOrder?: number
    status?: string
    description?: string
  }) => platformApi.post('/config/dicts/principal-nature', body).then(r => r.data.data),
  updatePrincipalNature: (code: string, body: {
    name?: string
    sortOrder?: number
    status?: string
    description?: string
  }) => platformApi.put(`/config/dicts/principal-nature/${encodeURIComponent(code)}`, body).then(r => r.data.data),
  patchPrincipalNatureStatus: (code: string, status: string) =>
    platformApi.patch(`/config/dicts/principal-nature/${encodeURIComponent(code)}/status`, { status }).then(r => r.data.data),
  reorderPrincipalNatures: (items: Array<{ code: string }>) =>
    platformApi.put('/config/dicts/principal-nature/reorder', { items }).then(r => r.data.data),
}

export const platformRuleOpsApi = {
  exportSnapshot: () =>
    platformApi.get('/config/rule-ops/export').then(r => r.data.data as PlatformRuleOpsExportSnapshot),
  validateImport: (body: { payload: PlatformRuleOpsExportSnapshot | Record<string, unknown>; mode?: string }) =>
    platformApi.post('/config/rule-ops/import/validate', body).then(r => r.data.data as PlatformRuleOpsImportValidation),
  commitImport: (body: { batchId: string; confirmToken: string; payloadHash?: string }) =>
    platformApi.post('/config/rule-ops/import/commit', body).then(r => r.data.data as PlatformRuleOpsImportBatch),
  getImportBatch: (batchId: string) =>
    platformApi.get(`/config/rule-ops/import/batches/${encodeURIComponent(batchId)}`).then(r => r.data.data as PlatformRuleOpsImportBatch),
}
