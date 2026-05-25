import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { setStoredCurrentTeamId } from '../utils/teamScope'

/**
 * Auth store — JWT token + refresh token + role-based access control.
 * Tenant roles: TEAM_ADMIN (tenant system governance), TENANT_TEAM_LEAD (team business governance), others.
 */
export const useAuthStore = defineStore('auth', () => {
  type ModuleAccessState = {
    enabled: boolean
    planCode?: string | null
    reasonCode?: string | null
    source?: string | null
  }

  const token = ref<string | null>(localStorage.getItem('lc_token'))
  const refreshToken = ref<string | null>(localStorage.getItem('lc_refresh_token'))
  const userId = ref<string | null>(null)
  const tenantId = ref<string | null>(null)
  const roleCode = ref<string | null>(null)
  const displayName = ref<string | null>(null)
  const tenantName = ref<string | null>(null)
  const mustResetPassword = ref<boolean>(localStorage.getItem('lc_must_reset_password') === '1')
  const permissions = ref<Set<string>>(new Set())
  const modules = ref<Record<string, ModuleAccessState>>({})
  const permissionsLoaded = ref(false)
  let permissionsLoadPromise: Promise<void> | null = null

  const isLoggedIn = computed(() => !!token.value)

  function normalizeTenantRoleCode(rawCode: string | null | undefined): string {
    const raw = String(rawCode || '').trim()
    if (!raw) return ''
    const upper = raw.toUpperCase()
    if (['TEAM_ADMIN', 'TENANT_TEAM_ADMIN', 'ADMIN', 'ORG_ADMIN'].includes(upper)) return 'TEAM_ADMIN'
    if (['TENANT_TEAM_LEAD', 'TEAM_LEAD'].includes(upper)) return 'TENANT_TEAM_LEAD'
    return raw
  }

  // ── Role helpers ──────────────────────────────
  const SYSTEM_ADMIN_ROLES = ['TEAM_ADMIN']
  const BUSINESS_LEAD_ROLES = ['TENANT_TEAM_LEAD']
  const LEAD_LAWYER_ROLES = ['TENANT_EXEC_LAWYER', 'lead_lawyer', 'LEAD_LAWYER']
  const LAWYER_ROLES = ['TENANT_EXEC_LAWYER', 'lead_lawyer', 'LEAD_LAWYER', 'associate_lawyer', 'ASSOCIATE_LAWYER', 'lawyer', 'case_manager', 'case_operator', 'SENIOR_LAWYER', 'CASE_MANAGER', 'CASE_OPERATOR']
  const ASSOCIATE_ROLES = ['associate_lawyer', 'ASSOCIATE_LAWYER']
  const PARALEGAL_ROLES = ['TENANT_LAWYER_ASSISTANT', 'paralegal', 'PARALEGAL', 'assistant', 'ASSISTANT', 'restricted_viewer', 'RESTRICTED_VIEWER']
  const FINANCE_ROLES = ['TENANT_FINANCE_SPECIALIST', 'finance_officer', 'FINANCE_OFFICER']
  const normalizedRoleCode = computed(() => normalizeTenantRoleCode(roleCode.value))

  const isSystemAdmin = computed(() => SYSTEM_ADMIN_ROLES.includes(normalizedRoleCode.value))
  const isBusinessLead = computed(() => BUSINESS_LEAD_ROLES.includes(normalizedRoleCode.value))
  const canManageSystemGovernance = computed(() => isSystemAdmin.value)
  const canManageBusinessGovernance = computed(() => isSystemAdmin.value || isBusinessLead.value)
  const canManageTeamGovernance = computed(() => isSystemAdmin.value || isBusinessLead.value)
  const canViewAllBusinessCases = computed(() => isSystemAdmin.value || hasExplicitPermission('case.view.all'))
  const isAdmin = computed(() => isSystemAdmin.value)
  const isLeadLawyer = computed(() => LEAD_LAWYER_ROLES.includes(roleCode.value || ''))
  const isLawyer = computed(() => LAWYER_ROLES.includes(roleCode.value || ''))
  const isAssistant = computed(() => PARALEGAL_ROLES.includes(roleCode.value || ''))
  const isAssociateLawyer = computed(() => ASSOCIATE_ROLES.includes(roleCode.value || ''))
  const isFinance = computed(() => FINANCE_ROLES.includes(roleCode.value || ''))
  const isClientViewer = computed(() => roleCode.value === 'client_viewer' || roleCode.value === 'CLIENT_VIEWER')
  const isRestrictedViewer = computed(() => PARALEGAL_ROLES.includes(roleCode.value || ''))

  function isLocalPreviewTenant(): boolean {
    if (typeof window === 'undefined') return false
    if (window.location.hostname !== '127.0.0.1' || !['4173', '5173'].includes(window.location.port)) return false
    return tenantId.value === 'T-DEMO-001'
  }

  const ROLE_LABELS: Record<string, string> = {
    TEAM_ADMIN: '租户管理员',
    TENANT_TEAM_ADMIN: '租户管理员',
    TENANT_TEAM_LEAD: '团队负责人',
    TENANT_EXEC_LAWYER: '执行律师',
    TENANT_LAWYER_ASSISTANT: '律师助理',
    TENANT_FINANCE_SPECIALIST: '财务专员',
    TENANT_INVESTIGATOR: '调查员',
    team_lead: '团队负责人', team_admin: '租户管理员', TEAM_LEAD: '团队负责人',
    tenant_team_admin: '租户管理员', admin: '租户管理员', ADMIN: '租户管理员', org_admin: '租户管理员', ORG_ADMIN: '租户管理员',
    lead_lawyer: '主办律师', LEAD_LAWYER: '主办律师',
    associate_lawyer: '执行律师', ASSOCIATE_LAWYER: '执行律师',
    lawyer: '律师', case_manager: '律师', case_operator: '律师',
    SENIOR_LAWYER: '律师', CASE_MANAGER: '律师', CASE_OPERATOR: '律师',
    paralegal: '律师助理', PARALEGAL: '律师助理',
    assistant: '辅助人员', ASSISTANT: '辅助人员',
    restricted_viewer: '辅助人员', RESTRICTED_VIEWER: '辅助人员',
    finance_officer: '财务专员', FINANCE_OFFICER: '财务专员',
    client_viewer: '客户', CLIENT_VIEWER: '客户',
  }
  const roleLabel = computed(() => ROLE_LABELS[normalizedRoleCode.value || roleCode.value || ''] || ROLE_LABELS[roleCode.value || ''] || roleCode.value || '未知')

  /** Role-based permission check — uses real permissions from DB */
  function hasPermission(perm: string): boolean {
    const normalizedPerm = String(perm || '').trim()
    if (!normalizedPerm) return false
    if (isSystemAdmin.value && !normalizedPerm.startsWith('platform.')) return true
    return permissions.value.has(normalizedPerm)
  }

  function hasExplicitPermission(perm: string): boolean {
    return permissions.value.has(perm)
  }

  function hasModuleEnabled(moduleCode: string): boolean {
    if (isLocalPreviewTenant()) return true
    const state = modules.value[moduleCode]
    if (!state) return true
    return state.enabled !== false
  }

  /** Load permissions from backend after login */
  async function loadPermissions() {
    if (!tenantId.value || !userId.value) return
    if (permissionsLoadPromise) return permissionsLoadPromise
    if (isLocalPreviewTenant()) {
      permissions.value = new Set()
      modules.value = {
        case_method: { enabled: true, source: 'local_preview' },
      }
      permissionsLoaded.value = true
      return
    }
    const currentTenantId = tenantId.value
    const currentUserId = userId.value
    permissionsLoadPromise = (async () => {
      try {
        const res = await fetch(`/api/tenant/me/permissions?tenantId=${encodeURIComponent(currentTenantId)}&userId=${encodeURIComponent(currentUserId)}`, {
          headers: { 'Authorization': `Bearer ${token.value}` },
        })
        if (!res.ok) return
        const data = await res.json()
        const perms: string[] = data.data?.permissions || []
        const nextModules = data.data?.modules && typeof data.data.modules === 'object' ? data.data.modules : {}
        permissions.value = new Set(perms)
        modules.value = nextModules
      } catch {
        /* silent */
      } finally {
        permissionsLoaded.value = true
        permissionsLoadPromise = null
      }
    })()
    return permissionsLoadPromise
  }

  function decodePayload(jwt: string) {
    try {
      const parts = jwt.split('.')
      if (parts.length < 2) return
      // Use TextDecoder for proper UTF-8 support (atob breaks on Chinese chars)
      const b64 = parts[1]!.replace(/-/g, '+').replace(/_/g, '/')
      const binary = atob(b64)
      const bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
      const payload = JSON.parse(new TextDecoder().decode(bytes))
      userId.value = payload.user_id || payload.sub
      tenantId.value = payload.tenant_id || null
      roleCode.value = payload.role_code || null
      displayName.value = payload.display_name || null
      tenantName.value = payload.tenant_name || null
      if (typeof payload.must_reset_password === 'boolean') {
        mustResetPassword.value = payload.must_reset_password
        localStorage.setItem('lc_must_reset_password', payload.must_reset_password ? '1' : '0')
      }
    } catch { /* ignore */ }
  }

  function setToken(jwt: string) {
    token.value = jwt
    localStorage.setItem('lc_token', jwt)
    permissions.value = new Set()
    modules.value = {}
    permissionsLoaded.value = false
    permissionsLoadPromise = null
    decodePayload(jwt)
  }

  function setRefreshToken(rt: string) {
    refreshToken.value = rt
    localStorage.setItem('lc_refresh_token', rt)
  }

  function setMustResetPassword(v: boolean) {
    mustResetPassword.value = v
    localStorage.setItem('lc_must_reset_password', v ? '1' : '0')
  }

  function logout() {
    token.value = null
    refreshToken.value = null
    userId.value = null
    tenantId.value = null
    roleCode.value = null
    displayName.value = null
    tenantName.value = null
    mustResetPassword.value = false
    permissions.value = new Set()
    modules.value = {}
    permissionsLoaded.value = false
    permissionsLoadPromise = null
    localStorage.removeItem('lc_token')
    localStorage.removeItem('lc_refresh_token')
    localStorage.removeItem('lc_must_reset_password')
    setStoredCurrentTeamId('')
  }

  /** Try refresh — returns true if new access token obtained */
  let refreshPromise: Promise<boolean> | null = null
  async function tryRefresh(): Promise<boolean> {
    if (!refreshToken.value) return false
    if (refreshPromise) return refreshPromise
    refreshPromise = (async () => {
      try {
        const res = await fetch('/api/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: refreshToken.value }),
        })
        if (!res.ok) { logout(); return false }
        const data = await res.json()
        setToken(data.accessToken)
        return true
      } catch { logout(); return false }
      finally { refreshPromise = null }
    })()
    return refreshPromise
  }

  // Auto-decode on init if token exists
  if (token.value) {
    decodePayload(token.value)
    loadPermissions()
  }

  return {
    token, refreshToken, userId, tenantId, roleCode, displayName, tenantName, mustResetPassword, isLoggedIn, permissions, modules, permissionsLoaded,
    isSystemAdmin, isBusinessLead, canManageSystemGovernance, canManageBusinessGovernance, canManageTeamGovernance, canViewAllBusinessCases, isAdmin, isLeadLawyer, isLawyer, isAssociateLawyer, isAssistant, isFinance, isClientViewer, isRestrictedViewer, roleLabel,
    hasPermission, hasExplicitPermission, hasModuleEnabled, loadPermissions, setToken, setRefreshToken, setMustResetPassword, logout, tryRefresh,
  }
})
