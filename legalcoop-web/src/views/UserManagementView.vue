<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import * as XLSX from 'xlsx'
import { useRouter } from 'vue-router'
import MemberBatchImportDialog from '../components/common/MemberBatchImportDialog.vue'
import { getMainStatusLabel } from '../config/caseStageStatus'
import { resolveBusinessStageCodeForDetail } from '../config/caseBusinessStage'
import {
  userApi,
  type DeleteUserResult,
  type ExecuteUserHandoverResult,
  type UserExportItem,
  type UserDeletePrecheckData,
  type UserHandoverPrecheckData,
  type UserListItem,
  type UserCaseParticipationDetailData,
  type UserImportResult,
  type TenantUserProfileV2Data,
  type TenantUserProfileV2Payload,
} from '../api/users'
import { useAuthStore } from '../stores'

const auth = useAuthStore()
const router = useRouter()
const canCreate = computed(() => auth.canManageTeamGovernance)
const canUpdate = computed(() => auth.canManageTeamGovernance)
const canReset = computed(() => auth.canManageTeamGovernance)

const users = ref<UserListItem[]>([])
const caseParticipationSummaryMap = ref<Record<string, string>>({})
const v2RoleBadgeMap = ref<Record<string, Array<{ text: string; kind: 'identity' | 'governance' | 'capability' }>>>({})
const loading = ref(false)
const error = ref('')
const notice = ref('')
const exporting = ref(false)

const showCaseParticipationDialog = ref(false)
const caseParticipationTarget = ref<UserListItem | null>(null)
const caseParticipationLoading = ref(false)
const caseParticipationError = ref('')
const caseParticipationDetail = ref<UserCaseParticipationDetailData | null>(null)

// Create dialog
const showCreate = ref(false)
const showImport = ref(false)
const createForm = ref(createUserDraft())
const createError = ref('')
const createLoading = ref(false)

// Basic info dialog
const showBasicInfoDialog = ref(false)
const basicInfoTarget = ref<UserListItem | null>(null)
const basicInfoForm = ref(createBasicInfoForm())
const basicInfoError = ref('')
const basicInfoSaving = ref(false)

// Handover dialog
const showHandoverDialog = ref(false)
const handoverSource = ref<UserListItem | null>(null)
const handoverPrecheck = ref<UserHandoverPrecheckData | null>(null)
const handoverForm = ref(createHandoverForm())
const handoverLoading = ref(false)
const handoverExecuting = ref(false)
const handoverError = ref('')
const handoverResult = ref<ExecuteUserHandoverResult | null>(null)

// Delete dialog
const showDeleteDialog = ref(false)
const deleteTarget = ref<UserListItem | null>(null)
const deletePrecheck = ref<UserDeletePrecheckData | null>(null)
const deleteLoading = ref(false)
const deleteExecuting = ref(false)
const deleteError = ref('')
const deleteResult = ref<DeleteUserResult | null>(null)

// Reset password dialog
const showReset = ref(false)
const resetTarget = ref<UserListItem | null>(null)
const resetForm = ref({ newPassword: '' })
const resetError = ref('')
const resetLoading = ref(false)

// Change role dialog
const showRoleChange = ref(false)
const roleTarget = ref<UserListItem | null>(null)
const roleChangeForm = ref({ orgRoleCodes: [] as string[] })
const roleChangeError = ref('')
const roleChangeLoading = ref(false)

// Permission overrides dialog
const showPermDialog = ref(false)
const permTarget = ref<UserListItem | null>(null)
const permLoading = ref(false)
const permSaving = ref(false)
const permError = ref('')
const permMsg = ref('')
const permRolePerms = ref<string[]>([])
const permOverrides = ref<Record<string, 'GRANT' | 'DENY'>>({})
const permRoleCode = ref('')

// Dynamic roles from API
interface OrgRole { id: string; roleCode: string; roleName: string; description: string; isSystem: boolean }
const orgRoles = ref<OrgRole[]>([])
const orgRolesLoaded = ref(false)

const PROFESSIONAL_IDENTITY_OPTIONS = [
  { value: 'PRACTICING_LAWYER', label: '执业律师' },
  { value: 'INTERN_LAWYER', label: '实习律师' },
  { value: 'LAWYER_ASSISTANT', label: '律师助理' },
  { value: 'SUPPORT_STAFF', label: '其他辅助人员' },
] as const

const TEAM_RANK_OPTIONS = [
  { value: 'PARTNER', label: '团队合伙人' },
  { value: 'MEMBER', label: '团队普通成员' },
] as const

const EMPLOYMENT_TYPE_OPTIONS = [
  { value: 'INTERNAL', label: '所内成员' },
] as const

const PROFILE_STATUS_OPTIONS = [
  { value: 'ACTIVE', label: '正常' },
  { value: 'DISABLED', label: '禁用' },
  { value: 'LEFT', label: '离职' },
] as const

const CAPABILITY_TAG_OPTIONS = [
  { value: 'INVESTIGATION_SUPPORT', label: '调查支持', desc: '调查取证、现场核查、报告提交' },
  { value: 'FINANCIAL_PROCESSING', label: '财务处理', desc: '案款登记、对账、台账协同' },
  { value: 'DOCUMENT_SUPPORT', label: '文书支持', desc: '草稿整理、模板套用、送审协同' },
  { value: 'ARCHIVE_SUPPORT', label: '归档支持', desc: '卷宗整理、归档出入库' },
  { value: 'CLIENT_COMMUNICATION', label: '客户沟通', desc: '通知发送、沟通留痕' },
  { value: 'RISK_SUPPORT', label: '风险支持', desc: '风险问题登记、风险事项跟踪' },
] as const

const MEMBER_EXPORT_HEADERS = [
  '姓名',
  '登录名',
  '密码',
  '手机号',
  '邮箱',
  '系统权限组',
  '业务身份',
  '团队层级',
  '团队负责人',
  '成员状态',
  '能力标签',
  '额外授予权限',
  '移除权限',
] as const

const professionalIdentityLabels: Record<string, string> = Object.fromEntries(
  PROFESSIONAL_IDENTITY_OPTIONS.map((item) => [item.value, item.label])
)
const teamRankLabels: Record<string, string> = Object.fromEntries(
  TEAM_RANK_OPTIONS.map((item) => [item.value, item.label])
)
const employmentTypeLabels: Record<string, string> = Object.fromEntries(
  EMPLOYMENT_TYPE_OPTIONS.map((item) => [item.value, item.label])
)
const profileStatusLabels: Record<string, string> = Object.fromEntries(
  PROFILE_STATUS_OPTIONS.map((item) => [item.value, item.label])
)
const capabilityTagLabels: Record<string, string> = Object.fromEntries(
  CAPABILITY_TAG_OPTIONS.map((item) => [item.value, item.label])
)

const caseRoleLabels: Record<string, string> = {
  owner: '负责人',
  lead: '主办律师',
  manager: '负责人',
  executor: '协作成员',
  participant: '协作成员',
  member: '协作成员',
  support: '协作成员',
  assistant: '协作成员',
  paralegal: '协作成员',
  readonly: '协作成员',
}

const caseParticipationStatusLabels: Record<string, string> = {
  ACTIVE: '正常',
  DISABLED: '已禁用',
  ARCHIVED: '已归档',
  CLOSED: '已关闭',
}

type UserProfileFormState = TenantUserProfileV2Payload & { capabilityTags: string[] }
type UserBasicInfoFormState = {
  displayName: string
  loginName: string
  mobile: string
  email: string
}

type UserHandoverFormState = {
  targetUserId: string
  transferCaseAssignments: boolean
  transferPendingTasks: boolean
  transferPendingApprovals: boolean
  copyRoleCodes: boolean
  copyPermissionOverrides: boolean
  copyCapabilityTags: boolean
  copyProfile: boolean
}

const showProfileDialog = ref(false)
const profileTarget = ref<UserListItem | null>(null)
const profileForm = ref<UserProfileFormState>(createDefaultProfileForm())
const profileLoading = ref(false)
const profileSaving = ref(false)
const profileError = ref('')
const profileMsg = ref('')
const userProfileMap = ref<Record<string, TenantUserProfileV2Data>>({})

const teamOverview = computed(() => {
  const resolvedProfiles = users.value.map((user) => resolveMemberProfile(user))
  return {
    totalTeams: 1,
    totalMembers: users.value.length,
    totalLeads: resolvedProfiles.filter((profile) => profile.isTeamLead).length,
    totalPartners: resolvedProfiles.filter((profile) => profile.teamRank === 'PARTNER').length,
    practicingLawyers: resolvedProfiles.filter((profile) => profile.professionalIdentity === 'PRACTICING_LAWYER').length,
  }
})

const handoverTargetOptions = computed(() =>
  users.value.filter((user) => user.userId !== handoverSource.value?.userId && user.status === 'ACTIVE')
)

const visibleHandoverReferences = computed(() =>
  (handoverPrecheck.value?.deletePrecheck?.references || []).filter((item) => item.count > 0)
)

const visibleDeleteReferences = computed(() =>
  (deletePrecheck.value?.references || []).filter((item) => item.count > 0)
)

function createDefaultProfileForm(): UserProfileFormState {
  return {
    professionalIdentity: 'PRACTICING_LAWYER',
    teamRank: 'MEMBER',
    isTeamLead: false,
    employmentType: 'INTERNAL',
    status: 'ACTIVE',
    capabilityTags: [],
  }
}

function createBasicInfoForm(): UserBasicInfoFormState {
  return {
    displayName: '',
    loginName: '',
    mobile: '',
    email: '',
  }
}

function createHandoverForm(): UserHandoverFormState {
  return {
    targetUserId: '',
    transferCaseAssignments: true,
    transferPendingTasks: true,
    transferPendingApprovals: true,
    copyRoleCodes: true,
    copyPermissionOverrides: true,
    copyCapabilityTags: true,
    copyProfile: true,
  }
}

function closeDeleteDialog() {
  showDeleteDialog.value = false
  deleteTarget.value = null
  deletePrecheck.value = null
  deleteLoading.value = false
  deleteExecuting.value = false
  deleteError.value = ''
  deleteResult.value = null
}

function createUserDraft() {
  return {
    displayName: '',
    loginName: '',
    password: '',
    mobile: '',
    email: '',
    orgRoleCode: 'TENANT_EXEC_LAWYER',
    ...createDefaultProfileForm(),
  }
}

async function loadOrgRoles() {
  if (orgRolesLoaded.value) return
  try {
    const res = await fetch('/api/tenant/roles/full', { headers: { 'Authorization': `Bearer ${auth.token}` } })
    if (res.ok) {
      const j = await res.json()
      orgRoles.value = (j.data || []).map((r: any) => ({ id: r.id, roleCode: r.roleCode, roleName: r.roleName, description: r.description || '', isSystem: !!r.isSystem }))
    }
  } catch {}
  if (!orgRoles.value.length) {
    // Fallback hardcoded
    orgRoles.value = [
      { id: '', roleCode: 'team_lead', roleName: '团队主管', description: '全局管理，审批权限', isSystem: true },
      { id: '', roleCode: 'lead_lawyer', roleName: '主办律师', description: '案件全权管理，任务分配', isSystem: true },
      { id: '', roleCode: 'associate_lawyer', roleName: '执行律师', description: '调查取证，执行任务', isSystem: true },
      { id: '', roleCode: 'paralegal', roleName: '律师助理', description: '文书起草，信息录入', isSystem: true },
      { id: '', roleCode: 'finance_officer', roleName: '财务专员', description: '案款登记与分配', isSystem: true },
      { id: '', roleCode: 'client_viewer', roleName: '客户查看', description: '只读查看项目进展', isSystem: true },
    ]
  }
  orgRolesLoaded.value = true
}

const PERM_GROUPS = [
  { label: '项目管理', icon: '📋', perms: [
    { code: 'case.view.all', label: '查看全部项目' }, { code: 'case.view.own', label: '查看参与项目' },
    { code: 'case.detail.view', label: '查看项目作战中心' }, { code: 'case.create', label: '创建项目' },
    { code: 'case.import', label: '批量导入项目' },
    { code: 'case.edit', label: '编辑项目信息' }, { code: 'case.intake.approve', label: '收案审核' },
    { code: 'case.close', label: '结案' }, { code: 'case.archive', label: '归档' },
    { code: 'case.member.manage', label: '管理项目成员' },
  ]},
  { label: '线索管理', icon: '🔍', perms: [
    { code: 'clue.view', label: '查看线索' }, { code: 'clue.create', label: '创建线索' },
    { code: 'clue.update', label: '修改线索' }, { code: 'clue.verify', label: '标记已核实' },
  ]},
  { label: '任务管理', icon: '✅', perms: [
    { code: 'task.view.all', label: '查看全部任务' }, { code: 'task.view.own', label: '查看自己任务' },
    { code: 'task.create', label: '创建任务' }, { code: 'task.assign', label: '分配任务' },
    { code: 'task.complete', label: '完成任务' },
  ]},
  { label: '案款管理', icon: '💰', perms: [
    { code: 'fund.summary.view', label: '案款汇总' }, { code: 'fund.transaction.view', label: '到账明细' },
    { code: 'fund.transaction.create', label: '登记到账' }, { code: 'fund.allocation.propose', label: '提出分配' },
    { code: 'fund.allocation.approve', label: '审批分配' }, { code: 'fund.allocation.execute', label: '执行分配' },
  ]},
  { label: '文书/证据', icon: '📁', perms: [
    { code: 'doc.view', label: '查看文书' }, { code: 'doc.create', label: '创建草稿' },
    { code: 'doc.edit', label: '编辑草稿' }, { code: 'doc.review', label: '审核文书' },
    { code: 'doc.finalize', label: '定稿' }, { code: 'doc.delete', label: '删除草稿' },
    { code: 'evidence.view', label: '查看证据' }, { code: 'evidence.register', label: '登记证据' },
    { code: 'evidence.download', label: '下载原件' }, { code: 'evidence.certify', label: '保全认证' },
    { code: 'evidence.delete', label: '删除证据' },
  ]},
  { label: '办案方法库', icon: '📚', perms: [
    { code: 'case_method:view', label: '查看办案方法库' },
    { code: 'case_method:extract', label: '提炼办案方法' },
    { code: 'case_method:review', label: '审核办案方法' },
    { code: 'case_method:publish', label: '发布办案方法' },
    { code: 'case_method:govern', label: '治理办案方法' },
    { code: 'case_method:adopt', label: '采纳办案方法' },
  ]},
  { label: '数据敏感度 / 系统', icon: '🛡', perms: [
    { code: 'data.sensitive.view', label: '查看机密信息' }, { code: 'data.restricted.view', label: '查看受限信息' },
    { code: 'timeline.sensitive', label: '敏感事件' },
    { code: 'user.view', label: '查看用户' }, { code: 'user.create', label: '创建用户' },
    { code: 'user.update', label: '修改用户' }, { code: 'role.manage', label: '管理角色' },
    { code: 'audit.view', label: '审计日志' },
  ]},
]

const memberImportPermissionOptions = computed(() =>
  PERM_GROUPS.flatMap((group) =>
    group.perms.map((perm) => ({ code: perm.code, label: perm.label, group: group.label }))
  )
)

const memberPermissionLabelMap = computed<Record<string, string>>(() => Object.fromEntries(
  memberImportPermissionOptions.value.map((item) => [item.code, item.label])
))

function permState(code: string): 'inherited' | 'grant' | 'deny' {
  if (permOverrides.value[code] === 'GRANT') return 'grant'
  if (permOverrides.value[code] === 'DENY') return 'deny'
  return 'inherited'
}

function permEffective(code: string): boolean {
  const st = permState(code)
  if (st === 'grant') return true
  if (st === 'deny') return false
  return permRolePerms.value.includes(code)
}

function cyclePerm(code: string) {
  const hasRole = permRolePerms.value.includes(code)
  const current = permOverrides.value[code]
  if (!current) {
    // inherited → if role has it, next = DENY; if not, next = GRANT
    permOverrides.value[code] = hasRole ? 'DENY' : 'GRANT'
  } else if (current === 'GRANT') {
    // grant → deny (or clear if role doesn't have it)
    if (hasRole) { delete permOverrides.value[code] } else { permOverrides.value[code] = 'DENY' }
  } else {
    // deny → clear (or grant if role has it)
    if (hasRole) { permOverrides.value[code] = 'GRANT' } else { delete permOverrides.value[code] }
  }
}

async function openPermDialog(user: UserListItem) {
  permTarget.value = user
  permError.value = ''; permMsg.value = ''
  permOverrides.value = {}
  permRolePerms.value = []
  showPermDialog.value = true
  permLoading.value = true
  try {
    const res = await fetch(`/api/tenant/users/${encodeURIComponent(user.userId)}/permission-overrides`, {
      headers: { 'Authorization': `Bearer ${auth.token}` },
    })
    if (!res.ok) throw new Error('加载失败')
    const data = (await res.json()).data
    permRoleCode.value = data.roleCode
    permRolePerms.value = data.rolePermissions || []
    const map: Record<string, 'GRANT' | 'DENY'> = {}
    for (const o of data.overrides || []) { map[o.permission] = o.type }
    permOverrides.value = map
  } catch (e: any) { permError.value = e.message }
  finally { permLoading.value = false }
}

async function savePermOverrides() {
  permSaving.value = true; permError.value = ''; permMsg.value = ''
  const overrides = Object.entries(permOverrides.value).map(([permission, type]) => ({ permission, type }))
  try {
    const res = await fetch(`/api/tenant/users/${encodeURIComponent(permTarget.value!.userId)}/permission-overrides`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${auth.token}` },
      body: JSON.stringify({ overrides }),
    })
    if (!res.ok) throw new Error('保存失败')
    permMsg.value = '✅ 权限已保存'
    setTimeout(() => { permMsg.value = '' }, 3000)
  } catch (e: any) { permError.value = e.message }
  finally { permSaving.value = false }
}

function resetPermOverrides() {
  permOverrides.value = {}
}

const overrideCount = computed(() => Object.keys(permOverrides.value).length)

const roleLabels = computed<Record<string, string>>(() => {
  const base: Record<string, string> = {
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
    case_operator: '律师', CASE_OPERATOR: '律师', lawyer: '律师', case_manager: '律师',
    LAWYER: '律师', SENIOR_LAWYER: '律师',
    paralegal: '律师助理', PARALEGAL: '律师助理',
    assistant: '辅助人员', restricted_viewer: '辅助人员',
    finance_officer: '财务专员', FINANCE_OFFICER: '财务专员',
    client_viewer: '客户', CLIENT_VIEWER: '客户',
  }
  // Merge dynamic roles
  for (const r of orgRoles.value) {
    base[r.roleCode] = r.roleName
    base[r.roleCode.toUpperCase()] = r.roleName
  }
  return base
})
const statusLabels: Record<string, string> = { ACTIVE: '正常', DISABLED: '已禁用', LEFT: '离职' }

// Role tag colors
function roleTagClass(code: string): string {
  if (['TENANT_TEAM_LEAD', 'team_lead', 'TEAM_LEAD', 'team_admin', 'TEAM_ADMIN', 'tenant_team_admin', 'TENANT_TEAM_ADMIN', 'admin', 'ADMIN', 'org_admin', 'ORG_ADMIN'].includes(code)) return 'role-admin'
  if (['TENANT_EXEC_LAWYER', 'lead_lawyer', 'LEAD_LAWYER'].includes(code)) return 'role-lead'
  if (['associate_lawyer', 'ASSOCIATE_LAWYER', 'lawyer', 'case_manager', 'case_operator', 'SENIOR_LAWYER'].includes(code)) return 'role-lawyer'
  if (['TENANT_LAWYER_ASSISTANT', 'paralegal', 'PARALEGAL', 'assistant', 'restricted_viewer'].includes(code)) return 'role-assistant'
  if (['TENANT_FINANCE_SPECIALIST', 'finance_officer', 'FINANCE_OFFICER'].includes(code)) return 'role-finance'
  if (['TENANT_INVESTIGATOR', 'investigator', 'INVESTIGATOR'].includes(code)) return 'role-lawyer'
  if (['client_viewer', 'CLIENT_VIEWER'].includes(code)) return 'role-client'
  return ''
}

function roleBadgeKindClass(kind: 'identity' | 'governance' | 'capability'): string {
  if (kind === 'identity') return 'role-v2-identity'
  if (kind === 'governance') return 'role-v2-governance'
  return 'role-v2-capability'
}

function normalizeRoleCode(value: string): string {
  const raw = (value || '').trim()
  if (!raw) return ''
  if (['TEAM_ADMIN', 'TENANT_TEAM_LEAD', 'TENANT_EXEC_LAWYER', 'TENANT_LAWYER_ASSISTANT', 'TENANT_FINANCE_SPECIALIST', 'TENANT_INVESTIGATOR'].includes(raw)) return raw
  const upper = raw.toUpperCase()
  if (['TEAM_ADMIN', 'team_admin'].includes(raw) || ['TEAM_ADMIN', 'TENANT_TEAM_ADMIN', 'ADMIN', 'ORG_ADMIN'].includes(upper)) return 'TEAM_ADMIN'
  if (['TEAM_LEAD', 'ADMIN', 'OWNER', 'team_lead'].includes(raw) || upper === 'TEAM_LEAD') return 'TENANT_TEAM_LEAD'
  if (['LEAD_LAWYER', 'lead_lawyer', 'ASSOCIATE_LAWYER', 'associate_lawyer', 'LAWYER', 'SENIOR_LAWYER', 'CASE_MANAGER', 'CASE_OPERATOR', 'lawyer', 'case_operator', 'case_manager'].includes(raw)) return 'TENANT_EXEC_LAWYER'
  if (['PARALEGAL', 'paralegal', 'ASSISTANT', 'assistant', 'RESTRICTED_VIEWER', 'restricted_viewer'].includes(raw)) return 'TENANT_LAWYER_ASSISTANT'
  if (['FINANCE_OFFICER', 'finance_officer'].includes(raw) || upper === 'FINANCE_OFFICER') return 'TENANT_FINANCE_SPECIALIST'
  if (['INVESTIGATOR', 'investigator'].includes(raw) || upper === 'INVESTIGATOR') return 'TENANT_INVESTIGATOR'
  return raw
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function formatActorLabel(name: string | null | undefined, userId: string | null | undefined): string {
  const normalizedName = String(name || '').trim()
  const normalizedUserId = String(userId || '').trim()
  if (normalizedName && normalizedUserId && normalizedName !== normalizedUserId) return `${normalizedName} · ${normalizedUserId}`
  if (normalizedName) return normalizedName
  if (normalizedUserId) return normalizedUserId
  return '—'
}

function formatTeamAuditMemberList(members: Array<{ displayName?: string | null; userId?: string | null }> | null | undefined): string {
  const names = (members || [])
    .map((member) => String(member?.displayName || member?.userId || '').trim())
    .filter(Boolean)
  if (!names.length) return '—'
  if (names.length <= 3) return names.join('、')
  return `${names.slice(0, 3).join('、')} 等${names.length}人`
}

function validateOptionalContactFields(mobile: string, email: string): string {
  const normalizedMobile = String(mobile || '').trim()
  const normalizedEmail = String(email || '').trim().toLowerCase()
  if (normalizedMobile && !/^[0-9+()\-\s]{6,24}$/.test(normalizedMobile)) {
    return '手机号格式无效'
  }
  if (normalizedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return '邮箱格式无效'
  }
  return ''
}

function toUserMessage(e: unknown, fallback: string): string {
  const msg = (e as any)?.response?.data?.message || ''
  if (!msg) return fallback
  if (msg.includes('No endpoint found')) return '服务接口未就绪，请稍后重试或联系管理员'
  if (msg.includes('Invalid roleCode')) return '角色值无效，请重新选择角色后重试'
  if (msg.includes('角色模型V2未就绪')) return '角色模型 V2 数据表尚未完成迁移，请先执行 V119-V123'
  if (msg.includes('成员档案必填')) return '新建成员时必须同时填写成员档案'
  if (msg.includes('仅支持所内成员')) return '内部成员只能选择“所内成员”，外部协作请走外部协作通道'
  if (msg.includes('SINGLE_TEAM_ONLY') || msg.includes('不支持新建团队')) return '当前系统采用单团队模型，不支持新建团队'
  if (msg.includes('teamName is required')) return '请填写团队名称'
  if (msg.includes('teamCode is invalid')) return '团队编码仅支持字母、数字和下划线'
  if (msg.includes('teamCode already exists')) return '团队编码已存在，请更换后重试'
  if (msg.includes('users not found')) return '所选团队成员不存在，请刷新页面后重试'
  if (msg.includes('members must be an array')) return '团队成员数据格式错误'
  return msg
}

async function loadUsers() {
  loading.value = true; error.value = ''
  try {
    await loadOrgRoles()
    const page = await userApi.listUsers({ pageSize: 50 })
    users.value = page.items
    await Promise.all([
      loadCaseParticipationSummaries(page.items),
      loadV2RoleBadges(page.items),
    ])
  } catch (e: unknown) {
    error.value = toUserMessage(e, '加载失败')
  } finally { loading.value = false }
}

function formatCaseRoleLabel(value: string | null | undefined): string {
  const normalized = String(value || '').trim().toLowerCase()
  if (!normalized) return '未标注职责'
  return caseRoleLabels[normalized] || String(value || '').trim()
}

function formatCaseParticipationStage(value: string | null | undefined): string {
  const resolved = resolveBusinessStageCodeForDetail({ stageCode: value || undefined })
  return getMainStatusLabel(resolved) || String(value || '').trim() || '未标注阶段'
}

function formatCaseParticipationStatus(value: string | null | undefined): string {
  const normalized = String(value || '').trim().toUpperCase()
  if (!normalized) return '未标注状态'
  return caseParticipationStatusLabels[normalized] || String(value || '').trim()
}

function formatProfileSummary(profile: TenantUserProfileV2Data['profile'] | null | undefined): string {
  if (!profile) return '未建立成员档案'
  const parts = [
    professionalIdentityLabels[profile.professionalIdentity] || profile.professionalIdentity,
    profile.isTeamLead
      ? '团队负责人'
      : (teamRankLabels[profile.teamRank] || profile.teamRank),
    employmentTypeLabels[profile.employmentType] || profile.employmentType,
    profileStatusLabels[profile.status] || profile.status,
  ].filter(Boolean)
  return parts.join(' · ')
}

function caseParticipationSummaryText(userId: string): string {
  const summary = caseParticipationSummaryMap.value[userId]
  if (!summary || summary === '—') return '暂无参与案件'
  return summary
}

async function loadCaseParticipationSummaries(items: UserListItem[]) {
  const entries = await Promise.all(items.map(async (u) => {
    try {
      const data = await userApi.getUserCaseRoleSummary(u.userId)
      if (!data.totalCases) return [u.userId, '暂无参与案件'] as const
      const top = (data.roles || [])
        .slice(0, 2)
        .map((role) => `${formatCaseRoleLabel(role.caseRole)} ${role.caseCount}案`)
        .join(' · ')
      const extra = (data.roles || []).length > 2 ? ' · …' : ''
      return [u.userId, `共${data.totalCases}案${top ? ` · ${top}` : ''}${extra}`] as const
    } catch {
      return [u.userId, '—'] as const
    }
  }))
  caseParticipationSummaryMap.value = Object.fromEntries(entries)
}

async function openCaseParticipationDialog(user: UserListItem) {
  caseParticipationTarget.value = user
  caseParticipationDetail.value = null
  caseParticipationError.value = ''
  showCaseParticipationDialog.value = true
  caseParticipationLoading.value = true
  try {
    caseParticipationDetail.value = await userApi.getUserCaseParticipationDetails(user.userId)
  } catch (e: unknown) {
    caseParticipationError.value = toUserMessage(e, '加载案件参与明细失败')
  } finally {
    caseParticipationLoading.value = false
  }
}

function openCaseParticipationCase(caseId: string) {
  showCaseParticipationDialog.value = false
  void router.push({
    path: `/app/cases/${encodeURIComponent(caseId)}/detail`,
    query: { tab: 'workbench' },
  })
}

async function loadV2RoleBadges(items: UserListItem[]) {
  const entries = await Promise.all(items.map(async (u) => {
    try {
      const data = await userApi.getUserProfileV2(u.userId)
      const resolvedProfile = data.profile || resolveMemberProfile(u)
      const badges: Array<{ text: string; kind: 'identity' | 'governance' | 'capability' }> = [
        {
          text: professionalIdentityLabels[resolvedProfile.professionalIdentity] || resolvedProfile.professionalIdentity,
          kind: 'identity',
        },
      ]
      if (resolvedProfile.isTeamLead) {
        badges.push({ text: '团队负责人', kind: 'governance' })
      } else if (resolvedProfile.teamRank === 'PARTNER') {
        badges.push({ text: teamRankLabels[resolvedProfile.teamRank] || resolvedProfile.teamRank, kind: 'governance' })
      }
      for (const tag of (data.capabilityTags || []).slice(0, 2)) {
        badges.push({ text: capabilityTagLabels[tag] || tag, kind: 'capability' })
      }
      if ((data.capabilityTags || []).length > 2) {
        badges.push({ text: `+${data.capabilityTags.length - 2}`, kind: 'capability' })
      }
      return { userId: u.userId, data, badges } as const
    } catch {
      return { userId: u.userId, data: null, badges: null } as const
    }
  }))
  userProfileMap.value = Object.fromEntries(
    entries
      .filter((entry) => !!entry.data)
      .map((entry) => [entry.userId, entry.data as TenantUserProfileV2Data])
  )
  v2RoleBadgeMap.value = Object.fromEntries(
    entries
      .filter((entry) => Array.isArray(entry.badges))
      .map((entry) => [entry.userId, entry.badges])
  ) as Record<string, Array<{ text: string; kind: 'identity' | 'governance' | 'capability' }>>
}

async function handleCreate() {
  const f = createForm.value
  if (!f.displayName.trim() || !f.loginName.trim() || !f.password.trim()) {
    createError.value = '请填写完整信息'; return
  }
  const contactError = validateOptionalContactFields(f.mobile, f.email)
  if (contactError) {
    createError.value = contactError
    return
  }
  createLoading.value = true; createError.value = ''
  try {
    await userApi.createUser({
      displayName: f.displayName.trim(),
      loginName: f.loginName.trim(),
      password: f.password.trim(),
      mobile: f.mobile.trim() || undefined,
      email: f.email.trim().toLowerCase() || undefined,
      orgRoleCode: normalizeRoleCode(f.orgRoleCode),
      professionalIdentity: f.professionalIdentity,
      teamRank: f.teamRank,
      isTeamLead: f.isTeamLead,
      employmentType: f.employmentType,
      status: f.status,
      capabilityTags: f.capabilityTags,
    })
    showCreate.value = false
    createForm.value = createUserDraft()
    await loadUsers()
    notice.value = '用户创建成功'
  } catch (e: unknown) {
    createError.value = toUserMessage(e, '创建失败')
  } finally { createLoading.value = false }
}

function openBasicInfoDialog(user: UserListItem) {
  basicInfoTarget.value = user
  basicInfoError.value = ''
  basicInfoForm.value = {
    displayName: user.displayName || '',
    loginName: user.loginName || '',
    mobile: user.mobile || '',
    email: user.email || '',
  }
  showBasicInfoDialog.value = true
}

async function handleSaveBasicInfo() {
  const target = basicInfoTarget.value
  if (!target) return
  if (!basicInfoForm.value.displayName.trim() || !basicInfoForm.value.loginName.trim()) {
    basicInfoError.value = '姓名、登录名不能为空'
    return
  }
  const contactError = validateOptionalContactFields(basicInfoForm.value.mobile, basicInfoForm.value.email)
  if (contactError) {
    basicInfoError.value = contactError
    return
  }
  basicInfoSaving.value = true
  basicInfoError.value = ''
  try {
    await userApi.updateUserBasicInfo(target.userId, {
      displayName: basicInfoForm.value.displayName.trim(),
      loginName: basicInfoForm.value.loginName.trim(),
      mobile: basicInfoForm.value.mobile.trim() || undefined,
      email: basicInfoForm.value.email.trim().toLowerCase() || undefined,
    })
    showBasicInfoDialog.value = false
    await loadUsers()
    notice.value = '成员基本信息已更新'
  } catch (e: unknown) {
    basicInfoError.value = toUserMessage(e, '保存基本信息失败')
  } finally {
    basicInfoSaving.value = false
  }
}

function closeHandoverDialog() {
  showHandoverDialog.value = false
  handoverSource.value = null
  handoverPrecheck.value = null
  handoverForm.value = createHandoverForm()
  handoverLoading.value = false
  handoverExecuting.value = false
  handoverError.value = ''
  handoverResult.value = null
}

async function openDeleteDialog(user: UserListItem) {
  deleteTarget.value = user
  deletePrecheck.value = null
  deleteLoading.value = true
  deleteExecuting.value = false
  deleteError.value = ''
  deleteResult.value = null
  showDeleteDialog.value = true
  try {
    deletePrecheck.value = await userApi.getUserDeletePrecheck(user.userId)
  } catch (e: unknown) {
    deleteError.value = toUserMessage(e, '加载删除预检查失败')
  } finally {
    deleteLoading.value = false
  }
}

async function openHandoverDialog(user: UserListItem) {
  handoverSource.value = user
  handoverPrecheck.value = null
  handoverForm.value = createHandoverForm()
  handoverLoading.value = true
  handoverError.value = ''
  handoverResult.value = null
  showHandoverDialog.value = true
  try {
    handoverPrecheck.value = await userApi.getUserHandoverPrecheck(user.userId)
  } catch (e: unknown) {
    handoverError.value = toUserMessage(e, '加载离职交接预检查失败')
  } finally {
    handoverLoading.value = false
  }
}

async function handleExecuteHandover() {
  const source = handoverSource.value
  if (!source) return
  if (!handoverForm.value.targetUserId) {
    handoverError.value = '请选择交接接收人'
    return
  }
  if (!Object.values({
    transferCaseAssignments: handoverForm.value.transferCaseAssignments,
    transferPendingTasks: handoverForm.value.transferPendingTasks,
    transferPendingApprovals: handoverForm.value.transferPendingApprovals,
    copyRoleCodes: handoverForm.value.copyRoleCodes,
    copyPermissionOverrides: handoverForm.value.copyPermissionOverrides,
    copyCapabilityTags: handoverForm.value.copyCapabilityTags,
    copyProfile: handoverForm.value.copyProfile,
  }).some(Boolean)) {
    handoverError.value = '请至少选择一项交接内容'
    return
  }

  handoverExecuting.value = true
  handoverError.value = ''
  handoverResult.value = null
  try {
    handoverResult.value = await userApi.executeUserHandover(source.userId, {
      targetUserId: handoverForm.value.targetUserId,
      transferCaseAssignments: handoverForm.value.transferCaseAssignments,
      transferPendingTasks: handoverForm.value.transferPendingTasks,
      transferPendingApprovals: handoverForm.value.transferPendingApprovals,
      copyRoleCodes: handoverForm.value.copyRoleCodes,
      copyPermissionOverrides: handoverForm.value.copyPermissionOverrides,
      copyCapabilityTags: handoverForm.value.copyCapabilityTags,
      copyProfile: handoverForm.value.copyProfile,
    })
    handoverPrecheck.value = await userApi.getUserHandoverPrecheck(source.userId)
    await loadUsers()
    notice.value = handoverResult.value.message || '成员交接已完成'
  } catch (e: unknown) {
    handoverError.value = toUserMessage(e, '执行离职交接失败')
  } finally {
    handoverExecuting.value = false
  }
}

async function handleDeleteUser() {
  const target = deleteTarget.value
  if (!target) return
  if (!deletePrecheck.value?.allowDelete) {
    deleteError.value = '当前成员存在阻塞引用，请改走禁用或离职交接流程'
    return
  }
  deleteExecuting.value = true
  deleteError.value = ''
  deleteResult.value = null
  try {
    deleteResult.value = await userApi.deleteUser(target.userId)
    await loadUsers()
    notice.value = deleteResult.value.message || '成员已删除'
  } catch (e: unknown) {
    deleteError.value = toUserMessage(e, '删除成员失败')
  } finally {
    deleteExecuting.value = false
  }
}

function handleUsersImported(result: UserImportResult) {
  notice.value = `成员导入完成：成功 ${result.successCount} 条，失败 ${result.failureCount} 条`
  if (!result.failureCount) {
    showImport.value = false
  }
  void loadUsers()
}

function resolveExportProfile(item: UserExportItem): UserProfileFormState {
  if (item.professionalIdentity) {
    return {
      professionalIdentity: (item.professionalIdentity as UserProfileFormState['professionalIdentity']) || 'PRACTICING_LAWYER',
      teamRank: (item.teamRank as UserProfileFormState['teamRank']) || 'MEMBER',
      isTeamLead: !!item.isTeamLead,
      employmentType: (item.employmentType as UserProfileFormState['employmentType']) || 'INTERNAL',
      status: (item.status as UserProfileFormState['status']) || 'ACTIVE',
      capabilityTags: [...new Set((item.capabilityTags || []).filter(Boolean))],
    }
  }
  const suggested = suggestProfileFromRoleCodes(item.roleCodes || [item.roleCode || ''], item.status || 'ACTIVE')
  suggested.capabilityTags = [...new Set((item.capabilityTags || suggested.capabilityTags || []).filter(Boolean))]
  return suggested
}

function formatExportRoleCodes(roleCodes: string[]): string {
  return [...new Set((roleCodes || []).map((code) => normalizeRoleCode(code || '')).filter(Boolean))]
    .map((code) => roleLabels.value[code] ?? code)
    .join('；')
}

function formatExportCapabilityTags(tags: string[]): string {
  return [...new Set((tags || []).filter(Boolean))]
    .map((tag) => capabilityTagLabels[tag] ?? tag)
    .join('；')
}

function formatExportPermissionOverrides(overrides: Array<{ permission: string; type: 'GRANT' | 'DENY' }>, type: 'GRANT' | 'DENY'): string {
  return (overrides || [])
    .filter((override) => override.type === type)
    .map((override) => memberPermissionLabelMap.value[override.permission] || override.permission)
    .join('；')
}

function buildMemberExportSheetRows(items: UserExportItem[]): string[][] {
  return items.map((item) => {
    const profile = resolveExportProfile(item)
    return [
      item.displayName || '',
      item.loginName || '',
      item.password || '',
      item.mobile || '',
      item.email || '',
      formatExportRoleCodes(item.orgRoleCodes || item.roleCodes || []),
      professionalIdentityLabels[profile.professionalIdentity] || profile.professionalIdentity || '',
      teamRankLabels[profile.teamRank || 'MEMBER'] || profile.teamRank || '',
      profile.isTeamLead ? '是' : '否',
      profileStatusLabels[profile.status || 'ACTIVE'] || profile.status || '',
      formatExportCapabilityTags(profile.capabilityTags || []),
      formatExportPermissionOverrides(item.permissionOverrides || [], 'GRANT'),
      formatExportPermissionOverrides(item.permissionOverrides || [], 'DENY'),
    ]
  })
}

async function handleExportMembers() {
  exporting.value = true
  error.value = ''
  try {
    const result = await userApi.exportUsers()
    const workbook = XLSX.utils.book_new()
    const worksheet = XLSX.utils.aoa_to_sheet([
      [...MEMBER_EXPORT_HEADERS],
      ...buildMemberExportSheetRows(result.items || []),
    ])
    worksheet['!cols'] = [
      { wch: 12 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
      { wch: 28 },
      { wch: 24 },
      { wch: 16 },
      { wch: 16 },
      { wch: 12 },
      { wch: 12 },
      { wch: 22 },
      { wch: 36 },
      { wch: 36 },
    ]
    XLSX.utils.book_append_sheet(workbook, worksheet, '成员导入模板')
    XLSX.writeFile(workbook, `成员治理成员导出_${Date.now()}.xlsx`)
    notice.value = `成员导出完成：共 ${result.totalCount} 条`
  } catch (e: unknown) {
    error.value = toUserMessage(e, '导出失败')
  } finally {
    exporting.value = false
  }
}

async function toggleStatus(user: UserListItem) {
  const newStatus = user.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'
  try {
    await userApi.updateUserStatus(user.userId, newStatus)
    await loadUsers()
    notice.value = '用户状态已更新'
  } catch (e: unknown) {
    error.value = toUserMessage(e, '操作失败')
  }
}

function openReset(user: UserListItem) {
  resetTarget.value = user
  resetForm.value = { newPassword: '' }
  resetError.value = ''
  showReset.value = true
}

function handoverRecommendedFromDelete() {
  const target = deleteTarget.value
  if (!target) return
  closeDeleteDialog()
  void openHandoverDialog(target)
}

async function handleReset() {
  if (!resetForm.value.newPassword.trim() || resetForm.value.newPassword.trim().length < 6) {
    resetError.value = '密码至少 6 位'; return
  }
  resetLoading.value = true; resetError.value = ''
  try {
    await userApi.resetPassword(resetTarget.value!.userId, resetForm.value.newPassword.trim())
    showReset.value = false
    notice.value = '密码重置成功'
  } catch (e: unknown) {
    resetError.value = toUserMessage(e, '重置失败')
  } finally { resetLoading.value = false }
}

function openRoleChange(user: UserListItem) {
  if (!canUpdate.value) return
  roleTarget.value = user
  const current = (user.orgRoleCodes || user.roleCodes || [user.orgRoleCode || user.roleCode])
    .map((c) => normalizeRoleCode(c || ''))
    .filter(Boolean)
  roleChangeForm.value = { orgRoleCodes: [...new Set(current)] }
  roleChangeError.value = ''
  showRoleChange.value = true
}

async function handleChangeRole() {
  const selectedCodes = [...new Set((roleChangeForm.value.orgRoleCodes || []).map((c) => normalizeRoleCode(c)).filter(Boolean))]
  if (!selectedCodes.length) {
    roleChangeError.value = '请至少选择一个组织角色'
    return
  }
  roleChangeLoading.value = true; roleChangeError.value = ''
  try {
    await userApi.updateUserRoles(roleTarget.value!.userId, selectedCodes)
    showRoleChange.value = false
    await loadUsers()
    notice.value = '组织角色修改成功'
  } catch (e: unknown) {
    roleChangeError.value = toUserMessage(e, '修改失败')
  } finally { roleChangeLoading.value = false }
}

function suggestProfileFromRoleCodes(rawCodes: string[], status = 'ACTIVE'): UserProfileFormState {
  const next = createDefaultProfileForm()
  const codes = (rawCodes || []).map((code) => String(code || '').trim().toUpperCase())

  if (codes.some((code) => ['TENANT_INVESTIGATOR', 'INVESTIGATOR'].includes(code))) {
    next.professionalIdentity = 'LAWYER_ASSISTANT'
    next.capabilityTags = ['INVESTIGATION_SUPPORT']
  } else if (codes.some((code) => ['TENANT_FINANCE_SPECIALIST', 'FINANCE_OFFICER'].includes(code))) {
    next.professionalIdentity = 'SUPPORT_STAFF'
    next.capabilityTags = ['FINANCIAL_PROCESSING']
  } else if (codes.some((code) => ['TENANT_LAWYER_ASSISTANT', 'PARALEGAL', 'ASSISTANT', 'RESTRICTED_VIEWER'].includes(code))) {
    next.professionalIdentity = 'LAWYER_ASSISTANT'
    next.capabilityTags = ['DOCUMENT_SUPPORT']
  } else if (codes.some((code) => ['CLIENT_VIEWER'].includes(code))) {
    next.professionalIdentity = 'SUPPORT_STAFF'
  }

  if (codes.some((code) => ['TENANT_TEAM_LEAD', 'TEAM_LEAD'].includes(code))) {
    next.isTeamLead = true
  }

  next.status = status === 'DISABLED' ? 'DISABLED' : 'ACTIVE'

  return next
}

function suggestProfileFromLegacyRoles(user: UserListItem | null): UserProfileFormState {
  return suggestProfileFromRoleCodes(user ? displayRoleCodes(user) : [], user?.status || 'ACTIVE')
}

function resolveMemberProfile(user: UserListItem | null): UserProfileFormState {
  const profile = user ? userProfileMap.value[user.userId]?.profile : null
  if (profile) {
    return {
      professionalIdentity: (profile.professionalIdentity as UserProfileFormState['professionalIdentity']) || 'PRACTICING_LAWYER',
      teamRank: (profile.teamRank as UserProfileFormState['teamRank']) || 'MEMBER',
      isTeamLead: !!profile.isTeamLead,
      employmentType: 'INTERNAL',
      status: (profile.status as UserProfileFormState['status']) || 'ACTIVE',
      capabilityTags: [...new Set((user ? userProfileMap.value[user.userId]?.capabilityTags : []) || [])],
    }
  }
  return suggestProfileFromLegacyRoles(user)
}

function hydrateProfileForm(data: TenantUserProfileV2Data | null, user: UserListItem | null) {
  if (!data?.profile) {
    profileForm.value = suggestProfileFromLegacyRoles(user)
    return
  }

  profileForm.value = {
    professionalIdentity: (data.profile.professionalIdentity as UserProfileFormState['professionalIdentity']) || 'PRACTICING_LAWYER',
    teamRank: (data.profile.teamRank as UserProfileFormState['teamRank']) || 'MEMBER',
    isTeamLead: !!data.profile.isTeamLead,
    employmentType: (data.profile.employmentType as UserProfileFormState['employmentType']) || 'INTERNAL',
    status: (data.profile.status as UserProfileFormState['status']) || 'ACTIVE',
    capabilityTags: [...new Set((data.capabilityTags || []).filter(Boolean))],
  }
}

async function openProfileDialog(user: UserListItem) {
  profileTarget.value = user
  profileError.value = ''
  profileMsg.value = ''
  profileForm.value = suggestProfileFromLegacyRoles(user)
  showProfileDialog.value = true
  profileLoading.value = true
  try {
    const data = await userApi.getUserProfileV2(user.userId)
    hydrateProfileForm(data, user)
    if (!data.profile) {
      profileMsg.value = '请确认并保存成员档案，确保成员业务身份与治理身份完整生效。'
    }
  } catch (e: unknown) {
    profileError.value = toUserMessage(e, '加载身份档案失败')
  } finally {
    profileLoading.value = false
  }
}

function isCapabilitySelected(code: string): boolean {
  return profileForm.value.capabilityTags.includes(code)
}

function toggleCapabilitySelection(code: string) {
  const selected = new Set(profileForm.value.capabilityTags)
  if (selected.has(code)) selected.delete(code)
  else selected.add(code)
  profileForm.value.capabilityTags = Array.from(selected)
}

function syncCreateProfileSuggestion() {
  const suggested = suggestProfileFromRoleCodes([createForm.value.orgRoleCode], createForm.value.status)
  createForm.value = {
    ...createForm.value,
    professionalIdentity: suggested.professionalIdentity,
    teamRank: suggested.teamRank,
    isTeamLead: suggested.isTeamLead,
    employmentType: suggested.employmentType,
    capabilityTags: [...suggested.capabilityTags],
  }
}

function isCreateCapabilitySelected(code: string): boolean {
  return createForm.value.capabilityTags.includes(code)
}

function toggleCreateCapabilitySelection(code: string) {
  const selected = new Set(createForm.value.capabilityTags)
  if (selected.has(code)) selected.delete(code)
  else selected.add(code)
  createForm.value.capabilityTags = Array.from(selected)
}

async function handleSaveProfile() {
  if (!profileTarget.value) return
  profileSaving.value = true
  profileError.value = ''
  profileMsg.value = ''
  try {
    await userApi.updateUserProfileV2(profileTarget.value.userId, {
      professionalIdentity: profileForm.value.professionalIdentity,
      teamRank: profileForm.value.teamRank,
      isTeamLead: profileForm.value.isTeamLead,
      employmentType: profileForm.value.employmentType,
      status: profileForm.value.status,
    })
    await userApi.updateUserCapabilityTagsV2(profileTarget.value.userId, profileForm.value.capabilityTags)
    const refreshed = await userApi.getUserProfileV2(profileTarget.value.userId)
    hydrateProfileForm(refreshed, profileTarget.value)
    await loadUsers()
    profileMsg.value = '身份档案已保存'
  } catch (e: unknown) {
    profileError.value = toUserMessage(e, '保存身份档案失败')
  } finally {
    profileSaving.value = false
  }
}

onMounted(() => { void loadUsers() })

function displayRoleCodes(user: UserListItem): string[] {
  const codes = user.orgRoleCodes || user.roleCodes || [user.orgRoleCode || user.roleCode]
  return [...new Set((codes || []).filter(Boolean))]
}

function isRoleSelected(code: string): boolean {
  return roleChangeForm.value.orgRoleCodes.includes(code)
}

function toggleRoleSelection(code: string) {
  const current = new Set(roleChangeForm.value.orgRoleCodes)
  if (current.has(code)) current.delete(code)
  else current.add(code)
  roleChangeForm.value.orgRoleCodes = Array.from(current)
}
</script>

<template>
  <div class="user-mgmt theme-ops-density">
    <header class="page-header">
      <div>
        <h1>成员治理</h1>
        <p class="page-desc">维护单团队成员账号、成员档案与系统权限；案件职责请在具体案件成员中分配。</p>
      </div>
      <div v-if="canCreate" class="page-header-actions">
        <button class="btn-secondary" :disabled="exporting || loading || !users.length" @click="handleExportMembers">
          {{ exporting ? '导出中…' : '导出成员' }}
        </button>
        <button class="btn-secondary" @click="showImport = true">批量导入</button>
        <button class="btn-primary" @click="showCreate = true">＋ 新建成员</button>
      </div>
    </header>

    <p v-if="error" class="err-msg">{{ error }}</p>
    <p v-if="notice" class="ok-msg">{{ notice }}</p>
    <p v-if="loading" class="loading-msg">加载中…</p>

    <div v-if="!loading" class="team-kpi-strip team-kpi-strip-inline">
      <article class="team-kpi-card">
        <span class="team-kpi-label">成员总数</span>
        <strong class="team-kpi-value">{{ teamOverview.totalMembers }}</strong>
      </article>
      <article class="team-kpi-card">
        <span class="team-kpi-label">团队负责人</span>
        <strong class="team-kpi-value">{{ teamOverview.totalLeads }}</strong>
      </article>
      <article class="team-kpi-card">
        <span class="team-kpi-label">团队合伙人</span>
        <strong class="team-kpi-value">{{ teamOverview.totalPartners }}</strong>
      </article>
      <article class="team-kpi-card">
        <span class="team-kpi-label">执业律师</span>
        <strong class="team-kpi-value">{{ teamOverview.practicingLawyers }}</strong>
      </article>
    </div>

    <table v-if="!loading && users.length" class="user-table">
      <thead>
        <tr>
          <th>姓名</th><th>登录名</th><th>角色</th><th>案件参与概览</th><th>状态</th><th>创建时间</th><th>最后登录</th><th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="u in users" :key="u.userId">
          <td class="user-name-cell">{{ u.displayName }}</td>
          <td class="login-cell">
            <div class="login-primary mono">{{ u.loginName || '—' }}</div>
            <div v-if="u.mobile || u.email" class="login-meta-list">
              <span v-if="u.mobile" class="login-meta">{{ u.mobile }}</span>
              <span v-if="u.email" class="login-meta">{{ u.email }}</span>
            </div>
            <span v-if="!u.loginName" class="tag-nologin">不可登录</span>
          </td>
          <td>
            <div class="role-stack" @click="canUpdate ? openProfileDialog(u) : undefined">
              <div class="role-tags-wrap">
                <span
                  v-for="badge in (v2RoleBadgeMap[u.userId] || [])"
                  :key="`${u.userId}-${badge.kind}-${badge.text}`"
                  :class="['role-tag', roleBadgeKindClass(badge.kind), canUpdate ? 'role-clickable' : '']"
                  :title="canUpdate ? '点击维护身份档案' : ''"
                >
                  {{ badge.text }}
                  <span v-if="canUpdate" class="role-edit-icon">✏️</span>
                </span>
                <template v-if="!v2RoleBadgeMap[u.userId]">
                  <span
                    v-for="code in displayRoleCodes(u)"
                    :key="`${u.userId}-${code}`"
                    :class="['role-tag', roleTagClass(code), canUpdate ? 'role-clickable' : '']"
                    :title="canUpdate ? '点击维护身份档案' : ''"
                  >
                    {{ roleLabels[code] ?? code }}
                    <span v-if="canUpdate" class="role-edit-icon">✏️</span>
                  </span>
                </template>
              </div>
              <p class="role-column-hint">成员档案</p>
            </div>
          </td>
          <td class="case-participation-cell">
            <button class="case-participation-trigger" @click="openCaseParticipationDialog(u)">
              <span class="case-participation-text">{{ caseParticipationSummaryText(u.userId) }}</span>
              <span class="case-participation-link">查看明细</span>
            </button>
          </td>
          <td>
            <span :class="['status-dot', u.status === 'ACTIVE' ? 'dot-active' : 'dot-disabled']"></span>
            {{ statusLabels[u.status] ?? u.status }}
          </td>
          <td class="mono dim">{{ u.createdAt ? new Date(u.createdAt).toLocaleDateString() : '—' }}</td>
          <td class="mono dim">{{ u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : '—' }}</td>
          <td class="actions">
            <button v-if="canUpdate" class="btn-sm" @click="openBasicInfoDialog(u)">基本信息</button>
            <button v-if="canUpdate" class="btn-sm btn-profile" @click="openProfileDialog(u)">身份档案</button>
            <button v-if="canUpdate" class="btn-sm" @click="openRoleChange(u)">系统权限组</button>
            <button v-if="canUpdate" class="btn-sm btn-handover" @click="openHandoverDialog(u)">离职交接</button>
            <button v-if="canUpdate" class="btn-sm btn-delete" @click="openDeleteDialog(u)">删除成员</button>
            <button v-if="canUpdate" class="btn-sm" @click="toggleStatus(u)">
              {{ u.status === 'ACTIVE' ? '禁用' : '启用' }}
            </button>
            <button v-if="canReset && u.loginName" class="btn-sm btn-reset" @click="openReset(u)">重置密码</button>
            <button v-if="canUpdate" class="btn-sm btn-perm" @click="openPermDialog(u)">🔑 权限</button>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="!loading && !users.length" class="empty-msg">暂无用户</p>

    <div v-if="showCaseParticipationDialog" class="dlg-overlay" @click.self="showCaseParticipationDialog = false">
      <div class="dlg-box case-participation-dlg">
        <div class="case-participation-header">
          <div>
            <h2>案件参与概览 — {{ caseParticipationTarget?.displayName }}</h2>
            <p class="case-participation-desc">只读展示该成员当前参与案件及承办关系；修改负责人、主办律师或协作成员请进入具体案件。</p>
          </div>
          <button class="btn-sm" @click="showCaseParticipationDialog = false">关闭</button>
        </div>
        <p v-if="caseParticipationError" class="err-msg">{{ caseParticipationError }}</p>
        <p v-else-if="caseParticipationLoading" class="loading-msg">加载中…</p>
        <template v-else>
          <div class="case-participation-summary-bar">
            <span class="summary-chip">共 {{ caseParticipationDetail?.totalCases || 0 }} 案</span>
          </div>
          <div v-if="caseParticipationDetail?.items?.length" class="case-participation-list">
            <article v-for="item in caseParticipationDetail.items" :key="`${item.caseId}-${item.caseRole || 'role'}`" class="case-participation-card">
              <div class="case-participation-card-head">
                <div>
                  <p class="case-participation-case-no">{{ item.caseNo || item.caseId }}</p>
                  <h3 class="case-participation-case-name">{{ item.caseName || '未命名案件' }}</h3>
                </div>
                <button class="btn-sm btn-profile" @click="openCaseParticipationCase(item.caseId)">查看案件</button>
              </div>
              <div class="summary-chips">
                <span class="summary-chip">{{ formatCaseRoleLabel(item.caseRole) }}</span>
                <span v-if="item.stageCode" class="summary-chip summary-chip-muted">阶段：{{ formatCaseParticipationStage(item.stageCode) }}</span>
                <span v-if="item.status" class="summary-chip summary-chip-muted">状态：{{ formatCaseParticipationStatus(item.status) }}</span>
              </div>
              <p class="case-participation-meta">最近更新：{{ formatDateTime(item.updatedAt) }}</p>
            </article>
          </div>
          <p v-else class="empty-msg case-participation-empty">当前暂无参与案件，案件承办关系请在具体案件中维护。</p>
        </template>
      </div>
    </div>

    <div v-if="showBasicInfoDialog" class="dlg-overlay" @click.self="showBasicInfoDialog = false">
      <div class="dlg-box basic-info-dlg">
        <div class="profile-dlg-header">
          <div>
            <h2>成员基本信息 — {{ basicInfoTarget?.displayName }}</h2>
            <p class="profile-dlg-desc">维护姓名、登录名、手机号和邮箱。用户名、手机号、邮箱都指向同一个账号密码。</p>
          </div>
          <button class="btn-sm" @click="showBasicInfoDialog = false">关闭</button>
        </div>

        <div class="profile-grid">
          <section class="profile-panel">
            <h3 class="profile-panel-title">登录与联系信息</h3>
            <label class="dlg-label">姓名</label>
            <input v-model="basicInfoForm.displayName" class="dlg-input" placeholder="请输入成员姓名" />
            <label class="dlg-label">登录名</label>
            <input v-model="basicInfoForm.loginName" class="dlg-input" placeholder="请输入用户名" />
            <label class="dlg-label">手机号</label>
            <input v-model="basicInfoForm.mobile" class="dlg-input" placeholder="选填，用于统一账号登录标识" />
            <label class="dlg-label">邮箱</label>
            <input v-model="basicInfoForm.email" class="dlg-input" placeholder="选填，用于统一账号登录标识" />
          </section>

          <section class="profile-panel">
            <h3 class="profile-panel-title">统一密码说明</h3>
            <div class="basic-info-note-list">
              <p class="basic-info-note">修改密码后，用户名、手机号、邮箱对应的密码会同步生效。</p>
              <p class="basic-info-note">手机号和邮箱是同一成员账号的登录标识，不会生成新的独立账号。</p>
              <p class="basic-info-note">登录名、手机号、邮箱会做重复校验，避免与其他成员的登录标识冲突。</p>
            </div>
          </section>
        </div>

        <p v-if="basicInfoError" class="err-msg">{{ basicInfoError }}</p>
        <div class="dlg-btns">
          <button class="btn-cancel" @click="showBasicInfoDialog = false">取消</button>
          <button class="btn-primary" :disabled="basicInfoSaving" @click="handleSaveBasicInfo">
            {{ basicInfoSaving ? '保存中…' : '保存基本信息' }}
          </button>
        </div>
      </div>
    </div>

    <div v-if="showHandoverDialog" class="dlg-overlay" @click.self="closeHandoverDialog()">
      <div class="dlg-box handover-dlg">
        <div class="profile-dlg-header">
          <div>
            <h2>离职交接 — {{ handoverSource?.displayName }}</h2>
            <p class="profile-dlg-desc">先完成活案职责、待办审批与治理配置交接，再执行禁用或离职标记。历史审批人、上传人和审计责任不会被改写。</p>
          </div>
          <button class="btn-sm" @click="closeHandoverDialog()">关闭</button>
        </div>

        <p v-if="handoverError" class="err-msg">{{ handoverError }}</p>
        <p v-else-if="handoverLoading" class="loading-msg">加载交接预检查中…</p>
        <template v-else-if="handoverPrecheck">
          <div class="handover-summary-grid">
            <article class="handover-stat-card">
              <span class="handover-stat-label">活案总数</span>
              <strong class="handover-stat-value">{{ handoverPrecheck.totalActiveCases }}</strong>
            </article>
            <article class="handover-stat-card">
              <span class="handover-stat-label">待办任务</span>
              <strong class="handover-stat-value">{{ handoverPrecheck.pendingTasks }}</strong>
            </article>
            <article class="handover-stat-card">
              <span class="handover-stat-label">待处理审批</span>
              <strong class="handover-stat-value">{{ handoverPrecheck.pendingApprovals }}</strong>
            </article>
            <article class="handover-stat-card">
              <span class="handover-stat-label">删除建议</span>
              <strong class="handover-stat-value handover-stat-value-small">{{ handoverPrecheck.deletePrecheck?.recommendAction === 'DELETE' ? '可删除' : '禁用并交接' }}</strong>
            </article>
          </div>

          <div class="profile-grid">
            <section class="profile-panel">
              <h3 class="profile-panel-title">当前治理概况</h3>
              <p class="basic-info-note">成员档案：{{ formatProfileSummary(handoverPrecheck.profile) }}</p>
              <p class="basic-info-note">负责人活案：{{ handoverPrecheck.activeOwnedCases }}，成员参与活案：{{ handoverPrecheck.activeCaseMemberships }}</p>

              <div class="profile-team-block">
                <div class="profile-subtitle">系统权限组</div>
                <div v-if="handoverPrecheck.roleCodes.length" class="summary-chips">
                  <span v-for="code in handoverPrecheck.roleCodes" :key="`handover-role-${code}`" :class="['summary-chip', roleTagClass(code)]">
                    {{ roleLabels[code] ?? code }}
                  </span>
                </div>
                <p v-else class="profile-empty">当前未绑定系统权限组</p>
              </div>

              <div class="profile-team-block">
                <div class="profile-subtitle">能力标签</div>
                <div v-if="handoverPrecheck.capabilityTags.length" class="summary-chips">
                  <span v-for="tag in handoverPrecheck.capabilityTags" :key="`handover-cap-${tag}`" class="summary-chip summary-chip-muted">
                    {{ capabilityTagLabels[tag] || tag }}
                  </span>
                </div>
                <p v-else class="profile-empty">当前未配置能力标签</p>
              </div>

              <div class="profile-team-block">
                <div class="profile-subtitle">权限覆盖</div>
                <div v-if="handoverPrecheck.permissionOverrides.length" class="summary-chips">
                  <span
                    v-for="override in handoverPrecheck.permissionOverrides"
                    :key="`handover-override-${override.permission}`"
                    class="summary-chip summary-chip-muted"
                  >
                    {{ override.type === 'GRANT' ? '加权' : '限制' }} · {{ memberPermissionLabelMap[override.permission] || override.permission }}
                  </span>
                </div>
                <p v-else class="profile-empty">当前未配置额外权限覆盖</p>
              </div>
            </section>

            <section class="profile-panel">
              <h3 class="profile-panel-title">删除前检查与交接设置</h3>
              <p class="basic-info-note">阻塞引用：{{ handoverPrecheck.deletePrecheck?.blockingCount || 0 }}，弱引用：{{ handoverPrecheck.deletePrecheck?.weakRefCount || 0 }}。</p>
              <p class="basic-info-note">当前成员存在业务引用时，不开放物理删除，只允许禁用并交接。</p>

              <div class="handover-ref-list">
                <div v-if="visibleHandoverReferences.length" class="handover-ref-list-inner">
                  <div v-for="item in visibleHandoverReferences" :key="item.key" class="handover-ref-row">
                    <span class="handover-ref-label">{{ item.label }}</span>
                    <span class="handover-ref-meta">
                      <span :class="['handover-ref-severity', item.severity === 'blocking' ? 'handover-ref-blocking' : 'handover-ref-weak']">
                        {{ item.severity === 'blocking' ? '阻塞' : '弱引用' }}
                      </span>
                      <strong class="handover-ref-count">{{ item.count }}</strong>
                    </span>
                  </div>
                </div>
                <p v-else class="profile-empty">当前未发现删除阻塞项，若仍需删除请走归档审批流程。</p>
              </div>

              <label class="dlg-label">接收人</label>
              <select v-model="handoverForm.targetUserId" class="dlg-input">
                <option value="">请选择接收成员</option>
                <option v-for="candidate in handoverTargetOptions" :key="candidate.userId" :value="candidate.userId">
                  {{ candidate.displayName }} · {{ candidate.loginName || candidate.userId }}
                </option>
              </select>
              <p v-if="!handoverTargetOptions.length" class="basic-info-note">当前没有可用于接收交接的正常成员，请先启用接收人。</p>

              <div class="handover-scope-list">
                <label class="handover-scope-item">
                  <input v-model="handoverForm.transferCaseAssignments" type="checkbox" />
                  <div class="handover-scope-copy">
                    <span class="handover-scope-title">活案案件职责转移</span>
                    <span class="handover-scope-desc">转移负责人和无冲突的案件成员记录；接收人已在同案存在时保留为人工处理。</span>
                  </div>
                </label>
                <label class="handover-scope-item">
                  <input v-model="handoverForm.transferPendingTasks" type="checkbox" />
                  <div class="handover-scope-copy">
                    <span class="handover-scope-title">未完成任务转移</span>
                    <span class="handover-scope-desc">仅转移当前未完成任务，不改历史完成人。</span>
                  </div>
                </label>
                <label class="handover-scope-item">
                  <input v-model="handoverForm.transferPendingApprovals" type="checkbox" />
                  <div class="handover-scope-copy">
                    <span class="handover-scope-title">待处理审批转移</span>
                    <span class="handover-scope-desc">仅变更当前 approver，不改历史审批记录。</span>
                  </div>
                </label>
                <label class="handover-scope-item">
                  <input v-model="handoverForm.copyRoleCodes" type="checkbox" />
                  <div class="handover-scope-copy">
                    <span class="handover-scope-title">系统权限组复制</span>
                    <span class="handover-scope-desc">复制离职成员已绑定的系统权限组到接收人。</span>
                  </div>
                </label>
                <label class="handover-scope-item">
                  <input v-model="handoverForm.copyPermissionOverrides" type="checkbox" />
                  <div class="handover-scope-copy">
                    <span class="handover-scope-title">权限覆盖复制</span>
                    <span class="handover-scope-desc">将额外授予/限制权限合并到接收人。</span>
                  </div>
                </label>
                <label class="handover-scope-item">
                  <input v-model="handoverForm.copyCapabilityTags" type="checkbox" />
                  <div class="handover-scope-copy">
                    <span class="handover-scope-title">能力标签复制</span>
                    <span class="handover-scope-desc">复制调查支持、风险支持等能力标签。</span>
                  </div>
                </label>
                <label class="handover-scope-item">
                  <input v-model="handoverForm.copyProfile" type="checkbox" />
                  <div class="handover-scope-copy">
                    <span class="handover-scope-title">成员档案模板复制</span>
                    <span class="handover-scope-desc">复制业务身份、团队层级等成员档案模板，不复制密码。</span>
                  </div>
                </label>
              </div>
            </section>
          </div>

          <div v-if="handoverResult" class="handover-result-box">
            <h3 class="handover-result-title">交接结果</h3>
            <p class="basic-info-note">接收人：{{ handoverResult.targetDisplayName }}（{{ handoverResult.targetUserId }}）</p>
            <div class="summary-chips">
              <span class="summary-chip">负责人 {{ handoverResult.summary.transferredOwnedCases }} 案</span>
              <span class="summary-chip">成员 {{ handoverResult.summary.transferredCaseMembers }} 案</span>
              <span class="summary-chip">任务 {{ handoverResult.summary.transferredTasks }} 条</span>
              <span class="summary-chip">审批 {{ handoverResult.summary.transferredApprovals }} 条</span>
              <span class="summary-chip summary-chip-muted">冲突待人工处理 {{ handoverResult.summary.skippedCaseMemberConflicts }} 条</span>
            </div>
            <div v-if="handoverResult.summary.copiedRoleCodes.length" class="summary-chips handover-result-tags">
              <span v-for="code in handoverResult.summary.copiedRoleCodes" :key="`handover-result-role-${code}`" class="summary-chip summary-chip-muted">
                权限组：{{ roleLabels[code] ?? code }}
              </span>
            </div>
            <p class="basic-info-note">已复制权限覆盖 {{ handoverResult.summary.copiedPermissionOverrides }} 项，能力标签 {{ handoverResult.summary.copiedCapabilityTags }} 项，成员档案{{ handoverResult.summary.copiedProfile ? '已复制' : '未复制' }}。</p>
            <p class="basic-info-note">下一步：将 {{ handoverSource?.displayName }} 禁用，并在成员档案中标记为离职。</p>
          </div>

          <div class="dlg-btns">
            <button class="btn-cancel" @click="closeHandoverDialog()">取消</button>
            <button class="btn-primary" :disabled="handoverExecuting || handoverLoading" @click="handleExecuteHandover">
              {{ handoverExecuting ? '交接中…' : '执行离职交接' }}
            </button>
          </div>
        </template>
      </div>
    </div>

    <div v-if="showDeleteDialog" class="dlg-overlay" @click.self="closeDeleteDialog()">
      <div class="dlg-box delete-dlg">
        <div class="profile-dlg-header">
          <div>
            <h2>删除成员 — {{ deleteTarget?.displayName }}</h2>
            <p class="profile-dlg-desc">删除前先执行治理预检查。存在业务阻塞引用时，不开放物理删除，只允许禁用并交接。</p>
          </div>
          <button class="btn-sm" @click="closeDeleteDialog()">关闭</button>
        </div>

        <p v-if="deleteError" class="err-msg">{{ deleteError }}</p>
        <p v-else-if="deleteLoading" class="loading-msg">加载删除预检查中…</p>
        <template v-else-if="deletePrecheck">
          <div class="handover-summary-grid delete-summary-grid">
            <article class="handover-stat-card">
              <span class="handover-stat-label">阻塞引用</span>
              <strong class="handover-stat-value">{{ deletePrecheck.blockingCount }}</strong>
            </article>
            <article class="handover-stat-card">
              <span class="handover-stat-label">弱引用</span>
              <strong class="handover-stat-value">{{ deletePrecheck.weakRefCount }}</strong>
            </article>
            <article class="handover-stat-card">
              <span class="handover-stat-label">最近登录</span>
              <strong class="handover-stat-value handover-stat-value-small">{{ formatDateTime(deletePrecheck.lastLoginAt) }}</strong>
            </article>
            <article class="handover-stat-card">
              <span class="handover-stat-label">建议动作</span>
              <strong class="handover-stat-value handover-stat-value-small">{{ deletePrecheck.recommendAction === 'DELETE' ? '可删除' : '禁用并交接' }}</strong>
            </article>
          </div>

          <div class="profile-grid">
            <section class="profile-panel">
              <h3 class="profile-panel-title">删除判断</h3>
              <div :class="['delete-decision-card', deletePrecheck.allowDelete ? 'delete-decision-allow' : 'delete-decision-blocked']">
                <span class="delete-decision-kicker">治理结论</span>
                <strong class="delete-decision-title">{{ deletePrecheck.allowDelete ? '当前可执行物理删除' : '当前不允许物理删除' }}</strong>
                <p class="delete-decision-text">
                  {{ deletePrecheck.allowDelete
                    ? '仅会清理成员自身的治理弱引用记录，不会改写其他成员或历史审计责任。'
                    : '请先处理阻塞引用，或者直接进入离职交接流程完成职责转移与账号禁用。' }}
                </p>
              </div>
              <p class="basic-info-note">成员状态：{{ statusLabels[deletePrecheck.status] ?? deletePrecheck.status }}</p>
              <p class="basic-info-note">统一账号：{{ deletePrecheck.displayName }} · {{ deletePrecheck.loginName }}</p>
            </section>

            <section class="profile-panel">
              <h3 class="profile-panel-title">引用明细</h3>
              <div class="handover-ref-list">
                <div v-if="visibleDeleteReferences.length" class="handover-ref-list-inner">
                  <div v-for="item in visibleDeleteReferences" :key="item.key" class="handover-ref-row">
                    <span class="handover-ref-label">{{ item.label }}</span>
                    <span class="handover-ref-meta">
                      <span :class="['handover-ref-severity', item.severity === 'blocking' ? 'handover-ref-blocking' : 'handover-ref-weak']">
                        {{ item.severity === 'blocking' ? '阻塞' : '弱引用' }}
                      </span>
                      <strong class="handover-ref-count">{{ item.count }}</strong>
                    </span>
                  </div>
                </div>
                <p v-else class="profile-empty">当前未发现任何引用，可直接执行删除。</p>
              </div>
            </section>
          </div>

          <div v-if="deleteResult" class="handover-result-box">
            <h3 class="handover-result-title">删除结果</h3>
            <p class="basic-info-note">已删除成员：{{ deleteResult.displayName || deleteResult.loginName || deleteResult.userId }}</p>
            <div class="summary-chips">
              <span class="summary-chip">权限组 {{ deleteResult.cleanup.userRoles }}</span>
              <span class="summary-chip">权限覆盖 {{ deleteResult.cleanup.permissionOverrides }}</span>
              <span class="summary-chip">能力标签 {{ deleteResult.cleanup.capabilityTags }}</span>
              <span class="summary-chip">成员档案 {{ deleteResult.cleanup.memberProfiles }}</span>
              <span class="summary-chip summary-chip-muted">团队映射 {{ deleteResult.cleanup.teamMemberships }}</span>
              <span class="summary-chip summary-chip-muted">权限版本 {{ deleteResult.cleanup.permissionGrantVersions }}</span>
            </div>
          </div>

          <div class="dlg-btns">
            <button class="btn-cancel" @click="closeDeleteDialog()">取消</button>
            <button
              v-if="!deletePrecheck.allowDelete"
              class="btn-secondary"
              @click="handoverRecommendedFromDelete()"
            >
              转去离职交接
            </button>
            <button
              v-else
              class="btn-primary btn-danger"
              :disabled="deleteExecuting"
              @click="handleDeleteUser"
            >
              {{ deleteExecuting ? '删除中…' : '确认删除成员' }}
            </button>
          </div>
        </template>
      </div>
    </div>

    <div v-if="showProfileDialog" class="dlg-overlay" @click.self="showProfileDialog = false">
      <div class="dlg-box profile-dlg">
        <div class="profile-dlg-header">
          <div>
            <h2>成员档案 — {{ profileTarget?.displayName }}</h2>
            <p class="profile-dlg-desc">维护成员业务身份、团队治理身份与能力标签，外部协作不进入内部成员档案。</p>
          </div>
          <button class="btn-sm" @click="showProfileDialog = false">关闭</button>
        </div>

        <p v-if="profileError" class="err-msg">{{ profileError }}</p>
        <p v-if="profileMsg" class="ok-msg">{{ profileMsg }}</p>
        <p v-if="profileLoading" class="loading-msg">加载中…</p>

        <div v-if="!profileLoading" class="profile-grid">
          <section class="profile-panel">
            <h3 class="profile-panel-title">成员主档</h3>
            <label class="dlg-label">业务身份</label>
            <select v-model="profileForm.professionalIdentity" class="dlg-input">
              <option v-for="item in PROFESSIONAL_IDENTITY_OPTIONS" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </select>

            <label class="dlg-label">成员状态</label>
            <select v-model="profileForm.status" class="dlg-input">
              <option v-for="item in PROFILE_STATUS_OPTIONS" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </select>

            <label class="dlg-label">成员类型</label>
            <div class="dlg-input dlg-input-readonly">所内成员</div>
          </section>

          <section class="profile-panel">
            <h3 class="profile-panel-title">团队治理</h3>
            <label class="dlg-label">团队层级</label>
            <select v-model="profileForm.teamRank" class="dlg-input">
              <option v-for="item in TEAM_RANK_OPTIONS" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </select>

            <label class="profile-toggle">
              <input v-model="profileForm.isTeamLead" type="checkbox" />
              <span>设为团队负责人</span>
            </label>
          </section>

          <section class="profile-panel profile-panel-wide">
            <h3 class="profile-panel-title">能力标签</h3>
            <div class="capability-options">
              <label
                v-for="item in CAPABILITY_TAG_OPTIONS"
                :key="item.value"
                class="capability-option"
                :class="{ selected: isCapabilitySelected(item.value) }"
              >
                <input type="checkbox" :checked="isCapabilitySelected(item.value)" @change="toggleCapabilitySelection(item.value)" />
                <div class="capability-option-content">
                  <span class="capability-option-name">{{ item.label }}</span>
                  <span class="capability-option-desc">{{ item.desc }}</span>
                </div>
              </label>
            </div>
          </section>

          <section class="profile-panel profile-panel-wide profile-summary-panel">
            <h3 class="profile-panel-title">当前摘要</h3>
            <div class="summary-chips">
              <span class="summary-chip">{{ professionalIdentityLabels[profileForm.professionalIdentity] }}</span>
              <span class="summary-chip">{{ teamRankLabels[profileForm.teamRank || 'MEMBER'] }}</span>
              <span class="summary-chip">{{ profileStatusLabels[profileForm.status || 'ACTIVE'] }}</span>
              <span v-if="profileForm.isTeamLead" class="summary-chip">团队负责人</span>
              <span v-for="tag in profileForm.capabilityTags" :key="tag" class="summary-chip summary-chip-muted">
                {{ capabilityTagLabels[tag] ?? tag }}
              </span>
            </div>
          </section>
        </div>

        <div class="dlg-btns">
          <button class="btn-cancel" @click="showProfileDialog = false">取消</button>
          <button class="btn-primary" :disabled="profileSaving" @click="handleSaveProfile">
            {{ profileSaving ? '保存中…' : '保存成员档案' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Create dialog -->
    <div v-if="showCreate" class="dlg-overlay" @click.self="showCreate = false">
      <div class="dlg-box create-dlg">
        <h2>新建成员</h2>
        <div class="profile-grid create-grid">
          <section class="profile-panel">
            <h3 class="profile-panel-title">账号信息</h3>
            <label class="dlg-label">姓名</label>
            <input v-model="createForm.displayName" class="dlg-input" placeholder="如：陈六" />
            <label class="dlg-label">登录名</label>
            <input v-model="createForm.loginName" class="dlg-input" placeholder="如：chen" />
            <label class="dlg-label">密码</label>
            <input v-model="createForm.password" type="password" class="dlg-input" placeholder="至少 6 位" />
            <label class="dlg-label">手机号</label>
            <input v-model="createForm.mobile" class="dlg-input" placeholder="选填，用于统一账号登录标识" />
            <label class="dlg-label">邮箱</label>
            <input v-model="createForm.email" class="dlg-input" placeholder="选填，用于统一账号登录标识" />
            <label class="dlg-label">系统权限组</label>
            <select v-model="createForm.orgRoleCode" class="dlg-input" @change="syncCreateProfileSuggestion">
              <option v-for="r in orgRoles" :key="r.roleCode" :value="r.roleCode">
                {{ r.roleName }}{{ r.description ? ' — ' + r.description : '' }}
              </option>
            </select>
            <p class="role-hint">仅用于系统菜单与权限判定，不代表成员业务身份或团队治理身份。</p>
          </section>

          <section class="profile-panel">
            <h3 class="profile-panel-title">成员档案</h3>
            <label class="dlg-label">业务身份</label>
            <select v-model="createForm.professionalIdentity" class="dlg-input">
              <option v-for="item in PROFESSIONAL_IDENTITY_OPTIONS" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </select>
            <label class="dlg-label">团队层级</label>
            <select v-model="createForm.teamRank" class="dlg-input">
              <option v-for="item in TEAM_RANK_OPTIONS" :key="item.value" :value="item.value">
                {{ item.label }}
              </option>
            </select>
            <label class="dlg-label">成员类型</label>
            <div class="dlg-input dlg-input-readonly">所内成员</div>
            <label class="profile-toggle">
              <input v-model="createForm.isTeamLead" type="checkbox" />
              <span>设为团队负责人</span>
            </label>
          </section>

          <section class="profile-panel profile-panel-wide">
            <h3 class="profile-panel-title">能力标签</h3>
            <div class="capability-options">
              <label
                v-for="item in CAPABILITY_TAG_OPTIONS"
                :key="item.value"
                class="capability-option"
                :class="{ selected: isCreateCapabilitySelected(item.value) }"
              >
                <input type="checkbox" :checked="isCreateCapabilitySelected(item.value)" @change="toggleCreateCapabilitySelection(item.value)" />
                <div class="capability-option-content">
                  <span class="capability-option-name">{{ item.label }}</span>
                  <span class="capability-option-desc">{{ item.desc }}</span>
                </div>
              </label>
            </div>
          </section>
        </div>
        <p v-if="createError" class="err-msg">{{ createError }}</p>
        <div class="dlg-btns">
          <button class="btn-cancel" @click="showCreate = false">取消</button>
          <button class="btn-primary" :disabled="createLoading" @click="handleCreate">
            {{ createLoading ? '创建中…' : '创建' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Reset password dialog -->
    <div v-if="showReset" class="dlg-overlay" @click.self="showReset = false">
      <div class="dlg-box">
        <h2>重置密码 — {{ resetTarget?.displayName }}</h2>
        <label class="dlg-label">新密码</label>
        <input v-model="resetForm.newPassword" type="password" class="dlg-input" placeholder="至少 6 位" />
        <p v-if="resetError" class="err-msg">{{ resetError }}</p>
        <div class="dlg-btns">
          <button class="btn-cancel" @click="showReset = false">取消</button>
          <button class="btn-primary" :disabled="resetLoading" @click="handleReset">
            {{ resetLoading ? '重置中…' : '确认重置' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Permission overrides dialog -->
    <div v-if="showPermDialog" class="dlg-overlay" @click.self="showPermDialog = false">
      <div class="dlg-box perm-dlg">
        <div class="perm-dlg-header">
          <div>
            <h2>🔑 {{ permTarget?.displayName }} — 权限设置</h2>
            <p class="perm-role-hint">
              角色：<span class="role-tag" :class="roleTagClass(permRoleCode)">{{ roleLabels[permRoleCode] ?? permRoleCode }}</span>
              <span v-if="overrideCount" class="perm-override-badge">{{ overrideCount }} 项覆盖</span>
            </p>
            <p class="perm-role-hint">办案方法库遵循“模块开通 + 能力权限 + 审核不自审”三层收口；普通提炼人默认仅授予查看 / 提炼 / 采纳，审核、发布、治理请仅授予团队主管或专门治理人。</p>
          </div>
          <div class="perm-dlg-actions">
            <button class="btn-sm" @click="resetPermOverrides" title="恢复角色默认">↩ 恢复默认</button>
            <button class="btn-primary btn-perm-save" :disabled="permSaving" @click="savePermOverrides">
              {{ permSaving ? '保存中…' : '💾 保存' }}
            </button>
          </div>
        </div>

        <p v-if="permError" class="err-msg">{{ permError }}</p>
        <p v-if="permMsg" class="ok-msg">{{ permMsg }}</p>
        <p v-if="permLoading" class="loading-msg">加载中…</p>

        <div v-if="!permLoading" class="perm-groups">
          <div v-for="group in PERM_GROUPS" :key="group.label" class="perm-group">
            <div class="perm-group-header">{{ group.icon }} {{ group.label }}</div>
            <div class="perm-items">
              <div
                v-for="p in group.perms" :key="p.code"
                class="perm-item"
                :class="{
                  'perm-effective': permEffective(p.code),
                  'perm-denied': permState(p.code) === 'deny',
                  'perm-granted': permState(p.code) === 'grant',
                }"
                @click="cyclePerm(p.code)"
              >
                <span class="perm-indicator">
                  <span v-if="permState(p.code) === 'inherited' && permRolePerms.includes(p.code)">🔒</span>
                  <span v-else-if="permState(p.code) === 'inherited'">◻</span>
                  <span v-else-if="permState(p.code) === 'grant'">✅</span>
                  <span v-else>❌</span>
                </span>
                <span class="perm-name">{{ p.label }}</span>
                <span class="perm-state-tag">
                  <span v-if="permState(p.code) === 'grant'" class="tag-grant">额外授予</span>
                  <span v-else-if="permState(p.code) === 'deny'" class="tag-deny">已移除</span>
                  <span v-else-if="permRolePerms.includes(p.code)" class="tag-inherited">角色继承</span>
                  <span v-else class="tag-none">无权限</span>
                </span>
              </div>
            </div>
          </div>
        </div>

        <div class="perm-legend">
          <span>🔒 角色继承</span>
          <span class="tag-grant">✅ 额外授予</span>
          <span class="tag-deny">❌ 已移除</span>
          <span>◻ 无权限</span>
          <span style="margin-left:auto;font-size:11px;color:var(--color-text-secondary)">点击切换状态</span>
        </div>
      </div>
    </div>

    <!-- Change permission group dialog -->
    <div v-if="showRoleChange" class="dlg-overlay" @click.self="showRoleChange = false">
      <div class="dlg-box">
        <h2>调整系统权限组 — {{ roleTarget?.displayName }}</h2>
        <p class="role-change-hint">
          当前系统权限组：<span class="role-tag" :class="roleTagClass(roleTarget?.roleCode || '')">{{ roleLabels[roleTarget?.roleCode || ''] ?? roleTarget?.roleCode }}</span>
        </p>
        <label class="dlg-label">新系统权限组</label>
        <div class="role-options">
          <label v-for="r in orgRoles" :key="r.roleCode" class="role-option" :class="{ selected: isRoleSelected(r.roleCode) }">
            <input type="checkbox" :checked="isRoleSelected(r.roleCode)" @change="toggleRoleSelection(r.roleCode)" />
            <div class="role-option-content">
              <span class="role-option-name">{{ r.roleName }}</span>
              <span class="role-option-desc">{{ r.description || r.roleCode }}</span>
            </div>
          </label>
        </div>
        <p v-if="roleChangeError" class="err-msg">{{ roleChangeError }}</p>
        <div class="dlg-btns">
          <button class="btn-cancel" @click="showRoleChange = false">取消</button>
          <button class="btn-primary" :disabled="roleChangeLoading" @click="handleChangeRole">
            {{ roleChangeLoading ? '修改中…' : '确认修改' }}
          </button>
        </div>
      </div>
    </div>

    <MemberBatchImportDialog
      v-model="showImport"
      :org-roles="orgRoles"
      :permission-options="memberImportPermissionOptions"
      @imported="handleUsersImported"
    />
  </div>
</template>

<style scoped>
.user-mgmt { padding: 0; font-family: 'PingFang SC', 'Manrope', sans-serif; color: var(--on-surface); }
.page-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 20px; }
.page-header-actions { display: flex; align-items: center; gap: 10px; }
.page-header h1 {
  font-size: 22px; font-weight: 700; margin: 0 0 4px;
  color: var(--on-surface);
}
.page-desc { font-size: 0.875rem; color: var(--text-secondary); margin: 0; }
.btn-primary { min-height: var(--control-height-default); padding: 0 18px; border: none; border-radius: var(--radius-default); background: var(--button-primary-bg); color: #fff; font-size: 0.875rem; font-weight: 600; cursor: pointer; transition: filter 0.2s; }
.btn-primary:hover { filter: brightness(0.98); }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
.btn-secondary {
  min-height: var(--control-height-default);
  padding: 0 18px;
  border-radius: var(--radius-default);
  border: 1px solid rgba(196, 197, 217, 0.24);
  background: var(--surface-container-lowest);
  color: var(--on-surface);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: filter 0.2s, border-color 0.2s ease;
}
.btn-secondary:hover { filter: brightness(0.99); border-color: rgba(10, 102, 255, 0.3); }
.err-msg { color: var(--tertiary_container, #c51d13); font-size: 0.75rem; margin: 6px 0; }
.ok-msg { color: var(--on_secondary_container, #586579); font-size: 0.75rem; margin: 6px 0; }
.loading-msg { color: var(--text-secondary); font-size: 0.875rem; }
.empty-msg { color: var(--text-secondary); font-size: 0.875rem; text-align: center; padding: 40px; }
.section-kicker {
  margin: 0 0 6px;
  font-size: 0.6875rem;
  color: var(--text-secondary);
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  letter-spacing: 0.05px;
}

.user-table { width: 100%; border-collapse: collapse; font-size: 0.875rem; background: var(--surface-container-lowest); border-radius: var(--radius-medium); overflow: hidden; border: 1px solid var(--border-default); }
.user-table th { text-align: left; padding: 10px 12px; color: var(--text-secondary); font-weight: 600; border-bottom: 1px solid var(--border-default); font-size: 0.6875rem; text-transform: uppercase; letter-spacing: 0.5px; background: var(--surface-container-low); }
.user-table td { padding: 10px 12px; border-bottom: 1px solid var(--border-default); }
.user-table tr:hover { background: var(--surface-container-high); }
.case-participation-cell { min-width: 240px; }
.case-participation-trigger {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding: 10px 12px;
  border: none;
  border-radius: 6px;
  background: var(--surface-container-low);
  color: var(--on-surface);
  text-align: left;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
}
.case-participation-trigger:hover { background: var(--surface-container-high); transform: translateY(-1px); }
.case-participation-text { font-size: 0.75rem; line-height: 1.5; color: var(--on-surface); }
.case-participation-link { font-size: 0.6875rem; color: var(--on_primary_fixed_variant, #0032c3); letter-spacing: 0.05px; }
.mono { font-family: 'JetBrains Mono', monospace; font-size: 12px; }
.dim { color: var(--text-secondary); }
.user-name-cell { font-weight: 600; }
.login-cell { min-width: 190px; }
.login-primary { color: var(--on-surface); }
.login-meta-list { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; }
.login-meta { font-size: 0.6875rem; color: var(--text-secondary); line-height: 1.4; word-break: break-all; }

/* Role tags with color variants */
.role-tag { padding: 2px 8px; border-radius: 4px; font-size: 0.6875rem; background: var(--surface-container-high); color: var(--primary); transition: all 0.2s; }
.role-tags-wrap { display: flex; flex-wrap: wrap; gap: 6px; }
.role-stack { display: flex; flex-direction: column; gap: 6px; }
.role-column-hint { margin: 0; font-size: 0.6875rem; color: var(--text-secondary); }
.role-admin { background: var(--surface-container-lowest); color: var(--tertiary_container, #c51d13); border: 1px solid var(--border-default); }
.role-lead { background: var(--surface-container-high); color: var(--primary); }
.role-lawyer { background: var(--surface-container-low); color: var(--on_primary_fixed_variant, #0032c3); }
.role-assistant { background: var(--surface-container-low); color: var(--text-secondary); }
.role-finance { background: var(--surface-container-low); color: var(--on_secondary_container, #586579); }
.role-client { background: var(--surface-container-high); color: var(--primary-container); }
.role-v2-identity { background: var(--surface-container-high); color: var(--primary); }
.role-v2-governance { background: var(--surface-container-low); color: var(--tertiary_container, #c51d13); }
.role-v2-capability { background: var(--surface-container-lowest); color: var(--text-secondary); }
.role-clickable { cursor: pointer; }
.role-clickable:hover { filter: brightness(0.9); transform: scale(1.05); }
.role-edit-icon { font-size: 10px; margin-left: 4px; opacity: 0; transition: opacity 0.2s; }
.role-clickable:hover .role-edit-icon { opacity: 1; }

.status-dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 6px; }
.dot-active { background: var(--on_secondary_container, #586579); }
.dot-disabled { background: var(--tertiary_container, #c51d13); }
.tag-nologin { font-size: 0.6875rem; padding: 1px 5px; border-radius: 3px; background: var(--surface-container-lowest); color: var(--tertiary_container, #c51d13); margin-left: 6px; }
.actions { display: flex; gap: 6px; flex-wrap: wrap; }
.btn-sm { padding: 4px 10px; border: 1px solid var(--border-default); border-radius: 4px; background: var(--surface-container-lowest); color: var(--text-secondary); font-size: 0.6875rem; cursor: pointer; }
.btn-sm:hover { border-color: var(--primary); color: var(--primary); }
.btn-reset { border-color: var(--border-default); color: var(--primary-container); }
.btn-reset:hover { background: var(--surface-container-high); }
.btn-perm { border-color: var(--border-default); color: var(--on_primary_fixed_variant, #0032c3); }
.btn-perm:hover { border-color: var(--primary); background: var(--surface-container-high); }
.btn-handover { border-color: rgba(197, 29, 19, 0.18); color: var(--tertiary_container, #c51d13); }
.btn-handover:hover { background: var(--surface-container-high); }
.btn-delete { border-color: rgba(197, 29, 19, 0.18); color: var(--tertiary_container, #c51d13); }
.btn-delete:hover { background: rgba(197, 29, 19, 0.06); }
.btn-profile { color: var(--on_primary_fixed_variant, #0032c3); }
.btn-profile:hover { background: var(--surface-container-high); }

.team-governance-shell {
  margin-top: 24px;
  padding: 18px;
  background: var(--surface);
  border-radius: var(--radius-medium);
}
.team-governance-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.team-governance-head h2 {
  margin: 0 0 4px;
  font-size: 1.125rem;
  font-weight: 700;
  color: var(--on-surface);
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  letter-spacing: 0.1px;
}
.team-kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}
.team-kpi-strip-inline { margin-top: 12px; }
.team-kpi-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 92px;
  padding: 14px;
  background: var(--surface-container-lowest);
  border-radius: 6px;
}
.team-kpi-label {
  font-size: 0.6875rem;
  color: var(--text-secondary);
  letter-spacing: 0.05px;
}
.team-kpi-value {
  font-size: 1.75rem;
  font-weight: 700;
  line-height: 1;
  color: var(--on-surface);
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  letter-spacing: 0.1px;
}
.team-command-deck {
  display: grid;
  grid-template-columns: 260px minmax(0, 1fr);
  gap: 12px;
  padding: 12px;
  background: var(--surface-container-low);
  border-radius: 6px;
}
.team-rail,
.team-stage {
  min-width: 0;
}
.team-rail-head {
  margin-bottom: 10px;
}
.team-rail-head h3,
.team-stage h3 {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 700;
  color: var(--on-surface);
}
.team-rail-meta,
.team-stage-meta,
.team-stage-empty-text {
  margin: 4px 0 0;
  color: var(--text-secondary);
  font-size: 0.75rem;
  line-height: 1.5;
}
.team-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.team-list-item {
  width: 100%;
  padding: 12px;
  border: none;
  border-radius: 6px;
  background: var(--surface-container-lowest);
  color: var(--on-surface);
  text-align: left;
  cursor: pointer;
  transition: background 0.2s ease, transform 0.2s ease;
}
.team-list-item:hover,
.team-list-item.active {
  background: var(--surface-container-high);
  transform: translateY(-1px);
}
.team-list-item-top,
.team-member-card-top,
.team-members-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.team-list-name,
.team-member-name,
.team-member-meta-name {
  font-size: 0.875rem;
  font-weight: 600;
}
.team-list-count,
.team-members-toolbar-meta {
  font-size: 0.6875rem;
  color: var(--text-secondary);
  letter-spacing: 0.05px;
}
.team-list-code {
  margin: 6px 0 0;
  color: var(--text-secondary);
}
.team-list-stats,
.team-member-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.team-list-stats {
  margin-top: 8px;
  font-size: 0.6875rem;
  color: var(--text-secondary);
}
.team-stage-card,
.team-stage-empty {
  min-height: 100%;
  padding: 16px;
  background: var(--surface-container-lowest);
  border-radius: 6px;
}
.team-stage-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.team-stage-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.team-detail-readonly-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  margin-top: 12px;
}
.team-readonly-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 88px;
  padding: 12px;
  background: var(--surface-container-low);
  border-radius: 6px;
}
.team-readonly-label {
  font-size: 0.6875rem;
  color: var(--text-secondary);
  letter-spacing: 0.05px;
}
.team-readonly-value {
  font-size: 0.875rem;
  line-height: 1.45;
  color: var(--on-surface);
  font-family: 'Manrope', 'PingFang SC', sans-serif;
}
.team-readonly-note {
  margin: 0;
  font-size: 0.75rem;
  line-height: 1.45;
  color: var(--text-secondary);
}
.team-status-chip-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.team-status-chip {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 4px;
  background: var(--surface-container-lowest);
  color: var(--on_primary_fixed_variant, #0032c3);
  font-size: 0.75rem;
}
.team-member-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 12px;
}
.team-member-card {
  padding: 12px;
  background: var(--surface-container-low);
  border-radius: 6px;
}
.team-member-login {
  margin: 6px 0 0;
  color: var(--text-secondary);
}
.team-member-joined {
  margin: 6px 0 0;
  color: var(--text-secondary);
  font-size: 0.75rem;
}
.team-member-lead {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 0 8px;
  border-radius: 4px;
  background: var(--surface-container-high);
  color: var(--tertiary_container, #c51d13);
  font-size: 0.6875rem;
  letter-spacing: 0.05px;
}

/* Dialog */
.dlg-overlay { position: fixed; inset: 0; background: rgba(17, 28, 45, 0.2); display: flex; align-items: center; justify-content: center; z-index: 1000; }
.dlg-box { width: 420px; padding: 28px; background: var(--surface-container-lowest); border: 1px solid var(--border-default); border-radius: var(--radius-medium); box-shadow: var(--shadow-ambient); }
.dlg-box h2 { font-size: 1rem; font-weight: 600; margin-bottom: 16px; color: var(--on-surface); }
.dlg-label { display: block; font-size: 0.6875rem; color: var(--text-secondary); margin: 10px 0 4px; font-weight: 600; }
.dlg-input { width: 100%; min-height: var(--control-height-default); padding: 8px 10px; border: 1px solid var(--border-default); border-radius: var(--radius-default); background: var(--surface-container-lowest); color: var(--on-surface); font-size: 0.875rem; box-sizing: border-box; }
.dlg-input:focus { outline: none; border: 2px solid var(--primary); box-shadow: none; }
.role-hint { margin: 8px 0 0; color: var(--text-secondary); font-size: 0.75rem; line-height: 1.4; }
.dlg-btns { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
.btn-cancel { min-height: var(--control-height-default); padding: 0 16px; border: 1px solid var(--border-default); border-radius: var(--radius-default); background: var(--surface-container-lowest); color: var(--text-secondary); font-size: 0.875rem; cursor: pointer; }

.case-participation-dlg { width: min(920px, calc(100vw - 48px)); max-height: 88vh; overflow: auto; padding: 24px; }
.case-participation-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 12px; }
.case-participation-desc { margin: 4px 0 0; font-size: 0.75rem; color: var(--text-secondary); line-height: 1.5; }
.case-participation-summary-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.case-participation-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.case-participation-card { padding: 14px; background: var(--surface-container-low); border-radius: 6px; }
.case-participation-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; margin-bottom: 10px; }
.case-participation-case-no {
  margin: 0;
  font-size: 0.6875rem;
  color: var(--text-secondary);
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  letter-spacing: 0.05px;
}
.case-participation-case-name { margin: 4px 0 0; font-size: 0.875rem; font-weight: 600; color: var(--on-surface); }
.case-participation-meta { margin: 10px 0 0; font-size: 0.75rem; color: var(--text-secondary); }
.case-participation-empty { padding: 24px 0; }

.basic-info-dlg { width: min(720px, calc(100vw - 48px)); max-height: 88vh; overflow: auto; padding: 24px; }
.handover-dlg { width: min(920px, calc(100vw - 48px)); max-height: 88vh; overflow: auto; padding: 24px; }
.delete-dlg { width: min(920px, calc(100vw - 48px)); max-height: 88vh; overflow: auto; padding: 24px; }
.profile-dlg { width: min(860px, calc(100vw - 48px)); max-height: 88vh; overflow: auto; padding: 24px; }
.create-dlg { width: min(860px, calc(100vw - 48px)); max-height: 88vh; overflow: auto; }
.create-grid { margin-top: 12px; }
.profile-dlg-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 12px; }
.profile-dlg-desc { margin: 4px 0 0; font-size: 0.75rem; color: var(--text-secondary); line-height: 1.5; }
.handover-summary-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 12px; }
.handover-stat-card { background: var(--surface-container-low); border-radius: 6px; padding: 14px; display: flex; flex-direction: column; gap: 8px; }
.handover-stat-label { font-size: 0.6875rem; color: var(--text-secondary); letter-spacing: 0.05px; }
.handover-stat-value { font-size: 1.125rem; font-weight: 700; color: var(--on-surface); font-family: 'Manrope', 'PingFang SC', sans-serif; letter-spacing: 0.1px; }
.handover-stat-value-small { font-size: 0.875rem; }
.profile-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.profile-panel { background: var(--surface-container-low); border-radius: 6px; padding: 14px; }
.profile-panel-wide { grid-column: 1 / -1; }
.profile-panel-title {
  margin: 0 0 10px; font-size: 0.875rem; font-weight: 700; color: var(--on-surface);
  font-family: 'Manrope', 'PingFang SC', sans-serif; letter-spacing: 0.1px;
}
.profile-toggle {
  display: flex; align-items: center; gap: 8px; margin-top: 12px; padding: 10px 12px;
  background: var(--surface-container-lowest); border-radius: 4px; color: var(--on-surface); font-size: 0.875rem;
}
.profile-toggle input { accent-color: var(--primary); margin: 0; }
.profile-team-block { margin-top: 12px; }
.profile-subtitle { font-size: 0.6875rem; font-weight: 600; color: var(--text-secondary); margin-bottom: 6px; letter-spacing: 0.05px; }
.team-chip-list, .summary-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.team-chip, .summary-chip {
  display: inline-flex; align-items: center; min-height: 28px; padding: 0 10px; border-radius: 4px;
  background: var(--surface-container-lowest); color: var(--on_primary_fixed_variant, #0032c3); font-size: 0.75rem;
}
.summary-chip-muted { color: var(--text-secondary); }
.profile-empty { margin: 0; font-size: 0.75rem; color: var(--text-secondary); }
.basic-info-note-list { display: flex; flex-direction: column; gap: 10px; }
.basic-info-note { margin: 0; font-size: 0.75rem; line-height: 1.6; color: var(--text-secondary); }
.handover-ref-list { margin-top: 12px; }
.handover-ref-list-inner { display: flex; flex-direction: column; gap: 8px; }
.handover-ref-row {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  padding: 10px 12px; border-radius: 4px; background: var(--surface-container-lowest);
}
.handover-ref-label { font-size: 0.8125rem; color: var(--on-surface); }
.handover-ref-meta { display: inline-flex; align-items: center; gap: 8px; }
.handover-ref-severity { min-height: 24px; display: inline-flex; align-items: center; padding: 0 8px; border-radius: 4px; font-size: 0.6875rem; }
.handover-ref-blocking { background: rgba(197, 29, 19, 0.1); color: var(--tertiary_container, #c51d13); }
.handover-ref-weak { background: var(--surface-container-high); color: var(--primary); }
.handover-ref-count { font-family: 'Manrope', 'PingFang SC', sans-serif; font-size: 0.875rem; color: var(--on-surface); }
.handover-scope-list { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
.handover-scope-item {
  display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px;
  background: var(--surface-container-lowest); border-radius: 4px; cursor: pointer;
}
.handover-scope-item input { accent-color: var(--primary); margin-top: 3px; }
.handover-scope-copy { display: flex; flex-direction: column; gap: 2px; }
.handover-scope-title { font-size: 0.8125rem; font-weight: 600; color: var(--on-surface); }
.handover-scope-desc { font-size: 0.6875rem; line-height: 1.5; color: var(--text-secondary); }
.handover-result-box { margin-top: 16px; padding: 14px; background: var(--surface-container-low); border-radius: 6px; }
.handover-result-title {
  margin: 0 0 8px; font-size: 0.875rem; font-weight: 700; color: var(--on-surface);
  font-family: 'Manrope', 'PingFang SC', sans-serif; letter-spacing: 0.1px;
}
.delete-decision-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px;
  border-radius: 6px;
  background: var(--surface-container-lowest);
  margin-bottom: 12px;
}
.delete-decision-allow { box-shadow: inset 0 0 0 1px rgba(88, 101, 121, 0.18); }
.delete-decision-blocked { box-shadow: inset 0 0 0 1px rgba(197, 29, 19, 0.18); }
.delete-decision-kicker { font-size: 0.6875rem; color: var(--text-secondary); letter-spacing: 0.05px; }
.delete-decision-title {
  font-size: 0.9375rem;
  font-weight: 700;
  color: var(--on-surface);
  font-family: 'Manrope', 'PingFang SC', sans-serif;
}
.delete-decision-text { margin: 0; font-size: 0.75rem; line-height: 1.6; color: var(--text-secondary); }
.btn-danger { background: var(--tertiary_container, #c51d13); }
.btn-danger:hover { filter: brightness(0.96); }
.handover-result-tags { margin-top: 8px; }
.capability-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.capability-option {
  display: flex; align-items: flex-start; gap: 10px; padding: 12px; cursor: pointer;
  background: var(--surface-container-lowest); border-radius: 4px; transition: background 0.2s ease, transform 0.2s ease;
}
.capability-option:hover { background: var(--surface-container-high); transform: translateY(-1px); }
.capability-option.selected { background: var(--surface-container-high); }
.capability-option input { accent-color: var(--primary); margin-top: 2px; }
.capability-option-content { display: flex; flex-direction: column; gap: 3px; }
.capability-option-name { font-size: 0.875rem; font-weight: 600; color: var(--on-surface); }
.capability-option-desc { font-size: 0.6875rem; color: var(--text-secondary); line-height: 1.45; }
.profile-summary-panel { display: flex; flex-direction: column; gap: 8px; }
.team-members-dlg { width: min(960px, calc(100vw - 48px)); max-height: 88vh; overflow: auto; }
.team-members-search { flex: 1; }
.team-member-draft-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
  max-height: 54vh;
  overflow: auto;
}
.team-member-draft {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 12px;
  background: var(--surface-container-low);
  border-radius: 6px;
}
.team-member-draft.selected {
  background: var(--surface-container-high);
}
.team-member-draft-main {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  flex: 1;
  cursor: pointer;
}

@media (max-width: 960px) {
  .team-kpi-strip,
  .handover-summary-grid,
  .case-participation-list,
  .capability-options,
  .profile-grid {
    grid-template-columns: 1fr;
  }
}
.team-member-draft-main input { accent-color: var(--primary); margin-top: 4px; }
.team-member-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.team-member-meta-sub {
  font-size: 0.6875rem;
  color: var(--text-secondary);
}
.team-member-draft-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}
.team-member-select {
  width: 132px;
  min-width: 132px;
}
.team-member-toggle {
  margin-top: 0;
  padding: 8px 10px;
}

/* Role change dialog */
.role-change-hint { font-size: 0.875rem; color: var(--text-secondary); margin: 0 0 12px; }
.role-options { display: flex; flex-direction: column; gap: 8px; }
.role-option {
  display: flex; align-items: center; gap: 12px;
  padding: 12px 14px; border: 1px solid var(--border-default);
  border-radius: var(--radius-default); cursor: pointer; transition: all 0.2s;
}
.role-option:hover { border-color: var(--primary); background: var(--surface-container-high); }
.role-option.selected { border-color: var(--primary); background: var(--surface-container-high); }
.role-option input[type="checkbox"], .role-option input[type="radio"] { accent-color: var(--primary); margin: 0; }
.role-option-content { display: flex; flex-direction: column; gap: 2px; }
.role-option-name { font-size: 0.875rem; font-weight: 600; color: var(--on-surface); }
.role-option-desc { font-size: 0.6875rem; color: var(--text-secondary); }

/* Permission dialog */
.perm-dlg { width: 600px; max-height: 85vh; display: flex; flex-direction: column; padding: 24px; }
.perm-dlg-header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; }
.perm-dlg-header h2 { margin-bottom: 4px; }
.perm-role-hint { font-size: 0.75rem; color: var(--text-secondary); margin: 0; display: flex; align-items: center; gap: 8px; }
.perm-override-badge { font-size: 0.6875rem; padding: 1px 6px; border-radius: 4px; background: var(--surface-container-high); color: var(--primary); font-weight: 600; }
.perm-dlg-actions { display: flex; gap: 8px; align-items: center; }
.btn-perm-save { padding: 6px 14px !important; font-size: 12px !important; }
.perm-groups { overflow-y: auto; flex: 1; }
.perm-group { margin-bottom: 12px; }
.perm-group-header { font-size: 0.75rem; font-weight: 700; color: var(--primary); padding: 6px 0; border-bottom: 1px solid var(--border-default); margin-bottom: 4px; }
.perm-items { display: flex; flex-direction: column; }
.perm-item {
  display: flex; align-items: center; gap: 8px; padding: 5px 8px;
  border-radius: 6px; cursor: pointer; transition: all 0.15s; font-size: 13px;
}
.perm-item:hover { background: var(--surface-container-high); }
.perm-indicator { width: 20px; text-align: center; font-size: 12px; }
.perm-name { flex: 1; }
.perm-state-tag { font-size: 10px; }
.tag-inherited { color: var(--text-secondary); }
.tag-grant { color: var(--on_secondary_container, #586579); font-weight: 600; }
.tag-deny { color: var(--tertiary_container, #c51d13); font-weight: 600; }
.tag-none { color: var(--text-secondary); opacity: 0.5; }
.perm-granted { background: var(--surface-container-low); }
.perm-granted:hover { background: var(--surface-container-high) !important; }
.perm-denied { background: var(--surface-container-lowest); }
.perm-denied:hover { background: var(--surface-container-high) !important; }
.perm-denied .perm-name { text-decoration: line-through; color: var(--text-secondary); }
.perm-legend {
  display: flex; gap: 14px; align-items: center; padding: 10px 0 0;
  border-top: 1px solid var(--border-default); font-size: 0.6875rem; color: var(--text-secondary);
  margin-top: 8px;
}

@media (max-width: 920px) {
  .profile-grid, .capability-options, .team-kpi-strip, .team-detail-readonly-grid, .team-member-grid { grid-template-columns: 1fr; }
  .team-command-deck { grid-template-columns: 1fr; }
  .profile-dlg-header, .page-header, .team-governance-head, .team-stage-head, .team-member-draft, .team-member-draft-controls { flex-direction: column; align-items: stretch; }
  .actions { flex-direction: column; align-items: stretch; }
}
</style>
