<script setup lang="ts">
/**
 * SubjectProfileDetailView — 主体档案详情（可维护）
 * 闭环能力：查看 + 编辑 + 补录 + 留痕 + 权限
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { caseSubjectApi, subjectApi, type SubjectChangeLogItem, type SubjectDeletePrecheckResult } from '../api/subjects'
import apiClient from '../api/client'
import { dictApi } from '../api/dictionary'
import { useCurrentTeamScope } from '../composables/useCurrentTeamScope'
import { useAuthStore } from '../stores/auth'
import { useToast } from '../composables/useToast'
import '../styles/workbench-ledger.css'
import BusinessBackButton from '../components/common/BusinessBackButton.vue'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import { CASE_ROLE_CONVERT_TARGET_OPTIONS } from '../utils/subject-role-display'
import {
  INFO_SOURCE_LABELS,
  SUBJECT_TYPE_LV1_LABELS,
  type SubjectProfile,
  type CaseSubjectRelation,
  type SubjectTypeLv1,
} from '../types/subjects'
import type { CaseStatusDictItem, IdentityDictItem } from '../types/dictionary'
import type { ApiResponse } from '../types/graph'

interface AssetItem {
  id: string
  assetName: string
  level1Code: string
  level1Name: string
  level2Code: string
  level2Name: string
  estimatedValue?: string | null
  controlStatus: string
  ownershipStatus: string
  caseId: string
}
interface RelatedSubject {
  subjectId: string
  name: string
  subjectKind?: string
  roleInCase?: string
  caseId?: string
}
interface TimelineEvent {
  id: string
  source: 'collab' | 'fund' | 'asset'
  sub_type?: string
  status?: string
  event_date?: string
  summary?: string
  caseId?: string
}
interface PartyProfile {
  id: string
  name: string
  subjectKind?: string
  idType?: string
  riskLevel?: string
  status?: string
  cases: { caseId: string; roleInCase: string; caseNo: string; caseName: string }[]
  collabStats: { totalRecords: number; methods: { type: string; count: number }[]; statuses: { status: string; count: number }[] }
  fundSummary: { totalAmount: number; txCount: number }
  assetSummary: { totalCount: number; totalValue: number; controlledCount: number; items: AssetItem[] }
  relatedSubjects: RelatedSubject[]
  timeline: TimelineEvent[]
  styleTags: string[]
}

const PERMS = {
  edit: 'subject.profile.edit',
  anchorEdit: 'subject.profile.anchor.edit',
  statusManage: 'subject.profile.status.manage',
  logView: 'subject.profile.changelog.view',
} as const

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toast = useToast()
const {
  currentTeam,
  currentTeamId,
  teamLoading,
  teamOptions,
  ensureTeamScopeReady,
  updateCurrentTeam,
} = useCurrentTeamScope()

const subjectId = computed(() => String(route.params.subjectId || ''))

const loading = ref(true)
const saving = ref(false)
const profile = ref<SubjectProfile | null>(null)
const caseRelations = ref<CaseSubjectRelation[]>([])
const partyProfile = ref<PartyProfile | null>(null)
const personTypeDict = ref<IdentityDictItem[]>([])
const procedureRoleDict = ref<CaseStatusDictItem[]>([])
const relationTagDict = ref<CaseStatusDictItem[]>([])
const error = ref('')
const activeTab = ref<'basic' | 'cases' | 'assets' | 'relations' | 'timeline' | 'perform'>('basic')

const showEditDrawer = ref(false)
const showLogDrawer = ref(false)
const showMoreMenu = ref(false)
const logLoading = ref(false)
const logError = ref('')
const changeLogs = ref<SubjectChangeLogItem[]>([])
const showConvertRoleDialog = ref(false)
const convertingRole = ref(false)
const convertRoleError = ref('')
const convertingRelationId = ref('')
const teamScopeReady = ref(false)
const showGovernanceDialog = ref(false)
const governanceAction = ref<'deactivate' | 'restore' | 'delete'>('deactivate')
const governanceReason = ref('')
const governanceSubmitting = ref(false)
const governanceError = ref('')
const deletePrecheckLoading = ref(false)
const deletePrecheckResult = ref<SubjectDeletePrecheckResult | null>(null)

const convertForm = reactive({
  targetRoleCode: 'RELATED_PERSON',
  remark: '',
})

const editFocusField = ref('')
const editForm = reactive({
  name: '',
  subjectType: 'NATURAL_PERSON' as SubjectTypeLv1,
  subjectNo: '',
  idNumber: '',
  unifiedSocialCreditCode: '',
  anchorId: '',
  contactMobile: '',
  contactPhone: '',
  contactEmail: '',
  contactWechat: '',
  contactAddress: '',
  residenceAddress: '',
  note: '',
  tagsText: '',
  changeReason: '',
})

const canEditProfile = computed(() => auth.hasPermission(PERMS.edit))
const canEditAnchor = computed(() => auth.hasPermission(PERMS.anchorEdit))
const canViewLogs = computed(() => auth.hasPermission(PERMS.logView) || auth.hasPermission(PERMS.edit))
const canManageStatus = computed(() => auth.hasPermission(PERMS.statusManage))
const noEditReason = computed(() => '无主体档案维护权限（需要 subject.profile.edit）')
const canDeactivateSubject = computed(() => canManageStatus.value && profile.value?.activeFlag !== false && profile.value?.deletedFlag !== true)
const canRestoreSubject = computed(() => canManageStatus.value && profile.value?.activeFlag === false && profile.value?.deletedFlag !== true)
const canDeleteSubject = computed(() => {
  const mergeStatus = String(profile.value?.mergeStatus || 'NORMAL').trim().toUpperCase()
  return canManageStatus.value && !['MERGED_FROM', 'MERGED_TO'].includes(mergeStatus) && profile.value?.deletedFlag !== true
})

const SUBJECT_ERROR_LABELS: Record<string, string> = {
  MISSING_TEAM_CONTEXT: '请先选择当前团队',
  SUBJECT_FORBIDDEN: '当前团队无权访问该主体',
  SUBJECT_NOT_FOUND: '未找到当前团队可见的主体记录',
  SUBJECT_DELETE_BLOCKED: '主体已被业务引用，不能删除，只能停用',
  SUBJECT_UNAVAILABLE: '该主体当前不可用于新建或复用',
  PRECHECK_TOKEN_REQUIRED: '删除前必须先执行后端预检',
  PRECHECK_TOKEN_INVALID: '删除预检已失效，请重新预检',
  PRECHECK_TOKEN_INACTIVE: '删除预检已失效，请重新预检',
  PRECHECK_TOKEN_EXPIRED: '删除预检已过期，请重新预检',
  PRECHECK_TOKEN_STALE: '预检完成后引用状态已变化，请重新预检',
  PRECHECK_TOKEN_TEAM_MISMATCH: '当前团队与预检团队不一致，请重新预检',
}

function resolveApiErrorMessage(errorLike: any, fallback: string) {
  const body = errorLike?.response?.data || {}
  if (body.code && SUBJECT_ERROR_LABELS[body.code]) return SUBJECT_ERROR_LABELS[body.code]
  return body.message || errorLike?.message || fallback
}

function mapProfileToForm(p: SubjectProfile) {
  editForm.name = p.name || ''
  editForm.subjectType = (p.subjectType || 'NATURAL_PERSON') as SubjectTypeLv1
  editForm.subjectNo = p.subjectNo || ''
  editForm.idNumber = p.idNumber || ''
  editForm.unifiedSocialCreditCode = p.unifiedSocialCreditCode || ''
  editForm.anchorId = p.anchorId || ''
  editForm.contactMobile = p.contactMobile || ''
  editForm.contactPhone = p.contactPhone || ''
  editForm.contactEmail = p.contactEmail || ''
  editForm.contactWechat = p.contactWechat || ''
  editForm.contactAddress = p.contactAddress || ''
  editForm.residenceAddress = p.residenceAddress || ''
  editForm.note = p.note || ''
  editForm.tagsText = (p.tags || []).join('、')
  editForm.changeReason = ''
}

function openEditDrawer(focusField?: string) {
  if (!canEditProfile.value || !profile.value) return
  mapProfileToForm(profile.value)
  editFocusField.value = focusField || ''
  showEditDrawer.value = true
  showMoreMenu.value = false
}

function closeEditDrawer() {
  if (saving.value) return
  showEditDrawer.value = false
}

function handleTeamChange(event: Event) {
  updateCurrentTeam((event.target as HTMLSelectElement).value)
}

function confidenceLabel(value?: string | null) {
  const map: Record<string, string> = {
    HIGH: '高置信',
    MEDIUM: '中置信',
    LOW: '低置信',
  }
  return map[String(value || '').trim().toUpperCase()] || '中置信'
}

function sourceTypeLabel(value?: string | null) {
  const normalized = String(value || '').trim().toUpperCase()
  if (!normalized) return '未填写'
  return INFO_SOURCE_LABELS[normalized as keyof typeof INFO_SOURCE_LABELS] || '系统来源待映射'
}

function liabilityTypeLabel(value?: string | null) {
  const map: Record<string, string> = {
    JOINT: '连带责任',
    GENERAL: '一般责任',
    SUPPLEMENTAL: '补充责任',
    GUARANTEE: '担保责任',
  }
  const normalized = String(value || '').trim().toUpperCase()
  return map[normalized] || '责任类型待补充'
}

function recommendedActionLabel(value?: string | null) {
  const map: Record<string, string> = {
    HARD_DELETE: '可直接删除',
    DEACTIVATE: '建议改为停用',
    MANUAL_REVIEW: '需人工复核',
  }
  return map[String(value || '').trim().toUpperCase()] || '请复核后处理'
}

function parseTags(text: string): string[] {
  return String(text || '')
    .split(/[、,，;；\n]+/)
    .map(s => s.trim())
    .filter(Boolean)
}

function validateForm(): string[] {
  const errs: string[] = []
  if (!editForm.name.trim()) errs.push('主体名称不能为空')
  if (editForm.contactMobile && !/^1\d{10}$/.test(editForm.contactMobile.trim())) errs.push('手机号格式不正确')
  if (editForm.contactPhone && !/^[0-9+()\-\s]{6,20}$/.test(editForm.contactPhone.trim())) errs.push('电话格式不正确')
  if (editForm.contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editForm.contactEmail.trim())) errs.push('邮箱格式不正确')
  if (editForm.idNumber && !/(^\d{15}$)|(^\d{17}[\dXx]$)/.test(editForm.idNumber.trim())) errs.push('公民身份号码格式不正确')
  if (editForm.unifiedSocialCreditCode && !/^[0-9A-Z]{18}$/.test(editForm.unifiedSocialCreditCode.trim().toUpperCase())) errs.push('统一社会信用代码格式不正确')
  return errs
}

async function saveSubject() {
  if (!profile.value || !canEditProfile.value) return
  const errs = validateForm()
  if (errs.length > 0) {
    toast.error(errs[0] || '表单校验失败')
    return
  }

  saving.value = true
  try {
    await subjectApi.update(profile.value.subjectId, {
      name: editForm.name.trim(),
      subjectType: editForm.subjectType,
      idNumber: editForm.idNumber.trim() || undefined,
      unifiedSocialCreditCode: editForm.unifiedSocialCreditCode.trim().toUpperCase() || undefined,
      anchorId: canEditAnchor.value ? (editForm.anchorId.trim() || undefined) : undefined,
      contactMobile: editForm.contactMobile.trim() || undefined,
      contactPhone: editForm.contactPhone.trim() || undefined,
      contactEmail: editForm.contactEmail.trim() || undefined,
      contactWechat: editForm.contactWechat.trim() || undefined,
      contactAddress: editForm.contactAddress.trim() || undefined,
      residenceAddress: editForm.residenceAddress.trim() || undefined,
      note: editForm.note.trim() || undefined,
      tags: parseTags(editForm.tagsText),
      changeReason: editForm.changeReason.trim() || undefined,
    })

    toast.success('主体档案已保存')
    showEditDrawer.value = false
    await loadData()
  } catch (e: any) {
    toast.error(resolveApiErrorMessage(e, '保存失败'))
  } finally {
    saving.value = false
  }
}

async function loadChangeLogs() {
  if (!profile.value) return
  if (!canViewLogs.value) {
    toast.error('无权查看变更记录')
    return
  }
  logLoading.value = true
  logError.value = ''
  showLogDrawer.value = true
  try {
    const data = await subjectApi.listChangeLogs(profile.value.subjectId, { pageNo: 1, pageSize: 100 })
    changeLogs.value = data.items || []
  } catch (e: any) {
    changeLogs.value = []
    logError.value = resolveApiErrorMessage(e, '加载变更记录失败')
  } finally {
    logLoading.value = false
  }
}

function openGovernanceDialog(action: 'deactivate' | 'restore' | 'delete') {
  governanceAction.value = action
  governanceReason.value = ''
  governanceError.value = ''
  deletePrecheckResult.value = null
  showGovernanceDialog.value = true
  showMoreMenu.value = false
}

function closeGovernanceDialog() {
  if (governanceSubmitting.value || deletePrecheckLoading.value) return
  showGovernanceDialog.value = false
  governanceError.value = ''
  governanceReason.value = ''
  deletePrecheckResult.value = null
}

function switchDeleteToDeactivate() {
  governanceAction.value = 'deactivate'
  governanceReason.value = governanceReason.value || '删除预检发现业务引用，按建议改为停用'
  governanceError.value = ''
  deletePrecheckResult.value = null
}

async function runDeletePrecheck() {
  if (!profile.value || !canDeleteSubject.value) return
  deletePrecheckLoading.value = true
  governanceError.value = ''
  try {
    deletePrecheckResult.value = await subjectApi.deletePrecheck(profile.value.subjectId, governanceReason.value.trim() || undefined)
  } catch (e: any) {
    deletePrecheckResult.value = null
    governanceError.value = resolveApiErrorMessage(e, '删除预检失败')
  } finally {
    deletePrecheckLoading.value = false
  }
}

async function submitGovernanceAction() {
  if (!profile.value) return
  governanceSubmitting.value = true
  governanceError.value = ''
  try {
    if (governanceAction.value === 'deactivate') {
      await subjectApi.deactivate(profile.value.subjectId, governanceReason.value.trim() || undefined)
      toast.success('主体已停用，新建案件和案件内添加主体将不再复用该主体')
      showGovernanceDialog.value = false
      await loadData()
      return
    }
    if (governanceAction.value === 'restore') {
      await subjectApi.restore(profile.value.subjectId, governanceReason.value.trim() || undefined)
      toast.success('主体已恢复，可重新参与新增案件和维护流程')
      showGovernanceDialog.value = false
      await loadData()
      return
    }
    const precheckToken = String(deletePrecheckResult.value?.precheckToken || '').trim()
    if (!precheckToken) {
      governanceError.value = '请先执行删除预检'
      return
    }
    await subjectApi.removeSubject(profile.value.subjectId, {
      precheckToken,
      reason: governanceReason.value.trim() || undefined,
    })
    toast.success('主体已删除')
    showGovernanceDialog.value = false
    router.push({ name: 'subjects' })
  } catch (e: any) {
    governanceError.value = resolveApiErrorMessage(e, governanceAction.value === 'delete' ? '删除失败' : '状态变更失败')
    if (governanceAction.value !== 'delete') {
      toast.error(governanceError.value)
    }
  } finally {
    governanceSubmitting.value = false
  }
}

function goCase(caseId: string) { router.push(`/app/cases/${caseId}/detail?tab=workbench&workspace=workbench`) }
function goSubject(sid: string) { router.push({ name: 'subject-profile', params: { subjectId: sid } }) }

function fmtDate(v?: string | null) {
  if (!v) return '未填写'
  try { return new Date(v).toLocaleString() } catch { return String(v) }
}
function showValue(v?: string | number | boolean | Record<string, unknown> | unknown[] | null) {
  if (v === undefined || v === null || String(v).trim() === '') return '未填写'
  if (typeof v === 'object') {
    try {
      return JSON.stringify(v)
    } catch {
      return '已记录复杂内容'
    }
  }
  return String(v)
}

function resolvePlatformPersonTypeCode(subjectType?: string, subjectTypeLv2?: string) {
  const lv1 = String(subjectType || '').trim().toUpperCase()
  const lv2 = String(subjectTypeLv2 || '').trim().toUpperCase()

  if (lv1 === 'NATURAL_PERSON') return 'PERSON_NATURAL'
  if (lv1 === 'UNINCORPORATED_ORG') return 'PERSON_ORGANIZATION'
  if (lv1 !== 'LEGAL_PERSON') return ''
  if (lv2 === 'LP_SPECIAL_GOV_ORGAN') return 'PERSON_GOVERNMENT'
  if (lv2.startsWith('LP_PROFIT_')) return 'PERSON_ENTERPRISE'
  if (lv2) return 'PERSON_ORGANIZATION'
  return ''
}

const personTypeDictByCode = computed(() => {
  return new Map(personTypeDict.value.map(item => [String(item.code || '').trim().toUpperCase(), item]))
})

const procedureRoleDictByCode = computed(() => {
  return new Map(procedureRoleDict.value.map(item => [String(item.code || '').trim().toUpperCase(), item]))
})

const relationTagDictByCode = computed(() => {
  return new Map(relationTagDict.value.map(item => [String(item.code || '').trim().toUpperCase(), item]))
})

const currentPlatformPersonTypeCode = computed(() => {
  if (!profile.value) return ''
  return resolvePlatformPersonTypeCode(profile.value.subjectType, profile.value.subjectTypeLv2)
})

const currentPlatformPersonType = computed(() => {
  const code = currentPlatformPersonTypeCode.value
  if (!code) return null
  return personTypeDictByCode.value.get(code) || null
})

const currentPlatformPersonTypeNote = computed(() => {
  if (!profile.value) return ''
  if (currentPlatformPersonType.value) return currentPlatformPersonType.value.description || ''
  if (currentPlatformPersonTypeCode.value) return '平台实体类型尚未完成中文映射，请联系平台字典维护'
  if (profile.value.subjectType === 'LEGAL_PERSON') {
    return '当前主体缺少二级类型，暂无法在平台“企业主体 / 机关单位 / 其他组织”之间精确映射。'
  }
  return '当前主体暂未匹配到平台实体类型。'
})

function typeLabel(t: string) { return (SUBJECT_TYPE_LV1_LABELS as any)[t] || t }
function typeIcon(t: string) {
  if (t === 'NATURAL_PERSON') return '👤'
  if (t === 'UNINCORPORATED_ORG') return '🏛️'
  return '🏢'
}

function resolveDictItemName(code: string | undefined | null, dictMap: Map<string, { name?: string }>) {
  const normalized = String(code || '').trim().toUpperCase()
  if (!normalized) return ''
  return String(dictMap.get(normalized)?.name || '').trim()
}

function roleLabel(cr: CaseSubjectRelation) {
  const dictLabel = resolveDictItemName(cr.caseRoleCode || cr.roleInCase, procedureRoleDictByCode.value)
  if (dictLabel) return dictLabel
  if (String(cr.caseRoleNameOverride || '').trim()) return String(cr.caseRoleNameOverride || '').trim()
  return '未配置平台角色'
}

function displayProcedureRoleText(cr: CaseSubjectRelation) {
  const roleCodes = (Array.isArray(cr.procedureRoles) ? cr.procedureRoles : [])
    .map(item => String(item?.procedureRoleCode || '').trim())
    .filter(Boolean)
  const normalizedCodes = (roleCodes.length > 0 ? roleCodes : [String(cr.procedureRoleCode || '').trim()])
    .map(code => resolveDictItemName(code, procedureRoleDictByCode.value))
    .filter(Boolean)
  return Array.from(new Set(normalizedCodes)).join(' / ')
}

function displayRelationTagLabels(cr: CaseSubjectRelation) {
  return Array.from(new Set(
    (Array.isArray(cr.relationTags) ? cr.relationTags : [])
      .map(tag => resolveDictItemName(tag, relationTagDictByCode.value))
      .filter(Boolean)
  ))
}

const convertingRelation = computed(() => {
  if (!convertingRelationId.value) return null
  return caseRelations.value.find(item => item.relationId === convertingRelationId.value) || null
})

function openConvertRoleDialog(relation: CaseSubjectRelation) {
  convertingRelationId.value = relation.relationId
  convertForm.targetRoleCode = 'RELATED_PERSON'
  convertForm.remark = ''
  convertRoleError.value = ''
  showConvertRoleDialog.value = true
}

function closeConvertRoleDialog() {
  if (convertingRole.value) return
  showConvertRoleDialog.value = false
  convertRoleError.value = ''
}

async function submitConvertRole() {
  const relation = convertingRelation.value
  if (!relation) {
    convertRoleError.value = '未找到当前案件关系，请刷新页面后重试'
    return
  }
  const relationSubjectId = String(
    relation.subjectId || profile.value?.subjectId || subjectId.value || ''
  ).trim()
  if (!relationSubjectId) {
    convertRoleError.value = '未找到主体标识，请刷新页面后重试'
    return
  }
  const targetRoleCode = String(convertForm.targetRoleCode || '').trim()
  if (!targetRoleCode) {
    convertRoleError.value = '请选择目标角色'
    return
  }

  convertingRole.value = true
  convertRoleError.value = ''
  try {
    const result = await caseSubjectApi.convertRole(relation.caseId, relationSubjectId, {
      sourceRelationId: relation.relationId,
      targetRoleCode,
      remark: String(convertForm.remark || '').trim() || undefined,
    })
    toast.success(result?.roleDisplayChinese ? `角色已调整为${result.roleDisplayChinese}` : '案件角色调整成功')
    showConvertRoleDialog.value = false
    window.dispatchEvent(new CustomEvent('case-subject-role-converted', { detail: { caseId: relation.caseId, subjectId: relationSubjectId } }))
    await loadData()
  } catch (e: any) {
    convertRoleError.value = e?.message || '角色调整失败'
  } finally {
    convertingRole.value = false
  }
}

function methodLabel(t: string) {
  const map: Record<string, string> = {
    COURT_HEARING: '开庭', PHONE_CALL: '电话', IN_PERSON: '当面', DOCUMENT: '文书', EMAIL: '邮件', MEDIATION: '调解', EXECUTION: '执行',
  }
  return map[t] || t
}
function statusLabel(s: string) {
  const map: Record<string, string> = { COMPLETED: '已完结', PENDING: '待处理', FOLLOW_UP: '需跟进', CANCELLED: '已取消' }
  return map[s] || s
}

const displayName = computed(() => profile.value?.name || '...')
const displayType = computed(() => profile.value ? typeLabel(profile.value.subjectType) : '')
const displayIcon = computed(() => profile.value ? typeIcon(profile.value.subjectType) : '👤')
const riskLabel = computed(() => confidenceLabel(profile.value?.dataConfidenceLevel))
const activeLabel = computed(() => profile.value?.activeFlag === false ? '已停用' : '可用')
const activeClass = computed(() => profile.value?.activeFlag === false ? 'status-tag status-tag--inactive' : 'status-tag status-tag--active')
const hiddenTagCodes = new Set(['ACTIVE', 'INACTIVE', 'DISABLED', 'HIGH', 'MEDIUM', 'LOW', 'NORMAL', 'MERGED_FROM', 'MERGED_TO'])
const tags = computed(() => {
  const t1 = partyProfile.value?.styleTags || []
  const t2 = profile.value?.tags || []
  return Array.from(new Set([...t1, ...t2].filter(Boolean))).filter(tag => !hiddenTagCodes.has(String(tag || '').trim().toUpperCase()))
})

const collabTotal = computed(() => partyProfile.value?.collabStats?.totalRecords || 0)
const fundTotal = computed(() => partyProfile.value?.fundSummary?.totalAmount || 0)
const fundCount = computed(() => partyProfile.value?.fundSummary?.txCount || 0)
const assetTotal = computed(() => partyProfile.value?.assetSummary?.totalCount || 0)
const assetValue = computed(() => partyProfile.value?.assetSummary?.totalValue || 0)
const assetControlled = computed(() => partyProfile.value?.assetSummary?.controlledCount || 0)
const assetItems = computed(() => partyProfile.value?.assetSummary?.items || [])
const relatedSubjects = computed(() => partyProfile.value?.relatedSubjects || [])
const timelineEvents = computed(() => partyProfile.value?.timeline || [])
const assetControlRate = computed(() => {
  if (!assetTotal.value) return 0
  return Math.round((assetControlled.value / assetTotal.value) * 100)
})

function formatSubjectLedgerAmount(value: number | null | undefined, empty = '未填写') {
  const amount = Number(value || 0)
  if (!amount) return empty
  return `¥${amount.toLocaleString('zh-CN')}`
}

const subjectDashboardMetrics = computed(() => [
  {
    key: 'cases',
    label: '关联案件',
    value: String(profile.value?.caseCount || 0),
    note: currentTeam.value ? `${currentTeam.value.teamName} 可见案件数` : '当前团队可见案件数量',
  },
  {
    key: 'assets',
    label: '财产线索',
    value: String(assetTotal.value),
    note: '主体名下已关联财产记录',
  },
  {
    key: 'assetValue',
    label: '财产估值',
    value: formatSubjectLedgerAmount(assetValue.value),
    note: '按当前财产台账累计估值',
  },
  {
    key: 'collab',
    label: '协作记录',
    value: String(collabTotal.value),
    note: '跨案件协作与触达留痕',
  },
  {
    key: 'funds',
    label: '还款总额',
    value: formatSubjectLedgerAmount(fundTotal.value),
    note: fundCount.value > 0 ? `共 ${fundCount.value} 笔资金记录` : '暂无资金记录',
  },
  {
    key: 'status',
    label: '档案状态',
    value: activeLabel.value,
    note: `数据置信：${riskLabel.value}`,
    tone: profile.value?.activeFlag === false ? 'warning' : 'success',
  },
])

const assetDashboardMetrics = computed(() => [
  {
    key: 'assetTotal',
    label: '财产总数',
    value: String(assetTotal.value),
    note: '当前主体名下财产条目',
  },
  {
    key: 'assetValue',
    label: '估值合计',
    value: formatSubjectLedgerAmount(assetValue.value),
    note: '按登记估值汇总',
  },
  {
    key: 'assetControlled',
    label: '已控制',
    value: String(assetControlled.value),
    note: assetControlled.value > 0 ? '已进入冻结/查封/控制' : '尚未形成控制动作',
    tone: assetControlled.value > 0 ? 'success' : undefined,
  },
  {
    key: 'assetControlRate',
    label: '控制率',
    value: `${assetControlRate.value}%`,
    note: assetTotal.value > 0 ? '已控制财产 / 财产总数' : '暂无财产可统计',
    tone: assetControlRate.value > 0 ? 'success' : undefined,
  },
])

function controlStatusLabel(s: string) {
  const map: Record<string, string> = { DISCOVERED: '已发现', FROZEN: '已冻结', SEIZED: '已查封', SEALED: '已扣押', CONTROLLED: '已控制', RELEASED: '已解除', DISPOSED: '已处置' }
  return map[s] || s
}
function controlStatusColor(s: string) {
  if (['FROZEN', 'SEIZED', 'SEALED', 'CONTROLLED'].includes(s)) return '#16a34a'
  if (s === 'DISPOSED') return '#6366f1'
  if (s === 'RELEASED') return '#d97706'
  return '#6b7280'
}
function sourceIcon(s: string) { return s === 'collab' ? '📞' : s === 'fund' ? '💰' : '🏠' }
function sourceLabel(s: string) { return s === 'collab' ? '协作记录' : s === 'fund' ? '资金交易' : '财产变动' }

function performRating() {
  if (!partyProfile.value) return { level: '不明', color: '#6b7280', bg: 'rgba(107,114,128,0.1)' }
  const at = assetTotal.value
  const av = assetValue.value
  const ac = assetControlled.value
  const ft = fundTotal.value
  if (av > 500000 && ac > 0 && ft > 0) return { level: '高', color: '#16a34a', bg: 'rgba(22,163,74,0.1)' }
  if (av > 100000 || ft > 0 || at > 2) return { level: '中', color: '#d97706', bg: 'rgba(217,119,6,0.1)' }
  if (at > 0 || ft > 0) return { level: '低', color: '#ef4444', bg: 'rgba(239,68,68,0.1)' }
  return { level: '不明', color: '#6b7280', bg: 'rgba(107,114,128,0.1)' }
}

function fillField(field: string) {
  openEditDrawer(field)
}

async function loadData() {
  loading.value = true
  error.value = ''
  try {
    await ensureTeamScopeReady()
    teamScopeReady.value = true
    const [p, rels, pp, personTypes, procedureRoles, relationTags] = await Promise.all([
      subjectApi.getProfile(subjectId.value),
      subjectApi.listCaseRelations(subjectId.value),
      apiClient.get<ApiResponse<PartyProfile>>(`/api/tenant/party-profiles/${subjectId.value}`).then(r => r.data.data).catch(() => null),
      dictApi.listPersonTypes(),
      dictApi.listCaseStatusDict('CASE_PROCEDURE_ROLE'),
      dictApi.listCaseStatusDict('SUBJECT_RELATION_TAG'),
    ])
    profile.value = p
    caseRelations.value = rels
    partyProfile.value = pp
    personTypeDict.value = personTypes
    procedureRoleDict.value = procedureRoles
    relationTagDict.value = relationTags
  } catch (e: any) {
    profile.value = null
    caseRelations.value = []
    partyProfile.value = null
    error.value = resolveApiErrorMessage(e, '加载失败')
  } finally {
    loading.value = false
  }
}

function clickPlaceholderAction(name: string) {
  showMoreMenu.value = false
  toast.info(`${name}功能预留中`) 
}

watch(subjectId, () => {
  loadData()
})

watch(currentTeamId, (nextValue, previousValue) => {
  if (!teamScopeReady.value || nextValue === previousValue) return
  loadData()
})
onMounted(loadData)
</script>

<template>
  <div class="subject-detail-page theme-ops-density theme-workbench-ledger">
    <BusinessBackButton class="btn-back" />

    <div v-if="loading" class="loading-hint">加载中...</div>
    <div v-else-if="error" class="error-hint">{{ error }}</div>

    <template v-else-if="profile">
      <div class="profile-header">
        <div class="ph-left">
          <div class="ph-avatar">{{ displayIcon }}</div>
          <div class="ph-info">
            <h1>
              {{ displayName }}
              <span class="type-badge">{{ displayType }}</span>
            </h1>
            <p class="anchor">锚点ID：{{ showValue(profile.anchorId) }}</p>
            <p class="ph-contact">
              手机：{{ showValue(profile.contactMobile) }}
              <span> · 电话：{{ showValue(profile.contactPhone) }}</span>
              <span> · 邮箱：{{ showValue(profile.contactEmail) }}</span>
            </p>
          </div>
        </div>

        <div class="ph-right">
          <div class="status-wrap">
            <span class="status-tag status-tag--risk">{{ riskLabel }}</span>
            <span :class="activeClass">{{ activeLabel }}</span>
          </div>
          <label v-if="teamOptions.length" class="team-scope-control">
            <span>当前团队</span>
            <select class="team-select" :value="currentTeamId" :disabled="teamLoading" @change="handleTeamChange">
              <option v-for="team in teamOptions" :key="team.teamId" :value="team.teamId">{{ team.teamName }}</option>
            </select>
          </label>
          <div v-if="currentTeam" class="team-scope-caption">仅展示 {{ currentTeam.teamName }} 可见的主体、案件与留痕</div>
          <div class="header-actions">
            <WorkbenchActionButton
              :disabled="!canEditProfile"
              :title="canEditProfile ? '编辑主体' : noEditReason"
              size="sm"
              @click="openEditDrawer()"
            >
              编辑主体
            </WorkbenchActionButton>
            <div class="more-wrap">
              <button class="btn-more" @click="showMoreMenu = !showMoreMenu">更多 ▾</button>
              <div v-if="showMoreMenu" class="more-menu">
                <button @click="loadChangeLogs" :disabled="!canViewLogs">查看变更记录</button>
                <button v-if="profile.activeFlag !== false" @click="openGovernanceDialog('deactivate')" :disabled="!canDeactivateSubject">停用主体</button>
                <button v-else @click="openGovernanceDialog('restore')" :disabled="!canRestoreSubject">恢复主体</button>
                <button @click="openGovernanceDialog('delete')" :disabled="!canDeleteSubject">删除预检与删除</button>
              </div>
            </div>
          </div>
          <div class="style-tags">
            <span v-for="t in tags" :key="t" class="style-tag">{{ t }}</span>
          </div>
        </div>
      </div>

      <WorkbenchDashboardStrip class="subject-dashboard" :metrics="subjectDashboardMetrics" />

      <div class="tab-bar">
        <button :class="{ active: activeTab === 'basic' }" @click="activeTab = 'basic'">基本信息</button>
        <button :class="{ active: activeTab === 'cases' }" @click="activeTab = 'cases'">案件关系</button>
        <button :class="{ active: activeTab === 'assets' }" @click="activeTab = 'assets'">财产总览</button>
        <button :class="{ active: activeTab === 'relations' }" @click="activeTab = 'relations'">关系图谱</button>
        <button :class="{ active: activeTab === 'timeline' }" @click="activeTab = 'timeline'">事件时间线</button>
        <button :class="{ active: activeTab === 'perform' }" @click="activeTab = 'perform'">履行评估</button>
      </div>

      <div v-if="activeTab === 'basic'" class="tab-content">
        <div class="info-grid">
          <div class="info-section">
            <h3>基本信息</h3>
            <div class="info-row"><span>主体名称</span><span>{{ showValue(profile.name) }}</span></div>
            <div class="info-row"><span>主体类型</span><span>{{ typeLabel(profile.subjectType) }}</span></div>
            <div class="info-row info-row--platform-type">
              <span>平台实体类型</span>
              <span class="platform-type-value">
                <template v-if="currentPlatformPersonType">
                  <strong>{{ currentPlatformPersonType.name }}</strong>
                </template>
                <template v-else>{{ currentPlatformPersonTypeNote }}</template>
              </span>
            </div>
            <div class="info-row"><span>主体编号</span><span>{{ profile.subjectNo || '待补号' }}</span></div>
            <div class="info-row"><span>公民身份号码</span><span>{{ showValue(profile.idNumberMasked || profile.idNumber) }}</span></div>
            <div class="info-row"><span>统一社会信用代码</span><span>{{ showValue(profile.unifiedSocialCreditCode) }}</span></div>
            <div class="info-row"><span>锚点ID</span><span>{{ showValue(profile.anchorId) }}</span></div>
            <div class="info-row"><span>备注</span><span>{{ showValue(profile.note) }}</span></div>
          </div>

          <div class="info-section">
            <div class="section-head">
              <h3>联系方式</h3>
              <button v-if="canEditProfile" class="section-link" @click="openEditDrawer('contactMobile')">编辑</button>
            </div>
            <div class="info-row">
              <span>手机</span>
              <span v-if="profile.contactMobile">{{ profile.contactMobile }}</span>
              <span v-else class="missing">未填写 <button v-if="canEditProfile" class="link-fill" @click="fillField('contactMobile')">补充</button></span>
            </div>
            <div class="info-row">
              <span>电话</span>
              <span v-if="profile.contactPhone">{{ profile.contactPhone }}</span>
              <span v-else class="missing">未填写 <button v-if="canEditProfile" class="link-fill" @click="fillField('contactPhone')">补充</button></span>
            </div>
            <div class="info-row">
              <span>邮箱</span>
              <span v-if="profile.contactEmail">{{ profile.contactEmail }}</span>
              <span v-else class="missing">未填写 <button v-if="canEditProfile" class="link-fill" @click="fillField('contactEmail')">补充</button></span>
            </div>
            <div class="info-row">
              <span>微信</span>
              <span v-if="profile.contactWechat">{{ profile.contactWechat }}</span>
              <span v-else class="missing">未填写 <button v-if="canEditProfile" class="link-fill" @click="fillField('contactWechat')">补充</button></span>
            </div>
          </div>

          <div class="info-section">
            <div class="section-head">
              <h3>地址信息</h3>
              <button v-if="canEditProfile" class="section-link" @click="openEditDrawer('contactAddress')">编辑</button>
            </div>
            <div class="info-row">
              <span>通讯地址</span>
              <span v-if="profile.contactAddress" class="long-text">{{ profile.contactAddress }}</span>
              <span v-else class="missing">未填写 <button v-if="canEditProfile" class="link-fill" @click="fillField('contactAddress')">补充</button></span>
            </div>
            <div class="info-row">
              <span>送达地址</span>
              <span v-if="profile.residenceAddress" class="long-text">{{ profile.residenceAddress }}</span>
              <span v-else class="missing">未填写 <button v-if="canEditProfile" class="link-fill" @click="fillField('residenceAddress')">补充</button></span>
            </div>
          </div>

          <div class="info-section">
            <div class="section-head">
              <h3>数据溯源</h3>
              <button v-if="canViewLogs" class="section-link" @click="loadChangeLogs">查看变更记录</button>
            </div>
            <div class="info-row"><span>信息来源</span><span>{{ sourceTypeLabel(profile.sourceType) }}</span></div>
            <div class="info-row"><span>置信等级</span><span>{{ confidenceLabel(profile.dataConfidenceLevel) }}</span></div>
            <div class="info-row"><span>最后核实</span><span>{{ fmtDate(profile.latestVerifiedAt) }}</span></div>
            <div class="info-row"><span>创建时间</span><span>{{ fmtDate(profile.createdAt) }}</span></div>
            <div class="info-row"><span>更新时间</span><span>{{ fmtDate(profile.updatedAt) }}</span></div>
          </div>
        </div>
      </div>

      <div v-if="activeTab === 'cases'" class="tab-content">
        <div class="module-toolbar">
          <span>案件关系维护（角色调整将保留历史关系并新增生效关系）</span>
        </div>
        <div v-for="cr in caseRelations" :key="cr.relationId" class="case-card" @click="goCase(cr.caseId)">
          <div class="cc-head">
            <span class="cc-role">{{ roleLabel(cr) }}</span>
            <span class="cc-name">{{ cr.subjectName || profile.name }}</span>
          </div>
          <div class="cc-meta">
            <span v-if="cr.liabilityType" class="cc-badge">{{ liabilityTypeLabel(cr.liabilityType) }}</span>
            <span v-if="cr.obligationAmount" class="cc-amount">¥{{ cr.obligationAmount.toLocaleString() }}</span>
            <span v-if="cr.isCoreTarget" class="cc-core">核心标的</span>
          </div>
          <div v-if="displayProcedureRoleText(cr) || displayRelationTagLabels(cr).length" class="cc-extra">
            <span v-if="displayProcedureRoleText(cr)" class="cc-chip cc-chip--procedure">{{ displayProcedureRoleText(cr) }}</span>
            <span v-for="tag in displayRelationTagLabels(cr)" :key="`${cr.relationId}-${tag}`" class="cc-chip cc-chip--tag">{{ tag }}</span>
          </div>
          <div class="cc-actions">
            <button class="section-link" type="button" @click.stop="openConvertRoleDialog(cr)">调整案件角色</button>
          </div>
          <div class="cc-go">前往案件 →</div>
        </div>
        <div v-if="!caseRelations.length" class="empty-sm">暂无关联案件记录</div>
      </div>

      <div v-if="activeTab === 'assets'" class="tab-content">
        <div class="module-toolbar">
          <span>财产总览</span>
          <WorkbenchActionButton variant="secondary" size="sm" @click="clickPlaceholderAction('新增财产线索')">新增（预留）</WorkbenchActionButton>
        </div>
        <template v-if="assetItems.length">
          <WorkbenchDashboardStrip class="asset-dashboard" :metrics="assetDashboardMetrics" />
          <div class="asset-list">
            <div v-for="a in assetItems" :key="a.id" class="asset-row">
              <div class="ar-name">{{ a.assetName }}</div>
              <div class="ar-type">{{ a.level1Name }} / {{ a.level2Name }}</div>
              <div class="ar-value">{{ a.estimatedValue ? '¥' + Number(a.estimatedValue).toLocaleString() : '未填写' }}</div>
              <div class="ar-status" :style="{ color: controlStatusColor(a.controlStatus) }">{{ controlStatusLabel(a.controlStatus) }}</div>
            </div>
          </div>
        </template>
        <div v-else class="empty-sm">暂无该主体名下的财产记录</div>
      </div>

      <div v-if="activeTab === 'relations'" class="tab-content">
        <template v-if="relatedSubjects.length">
          <div class="relation-graph">
            <div class="rg-center">
              <div class="rg-node center-node">{{ displayIcon }}<br/>{{ displayName }}</div>
            </div>
            <div class="rg-related">
              <div v-for="(rs, idx) in relatedSubjects" :key="rs.subjectId + '-' + idx" class="rg-link-card" @click="goSubject(rs.subjectId)">
                <div class="rlc-icon">{{ rs.subjectKind === 'NATURAL_PERSON' ? '👤' : '🏢' }}</div>
                <div class="rlc-info">
                  <div class="rlc-name">{{ rs.name }}</div>
                  <div class="rlc-role">{{ rs.roleInCase || '关联主体' }}</div>
                </div>
                <span class="rlc-arrow">→</span>
              </div>
            </div>
          </div>
        </template>
        <div v-else class="empty-sm">暂无关联主体（同案件中的其他主体将显示在此处）</div>
      </div>

      <div v-if="activeTab === 'timeline'" class="tab-content">
        <template v-if="partyProfile">
          <div class="tl-summary">
            <div class="tls-item"><span class="tls-num">{{ collabTotal }}</span><span>协作记录</span></div>
            <div class="tls-item"><span class="tls-num">{{ fundCount }}</span><span>资金往来</span></div>
            <div class="tls-item"><span class="tls-num">{{ assetTotal }}</span><span>财产变动</span></div>
          </div>
          <div class="dist-row" v-if="partyProfile.collabStats.methods.length || partyProfile.collabStats.statuses.length">
            <div class="dist-card" v-if="partyProfile.collabStats.methods.length">
              <h3>沟通方式分布</h3>
              <div v-for="d in partyProfile.collabStats.methods" :key="d.type" class="bar-item">
                <span class="bar-label">{{ methodLabel(d.type) }}</span>
                <div class="bar-track"><div class="bar-fill" :style="{ width: (d.count / (collabTotal || 1) * 100) + '%' }"></div></div>
                <span class="bar-count">{{ d.count }}</span>
              </div>
            </div>
            <div class="dist-card" v-if="partyProfile.collabStats.statuses.length">
              <h3>结果状态分布</h3>
              <div v-for="d in partyProfile.collabStats.statuses" :key="d.status" class="bar-item">
                <span class="bar-label">{{ statusLabel(d.status) }}</span>
                <div class="bar-track"><div class="bar-fill" :style="{ width: (d.count / (collabTotal || 1) * 100) + '%' }"></div></div>
                <span class="bar-count">{{ d.count }}</span>
              </div>
            </div>
          </div>
          <div class="timeline-list" v-if="timelineEvents.length">
            <div v-for="ev in timelineEvents" :key="ev.id" class="tl-item">
              <div class="tl-dot" :style="{ background: ev.source === 'collab' ? '#6366f1' : ev.source === 'fund' ? '#16a34a' : '#d97706' }"></div>
              <div class="tl-body">
                <div class="tl-head">
                  <span class="tl-source">{{ sourceIcon(ev.source) }} {{ sourceLabel(ev.source) }}</span>
                  <span class="tl-date">{{ ev.event_date ? fmtDate(ev.event_date) : '未填写' }}</span>
                </div>
                <div class="tl-summary">{{ ev.summary || '未填写' }}</div>
                <span v-if="ev.caseId" class="tl-case-link" @click="goCase(ev.caseId)">查看项目 →</span>
              </div>
            </div>
          </div>
          <div v-else class="empty-sm">暂无该主体的事件记录</div>
        </template>
        <div v-else class="empty-sm">暂无协作记录</div>
      </div>

      <div v-if="activeTab === 'perform'" class="tab-content">
        <template v-if="partyProfile">
          <div class="perf-rating-card" :style="{ background: performRating().bg, borderColor: performRating().color }">
            <div class="prc-level" :style="{ color: performRating().color }">{{ performRating().level }}</div>
            <div class="prc-label">履行能力综合评级</div>
          </div>
          <div class="perform-grid">
            <div class="perform-card"><div class="pc-emoji">🏦</div><div class="pc-num">{{ assetTotal }}</div><div class="pc-label">财产线索</div></div>
            <div class="perform-card"><div class="pc-emoji">💰</div><div class="pc-num">¥{{ assetValue.toLocaleString() }}</div><div class="pc-label">资产估值</div></div>
            <div class="perform-card"><div class="pc-emoji">🔒</div><div class="pc-num">{{ assetControlled }}</div><div class="pc-label">已控制</div></div>
            <div class="perform-card"><div class="pc-emoji">💵</div><div class="pc-num">¥{{ fundTotal.toLocaleString() }}</div><div class="pc-label">还款/收款额</div></div>
            <div class="perform-card"><div class="pc-emoji">📋</div><div class="pc-num">{{ fundCount }}</div><div class="pc-label">交易笔数</div></div>
            <div class="perform-card"><div class="pc-emoji">💼</div><div class="pc-num">{{ partyProfile.cases?.length || 0 }}</div><div class="pc-label">涉案数</div></div>
          </div>
          <div class="perform-tags" v-if="tags.length">
            <h3>自动评估标签</h3>
            <div class="tag-list">
              <span v-for="t in tags" :key="t" class="big-tag">{{ t }}</span>
            </div>
          </div>
        </template>
        <div v-else class="empty-sm">暂无履行数据</div>
      </div>

      <div v-if="showConvertRoleDialog" class="role-convert-mask" @click.self="closeConvertRoleDialog">
        <div class="role-convert-dialog">
          <div class="role-convert-head">
            <h3>调整案件角色</h3>
            <button type="button" class="role-convert-close" @click="closeConvertRoleDialog">✕</button>
          </div>
          <div class="role-convert-body">
            <div class="role-convert-row">
              <label>案件ID</label>
              <span>{{ convertingRelation?.caseId || '—' }}</span>
            </div>
            <div class="role-convert-row">
              <label>主体编号</label>
              <span>{{ profile.subjectNo || '待补号' }}</span>
            </div>
            <div class="role-convert-row">
              <label>当前角色</label>
              <span>{{ convertingRelation ? roleLabel(convertingRelation) : '—' }}</span>
            </div>
            <div class="role-convert-row role-convert-row--input">
              <label for="role-convert-target">目标角色</label>
              <select id="role-convert-target" v-model="convertForm.targetRoleCode" :disabled="convertingRole">
                <option value="" disabled>请选择目标角色</option>
                <option v-for="opt in CASE_ROLE_CONVERT_TARGET_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
              </select>
            </div>
            <div class="role-convert-row role-convert-row--input">
              <label for="role-convert-remark">备注</label>
              <textarea id="role-convert-remark" v-model.trim="convertForm.remark" rows="3" :disabled="convertingRole" placeholder="选填：说明角色转换原因" />
            </div>
            <div v-if="convertRoleError" class="role-convert-error">{{ convertRoleError }}</div>
          </div>
          <div class="role-convert-foot">
            <button type="button" class="role-convert-btn" :disabled="convertingRole" @click="closeConvertRoleDialog">取消</button>
            <button type="button" class="role-convert-btn role-convert-btn--primary" :disabled="convertingRole" @click="submitConvertRole">{{ convertingRole ? '提交中…' : '确认调整' }}</button>
          </div>
        </div>
      </div>

      <div v-if="showGovernanceDialog" class="governance-mask" @click.self="closeGovernanceDialog">
        <div class="governance-dialog">
          <div class="governance-head">
            <h3>{{ governanceAction === 'deactivate' ? '停用主体' : governanceAction === 'restore' ? '恢复主体' : '删除主体' }}</h3>
            <button type="button" class="governance-close" @click="closeGovernanceDialog">✕</button>
          </div>
          <div class="governance-body">
            <p class="governance-hint" v-if="governanceAction === 'deactivate'">停用后，历史案件仍保留该主体，但新建案件和案件内新增主体时不会再复用它。</p>
            <p class="governance-hint" v-else-if="governanceAction === 'restore'">恢复后，该主体会重新进入新增案件和主体复用候选。</p>
            <p class="governance-hint" v-else>删除必须先经过后端预检。若主体已被案件或业务数据引用，后端会阻断删除并建议改为停用。</p>

            <div class="governance-summary-card wb-print-surface">
              <div class="governance-summary-row"><span>主体名称</span><strong>{{ profile.name }}</strong></div>
              <div class="governance-summary-row"><span>当前状态</span><strong>{{ activeLabel }}</strong></div>
              <div class="governance-summary-row" v-if="currentTeam"><span>当前团队</span><strong>{{ currentTeam.teamName }}</strong></div>
            </div>

            <label class="governance-field">
              <span>处理说明</span>
              <textarea v-model.trim="governanceReason" rows="3" :disabled="governanceSubmitting || deletePrecheckLoading" :placeholder="governanceAction === 'delete' ? '选填：说明删除原因' : '选填：说明本次状态变更原因'" />
            </label>

            <div v-if="governanceAction === 'delete'" class="governance-precheck">
              <WorkbenchActionButton type="button" variant="secondary" size="sm" :disabled="deletePrecheckLoading || governanceSubmitting" @click="runDeletePrecheck">{{ deletePrecheckLoading ? '预检中…' : deletePrecheckResult ? '重新执行预检' : '执行删除预检' }}</WorkbenchActionButton>
              <div v-if="deletePrecheckResult" class="precheck-card" :class="{ 'precheck-card--blocked': !deletePrecheckResult.allowHardDelete }">
                <div class="precheck-head">
                  <strong>{{ deletePrecheckResult.allowHardDelete ? '预检通过，可删除' : '预检未通过，禁止删除' }}</strong>
                  <span>{{ recommendedActionLabel(deletePrecheckResult.recommendedAction) }}</span>
                </div>
                <div class="precheck-grid">
                  <div><span>阻断引用</span><strong>{{ deletePrecheckResult.blockingRefCount }}</strong></div>
                  <div><span>复核引用</span><strong>{{ deletePrecheckResult.weakRefCount }}</strong></div>
                  <div><span>预检有效期</span><strong>{{ fmtDate(deletePrecheckResult.expiresAt) }}</strong></div>
                </div>
                <div v-if="deletePrecheckResult.blockingRefs.length" class="precheck-issues">
                  <h4>阻断引用</h4>
                  <div v-for="issue in deletePrecheckResult.blockingRefs" :key="issue.code" class="precheck-issue">{{ issue.label }}：{{ issue.count }}</div>
                </div>
                <div v-if="deletePrecheckResult.reviewRefs.length" class="precheck-issues">
                  <h4>需复核项</h4>
                  <div v-for="issue in deletePrecheckResult.reviewRefs" :key="issue.code" class="precheck-issue">{{ issue.label }}：{{ issue.count }}</div>
                </div>
              </div>
            </div>

            <div v-if="governanceError" class="governance-error">{{ governanceError }}</div>
          </div>
          <div class="governance-foot">
            <WorkbenchActionButton type="button" variant="secondary" size="sm" :disabled="governanceSubmitting || deletePrecheckLoading" @click="closeGovernanceDialog">取消</WorkbenchActionButton>
            <WorkbenchActionButton v-if="governanceAction === 'delete' && deletePrecheckResult && !deletePrecheckResult.allowHardDelete && profile.activeFlag !== false" type="button" variant="secondary" size="sm" :disabled="governanceSubmitting || deletePrecheckLoading" @click="switchDeleteToDeactivate">按建议改为停用</WorkbenchActionButton>
            <WorkbenchActionButton v-if="governanceAction !== 'delete'" type="button" size="sm" :disabled="governanceSubmitting" @click="submitGovernanceAction">{{ governanceSubmitting ? '提交中…' : governanceAction === 'restore' ? '确认恢复' : '确认停用' }}</WorkbenchActionButton>
            <WorkbenchActionButton v-else type="button" variant="danger" size="sm" :disabled="governanceSubmitting || !deletePrecheckResult?.allowHardDelete" @click="submitGovernanceAction">{{ governanceSubmitting ? '删除中…' : '确认删除' }}</WorkbenchActionButton>
          </div>
        </div>
      </div>

      <Transition name="drawer">
        <div v-if="showEditDrawer" class="drawer-backdrop" @click.self="closeEditDrawer">
          <div class="drawer-panel drawer-panel--wide">
            <div class="drawer-header">
              <div>
                <h2 class="drawer-title">编辑主体</h2>
                <div class="drawer-subtitle">主体档案维护（保存后自动刷新详情页）</div>
              </div>
              <button class="drawer-close" @click="closeEditDrawer">✕</button>
            </div>

            <div class="drawer-body">
              <section class="form-section">
                <h4>基本信息</h4>
                <div class="form-grid">
                  <label class="form-item form-item--full">
                    <span>主体名称</span>
                    <input v-model.trim="editForm.name" :class="{ 'input-focus': editFocusField === 'name' }" />
                  </label>
                  <label class="form-item">
                    <span>主体类型</span>
                    <select v-model="editForm.subjectType">
                      <option value="NATURAL_PERSON">自然人</option>
                      <option value="LEGAL_PERSON">企业法人</option>
                      <option value="UNINCORPORATED_ORG">非法人组织</option>
                    </select>
                  </label>
                  <label class="form-item">
                    <span>主体编号（只读）</span>
                    <input v-model="editForm.subjectNo" disabled />
                  </label>
                  <label class="form-item">
                    <span>公民身份号码</span>
                    <input v-model.trim="editForm.idNumber" />
                  </label>
                  <label class="form-item">
                    <span>统一社会信用代码</span>
                    <input v-model.trim="editForm.unifiedSocialCreditCode" />
                  </label>
                  <label class="form-item form-item--full">
                    <span>锚点ID</span>
                    <input
                      v-model.trim="editForm.anchorId"
                      :disabled="!canEditAnchor"
                      :title="canEditAnchor ? '' : '无锚点编辑权限（需要 subject.profile.anchor.edit）'"
                    />
                  </label>
                </div>
              </section>

              <section class="form-section">
                <h4>联系方式</h4>
                <div class="form-grid">
                  <label class="form-item"><span>手机</span><input v-model.trim="editForm.contactMobile" :class="{ 'input-focus': editFocusField === 'contactMobile' }" /></label>
                  <label class="form-item"><span>电话</span><input v-model.trim="editForm.contactPhone" :class="{ 'input-focus': editFocusField === 'contactPhone' }" /></label>
                  <label class="form-item"><span>邮箱</span><input v-model.trim="editForm.contactEmail" :class="{ 'input-focus': editFocusField === 'contactEmail' }" /></label>
                  <label class="form-item"><span>微信</span><input v-model.trim="editForm.contactWechat" :class="{ 'input-focus': editFocusField === 'contactWechat' }" /></label>
                </div>
              </section>

              <section class="form-section">
                <h4>地址信息</h4>
                <div class="form-grid">
                  <label class="form-item form-item--full"><span>通讯地址</span><textarea v-model.trim="editForm.contactAddress" :class="{ 'input-focus': editFocusField === 'contactAddress' }" /></label>
                  <label class="form-item form-item--full"><span>送达地址</span><textarea v-model.trim="editForm.residenceAddress" :class="{ 'input-focus': editFocusField === 'residenceAddress' }" /></label>
                </div>
              </section>

              <section class="form-section">
                <h4>其他信息</h4>
                <div class="form-grid">
                  <label class="form-item form-item--full"><span>备注</span><textarea v-model.trim="editForm.note" /></label>
                  <label class="form-item form-item--full"><span>标签（使用“、”或逗号分隔）</span><input v-model.trim="editForm.tagsText" /></label>
                  <label class="form-item form-item--full"><span>变更说明（建议填写）</span><input v-model.trim="editForm.changeReason" placeholder="例如：补录企业联系方式" /></label>
                </div>
              </section>
            </div>

            <div class="drawer-footer">
              <button class="btn-cancel" @click="closeEditDrawer">取消</button>
              <button class="btn-primary" :disabled="saving" @click="saveSubject">{{ saving ? '保存中…' : '保存' }}</button>
            </div>
          </div>
        </div>
      </Transition>

      <Transition name="drawer">
        <div v-if="showLogDrawer" class="drawer-backdrop" @click.self="showLogDrawer = false">
          <div class="drawer-panel">
            <div class="drawer-header">
              <div>
                <h2 class="drawer-title">主体变更记录</h2>
                <div class="drawer-subtitle">字段级留痕（修改前/修改后/操作人/时间）</div>
              </div>
              <button class="drawer-close" @click="showLogDrawer = false">✕</button>
            </div>
            <div class="drawer-body">
              <div v-if="logLoading" class="empty-sm">加载中...</div>
              <div v-else-if="logError" class="error-hint">{{ logError }}</div>
              <div v-else-if="!changeLogs.length" class="empty-sm">暂无变更记录</div>
              <div v-else class="log-list">
                <div v-for="log in changeLogs" :key="log.id" class="log-item">
                  <div class="log-head">
                    <span class="log-field">{{ log.fieldLabel || log.fieldName }}</span>
                    <span class="log-time">{{ fmtDate(log.changedAt) }}</span>
                  </div>
                  <div class="log-change">
                    <div class="log-before">前：{{ showValue(log.oldValue) }}</div>
                    <div class="log-after">后：{{ showValue(log.newValue) }}</div>
                  </div>
                  <div class="log-meta">操作人：{{ log.changedBy }} <span v-if="log.reason"> · 原因：{{ log.reason }}</span></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Transition>
    </template>
  </div>
</template>

<style scoped>
.subject-detail-page { max-width: 1100px; font-family: 'PingFang SC', 'Manrope', sans-serif; color: var(--wb-text-body, #344054); }
.btn-back { background: none; border: none; color: var(--wb-primary, #0f4c81); font-size: 13px; cursor: pointer; padding: 4px 0; margin-bottom: 12px; }
.btn-back:hover { text-decoration: underline; }
.loading-hint, .error-hint { text-align: center; padding: 40px; color: var(--wb-text-muted, #667085); }

.profile-header { display: flex; justify-content: space-between; align-items: flex-start; background: var(--wb-content-surface, #ffffff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 14px; padding: 20px; margin-bottom: 16px; gap: 14px; box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.ph-left { display: flex; gap: 16px; align-items: center; min-width: 0; }
.ph-avatar { width: 56px; height: 56px; border-radius: 50%; background: linear-gradient(135deg, var(--wb-primary, #0f4c81), #2b6ca3); display: flex; align-items: center; justify-content: center; font-size: 28px; flex-shrink: 0; color: #fff; }
.ph-info h1 { font-size: 20px; font-weight: 700; margin: 0 0 4px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.type-badge { font-size: 12px; font-weight: 600; background: rgba(15, 76, 129, 0.08); color: var(--wb-primary, #0f4c81); padding: 2px 10px; border-radius: 20px; }
.anchor { font-size: 13px; color: var(--wb-text-muted, #667085); margin: 2px 0; font-family: monospace; word-break: break-all; }
.ph-contact { font-size: 13px; color: var(--wb-text-muted, #667085); margin: 2px 0; }

.ph-right { min-width: 280px; display: flex; flex-direction: column; align-items: flex-end; gap: 8px; }
.status-wrap { display: flex; gap: 6px; }
.status-tag { font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 999px; letter-spacing: .3px; }
.status-tag--risk { background: rgba(99, 102, 241, .12); color: #4f46e5; }
.status-tag--active { background: rgba(22, 163, 74, .12); color: #15803d; }
.status-tag--inactive { background: rgba(225, 29, 72, .12); color: #be123c; }

.team-scope-control { display: flex; align-items: center; gap: 8px; color: var(--wb-text-muted, #667085); font-size: 13px; }
.team-select { min-width: 180px; height: 36px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 10px; background: var(--wb-content-surface, #ffffff); padding: 0 12px; font-size: 13px; color: var(--wb-text-body, #344054); outline: none; }
.team-select:focus { border-color: rgba(15, 76, 129, 0.24); box-shadow: 0 0 0 2px rgba(15, 76, 129, 0.08); }
.team-scope-caption { font-size: 12px; color: var(--wb-text-muted, #667085); }

.header-actions { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
.btn-primary { border: 1px solid transparent; background: var(--wb-primary, #0f4c81); color: #fff; height: 34px; padding: 0 14px; border-radius: 6px; cursor: pointer; font-size: 13px; font-weight: 700; }
.btn-primary:disabled { opacity: .55; cursor: not-allowed; }
.btn-secondary { border: 1px solid var(--wb-border, #e4e7ec); background: var(--wb-content-surface, #ffffff); color: var(--wb-text-body, #344054); height: 34px; padding: 0 14px; border-radius: 8px; cursor: pointer; font-size: 13px; }
.btn-secondary:disabled { opacity: .55; cursor: not-allowed; }
.btn-danger { border: 1px solid transparent; background: var(--wb-danger, #de350b); color: #fff; height: 34px; padding: 0 14px; border-radius: 8px; cursor: pointer; font-size: 13px; font-weight: 700; }
.btn-danger:disabled { opacity: .55; cursor: not-allowed; }
.btn-more { border: 1px solid var(--wb-border, #e4e7ec); background: var(--wb-content-surface, #ffffff); color: var(--wb-text-body, #344054); height: 34px; padding: 0 12px; border-radius: 6px; cursor: pointer; font-size: 13px; }
.more-wrap { position: relative; }
.more-menu { position: absolute; right: 0; top: 38px; width: 188px; background: var(--wb-content-surface, #ffffff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); z-index: 20; overflow: hidden; }
.more-menu button { width: 100%; text-align: left; border: none; background: var(--wb-content-surface, #ffffff); padding: 9px 12px; font-size: 13px; cursor: pointer; }
.more-menu button:hover:not(:disabled) { background: var(--wb-row-hover, #f9fafb); }
.more-menu button:disabled { color: #9aa1ad; cursor: not-allowed; }
.style-tags { display: flex; flex-wrap: wrap; gap: 4px; justify-content: flex-end; }
.style-tag { font-size: 11px; padding: 2px 8px; border-radius: 12px; background: rgba(15, 76, 129, 0.08); color: var(--wb-primary, #0f4c81); font-weight: 600; }

.subject-dashboard { margin-bottom: 16px; }
.stat-box { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 14px; text-align: center; }
.sb-num { font-size: 20px; font-weight: 800; }
.sb-label { font-size: 11px; color: var(--color-text-secondary); margin-top: 2px; }

.tab-bar { display: flex; gap: 0; border-bottom: 1px solid var(--wb-border, #e4e7ec); margin-bottom: 16px; overflow-x: auto; }
.tab-bar button { white-space: nowrap; background: none; border: none; padding: 10px 18px; font-size: 13px; font-weight: 600; cursor: pointer; color: var(--wb-text-muted, #667085); border-bottom: 2px solid transparent; margin-bottom: -1px; }
.tab-bar button.active { color: var(--wb-primary, #0f4c81); border-bottom-color: var(--wb-primary, #0f4c81); }
.tab-content { min-height: 200px; }
.module-toolbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; color: var(--wb-text-muted, #667085); font-size: 13px; }
.section-link { border: none; background: none; color: var(--wb-primary, #0f4c81); font-size: 12px; cursor: pointer; font-weight: 600; }
.section-link:hover { text-decoration: underline; }

.info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.info-section { background: var(--wb-content-surface, #ffffff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 10px; padding: 16px; box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.section-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.info-section h3 { font-size: 14px; font-weight: 700; margin: 0; }
.info-row { display: flex; justify-content: space-between; gap: 10px; padding: 7px 0; font-size: 13px; border-bottom: 1px solid rgba(228, 231, 236, 0.7); }
.info-row:last-child { border-bottom: none; }
.info-row span:first-child { color: var(--wb-text-muted, #667085); flex-shrink: 0; }
.info-row span:last-child { text-align: right; max-width: 68%; word-break: break-all; }
.info-row--platform-type { align-items: flex-start; }
.platform-type-value { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.platform-type-code { font-size: 11px; color: var(--wb-text-muted, #667085); font-style: normal; letter-spacing: 0.05px; }
.long-text { word-break: break-all; font-size: 12px; }
.missing { color: #9aa1ad; display: inline-flex; align-items: center; gap: 6px; }
.link-fill { border: none; background: none; color: var(--wb-primary, #0f4c81); font-size: 12px; cursor: pointer; }

.case-card { background: var(--wb-content-surface, #ffffff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 10px; padding: 16px; margin-bottom: 10px; cursor: pointer; transition: all .2s; box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.case-card:hover { border-color: rgba(15, 76, 129, 0.24); background: var(--wb-row-hover, #f9fafb); }
.cc-head { display: flex; gap: 10px; align-items: center; margin-bottom: 6px; }
.cc-role { font-size: 12px; background: rgba(15, 76, 129, 0.08); color: var(--wb-primary, #0f4c81); padding: 2px 8px; border-radius: 4px; font-weight: 600; }
.cc-name { font-weight: 700; }
.cc-meta { display: flex; gap: 10px; font-size: 12px; color: var(--wb-text-muted, #667085); }
.cc-badge { background: var(--color-bg); padding: 1px 6px; border-radius: 4px; }
.cc-extra { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.cc-chip { display: inline-flex; align-items: center; min-height: 20px; padding: 0 8px; border-radius: 4px; font-size: 11px; letter-spacing: 0.05px; background: rgba(15, 76, 129, 0.08); color: var(--wb-primary, #0f4c81); }
.cc-chip--tag { background: rgba(17, 28, 45, 0.06); color: var(--wb-text-muted, #667085); }
.cc-amount { font-weight: 600; }
.cc-core { color: #ef4444; }
.cc-actions { margin-top: 8px; }
.cc-go { font-size: 12px; color: var(--wb-primary, #0f4c81); margin-top: 6px; }

.governance-mask { position: fixed; inset: 0; background: rgba(15, 23, 42, .36); display: flex; align-items: center; justify-content: center; padding: 24px; z-index: 70; }
.governance-dialog { width: min(560px, 100%); background: var(--wb-content-surface, #ffffff); border-radius: 18px; box-shadow: 0 24px 80px rgba(15, 23, 42, .24); overflow: hidden; }
.governance-head { display: flex; align-items: center; justify-content: space-between; padding: 18px 20px; border-bottom: 1px solid rgba(228, 231, 236, 0.8); }
.governance-head h3 { margin: 0; font-size: 18px; }
.governance-close { border: none; background: transparent; font-size: 18px; cursor: pointer; color: var(--wb-text-muted, #667085); }
.governance-body { display: flex; flex-direction: column; gap: 14px; padding: 20px; }
.governance-hint { margin: 0; color: var(--wb-text-muted, #667085); font-size: 13px; line-height: 1.6; }
.governance-summary-card { border-radius: 14px; background: var(--wb-surface-muted, #f8fafc); border: 1px solid var(--wb-border, #e4e7ec); padding: 14px 16px; display: flex; flex-direction: column; gap: 8px; }
.governance-summary-row { display: flex; justify-content: space-between; gap: 12px; font-size: 13px; }
.governance-summary-row span { color: var(--wb-text-muted, #667085); }
.governance-field { display: flex; flex-direction: column; gap: 8px; }
.governance-field span { font-size: 13px; color: var(--wb-text-muted, #667085); }
.governance-field textarea { width: 100%; min-height: 88px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 12px; padding: 10px 12px; resize: vertical; font-size: 13px; background: var(--wb-content-surface, #ffffff); color: var(--wb-text-body, #344054); }
.governance-field textarea:focus { outline: none; border-color: rgba(15, 76, 129, 0.24); box-shadow: 0 0 0 2px rgba(15, 76, 129, 0.08); }
.governance-precheck { display: flex; flex-direction: column; gap: 12px; }
.precheck-card { border: 1px solid rgba(22, 163, 74, .24); background: rgba(22, 163, 74, .05); border-radius: 14px; padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; }
.precheck-card--blocked { border-color: rgba(220, 38, 38, .24); background: rgba(220, 38, 38, .05); }
.precheck-head { display: flex; justify-content: space-between; gap: 12px; align-items: center; font-size: 13px; }
.precheck-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.precheck-grid div { background: rgba(255,255,255,.7); border-radius: 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; border: 1px solid rgba(228, 231, 236, 0.8); }
.precheck-grid span { color: var(--wb-text-muted, #667085); font-size: 12px; }
.precheck-grid strong { font-size: 14px; }
.precheck-issues { display: flex; flex-direction: column; gap: 6px; }
.precheck-issues h4 { margin: 0; font-size: 13px; }
.precheck-issue { font-size: 13px; color: var(--wb-text-muted, #667085); }
.governance-error { font-size: 13px; color: #b91c1c; background: rgba(220, 38, 38, .08); border-radius: 10px; padding: 10px 12px; }
.governance-foot { display: flex; justify-content: flex-end; gap: 10px; padding: 0 20px 20px; flex-wrap: wrap; }

.asset-dashboard { margin-bottom: 16px; }
.kpi-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 16px; text-align: center; }
.kpi-num { font-size: 22px; font-weight: 800; }
.kpi-label { font-size: 11px; color: var(--color-text-secondary); margin-top: 2px; }
.asset-list { background: var(--wb-content-surface, #ffffff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 10px; overflow: hidden; box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.asset-row { display: grid; grid-template-columns: 2fr 1.5fr 1fr 80px; padding: 12px 16px; border-bottom: 1px solid var(--wb-border, #e4e7ec); font-size: 13px; align-items: center; }
.asset-row:last-child { border-bottom: none; }
.ar-name { font-weight: 600; }
.ar-type { color: var(--wb-text-muted, #667085); font-size: 12px; }
.ar-value { text-align: right; font-weight: 600; }
.ar-status { text-align: center; font-size: 12px; font-weight: 600; }

.rg-center { text-align: center; margin-bottom: 20px; }
.rg-node { display: inline-block; padding: 16px 24px; border-radius: 14px; font-size: 16px; font-weight: 700; line-height: 1.4; }
.center-node { background: linear-gradient(135deg, #6366f1, #818cf8); color: white; }
.rg-related { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; }
.rg-link-card { display: flex; align-items: center; gap: 10px; padding: 12px 16px; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; cursor: pointer; transition: all .2s; }
.rg-link-card:hover { border-color: var(--color-primary); }
.rlc-icon { font-size: 24px; }
.rlc-info { flex: 1; }
.rlc-name { font-weight: 700; font-size: 14px; }
.rlc-role { font-size: 12px; color: var(--color-text-secondary); }
.rlc-arrow { color: var(--color-text-secondary); font-size: 16px; }

.tl-summary { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 14px; }
.tls-item { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 14px; text-align: center; font-size: 12px; color: var(--color-text-secondary); }
.tls-num { display: block; font-size: 22px; font-weight: 800; color: var(--color-text); }
.timeline-list { position: relative; padding-left: 24px; margin-top: 16px; }
.timeline-list::before { content: ''; position: absolute; left: 8px; top: 0; bottom: 0; width: 2px; background: var(--color-border); }
.tl-item { position: relative; margin-bottom: 16px; }
.tl-dot { position: absolute; left: -20px; top: 6px; width: 12px; height: 12px; border-radius: 50%; }
.tl-body { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 12px 16px; }
.tl-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
.tl-source { font-size: 12px; font-weight: 600; }
.tl-date { font-size: 11px; color: var(--color-text-secondary); }
.tl-item .tl-summary { display: block; font-size: 13px; margin: 0; padding: 0; background: none; border: none; }
.tl-case-link { font-size: 11px; color: var(--color-primary); cursor: pointer; }
.tl-case-link:hover { text-decoration: underline; }

.perf-rating-card { border: 2px solid; border-radius: 14px; padding: 24px; text-align: center; margin-bottom: 16px; }
.prc-level { font-size: 40px; font-weight: 900; }
.prc-label { font-size: 13px; color: var(--color-text-secondary); margin-top: 4px; }
.perform-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 16px; }
.perform-card { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 20px; text-align: center; }
.pc-emoji { font-size: 32px; margin-bottom: 6px; }
.pc-num { font-size: 24px; font-weight: 800; }
.pc-label { font-size: 12px; color: var(--color-text-secondary); margin-top: 4px; }
.perform-tags { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 10px; padding: 16px; }
.perform-tags h3 { font-size: 14px; font-weight: 700; margin: 0 0 12px; }
.tag-list { display: flex; flex-wrap: wrap; gap: 8px; }
.big-tag { font-size: 14px; padding: 6px 16px; border-radius: 12px; background: rgba(99,102,241,0.1); color: var(--color-primary); font-weight: 600; }
.empty-sm { text-align: center; color: var(--color-text-secondary); padding: 20px; font-size: 13px; }

.role-convert-mask { position: fixed; inset: 0; background: rgba(17, 28, 45, 0.32); z-index: 1300; display: flex; align-items: center; justify-content: center; }
.role-convert-dialog { width: min(520px, calc(100vw - 24px)); background: #fff; border-radius: 6px; box-shadow: 0 0 8px rgba(10,85,255,0.02), 0 0 24px rgba(10,85,255,0.04), 0 4px 8px rgba(10,85,255,0.06); overflow: hidden; }
.role-convert-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; background: #f5f8ff; }
.role-convert-head h3 { margin: 0; font-size: 15px; color: #111c2d; }
.role-convert-close { border: none; background: transparent; color: #4f6382; cursor: pointer; font-size: 14px; }
.role-convert-body { padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
.role-convert-row { display: grid; grid-template-columns: 88px 1fr; align-items: center; gap: 8px; font-size: 13px; color: #111c2d; }
.role-convert-row label { color: #6b7788; font-size: 12px; }
.role-convert-row--input { align-items: start; }
.role-convert-row--input select,
.role-convert-row--input textarea { border: 1px solid rgba(196, 197, 217, 0.5); border-radius: 4px; padding: 6px 8px; font-size: 13px; background: #fff; color: #111c2d; }
.role-convert-row--input select:focus,
.role-convert-row--input textarea:focus { outline: none; border-color: #0a66ff; box-shadow: 0 0 0 2px rgba(10,102,255,0.12); }
.role-convert-error { color: #c51d13; font-size: 12px; }
.role-convert-foot { padding: 10px 14px; display: flex; justify-content: flex-end; gap: 8px; background: #f9fbff; }
.role-convert-btn { border: 1px solid rgba(196, 197, 217, 0.5); background: #fff; border-radius: 4px; padding: 6px 12px; font-size: 12px; cursor: pointer; }
.role-convert-btn--primary { border: none; color: #fff; background: linear-gradient(135deg, #0a66ff 0%, #39a7ff 100%); }
.role-convert-btn:disabled { opacity: 0.6; cursor: not-allowed; }

.drawer-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, .38); z-index: 1200; display: flex; justify-content: flex-end; }
.drawer-panel { width: 520px; max-width: 96vw; background: #fff; height: 100vh; overflow-y: auto; box-shadow: -12px 0 28px rgba(2, 6, 23, .18); display: flex; flex-direction: column; }
.drawer-panel--wide { width: 720px; }
.drawer-header { display: flex; align-items: flex-start; justify-content: space-between; padding: 18px 20px; border-bottom: 1px solid #e7ebf3; }
.drawer-title { margin: 0; font-size: 18px; font-weight: 800; color: #111c2d; }
.drawer-subtitle { margin-top: 2px; color: #6a7283; font-size: 12px; }
.drawer-close { border: none; background: transparent; font-size: 18px; cursor: pointer; color: #6a7283; }
.drawer-body { padding: 16px 20px; overflow-y: auto; }
.drawer-footer { display: flex; justify-content: flex-end; gap: 10px; border-top: 1px solid #e7ebf3; padding: 14px 20px; }
.btn-cancel { border: 1px solid #d0d8e8; background: #fff; color: #2b3647; height: 34px; border-radius: 6px; padding: 0 14px; cursor: pointer; }

.form-section { margin-bottom: 18px; }
.form-section h4 { margin: 0 0 10px; font-size: 14px; font-weight: 700; color: #1c2b3f; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.form-item { display: flex; flex-direction: column; gap: 4px; }
.form-item--full { grid-column: 1 / -1; }
.form-item span { font-size: 12px; color: #66758b; }
.form-item input, .form-item select, .form-item textarea {
  border: 1px solid #d6deec;
  border-radius: 6px;
  height: 34px;
  padding: 0 10px;
  font-size: 13px;
  color: #1b2738;
  outline: none;
  background: #fff;
}
.form-item textarea { min-height: 68px; padding: 8px 10px; resize: vertical; }
.form-item input:focus, .form-item select:focus, .form-item textarea:focus { border-color: #0a66ff; box-shadow: 0 0 0 2px rgba(10,102,255,.1); }
.input-focus { border-color: #0a66ff !important; box-shadow: 0 0 0 2px rgba(10,102,255,.12); }

.log-list { display: flex; flex-direction: column; gap: 10px; }
.log-item { border: 1px solid #e7ebf3; border-radius: 8px; padding: 10px 12px; background: #fff; }
.log-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; }
.log-field { font-weight: 700; color: #1c2b3f; }
.log-time { font-size: 12px; color: #6a7283; }
.log-change { display: grid; gap: 4px; margin-bottom: 6px; }
.log-before, .log-after { font-size: 12px; color: #425166; word-break: break-all; }
.log-meta { font-size: 12px; color: #6a7283; }

.drawer-enter-active, .drawer-leave-active { transition: opacity .22s ease; }
.drawer-enter-active .drawer-panel, .drawer-leave-active .drawer-panel { transition: transform .26s cubic-bezier(.4, 0, .2, 1); }
.drawer-enter-from, .drawer-leave-to { opacity: 0; }
.drawer-enter-from .drawer-panel, .drawer-leave-to .drawer-panel { transform: translateX(100%); }

@media (max-width: 1000px) {
  .subject-detail-page { max-width: none; }
  .profile-header { flex-direction: column; align-items: stretch; }
  .ph-right { min-width: 0; align-items: flex-start; }
  .style-tags { justify-content: flex-start; }
  .info-grid { grid-template-columns: 1fr; }
  .perform-grid { grid-template-columns: repeat(2, 1fr); }
  .dist-row { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .perform-grid { grid-template-columns: 1fr; }
  .form-grid { grid-template-columns: 1fr; }
  .drawer-panel, .drawer-panel--wide { width: 100vw; }
  .role-convert-row { grid-template-columns: 1fr; }
}
</style>
