<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue'
import { useAuthStore } from '../stores'
import { ORG_ROLE_DEFS, PERMISSION_POINTS } from '../types/permission'

const auth = useAuthStore()

// ── Permission catalog (grouped) ──
const PERMISSION_GROUPS = [
  { label: '项目管理', icon: '📋', perms: [
    { code: 'case.view.all', label: '查看全部项目' },
    { code: 'case.view.own', label: '查看参与项目' },
    { code: 'case.detail.view', label: '查看项目作战中心' },
    { code: 'case.create', label: '创建项目' },
    { code: 'case.import', label: '批量导入项目' },
    { code: 'case.edit', label: '编辑项目信息' },
    { code: 'case.intake.approve', label: '收案审核' },
    { code: 'case.close', label: '结案' },
    { code: 'case.archive', label: '归档' },
    { code: 'case.member.manage', label: '管理项目成员' },
  ] },
  { label: '线索管理', icon: '🔍', perms: [
    { code: 'clue.view', label: '查看线索' },
    { code: 'clue.create', label: '创建线索' },
    { code: 'clue.update', label: '修改线索' },
    { code: 'clue.verify', label: '标记已核实' },
  ] },
  { label: '穿透图谱', icon: '🌐', perms: [
    { code: 'graph.view', label: '查看图谱' },
    { code: 'graph.expand', label: '展开节点' },
    { code: 'graph.edit', label: '编辑图谱' },
  ] },
  { label: '证据中心', icon: '🔒', perms: [
    { code: 'evidence.view', label: '查看证据' },
    { code: 'evidence.register', label: '登记证据' },
    { code: 'evidence.download', label: '下载原件' },
    { code: 'evidence.certify', label: '标记保全/认证' },
    { code: 'evidence.delete', label: '删除证据（需审计）' },
  ] },
  { label: '调查轨迹', icon: '📌', perms: [
    { code: 'track.view', label: '查看调查记录' },
    { code: 'track.create', label: '创建调查记录' },
  ] },
  { label: '任务管理', icon: '✅', perms: [
    { code: 'task.view.all', label: '查看全部任务' },
    { code: 'task.view.own', label: '查看自己任务' },
    { code: 'task.create', label: '创建任务' },
    { code: 'task.assign', label: '分配任务给他人' },
    { code: 'task.complete', label: '完成任务' },
  ] },
  { label: '案款管理', icon: '💰', perms: [
    { code: 'fund.summary.view', label: '查看案款汇总' },
    { code: 'fund.transaction.view', label: '查看到账明细' },
    { code: 'fund.transaction.create', label: '登记到账' },
    { code: 'fund.allocation.propose', label: '提出分配方案' },
    { code: 'fund.allocation.approve', label: '审批分配' },
    { code: 'fund.allocation.execute', label: '执行分配' },
  ] },
  { label: '文书/卷宗', icon: '📁', perms: [
    { code: 'doc.view', label: '查看文书' },
    { code: 'doc.create', label: '创建草稿' },
    { code: 'doc.edit', label: '编辑草稿' },
    { code: 'doc.review', label: '审核文书' },
    { code: 'doc.finalize', label: '定稿（不可撤回）' },
    { code: 'doc.delete', label: '删除草稿' },
  ] },
  { label: '协作/对接', icon: '🤝', perms: [
    { code: 'collab.note.view', label: '查看协作记录' },
    { code: 'collab.note.create', label: '创建协作记录' },
    { code: 'collab.court.manage', label: '管理法院对接' },
  ] },
  { label: '数据敏感度', icon: '🛡', perms: [
    { code: 'data.sensitive.view', label: '查看机密信息' },
    { code: 'data.restricted.view', label: '查看受限信息' },
  ] },
  { label: '时间线', icon: '⏱', perms: [
    { code: 'timeline.view', label: '查看时间线' },
    { code: 'timeline.sensitive', label: '查看敏感事件' },
  ] },
  { label: '系统管理', icon: '⚙', perms: [
    { code: 'user.view', label: '查看用户' },
    { code: 'user.create', label: '创建用户' },
    { code: 'user.update', label: '修改用户' },
    { code: 'user.reset_password', label: '重置密码' },
    { code: 'role.manage', label: '管理角色权限' },
    { code: 'audit.view', label: '查看审计日志' },
  ] },
]

const BOUNDARY_LEVELS = [
  { value: 'OWN', label: '仅自己参与的案件', desc: '只能查看自己创建/参与的案件和数据' },
  { value: 'TEAM', label: '团队可见', desc: '可查看同一案件组中所有成员的数据' },
  { value: 'ALL', label: '所有案件', desc: '不限制，可查看租户下全部案件' },
]

type RoleTab = 'roles' | 'matrix' | 'boundaries' | 'audit'
type RoleScopeFilter = 'ALL' | 'SYSTEM' | 'CUSTOM'
type PermissionGroup = (typeof PERMISSION_GROUPS)[number]
type OrgRoleDef = (typeof ORG_ROLE_DEFS)[number]

const PAGE_TABS: Array<{ key: RoleTab; icon: string; label: string }> = [
  { key: 'roles', icon: '🎭', label: '角色目录' },
  { key: 'matrix', icon: '🧩', label: '能力配置' },
  { key: 'boundaries', icon: '👁️', label: '可见范围' },
  { key: 'audit', icon: '🕘', label: '变更记录' },
]

const ROLE_SCOPE_OPTIONS: Array<{ value: RoleScopeFilter; label: string }> = [
  { value: 'ALL', label: '全部岗位' },
  { value: 'SYSTEM', label: '仅内置岗位' },
  { value: 'CUSTOM', label: '仅扩展岗位' },
]

const ORG_ROLE_DEF_MAP = Object.fromEntries(
  ORG_ROLE_DEFS.map((item) => [item.code, item])
) as Record<string, OrgRoleDef>

const ORG_ROLE_CODE_ALIASES: Record<string, string> = {
  OWNER: 'OWNER',
  TEAM_ADMIN: 'TEAM_ADMIN',
  TEAM_LEAD: 'TEAM_LEAD',
  TENANT_TEAM_LEAD: 'TEAM_LEAD',
  LEAD_LAWYER: 'LEAD_LAWYER',
  TENANT_EXEC_LAWYER: 'ASSOCIATE_LAWYER',
  ASSOCIATE_LAWYER: 'ASSOCIATE_LAWYER',
  LAWYER: 'ASSOCIATE_LAWYER',
  CASE_MANAGER: 'ASSOCIATE_LAWYER',
  CASE_OPERATOR: 'ASSOCIATE_LAWYER',
  SENIOR_LAWYER: 'ASSOCIATE_LAWYER',
  LITIGATION_LAWYER: 'LITIGATION_LAWYER',
  TENANT_LAWYER_ASSISTANT: 'PARALEGAL',
  PARALEGAL: 'PARALEGAL',
  ASSISTANT: 'PARALEGAL',
  RESTRICTED_VIEWER: 'PARALEGAL',
  TENANT_FINANCE_SPECIALIST: 'FINANCE_OFFICER',
  FINANCE_OFFICER: 'FINANCE_OFFICER',
  EXTERNAL: 'EXTERNAL',
  READONLY: 'READONLY',
  CLIENT_VIEWER: 'CLIENT_VIEWER',
  PLATFORM_ADMIN: 'PLATFORM_ADMIN',
}

const CASE_ROLE_LABELS: Record<string, string> = {
  OWNER: '负责人',
  MANAGER: '负责人',
  CASE_MANAGER: '负责人',
  LEAD: '主办律师',
  CASE_LEAD_LAWYER: '主办律师',
  EXECUTOR: '主办律师',
  CASE_ASSISTANT: '协作成员',
  ASSISTANT: '协作成员',
  MEMBER: '协作成员',
  PARTICIPANT: '协作成员',
  CASE_LITIGATION: '诉讼律师',
  CASE_FINANCE: '财务',
  CASE_EXTERNAL: '外协',
  CASE_READONLY: '协作成员',
}

const LEGACY_PERMISSION_LABELS: Record<string, string> = {
  'case.view.team': '查看团队案件',
  'case.view.assigned': '查看分配案件',
  'case.view.all': '查看全部案件',
  'case.view.own': '查看参与案件',
  'case.view.detail': '查看案件详情',
  'case.assign.owner': '指定案件负责人',
  'case.assign.member': '分配协作成员',
  'case.approval.review': '审核收案申请',
  'case.create': '创建案件',
  'case.import': '批量导入案件',
  'case.edit': '编辑案件信息',
  'case.close': '结项',
  'case.archive': '归档',
  'case.member.manage': '管理案件成员',
  'task.view': '查看任务',
  'task.assign': '分配任务',
  'timeline.view': '查看时间线',
  'finance.view': '查看财务数据',
  'finance.edit': '维护财务数据',
  'finance.report.view': '查看财务报表',
  'investigation.view': '查看调查记录',
  'investigation.edit': '维护调查记录',
  'audit.view': '查看审计日志',
  'role.view': '查看岗位权限',
  'role.permission.edit': '调整岗位能力',
  'user.role.assign': '分配成员岗位',
  'subject.view': '查看主体',
  'subject.edit': '维护主体',
  'user.view': '查看成员',
  'user.create': '新增成员',
  'user.update': '维护成员',
  'user.reset_password': '重置密码',
}

interface RoleInfo {
  id: string
  roleCode: string
  roleName: string
  isSystem: boolean
  description: string
  permissions: string[]
  userCount: number
}

interface AuditEvent {
  id: string
  targetType: string
  targetId: string
  action: string
  actorId: string
  detail: any
  createdAt: string
}

interface DataBoundary {
  roleCode: string
  boundaryLevel: string
  filters: any
}

// ── Tab state ──
const activeTab = ref<RoleTab>('roles')
const roleScopeFilter = ref<RoleScopeFilter>('ALL')
const roleKeyword = ref('')
const matrixKeyword = ref('')

// ── Roles list ──
const roles = ref<RoleInfo[]>([])
const loading = ref(false)
const error = ref('')
const notice = ref('')

// ── Permission matrix ──
const saving = ref(false)
const permMatrix = ref<Record<string, Set<string>>>({})

// ── Create / Edit role dialog ──
const showRoleDialog = ref(false)
const editingRole = ref<RoleInfo | null>(null)
const roleForm = ref({ roleCode: '', roleName: '', description: '' })
const roleDialogError = ref('')
const roleDialogLoading = ref(false)

// ── Delete confirm ──
const showDeleteConfirm = ref(false)
const deletingRole = ref<RoleInfo | null>(null)
const deleteLoading = ref(false)

// ── Permission drawer ──
const showPermDrawer = ref(false)
const permDrawerRole = ref<RoleInfo | null>(null)
const permDrawerSet = ref<Set<string>>(new Set())
const permDrawerSaving = ref(false)
const permDrawerDirty = ref(false)
const expandedGroups = ref<Set<string>>(new Set())

// ── Data boundaries ──
const boundaries = ref<DataBoundary[]>([])
const boundaryLoading = ref(false)
const boundarySaving = ref(false)
const boundaryMsg = ref('')

// ── Audit trail ──
const auditEvents = ref<AuditEvent[]>([])
const auditLoading = ref(false)

// ── Case permission inspector ──
const casePermCaseId = ref('')
const casePermLoading = ref(false)
const casePermError = ref('')
const casePermData = ref<any>(null)

const allPermCodes = computed(() => {
  const codes: string[] = []
  PERMISSION_GROUPS.forEach(g => g.perms.forEach(p => codes.push(p.code)))
  return codes
})

const builtinRoles = computed(() => roles.value.filter(r => isBuiltinRole(r)))
const customRoles = computed(() => roles.value.filter(r => !isBuiltinRole(r)))

const permissionLabelMap = computed(() => {
  const map: Record<string, string> = {}
  PERMISSION_GROUPS.forEach((group) => {
    group.perms.forEach((perm) => {
      map[perm.code] = perm.label
    })
  })
  PERMISSION_POINTS.forEach((perm) => {
    map[perm.code] = perm.label
  })
  Object.entries(LEGACY_PERMISSION_LABELS).forEach(([code, label]) => {
    map[code] = label
  })
  return map
})

const roleStats = computed(() => {
  const coveredUsers = roles.value.reduce((sum, role) => sum + Number(role.userCount || 0), 0)
  const uniquePermCount = new Set(roles.value.flatMap((role) => role.permissions || [])).size
  const fullVisibilityRoles = roles.value.filter((role) => getBoundaryLevel(role.roleCode) === 'ALL').length
  return {
    totalRoles: roles.value.length,
    builtinRoles: builtinRoles.value.length,
    customRoles: customRoles.value.length,
    coveredUsers,
    uniquePermCount,
    fullVisibilityRoles,
  }
})

const filteredRoles = computed(() => {
  const keyword = roleKeyword.value.trim().toLowerCase()
  return roles.value.filter((role) => {
    if (roleScopeFilter.value === 'SYSTEM' && !isBuiltinRole(role)) return false
    if (roleScopeFilter.value === 'CUSTOM' && isBuiltinRole(role)) return false
    if (!keyword) return true
    const haystacks = [
      formatOrgRoleLabel(role.roleCode, role.roleName),
      getOrgRoleDescription(role.roleCode, role.description),
      role.roleCode,
      role.roleName,
      role.description,
    ]
    return haystacks.some((item) => String(item || '').toLowerCase().includes(keyword))
  })
})

const filteredPermissionGroups = computed<PermissionGroup[]>(() => {
  const keyword = matrixKeyword.value.trim().toLowerCase()
  if (!keyword) return PERMISSION_GROUPS
  return PERMISSION_GROUPS
    .map((group) => ({
      ...group,
      perms: group.perms.filter((perm) => {
        const label = String(perm.label || '').toLowerCase()
        const code = String(perm.code || '').toLowerCase()
        return label.includes(keyword) || code.includes(keyword)
      }),
    }))
    .filter((group) => group.perms.length > 0)
})

function authHeaders() {
  return { 'Authorization': `Bearer ${auth.token}` }
}

function normalizeCode(value?: string | null): string {
  return String(value || '').trim().toUpperCase()
}

function getCanonicalOrgRoleCode(value?: string | null): string {
  const normalized = normalizeCode(value)
  return ORG_ROLE_CODE_ALIASES[normalized] || normalized
}

function getOrgRoleDefinition(value?: string | null): OrgRoleDef | null {
  const canonical = getCanonicalOrgRoleCode(value)
  return ORG_ROLE_DEF_MAP[canonical] || null
}

function isBuiltinRole(roleOrCode: RoleInfo | string | null | undefined): boolean {
  if (!roleOrCode) return false
  if (typeof roleOrCode !== 'string') {
    return Boolean(roleOrCode.isSystem) || Boolean(getOrgRoleDefinition(roleOrCode.roleCode))
  }
  return Boolean(getOrgRoleDefinition(roleOrCode))
}

function formatOrgRoleLabel(value?: string | null, fallbackName?: string | null): string {
  const fallback = String(fallbackName || '').trim()
  if (fallback) return fallback
  return getOrgRoleDefinition(value)?.name || String(value || '').trim() || '未分配岗位'
}

function getOrgRoleDescription(value?: string | null, fallbackDescription?: string | null): string {
  const fallback = String(fallbackDescription || '').trim()
  if (fallback) return fallback
  return getOrgRoleDefinition(value)?.description || '当前岗位说明待补充。'
}

function getOrgRoleIcon(value?: string | null): string {
  return getOrgRoleDefinition(value)?.icon || '👤'
}

function formatCaseRoleLabel(value?: string | null): string {
  const normalized = normalizeCode(value)
  return CASE_ROLE_LABELS[normalized] || String(value || '').trim() || '未分配项目职责'
}

function getPermissionLabel(value?: string | null): string {
  const code = String(value || '').trim()
  return permissionLabelMap.value[code] || code || '未命名能力'
}

function getPermissionPreview(permissions?: string[] | null): string[] {
  return Array.from(new Set((permissions || []).map((item) => getPermissionLabel(item)).filter(Boolean))).slice(0, 3)
}

function formatBoundaryLabel(level?: string | null): string {
  return BOUNDARY_LEVELS.find((item) => item.value === level)?.label || BOUNDARY_LEVELS[0]!.label
}

function formatBoundaryDescription(level?: string | null): string {
  return BOUNDARY_LEVELS.find((item) => item.value === level)?.desc || BOUNDARY_LEVELS[0]!.desc
}

function formatRoleType(isSystem: boolean): string {
  return isSystem ? '内置岗位' : '扩展岗位'
}

function formatAuditTargetType(targetType?: string | null): string {
  const normalized = normalizeCode(targetType)
  const map: Record<string, string> = {
    ROLE: '岗位',
    ROLE_PERMISSION: '岗位能力',
    PERMISSION: '能力项',
    DATA_BOUNDARY: '可见范围',
    BOUNDARY: '可见范围',
    USER: '成员',
  }
  return map[normalized] || String(targetType || '').trim() || '对象'
}

// ═══ Load roles ═══
async function loadRoles() {
  loading.value = true; error.value = ''
  try {
    // Try new /roles/full first, fallback to /roles/permissions
    let data: any[]
    const res1 = await fetch('/api/tenant/roles/full', { headers: authHeaders() })
    if (res1.ok) {
      const j = await res1.json()
      data = j.data || []
    } else {
      const res2 = await fetch(`/api/tenant/roles/permissions?tenantId=${encodeURIComponent(auth.tenantId || '')}`, { headers: authHeaders() })
      if (!res2.ok) throw new Error('加载角色失败')
      const j = await res2.json()
      data = (j.data || []).map((r: any) => ({ ...r, isSystem: false, description: '', userCount: 0 }))
    }
    roles.value = data
    // Build perm matrix
    const m: Record<string, Set<string>> = {}
    data.forEach((r: any) => { m[r.id] = new Set(r.permissions || []) })
    permMatrix.value = m
  } catch (e: any) {
    error.value = e.message || '网络错误'
  } finally { loading.value = false }
}

// ═══ Save permission matrix ═══
async function savePermissions() {
  saving.value = true; error.value = ''
  try {
    for (const role of roles.value) {
      const perms = Array.from(permMatrix.value[role.id] || [])
      const res = await fetch(`/api/tenant/roles/${role.id}/permissions`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ permissions: perms }),
      })
      if (!res.ok) throw new Error(`保存角色 ${role.roleName} 失败`)
    }
    notice.value = '能力配置已保存'
    setTimeout(() => { notice.value = '' }, 3000)
  } catch (e: any) {
    error.value = e.message || '保存失败'
  } finally { saving.value = false }
}

function isChecked(roleId: string, permCode: string): boolean {
  return permMatrix.value[roleId]?.has(permCode) || false
}

function togglePerm(roleId: string, permCode: string) {
  const set = permMatrix.value[roleId]
  if (!set) return
  if (set.has(permCode)) set.delete(permCode)
  else set.add(permCode)
}

function selectAll(roleId: string) {
  const set = permMatrix.value[roleId]
  if (!set) return
  allPermCodes.value.forEach(c => set.add(c))
}

function clearAll(roleId: string) {
  const set = permMatrix.value[roleId]
  if (!set) return
  set.clear()
}

// ═══ Role CRUD ═══
function openCreateRole() {
  notice.value = '当前版本仅启用内置岗位，暂不开放自定义岗位创建。'
  setTimeout(() => { notice.value = '' }, 2500)
}

function openEditRole(role: RoleInfo) {
  if (isBuiltinRole(role)) {
    notice.value = '内置角色名称和编码在第一阶段不可修改。'
    setTimeout(() => { notice.value = '' }, 2500)
    return
  }
  editingRole.value = role
  roleForm.value = { roleCode: role.roleCode, roleName: role.roleName, description: role.description }
  roleDialogError.value = ''
  showRoleDialog.value = true
}

async function handleSaveRole() {
  const f = roleForm.value
  if (!f.roleName.trim()) { roleDialogError.value = '角色名称必填'; return }
  roleDialogLoading.value = true; roleDialogError.value = ''
  try {
    if (editingRole.value) {
      // Update
      const res = await fetch(`/api/tenant/roles/${editingRole.value.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ roleName: f.roleName.trim(), description: f.description.trim() }),
      })
      if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.message || '更新失败') }
    } else {
      // Create
      if (!f.roleCode.trim()) { roleDialogError.value = '角色编码必填'; roleDialogLoading.value = false; return }
      const res = await fetch('/api/tenant/roles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ roleCode: f.roleCode.trim(), roleName: f.roleName.trim(), description: f.description.trim() }),
      })
      if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.message || '创建失败') }
    }
    showRoleDialog.value = false
    notice.value = editingRole.value ? '角色已更新' : '角色创建成功'
    setTimeout(() => { notice.value = '' }, 3000)
    await loadRoles()
  } catch (e: any) {
    roleDialogError.value = e.message || '操作失败'
  } finally { roleDialogLoading.value = false }
}

function confirmDeleteRole(role: RoleInfo) {
  deletingRole.value = role
  showDeleteConfirm.value = true
}

async function handleDeleteRole() {
  if (!deletingRole.value) return
  deleteLoading.value = true
  try {
    const res = await fetch(`/api/tenant/roles/${deletingRole.value.id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    })
    if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.message || '删除失败') }
    showDeleteConfirm.value = false
    notice.value = '角色已删除'
    setTimeout(() => { notice.value = '' }, 3000)
    await loadRoles()
  } catch (e: any) {
    error.value = e.message || '删除失败'
    showDeleteConfirm.value = false
  } finally { deleteLoading.value = false }
}

// ═══ Data boundaries ═══
async function loadBoundaries() {
  boundaryLoading.value = true
  try {
    const res = await fetch('/api/tenant/permissions/data-boundaries', { headers: authHeaders() })
    if (!res.ok) throw new Error('加载失败')
    const j = await res.json()
    boundaries.value = j.data || []
  } catch { boundaries.value = [] }
  finally { boundaryLoading.value = false }
}

function getBoundaryLevel(roleCode: string): string {
  return boundaries.value.find(b => b.roleCode === roleCode)?.boundaryLevel || 'OWN'
}

async function saveBoundary(roleCode: string, level: string) {
  boundarySaving.value = true; boundaryMsg.value = ''
  try {
    const res = await fetch(`/api/tenant/permissions/data-boundaries/${encodeURIComponent(roleCode)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ boundaryLevel: level }),
    })
    if (!res.ok) throw new Error('保存失败')
    await loadBoundaries()
    boundaryMsg.value = `✅ ${formatOrgRoleLabel(roleCode)} 的可见范围已更新`
    setTimeout(() => { boundaryMsg.value = '' }, 3000)
  } catch (e: any) {
    error.value = e.message
  } finally { boundarySaving.value = false }
}

// ═══ Audit trail ═══
async function loadAuditTrail() {
  auditLoading.value = true
  try {
    const res = await fetch('/api/tenant/permissions/audit-trail', { headers: authHeaders() })
    if (!res.ok) throw new Error('加载失败')
    const j = await res.json()
    auditEvents.value = j.data || []
  } catch { auditEvents.value = [] }
  finally { auditLoading.value = false }
}

function formatAuditAction(e: AuditEvent): string {
  const map: Record<string, string> = {
    CREATE: '创建', UPDATE: '更新', DELETE: '删除',
    ROLE_CHANGE: '变更角色', PERMISSION_UPDATE: '更新权限',
  }
  return `${map[e.action] || e.action} · ${formatAuditTargetType(e.targetType)}`
}

function formatAuditDetail(detail: any): string {
  if (!detail) return '—'
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map((item) => formatAuditDetail(item)).filter(Boolean).join('；') || '—'
  }

  const segments: string[] = []
  const roleCode = detail.roleCode || detail.orgRoleCode || detail.targetRoleCode
  const roleName = detail.roleName || detail.orgRoleName || detail.targetRoleName
  if (roleCode || roleName) {
    segments.push(`岗位：${formatOrgRoleLabel(roleCode, roleName)}`)
  }

  const caseRole = detail.caseRole || detail.caseRoleCode
  if (caseRole) {
    segments.push(`项目职责：${formatCaseRoleLabel(caseRole)}`)
  }

  if (detail.beforeBoundaryLevel || detail.afterBoundaryLevel) {
    segments.push(`可见范围：${formatBoundaryLabel(detail.beforeBoundaryLevel)} → ${formatBoundaryLabel(detail.afterBoundaryLevel)}`)
  } else if (detail.boundaryLevel) {
    segments.push(`可见范围：${formatBoundaryLabel(detail.boundaryLevel)}`)
  }

  const permissions = detail.permissions || detail.afterPermissions || detail.grantedPermissions
  if (Array.isArray(permissions) && permissions.length) {
    const preview = permissions.slice(0, 3).map((item) => getPermissionLabel(item)).join('、')
    segments.push(`能力：${preview}${permissions.length > 3 ? ` 等${permissions.length}项` : ''}`)
  }

  if (Array.isArray(detail.addedPermissions) && detail.addedPermissions.length) {
    const preview = detail.addedPermissions.slice(0, 3).map((item: string) => getPermissionLabel(item)).join('、')
    segments.push(`新增：${preview}${detail.addedPermissions.length > 3 ? ` 等${detail.addedPermissions.length}项` : ''}`)
  }

  if (Array.isArray(detail.removedPermissions) && detail.removedPermissions.length) {
    const preview = detail.removedPermissions.slice(0, 3).map((item: string) => getPermissionLabel(item)).join('、')
    segments.push(`移除：${preview}${detail.removedPermissions.length > 3 ? ` 等${detail.removedPermissions.length}项` : ''}`)
  }

  if (detail.reason) {
    segments.push(`说明：${detail.reason}`)
  }

  return segments.join('；') || JSON.stringify(detail)
}

// ═══ Case permission inspector ═══
async function loadMyCasePermissions() {
  const caseId = casePermCaseId.value.trim()
  if (!caseId) { casePermError.value = '请输入案件ID'; return }
  casePermLoading.value = true; casePermError.value = ''; casePermData.value = null
  try {
    const res = await fetch(`/api/tenant/me/permissions?caseId=${encodeURIComponent(caseId)}`, { headers: authHeaders() })
    if (!res.ok) throw new Error('加载失败')
    const j = await res.json()
    casePermData.value = j.data || null
  } catch (e: any) { casePermError.value = e.message }
  finally { casePermLoading.value = false }
}

// ═══ Permission Drawer ═══
function openPermDrawer(role: RoleInfo) {
  permDrawerRole.value = role
  permDrawerSet.value = new Set(permMatrix.value[role.id] || [])
  permDrawerDirty.value = false
  expandedGroups.value = new Set(PERMISSION_GROUPS.map(g => g.label))
  showPermDrawer.value = true
}

function closePermDrawer() {
  if (permDrawerDirty.value && !confirm('有未保存的能力调整，确定放弃吗？')) return
  showPermDrawer.value = false
  permDrawerRole.value = null
}

function toggleGroupExpand(label: string) {
  const s = expandedGroups.value
  if (s.has(label)) s.delete(label); else s.add(label)
}

function drawerTogglePerm(code: string) {
  const s = permDrawerSet.value
  if (s.has(code)) s.delete(code); else s.add(code)
  permDrawerDirty.value = true
}

function drawerGroupCheckedCount(group: typeof PERMISSION_GROUPS[0]): number {
  return group.perms.filter(p => permDrawerSet.value.has(p.code)).length
}

function drawerToggleGroup(group: typeof PERMISSION_GROUPS[0]) {
  const allChecked = group.perms.every(p => permDrawerSet.value.has(p.code))
  group.perms.forEach(p => {
    if (allChecked) permDrawerSet.value.delete(p.code)
    else permDrawerSet.value.add(p.code)
  })
  permDrawerDirty.value = true
}

function drawerSelectAll() {
  allPermCodes.value.forEach(c => permDrawerSet.value.add(c))
  permDrawerDirty.value = true
}

function drawerClearAll() {
  permDrawerSet.value.clear()
  permDrawerDirty.value = true
}

async function drawerSave() {
  const role = permDrawerRole.value
  if (!role) return
  permDrawerSaving.value = true
  try {
    const perms = Array.from(permDrawerSet.value)
    const res = await fetch(`/api/tenant/roles/${role.id}/permissions`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ permissions: perms }),
    })
    if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.message || '保存失败') }
    // Sync back to local state
    permMatrix.value[role.id] = new Set(perms)
    const idx = roles.value.findIndex(r => r.id === role.id)
    if (idx >= 0) {
      const targetRole = roles.value[idx]
      if (targetRole) targetRole.permissions = perms
    }
    permDrawerDirty.value = false
    notice.value = `${formatOrgRoleLabel(role.roleCode, role.roleName)} 的能力已保存`
    setTimeout(() => { notice.value = '' }, 3000)
    showPermDrawer.value = false
    permDrawerRole.value = null
  } catch (e: any) {
    error.value = e.message || '保存失败'
  } finally { permDrawerSaving.value = false }
}

// ═══ Tab watchers ═══
watch(activeTab, (tab) => {
  if (tab === 'boundaries' && !boundaries.value.length) loadBoundaries()
  if (tab === 'audit') loadAuditTrail()
})

onMounted(async () => {
  await Promise.all([loadRoles(), loadBoundaries()])
})
</script>

<template>
  <div class="role-perm-page theme-ops-density">
    <header class="page-header">
      <div class="page-header-main">
        <p class="page-eyebrow">岗位与能力治理</p>
        <h1>角色权限</h1>
        <p class="page-desc">面向团队负责人查看岗位职责、可用能力与可见范围。成员分配请在成员治理中处理。</p>
      </div>
    </header>

    <section class="kpi-strip">
      <article class="kpi-card">
        <span class="kpi-label">岗位总数</span>
        <strong class="kpi-value">{{ roleStats.totalRoles }}</strong>
        <span class="kpi-note">当前租户已启用岗位</span>
      </article>
      <article class="kpi-card">
        <span class="kpi-label">内置岗位</span>
        <strong class="kpi-value">{{ roleStats.builtinRoles }}</strong>
        <span class="kpi-note">扩展岗位 {{ roleStats.customRoles }}</span>
      </article>
      <article class="kpi-card">
        <span class="kpi-label">覆盖成员</span>
        <strong class="kpi-value">{{ roleStats.coveredUsers }}</strong>
        <span class="kpi-note">岗位已分配成员合计</span>
      </article>
      <article class="kpi-card">
        <span class="kpi-label">已配置能力</span>
        <strong class="kpi-value">{{ roleStats.uniquePermCount }}</strong>
        <span class="kpi-note">全量可见岗位 {{ roleStats.fullVisibilityRoles }}</span>
      </article>
    </section>

    <p v-if="error" class="msg-banner msg-banner-error">{{ error }}</p>
    <p v-if="notice" class="msg-banner msg-banner-success">{{ notice }}</p>

    <nav class="tab-bar">
      <button
        v-for="tab in PAGE_TABS"
        :key="tab.key"
        :class="['tab-btn', activeTab === tab.key && 'tab-active']"
        @click="activeTab = tab.key"
      >
        <span>{{ tab.icon }}</span>
        <span>{{ tab.label }}</span>
      </button>
    </nav>

    <section v-if="activeTab === 'roles'" class="tab-panel">
      <div class="filter-bar">
        <div class="filter-group">
          <span class="filter-label">查看范围</span>
          <div class="scope-switch">
            <button
              v-for="option in ROLE_SCOPE_OPTIONS"
              :key="option.value"
              :class="['scope-chip', roleScopeFilter === option.value && 'scope-chip-active']"
              @click="roleScopeFilter = option.value"
            >
              {{ option.label }}
            </button>
          </div>
        </div>
        <label class="filter-search">
          <span>检索岗位</span>
          <input v-model="roleKeyword" class="ops-input" placeholder="搜索岗位名称、职责或系统标识" />
        </label>
        <div class="filter-note">当前版本仅启用内置岗位；扩展岗位入口保留，暂不开放新增。</div>
      </div>

      <div class="section-intro">
        <div>
          <h2>岗位目录</h2>
          <p>按岗位查看职责说明、已启用能力和可见范围。技术标识仅作为辅助信息保留。</p>
        </div>
        <button class="btn-secondary" @click="openCreateRole">当前仅内置岗位</button>
      </div>

      <p v-if="loading" class="loading-msg">岗位目录加载中…</p>

      <div v-else-if="filteredRoles.length" class="ops-table-wrap role-table-wrap">
        <table class="ops-table role-table">
          <thead>
            <tr>
              <th>岗位</th>
              <th>适用成员</th>
              <th>已启用能力</th>
              <th>可见范围</th>
              <th>岗位说明</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="role in filteredRoles" :key="role.id">
              <td>
                <div class="role-cell">
                  <span class="role-icon">{{ getOrgRoleIcon(role.roleCode) }}</span>
                  <div>
                    <div class="role-title-row">
                      <span class="role-title">{{ formatOrgRoleLabel(role.roleCode, role.roleName) }}</span>
                      <span :class="['role-kind-badge', isBuiltinRole(role) ? 'system' : 'custom']">{{ formatRoleType(isBuiltinRole(role)) }}</span>
                    </div>
                    <p class="role-meta">系统标识：{{ role.roleCode || '—' }}</p>
                  </div>
                </div>
              </td>
              <td>
                <strong class="cell-metric">{{ role.userCount || 0 }}</strong>
                <span class="cell-subtitle">位成员</span>
              </td>
              <td>
                <div class="perm-summary">
                  <span v-for="label in getPermissionPreview(role.permissions)" :key="`${role.id}-${label}`" class="summary-pill">{{ label }}</span>
                  <span class="cell-subtitle">共 {{ (role.permissions || []).length }} 项</span>
                </div>
              </td>
              <td>
                <div class="boundary-summary">
                  <span class="boundary-pill">{{ formatBoundaryLabel(getBoundaryLevel(role.roleCode)) }}</span>
                  <span class="cell-subtitle">{{ formatBoundaryDescription(getBoundaryLevel(role.roleCode)) }}</span>
                </div>
              </td>
              <td>
                <p class="role-desc-cell">{{ getOrgRoleDescription(role.roleCode, role.description) }}</p>
              </td>
              <td>
                <div class="row-actions">
                  <button class="btn-sm btn-primary-lite" @click="openPermDrawer(role)">{{ isBuiltinRole(role) ? '查看能力' : '配置能力' }}</button>
                  <button v-if="!isBuiltinRole(role)" class="btn-sm btn-secondary" @click="openEditRole(role)">编辑岗位</button>
                  <button v-if="!isBuiltinRole(role)" class="btn-sm btn-danger" @click="confirmDeleteRole(role)">删除</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p v-else class="empty-msg">未找到符合条件的岗位，请调整筛选条件后再试。</p>

      <section class="case-perm-inspector">
        <div class="section-intro section-intro-compact">
          <div>
            <h2>项目权限核验</h2>
            <p>输入项目编号，查看当前登录成员在该项目下最终生效的组织层与项目层能力。</p>
          </div>
        </div>
        <div class="inspector-row">
          <label class="filter-search inspector-search">
            <span>项目编号</span>
            <input v-model="casePermCaseId" class="ops-input case-id-input" placeholder="例如：CASE-202604-001" />
          </label>
          <button class="btn-primary" :disabled="casePermLoading" @click="loadMyCasePermissions">
            {{ casePermLoading ? '核验中…' : '核验当前成员权限' }}
          </button>
        </div>
        <p v-if="casePermError" class="msg-banner msg-banner-error compact">{{ casePermError }}</p>
        <div v-if="casePermData" class="inspector-result">
          <div class="meta-grid">
            <article class="meta-item">
              <span class="meta-label">组织岗位</span>
              <strong>{{ formatOrgRoleLabel(casePermData.orgRoleCode || casePermData.roleCode) }}</strong>
            </article>
            <article class="meta-item">
              <span class="meta-label">项目职责</span>
              <strong>{{ formatCaseRoleLabel(casePermData.caseRole) }}</strong>
            </article>
            <article class="meta-item">
              <span class="meta-label">负责人身份</span>
              <strong>{{ casePermData.isOwner ? '是' : '否' }}</strong>
            </article>
          </div>
          <div class="permission-rail">
            <div class="permission-stack">
              <p class="stack-title">组织层能力</p>
              <div class="perm-chip-group">
                <span class="perm-chip chip-org" v-for="p in (casePermData.orgPermissions || [])" :key="`org-${p}`" :title="p">{{ getPermissionLabel(p) }}</span>
                <span v-if="!(casePermData.orgPermissions || []).length" class="empty-inline">当前未生效组织层能力</span>
              </div>
            </div>
            <div class="permission-stack">
              <p class="stack-title">项目层能力</p>
              <div class="perm-chip-group">
                <span class="perm-chip chip-case" v-for="p in (casePermData.casePermissions || [])" :key="`case-${p}`" :title="p">{{ getPermissionLabel(p) }}</span>
                <span v-if="!(casePermData.casePermissions || []).length" class="empty-inline">当前未生效项目层能力</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </section>

    <section v-if="activeTab === 'matrix'" class="tab-panel">
      <div class="section-intro">
        <div>
          <h2>能力配置</h2>
          <p>按能力项维护岗位可执行的操作。主信息只显示中文能力名称，系统标识降级为辅助提示。</p>
        </div>
      </div>

      <div class="filter-bar filter-bar-compact">
        <label class="filter-search filter-search-wide">
          <span>检索能力</span>
          <input v-model="matrixKeyword" class="ops-input" placeholder="搜索能力名称或系统标识" />
        </label>
        <button class="btn-primary" :disabled="saving" @click="savePermissions">
          {{ saving ? '保存中…' : '保存能力配置' }}
        </button>
      </div>

      <p v-if="loading" class="loading-msg">能力配置加载中…</p>

      <div v-if="!loading && roles.length" class="matrix-container">
        <table class="ops-table perm-table">
          <thead>
            <tr>
              <th class="col-perm">能力项</th>
              <th v-for="r in roles" :key="r.id" class="col-role">
                <div class="role-header">
                  <span class="role-name">{{ formatOrgRoleLabel(r.roleCode, r.roleName) }}</span>
                  <span class="role-code">系统标识：{{ r.roleCode }}</span>
                </div>
                <div class="role-actions">
                  <button class="link-btn" @click="selectAll(r.id)">全选</button>
                  <button class="link-btn" @click="clearAll(r.id)">清空</button>
                </div>
              </th>
            </tr>
          </thead>
          <tbody>
            <template v-for="group in filteredPermissionGroups" :key="group.label">
              <tr class="group-row">
                <td :colspan="roles.length + 1" class="group-label">
                  <span class="group-icon">{{ group.icon }}</span> {{ group.label }}
                </td>
              </tr>
              <tr v-for="perm in group.perms" :key="perm.code" class="perm-row">
                <td class="perm-label">
                  <span class="perm-label-main">{{ perm.label }}</span>
                  <span class="perm-code-hint">系统标识：{{ perm.code }}</span>
                </td>
                <td v-for="r in roles" :key="r.id" class="perm-cell">
                  <label class="check-wrapper">
                    <input type="checkbox" :checked="isChecked(r.id, perm.code)" @change="togglePerm(r.id, perm.code)" />
                    <span class="checkmark"></span>
                  </label>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <p v-if="!loading && roles.length && !filteredPermissionGroups.length" class="empty-msg">未找到匹配的能力项，请调整检索条件后再试。</p>
    </section>

    <section v-if="activeTab === 'boundaries'" class="tab-panel">
      <div class="section-intro">
        <div>
          <h2>可见范围</h2>
          <p>为每个岗位设置默认可见范围。这里决定岗位成员可查看哪些项目与关联数据。</p>
        </div>
      </div>
      <p v-if="boundaryLoading" class="loading-msg">可见范围加载中…</p>
      <p v-if="boundaryMsg" class="msg-banner msg-banner-success compact">{{ boundaryMsg }}</p>

      <div v-if="!boundaryLoading && roles.length" class="boundary-list">
        <article v-for="role in roles" :key="role.id" class="boundary-card">
          <div class="boundary-head">
            <div class="boundary-role">
              <span class="role-icon role-icon-sm">{{ getOrgRoleIcon(role.roleCode) }}</span>
              <div>
                <span class="boundary-role-name">{{ formatOrgRoleLabel(role.roleCode, role.roleName) }}</span>
                <span class="role-meta">系统标识：{{ role.roleCode }}</span>
              </div>
            </div>
            <span :class="['role-kind-badge', isBuiltinRole(role) ? 'system' : 'custom']">{{ formatRoleType(isBuiltinRole(role)) }}</span>
          </div>
          <p class="boundary-role-desc">{{ getOrgRoleDescription(role.roleCode, role.description) }}</p>
          <div class="boundary-options">
            <label
              v-for="bl in BOUNDARY_LEVELS" :key="bl.value"
              :class="['boundary-option', getBoundaryLevel(role.roleCode) === bl.value && 'boundary-selected']"
            >
              <input
                type="radio"
                :name="`boundary-${role.roleCode}`"
                :value="bl.value"
                :checked="getBoundaryLevel(role.roleCode) === bl.value"
                @change="saveBoundary(role.roleCode, bl.value)"
              />
              <div>
                <span class="boundary-label">{{ bl.label }}</span>
                <span class="boundary-desc">{{ bl.desc }}</span>
              </div>
            </label>
          </div>
        </article>
      </div>
    </section>

    <section v-if="activeTab === 'audit'" class="tab-panel">
      <div class="section-intro">
        <div>
          <h2>变更记录</h2>
          <p>记录岗位、能力和可见范围的调整痕迹，便于回溯最近 50 条关键变更。</p>
        </div>
      </div>
      <p v-if="auditLoading" class="loading-msg">变更记录加载中…</p>

      <table v-if="!auditLoading && auditEvents.length" class="ops-table audit-table">
        <thead>
          <tr>
            <th>时间</th>
            <th>变更动作</th>
            <th>对象</th>
            <th>操作人</th>
            <th>摘要</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in auditEvents" :key="e.id">
            <td class="mono dim">{{ e.createdAt ? new Date(e.createdAt).toLocaleString() : '—' }}</td>
            <td>{{ formatAuditAction(e) }}</td>
            <td>
              <div class="audit-obj-cell">
                <span class="audit-object">{{ formatAuditTargetType(e.targetType) }}</span>
                <span class="audit-target-id mono dim">{{ e.targetId || '—' }}</span>
              </div>
            </td>
            <td class="mono dim">{{ e.actorId || '—' }}</td>
            <td class="audit-detail">{{ formatAuditDetail(e.detail) }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="!auditLoading && !auditEvents.length" class="empty-msg">当前暂无变更记录。</p>
    </section>

    <div v-if="showRoleDialog" class="dlg-overlay" @click.self="showRoleDialog = false">
      <div class="dlg-box">
        <h2>{{ editingRole ? '编辑岗位' : '新增岗位' }}</h2>
        <label class="dlg-label">岗位标识</label>
        <input
          v-model="roleForm.roleCode"
          class="dlg-input"
          :disabled="!!editingRole"
          placeholder="如：senior_counsel（小写字母/数字/下划线）"
        />
        <p v-if="!editingRole" class="input-hint">岗位标识创建后不可修改，仅作为系统识别使用。</p>
        <label class="dlg-label">岗位名称</label>
        <input v-model="roleForm.roleName" class="dlg-input" placeholder="如：资深顾问" />
        <label class="dlg-label">岗位说明（可选）</label>
        <textarea v-model="roleForm.description" class="dlg-textarea" rows="2" placeholder="描述该岗位的职责范围"></textarea>
        <p v-if="roleDialogError" class="msg-banner msg-banner-error compact">{{ roleDialogError }}</p>
        <div class="dlg-btns">
          <button class="btn-cancel" @click="showRoleDialog = false">取消</button>
          <button class="btn-primary" :disabled="roleDialogLoading" @click="handleSaveRole">
            {{ roleDialogLoading ? '保存中…' : '确定' }}
          </button>
        </div>
      </div>
    </div>

    <!-- ═══ Permission Drawer ═══ -->
    <Teleport to="body">
      <Transition name="drawer">
        <div v-if="showPermDrawer" class="drawer-backdrop" @click.self="closePermDrawer">
          <div class="drawer-panel">
            <div class="drawer-header">
              <div>
                <h2 class="drawer-title">{{ formatOrgRoleLabel(permDrawerRole?.roleCode, permDrawerRole?.roleName) }}</h2>
                <span class="drawer-code">系统标识：{{ permDrawerRole?.roleCode || '—' }}</span>
              </div>
              <button class="drawer-close" @click="closePermDrawer">&times;</button>
            </div>
            <div class="drawer-toolbar">
              <span class="drawer-count">已选 {{ permDrawerSet.size }} / {{ allPermCodes.length }} 项能力</span>
              <div class="drawer-toolbar-actions">
                <button class="link-btn" @click="drawerSelectAll">全部选中</button>
                <button class="link-btn" @click="drawerClearAll">全部清空</button>
              </div>
            </div>
            <div class="drawer-body">
              <div v-for="group in PERMISSION_GROUPS" :key="group.label" class="drawer-group">
                <div class="drawer-group-header" @click="toggleGroupExpand(group.label)">
                  <span class="drawer-arrow" :class="{ 'arrow-open': expandedGroups.has(group.label) }">▶</span>
                  <span class="group-icon">{{ group.icon }}</span>
                  <span class="drawer-group-label">{{ group.label }}</span>
                  <span class="drawer-group-count">{{ drawerGroupCheckedCount(group) }}/{{ group.perms.length }}</span>
                  <button class="link-btn drawer-group-toggle" @click.stop="drawerToggleGroup(group)">
                    {{ group.perms.every(p => permDrawerSet.has(p.code)) ? '取消全选' : '全选' }}
                  </button>
                </div>
                <div v-if="expandedGroups.has(group.label)" class="drawer-group-perms">
                  <label v-for="perm in group.perms" :key="perm.code" class="drawer-perm-item">
                    <input type="checkbox" :checked="permDrawerSet.has(perm.code)" @change="drawerTogglePerm(perm.code)" />
                    <span class="drawer-perm-label">{{ perm.label }}</span>
                    <span class="drawer-perm-code">系统标识：{{ perm.code }}</span>
                  </label>
                </div>
              </div>
            </div>
            <div class="drawer-footer">
              <button class="btn-cancel" @click="closePermDrawer">取消</button>
              <button class="btn-primary" :disabled="!permDrawerDirty || permDrawerSaving" @click="drawerSave">
                {{ permDrawerSaving ? '保存中…' : '保存能力配置' }}
              </button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <div v-if="showDeleteConfirm" class="dlg-overlay" @click.self="showDeleteConfirm = false">
      <div class="dlg-box">
        <h2>确认删除岗位</h2>
        <p>确定要删除岗位 <b>{{ formatOrgRoleLabel(deletingRole?.roleCode, deletingRole?.roleName) }}</b> 吗？</p>
        <p class="delete-warn">删除后该岗位下的能力配置将被清除，此操作不可撤回。</p>
        <div class="dlg-btns">
          <button class="btn-cancel" @click="showDeleteConfirm = false">取消</button>
          <button class="btn-danger-full" :disabled="deleteLoading" @click="handleDeleteRole">
            {{ deleteLoading ? '删除中…' : '确认删除' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.role-perm-page {
  padding: 0;
  color: var(--text-primary);
  font-family: 'Manrope', 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.page-header {
  margin-bottom: 12px;
}

.page-header-main h1 {
  margin: 0;
  font-size: 28px;
  font-weight: 800;
  color: var(--text-primary);
}

.page-eyebrow {
  margin: 0 0 6px;
  font-size: 12px;
  color: var(--text-secondary);
  letter-spacing: var(--ops-letter-spacing-label);
}

.page-desc {
  margin: 8px 0 0;
  max-width: 760px;
  font-size: 14px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: var(--ops-space-3);
  margin-bottom: 16px;
}

.kpi-card {
  background: var(--surface-container-lowest);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-medium);
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.kpi-label {
  font-size: 12px;
  color: var(--text-secondary);
  letter-spacing: var(--ops-letter-spacing-label);
}

.kpi-value {
  font-size: 28px;
  line-height: 1;
  font-weight: 800;
  color: var(--text-primary);
}

.kpi-note {
  font-size: 12px;
  color: var(--text-secondary);
}

.msg-banner {
  margin: 0 0 12px;
  padding: 10px 12px;
  border-radius: var(--radius-default);
  font-size: 13px;
}

.msg-banner.compact {
  margin-bottom: 8px;
}

.msg-banner-error {
  background: rgba(197, 29, 19, 0.08);
  color: #a61a12;
}

.msg-banner-success {
  background: rgba(10, 102, 255, 0.08);
  color: #0a4db8;
}

.tab-bar {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
  padding: 4px;
  background: var(--surface-container-low);
  border-radius: var(--radius-medium);
}

.tab-btn {
  min-height: var(--control-height-default);
  border: none;
  border-radius: var(--radius-default);
  padding: 0 14px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
}

.tab-btn:hover {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.6);
}

.tab-active {
  background: var(--surface-container-lowest);
  color: var(--primary);
  box-shadow: var(--shadow-ambient);
}

.tab-panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.loading-msg,
.empty-msg {
  background: var(--surface-container-lowest);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-medium);
  padding: 18px;
  font-size: 13px;
  color: var(--text-secondary);
}

.empty-msg {
  text-align: center;
}

.mono {
  font-family: 'JetBrains Mono', 'Menlo', monospace;
  font-size: 12px;
}

.dim {
  color: var(--text-secondary);
}

.section-intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.section-intro-compact {
  margin-bottom: 8px;
}

.section-intro h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}

.section-intro p {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
  line-height: 1.6;
}

.filter-bar {
  display: flex;
  align-items: flex-end;
  gap: 12px;
  flex-wrap: wrap;
  padding: 12px;
  background: var(--surface-container-lowest);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-medium);
}

.filter-bar-compact {
  justify-content: space-between;
}

.filter-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.filter-label,
.filter-search > span {
  font-size: 12px;
  color: var(--text-secondary);
  letter-spacing: var(--ops-letter-spacing-label);
}

.scope-switch {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.scope-chip {
  min-height: var(--control-height-dense);
  padding: 0 12px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-default);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 12px;
  cursor: pointer;
}

.scope-chip-active {
  background: var(--surface-container-high);
  color: var(--primary);
  border-color: rgba(10, 102, 255, 0.24);
}

.filter-search {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 240px;
  flex: 1;
}

.filter-search-wide {
  min-width: 320px;
}

.filter-search input,
.case-id-input,
.dlg-input,
.dlg-textarea {
  width: 100%;
  box-sizing: border-box;
}

.filter-note {
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
  max-width: 320px;
}

.btn-primary {
  min-height: var(--control-height-default);
  padding: 0 18px;
  border: none;
  border-radius: var(--radius-default);
  background: var(--button-primary-bg);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: transform 0.2s ease, filter 0.2s ease;
}

.btn-primary:hover {
  filter: brightness(1.04);
  transform: translateY(-1px);
}

.btn-primary:disabled,
.btn-secondary:disabled,
.btn-sm:disabled,
.btn-danger-full:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  transform: none;
}

.btn-secondary {
  min-height: var(--control-height-default);
  padding: 0 16px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-default);
  background: var(--surface-container-lowest);
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.btn-sm {
  min-height: 30px;
  padding: 0 10px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-default);
  background: var(--surface-container-lowest);
  color: var(--text-primary);
  font-size: 12px;
  cursor: pointer;
}

.btn-primary-lite {
  background: rgba(10, 102, 255, 0.08);
  border-color: rgba(10, 102, 255, 0.2);
  color: var(--primary);
}

.btn-danger {
  color: #b42318;
  border-color: rgba(197, 29, 19, 0.18);
  background: rgba(197, 29, 19, 0.04);
}

.btn-danger-full {
  min-height: var(--control-height-default);
  padding: 0 18px;
  border: none;
  border-radius: var(--radius-default);
  background: #c51d13;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.ops-table-wrap,
.matrix-container {
  overflow-x: auto;
  background: var(--surface-container-lowest);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-medium);
}

.ops-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 13px;
}

.ops-table th,
.ops-table td {
  padding: 12px 14px;
  border-bottom: 1px solid var(--border-default);
  vertical-align: top;
}

.ops-table thead th {
  position: sticky;
  top: 0;
  background: var(--surface-container-low);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 700;
  text-align: left;
  z-index: 1;
}

.ops-table tbody tr:hover td {
  background: rgba(255, 255, 255, 0.62);
}

.role-table-wrap {
  box-shadow: var(--shadow-ambient);
}

.role-cell {
  display: flex;
  gap: 12px;
}

.role-icon {
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--surface-container-low);
  font-size: 18px;
}

.role-icon-sm {
  width: 30px;
  height: 30px;
  font-size: 16px;
}

.role-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.role-title,
.boundary-role-name,
.role-name {
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary);
}

.role-kind-badge {
  display: inline-flex;
  align-items: center;
  min-height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  letter-spacing: var(--ops-letter-spacing-label);
}

.role-kind-badge.system {
  background: rgba(10, 102, 255, 0.1);
  color: #0a4db8;
}

.role-kind-badge.custom {
  background: rgba(17, 28, 45, 0.08);
  color: var(--text-primary);
}

.role-meta,
.role-code,
.drawer-code,
.audit-target-id,
.perm-code-hint,
.drawer-perm-code {
  display: block;
  margin-top: 4px;
  font-size: 11px;
  color: var(--text-secondary);
}

.cell-metric {
  display: block;
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
}

.cell-subtitle {
  display: block;
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--text-secondary);
}

.perm-summary,
.boundary-summary {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.summary-pill,
.boundary-pill,
.perm-chip {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  width: fit-content;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  letter-spacing: var(--ops-letter-spacing-label);
}

.summary-pill {
  background: var(--surface-container-low);
  color: var(--text-primary);
}

.boundary-pill {
  background: rgba(10, 102, 255, 0.1);
  color: #0a4db8;
}

.role-desc-cell,
.boundary-role-desc,
.audit-detail {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.row-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.col-perm {
  min-width: 240px;
  width: 260px;
  position: sticky;
  left: 0;
  z-index: 2;
}

.col-role {
  min-width: 150px;
  text-align: center;
}

.role-header {
  text-align: center;
}

.role-actions {
  display: flex;
  justify-content: center;
  gap: 6px;
  margin-top: 8px;
}

.link-btn {
  border: none;
  background: none;
  color: var(--primary);
  font-size: 12px;
  cursor: pointer;
  padding: 0;
}

.link-btn:hover {
  text-decoration: underline;
}

.group-row td {
  padding: 10px 14px;
}

.group-label {
  font-size: 13px;
  font-weight: 700;
  color: var(--primary);
  background: rgba(10, 102, 255, 0.05);
}

.group-icon {
  margin-right: 6px;
}

.perm-label {
  position: sticky;
  left: 0;
  z-index: 1;
  background: var(--surface-container-lowest);
}

.perm-label-main {
  display: block;
  font-weight: 600;
  color: var(--text-primary);
}

.perm-row:hover .perm-label {
  background: rgba(255, 255, 255, 0.62);
}

.perm-cell {
  text-align: center;
}

.check-wrapper {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
  width: 20px;
  height: 20px;
  cursor: pointer;
}

.check-wrapper input {
  position: absolute;
  opacity: 0;
}

.checkmark {
  width: 18px;
  height: 18px;
  border: 2px solid rgba(10, 102, 255, 0.2);
  border-radius: 4px;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
}

.checkmark::after {
  content: '';
  width: 4px;
  height: 8px;
  border: solid transparent;
  border-width: 0 2px 2px 0;
  transform: rotate(45deg);
  margin-top: -2px;
}
.check-wrapper input:checked + .checkmark {
  background: var(--primary);
  border-color: var(--primary);
}

.check-wrapper input:checked + .checkmark::after {
  border-color: #fff;
}

.case-perm-inspector,
.boundary-card {
  background: var(--surface-container-lowest);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-medium);
  padding: 14px;
}

.inspector-row {
  display: flex;
  align-items: flex-end;
  gap: 10px;
  flex-wrap: wrap;
}

.inspector-search {
  min-width: 280px;
}

.inspector-result {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--border-default);
}

.meta-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.meta-item {
  background: var(--surface);
  border-radius: var(--radius-default);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.meta-label,
.stack-title {
  margin: 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.permission-rail {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 12px;
}

.permission-stack {
  padding: 12px;
  background: var(--surface);
  border-radius: var(--radius-default);
}

.perm-chip-group {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip-org {
  background: rgba(10, 102, 255, 0.08);
  color: #0a4db8;
}

.chip-case {
  background: rgba(21, 128, 61, 0.1);
  color: #166534;
}

.empty-inline {
  font-size: 12px;
  color: var(--text-secondary);
}

.boundary-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.boundary-head,
.boundary-role {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.boundary-role {
  justify-content: flex-start;
}

.boundary-role-desc {
  margin: 12px 0;
}

.boundary-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.boundary-option {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 12px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-default);
  background: var(--surface);
  cursor: pointer;
}

.boundary-selected {
  border-color: rgba(10, 102, 255, 0.24);
  background: rgba(10, 102, 255, 0.05);
}

.boundary-option input {
  margin-top: 2px;
  accent-color: var(--primary);
}

.boundary-label {
  display: block;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
}

.boundary-desc {
  display: block;
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-secondary);
  line-height: 1.5;
}

.audit-obj-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.audit-object {
  font-weight: 700;
  color: var(--text-primary);
}

.dlg-overlay {
  position: fixed;
  inset: 0;
  background: rgba(17, 28, 45, 0.18);
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
}

.dlg-box {
  width: 440px;
  max-width: 92vw;
  background: var(--surface-container-lowest);
  border-radius: 14px;
  padding: 24px;
  box-shadow: var(--ops-shadow-composite);
}

.dlg-box h2 {
  margin: 0 0 16px;
  font-size: 18px;
}

.dlg-label {
  display: block;
  margin: 12px 0 6px;
  font-size: 12px;
  color: var(--text-secondary);
}

.dlg-input,
.dlg-textarea {
  min-height: var(--control-height-default);
  padding: 8px 10px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-default);
  background: var(--surface);
  color: var(--text-primary);
  font-size: 13px;
}

.dlg-input:disabled {
  opacity: 0.55;
}

.dlg-textarea {
  min-height: 84px;
  resize: vertical;
}

.input-hint,
.delete-warn {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--text-secondary);
}

.delete-warn {
  color: #a61a12;
}

.dlg-btns {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}

.btn-cancel {
  min-height: var(--control-height-default);
  padding: 0 16px;
  border: 1px solid var(--border-default);
  border-radius: var(--radius-default);
  background: var(--surface-container-lowest);
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
}

.drawer-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(17, 28, 45, 0.18);
  z-index: 1100;
  display: flex;
  justify-content: flex-end;
}

.drawer-panel {
  width: 560px;
  max-width: 96vw;
  height: 100vh;
  background: var(--surface-container-lowest);
  display: flex;
  flex-direction: column;
  box-shadow: var(--ops-shadow-composite);
}

.drawer-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 20px 24px 14px;
  border-bottom: 1px solid var(--border-default);
}

.drawer-title {
  margin: 0;
  font-size: 18px;
}

.drawer-close {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: 8px;
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 20px;
  cursor: pointer;
}

.drawer-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 24px;
  background: var(--surface-container-low);
  font-size: 12px;
}

.drawer-count {
  color: var(--text-secondary);
}

.drawer-toolbar-actions {
  display: flex;
  gap: 12px;
}

.drawer-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px 24px;
}

.drawer-group {
  margin-bottom: 8px;
}

.drawer-group-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 8px;
  border-radius: var(--radius-default);
  cursor: pointer;
}

.drawer-group-header:hover,
.drawer-perm-item:hover {
  background: var(--surface);
}

.drawer-arrow {
  font-size: 10px;
  color: var(--text-secondary);
  transition: transform 0.2s ease;
}

.arrow-open {
  transform: rotate(90deg);
}

.drawer-group-label {
  flex: 1;
  font-size: 13px;
  font-weight: 700;
}

.drawer-group-count {
  font-size: 11px;
  color: var(--text-secondary);
}

.drawer-group-toggle {
  font-size: 12px;
}

.drawer-group-perms {
  padding: 4px 0 8px 28px;
}

.drawer-perm-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: var(--radius-default);
  cursor: pointer;
}

.drawer-perm-item input {
  accent-color: var(--primary);
}

.drawer-perm-label {
  flex: 1;
  font-size: 13px;
  color: var(--text-primary);
}

.drawer-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 14px 24px;
  border-top: 1px solid var(--border-default);
}

.drawer-enter-active,
.drawer-leave-active {
  transition: opacity 0.25s ease;
}

.drawer-enter-active .drawer-panel,
.drawer-leave-active .drawer-panel {
  transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;
}

.drawer-enter-from .drawer-panel,
.drawer-leave-to .drawer-panel {
  transform: translateX(100%);
}

@media (max-width: 960px) {
  .kpi-strip,
  .meta-grid,
  .permission-rail,
  .boundary-options {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .kpi-strip,
  .meta-grid,
  .permission-rail,
  .boundary-options {
    grid-template-columns: 1fr;
  }

  .tab-bar,
  .filter-bar,
  .section-intro,
  .inspector-row,
  .drawer-toolbar,
  .boundary-head {
    flex-direction: column;
    align-items: stretch;
  }

  .ops-table th,
  .ops-table td {
    padding: 10px;
  }

  .drawer-panel {
    width: 100%;
  }
}
</style>
