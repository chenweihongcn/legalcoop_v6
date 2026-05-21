<script setup lang="ts">
/**
 * CaseOverviewPanel — 工作台概览顶部的"案件基础信息 + 当事人与关联主体信息"卡片
 * 设计参考 DESIGN.md §7 & 业务工作流 02 案件详情页
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { caseApi } from '../../api/cases'
import { dictApi } from '../../api/dictionary'
import { caseSubjectApi, subjectApi } from '../../api/subjects'
import { useToast } from '../../composables/useToast'
import type { CaseDetailDTO } from '../../types/cases'
import type { CaseSubjectRelation, CaseRoleCode, SubjectProfile } from '../../types/subjects'
import { formatSubjectRole, normalizeSubjectRoleCode, CASE_ROLE_CONVERT_TARGET_OPTIONS } from '../../utils/subject-role-display'
import {
  buildCaseDisplayName,
  resolveCaseCategoryDisplay,
  getCourtLabel,
  getDocFieldLabels,
  inferCaseBusinessDomain,
  isCauseCode,
  resolveCaseAmountLabel,
  resolveCasePartyLabels,
  resolveCauseDisplay,
  resolveRelationSourceDisplay,
  usesGenericCaseSemantics,
} from '../../utils/case-display-semantics'
import { resolveCaseAmountSummary } from '../../utils/case-amount-summary'

const props = defineProps<{ caseId: string }>()
const router = useRouter()
const route = useRoute()

const detail = ref<CaseDetailDTO | null>(null)
const subjects = ref<CaseSubjectRelation[]>([])
const subjectProfileMap = ref<Record<string, SubjectProfile>>({})
const causeLabelMap = ref<Record<string, string>>({})
const loading = ref(false)
const error = ref('')
const toast = useToast()
const warnedCauseCodes = new Set<string>()

const showConvertDialog = ref(false)
const convertingRole = ref(false)
const convertRoleError = ref('')
const convertingRelation = ref<CaseSubjectRelation | null>(null)
const convertForm = reactive({
  targetRoleCode: '',
  remark: '',
})

/** 角色分组顺序 */
const EXECUTION_ROLE_GROUP_ORDER: Array<{ key: string; label: string; roles: CaseRoleCode[] }> = [
  { key: 'client', label: '委托人', roles: ['CLIENT'] },
  { key: 'applicant', label: '申请执行人 / 申请人', roles: ['APPLICANT_EXECUTION'] },
  { key: 'respondent', label: '被执行人 / 被告', roles: ['RESPONDENT', 'PERSON_SUBJECT_TO_EXECUTION'] },
  { key: 'guarantor', label: '担保人 / 保证人 / 抵押人', roles: ['GUARANTOR', 'SURETY', 'MORTGAGOR', 'PLEDGOR'] },
  { key: 'related', label: '第三人 / 关联主体', roles: ['THIRD_PARTY', 'OUTSIDER', 'LEGAL_REPRESENTATIVE_IN_CASE', 'ACTUAL_CONTROLLER', 'BENEFICIAL_OWNER', 'SPOUSE', 'CLUE_RELATED_PERSON', 'RELATED_PERSON'] },
]

const ROLE_SET = new Set(EXECUTION_ROLE_GROUP_ORDER.flatMap(g => g.roles))

interface SubjectGroup {
  key: string
  label: string
  items: CaseSubjectRelation[]
}

interface RichMetaCell {
  key: string
  label: string
  value: string
  mono?: boolean
}

function resolveRoleCode(s: CaseSubjectRelation): CaseRoleCode | 'UNKNOWN' {
  const raw = String(
    (s as any).procedureRoleCode
    || (s as any).caseRoleCode
    || (s as any).roleCode
    || (s as any).roleInCase
    || (s as any).role
    || (s as any).type
    || ''
  ).trim().toUpperCase()
  if (!raw) return 'UNKNOWN'
  const mapped = normalizeSubjectRoleCode(raw)
  if (ROLE_SET.has(mapped as CaseRoleCode)) return mapped as CaseRoleCode
  return 'UNKNOWN'
}

function roleLabel(s: CaseSubjectRelation): string {
  const rawCode = pickFirstNonEmpty((s as any).procedureRoleCode, (s as any).caseRoleCode, (s as any).roleCode, (s as any).roleInCase, (s as any).role)
  const resolved = resolveRoleCode(s)
  if (useGenericCaseContext.value) {
    if (['CLIENT', 'APPLICANT_EXECUTION'].includes(resolved)) return casePartyLabels.value.primary
    if (['RESPONDENT', 'PERSON_SUBJECT_TO_EXECUTION'].includes(resolved)) return casePartyLabels.value.opposite
  }
  const normalizedLabel = formatSubjectRole(rawCode, { fallback: '' })
  const roleLabelText = pickFirstNonEmpty(s.roleLabel, (s as any).caseRoleName, (s as any).roleName)
  const safeRoleLabel = roleLabelText && !/^[A-Z0-9_]+$/.test(roleLabelText.trim()) ? roleLabelText : ''
  return s.caseRoleNameOverride
    || safeRoleLabel
    || normalizedLabel
    || (resolved !== 'UNKNOWN' ? formatSubjectRole(resolved, { fallback: '' }) : '')
    || pickFirstNonEmpty((s as any).caseRoleCode, (s as any).roleCode, (s as any).roleInCase, (s as any).role)
}

function subjectNoDisplay(s: CaseSubjectRelation): string {
  const p = getSubjectProfile(s)
  const no = pickFirstNonEmpty((s as any).subjectNo, p?.subjectNo)
  return no || '待补号'
}

function relationStatusLabel(s: CaseSubjectRelation): string {
  const status = String((s as any).relationStatus || 'ACTIVE').trim().toUpperCase()
  if (status === 'TRANSFERRED') return '已转出'
  if (status === 'REMOVED') return '已移除'
  return '有效'
}

function canConvertRole(s: CaseSubjectRelation): boolean {
  const status = String((s as any).relationStatus || 'ACTIVE').trim().toUpperCase()
  return status === 'ACTIVE' && Boolean(getSubjectId(s))
}

function openConvertRoleDialog(s: CaseSubjectRelation) {
  convertingRelation.value = s
  convertRoleError.value = ''
  convertForm.targetRoleCode = normalizeSubjectRoleCode(String((s as any).procedureRoleCode || (s as any).caseRoleCode || (s as any).roleInCase || '')) || 'RELATED_PERSON'
  convertForm.remark = ''
  showConvertDialog.value = true
}

function closeConvertRoleDialog() {
  if (convertingRole.value) return
  showConvertDialog.value = false
  convertRoleError.value = ''
  convertingRelation.value = null
}

async function submitConvertRole() {
  const relation = convertingRelation.value
  if (!relation) return
  const subjectId = getSubjectId(relation)
  if (!subjectId) {
    convertRoleError.value = '主体ID缺失，无法调整角色'
    return
  }
  if (!convertForm.targetRoleCode.trim()) {
    convertRoleError.value = '请选择目标角色'
    return
  }

  convertingRole.value = true
  convertRoleError.value = ''
  try {
    await caseSubjectApi.convertRole(props.caseId, subjectId, {
      sourceRelationId: String((relation as any).relationId || ''),
      targetRoleCode: convertForm.targetRoleCode,
      remark: convertForm.remark.trim() || undefined,
    })
    toast.success('主体角色已调整')
    showConvertDialog.value = false
    await fetchAll()
    window.dispatchEvent(new CustomEvent('case-subject-role-converted', { detail: { caseId: props.caseId } }))
  } catch (e: any) {
    convertRoleError.value = e?.message || '角色调整失败'
    toast.error(convertRoleError.value)
  } finally {
    convertingRole.value = false
  }
}

function getSubjectId(s: CaseSubjectRelation): string {
  return String(
    (s as any).subjectId
    || (s as any).subject_id
    || (s as any).subject?.id
    || ''
  ).trim()
}

function getSubjectProfile(s: CaseSubjectRelation): SubjectProfile | undefined {
  const id = getSubjectId(s)
  if (!id) return undefined
  return subjectProfileMap.value[id]
}

function pickFirstNonEmpty(...values: Array<unknown>): string {
  for (const v of values) {
    if (v === null || v === undefined) continue
    const text = String(v).trim()
    if (text) return text
  }
  return ''
}

function subjectTypeCode(s: CaseSubjectRelation): string {
  const p = getSubjectProfile(s)
  return pickFirstNonEmpty((s as any).subjectType, (s as any).subjectTypeLv1, (s as any).subject_kind, p?.subjectType).toUpperCase()
}

function subjectDisplayName(s: CaseSubjectRelation): string {
  const p = getSubjectProfile(s)
  return dash(pickFirstNonEmpty((s as any).subjectName, (s as any).name, p?.name, (s as any).subject_name))
}

function subjectAnchorValue(s: CaseSubjectRelation): string {
  const p = getSubjectProfile(s)
  return pickFirstNonEmpty((s as any).anchorId, p?.anchorId, p?.idNumberMasked, p?.idNumber, p?.unifiedSocialCreditCode, (s as any).idNumber)
}

function subjectContact(s: CaseSubjectRelation): string {
  const p = getSubjectProfile(s)
  return dash(
    pickFirstNonEmpty(
      (s as any).caseSpecificContact,
      (s as any).contactMobile,
      (s as any).contactPhone,
      (s as any).phone,
      s.localContacts?.[0]?.value,
      p?.contactMobile,
      p?.contactPhone,
      p?.contacts?.[0]?.value,
    )
  )
}

function subjectAddress(s: CaseSubjectRelation): string {
  const p = getSubjectProfile(s)
  return dash(
    pickFirstNonEmpty(
      (s as any).caseSpecificAddress,
      (s as any).address,
      s.localAddresses?.[0]?.value,
      p?.contactAddress,
      p?.domicileAddress,
      p?.residenceAddress,
      p?.addresses?.[0]?.value,
    )
  )
}

const groupedSubjects = computed<SubjectGroup[]>(() => {
  const groups: SubjectGroup[] = roleGroupOrder.value.map(g => {
    const items = subjects.value.filter(s => g.roles.includes(resolveRoleCode(s) as CaseRoleCode))
    return { key: g.key, label: g.label, items }
  }).filter(g => g.items.length > 0)

  const others = subjects.value.filter(s => resolveRoleCode(s) === 'UNKNOWN')
  if (others.length > 0) {
    groups.push({ key: 'others', label: '其他主体', items: others })
  }

  if (groups.length === 0 && subjects.value.length > 0) {
    groups.push({ key: 'all', label: '全部主体', items: subjects.value })
  }

  return groups
})

const subjectTypeLabel = (type: string) => {
  switch (type) {
    case 'NATURAL_PERSON': return '自然人'
    case 'LEGAL_PERSON': return '企业法人'
    case 'UNINCORPORATED_ORG': return '非法人组织'
    default: return type || ''
  }
}

const formatAmount = (v?: string | number | null) => {
  if (v === undefined || v === null || v === '') return ''
  const n = Number(v)
  if (!Number.isFinite(n)) return String(v)
  return `¥ ${n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} 元`
}

const formatDate = (v?: string | null) => {
  if (!v) return ''
  const s = String(v).trim()
  if (!s) return ''
  if (s.length >= 10) return s.substring(0, 10)
  return s
}

const dash = (v?: string | number | null) => (v === undefined || v === null || v === '' ? '' : String(v))

function parseObjectLike(value: unknown): Record<string, any> {
  if (!value) return {}
  if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch {
      return {}
    }
  }
  return {}
}

function pickText(...values: unknown[]): string {
  for (const v of values) {
    if (v === null || v === undefined) continue
    const text = String(v).trim()
    if (text) return text
  }
  return ''
}

const stageClientInfo = computed(() => {
  const stage = parseObjectLike(detail.value?.stageData)
  const info = parseObjectLike(stage.clientInfo)
  const designatedContactIdentity = pickText(info.designatedContactIdentity, info.contactIdentity, info.contactTitle)
  return {
    clientName: pickText(info.clientName, detail.value?.clientName),
    domicileAddress: pickText(info.domicileAddress, info.address),
    legalRepName: pickText(info.legalRepName),
    legalRepIdNumber: pickText(info.legalRepIdNumber),
    designatedContactName: pickText(info.designatedContactName, info.contactName),
    designatedContactIdentity,
    designatedContactPhone: pickText(info.designatedContactPhone, info.contactPhone, info.phone),
    designatedContactAddress: pickText(info.designatedContactAddress, info.contactAddress),
  }
})

const stageMeta = computed(() => parseObjectLike(detail.value?.stageData))
const presentationContext = computed(() => ({
  stageData: detail.value?.stageData,
  caseCategory: (detail.value as any)?.caseCategory,
  caseType: detail.value?.caseType,
  mainStatusCode: (detail.value as any)?.mainStatusCode,
  stageCode: detail.value?.stageCode,
}))
const useGenericCaseContext = computed(() => usesGenericCaseSemantics(presentationContext.value))
const casePartyLabels = computed(() => resolveCasePartyLabels(presentationContext.value))
const roleGroupOrder = computed<Array<{ key: string; label: string; roles: CaseRoleCode[] }>>(() => {
  if (!useGenericCaseContext.value) return EXECUTION_ROLE_GROUP_ORDER
  return [
    { key: 'primary', label: casePartyLabels.value.primary, roles: ['CLIENT', 'APPLICANT_EXECUTION'] },
    { key: 'opposite', label: casePartyLabels.value.opposite, roles: ['RESPONDENT', 'PERSON_SUBJECT_TO_EXECUTION'] },
    { key: 'guarantor', label: '担保人 / 保证人 / 抵押人', roles: ['GUARANTOR', 'SURETY', 'MORTGAGOR', 'PLEDGOR'] },
    { key: 'related', label: '第三人 / 关联主体', roles: ['THIRD_PARTY', 'OUTSIDER', 'LEGAL_REPRESENTATIVE_IN_CASE', 'ACTUAL_CONTROLLER', 'BENEFICIAL_OWNER', 'SPOUSE', 'CLUE_RELATED_PERSON', 'RELATED_PERSON'] },
  ]
})

const legalBasisDisplay = computed(() => {
  const stageLegalBasis = parseObjectLike(stageMeta.value.legalBasis)
  const detailLegalBasis = parseObjectLike((detail.value as any)?.legalBasis)
  return {
    docName: pickText(detailLegalBasis.docName, stageLegalBasis.docName),
    docNo: pickText(detailLegalBasis.docNo, (detail.value as any)?.executionBasisNo, stageLegalBasis.docNo),
    makingCourt: pickText(detailLegalBasis.makingCourt, detailLegalBasis.issuingOrg, stageLegalBasis.makingCourt, stageLegalBasis.issuingOrg),
    makingDate: pickText(detailLegalBasis.makingDate, stageLegalBasis.makingDate),
    effectiveDate: pickText(detailLegalBasis.effectiveDate, detailLegalBasis.effectiveAt, stageLegalBasis.effectiveDate, stageLegalBasis.effectiveAt),
    performanceDueDate: pickText(detailLegalBasis.performanceDueDate, stageLegalBasis.performanceDueDate),
    judgmentContent: pickText(detailLegalBasis.judgmentContent, detailLegalBasis.judgmentText, stageLegalBasis.judgmentContent, stageLegalBasis.judgmentText),
  }
})

const caseSummaryDisplay = computed(() => {
  return pickText(
    stageMeta.value.summary,
    stageMeta.value.caseSummary,
    stageMeta.value.intakeSummary,
    stageMeta.value.description,
  )
})

const importedLawyerDisplay = computed(() => {
  const intakeSnapshot = parseObjectLike(stageMeta.value.intakeSnapshot)
  const importData = parseObjectLike(intakeSnapshot.importData)
  return {
    source: pickText(importData.sourceLawyerName),
    manager: pickText(importData.managerLawyerName, importData.supervisingLawyerName),
    lead: pickText(importData.leadLawyerName),
  }
})

const caseCategoryDisplay = computed(() => {
  const current = detail.value
  if (!current) return ''
  const display = resolveCaseCategoryDisplay({
    caseCategory: (current as any)?.caseCategory,
    caseType: current.caseType,
    workflowType: stageMeta.value.caseCategory,
    procedureType: stageMeta.value.procedureType,
    legacyType: stageMeta.value.legacyType,
  })
  return display || ''
})

const caseNameDisplay = computed(() => {
  const current = detail.value
  if (!current) return ''
  return buildCaseDisplayName({
    caseName: current.caseName,
    clientName: current.clientName,
    causeLabel: causeDisplay.value,
    caseCategoryLabel: (current as any)?.caseCategory || current.caseType,
    fallback: '未命名案件',
  })
})

const caseDomain = computed(() => inferCaseBusinessDomain({
  caseCategory: (detail.value as any)?.caseCategory,
  caseType: detail.value?.caseType,
  mainStatusCode: (detail.value as any)?.mainStatusCode,
  stageCode: detail.value?.stageCode,
}))

const dynamicCourtLabel = computed(() => getCourtLabel(caseDomain.value))
const dynamicDocLabels = computed(() => getDocFieldLabels(caseDomain.value))
const amountLabel = computed(() => resolveCaseAmountLabel(presentationContext.value))

const relationSourceRaw = computed(() => {
  return pickText(
    stageMeta.value.relationSource,
    stageMeta.value.sourceType,
    stageMeta.value.originType,
    stageMeta.value.originSource,
    stageMeta.value.sourceAction,
    stageMeta.value.source,
    (detail.value as any)?.caseSourceStatus,
  )
})

const relationSourceResolved = computed(() => resolveRelationSourceDisplay(relationSourceRaw.value))

const causeRaw = computed(() => {
  const direct = pickText(stageMeta.value.causeCode, detail.value?.causeOfAction)
  if (direct) return direct
  if (relationSourceResolved.value.causeLike) return relationSourceResolved.value.code
  const legacy = pickText((detail.value as any)?.caseSourceStatus, stageMeta.value.source, stageMeta.value.originType)
  return isCauseCode(legacy) ? legacy : ''
})

const causeDisplay = computed(() => {
  const resolved = resolveCauseDisplay(causeRaw.value, causeLabelMap.value)
  if (!resolved.mapped && resolved.code && !warnedCauseCodes.has(resolved.code)) {
    warnedCauseCodes.add(resolved.code)
    console.warn('[CaseOverviewPanel] Unmapped cause code:', resolved.code)
  }
  return resolved.display || ''
})

const relationSourceDisplay = computed(() => {
  const text = String(relationSourceResolved.value.display || '').trim()
  return text || ''
})

const caseAmountSummary = computed(() => resolveCaseAmountSummary(detail.value))
const hasLegalBasisMeta = computed(() => Boolean(
  legalBasisDisplay.value.docName
  || legalBasisDisplay.value.docNo
  || legalBasisDisplay.value.makingCourt
  || legalBasisDisplay.value.makingDate
  || legalBasisDisplay.value.effectiveDate
  || legalBasisDisplay.value.performanceDueDate
))
const richSectionTitle = computed(() => {
  if (!useGenericCaseContext.value) return '执行依据与导入承接'
  return hasLegalBasisMeta.value ? '关联文书与导入承接' : '导入承接与案件摘要'
})
const richMetaCells = computed<RichMetaCell[]>(() => {
  const cells: RichMetaCell[] = []
  if (legalBasisDisplay.value.docName) {
    cells.push({ key: 'docName', label: useGenericCaseContext.value ? '关联文书名称' : '依据文书名称', value: legalBasisDisplay.value.docName })
  }
  if (legalBasisDisplay.value.docNo) {
    cells.push({ key: 'docNo', label: useGenericCaseContext.value ? dynamicDocLabels.value.docNo : '执行依据文号', value: legalBasisDisplay.value.docNo, mono: true })
  }
  if (legalBasisDisplay.value.makingCourt) {
    cells.push({ key: 'makingCourt', label: useGenericCaseContext.value ? '作出机关 / 办理机构' : '作出机关 / 法院', value: legalBasisDisplay.value.makingCourt })
  }
  if (legalBasisDisplay.value.makingDate) {
    cells.push({ key: 'makingDate', label: '作出日期', value: formatDate(legalBasisDisplay.value.makingDate || null) })
  }
  if (legalBasisDisplay.value.effectiveDate) {
    cells.push({ key: 'effectiveDate', label: '生效日期', value: formatDate(legalBasisDisplay.value.effectiveDate || null) })
  }
  if (legalBasisDisplay.value.performanceDueDate) {
    cells.push({ key: 'performanceDueDate', label: '履行期限', value: formatDate(legalBasisDisplay.value.performanceDueDate || null) })
  }
  const sourceLawyer = pickText(detail.value?.caseDeveloper, importedLawyerDisplay.value.source)
  if (sourceLawyer) {
    cells.push({ key: 'sourceLawyer', label: '案源人', value: sourceLawyer })
  }
  const importedLawyers = [importedLawyerDisplay.value.manager, importedLawyerDisplay.value.lead].filter(Boolean).join(' / ')
  if (importedLawyers) {
    cells.push({ key: 'importedLawyers', label: '导入承办 / 主办原文', value: importedLawyers })
  }
  return cells
})
const summaryPanelLabel = computed(() => useGenericCaseContext.value ? '关联文书要点' : '依据主文')
const hasRichImportMeta = computed(() => Boolean(
  richMetaCells.value.length
  || legalBasisDisplay.value.judgmentContent
  || caseSummaryDisplay.value
))

const calculationBaseDateDisplay = computed(() => {
  return formatDate(caseAmountSummary.value.calculationBaseDate || pickText(stageMeta.value.calculationBaseDate, (detail.value as any)?.calculationBaseDate) || null)
})

const CONTACT_IDENTITY_LABELS: Record<string, string> = {
  SELF: '委托人本人',
  AUTHORIZED_AGENT: '委托代理人',
  LEGAL_AGENT: '法定代表人（单位）',
  LEGAL_REPRESENTATIVE: '法定代表人（单位）',
  OTHER: '其他关系人',
}

function contactIdentityLabel(raw?: string) {
  const key = String(raw || '').trim().toUpperCase()
  if (!key) return ''
  return CONTACT_IDENTITY_LABELS[key] || String(raw || '').trim()
}

const maskIdNumber = (anchorId?: string | null) => {
  if (!anchorId) return ''
  const s = String(anchorId).replace(/^[A-Z]+:/, '')
  if (s.length <= 6) return s
  return `${s.substring(0, 4)}${'*'.repeat(Math.max(0, s.length - 8))}${s.substring(s.length - 4)}`
}

function goSubject(subjectId: string) {
  if (!subjectId) return
  router.push({ name: 'subject-profile', params: { subjectId } }).catch(() => {
    router.push(`/app/subjects/${encodeURIComponent(subjectId)}`)
  })
}

function goEdit() {
  router.push({
    path: `/app/cases/${props.caseId}/detail`,
    query: { ...route.query, tab: 'workbench', edit: '1' },
  }).catch(() => {})
}

async function fetchAll() {
  loading.value = true
  error.value = ''
  try {
    const [d, subs, causes] = await Promise.all([
      caseApi.getCaseDetail(props.caseId),
      caseSubjectApi.list(props.caseId).catch(() => [] as CaseSubjectRelation[]),
      dictApi.listCauseOfAction({ status: 'ENABLED' }),
    ])
    detail.value = d
    subjects.value = subs
    causeLabelMap.value = (Array.isArray(causes) ? causes : []).reduce<Record<string, string>>((acc, item: any) => {
      const code = String(item?.code || '').trim().toUpperCase()
      const name = String(item?.name || '').trim()
      if (code && name) acc[code] = name
      return acc
    }, {})

    const ids = Array.from(new Set(subs.map(s => getSubjectId(s)).filter(Boolean)))
    if (ids.length === 0) {
      subjectProfileMap.value = {}
      return
    }

    const profileEntries = await Promise.all(ids.map(async (id) => {
      try {
        const profile = await subjectApi.getProfile(id)
        return [id, profile] as const
      } catch {
        return [id, null] as const
      }
    }))

    const nextMap: Record<string, SubjectProfile> = {}
    profileEntries.forEach(([id, profile]) => {
      if (profile) nextMap[id] = profile
    })
    subjectProfileMap.value = nextMap
  } catch (e: any) {
    subjectProfileMap.value = {}
    error.value = e?.message || '加载案件基础信息失败'
  } finally {
    loading.value = false
  }
}

watch(() => props.caseId, fetchAll)
onMounted(fetchAll)
</script>
<template>
  <div class="cop">
    <section class="cop-card">
      <header class="cop-head">
        <h3 class="cop-title"><span class="cop-title-no">一、</span>案件基础信息</h3>
        <button class="cop-edit" @click="goEdit" type="button">
          <span class="cop-edit-icon">✎</span>编辑信息
        </button>
      </header>

      <div v-if="loading" class="cop-loading">加载中…</div>
      <div v-else-if="error" class="cop-error">{{ error }}</div>
      <div v-else-if="detail" class="cop-grid">
        <div class="cop-row-title">基础识别</div>
        <div class="cop-row">
          <div class="cop-cell"><span class="cop-label">案件内部编号</span><span class="cop-value cop-value--mono cop-value--case-no">{{ detail.caseNo }}</span></div>
          <div class="cop-cell"><span class="cop-label">案件名称</span><span class="cop-value">{{ caseNameDisplay }}</span></div>
          <div class="cop-cell"><span class="cop-label">案件类别</span><span class="cop-value">{{ caseCategoryDisplay }}</span></div>
          <div class="cop-cell"><span class="cop-label">案由</span><span class="cop-value">{{ causeDisplay }}</span></div>
        </div>

        <div class="cop-row-title">程序与机构</div>
        <div class="cop-row">
          <div class="cop-cell"><span class="cop-label">{{ dynamicCourtLabel }}</span><span class="cop-value">{{ dash(detail.filingCourt) }}</span></div>
          <div class="cop-cell"><span class="cop-label">承办律师</span><span class="cop-value">{{ dash(detail.managerLawyer) }}</span></div>
          <div class="cop-cell"><span class="cop-label">立案日期</span><span class="cop-value">{{ formatDate(detail.intakeDate) }}</span></div>
          <div class="cop-cell"><span class="cop-label">计算基准日</span><span class="cop-value">{{ calculationBaseDateDisplay }}</span></div>
        </div>

        <div class="cop-row-title">来源与关联</div>
        <div class="cop-row">
          <div class="cop-cell"><span class="cop-label">关联来源</span><span class="cop-value">{{ relationSourceDisplay }}</span></div>
          <div class="cop-cell"><span class="cop-label">关联案号</span><span class="cop-value cop-value--mono">{{ dash(detail.relatedCaseNo) }}</span></div>
          <div class="cop-cell"><span class="cop-label">{{ dynamicDocLabels.docNo }}</span><span class="cop-value cop-value--mono">{{ dash(detail.triggerDocNo) }}</span></div>
          <div class="cop-cell"><span class="cop-label">{{ dynamicDocLabels.docDate }}</span><span class="cop-value">{{ formatDate(detail.triggerDocDate) }}</span></div>
        </div>

        <div class="cop-row-title">标的信息</div>
        <div class="cop-row">
          <div class="cop-cell"><span class="cop-label">委托人</span><span class="cop-value">{{ dash(detail.clientName) }}</span></div>
          <div class="cop-cell cop-cell--highlight"><span class="cop-label">{{ amountLabel }}</span><span class="cop-value cop-value--amount">{{ formatAmount(caseAmountSummary.executionTotalAmount ?? detail.principalAmount) }}</span></div>
          <div class="cop-cell"></div>
          <div class="cop-cell"></div>
        </div>

        <div class="cop-contact-block">
          <div class="cop-contact-title">指定联系人信息</div>
          <div class="cop-contact-grid">
            <div class="cop-cell"><span class="cop-label">联系人姓名</span><span class="cop-value">{{ dash(stageClientInfo.designatedContactName) }}</span></div>
            <div class="cop-cell"><span class="cop-label">联系人身份</span><span class="cop-value">{{ contactIdentityLabel(stageClientInfo.designatedContactIdentity) }}</span></div>
            <div class="cop-cell"><span class="cop-label">联系人手机号</span><span class="cop-value">{{ dash(stageClientInfo.designatedContactPhone) }}</span></div>
            <div class="cop-cell"><span class="cop-label">联系地址</span><span class="cop-value">{{ dash(stageClientInfo.designatedContactAddress) }}</span></div>
          </div>
        </div>

        <div v-if="hasRichImportMeta" class="cop-rich-section">
          <div class="cop-contact-title">{{ richSectionTitle }}</div>
          <div v-if="richMetaCells.length" class="cop-rich-grid">
            <div v-for="item in richMetaCells" :key="item.key" class="cop-rich-cell"><span class="cop-label">{{ item.label }}</span><span class="cop-value" :class="item.mono ? 'cop-value--mono' : ''">{{ item.value }}</span></div>
          </div>

          <div class="cop-rich-panels">
            <div v-if="legalBasisDisplay.judgmentContent" class="cop-rich-panel">
              <div class="cop-label">{{ summaryPanelLabel }}</div>
              <div class="cop-rich-text">{{ legalBasisDisplay.judgmentContent }}</div>
            </div>
            <div v-if="caseSummaryDisplay" class="cop-rich-panel">
              <div class="cop-label">案件摘要</div>
              <div class="cop-rich-text">{{ caseSummaryDisplay }}</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="cop-card" v-if="!loading && !error">
      <header class="cop-head">
        <h3 class="cop-title"><span class="cop-title-no">二、</span>当事人与关联主体信息</h3>
        <span class="cop-total">共 {{ subjects.length }} 位</span>
      </header>

      <div v-if="subjects.length === 0" class="cop-empty-shell" aria-hidden="true"></div>
      <div v-else class="cop-groups">
        <div v-for="grp in groupedSubjects" :key="grp.key" class="cop-group">
          <div class="cop-group-head"><span class="cop-group-name">{{ grp.label }}</span><span class="cop-group-count">{{ grp.items.length }}</span></div>
          <div class="cop-table-wrap">
            <table class="cop-table">
              <colgroup>
                <col style="width:48px" />
                <col style="width:96px" />
                <col />
                <col style="width:160px" />
                <col style="width:140px" />
                <col style="width:140px" />
                <col />
                <col style="width:156px" />
              </colgroup>
              <thead>
                <tr>
                  <th>序号</th>
                  <th>主体类型</th>
                  <th>主体名称/姓名</th>
                  <th>统一社会信用代码/身份证号</th>
                  <th>本案角色</th>
                  <th>联系电话</th>
                  <th>住所地/地址</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(s, idx) in grp.items" :key="s.relationId">
                  <td class="cop-td-idx">{{ idx + 1 }}</td>
                  <td>{{ subjectTypeLabel(subjectTypeCode(s)) }}</td>
                  <td class="cop-td-name">{{ subjectDisplayName(s) }}</td>
                  <td class="cop-td-mono">{{ maskIdNumber(subjectAnchorValue(s)) }}</td>
                  <td>
                    <span class="cop-role">{{ roleLabel(s) }}</span>
                    <span v-if="String((s as any).relationStatus || 'ACTIVE').toUpperCase() !== 'ACTIVE'" class="cop-role-status">{{ relationStatusLabel(s) }}</span>
                  </td>
                  <td>{{ subjectContact(s) }}</td>
                  <td class="cop-td-addr">{{ subjectAddress(s) }}</td>
                  <td>
                    <div class="cop-actions">
                      <button class="cop-btn-link" :disabled="!getSubjectId(s)" @click="goSubject(getSubjectId(s))" type="button">查看</button>
                      <button class="cop-btn-link" :disabled="!canConvertRole(s)" @click="openConvertRoleDialog(s)" type="button">调整角色</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>

    <div v-if="showConvertDialog" class="cop-modal-backdrop" @click.self="closeConvertRoleDialog">
      <div class="cop-modal">
        <div class="cop-modal-head">
          <h4>调整主体角色</h4>
          <button type="button" class="cop-modal-close" @click="closeConvertRoleDialog">✕</button>
        </div>
        <div class="cop-modal-body">
          <div class="cop-form-row"><label>主体名称</label><div class="cop-form-value">{{ convertingRelation ? subjectDisplayName(convertingRelation) : '—' }}</div></div>
          <div class="cop-form-row"><label>主体编号</label><div class="cop-form-value cop-value--mono">{{ convertingRelation ? subjectNoDisplay(convertingRelation) : '待补号' }}</div></div>
          <div class="cop-form-row"><label>当前角色</label><div class="cop-form-value">{{ convertingRelation ? roleLabel(convertingRelation) : '—' }}</div></div>
          <div class="cop-form-row">
            <label for="convert-target-role">目标角色</label>
            <select id="convert-target-role" v-model="convertForm.targetRoleCode">
              <option value="" disabled>请选择目标角色</option>
              <option v-for="opt in CASE_ROLE_CONVERT_TARGET_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
          </div>
          <div class="cop-form-row">
            <label for="convert-remark">备注</label>
            <textarea id="convert-remark" v-model.trim="convertForm.remark" rows="3" placeholder="选填：说明调整原因" />
          </div>
          <div v-if="convertRoleError" class="cop-form-error">{{ convertRoleError }}</div>
        </div>
        <div class="cop-modal-foot">
          <button type="button" class="cop-modal-btn" :disabled="convertingRole" @click="closeConvertRoleDialog">取消</button>
          <button type="button" class="cop-modal-btn cop-modal-btn--primary" :disabled="convertingRole" @click="submitConvertRole">{{ convertingRole ? '提交中…' : '确认调整' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cop { display: flex; flex-direction: column; gap: 16px; }
.cop-card { background: #fff; border: 1px solid rgba(196, 197, 217, 0.3); border-radius: 6px; padding: 14px 16px 16px; }
.cop-head { display: flex; align-items: center; justify-content: space-between; padding-bottom: 10px; border-bottom: 1px solid rgba(196, 197, 217, 0.25); margin-bottom: 12px; }
.cop-title { margin: 0; font-size: 0.9375rem; font-weight: 700; color: #111c2d; display: flex; align-items: center; gap: 2px; }
.cop-title-no { color: #0a66ff; }
.cop-edit { display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; font-size: 0.75rem; color: #0a66ff; background: #fff; border: 1px solid rgba(196, 197, 217, 0.5); border-radius: 4px; cursor: pointer; }
.cop-edit:hover { background: #eaf1ff; border-color: #0a66ff; }
.cop-edit-icon { font-size: 0.8125rem; }
.cop-total { font-size: 0.75rem; color: #4f6382; }
.cop-loading, .cop-error, .cop-empty { padding: 18px 0; text-align: center; color: #4f6382; font-size: 0.8125rem; }
.cop-error { color: #c51d13; }
.cop-empty-shell { min-height: 48px; border: 1px solid rgba(196, 197, 217, 0.22); border-radius: 4px; background: #f9fbff; }
.cop-grid { display: flex; flex-direction: column; border: 1px solid rgba(196, 197, 217, 0.25); border-radius: 4px; overflow: hidden; }
.cop-row-title { font-size: 0.75rem; font-weight: 700; color: #4b5f82; margin-top: 2px; }
.cop-row { display: grid; grid-template-columns: repeat(4, 1fr); border-bottom: 1px solid rgba(196, 197, 217, 0.2); }
.cop-row:last-child { border-bottom: none; }
.cop-cell { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-right: 1px solid rgba(196, 197, 217, 0.2); min-width: 0; }
.cop-cell:last-child { border-right: none; }
.cop-cell--highlight { background: #fffaf0; }
.cop-label { font-size: 0.6875rem; color: #6b7788; letter-spacing: 0.05px; }
.cop-value { font-size: 0.8125rem; color: #111c2d; font-weight: 500; word-break: break-all; line-height: 1.4; }
.cop-value--mono { font-family: 'Manrope', 'Consolas', monospace; font-size: 0.75rem; }
.cop-value--case-no { letter-spacing: 0.5px; font-weight: 700; }
.cop-value--amount { color: #c51d13; font-weight: 700; font-family: 'Manrope', monospace; }
.cop-contact-block { border-top: 1px dashed rgba(196, 197, 217, 0.45); margin-top: 10px; padding-top: 10px; }
.cop-contact-title { font-size: 0.8125rem; font-weight: 600; color: #4b5f82; margin-bottom: 8px; }
.cop-contact-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px 12px; }
.cop-rich-section { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
.cop-rich-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px 12px; }
.cop-rich-cell { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 10px 12px; background: #f5f8ff; border-radius: 4px; }
.cop-rich-panels { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.cop-rich-panel { padding: 12px 14px; background: #f5f8ff; border-radius: 6px; }
.cop-rich-text { color: #111c2d; font-size: 0.8125rem; line-height: 1.65; white-space: pre-wrap; word-break: break-word; }
.cop-groups { display: flex; flex-direction: column; gap: 14px; }
.cop-group-head { display: flex; align-items: center; gap: 6px; padding: 6px 2px; font-size: 0.8125rem; color: #4f6382; }
.cop-group-name { font-weight: 700; color: #111c2d; }
.cop-group-count { padding: 1px 6px; background: #eaf1ff; color: #0a66ff; border-radius: 10px; font-size: 0.6875rem; font-weight: 600; }
.cop-table-wrap { border: 1px solid rgba(196, 197, 217, 0.25); border-radius: 4px; overflow-x: auto; }
.cop-table { width: 100%; border-collapse: collapse; font-size: 0.8125rem; }
.cop-table th { background: #f5f8ff; font-size: 0.75rem; font-weight: 600; color: #4f6382; padding: 8px 10px; text-align: left; border-bottom: 1px solid rgba(196, 197, 217, 0.35); white-space: nowrap; }
.cop-table td { padding: 10px; border-bottom: 1px solid rgba(196, 197, 217, 0.18); color: #111c2d; vertical-align: top; }
.cop-table tbody tr:last-child td { border-bottom: none; }
.cop-table tbody tr:hover { background: #f9fbff; }
.cop-td-idx { color: #6b7788; }
.cop-td-name { font-weight: 600; }
.cop-td-mono { font-family: 'Manrope', 'Consolas', monospace; font-size: 0.75rem; color: #4f6382; }
.cop-td-addr { color: #4f6382; }
.cop-role { display: inline-block; padding: 2px 8px; background: #eaf1ff; color: #0a66ff; border-radius: 10px; font-size: 0.6875rem; font-weight: 600; white-space: nowrap; }
.cop-role-status { margin-left: 6px; color: #b45309; font-size: 0.6875rem; }
.cop-actions { display: flex; align-items: center; gap: 8px; }
.cop-btn-link { background: transparent; border: none; color: #0a66ff; font-size: 0.75rem; cursor: pointer; padding: 2px 4px; }
.cop-btn-link:disabled { color: #9aa3b6; cursor: not-allowed; }
.cop-btn-link:hover:not(:disabled) { text-decoration: underline; }
.cop-modal-backdrop { position: fixed; inset: 0; background: rgba(17, 28, 45, 0.32); display: flex; align-items: center; justify-content: center; z-index: 1600; }
.cop-modal { width: min(560px, calc(100vw - 24px)); background: #fff; border-radius: 6px; box-shadow: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06); overflow: hidden; }
.cop-modal-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; background: #f5f8ff; }
.cop-modal-head h4 { margin: 0; font-size: 0.9375rem; font-weight: 700; color: #111c2d; }
.cop-modal-close { border: none; background: transparent; color: #4f6382; cursor: pointer; font-size: 0.875rem; }
.cop-modal-body { padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
.cop-form-row { display: grid; grid-template-columns: 92px 1fr; align-items: start; gap: 8px; }
.cop-form-row label { color: #6b7788; font-size: 0.75rem; line-height: 30px; }
.cop-form-value { min-height: 30px; display: flex; align-items: center; color: #111c2d; font-size: 0.8125rem; }
.cop-form-row select,
.cop-form-row textarea { border: 1px solid rgba(196, 197, 217, 0.5); border-radius: 4px; padding: 6px 8px; font-size: 0.8125rem; color: #111c2d; background: #fff; }
.cop-form-row select:focus,
.cop-form-row textarea:focus { outline: none; border-color: #0a66ff; box-shadow: 0 0 0 2px rgba(10, 102, 255, 0.12); }
.cop-form-error { color: #c51d13; font-size: 0.75rem; }
.cop-modal-foot { padding: 10px 14px; display: flex; justify-content: flex-end; gap: 8px; background: #f9fbff; }
.cop-modal-btn { border: 1px solid rgba(196, 197, 217, 0.5); background: #fff; border-radius: 4px; padding: 6px 12px; font-size: 0.75rem; cursor: pointer; }
.cop-modal-btn--primary { border: none; color: #fff; background: linear-gradient(135deg, #0a66ff 0%, #39a7ff 100%); }
.cop-modal-btn:disabled { opacity: 0.6; cursor: not-allowed; }
@media (max-width: 1100px) {
  .cop-row { grid-template-columns: repeat(2, 1fr); }
  .cop-contact-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cop-rich-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .cop-rich-panels { grid-template-columns: 1fr; }
}
@media (max-width: 640px) {
  .cop-row { grid-template-columns: 1fr; }
  .cop-contact-grid { grid-template-columns: 1fr; }
  .cop-rich-grid { grid-template-columns: 1fr; }
  .cop-form-row { grid-template-columns: 1fr; }
}
</style>
