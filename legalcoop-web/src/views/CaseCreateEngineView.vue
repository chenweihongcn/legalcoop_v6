<script setup lang="ts">
/**
 * CaseCreateEngineView — 沉浸式业务调度引擎主页面
 * Dual-Phase Interactive Workspace orchestrator
 * Implements: 建档通道 + 介入阶段/主事项 + 建档深度 → 动态工作台
 */
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useCaseIntakeStore } from '../stores/caseIntake'
import { caseApi } from '../api/cases'
import { dictApi } from '../api/dictionary'
import { permApi, type CaseMemberDTO } from '../api/permission'
import { userApi } from '../api/users'
import type { UserListItem } from '../api/users'
import { DEFAULT_CASE_STATUS_ITEMS, type MainMatterDictItem, type CaseStatusDictItem, type StandardMatterDictItem } from '../types/dictionary'
import type {
  EngineConfigState, ItemOption, ComboRule,
  SectionDef, SubmitIntent, PartyRole, AssetCategory,
  PartyItem, ClueItem, AssetItem, MaterialItem,
  ValidationItem, StageHistoryEntry,
  CaseCloseRule, ItemPackSummary, StageOption,
  CurrentProcedureNode, CurrentTrackCode, ExecutionProcedureStatus,
} from '../types/case-engine'
import {
  getEngineAgencyMatter,
  getEngineAgencyStage,
  mapCurrentProcedureNodeToLegacyCompat,
  normalizeEngineCaseType,
  resolveEngineAgencyScope,
} from '../types/case-engine'
import { resolveCaseAmountSummary } from '../utils/case-amount-summary'

import BusinessBackButton from '../components/common/BusinessBackButton.vue'
import EngineConfigPanel from '../components/case-engine/EngineConfigPanel.vue'
import ConfigSummaryBar from '../components/case-engine/ConfigSummaryBar.vue'
import SubjectSharePanel from '../components/case-engine/SubjectSharePanel.vue'
import type { SubjectProfile } from '../types/subjects'
import SectionNavigator from '../components/case-engine/SectionNavigator.vue'
import WorkspaceCanvas from '../components/case-engine/WorkspaceCanvas.vue'
import BottomActionBar from '../components/case-engine/BottomActionBar.vue'
import CheckoutDrawer from '../components/case-engine/CheckoutDrawer.vue'
import MilestoneOverlay from '../components/case-engine/MilestoneOverlay.vue'
import LawyerSelector from '../components/LawyerSelector.vue'
import ProcedureCauseSelector from '../components/case-engine/ProcedureCauseSelector.vue'
import AmountCard from '../components/case-engine/AmountCard.vue'
import ClientPartyCard from '../components/case-engine/ClientPartyCard.vue'
import type { ClientPartyData } from '../components/case-engine/ClientPartyCard.vue'
import RespondentList from '../components/case-engine/RespondentList.vue'
import type { RespondentData } from '../components/case-engine/RespondentList.vue'
import { identifySubjectType } from '../utils/subject-identify'
import { normalizeCaseCategoryCode } from '../utils/case-display-semantics'
import { deriveCaseTeamAssignments, normalizeCaseTeamUserIds, syncCaseTeamAssignments } from '../utils/case-team-members'
import { getStageLabel } from '../config/caseTypeLabels'
import { caseSubjectApi } from '../api/subjects'
import type { CaseSubjectRelation } from '../types/subjects'
import { useToast } from '../composables/useToast'
import { buildCaseListLocation } from '../utils/case-management-lens'

const router = useRouter()
const route = useRoute()
const store = useCaseIntakeStore()
const toast = useToast()

const DEV_PREVIEW_TENANT_ID = 'T-DEMO-001'
const PREVIEW_DEV_PORTS = new Set(['4173', '5173'])

const PREVIEW_TEAM_USERS = [
  {
    userId: 'U-DEMO-ADMIN',
    displayName: '示例管理员',
    loginName: 'admin',
    mobile: null,
    email: null,
    roleCode: 'TEAM_LEAD',
    loginEnabled: true,
    status: 'ACTIVE',
    lastLoginAt: null,
    createdAt: null,
  },
]

const PREVIEW_STAGE_OPTIONS: StageOption[] = DEFAULT_CASE_STATUS_ITEMS
  .filter((item) => item.dictType === 'MAIN_STATUS' && item.status === 'ENABLED')
  .map((item) => ({
    code: item.code,
    name: item.name,
    desc: item.description || '',
  }))

const PREVIEW_CAUSE_OF_ACTION_OPTIONS = [
  { code: 'LOAN_CONTRACT_DISPUTE', name: '借款合同纠纷', description: '民间借贷、金融借款等执行衍生案件常见案由' },
  { code: 'SALE_CONTRACT_DISPUTE', name: '买卖合同纠纷', description: '买卖合同项下款项、违约责任等争议' },
  { code: 'SERVICE_CONTRACT_DISPUTE', name: '服务合同纠纷', description: '服务费、履约争议等常见合同类案由' },
  { code: 'LABOR_DISPUTE', name: '劳动争议', description: '劳动报酬、赔偿金、社保待遇等争议' },
]

const PREVIEW_ID_TYPE_OPTIONS = [
  { code: 'ID_CARD', name: '居民身份证', placeholder: '请输入18位身份证号码' },
  { code: 'BUSINESS_LICENSE', name: '统一社会信用代码', placeholder: '请输入18位统一社会信用代码' },
  { code: 'PASSPORT', name: '护照', placeholder: '请输入护照号码' },
  { code: 'OTHER_ID', name: '其他证件', placeholder: '请输入其他证件号码' },
]

const PREVIEW_CLUE_SOURCE_CATEGORY_OPTIONS = [
  { code: 'CLIENT_PROVIDED', name: '委托人提供', description: '由委托人直接提供的财产或线索信息' },
  { code: 'PUBLIC_SEARCH', name: '公开检索', description: '通过公开渠道检索取得的线索' },
  { code: 'LAWYER_DISCOVERY', name: '律师发现', description: '承办律师办理过程中主动发现的线索' },
]

const PREVIEW_MAIN_MATTERS: MainMatterDictItem[] = [
  {
    id: 'PREVIEW_ENFORCEMENT_FILING',
    code: 'PREVIEW_ENFORCEMENT_FILING',
    name: '申请执行',
    description: '准备执行申请材料并核对立案前要件',
    icon: '📌',
    groupCode: 'SMC_ENFORCEMENT_FILING',
    groupLabel: '执行立案',
    sortOrder: 10,
    defaultSubCodes: [],
    applicableCaseTypes: ['*'],
    status: 'ENABLED',
    builtIn: true,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'PREVIEW_ASSET_CLUE',
    code: 'PREVIEW_ASSET_CLUE',
    name: '财产线索梳理',
    description: '录入并校验可执行财产、账户、股权等线索',
    icon: '🔍',
    groupCode: 'SMC_ASSET_INVESTIGATION',
    groupLabel: '财产调查',
    sortOrder: 20,
    defaultSubCodes: [],
    applicableCaseTypes: ['*'],
    status: 'ENABLED',
    builtIn: true,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'PREVIEW_PROPERTY_PRESERVATION',
    code: 'PREVIEW_PROPERTY_PRESERVATION',
    name: '保全与控制措施',
    description: '整理查封、冻结、扣押等控制动作的准备事项',
    icon: '🛡️',
    groupCode: 'SMC_ASSET_PRESERVATION',
    groupLabel: '控制措施',
    sortOrder: 30,
    defaultSubCodes: [],
    applicableCaseTypes: ['*'],
    status: 'ENABLED',
    builtIn: true,
    createdAt: '',
    updatedAt: '',
  },
]

const EXECUTION_BASIS_TYPE_OPTIONS = [
  { value: 'JUDGMENT', label: '法院判决' },
  { value: 'RULING', label: '法院裁定' },
  { value: 'MEDIATION', label: '调解书' },
  { value: 'ARBITRATION_AWARD', label: '仲裁裁决' },
  { value: 'NOTARIAL_DEBT_DOC', label: '公证债权文书' },
  { value: 'PAYMENT_ORDER', label: '支付令' },
  { value: 'JUDICIAL_CONFIRMATION', label: '司法确认' },
  { value: 'SECURITY_RIGHTS_RULING', label: '实现担保物权裁定' },
  { value: 'ADMIN_DECISION', label: '行政决定' },
  { value: 'OTHER', label: '其他' },
] as const

const LEGAL_BASIS_SOURCE_OPTIONS = [
  { value: 'COURT_EFFECTIVE_DOC', label: '法院生效文书' },
  { value: 'ARBITRATION_EFFECTIVE_DOC', label: '仲裁裁决 / 仲裁调解' },
  { value: 'NOTARIAL_ENFORCEABLE_DOC', label: '公证赋强文书' },
  { value: 'NON_LITIGATION_EFFECTIVE_DOC', label: '司法确认 / 支付令 / 实现担保物权等' },
  { value: 'OTHER_ENFORCEABLE_DOC', label: '其他具有执行力的文书' },
] as const

const editCaseId = computed(() => String(route.params.caseId || '').trim())
const isEditMode = computed(() => route.name === 'case-edit' && !!editCaseId.value)

store.$reset()
store.config = {
  caseType: undefined,
  baseStatus: undefined,
  currentProcedureNode: undefined,
  currentTrackCode: undefined,
  executionProcedureStatus: undefined,
  agencyStage: undefined,
  processEntryStage: undefined,
  agencyMatter: undefined,
  mainItemCodes: [],
  mainItemCode: undefined,
  subItemCodes: [],
  intakeMode: 'STANDARD',
}
store.configLocked = isEditMode.value
store.phase = isEditMode.value ? 'WORKSPACE' : 'CONFIG'
const pageTitle = computed(() => isEditMode.value ? '编辑案件' : '新建案件')
const pageSubtitle = computed(() => isEditMode.value ? '标准模式编辑' : '先配置代理模型，再进入标准建档')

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

function pickFirstText(...values: unknown[]): string {
  for (const v of values) {
    if (v === null || v === undefined) continue
    const text = String(v).trim()
    if (text) return text
  }
  return ''
}

type CaseCategoryCode = 'EXECUTION' | 'LITIGATION_EXECUTION' | 'ARBITRATION_EXECUTION' | 'NON_LITIGATION_EXECUTION'
type CaseCategoryFormValue = '' | CaseCategoryCode

function normalizeCaseCategoryForForm(...values: unknown[]): CaseCategoryFormValue {
  for (const value of values) {
    const normalized = normalizeCaseCategoryCode(value)
    if (normalized) return normalized
  }
  return ''
}

function normalizeCurrentProcedureNodeValue(...values: unknown[]): CurrentProcedureNode | undefined {
  for (const value of values) {
    const normalized = String(value || '').trim().toUpperCase()
    if (normalized === 'FRONTEND_ACTIVE' || normalized === 'NONLITIGATION_ACTIVE' || normalized === 'LITIGATION_ACTIVE' || normalized === 'ARBITRATION_ACTIVE' || normalized === 'PRE_EXECUTION_READY' || normalized === 'EXECUTION_ACTIVE' || normalized === 'SPECIAL_SERVICE_ACTIVE') {
      return normalized as CurrentProcedureNode
    }
  }
  return undefined
}

function normalizeCurrentTrackCodeValue(...values: unknown[]): CurrentTrackCode | undefined {
  for (const value of values) {
    const normalized = String(value || '').trim().toUpperCase()
    if (normalized === 'FRONTEND' || normalized === 'EXECUTION_PREP' || normalized === 'EXECUTION' || normalized === 'SPECIAL_SERVICE') {
      return normalized as CurrentTrackCode
    }
  }
  return undefined
}

function normalizeExecutionProcedureStatusValue(...values: unknown[]): ExecutionProcedureStatus | undefined {
  for (const value of values) {
    const normalized = String(value || '').trim().toUpperCase()
    if (normalized === 'READY_TO_APPLY' || normalized === 'ACTIVE_FIRST' || normalized === 'SPECIAL_SERVICE') {
      return normalized as ExecutionProcedureStatus
    }
  }
  return undefined
}

function normalizeDesignatedContactIdentity(identityRaw: unknown): string {
  const raw = String(identityRaw || '').trim().toUpperCase()
  if (!raw) return ''
  const aliasMap: Record<string, string> = {
    '委托人本人': 'SELF',
    '委托代理人': 'AUTHORIZED_AGENT',
    '法定代理人': 'LEGAL_REPRESENTATIVE',
    '法定代表人': 'LEGAL_REPRESENTATIVE',
    '法定代表人（单位）': 'LEGAL_REPRESENTATIVE',
    '其他关系人': 'OTHER',
  }
  if (aliasMap[raw]) return aliasMap[raw]
  if (raw === 'LEGAL_AGENT') return 'LEGAL_REPRESENTATIVE'
  if (raw === 'SELF' || raw === 'AUTHORIZED_AGENT' || raw === 'LEGAL_REPRESENTATIVE' || raw === 'OTHER') return raw
  return raw
}

function normalizeClientInfo(raw: unknown, fallbackName = '') {
  const info = parseObjectLike(raw)
  const principalPhone = pickFirstText(info.principalPhone, info.mobile, info.telephone)
  const domicileAddress = pickFirstText(info.domicileAddress, info.address)
  const designatedContactName = pickFirstText(info.designatedContactName, info.contactName)
  const designatedContactIdentity = normalizeDesignatedContactIdentity(
    pickFirstText(info.designatedContactIdentity, info.contactIdentity, info.contactTitle)
  )
  const designatedContactPhone = pickFirstText(info.designatedContactPhone, info.contactPhone, info.phone)
  const designatedContactAddress = pickFirstText(info.designatedContactAddress, info.contactAddress)
  const emergencyContactName = pickFirstText(info.emergencyContactName, info.urgentContactName)
  const emergencyContactMobile = pickFirstText(info.emergencyContactMobile, info.urgentContactMobile, info.urgentContactPhone)

  return {
    clientName: pickFirstText(info.clientName, fallbackName),
    principalPhone,
    domicileAddress,
    legalRepName: pickFirstText(info.legalRepName),
    legalRepIdNumber: pickFirstText(info.legalRepIdNumber),
    designatedContactName,
    designatedContactIdentity,
    designatedContactPhone,
    designatedContactAddress,
    emergencyContactName,
    emergencyContactMobile,
    // 兼容旧字段
    address: domicileAddress,
    contactName: designatedContactName,
    contactTitle: designatedContactIdentity,
    contactPhone: designatedContactPhone,
    phone: designatedContactPhone,

    entrustmentScenario: pickFirstText(info.entrustmentScenario) as EntrustmentScenario | '',
    reEntrustChainRemark: pickFirstText(info.reEntrustChainRemark),
  }
}

// ── 日期分段输入 (yyyy/mm/dd) ──
const dateYearRef = ref<HTMLInputElement | null>(null)
const dateMonthRef = ref<HTMLInputElement | null>(null)
const dateDayRef = ref<HTMLInputElement | null>(null)
const datePickerRef = ref<HTMLInputElement | null>(null)
const dateY = ref('')
const dateM = ref('')
const dateD = ref('')
const calcDateYearRef = ref<HTMLInputElement | null>(null)
const calcDateMonthRef = ref<HTMLInputElement | null>(null)
const calcDateDayRef = ref<HTMLInputElement | null>(null)
const calcDatePickerRef = ref<HTMLInputElement | null>(null)
const calcDateY = ref('')
const calcDateM = ref('')
const calcDateD = ref('')
const makingDateYearRef = ref<HTMLInputElement | null>(null)
const makingDateMonthRef = ref<HTMLInputElement | null>(null)
const makingDateDayRef = ref<HTMLInputElement | null>(null)
const makingDatePickerRef = ref<HTMLInputElement | null>(null)
const makingDateY = ref('')
const makingDateM = ref('')
const makingDateD = ref('')
const effectiveDateYearRef = ref<HTMLInputElement | null>(null)
const effectiveDateMonthRef = ref<HTMLInputElement | null>(null)
const effectiveDateDayRef = ref<HTMLInputElement | null>(null)
const effectiveDatePickerRef = ref<HTMLInputElement | null>(null)
const effectiveDateY = ref('')
const effectiveDateM = ref('')
const effectiveDateD = ref('')

function emitDateValue() {
  if (dateY.value.length === 4 && dateM.value && dateD.value) {
    basicForm.value.intakeDate = `${dateY.value}-${dateM.value.padStart(2,'0')}-${dateD.value.padStart(2,'0')}`
  } else if (!dateY.value && !dateM.value && !dateD.value) {
    basicForm.value.intakeDate = ''
  }
}
function onDateYearInput(e: Event) {
  const el = e.target as HTMLInputElement
  let v = el.value.replace(/\D/g, '').slice(0, 4)
  el.value = v; dateY.value = v; emitDateValue()
  if (v.length === 4) nextTick(() => dateMonthRef.value?.focus())
}
function onDateMonthInput(e: Event) {
  const el = e.target as HTMLInputElement
  let v = el.value.replace(/\D/g, '').slice(0, 2)
  const n = parseInt(v, 10)
  if (v.length === 1 && n > 1) v = '0' + v
  if (v.length === 2 && (n < 1 || n > 12)) v = n > 12 ? '12' : '01'
  el.value = v; dateM.value = v; emitDateValue()
  if (v.length === 2) nextTick(() => dateDayRef.value?.focus())
}
function onDateDayInput(e: Event) {
  const el = e.target as HTMLInputElement
  let v = el.value.replace(/\D/g, '').slice(0, 2)
  const n = parseInt(v, 10)
  if (v.length === 1 && n > 3) v = '0' + v
  if (v.length === 2 && (n < 1 || n > 31)) v = n > 31 ? '31' : '01'
  el.value = v; dateD.value = v; emitDateValue()
}
function onDateMonthKeydown(e: KeyboardEvent) { if (e.key === 'Backspace' && !dateM.value) dateYearRef.value?.focus() }
function onDateDayKeydown(e: KeyboardEvent) { if (e.key === 'Backspace' && !dateD.value) dateMonthRef.value?.focus() }
function onDsiWrapClick(e: MouseEvent) {
  const tag = (e.target as HTMLElement).tagName
  if (tag === 'INPUT' || tag === 'BUTTON') return
  openDatePicker()
}
function openDatePicker() {
  const el = datePickerRef.value
  if (!el) return
  // 同步当前分段值到隐藏 input
  if (dateY.value.length === 4 && dateM.value && dateD.value) {
    el.value = `${dateY.value}-${dateM.value.padStart(2,'0')}-${dateD.value.padStart(2,'0')}`
  }
  try { el.showPicker() } catch { el.click() }
}
function onDatePicked(e: Event) {
  const v = (e.target as HTMLInputElement).value
  if (!v) return
  const parts = v.split('-')
  if (parts.length !== 3) return
  const y = parts[0] ?? ''
  const m = parts[1] ?? ''
  const d = parts[2] ?? ''
  dateY.value = y; dateM.value = m; dateD.value = d
  emitDateValue()
}

function syncDateSegmentsFromValue(value?: string | null) {
  const match = String(value || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) {
    dateY.value = ''
    dateM.value = ''
    dateD.value = ''
    return
  }
  dateY.value = match[1] || ''
  dateM.value = match[2] || ''
  dateD.value = match[3] || ''
}

function emitCalcDateValue() {
  if (calcDateY.value.length === 4 && calcDateM.value && calcDateD.value) {
    basicForm.value.calculationBaseDate = `${calcDateY.value}-${calcDateM.value.padStart(2, '0')}-${calcDateD.value.padStart(2, '0')}`
  } else if (!calcDateY.value && !calcDateM.value && !calcDateD.value) {
    basicForm.value.calculationBaseDate = ''
  }
}

function onCalcDateYearInput(e: Event) {
  const el = e.target as HTMLInputElement
  let v = el.value.replace(/\D/g, '').slice(0, 4)
  el.value = v
  calcDateY.value = v
  emitCalcDateValue()
  if (v.length === 4) nextTick(() => calcDateMonthRef.value?.focus())
}

function onCalcDateMonthInput(e: Event) {
  const el = e.target as HTMLInputElement
  let v = el.value.replace(/\D/g, '').slice(0, 2)
  const n = parseInt(v, 10)
  if (v.length === 1 && n > 1) v = '0' + v
  if (v.length === 2 && (n < 1 || n > 12)) v = n > 12 ? '12' : '01'
  el.value = v
  calcDateM.value = v
  emitCalcDateValue()
  if (v.length === 2) nextTick(() => calcDateDayRef.value?.focus())
}

function onCalcDateDayInput(e: Event) {
  const el = e.target as HTMLInputElement
  let v = el.value.replace(/\D/g, '').slice(0, 2)
  const n = parseInt(v, 10)
  if (v.length === 1 && n > 3) v = '0' + v
  if (v.length === 2 && (n < 1 || n > 31)) v = n > 31 ? '31' : '01'
  el.value = v
  calcDateD.value = v
  emitCalcDateValue()
}

function onCalcDateMonthKeydown(e: KeyboardEvent) {
  if (e.key === 'Backspace' && !calcDateM.value) calcDateYearRef.value?.focus()
}

function onCalcDateDayKeydown(e: KeyboardEvent) {
  if (e.key === 'Backspace' && !calcDateD.value) calcDateMonthRef.value?.focus()
}

function onCalcDsiWrapClick(e: MouseEvent) {
  const tag = (e.target as HTMLElement).tagName
  if (tag === 'INPUT' || tag === 'BUTTON') return
  openCalcDatePicker()
}

function openCalcDatePicker() {
  const el = calcDatePickerRef.value
  if (!el) return
  if (calcDateY.value.length === 4 && calcDateM.value && calcDateD.value) {
    el.value = `${calcDateY.value}-${calcDateM.value.padStart(2, '0')}-${calcDateD.value.padStart(2, '0')}`
  }
  try { el.showPicker() } catch { el.click() }
}

function onCalcDatePicked(e: Event) {
  const v = (e.target as HTMLInputElement).value
  if (!v) {
    calcDateY.value = ''
    calcDateM.value = ''
    calcDateD.value = ''
    basicForm.value.calculationBaseDate = ''
    return
  }
  const parts = v.split('-')
  if (parts.length !== 3) return
  const y = parts[0] ?? ''
  const m = parts[1] ?? ''
  const d = parts[2] ?? ''
  calcDateY.value = y
  calcDateM.value = m
  calcDateD.value = d
  emitCalcDateValue()
}

function syncCalcDateSegmentsFromValue(value?: string | null) {
  const match = String(value || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) {
    calcDateY.value = ''
    calcDateM.value = ''
    calcDateD.value = ''
    return
  }
  calcDateY.value = match[1] || ''
  calcDateM.value = match[2] || ''
  calcDateD.value = match[3] || ''
}

function emitMakingDateValue() {
  if (makingDateY.value.length === 4 && makingDateM.value && makingDateD.value) {
    legalBasis.value.makingDate = `${makingDateY.value}-${makingDateM.value.padStart(2, '0')}-${makingDateD.value.padStart(2, '0')}`
  } else if (!makingDateY.value && !makingDateM.value && !makingDateD.value) {
    legalBasis.value.makingDate = ''
  }
}

function onMakingDateYearInput(e: Event) {
  const el = e.target as HTMLInputElement
  let v = el.value.replace(/\D/g, '').slice(0, 4)
  el.value = v
  makingDateY.value = v
  emitMakingDateValue()
  if (v.length === 4) nextTick(() => makingDateMonthRef.value?.focus())
}

function onMakingDateMonthInput(e: Event) {
  const el = e.target as HTMLInputElement
  let v = el.value.replace(/\D/g, '').slice(0, 2)
  const n = parseInt(v, 10)
  if (v.length === 1 && n > 1) v = '0' + v
  if (v.length === 2 && (n < 1 || n > 12)) v = n > 12 ? '12' : '01'
  el.value = v
  makingDateM.value = v
  emitMakingDateValue()
  if (v.length === 2) nextTick(() => makingDateDayRef.value?.focus())
}

function onMakingDateDayInput(e: Event) {
  const el = e.target as HTMLInputElement
  let v = el.value.replace(/\D/g, '').slice(0, 2)
  const n = parseInt(v, 10)
  if (v.length === 1 && n > 3) v = '0' + v
  if (v.length === 2 && (n < 1 || n > 31)) v = n > 31 ? '31' : '01'
  el.value = v
  makingDateD.value = v
  emitMakingDateValue()
}

function onMakingDateMonthKeydown(e: KeyboardEvent) {
  if (e.key === 'Backspace' && !makingDateM.value) makingDateYearRef.value?.focus()
}

function onMakingDateDayKeydown(e: KeyboardEvent) {
  if (e.key === 'Backspace' && !makingDateD.value) makingDateMonthRef.value?.focus()
}

function onMakingDsiWrapClick(e: MouseEvent) {
  const tag = (e.target as HTMLElement).tagName
  if (tag === 'INPUT' || tag === 'BUTTON') return
  openMakingDatePicker()
}

function openMakingDatePicker() {
  const el = makingDatePickerRef.value
  if (!el) return
  if (makingDateY.value.length === 4 && makingDateM.value && makingDateD.value) {
    el.value = `${makingDateY.value}-${makingDateM.value.padStart(2, '0')}-${makingDateD.value.padStart(2, '0')}`
  }
  try { el.showPicker() } catch { el.click() }
}

function onMakingDatePicked(e: Event) {
  const v = (e.target as HTMLInputElement).value
  if (!v) {
    makingDateY.value = ''
    makingDateM.value = ''
    makingDateD.value = ''
    legalBasis.value.makingDate = ''
    return
  }
  const parts = v.split('-')
  if (parts.length !== 3) return
  const y = parts[0] ?? ''
  const m = parts[1] ?? ''
  const d = parts[2] ?? ''
  makingDateY.value = y
  makingDateM.value = m
  makingDateD.value = d
  emitMakingDateValue()
}

function syncMakingDateSegmentsFromValue(value?: string | null) {
  const match = String(value || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) {
    makingDateY.value = ''
    makingDateM.value = ''
    makingDateD.value = ''
    return
  }
  makingDateY.value = match[1] || ''
  makingDateM.value = match[2] || ''
  makingDateD.value = match[3] || ''
}

function emitEffectiveDateValue() {
  if (effectiveDateY.value.length === 4 && effectiveDateM.value && effectiveDateD.value) {
    const nextValue = `${effectiveDateY.value}-${effectiveDateM.value.padStart(2, '0')}-${effectiveDateD.value.padStart(2, '0')}`
    legalBasis.value.effectiveDate = nextValue
    legalBasis.value.effectiveAt = nextValue
  } else if (!effectiveDateY.value && !effectiveDateM.value && !effectiveDateD.value) {
    legalBasis.value.effectiveDate = ''
    legalBasis.value.effectiveAt = ''
  }
}

function onEffectiveDateYearInput(e: Event) {
  const el = e.target as HTMLInputElement
  let v = el.value.replace(/\D/g, '').slice(0, 4)
  el.value = v
  effectiveDateY.value = v
  emitEffectiveDateValue()
  if (v.length === 4) nextTick(() => effectiveDateMonthRef.value?.focus())
}

function onEffectiveDateMonthInput(e: Event) {
  const el = e.target as HTMLInputElement
  let v = el.value.replace(/\D/g, '').slice(0, 2)
  const n = parseInt(v, 10)
  if (v.length === 1 && n > 1) v = '0' + v
  if (v.length === 2 && (n < 1 || n > 12)) v = n > 12 ? '12' : '01'
  el.value = v
  effectiveDateM.value = v
  emitEffectiveDateValue()
  if (v.length === 2) nextTick(() => effectiveDateDayRef.value?.focus())
}

function onEffectiveDateDayInput(e: Event) {
  const el = e.target as HTMLInputElement
  let v = el.value.replace(/\D/g, '').slice(0, 2)
  const n = parseInt(v, 10)
  if (v.length === 1 && n > 3) v = '0' + v
  if (v.length === 2 && (n < 1 || n > 31)) v = n > 31 ? '31' : '01'
  el.value = v
  effectiveDateD.value = v
  emitEffectiveDateValue()
}

function onEffectiveDateMonthKeydown(e: KeyboardEvent) {
  if (e.key === 'Backspace' && !effectiveDateM.value) effectiveDateYearRef.value?.focus()
}

function onEffectiveDateDayKeydown(e: KeyboardEvent) {
  if (e.key === 'Backspace' && !effectiveDateD.value) effectiveDateMonthRef.value?.focus()
}

function onEffectiveDsiWrapClick(e: MouseEvent) {
  const tag = (e.target as HTMLElement).tagName
  if (tag === 'INPUT' || tag === 'BUTTON') return
  openEffectiveDatePicker()
}

function openEffectiveDatePicker() {
  const el = effectiveDatePickerRef.value
  if (!el) return
  if (effectiveDateY.value.length === 4 && effectiveDateM.value && effectiveDateD.value) {
    el.value = `${effectiveDateY.value}-${effectiveDateM.value.padStart(2, '0')}-${effectiveDateD.value.padStart(2, '0')}`
  }
  try { el.showPicker() } catch { el.click() }
}

function onEffectiveDatePicked(e: Event) {
  const v = (e.target as HTMLInputElement).value
  if (!v) {
    effectiveDateY.value = ''
    effectiveDateM.value = ''
    effectiveDateD.value = ''
    legalBasis.value.effectiveDate = ''
    legalBasis.value.effectiveAt = ''
    return
  }
  const parts = v.split('-')
  if (parts.length !== 3) return
  const y = parts[0] ?? ''
  const m = parts[1] ?? ''
  const d = parts[2] ?? ''
  effectiveDateY.value = y
  effectiveDateM.value = m
  effectiveDateD.value = d
  emitEffectiveDateValue()
}

function syncEffectiveDateSegmentsFromValue(value?: string | null) {
  const match = String(value || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!match) {
    effectiveDateY.value = ''
    effectiveDateM.value = ''
    effectiveDateD.value = ''
    return
  }
  effectiveDateY.value = match[1] || ''
  effectiveDateM.value = match[2] || ''
  effectiveDateD.value = match[3] || ''
}

function getTodayDateString() {
  const now = new Date()
  const year = String(now.getFullYear())
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function decodeTenantTokenPayload() {
  try {
    const token = localStorage.getItem('lc_token') || ''
    const parts = token.split('.')
    if (parts.length < 2) return null
    const binary = atob(parts[1]!.replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>
  } catch {
    return null
  }
}

function resolveCurrentUserId() {
  const payload = decodeTenantTokenPayload()
  return String(payload?.user_id || payload?.sub || '').trim()
}

function shouldUseLocalPreviewFallback() {
  if (typeof window === 'undefined') return false
  if (window.location.hostname !== '127.0.0.1' || !PREVIEW_DEV_PORTS.has(window.location.port)) return false
  return String(decodeTenantTokenPayload()?.tenant_id || '').trim() === DEV_PREVIEW_TENANT_ID
}

// ── Item / Combo options ──
const mainItemOptions = ref<ItemOption[]>([])

const stageOptions = ref<StageOption[]>([])

const subItemOptions = ref<ItemOption[]>([])

const comboRules = ref<ComboRule[]>([])
const allMainMatters = ref<MainMatterDictItem[]>([])
const subjectBaseCategoryOptions = ref<CaseStatusDictItem[]>([])
const mainProcedureOptions = ref<CaseStatusDictItem[]>([])
const subProcedureOptions = ref<CaseStatusDictItem[]>([])
const procedureRoleOptions = ref<CaseStatusDictItem[]>([])

function mapStandardMatterToMainMatter(item: StandardMatterDictItem): MainMatterDictItem {
  return {
    id: item.matterCode,
    code: item.matterCode,
    name: item.nameZh,
    description: item.description,
    icon: '',
    groupCode: item.categoryCode,
    groupLabel: item.categoryNameZh || item.categoryCode,
    sortOrder: item.sortOrder,
    defaultSubCodes: [],
    applicableCaseTypes: [],
    status: item.status,
    builtIn: item.builtIn,
    createdAt: item.createdAt || '',
    updatedAt: item.updatedAt || '',
  }
}

const ROLE_TO_BASE_CATEGORY_MAP: Record<string, string> = {
  APPLICANT_EXECUTION: 'CREDITOR_SIDE',
  APPLICANT: 'CREDITOR_SIDE',
  PLAINTIFF: 'CREDITOR_SIDE',
  APPELLANT: 'CREDITOR_SIDE',
  ARBITRATION_APPLICANT: 'CREDITOR_SIDE',
  PRESERVATION_APPLICANT: 'CREDITOR_SIDE',
  RETRIAL_APPLICANT: 'CREDITOR_SIDE',
  NON_LIT_APPLICANT: 'CREDITOR_SIDE',

  PERSON_SUBJECT_TO_EXECUTION: 'DEBTOR_SIDE',
  RESPONDENT: 'DEBTOR_SIDE',
  DEFENDANT: 'DEBTOR_SIDE',
  APPELLEE: 'DEBTOR_SIDE',
  ARBITRATION_RESPONDENT: 'DEBTOR_SIDE',
  PRESERVATION_RESPONDENT: 'DEBTOR_SIDE',
  RETRIAL_RESPONDENT: 'DEBTOR_SIDE',
  NON_LIT_RESPONDENT: 'DEBTOR_SIDE',

  OUTSIDER: 'OTHER_PARTICIPANT',
}

function inferBaseCategoryFromProcedureRole(roleCode?: string) {
  const normalized = String(roleCode || '').trim().toUpperCase()
  if (!normalized) return 'RELATED_PARTY'
  return ROLE_TO_BASE_CATEGORY_MAP[normalized] || 'RELATED_PARTY'
}

function normalizeDictItems(items: CaseStatusDictItem[] = []) {
  return items
    .filter(i => i.status === 'ENABLED')
    .slice()
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
}

function buildPreviewCaseStatusDict(dictType: CaseStatusDictItem['dictType']) {
  return normalizeDictItems(
    DEFAULT_CASE_STATUS_ITEMS
      .filter((item) => item.dictType === dictType)
      .map((item) => ({
        ...item,
        id: `${item.dictType}-${item.code}`,
        createdAt: '',
        updatedAt: '',
      } as CaseStatusDictItem))
  )
}

function getSubProcedureOptionsForMain(mainProcedureCode?: string) {
  const mainCode = String(mainProcedureCode || '').trim().toUpperCase()
  if (!mainCode) return []
  return subProcedureOptions.value.filter(i => String(i.mappingCode || '').trim().toUpperCase() === mainCode)
}

function getProcedureRoleOptionsForSub(subProcedureCode?: string) {
  const subCode = String(subProcedureCode || '').trim().toUpperCase()
  if (!subCode) return []
  return procedureRoleOptions.value.filter(i => {
    const mapCode = String(i.mappingCode || '').trim().toUpperCase()
    return !mapCode || mapCode === subCode
  })
}

// ── 证件类型相关的提示和占位符 ──
function getIdNumberHint(idType?: string) {
  const hints: Record<string, string> = {
    ID_CARD: '18位',
    BUSINESS_LICENSE: '18位统一社会信用代码',
    PASSPORT: '5-9位护照号',
    OTHER_ID: '其他证件号',
  }
  return hints[idType || ''] || '证件号'
}

function getIdNumberPlaceholder(idType?: string) {
  const placeholders: Record<string, string> = {
    ID_CARD: '请输入18位身份证号码',
    BUSINESS_LICENSE: '请输入18位统一社会信用代码',
    PASSPORT: '请输入护照号码',
    OTHER_ID: '请输入其他证件号码',
  }
  return placeholders[idType || ''] || '请输入证件号码'
}

function normalizePartyProcedureSelection(party: PartyItem) {
  const availableMain = mainProcedureOptions.value
  if (availableMain.length > 0) {
    const hasMain = availableMain.some(i => i.code === party.mainProcedureCode)
    if (!hasMain) {
      const execution = availableMain.find(i => i.code === 'EXECUTION')
      party.mainProcedureCode = execution?.code || availableMain[0]?.code
    }
  }

  const availableSub = getSubProcedureOptionsForMain(party.mainProcedureCode)
  if (availableSub.length > 0) {
    const hasSub = availableSub.some(i => i.code === party.subProcedureCode)
    if (!hasSub) {
      const preferred = PARTY_ROLE_DEFAULTS[party.role]?.subProcedureCode
      party.subProcedureCode = availableSub.find(i => i.code === preferred)?.code || availableSub[0]?.code
    }
  } else {
    party.subProcedureCode = ''
  }

  const availableRoles = getProcedureRoleOptionsForSub(party.subProcedureCode)
  if (availableRoles.length > 0) {
    const hasRole = availableRoles.some(i => i.code === party.procedureRoleCode)
    if (!hasRole) {
      const preferred = PARTY_ROLE_DEFAULTS[party.role]?.procedureRoleCode
      party.procedureRoleCode = availableRoles.find(i => i.code === preferred)?.code || availableRoles[0]?.code
    }
  } else {
    party.procedureRoleCode = ''
  }

  const availableBase = subjectBaseCategoryOptions.value
  if (availableBase.length > 0) {
    const inferredBase = inferBaseCategoryFromProcedureRole(party.procedureRoleCode)
    const hasBase = availableBase.some(i => i.code === party.baseCategoryCode)
    if (!hasBase) {
      party.baseCategoryCode = availableBase.find(i => i.code === inferredBase)?.code || availableBase[0]?.code
    }
  } else {
    party.baseCategoryCode = inferBaseCategoryFromProcedureRole(party.procedureRoleCode)
  }
}

function onPartyMainProcedureChange(party: PartyItem) {
  const subs = getSubProcedureOptionsForMain(party.mainProcedureCode)
  party.subProcedureCode = subs[0]?.code || ''
  onPartySubProcedureChange(party)
}

function onPartySubProcedureChange(party: PartyItem) {
  const roles = getProcedureRoleOptionsForSub(party.subProcedureCode)
  party.procedureRoleCode = roles[0]?.code || ''
  onPartyProcedureRoleChange(party)
}

function onPartyProcedureRoleChange(party: PartyItem) {
  const inferredBase = inferBaseCategoryFromProcedureRole(party.procedureRoleCode)
  if (!party.baseCategoryCode || !subjectBaseCategoryOptions.value.some(i => i.code === party.baseCategoryCode)) {
    party.baseCategoryCode = inferredBase
  }
}

async function loadProcedureRoleDictOptions() {
  if (shouldUseLocalPreviewFallback()) {
    subjectBaseCategoryOptions.value = buildPreviewCaseStatusDict('SUBJECT_BASE_CATEGORY')
    mainProcedureOptions.value = buildPreviewCaseStatusDict('MAIN_PROCEDURE_TYPE')
    subProcedureOptions.value = buildPreviewCaseStatusDict('SUB_PROCEDURE_TYPE')
    procedureRoleOptions.value = buildPreviewCaseStatusDict('CASE_PROCEDURE_ROLE')
    partiesList.value.forEach(p => normalizePartyProcedureSelection(p))
    return
  }

  try {
    const [baseCats, mainProcs, subProcs, procRoles] = await Promise.all([
      dictApi.listCaseStatusDict('SUBJECT_BASE_CATEGORY'),
      dictApi.listCaseStatusDict('MAIN_PROCEDURE_TYPE'),
      dictApi.listCaseStatusDict('SUB_PROCEDURE_TYPE'),
      dictApi.listCaseStatusDict('CASE_PROCEDURE_ROLE'),
    ])

    subjectBaseCategoryOptions.value = normalizeDictItems(baseCats)
    mainProcedureOptions.value = normalizeDictItems(mainProcs)
    subProcedureOptions.value = normalizeDictItems(subProcs)
    procedureRoleOptions.value = normalizeDictItems(procRoles)
  } catch {
    if (shouldUseLocalPreviewFallback()) {
      subjectBaseCategoryOptions.value = buildPreviewCaseStatusDict('SUBJECT_BASE_CATEGORY')
      mainProcedureOptions.value = buildPreviewCaseStatusDict('MAIN_PROCEDURE_TYPE')
      subProcedureOptions.value = buildPreviewCaseStatusDict('SUB_PROCEDURE_TYPE')
      procedureRoleOptions.value = buildPreviewCaseStatusDict('CASE_PROCEDURE_ROLE')
    } else {
      subjectBaseCategoryOptions.value = []
      mainProcedureOptions.value = []
      subProcedureOptions.value = []
      procedureRoleOptions.value = []
    }
  }

  partiesList.value.forEach(p => normalizePartyProcedureSelection(p))
}

function normalizeCaseTypeForDict(caseType?: string) {
  return normalizeEngineCaseType(caseType) || undefined
}

function getCaseTypeAliases(caseType?: string) {
  const normalized = normalizeEngineCaseType(caseType)
  if (normalized === 'FULL_PROCESS') return ['FULL_PROCESS', 'FULL_PROCESS_CASE']
  if (normalized === 'STAGE_PROCESS') return ['STAGE_PROCESS', 'STAGE_PROCESS_CASE']
  if (normalized === 'MATTER_PROCESS') return ['MATTER_PROCESS', 'SINGLE_MATTER', 'MATTER_PROCESS_CASE', 'SINGLE_MATTER_CASE']
  return caseType ? [caseType] : []
}

function matchMainMatterCaseType(applicableCaseTypes: string[] | undefined, caseType?: string) {
  if (!caseType) return true
  if (!applicableCaseTypes || !applicableCaseTypes.length) return true
  const aliases = getCaseTypeAliases(caseType)
  return applicableCaseTypes.includes('*') || aliases.some(alias => applicableCaseTypes.includes(alias))
}

function applyMainMatterOptions(caseType?: string) {
  const visibleMain = allMainMatters.value
    .filter(m => m.status === 'ENABLED')
    .filter(m => matchMainMatterCaseType(m.applicableCaseTypes, caseType))
    .sort((a, b) => a.sortOrder - b.sortOrder)

  mainItemOptions.value = visibleMain.map(m => ({ code: m.code, name: m.name, desc: m.description, icon: m.icon }))
  comboRules.value = visibleMain.map(m => ({ mainItemCode: m.code, validSubCodes: m.defaultSubCodes || [] }))
}

async function reloadMainMattersByCaseType(caseType?: string) {
  try {
    const matters = await dictApi.listStandardMatters({ intakeOnly: true })
    allMainMatters.value = matters.map(mapStandardMatterToMainMatter)
  } catch {
    allMainMatters.value = []
  }
  applyMainMatterOptions(caseType)
}

function normalizeProcessEntryStageCode(stage?: string): string {
  const normalized = String(stage || '').trim().toUpperCase()
  if (!normalized) return ''
  if (normalized.endsWith('_ENTRY')) return normalized.replace(/_ENTRY$/, '')
  return normalized
}

// ── Case type derived: close rule, collection goal, item pack ──
const activeAgencyScope = computed(() => resolveEngineAgencyScope(store.config))
const isSingleMatter = computed(() => activeAgencyScope.value === 'MATTER_PROCESS')
const isFullProcess = computed(() => activeAgencyScope.value === 'FULL_PROCESS')
const activeCurrentProcedureNode = computed<CurrentProcedureNode>(() => {
  const explicit = normalizeCurrentProcedureNodeValue(store.config.currentProcedureNode)
  if (explicit) return explicit
  const normalizedStage = String(getEngineAgencyStage(store.config) || '').trim().toUpperCase()
  if (isSingleMatter.value) return 'SPECIAL_SERVICE_ACTIVE'
  if (normalizedStage === 'FIRST_ENFORCEMENT' || normalizedStage === 'EXECUTION_APPLICATION' || normalizedStage === 'RESTORED_ENFORCEMENT' || normalizedStage === 'POST_TERMINATION_THIS_TIME_MANAGING' || normalizedStage === 'POST_TERMINATED_EXECUTION') {
    return 'EXECUTION_ACTIVE'
  }
  if (normalizedStage === 'PRE_EXECUTION' || store.config.baseStatus === 'HAS_ENFORCEMENT_BASIS') {
    return 'PRE_EXECUTION_READY'
  }
  return 'FRONTEND_ACTIVE'
})
const currentProcedureCompat = computed(() => mapCurrentProcedureNodeToLegacyCompat({
  agencyScope: activeAgencyScope.value,
  currentProcedureNode: activeCurrentProcedureNode.value,
  currentTrackCode: store.config.currentTrackCode,
  executionProcedureStatus: store.config.executionProcedureStatus,
  agencyStage: store.config.agencyStage,
  processEntryStage: store.config.processEntryStage,
  agencyMatter: getEngineAgencyMatter(store.config),
}))
const currentTrackCode = computed<CurrentTrackCode>(() => currentProcedureCompat.value.currentTrackCode)
const activeExecutionProcedureStatus = computed<ExecutionProcedureStatus | undefined>(() => currentProcedureCompat.value.executionProcedureStatus)
const compatDerivedBaseStatus = computed(() => currentProcedureCompat.value.baseStatus)
const compatDerivedAgencyStage = computed(() => currentProcedureCompat.value.agencyStage)
const compatDerivedMainStatusCode = computed(() => currentProcedureCompat.value.mainStatusCode)
const compatDerivedLawyerEntryStageCode = computed(() => currentProcedureCompat.value.lawyerEntryStageCode)
const compatDerivedStageCode = computed(() => currentProcedureCompat.value.stageCode)
const isPostTerminationManagingPreset = computed(() => activeCurrentProcedureNode.value === 'EXECUTION_ACTIVE' && compatDerivedMainStatusCode.value === 'POST_TERMINATION_THIS_TIME_MANAGING')
const requiresLegalBasis = computed(() => currentProcedureCompat.value.shouldRequireLegalBasis)
const allowExecutionCourt = computed(() => currentProcedureCompat.value.allowExecutionCourt)
const allowExecutionCaseNo = computed(() => currentProcedureCompat.value.allowExecutionCaseNo)
const requiresExecutionAnchorFields = computed(() => isPostTerminationManagingPreset.value)
const recommendPrimaryProceeding = computed(() => currentProcedureCompat.value.recommendPrimaryProceeding)
const recommendedProceedingFamily = computed(() => currentProcedureCompat.value.recommendedProceedingFamily)
const currentProcedureNodeLabel = computed(() => {
  if (isPostTerminationManagingPreset.value) {
    return '已进入执行程序（终本续管）'
  }
  return ({
    FRONTEND_ACTIVE: '前端处置 / 尚未立案',
    NONLITIGATION_ACTIVE: '非诉程序中',
    LITIGATION_ACTIVE: '诉讼中',
    ARBITRATION_ACTIVE: '仲裁中',
    PRE_EXECUTION_READY: '已具执行条件，待申请执行',
    EXECUTION_ACTIVE: '已进入执行程序',
    SPECIAL_SERVICE_ACTIVE: '专项服务中 / 无独立程序节点',
  } as const)[activeCurrentProcedureNode.value]
})
const isFullProcessWithEnforcementBasis = computed(() => requiresLegalBasis.value)
const executionStageInfoTitle = computed(() => requiresExecutionAnchorFields.value ? '终本续管锚点信息' : '执行程序信息')
const selectedMainItemCodes = computed(() => {
  const fromNew = Array.isArray(store.config.mainItemCodes) ? store.config.mainItemCodes : []
  const fallback = [store.config.agencyMatter, store.config.mainItemCode, ...(store.config.subItemCodes || [])].filter((s): s is string => !!s)
  return Array.from(new Set((fromNew.length ? fromNew : fallback).filter(Boolean)))
})

const closeRule = computed<CaseCloseRule>(() =>
  isSingleMatter.value ? 'ITEM_COMPLETION' : 'STAGE_PROGRESSION'
)
const collectionGoal = computed(() => isFullProcess.value)

const itemPack = computed<ItemPackSummary | undefined>(() => {
  if (!isSingleMatter.value || selectedMainItemCodes.value.length === 0) return undefined
  const statuses: Record<string, 'PENDING'> = {}
  selectedMainItemCodes.value.forEach(c => { statuses[c] = 'PENDING' })
  return {
    mainItemCodes: [...selectedMainItemCodes.value],
    mainItemCode: selectedMainItemCodes.value[0],
    subItemCodes: selectedMainItemCodes.value.slice(1),
    closeRule: 'ITEM_COMPLETION',
    collectionGoal: false,
    itemStatuses: statuses,
  }
})

// ── Item-driven business field hints for SINGLE_MATTER ──
const itemBusinessHint = computed(() => {
  const code = selectedMainItemCodes.value[0]
  const normalized = String(code || '').trim().toUpperCase()
  if (!normalized) return null
  if (normalized.startsWith('SM_INVEST_')) {
    return { title: '财产调查专项', focus: ['调查对象', '调查范围', '交付成果'] }
  }
  if (normalized.startsWith('SM_DOC_')) {
    return { title: '法律文书专项', focus: ['文书类型', '交付内容', '完成标准'] }
  }
  if (normalized.startsWith('SM_CONSULT_')) {
    return { title: '咨询研判专项', focus: ['咨询方向', '预期产出', '交付形式'] }
  }
  if (normalized.startsWith('SM_PRESERVE_')) {
    return { title: '财产保全专项', focus: ['保全对象', '保全金额', '申请时限'] }
  }
  if (normalized.startsWith('SM_ENF_FILING_')) {
    return { title: '执行立案专项', focus: ['执行依据', '立案法院', '需补材料'] }
  }
  if (normalized.startsWith('SM_ENF_CONTROL_')) {
    return { title: '执行查控专项', focus: ['申请目标', '控制措施', '结果跟进'] }
  }
  if (normalized.startsWith('SM_DISPOSAL_')) {
    return { title: '财产处置专项', focus: ['处置标的', '处置方式', '成交结果'] }
  }
  if (normalized.startsWith('SM_RECOVERY_')) {
    return { title: '回款分配专项', focus: ['回款节点', '划付安排', '分配结果'] }
  }
  if (normalized.startsWith('SM_REMEDY_')) {
    return { title: '异议救济专项', focus: ['救济路径', '程序节点', '目标结果'] }
  }
  if (normalized.startsWith('SM_POST_TERM_')) {
    return { title: '终本续管专项', focus: ['续管目标', '恢复条件', '新线索动作'] }
  }
  if (normalized.startsWith('SM_SPECIAL_')) {
    return { title: '专项事项', focus: ['专项目标', '交付边界', '完成标准'] }
  }
  return null
})

// ── Sections definition (收敛为5区块收案建档) ──
const sections = computed<SectionDef[]>(() => [
  { key: 'basic', title: '基础信息', icon: '📋', status: store.sectionStatuses.basic || 'NOT_STARTED' },
  { key: 'procedure', title: '程序识别', icon: '⚖️', status: store.sectionStatuses.procedure || 'NOT_STARTED' },
  { key: 'amount', title: '标的信息', icon: '💰', status: store.sectionStatuses.amount || 'NOT_STARTED' },
  { key: 'client', title: '委托人商务信息', icon: '🏢', status: store.sectionStatuses.client || 'NOT_STARTED' },
  { key: 'parties', title: '主体信息', icon: '👥', status: store.sectionStatuses.parties || 'NOT_STARTED' },
])

const activeSection = ref('basic')

// ── 执行案件三步向导状态 ──
const currentStep = ref(1)
const creditorDocType = ref('')
const caseSourceStatus = ref('PRE_FILING')
const applicantSameAsClient = ref(true)  // 项目层委托人始终同步为程序层申请执行人
const step3Title = computed(() => {
  if (isPostTerminationManagingPreset.value) return '终本续管案件建档'
  if (activeCurrentProcedureNode.value === 'EXECUTION_ACTIVE') return requiresLegalBasis.value ? '执行依据与执行程序建档' : '执行程序建档'
  if (activeCurrentProcedureNode.value === 'NONLITIGATION_ACTIVE') return '非诉程序建档'
  if (activeCurrentProcedureNode.value === 'LITIGATION_ACTIVE') return '诉讼程序建档'
  if (activeCurrentProcedureNode.value === 'ARBITRATION_ACTIVE') return '仲裁程序建档'
  if (requiresLegalBasis.value) return '执行依据摘要建档'
  if (activeCurrentProcedureNode.value === 'SPECIAL_SERVICE_ACTIVE') return '专项服务建档'
  return '案件基本信息建档'
})
const step3CardTitle = computed(() => {
  if (isPostTerminationManagingPreset.value) return '终本续管案件'
  if (activeCurrentProcedureNode.value === 'EXECUTION_ACTIVE') return requiresLegalBasis.value ? '执行依据与执行程序' : '执行程序'
  if (activeCurrentProcedureNode.value === 'NONLITIGATION_ACTIVE') return '非诉程序'
  if (activeCurrentProcedureNode.value === 'LITIGATION_ACTIVE') return '诉讼程序'
  if (activeCurrentProcedureNode.value === 'ARBITRATION_ACTIVE') return '仲裁程序'
  if (requiresLegalBasis.value) return '执行依据摘要'
  if (activeCurrentProcedureNode.value === 'SPECIAL_SERVICE_ACTIVE') return '专项服务'
  return '案件基本信息'
})
const configSummaryText = computed(() => {
  const scopeLabel = isFullProcess.value
    ? '全流程代理'
    : activeAgencyScope.value === 'STAGE_PROCESS'
      ? '阶段代理'
      : activeAgencyScope.value === 'MATTER_PROCESS'
        ? '事项代理'
        : '未配置'
  const modeLabel = ({ QUICK: '极速模式', STANDARD: '标准模式', PROFESSIONAL: '专业模式' } as Record<string, string>)[store.config.intakeMode || ''] || '标准模式'
  const matterLabel = activeAgencyScope.value === 'MATTER_PROCESS' ? getEngineAgencyMatter(store.config) : ''
  return [scopeLabel, currentProcedureNodeLabel.value, matterLabel, modeLabel].filter(Boolean).join(' / ')
})

type EntrustmentScenario = 'CLIENT_IS_PARTY' | 'SEPARATE_AGENT' | 'RE_ENTRUST_FINAL_CONTACT' | 'MULTI_CLIENT_MULTI_PARTY'

const entrustmentScenario = ref<EntrustmentScenario>('CLIENT_IS_PARTY')
const reEntrustChainRemark = ref('')
const clientBatchCount = ref(1)
const respondentBatchCount = ref(1)
const step1GlobalError = ref('')
const submitErrorMessage = ref('')

const ENTRUSTMENT_SCENARIO_OPTIONS: Array<{ value: EntrustmentScenario; title: string; desc: string }> = [
  {
    value: 'CLIENT_IS_PARTY',
    title: '委托人 = 当事人',
    desc: '仅填写一次委托人信息，程序层当事人自动同步。',
  },
  {
    value: 'SEPARATE_AGENT',
    title: '当事人→单层委托人对接',
    desc: '委托人与当事人分开维护，明确指定对接人。',
  },
  {
    value: 'RE_ENTRUST_FINAL_CONTACT',
    title: '多层转委托，仅对接最终委托人',
    desc: '补充授权链路备注，并锁定唯一联系人。',
  },
  {
    value: 'MULTI_CLIENT_MULTI_PARTY',
    title: '多委托人 + 多当事人',
    desc: '委托人/当事人分别批量新增，互不干扰。',
  },
]

const selectedEntrustmentScenarioOption = computed(
  () => ENTRUSTMENT_SCENARIO_OPTIONS.find((opt) => opt.value === entrustmentScenario.value) ?? {
    value: 'CLIENT_IS_PARTY' as EntrustmentScenario,
    title: '委托人即程序当事人',
    desc: '委托人与程序主体保持一一对应，适用于最常见的单委托场景。',
  }
)

const entrustmentRoleNote = computed(() => {
  if (entrustmentScenario.value === 'CLIENT_IS_PARTY') return '当前场景下程序层当事人自动同步委托人。'
  if (entrustmentScenario.value === 'MULTI_CLIENT_MULTI_PARTY') return '支持多委托人与多当事人分别批量维护。'
  return '委托人在具体程序中的角色将根据程序类型自动匹配。'
})

const WIZARD_STEPS = [
  { key: 'step1', label: '委托人信息' },
  { key: 'step2', label: '对方当事人信息' },
  { key: 'step3', label: '案件基本信息' },
]

type PartyFieldErrors = {
  name?: string
  idNumber?: string
  principalPhone?: string
  domicileAddress?: string
  legalRepIdNumber?: string
  designatedContactName?: string
  designatedContactIdentity?: string
  designatedContactPhone?: string
  designatedContactAddress?: string
}

// Declare early to avoid TDZ when computed entries are evaluated during setup.
const partiesList = ref<PartyItem[]>([])

function getPartyCorpExtra(party?: PartyItem) {
  const fallback = (party?.relationTags as any)?.[0]?.corpExtra || {}
  const current = (party as any)?.corpExtra || {}
  return { ...fallback, ...current }
}

const clientPartyEntries = computed(() =>
  partiesList.value
    .map((party, index) => ({ party, index }))
    .filter((entry) => entry.party.role === 'CLIENT')
)

const respondentEntries = computed(() =>
  partiesList.value
    .map((party, index) => ({ party, index }))
    .filter((entry) => entry.party.role === 'RESPONDENT')
)

const MAINLAND_MOBILE_REGEX = /^1[3-9]\d{9}$/

function isValidMainlandMobile(value: string) {
  const normalized = String(value || '').trim()
  if (!normalized) return true
  return MAINLAND_MOBILE_REGEX.test(normalized)
}

function hasAnyDesignatedContact(entry: PartyItem) {
  const model = toClientPartyCardModel(entry)
  return [
    model.designatedContactName,
    model.designatedContactIdentity,
    model.designatedContactPhone,
    model.designatedContactAddress,
  ].some(v => String(v || '').trim())
}

const finalContactOwnerIndex = computed(() => {
  if (entrustmentScenario.value !== 'RE_ENTRUST_FINAL_CONTACT') return 0
  const firstFilled = clientPartyEntries.value.findIndex((entry) => hasAnyDesignatedContact(entry.party))
  return firstFilled >= 0 ? firstFilled : 0
})

function enforceSingleFinalContact() {
  if (entrustmentScenario.value !== 'RE_ENTRUST_FINAL_CONTACT') return
  const keeperRow = finalContactOwnerIndex.value
  clientPartyEntries.value.forEach((entry, idx) => {
    if (idx === keeperRow) return
    const party = entry.party
    const extra = getPartyCorpExtra(party)
    ;(party as any).corpExtra = {
      ...extra,
      designatedContactName: '',
      designatedContactIdentity: '',
      designatedContactPhone: '',
      designatedContactAddress: '',
      contactName: '',
      contactTitle: '',
      contactPhone: '',
    }
  })
}

watch(entrustmentScenario, (next) => {
  applicantSameAsClient.value = next === 'CLIENT_IS_PARTY'
  step1GlobalError.value = ''
  if (next === 'RE_ENTRUST_FINAL_CONTACT') {
    enforceSingleFinalContact()
  }
})

function toClientPartyCardModel(party: PartyItem): ClientPartyData {
  const extra = getPartyCorpExtra(party)
  const normalized = normalizeClientInfo(extra, party.name || '')
  return {
    name: party.name || '',
    idNumber: party.idNumber || '',
    principalPhone: pickFirstText(extra.principalPhone, normalized.principalPhone, party.phone),
    domicileAddress: pickFirstText(extra.domicileAddress, normalized.domicileAddress, party.address),
    partyKind: extra.partyKind || undefined,
    legalRepName: pickFirstText(extra.legalRepName),
    legalRepIdNumber: pickFirstText(extra.legalRepIdNumber),
    designatedContactName: pickFirstText(extra.designatedContactName, normalized.designatedContactName),
    designatedContactIdentity: normalizeDesignatedContactIdentity(
      pickFirstText(extra.designatedContactIdentity, normalized.designatedContactIdentity)
    ) as ClientPartyData['designatedContactIdentity'],
    designatedContactPhone: pickFirstText(extra.designatedContactPhone, normalized.designatedContactPhone),
    designatedContactAddress: pickFirstText(extra.designatedContactAddress, normalized.designatedContactAddress),
    emergencyContactName: pickFirstText(extra.emergencyContactName, normalized.emergencyContactName),
    emergencyContactMobile: pickFirstText(extra.emergencyContactMobile, normalized.emergencyContactMobile),

    // 兼容旧字段
    address: pickFirstText(extra.domicileAddress, normalized.domicileAddress, party.address),
    phone: pickFirstText(extra.principalPhone, normalized.principalPhone, party.phone),
    contactName: pickFirstText(extra.designatedContactName, normalized.designatedContactName),
    contactPhone: pickFirstText(extra.designatedContactPhone, normalized.designatedContactPhone),
    contactTitle: normalizeDesignatedContactIdentity(
      pickFirstText(extra.designatedContactIdentity, normalized.designatedContactIdentity)
    ),
  }
}

function updateClientPartyAt(listIndex: number, value: ClientPartyData) {
  const cur = partiesList.value[listIndex]
  if (!cur || cur.role !== 'CLIENT') return
  const normalizedIdentity = normalizeDesignatedContactIdentity(value.designatedContactIdentity)
  const normalizedDomicile = String(value.domicileAddress || '').trim()
  const normalizedPrincipalPhone = String(value.principalPhone || '').trim()
  const normalizedContactPhone = String(value.designatedContactPhone || '').trim()
  const normalizedEmergencyMobile = String(value.emergencyContactMobile || '').trim()
  const nextExtra = {
    ...getPartyCorpExtra(cur),
    partyKind: value.partyKind,
    legalRepName: value.legalRepName,
    legalRepIdNumber: value.legalRepIdNumber,
    principalPhone: normalizedPrincipalPhone,
    domicileAddress: normalizedDomicile,
    designatedContactName: value.designatedContactName,
    designatedContactIdentity: normalizedIdentity,
    designatedContactPhone: normalizedContactPhone,
    designatedContactAddress: value.designatedContactAddress,
    emergencyContactName: value.emergencyContactName,
    emergencyContactMobile: normalizedEmergencyMobile,

    // 兼容旧字段
    contactName: value.designatedContactName,
    contactPhone: normalizedContactPhone,
    contactTitle: normalizedIdentity,
  }
  partiesList.value[listIndex] = {
    ...cur,
    name: value.name,
    idNumber: value.idNumber,
    phone: normalizedPrincipalPhone,
    address: normalizedDomicile,
    relationTags: Array.isArray(cur.relationTags) ? cur.relationTags.filter(tag => typeof tag === 'string') : [],
  }
  ;(partiesList.value[listIndex] as any).corpExtra = nextExtra

  if (entrustmentScenario.value === 'RE_ENTRUST_FINAL_CONTACT') {
    const lockOwner = finalContactOwnerIndex.value
    const currentClientRowIndex = clientPartyEntries.value.findIndex((entry) => entry.index === listIndex)
    if (currentClientRowIndex >= 0 && currentClientRowIndex !== lockOwner) {
      ;(partiesList.value[listIndex] as any).corpExtra = {
        ...nextExtra,
        designatedContactName: '',
        designatedContactIdentity: '',
        designatedContactPhone: '',
        designatedContactAddress: '',
        contactName: '',
        contactPhone: '',
        contactTitle: '',
      }
    }
    enforceSingleFinalContact()
  }

  const rowIndex = clientPartyEntries.value.findIndex((entry) => entry.index === listIndex)
  if (rowIndex >= 0 && stepErrors.value.step1[rowIndex]) {
    const detected = identifySubjectType(value.idNumber)
    const isCompany = value.partyKind === 'company' || (value.partyKind !== 'person' && !!detected && detected.lv1 !== 'NATURAL_PERSON')
    const hasAnyContact = [
      value.designatedContactName,
      normalizedIdentity,
      normalizedContactPhone,
      value.designatedContactAddress,
    ].some(v => String(v || '').trim())
    const contactPhoneError = normalizedContactPhone
      ? (isValidMainlandMobile(normalizedContactPhone) ? undefined : '联系人手机号格式不正确')
      : ((isCompany || hasAnyContact) ? stepErrors.value.step1[rowIndex]?.designatedContactPhone : undefined)
    stepErrors.value.step1[rowIndex] = {
      name: value.name.trim() ? undefined : stepErrors.value.step1[rowIndex]?.name,
      idNumber: value.idNumber.trim() ? undefined : stepErrors.value.step1[rowIndex]?.idNumber,
      principalPhone: normalizedPrincipalPhone
        ? (isValidMainlandMobile(normalizedPrincipalPhone) ? undefined : '手机号码格式不正确')
        : undefined,
      legalRepIdNumber: value.legalRepIdNumber.trim() ? undefined : stepErrors.value.step1[rowIndex]?.legalRepIdNumber,
      designatedContactName: (isCompany || hasAnyContact) && value.designatedContactName.trim() ? undefined : stepErrors.value.step1[rowIndex]?.designatedContactName,
      designatedContactIdentity: (isCompany || hasAnyContact) && normalizedIdentity ? undefined : stepErrors.value.step1[rowIndex]?.designatedContactIdentity,
      designatedContactPhone: contactPhoneError,
      designatedContactAddress: value.designatedContactAddress.trim() ? undefined : stepErrors.value.step1[rowIndex]?.designatedContactAddress,
    }
  }
}

function updateRespondentAt(listIndex: number, value: RespondentData) {
  const cur = partiesList.value[listIndex]
  if (!cur || cur.role !== 'RESPONDENT') return
  partiesList.value[listIndex] = {
    ...cur,
    name: value.name,
    idNumber: value.idNumber,
    phone: cur.phone,
    address: value.address,
  }

  const rowIndex = respondentEntries.value.findIndex((entry) => entry.index === listIndex)
  if (rowIndex >= 0 && stepErrors.value.step2[rowIndex]) {
    stepErrors.value.step2[rowIndex] = {
      name: value.name.trim() ? undefined : stepErrors.value.step2[rowIndex]?.name,
      idNumber: value.idNumber.trim() ? undefined : stepErrors.value.step2[rowIndex]?.idNumber,
    }
  }
}

function addClientParty() {
  partiesList.value.push(createParty('CLIENT'))
  stepErrors.value.step1 = [...stepErrors.value.step1, {}]
  if (entrustmentScenario.value === 'RE_ENTRUST_FINAL_CONTACT') {
    enforceSingleFinalContact()
  }
}

function addClientPartyBatch() {
  const count = Math.min(20, Math.max(1, Number(clientBatchCount.value) || 1))
  for (let i = 0; i < count; i += 1) addClientParty()
}

function removeClientParty(listIndex: number) {
  if (clientPartyEntries.value.length <= 1) return
  partiesList.value.splice(listIndex, 1)
  validateStep1Required()
}

function addRespondentParty() {
  partiesList.value.push(createParty('RESPONDENT'))
  stepErrors.value.step2 = [...stepErrors.value.step2, {}]
}

function addRespondentPartyBatch() {
  const count = Math.min(20, Math.max(1, Number(respondentBatchCount.value) || 1))
  for (let i = 0; i < count; i += 1) addRespondentParty()
}

function removeRespondentParty(listIndex: number) {
  if (respondentEntries.value.length <= 1) return
  partiesList.value.splice(listIndex, 1)
  validateStep2Required()
}

// ── Per-field validation errors for the 3-step wizard ──
const stepErrors = ref<{
  step1: PartyFieldErrors[]
  step2: PartyFieldErrors[]
  step3: {
    caseCategory?: string
    causeCode?: string
    intakeDate?: string
    sourceLawyerId?: string
    caseName?: string
    preProcedureTypeCode?: string
    sourceType?: string
    creditorDocType?: string
    executionBasisNo?: string
    makingCourt?: string
    makingDate?: string
    executionCourt?: string
    executionCaseNo?: string
    targetAmount?: string
    interestAmount?: string
    penaltyAmount?: string
    delayInterestAmount?: string
    otherFeeAmount?: string
  }
}>({ step1: [], step2: [], step3: {} })

const step1RequiredIssueCount = computed(() => {
  const rowCount = stepErrors.value.step1.reduce((total, row) => {
    return total + Object.values(row).filter(Boolean).length
  }, 0)
  return rowCount + (step1GlobalError.value ? 1 : 0)
})

const step2RequiredIssueCount = computed(() => {
  return stepErrors.value.step2.reduce((total, row) => total + Object.values(row).filter(Boolean).length, 0)
})

const step3RequiredIssueCount = computed(() => {
  return Object.values(stepErrors.value.step3).filter(Boolean).length
})

function validateStep1Required() {
  step1GlobalError.value = ''
  const errs = clientPartyEntries.value.map((entry) => {
    const row: PartyFieldErrors = {}
    const normalized = normalizeClientInfo(getPartyCorpExtra(entry.party), entry.party.name || '')
    const detected = identifySubjectType(String(entry.party.idNumber || ''))
    const extra = getPartyCorpExtra(entry.party)
    const isCompany = extra.partyKind === 'company' || (extra.partyKind !== 'person' && !!detected && detected.lv1 !== 'NATURAL_PERSON')
    const hasAnyContact = [
      normalized.designatedContactName,
      normalized.designatedContactIdentity,
      normalized.designatedContactPhone,
      normalized.designatedContactAddress,
    ].some(v => String(v || '').trim())
    const principalPhone = String(normalized.principalPhone || '').trim()
    const designatedContactPhone = String(normalized.designatedContactPhone || '').trim()
    if (!String(entry.party.name || '').trim()) row.name = '请填写姓名/单位全称'
    if (!String(entry.party.idNumber || '').trim()) row.idNumber = '请填写证件号码'
    if (principalPhone && !isValidMainlandMobile(principalPhone)) row.principalPhone = '手机号码格式不正确'
    if (isCompany && normalized.legalRepIdNumber && !/^\d{17}[\dXx]$/.test(normalized.legalRepIdNumber)) {
      row.legalRepIdNumber = '法定代表人公民身份号码格式不正确'
    }
    const currentRowIndex = clientPartyEntries.value.findIndex((x) => x.index === entry.index)
    const requiresContact = entrustmentScenario.value !== 'RE_ENTRUST_FINAL_CONTACT' || currentRowIndex === finalContactOwnerIndex.value
    if (requiresContact && (isCompany || hasAnyContact) && !normalized.designatedContactName) row.designatedContactName = '请填写联系人姓名'
    if (requiresContact && (isCompany || hasAnyContact) && !normalized.designatedContactIdentity) row.designatedContactIdentity = '请选择联系人身份'
    if (requiresContact && (isCompany || hasAnyContact) && !normalized.designatedContactPhone) {
      row.designatedContactPhone = '请填写联系人手机号'
    } else if (requiresContact && designatedContactPhone && !isValidMainlandMobile(designatedContactPhone)) {
      row.designatedContactPhone = '联系人手机号格式不正确'
    }
    return row
  })
  stepErrors.value.step1 = errs
  const rowOk = errs.every((e) => !e.name && !e.idNumber && !e.principalPhone && !e.legalRepIdNumber && !e.designatedContactName && !e.designatedContactIdentity && !e.designatedContactPhone)
  if (!rowOk) return false

  if (entrustmentScenario.value === 'RE_ENTRUST_FINAL_CONTACT') {
    const owners = clientPartyEntries.value.filter((entry) => hasAnyDesignatedContact(entry.party)).length
    if (owners !== 1) {
      step1GlobalError.value = '多层转委托场景下必须锁定唯一联系人，请仅在一名委托人中维护联系人信息。'
      return false
    }
    if (!String(reEntrustChainRemark.value || '').trim()) {
      step1GlobalError.value = '请补充转委托授权链路备注。'
      return false
    }
  }

  return true
}

function validateStep2Required() {
  const errs = respondentEntries.value.map((entry) => {
    const row: PartyFieldErrors = {}
    if (!String(entry.party.name || '').trim()) row.name = '请填写对方当事人姓名'
    if (!String(entry.party.idNumber || '').trim()) row.idNumber = '请填写证件号码'
    return row
  })
  stepErrors.value.step2 = errs
  return errs.every((e) => !e.name && !e.idNumber)
}

function validateStep3Required() {
  const errs: typeof stepErrors.value.step3 = {}
  const resolvedCaseCategory = String(basicForm.value.caseCategory || currentProcedureCompat.value.caseCategory || '').trim()
  if (!resolvedCaseCategory) errs.caseCategory = '案件类别为必填项'
  if (!String(basicForm.value.causeCode || '').trim()) errs.causeCode = '初定案由为必填项'
  if (!String(basicForm.value.intakeDate || '').trim()) errs.intakeDate = '收案时间为必填项'
  if (!String(basicForm.value.sourceLawyerId || '').trim()) errs.sourceLawyerId = '案源律师为必填项'
  if (!finalCaseName.value) errs.caseName = '请填写案件名称或先补齐自动命名所需信息'
  if (isNonlitProcedureTypeRequired.value && !resolvedPreProcedureTypeCode.value) {
    errs.preProcedureTypeCode = '请选择非诉程序类型'
  }
  if (isLitigationProcedureTypeRequired.value && !resolvedLitigationProcedureTypeCode.value) {
    errs.preProcedureTypeCode = '请选择诉讼程序类型'
  }
  if (isArbitrationProcedureTypeRequired.value && !resolvedArbitrationProcedureTypeCode.value) {
    errs.preProcedureTypeCode = '请选择仲裁程序类型'
  }
  if (requiresLegalBasis.value) {
    if (!String(legalBasis.value.sourceType || '').trim()) errs.sourceType = '执行依据来源为必填项'
    if (!String(creditorDocType.value || '').trim()) errs.creditorDocType = '执行依据类型为必填项'
    if (!String(legalBasis.value.docNo || '').trim()) errs.executionBasisNo = '文书案号为必填项'
    if (!String(legalBasis.value.issuingOrg || legalBasis.value.makingCourt || '').trim()) errs.makingCourt = '作出机构为必填项'
    const amountText = String(basicForm.value.targetAmount || '').trim()
    if (amountText) {
      const amount = Number(amountText)
      if (!Number.isFinite(amount) || amount < 0) {
        errs.targetAmount = '标的额不能为负数'
      }
    }
  }
  if (requiresExecutionAnchorFields.value) {
    if (!String(stageFields.value.enforcementCourt || '').trim()) errs.executionCourt = '终本续管案件请填写执行法院'
    if (!String(stageFields.value.enforcementCaseNo || '').trim()) errs.executionCaseNo = '终本续管案件请填写原执行案号'
  }
  if (String(basicForm.value.interestAmount || '').trim()) {
    const amount = Number(basicForm.value.interestAmount)
    if (!Number.isFinite(amount) || amount < 0) errs.interestAmount = '利息金额不能为负数'
  }
  if (String(basicForm.value.penaltyAmount || '').trim()) {
    const amount = Number(basicForm.value.penaltyAmount)
    if (!Number.isFinite(amount) || amount < 0) errs.penaltyAmount = '违约金不能为负数'
  }
  if (String(basicForm.value.delayInterestAmount || '').trim()) {
    const amount = Number(basicForm.value.delayInterestAmount)
    if (!Number.isFinite(amount) || amount < 0) errs.delayInterestAmount = '迟延履行利息不能为负数'
  }
  if (String(basicForm.value.otherFeeAmount || '').trim()) {
    const amount = Number(basicForm.value.otherFeeAmount)
    if (!Number.isFinite(amount) || amount < 0) errs.otherFeeAmount = '其他费用不能为负数'
  }
  stepErrors.value.step3 = errs
  return Object.keys(errs).length === 0
}

function scrollToFirstErrorAndFocus() {
  nextTick(() => {
    const firstErr = document.querySelector<HTMLElement>('.cpc-input--error, .rl-input--error, .form-input--error, .dsi-wrap--error, .form-field--has-error')
    if (!firstErr) return
    firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' })
    if (typeof (firstErr as any).focus === 'function') {
      ;(firstErr as any).focus()
    } else {
      const childInput = firstErr.querySelector('input, textarea, [tabindex]') as HTMLElement | null
      childInput?.focus?.()
    }
  })
}
function goToStep(n: number) {
  if (n === 2) {
    const ok = validateStep1Required()
    if (!ok) {
      scrollToFirstErrorAndFocus()
      return
    }
  }
  if (n === 3) {
    const ok = validateStep2Required()
    if (!ok) {
      scrollToFirstErrorAndFocus()
      return
    }
  }
  currentStep.value = n
}

// ── Stage tracking: 接入起点 ≠ 当前阶段 ──
const currentStage = computed(() => 'INTAKE')
const stageHistory = ref<StageHistoryEntry[]>([])

// Initialize the first stage history entry when config is locked
watch(() => store.configLocked, (locked) => {
  if (locked && stageHistory.value.length === 0) {
    stageHistory.value.push({
      fromStage: null,
      toStage: currentStage.value,
      changedAt: new Date().toISOString(),
      reason: '建档初始化：案件首次接入系统',
    })
  }
})

watch(() => store.config.caseType, async (nextCaseType, prevCaseType) => {
  if (nextCaseType === prevCaseType) return
  await reloadMainMattersByCaseType(nextCaseType)
  const validCodes = new Set(mainItemOptions.value.map(x => x.code))
  const kept = selectedMainItemCodes.value.filter(code => validCodes.has(code))
  if (kept.length !== selectedMainItemCodes.value.length) {
    store.config.mainItemCodes = kept
    store.config.mainItemCode = kept[0]
    store.config.subItemCodes = kept.slice(1)
  }
})

// ── Form fields: Basic ──
const basicForm = ref({
  caseName: '',
  caseNameManual: false,
  caseCategory: '' as CaseCategoryFormValue,
  causeCode: '' as string | null,           // 标准案由代码
  causeRemark: '',                          // 补充说明
  intakeDate: '',
  sourceLawyerId: '' as string | null,      // userId（nullable）
  supervisingLawyerId: '' as string | null, // userId（nullable）
  leadLawyerId: '' as string | null,        // userId（nullable）
  assistantLawyerIds: [] as string[],
  riskLevel: 'MEDIUM' as string,
  summary: '',
  targetAmount: '',
  interestAmount: '',
  penaltyAmount: '',
  delayInterestAmount: '',
  otherFeeAmount: '',
  calculationBaseDate: '',
  targetAmountType: 'EXACT' as 'EXACT' | 'ESTIMATE',
  // ── 程序识别新增字段 ──
  procedureCategoryL1: '',
  procedureCategoryL2: '',
  // ── 标的信息新增字段 ──
  principalNature: '',
})

const NONLITIGATION_PRE_PROCEDURE_TYPES = ['PAYMENT_ORDER', 'JUDICIAL_CONFIRMATION', 'SECURITY_REALIZATION', 'NOTARIZED_DEBT_EXEC'] as const
const LITIGATION_PROCEDURE_TYPES = ['CIVIL_FIRST_INSTANCE', 'CIVIL_SECOND_INSTANCE', 'CIVIL_RETRIAL'] as const
const ARBITRATION_PROCEDURE_TYPES = ['COMMERCIAL_ARBITRATION'] as const

const NONLITIGATION_TYPE_OPTIONS = [
  { value: 'PAYMENT_ORDER', label: '支付令', hint: '适用于债权债务关系明确、给付内容确定的支付令程序。' },
  { value: 'JUDICIAL_CONFIRMATION', label: '司法确认 / 确认调解协议', hint: '适用于已形成调解协议并进入司法确认程序的案件。' },
  { value: 'SECURITY_REALIZATION', label: '实现担保物权', hint: '适用于通过非诉程序实现担保物权的案件。' },
  { value: 'NOTARIZED_DEBT_EXEC', label: '公证赋强', hint: '适用于已经进入公证赋强程序、尚未转入执行申请的案件。' },
] as const

const LITIGATION_TYPE_OPTIONS = [
  { value: 'CIVIL_FIRST_INSTANCE', label: '民事一审', hint: '适用于已经进入法院民事一审审理程序的阶段代理案件。' },
  { value: 'CIVIL_SECOND_INSTANCE', label: '民事二审', hint: '适用于已经进入法院民事二审审理程序、当前仍以诉讼推进为主的阶段代理案件。' },
  { value: 'CIVIL_RETRIAL', label: '民事再审', hint: '仅适用于法院已经裁定或决定进入正式民事再审程序、当前仍以诉讼推进为主的阶段代理案件；不包含申请再审服务。' },
] as const

const ARBITRATION_TYPE_OPTIONS = [
  { value: 'COMMERCIAL_ARBITRATION', label: '民商事仲裁', hint: '适用于案件已经被仲裁机构正式受理，并正在推进民商事仲裁程序的案件。' },
] as const

const FULL_PROCESS_LITIGATION_TYPE_OPTIONS = [
  { value: 'CIVIL_FIRST_INSTANCE', label: '民事一审', hint: '适用于案件已经进入法院民事一审审理程序，且委托范围覆盖后续执前准备、申请执行、执行推进与回款管理的全流程代理案件。' },
] as const

function normalizeSubtypeByAllowedValues(values: unknown[], allowedValues: readonly string[]): string {
  for (const value of values) {
    const normalized = String(value || '').trim().toUpperCase()
    if (allowedValues.includes(normalized)) {
      return normalized
    }
  }
  return ''
}

function normalizeNonlitSubtype(...values: unknown[]): string {
  return normalizeSubtypeByAllowedValues(values, NONLITIGATION_PRE_PROCEDURE_TYPES as unknown as readonly string[])
}

function normalizeLitigationSubtype(...values: unknown[]): string {
  return normalizeSubtypeByAllowedValues(values, LITIGATION_PROCEDURE_TYPES as unknown as readonly string[])
}

function normalizeArbitrationSubtype(...values: unknown[]): string {
  return normalizeSubtypeByAllowedValues(values, ARBITRATION_PROCEDURE_TYPES as unknown as readonly string[])
}

const resolvedPreProcedureTypeCode = computed(() => {
  if (activeCurrentProcedureNode.value !== 'NONLITIGATION_ACTIVE') return ''
  return normalizeNonlitSubtype(basicForm.value.procedureCategoryL2)
})

const activeLitigationTypeOptions = computed<ReadonlyArray<{ value: string; label: string; hint: string }>>(() => (
  isFullProcess.value ? FULL_PROCESS_LITIGATION_TYPE_OPTIONS : LITIGATION_TYPE_OPTIONS
))

const activeLitigationProcedureTypes = computed<readonly string[]>(() => activeLitigationTypeOptions.value.map((item) => item.value))

const resolvedLitigationProcedureTypeCode = computed(() => {
  if (activeCurrentProcedureNode.value !== 'LITIGATION_ACTIVE') return ''
  return normalizeSubtypeByAllowedValues([basicForm.value.procedureCategoryL2], activeLitigationProcedureTypes.value)
})

const resolvedArbitrationProcedureTypeCode = computed(() => {
  if (activeCurrentProcedureNode.value !== 'ARBITRATION_ACTIVE') return ''
  return normalizeArbitrationSubtype(basicForm.value.procedureCategoryL2)
})

const isNonlitProcedureTypeRequired = computed(() => activeCurrentProcedureNode.value === 'NONLITIGATION_ACTIVE')
const isLitigationProcedureTypeRequired = computed(() => activeCurrentProcedureNode.value === 'LITIGATION_ACTIVE')
const isArbitrationProcedureTypeRequired = computed(() => activeCurrentProcedureNode.value === 'ARBITRATION_ACTIVE')
const isProcedureCategoryL2Required = computed(() => isNonlitProcedureTypeRequired.value || isLitigationProcedureTypeRequired.value || isArbitrationProcedureTypeRequired.value)

const currentProcedureTypeOptions = computed<ReadonlyArray<{ value: string; label: string; hint: string }>>(() => {
  if (isNonlitProcedureTypeRequired.value) return NONLITIGATION_TYPE_OPTIONS
  if (isLitigationProcedureTypeRequired.value) return activeLitigationTypeOptions.value
  if (isArbitrationProcedureTypeRequired.value) return ARBITRATION_TYPE_OPTIONS
  return []
})

const currentProcedureTypeSectionTitle = computed(() => {
  if (isLitigationProcedureTypeRequired.value) return '诉讼程序信息'
  if (isArbitrationProcedureTypeRequired.value) return '仲裁程序信息'
  return '非诉程序信息'
})
const currentProcedureTypeFieldLabel = computed(() => {
  if (isLitigationProcedureTypeRequired.value) return '诉讼程序类型'
  if (isArbitrationProcedureTypeRequired.value) return '仲裁程序类型'
  return '非诉程序类型'
})
const currentProcedureTypePlaceholder = computed(() => {
  if (isLitigationProcedureTypeRequired.value) return '请选择当前已进入的正式诉讼程序'
  if (isArbitrationProcedureTypeRequired.value) return '请选择当前已进入的正式仲裁程序'
  return '请选择当前已进入的正式非诉程序'
})

const selectedNonlitTypeHint = computed(() => {
  const current = NONLITIGATION_TYPE_OPTIONS.find((item) => item.value === resolvedPreProcedureTypeCode.value)
  return current?.hint || '请选择当前已进入的正式非诉程序。普通调解、谈判、发函、证据整理、债权确认仍应停留在“前端处置 / 尚未立案”。'
})

const selectedLitigationTypeHint = computed(() => {
  const current = activeLitigationTypeOptions.value.find((item) => item.value === resolvedLitigationProcedureTypeCode.value)
  return current?.hint || (isFullProcess.value
    ? '请选择当前已经进入的正式诉讼程序。全流程代理下本轮仅开放“民事一审”代表场景；后续形成执行依据后，可在案件详情中继续管理执前准备与执行推进。'
    : '请选择当前已经进入的正式诉讼程序。本轮仅开放“民事一审 / 民事二审 / 民事再审”代表场景；“民事再审”仅指法院已裁定或决定进入正式再审程序，不包括申请再审服务。')
})

const selectedArbitrationTypeHint = computed(() => {
  const current = ARBITRATION_TYPE_OPTIONS.find((item) => item.value === resolvedArbitrationProcedureTypeCode.value)
  return current?.hint || (isFullProcess.value
    ? '请选择当前已经被仲裁机构正式受理并正在推进的仲裁程序。全流程代理下本轮仅开放“民商事仲裁”代表场景；后续形成执行依据后，可在案件详情中继续管理执前准备、申请执行与执行推进。'
    : '请选择当前已经被仲裁机构正式受理并正在推进的仲裁程序。本轮仅开放“民商事仲裁”代表场景；谈判、律师函、证据整理、仲裁申请书准备仍应停留在“前端处置 / 尚未立案”。')
})

const currentProcedureTypeHint = computed(() => {
  if (isLitigationProcedureTypeRequired.value) return selectedLitigationTypeHint.value
  if (isArbitrationProcedureTypeRequired.value) return selectedArbitrationTypeHint.value
  return selectedNonlitTypeHint.value
})

watch(() => [activeCurrentProcedureNode.value, activeAgencyScope.value] as const, ([node]) => {
  if (node === 'NONLITIGATION_ACTIVE') {
    basicForm.value.procedureCategoryL1 = 'NON_LITIGATION'
    const normalized = normalizeNonlitSubtype(basicForm.value.procedureCategoryL2)
    if (String(basicForm.value.procedureCategoryL2 || '') !== normalized) {
      basicForm.value.procedureCategoryL2 = normalized
      return
    }
    if (stepErrors.value.step3.preProcedureTypeCode) {
      stepErrors.value.step3 = { ...stepErrors.value.step3, preProcedureTypeCode: undefined }
    }
    return
  }
  if (node === 'LITIGATION_ACTIVE') {
    basicForm.value.procedureCategoryL1 = 'LITIGATION'
    const normalized = normalizeSubtypeByAllowedValues([basicForm.value.procedureCategoryL2], activeLitigationProcedureTypes.value)
    if (String(basicForm.value.procedureCategoryL2 || '') !== normalized) {
      basicForm.value.procedureCategoryL2 = normalized
      return
    }
    if (stepErrors.value.step3.preProcedureTypeCode) {
      stepErrors.value.step3 = { ...stepErrors.value.step3, preProcedureTypeCode: undefined }
    }
    return
  }
  if (node === 'ARBITRATION_ACTIVE') {
    basicForm.value.procedureCategoryL1 = 'ARBITRATION'
    const normalized = normalizeArbitrationSubtype(basicForm.value.procedureCategoryL2)
    if (String(basicForm.value.procedureCategoryL2 || '') !== normalized) {
      basicForm.value.procedureCategoryL2 = normalized
      return
    }
    if (stepErrors.value.step3.preProcedureTypeCode) {
      stepErrors.value.step3 = { ...stepErrors.value.step3, preProcedureTypeCode: undefined }
    }
    return
  }
  if (basicForm.value.procedureCategoryL1 === 'NON_LITIGATION' || basicForm.value.procedureCategoryL1 === 'LITIGATION' || basicForm.value.procedureCategoryL1 === 'ARBITRATION') {
    basicForm.value.procedureCategoryL1 = ''
  }
  if (basicForm.value.procedureCategoryL2) {
    basicForm.value.procedureCategoryL2 = ''
  }
  if (stepErrors.value.step3.preProcedureTypeCode) {
    stepErrors.value.step3 = { ...stepErrors.value.step3, preProcedureTypeCode: undefined }
  }
}, { immediate: true })

watch(() => basicForm.value.procedureCategoryL2, (value) => {
  if (activeCurrentProcedureNode.value === 'NONLITIGATION_ACTIVE') {
    const normalized = normalizeNonlitSubtype(value)
    if (String(value || '') !== normalized) {
      basicForm.value.procedureCategoryL2 = normalized
      return
    }
    if (normalized && basicForm.value.procedureCategoryL1 !== 'NON_LITIGATION') {
      basicForm.value.procedureCategoryL1 = 'NON_LITIGATION'
    }
    if (normalized && stepErrors.value.step3.preProcedureTypeCode) {
      stepErrors.value.step3 = { ...stepErrors.value.step3, preProcedureTypeCode: undefined }
    }
    return
  }
  if (activeCurrentProcedureNode.value === 'LITIGATION_ACTIVE') {
    const normalized = normalizeSubtypeByAllowedValues([value], activeLitigationProcedureTypes.value)
    if (String(value || '') !== normalized) {
      basicForm.value.procedureCategoryL2 = normalized
      return
    }
    if (normalized && basicForm.value.procedureCategoryL1 !== 'LITIGATION') {
      basicForm.value.procedureCategoryL1 = 'LITIGATION'
    }
    if (normalized && stepErrors.value.step3.preProcedureTypeCode) {
      stepErrors.value.step3 = { ...stepErrors.value.step3, preProcedureTypeCode: undefined }
    }
    return
  }
  if (activeCurrentProcedureNode.value === 'ARBITRATION_ACTIVE') {
    const normalized = normalizeArbitrationSubtype(value)
    if (String(value || '') !== normalized) {
      basicForm.value.procedureCategoryL2 = normalized
      return
    }
    if (normalized && basicForm.value.procedureCategoryL1 !== 'ARBITRATION') {
      basicForm.value.procedureCategoryL1 = 'ARBITRATION'
    }
    if (normalized && stepErrors.value.step3.preProcedureTypeCode) {
      stepErrors.value.step3 = { ...stepErrors.value.step3, preProcedureTypeCode: undefined }
    }
  }
})

// ── Form fields: Legal Basis ──
const legalBasis = ref({
  sourceType: '',
  docType: '',
  docTypeCode: '',
  docName: '',
  docNo: '',
  makingCourt: '',
  makingDate: '',
  effectiveDate: '',
  performanceDueDate: '',
  judgmentContent: '',
  issuingOrg: '',
  effectiveAt: '',
  judgmentText: '',
})

// ── Form fields: Dynamic stage fields ──
const stageFields = ref({
  // Enforcement stages
  enforcementCourt: '',
  enforcementCaseNo: '',
  judgeName: '',
  enforcementAmount: '',
  // Post-termination
  terminationDate: '',
  terminationReason: '',
  recoveryPlan: '',
  // Litigation
  courtName: '',
  caseNo: '',
  trialJudge: '',
  hearingDate: '',
})

// Clear step3 errors reactively
watch(() => basicForm.value.causeCode, (v) => {
  if (String(v || '').trim() && stepErrors.value.step3.causeCode) stepErrors.value.step3 = { ...stepErrors.value.step3, causeCode: undefined }
})
watch(() => basicForm.value.intakeDate, (v) => {
  if (String(v || '').trim() && stepErrors.value.step3.intakeDate) stepErrors.value.step3 = { ...stepErrors.value.step3, intakeDate: undefined }
})
watch(() => basicForm.value.caseCategory, (v) => {
  if (String(v || '').trim() && stepErrors.value.step3.caseCategory) stepErrors.value.step3 = { ...stepErrors.value.step3, caseCategory: undefined }
})
watch(() => currentProcedureCompat.value.caseCategory, (next, prev) => {
  if (!basicForm.value.caseCategory || basicForm.value.caseCategory === prev) {
    basicForm.value.caseCategory = next as CaseCategoryFormValue
  }
}, { immediate: true })
watch(() => basicForm.value.sourceLawyerId, (v) => {
  if (String(v || '').trim() && stepErrors.value.step3.sourceLawyerId) stepErrors.value.step3 = { ...stepErrors.value.step3, sourceLawyerId: undefined }
})
watch(
  () => [basicForm.value.supervisingLawyerId, basicForm.value.leadLawyerId],
  () => {
    basicForm.value.assistantLawyerIds = normalizeCaseTeamUserIds(
      basicForm.value.assistantLawyerIds,
      [basicForm.value.supervisingLawyerId, basicForm.value.leadLawyerId],
    )
  },
)
watch(() => basicForm.value.caseName, (v) => {
  if (String(v || '').trim() && stepErrors.value.step3.caseName) stepErrors.value.step3 = { ...stepErrors.value.step3, caseName: undefined }
})
watch(() => legalBasis.value.sourceType, (v) => {
  if (String(v || '').trim() && stepErrors.value.step3.sourceType) stepErrors.value.step3 = { ...stepErrors.value.step3, sourceType: undefined }
})
watch(creditorDocType, (v) => {
  if (String(v || '').trim() && stepErrors.value.step3.creditorDocType) stepErrors.value.step3 = { ...stepErrors.value.step3, creditorDocType: undefined }
})
watch(() => legalBasis.value.docNo, (v) => {
  if (String(v || '').trim() && stepErrors.value.step3.executionBasisNo) stepErrors.value.step3 = { ...stepErrors.value.step3, executionBasisNo: undefined }
})
watch(() => legalBasis.value.issuingOrg, (v) => {
  if (String(v || '').trim() && stepErrors.value.step3.makingCourt) stepErrors.value.step3 = { ...stepErrors.value.step3, makingCourt: undefined }
})
watch(() => legalBasis.value.makingDate, (v) => {
  const nextValue = String(v || '').trim()
  syncMakingDateSegmentsFromValue(nextValue)
  if (nextValue && stepErrors.value.step3.makingDate) stepErrors.value.step3 = { ...stepErrors.value.step3, makingDate: undefined }
}, { immediate: true })
watch(() => legalBasis.value.effectiveDate, (v) => {
  const nextValue = String(v || '').trim()
  syncEffectiveDateSegmentsFromValue(nextValue)
  if (String(legalBasis.value.effectiveAt || '').trim() !== nextValue) {
    legalBasis.value.effectiveAt = nextValue
  }
}, { immediate: true })
watch([allowExecutionCourt, allowExecutionCaseNo], ([nextAllowCourt, nextAllowCaseNo]) => {
  if (!nextAllowCourt) {
    stageFields.value.enforcementCourt = ''
  }
  if (!nextAllowCaseNo) {
    stageFields.value.enforcementCaseNo = ''
  }
}, { immediate: true })
watch(() => stageFields.value.enforcementCourt, (v) => {
  if (String(v || '').trim() && stepErrors.value.step3.executionCourt) {
    stepErrors.value.step3 = { ...stepErrors.value.step3, executionCourt: undefined }
  }
})
watch(() => stageFields.value.enforcementCaseNo, (v) => {
  if (String(v || '').trim() && stepErrors.value.step3.executionCaseNo) {
    stepErrors.value.step3 = { ...stepErrors.value.step3, executionCaseNo: undefined }
  }
})
watch(requiresExecutionAnchorFields, (required) => {
  if (!required && (stepErrors.value.step3.executionCourt || stepErrors.value.step3.executionCaseNo)) {
    stepErrors.value.step3 = {
      ...stepErrors.value.step3,
      executionCourt: undefined,
      executionCaseNo: undefined,
    }
  }
}, { immediate: true })
watch(() => basicForm.value.targetAmount, (v) => {
  const amountText = String(v || '').trim()
  if ((!amountText || (Number.isFinite(Number(amountText)) && Number(amountText) >= 0)) && stepErrors.value.step3.targetAmount) {
    stepErrors.value.step3 = { ...stepErrors.value.step3, targetAmount: undefined }
  }
})
watch(() => basicForm.value.interestAmount, (v) => {
  const amountText = String(v || '').trim()
  if ((!amountText || (Number.isFinite(Number(amountText)) && Number(amountText) >= 0)) && stepErrors.value.step3.interestAmount) {
    stepErrors.value.step3 = { ...stepErrors.value.step3, interestAmount: undefined }
  }
})
watch(() => basicForm.value.penaltyAmount, (v) => {
  const amountText = String(v || '').trim()
  if ((!amountText || (Number.isFinite(Number(amountText)) && Number(amountText) >= 0)) && stepErrors.value.step3.penaltyAmount) {
    stepErrors.value.step3 = { ...stepErrors.value.step3, penaltyAmount: undefined }
  }
})
watch(() => basicForm.value.delayInterestAmount, (v) => {
  const amountText = String(v || '').trim()
  if ((!amountText || (Number.isFinite(Number(amountText)) && Number(amountText) >= 0)) && stepErrors.value.step3.delayInterestAmount) {
    stepErrors.value.step3 = { ...stepErrors.value.step3, delayInterestAmount: undefined }
  }
})
watch(() => basicForm.value.otherFeeAmount, (v) => {
  const amountText = String(v || '').trim()
  if ((!amountText || (Number.isFinite(Number(amountText)) && Number(amountText) >= 0)) && stepErrors.value.step3.otherFeeAmount) {
    stepErrors.value.step3 = { ...stepErrors.value.step3, otherFeeAmount: undefined }
  }
})

// ── UI临时字段：用于显示选中的律师全名 ──
const sourceLawyerDisplay = ref<{ userId: string; displayName: string; loginName: string; roleCode: string } | null>(null)
const leadLawyerDisplay = ref<{ userId: string; displayName: string; loginName: string; roleCode: string } | null>(null)

// ── 加载的用户列表（用于系统内选人） ──
const users = ref<UserListItem[]>([])

// ── 加载的字典数据（新增）──
const causeOfActionDict = ref<Array<{ code: string; name: string; description?: string }>>([])
const idTypeDict = ref<Array<{ code: string; name: string; pattern?: string; placeholder?: string }>>([])
const clueSourceCategoryDict = ref<Array<{ code: string; name: string; description?: string }>>([])
const dictLoadError = ref('')

function resolveLoadErrorMessage(reason: unknown, fallback: string) {
  return String((reason as any)?.response?.data?.message || (reason as Error)?.message || fallback)
}

function ensureBusinessDictsReady(options?: { silent?: boolean }) {
  if (!dictLoadError.value) return true
  if (!options?.silent) {
    alert(dictLoadError.value)
  }
  return false
}

const CASE_CATEGORY_OPTIONS = [
  { value: 'EXECUTION', label: '执行案件' },
  { value: 'LITIGATION_EXECUTION', label: '诉讼及执行案件' },
  { value: 'ARBITRATION_EXECUTION', label: '仲裁及执行案件' },
  { value: 'NON_LITIGATION_EXECUTION', label: '非诉及执行案件' },
] as const

const selectedCaseCategoryLabel = computed(() => {
  return CASE_CATEGORY_OPTIONS.find((item) => item.value === basicForm.value.caseCategory)?.label || ''
})

const selectedCauseLabel = computed(() => {
  const code = String(basicForm.value.causeCode || '').trim()
  if (!code) return ''
  return causeOfActionDict.value.find(item => item.code === code)?.name || ''
})

const availableCauseOptions = computed(() =>
  causeOfActionDict.value.map(item => ({ code: item.code, name: item.name }))
)

const causeSelectRef = ref<HTMLElement | null>(null)
const causeSearchKeyword = ref('')
const showCauseDropdown = ref(false)
const causeHighlightIndex = ref(0)

const filteredCauseOptions = computed(() => {
  const keyword = causeSearchKeyword.value.trim().toLowerCase()
  if (!keyword) return availableCauseOptions.value
  return availableCauseOptions.value.filter((item) => {
    const code = String(item.code || '').toLowerCase()
    const name = String(item.name || '').toLowerCase()
    return code.includes(keyword) || name.includes(keyword)
  })
})

const selectedCauseName = computed(() => {
  const code = String(basicForm.value.causeCode || '').trim()
  if (!code) return ''
  return availableCauseOptions.value.find((item) => item.code === code)?.name || ''
})

watch(filteredCauseOptions, (items) => {
  if (!items.length) {
    causeHighlightIndex.value = 0
    return
  }
  if (causeHighlightIndex.value >= items.length) {
    causeHighlightIndex.value = items.length - 1
  }
})

watch(selectedCauseName, (name) => {
  if (!showCauseDropdown.value) {
    causeSearchKeyword.value = name
  }
})

watch(causeSearchKeyword, (keyword) => {
  if (!showCauseDropdown.value) return
  if (!keyword.trim()) {
    basicForm.value.causeCode = ''
    return
  }
  if (selectedCauseName.value && keyword.trim() !== selectedCauseName.value.trim()) {
    basicForm.value.causeCode = ''
  }
})

function openCauseDropdown() {
  showCauseDropdown.value = true
  causeSearchKeyword.value = selectedCauseName.value
  causeHighlightIndex.value = 0
}

function selectCause(code: string) {
  basicForm.value.causeCode = code
  stepErrors.value.step3 = { ...stepErrors.value.step3, causeCode: undefined }
  showCauseDropdown.value = false
  causeSearchKeyword.value = selectedCauseName.value
}

function onCauseInputFocus() {
  openCauseDropdown()
}

function onCauseInputKeydown(event: KeyboardEvent) {
  if (!showCauseDropdown.value) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      openCauseDropdown()
      event.preventDefault()
    }
    return
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    if (filteredCauseOptions.value.length > 0) {
      causeHighlightIndex.value = Math.min(causeHighlightIndex.value + 1, filteredCauseOptions.value.length - 1)
    }
    return
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault()
    if (filteredCauseOptions.value.length > 0) {
      causeHighlightIndex.value = Math.max(causeHighlightIndex.value - 1, 0)
    }
    return
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    const current = filteredCauseOptions.value[causeHighlightIndex.value]
    if (current) {
      selectCause(current.code)
    }
    return
  }
  if (event.key === 'Escape') {
    showCauseDropdown.value = false
  }
}

function handleCauseOutsideClick(event: MouseEvent) {
  if (!showCauseDropdown.value) return
  if (causeSelectRef.value && event.target instanceof Node && !causeSelectRef.value.contains(event.target)) {
    showCauseDropdown.value = false
  }
}

const resolvedCauseText = computed(() => {
  const remark = String(basicForm.value.causeRemark || '').trim()
  return remark || selectedCauseLabel.value
})

const assistantLawyerOptions = computed(() => {
  return users.value.filter((user) => user.userId !== basicForm.value.supervisingLawyerId && user.userId !== basicForm.value.leadLawyerId)
})

const caseNameCauseText = computed(() => {
  if (selectedCauseLabel.value) return selectedCauseLabel.value
  const remark = String(basicForm.value.causeRemark || '').trim()
  if (!remark) return ''
  if (/^[A-Z0-9_]+$/.test(remark)) return ''
  return remark
})

// ── 证件类型信息映射 ──
const idTypeInfo = computed(() => {
  const map: Record<string, { hint: string; placeholder: string; pattern?: string }> = {
    ID_CARD: { hint: '18位', placeholder: '请输入18位身份证号码', pattern: '^\\d{17}[\\dX]$' },
    BUSINESS_LICENSE: { hint: '18位统一社会信用代码', placeholder: '请输入18位统一社会信用代码', pattern: '^\\d{18}$' },
    PASSPORT: { hint: '5-9位护照号', placeholder: '请输入护照号码', pattern: '^[A-Z0-9]{5,9}$' },
    OTHER_ID: { hint: '其他证件号', placeholder: '请输入其他证件号码' },
  }
  return map
})

// ── Form fields: Parties ──
const PARTY_ROLE_DEFAULTS: Record<PartyRole, { baseCategoryCode: string; mainProcedureCode: string; subProcedureCode: string; procedureRoleCode: string }> = {
  CLIENT: { baseCategoryCode: 'CREDITOR_SIDE', mainProcedureCode: 'EXECUTION', subProcedureCode: 'EXECUTION_MAIN', procedureRoleCode: 'APPLICANT_EXECUTION' },
  APPLICANT: { baseCategoryCode: 'CREDITOR_SIDE', mainProcedureCode: 'EXECUTION', subProcedureCode: 'EXECUTION_MAIN', procedureRoleCode: 'APPLICANT_EXECUTION' },
  RESPONDENT: { baseCategoryCode: 'DEBTOR_SIDE', mainProcedureCode: 'EXECUTION', subProcedureCode: 'EXECUTION_MAIN', procedureRoleCode: 'PERSON_SUBJECT_TO_EXECUTION' },
  THIRD_PARTY: { baseCategoryCode: 'RELATED_PARTY', mainProcedureCode: 'EXECUTION', subProcedureCode: 'EXECUTION_SPECIAL', procedureRoleCode: 'THIRD_PARTY' },
  OUTSIDER: { baseCategoryCode: 'OTHER_PARTICIPANT', mainProcedureCode: 'EXECUTION', subProcedureCode: 'EXECUTION_SPECIAL', procedureRoleCode: 'OUTSIDER' },
  GUARANTOR: { baseCategoryCode: 'RELATED_PARTY', mainProcedureCode: 'EXECUTION', subProcedureCode: 'EXECUTION_MAIN', procedureRoleCode: 'GUARANTOR' },
  RELATED_ENTITY: { baseCategoryCode: 'RELATED_PARTY', mainProcedureCode: 'EXECUTION', subProcedureCode: 'EXECUTION_MAIN', procedureRoleCode: 'RELATED_PERSON' },
}

function resolveSubmitProcedureDefaults(role: PartyRole, caseCategory: string, baseStatusValue?: string) {
  const node = normalizeCurrentProcedureNodeValue(baseStatusValue) || activeCurrentProcedureNode.value
  if (node === 'FRONTEND_ACTIVE' || node === 'NONLITIGATION_ACTIVE' || node === 'LITIGATION_ACTIVE' || node === 'ARBITRATION_ACTIVE' || node === 'SPECIAL_SERVICE_ACTIVE') {
    if (caseCategory === 'ARBITRATION_EXECUTION') {
      return role === 'CLIENT'
        ? { baseCategoryCode: 'CREDITOR_SIDE', mainProcedureCode: 'ARBITRATION', subProcedureCode: 'ARBITRATION', procedureRoleCode: 'ARBITRATION_APPLICANT' }
        : { baseCategoryCode: 'DEBTOR_SIDE', mainProcedureCode: 'ARBITRATION', subProcedureCode: 'ARBITRATION', procedureRoleCode: 'ARBITRATION_RESPONDENT' }
    }
    if (caseCategory === 'NON_LITIGATION_EXECUTION') {
      return role === 'CLIENT'
        ? { baseCategoryCode: 'CREDITOR_SIDE', mainProcedureCode: 'APPLICATION', subProcedureCode: 'NON_LITIGATION', procedureRoleCode: 'NON_LIT_APPLICANT' }
        : { baseCategoryCode: 'DEBTOR_SIDE', mainProcedureCode: 'APPLICATION', subProcedureCode: 'NON_LITIGATION', procedureRoleCode: 'NON_LIT_RESPONDENT' }
    }
    return role === 'CLIENT'
      ? { baseCategoryCode: 'CREDITOR_SIDE', mainProcedureCode: 'FIRST_INSTANCE', subProcedureCode: 'CIVIL_FIRST_INSTANCE', procedureRoleCode: 'PLAINTIFF' }
      : { baseCategoryCode: 'DEBTOR_SIDE', mainProcedureCode: 'FIRST_INSTANCE', subProcedureCode: 'CIVIL_FIRST_INSTANCE', procedureRoleCode: 'DEFENDANT' }
  }

  return PARTY_ROLE_DEFAULTS[role]
}

function createParty(role: PartyRole): PartyItem {
  return {
    role,
    name: '',
    idNumber: '',
    phone: '',
    address: '',
    relationTags: [],
    ...PARTY_ROLE_DEFAULTS[role],
  }
}

partiesList.value = [
  createParty('CLIENT'),
  createParty('RESPONDENT'),
]

function ensurePartyMinimumRows() {
  if (!partiesList.value.some(p => p.role === 'CLIENT')) {
    partiesList.value.push(createParty('CLIENT'))
  }
  if (!partiesList.value.some(p => p.role === 'RESPONDENT')) {
    partiesList.value.push(createParty('RESPONDENT'))
  }
}

const roleLabels: Record<PartyRole, string> = {
  CLIENT: '委托人',
  APPLICANT: '委托人（程序层）',
  RESPONDENT: '相对方',
  THIRD_PARTY: '第三人',
  OUTSIDER: '案外人',
  GUARANTOR: '担保人',
  RELATED_ENTITY: '关联主体',
}

// ── 委托人商务信息（新建阶段仅收集初步信息） ──
const clientBizInfo = ref({
  feeMode: '' as string,
  estimatedFee: '' as string,
  remark: '' as string,
})
const clientPartyName = computed(() => {
  const client = partiesList.value.find(p => p.role === 'CLIENT' && p.name.trim())
  return client?.name || ''
})

watch(creditorDocType, (value) => {
  if (legalBasis.value.docType !== value) {
    legalBasis.value.docType = value
  }
})

watch(() => legalBasis.value.docType, (value) => {
  const nextValue = String(value || '')
  if (creditorDocType.value !== nextValue) {
    creditorDocType.value = nextValue
  }
})

const selectedExecutionBasisTypeLabel = computed(() => {
  return EXECUTION_BASIS_TYPE_OPTIONS.find((item) => item.value === String(creditorDocType.value || '').trim())?.label || ''
})

const normalizedLegalBasis = computed(() => ({
  sourceType: String(legalBasis.value.sourceType || '').trim(),
  docTypeCode: String(creditorDocType.value || '').trim(),
  docType: String(creditorDocType.value || '').trim(),
  docName: selectedExecutionBasisTypeLabel.value,
  docNo: String(legalBasis.value.docNo || '').trim(),
  issuingOrg: pickFirstText(legalBasis.value.issuingOrg, legalBasis.value.makingCourt),
  makingCourt: pickFirstText(legalBasis.value.issuingOrg, legalBasis.value.makingCourt),
  makingDate: String(legalBasis.value.makingDate || '').trim(),
  effectiveStatus: 'CONFIRMED_EFFECTIVE',
  effectiveDate: pickFirstText(legalBasis.value.effectiveDate, legalBasis.value.effectiveAt),
  performanceDueDate: String(legalBasis.value.performanceDueDate || '').trim(),
  judgmentContent: pickFirstText(legalBasis.value.judgmentContent, legalBasis.value.judgmentText),
}))

const legalBasisSummary = computed(() => ({
  sourceType: normalizedLegalBasis.value.sourceType || undefined,
  docTypeCode: normalizedLegalBasis.value.docTypeCode || undefined,
  issuingOrg: normalizedLegalBasis.value.issuingOrg || undefined,
  docNo: normalizedLegalBasis.value.docNo || undefined,
}))

function buildFixedClaimItem(id: string, category: string, label: string, amountText: string) {
  const normalized = String(amountText || '').trim()
  if (!normalized) return null
  return {
    id,
    category,
    label,
    amountMode: 'FIXED',
    valueType: 'EXACT',
    amount: normalized,
    note: '',
  }
}

const submitClaimItems = computed(() => {
  return [
    buildFixedClaimItem('target-amount-principal', 'PRINCIPAL', '本金', basicForm.value.targetAmount),
    buildFixedClaimItem('target-amount-interest', 'GENERAL_INTEREST_FIXED', '一般利息', basicForm.value.interestAmount),
    buildFixedClaimItem('target-amount-penalty', 'PENALTY', '违约金', basicForm.value.penaltyAmount),
    buildFixedClaimItem('target-amount-delay-interest', 'DELAY_INTEREST', '迟延履行利息', basicForm.value.delayInterestAmount),
    buildFixedClaimItem('target-amount-other-fee', 'OTHER_MONEY', '其他费用', basicForm.value.otherFeeAmount),
  ].filter((item): item is NonNullable<typeof item> => !!item)
})

const effectiveStageCode = computed(() =>
  compatDerivedStageCode.value || 'PRE_LIT_PREP'
)

// ── Form fields: Clues ──
const clueCategories = ['银行账户', '房产线索', '车辆线索', '网络资金账户', '股权/证券', '到期债权/应收账款', '收入线索', '其他线索']
const clueItems = ref<ClueItem[]>([])

// ── Form fields: Assets (structured) ──
const assetCategoryLabels: Record<AssetCategory, string> = {
  REAL_ESTATE: '房产',
  VEHICLE: '车辆',
  BANK_DEPOSIT: '银行存款',
  EQUITY_SECURITIES: '股权/证券',
  DUE_RECEIVABLE: '到期债权/应收账款',
  INCOME: '收入线索',
  NETWORK_ACCOUNT: '网络资金账户',
  OTHER_ASSET: '其他资产',
}
const assetItems = ref<AssetItem[]>([])

// ── Form fields: Materials ──
const materialItems = ref<MaterialItem[]>([])

// ── Form fields: Single-matter item-driven business info ──
const matterGoal = ref({
  objectiveDesc: '',       // 专项目标描述
  deliverable: '',         // 预期交付成果
  deadline: '',            // 预期完成时限
  currentObstacle: '',     // 当前障碍/缺件
  specialRequirements: '', // 特殊要求
})

// ── Auto case name ──
const autoCaseName = computed(() => {
  const sideA = partiesList.value.filter(p =>
    (p.role === 'CLIENT' || p.role === 'APPLICANT') && p.name.trim()
  )
  const sideB = partiesList.value.filter(p =>
    p.role === 'RESPONDENT' && p.name.trim()
  )
  const cause = caseNameCauseText.value
  const categoryLabel = selectedCaseCategoryLabel.value
  const categorySuffix = categoryLabel ? categoryLabel.replace(/案件$/, '案') : '案'
  if (sideA.length === 0 || sideB.length === 0 || !cause) {
    return ''
  }
  const formatSide = (arr: PartyItem[]) =>
    arr.length === 1 ? arr[0]!.name.trim() : `${arr[0]!.name.trim()}等${arr.length}人`
  return `${formatSide(sideA)}与${formatSide(sideB)}${cause}${categorySuffix}`
})

const generatedCaseNoHint = computed(() => {
  const source = String(basicForm.value.intakeDate || getTodayDateString()).trim()
  const compact = source.replace(/-/g, '').slice(0, 6)
  if (!/^\d{6}$/.test(compact)) return '收案时间确定后自动生成'
  return `A${compact}0001`
})

const caseNamePlaceholder = computed(() => autoCaseName.value || '系统将根据当事人、初定案由和案件类别自动生成案件名称')
const caseNameAutoHint = computed(() => '将根据委托人、对方当事人、初定案由和案件类别自动生成，可直接改写。')
const finalCaseName = computed(() => String(basicForm.value.caseName || '').trim())

watch(autoCaseName, (next) => {
  if (!basicForm.value.caseNameManual) {
    basicForm.value.caseName = next
  }
}, { immediate: true })

function onCaseNameInput(e: Event) {
  basicForm.value.caseNameManual = true
  basicForm.value.caseName = (e.target as HTMLInputElement).value
}

function resetCaseNameToAuto() {
  basicForm.value.caseNameManual = false
  basicForm.value.caseName = autoCaseName.value
}

// ── Amount summary ──
const principalTotal = computed(() => parseFloat(String(basicForm.value.targetAmount || '0')) || 0)
const executionTotalAmount = computed(() => {
  return [
    basicForm.value.targetAmount,
    basicForm.value.interestAmount,
    basicForm.value.penaltyAmount,
    basicForm.value.delayInterestAmount,
    basicForm.value.otherFeeAmount,
  ].reduce((sum, value) => {
    const amount = Number(String(value || '').trim() || '0')
    return Number.isFinite(amount) ? sum + amount : sum
  }, 0)
})

// ── Section status tracking ──
watch([basicForm, finalCaseName], () => {
  const hasName = !!finalCaseName.value
  const hasCause = !!String(basicForm.value.causeCode || '').trim() || !!String(basicForm.value.causeRemark || '').trim()
  if (hasName && hasCause) {
    store.updateSectionStatus('basic', 'COMPLETED')
  } else if (hasCause || basicForm.value.summary.trim()) {
    store.updateSectionStatus('basic', 'IN_PROGRESS')
  } else {
    store.updateSectionStatus('basic', 'NOT_STARTED')
  }
  store.markDirty()
}, { deep: true })

// ── Section status: procedure ──
watch(() => [basicForm.value.procedureCategoryL1, basicForm.value.procedureCategoryL2, basicForm.value.causeCode], () => {
  const hasL1 = !!basicForm.value.procedureCategoryL1
  const hasL2 = !!basicForm.value.procedureCategoryL2
  const hasCause = !!basicForm.value.causeCode
  const procedureReady = isProcedureCategoryL2Required.value ? (hasL1 && hasL2) : hasL1
  if (procedureReady && hasCause) {
    store.updateSectionStatus('procedure', 'COMPLETED')
  } else if (hasL1 || hasL2) {
    store.updateSectionStatus('procedure', 'IN_PROGRESS')
  } else {
    store.updateSectionStatus('procedure', 'NOT_STARTED')
  }
  store.markDirty()
})

// ── Section status: amount ──
watch(() => [basicForm.value.targetAmount, basicForm.value.principalNature], () => {
  const hasAmount = !!basicForm.value.targetAmount && parseFloat(basicForm.value.targetAmount) > 0
  const hasNature = !!basicForm.value.principalNature
  if (hasAmount && hasNature) {
    store.updateSectionStatus('amount', 'COMPLETED')
  } else if (hasAmount) {
    store.updateSectionStatus('amount', 'IN_PROGRESS')
  } else {
    store.updateSectionStatus('amount', 'NOT_STARTED')
  }
  store.markDirty()
})

// ── Section status: client ──
watch(clientBizInfo, () => {
  if (clientBizInfo.value.feeMode) {
    store.updateSectionStatus('client', 'COMPLETED')
  } else if (clientBizInfo.value.remark.trim()) {
    store.updateSectionStatus('client', 'IN_PROGRESS')
  } else {
    store.updateSectionStatus('client', 'NOT_STARTED')
  }
  store.markDirty()
}, { deep: true })

watch(partiesList, (list) => {
  const hasClient = list.some(p => p.role === 'CLIENT' && p.name.trim())
  const hasRespondent = list.some(p => p.role === 'RESPONDENT' && p.name.trim())
  if (hasClient && hasRespondent) {
    store.updateSectionStatus('parties', 'COMPLETED')
  } else if (list.some(p => p.name.trim())) {
    store.updateSectionStatus('parties', 'IN_PROGRESS')
  } else {
    store.updateSectionStatus('parties', 'NOT_STARTED')
  }
  store.markDirty()
}, { deep: true })

watch([() => basicForm.value.targetAmount, legalBasis, stageFields, creditorDocType], () => {
  const hasBasis = !!selectedExecutionBasisTypeLabel.value
  const hasPrincipal = principalTotal.value > 0
  if (hasBasis || hasPrincipal) {
    store.updateSectionStatus('business', 'COMPLETED')
  } else if (String(basicForm.value.targetAmount || '').trim() || legalBasis.value.docNo.trim()) {
    store.updateSectionStatus('business', 'IN_PROGRESS')
  } else {
    store.updateSectionStatus('business', 'NOT_STARTED')
  }
  store.markDirty()
}, { deep: true })

watch([clueItems, assetItems, materialItems], () => {
  const hasClues = clueItems.value.some(c => c.detail.trim())
  const hasAssets = assetItems.value.some(a => a.description.trim())
  const hasMaterials = materialItems.value.some(m => m.name.trim())
  if (hasClues || hasAssets || hasMaterials) {
    store.updateSectionStatus('supplementary', hasClues || hasAssets ? 'COMPLETED' : 'IN_PROGRESS')
  } else {
    store.updateSectionStatus('supplementary', 'NOT_STARTED')
  }
  store.markDirty()
}, { deep: true })

// ── Auto-save watcher ──
watch(() => store.autoSaveDirty, (dirty) => {
  if (dirty) store.scheduleAutoSave(saveDraft, 3000)
})

// ── Validation items for checkout ──
const validationItems = computed<ValidationItem[]>(() => {
  const items: ValidationItem[] = []
  const resolvedCaseCategory = String(basicForm.value.caseCategory || '').trim()
  if (!resolvedCaseCategory) {
    items.push({ section: '案件基本信息', field: '案件类别', message: '案件类别为必填项', severity: 'error' })
  }
  if (!String(basicForm.value.causeCode || '').trim()) {
    items.push({ section: '案件基本信息', field: '初定案由', message: '初定案由为必填项', severity: 'error' })
  }
  if (!finalCaseName.value) {
    items.push({ section: '案件基本信息', field: '案件名称', message: '请填写案件名称或先补齐自动命名所需信息', severity: 'error' })
  }
  if (!String(basicForm.value.intakeDate || '').trim()) {
    items.push({ section: '案件基本信息', field: '收案时间', message: '收案时间为必填项', severity: 'error' })
  }
  if (!String(basicForm.value.sourceLawyerId || '').trim()) {
    items.push({ section: '案件基本信息', field: '案源律师', message: '案源律师为必填项', severity: 'error' })
  }
  if (isNonlitProcedureTypeRequired.value && !resolvedPreProcedureTypeCode.value) {
    items.push({ section: '非诉程序', field: '非诉程序类型', message: '非诉程序类型为必填项', severity: 'error' })
  }
  if (isLitigationProcedureTypeRequired.value && !resolvedLitigationProcedureTypeCode.value) {
    items.push({ section: '诉讼程序', field: '诉讼程序类型', message: '诉讼程序类型为必填项', severity: 'error' })
  }
  if (isArbitrationProcedureTypeRequired.value && !resolvedArbitrationProcedureTypeCode.value) {
    items.push({ section: '仲裁程序', field: '仲裁程序类型', message: '仲裁程序类型为必填项', severity: 'error' })
  }
  const hasClient = partiesList.value.some(p => p.role === 'CLIENT' && p.name.trim())
  if (!hasClient) {
    items.push({ section: '委托人信息', field: '委托人', message: '请填写委托人信息', severity: 'error' })
  }
  const hasRespondent = partiesList.value.some(p => p.role === 'RESPONDENT' && p.name.trim())
  if (!hasRespondent) {
    items.push({ section: '对方当事人信息', field: '对方当事人', message: '请填写对方当事人信息', severity: 'error' })
  }
  if (requiresLegalBasis.value) {
    if (!String(legalBasis.value.sourceType || '').trim()) {
      items.push({ section: '执行依据', field: '执行依据来源', message: '请选择执行依据来源', severity: 'error' })
    }
    if (!String(creditorDocType.value || '').trim()) {
      items.push({ section: '执行依据', field: '执行依据类型', message: '请选择执行依据类型', severity: 'error' })
    }
    if (!String(normalizedLegalBasis.value.docNo || '').trim()) {
      items.push({ section: '执行依据', field: '文书案号', message: '请填写文书案号', severity: 'error' })
    }
    if (!String(normalizedLegalBasis.value.issuingOrg || normalizedLegalBasis.value.makingCourt || '').trim()) {
      items.push({ section: '执行依据', field: '作出机构', message: '请填写作出机构', severity: 'error' })
    }
    const amountText = String(basicForm.value.targetAmount || '').trim()
    if (amountText) {
      const amount = Number(amountText)
      if (!Number.isFinite(amount) || amount < 0) {
        items.push({ section: '案件基本信息', field: '标的额', message: '标的额不能为负数', severity: 'error' })
      }
    }
    if (!String(normalizedLegalBasis.value.effectiveDate || '').trim()) {
      items.push({ section: '执行依据', field: '生效日期', message: '建议补充生效日期，便于后续执行时效判断', severity: 'warning' })
    }
    if (!String(normalizedLegalBasis.value.performanceDueDate || '').trim()) {
      items.push({ section: '执行依据', field: '履行期限', message: '建议补充履行期限，便于后续计算迟延履行起算', severity: 'warning' })
    }
    if (activeCurrentProcedureNode.value === 'EXECUTION_ACTIVE' && !String(stageFields.value.enforcementCourt || '').trim()) {
      items.push({ section: '执行程序', field: '执行法院', message: '建议补充执行法院，便于后续同步主执行分支', severity: 'warning' })
    }
    if (activeCurrentProcedureNode.value === 'EXECUTION_ACTIVE' && !String(stageFields.value.enforcementCaseNo || '').trim()) {
      items.push({ section: '执行程序', field: '执行案号', message: '建议补充执行案号，便于后续同步主执行分支', severity: 'warning' })
    }
  }
  if (requiresExecutionAnchorFields.value && !String(stageFields.value.enforcementCourt || '').trim()) {
    items.push({ section: '终本续管', field: '执行法院', message: '终本续管案件需填写执行法院，作为原执行案件锚点', severity: 'error' })
  }
  if (requiresExecutionAnchorFields.value && !String(stageFields.value.enforcementCaseNo || '').trim()) {
    items.push({ section: '终本续管', field: '执行案号', message: '终本续管案件需填写原执行案号，作为原执行案件锚点', severity: 'error' })
  }
  return items
})

const validationErrors = computed(() => validationItems.value.filter(v => v.severity === 'error'))
const validationWarnings = computed(() => validationItems.value.filter(v => v.severity === 'warning'))

// ── Unlock confirm dialog ──
const showUnlockConfirm = ref(false)

function requestUnlock() {
  showUnlockConfirm.value = true
}

function confirmUnlock() {
  showUnlockConfirm.value = false
  store.requestUnlock()
}

function cancelUnlock() {
  showUnlockConfirm.value = false
}

// ── Config handlers ──
function onConfigChange(next: EngineConfigState) {
  const normalizedStage = normalizeProcessEntryStageCode(next.processEntryStage)
  next.agencyStage = normalizedStage || next.agencyStage || undefined
  next.processEntryStage = normalizedStage || undefined
  const normalizedItems = Array.isArray(next.mainItemCodes) && next.mainItemCodes.length > 0
    ? next.mainItemCodes
    : [next.mainItemCode, ...(next.subItemCodes || [])].filter((s): s is string => !!s)
  next.mainItemCodes = Array.from(new Set(normalizedItems))
  next.agencyMatter = next.mainItemCodes[0]
  next.mainItemCode = next.mainItemCodes[0]
  next.subItemCodes = []
  const prev = { ...store.config }
  store.config = next
  // Apply clear matrix if config was already locked once
  if (store.configLocked) {
    store.applyClearMatrix(prev, next)
  }
}

function onConfigContinue() {
  if (!ensureBusinessDictsReady()) return
  store.lockConfig()
}

// ── Section jump ──
function onSectionJump(key: string) {
  activeSection.value = key
  const el = document.getElementById(`section-${key}`)
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// ── Party management ──
function applyPartyRoleDefaults(party: PartyItem) {
  const defaults = PARTY_ROLE_DEFAULTS[party.role]
  if (!defaults) return
  party.baseCategoryCode = defaults.baseCategoryCode
  party.mainProcedureCode = defaults.mainProcedureCode
  party.subProcedureCode = defaults.subProcedureCode
  party.procedureRoleCode = defaults.procedureRoleCode
  normalizePartyProcedureSelection(party)
}

function onPartyRoleTypeChange(party: PartyItem) {
  applyPartyRoleDefaults(party)
}

function addParty(role: PartyRole = 'RESPONDENT') {
  partiesList.value.push(createParty(role))
}

function removeParty(idx: number) {
  if (partiesList.value.length <= 1) return
  partiesList.value.splice(idx, 1)
}

function importClientToApplicant() {
  const client = partiesList.value.find(p => p.role === 'CLIENT' && p.name.trim())
  if (!client) return
  const existing = partiesList.value.find(p => p.role === 'APPLICANT')
  if (existing && !existing.name.trim()) {
    existing.name = client.name
    existing.idNumber = client.idNumber
    existing.phone = client.phone
    existing.address = client.address
    applyPartyRoleDefaults(existing)
  } else {
    const next = createParty('APPLICANT')
    next.name = client.name
    next.idNumber = client.idNumber
    next.phone = client.phone
    next.address = client.address
    partiesList.value.push(next)
  }
}

function onSubjectImport(profile: SubjectProfile, idx: number) {
  const party = partiesList.value[idx]
  if (!party) return
  party.name = profile.name
  party.idNumber = profile.anchorId
  if (profile.contacts?.length) {
    const phone = profile.contacts.find(c => c.type === 'PHONE')
    if (phone) party.phone = phone.value
  }
  if (profile.addresses?.length) {
    party.address = profile.addresses[0]?.value ?? ''
  }
  party.matchedHistoryId = profile.subjectId
}

// ── Clue items ──
function addClue() {
  clueItems.value.push({ category: '银行账户', detail: '', source: '' })
}

function removeClue(idx: number) {
  clueItems.value.splice(idx, 1)
}

// ── Asset items ──
function addAsset() {
  const id = String(Date.now())
  assetItems.value.push({ id, category: 'REAL_ESTATE', description: '', estimatedValue: '', location: '', note: '' })
}

function removeAsset(idx: number) {
  assetItems.value.splice(idx, 1)
}

// ── Material items ──
function addMaterial() {
  const id = String(Date.now())
  materialItems.value.push({ id, name: '', type: '诉讼文书', fileUrl: '', note: '' })
}

function removeMaterial(idx: number) {
  materialItems.value.splice(idx, 1)
}

// ── Draft Rehydration ──
/**
 * 从保存的草案数据恢复表单状态
 * 处理所有表单字段、字典选项、用户选择等的反向映射
 */
function rehydrateDraftData(payload: Record<string, unknown>) {
  try {
    if (payload.config && typeof payload.config === 'object') {
      const config = payload.config as Record<string, unknown>
      const restoredAgencyScope = normalizeEngineCaseType(pickFirstText(config.caseType, config.agencyScope))
      const restoredAgencyMatter = pickFirstText(config.agencyMatter, config.mainItemCode)
      const restoredBaseStatus = pickFirstText(config.baseStatus)
      store.config = {
        ...store.config,
        caseType: restoredAgencyScope || undefined,
        currentProcedureNode: normalizeCurrentProcedureNodeValue(config.currentProcedureNode),
        currentTrackCode: normalizeCurrentTrackCodeValue(config.currentTrackCode),
        executionProcedureStatus: normalizeExecutionProcedureStatusValue(config.executionProcedureStatus),
        baseStatus: restoredBaseStatus === 'HAS_ENFORCEMENT_BASIS' || restoredBaseStatus === 'NO_ENFORCEMENT_BASIS'
          ? restoredBaseStatus as EngineConfigState['baseStatus']
          : undefined,
        agencyStage: pickFirstText(config.agencyStage, config.processEntryStage) || undefined,
        processEntryStage: pickFirstText(config.processEntryStage, config.agencyStage) || undefined,
        agencyMatter: restoredAgencyMatter || undefined,
        mainItemCodes: restoredAgencyMatter ? [restoredAgencyMatter] : [],
        mainItemCode: restoredAgencyMatter || undefined,
        subItemCodes: [],
        intakeMode: 'STANDARD',
      }
    }

    // 恢复基础信息（包括新增字段）
    if (payload.basic) {
      const basic = payload.basic as Record<string, unknown>
      if (!basic.causeCode && typeof basic.causeOfAction === 'string' && !basic.causeRemark) {
        basic.causeRemark = basic.causeOfAction
      }
      Object.assign(basicForm.value, basic)
    }
    if (typeof payload.creditorDocType === 'string') {
      creditorDocType.value = payload.creditorDocType
    }
    if (typeof payload.caseSourceStatus === 'string') {
      caseSourceStatus.value = payload.caseSourceStatus
    }

    // 恢复当事人列表
    if (Array.isArray(payload.parties)) {
      partiesList.value = (payload.parties as any[]).map(p => ({
        id: p.id || crypto.randomUUID(),
        role: p.role,
        name: p.name,
        idType: p.idType, // 恢复新增的 idType 字段
        idNumber: p.idNumber,
        phone: p.phone,
        address: p.address,
        baseCategoryCode: p.baseCategoryCode,
        mainProcedureCode: p.mainProcedureCode,
        subProcedureCode: p.subProcedureCode,
        procedureRoleCode: p.procedureRoleCode,
        relationTags: Array.isArray(p.relationTags) ? p.relationTags.filter((tag: unknown) => typeof tag === 'string') : [],
        corpExtra: p.corpExtra || ((Array.isArray(p.relationTags) ? p.relationTags[0] : null) as any)?.corpExtra || undefined,
        matchedHistoryId: p.matchedHistoryId,
      } as any))
    }

    // 恢复法律依据
    if (payload.legalBasis && typeof payload.legalBasis === 'object') {
      Object.assign(legalBasis.value, payload.legalBasis)
      if (!creditorDocType.value) {
        creditorDocType.value = String((payload.legalBasis as Record<string, unknown>).docType || '')
      }
    }

    // 恢复各阶段字段
    if (payload.stageFields && typeof payload.stageFields === 'object') {
      Object.assign(stageFields.value, payload.stageFields)
    }

    // 恢复执行标的额
    if (!String(basicForm.value.targetAmount || '').trim() && Array.isArray(payload.claimItems) && payload.claimItems.length > 0) {
      const firstClaimItem = (payload.claimItems as any[]).find(c => String(c?.amount || '').trim())
      if (firstClaimItem) {
        basicForm.value.targetAmount = String(firstClaimItem.amount || '').trim()
      }
    }

    // 恢复线索（包括新增字段 sourceCategory, sourceRemark）
    if (Array.isArray(payload.clues)) {
      clueItems.value = (payload.clues as any[]).map(c => ({
        id: c.id || crypto.randomUUID(),
        category: c.category,
        detail: c.detail,
        source: c.source || 'PARTY_REPORT',
        sourceCategory: c.sourceCategory, // 恢复新增字段
        sourceRemark: c.sourceRemark, // 恢复新增字段
      }))
    }

    // 恢复财产列表
    if (Array.isArray(payload.assets)) {
      assetItems.value = (payload.assets as any[]).map(a => ({
        id: a.id || crypto.randomUUID(),
        category: a.category,
        description: a.description,
        estimatedValue: a.estimatedValue,
        location: a.location,
        note: a.note,
      }))
    }

    // 恢复材料/文件列表
    if (Array.isArray(payload.materials)) {
      materialItems.value = (payload.materials as any[]).map(m => ({
        id: m.id || crypto.randomUUID(),
        name: m.name,
        type: m.type,
        fileUrl: m.fileUrl,
        note: m.note,
      }))
    }

    // 恢复其他单一字段
    if (payload.matterGoal && typeof payload.matterGoal === 'object') {
      Object.assign(matterGoal.value, payload.matterGoal)
    }

    console.log('✓ Draft data restored:', {
      parties: partiesList.value.length,
      clues: clueItems.value.length,
      assets: assetItems.value.length,
      materials: materialItems.value.length,
    })
  } catch (err) {
    console.error('Error rehydrating draft:', err)
  }
}

// ── Draft ──
async function saveDraft() {
  if (!ensureBusinessDictsReady({ silent: true })) {
    store.draftState = 'FAILED'
    return
  }
  store.draftState = 'SAVING'
  try {
    const agencyScope = activeAgencyScope.value || 'STAGE_PROCESS'
    const compat = currentProcedureCompat.value
    const baseStatus = agencyScope === 'FULL_PROCESS'
      ? (compat.baseStatus || undefined)
      : undefined
    const agencyStage = agencyScope === 'STAGE_PROCESS'
      ? (compat.agencyStage || undefined)
      : undefined
    const agencyMatter = agencyScope === 'MATTER_PROCESS' ? getEngineAgencyMatter(store.config) : undefined
    const resolvedExecutionCourt = allowExecutionCourt.value ? String(stageFields.value.enforcementCourt || '').trim() : ''
    const resolvedExecutionCaseNo = allowExecutionCaseNo.value ? String(stageFields.value.enforcementCaseNo || '').trim() : ''
    const result = await caseApi.saveCaseDraft({
      draftId: store.draftId,
      intakeMode: store.config.intakeMode || 'STANDARD',
      caseType: agencyScope,
      payload: {
        config: {
          caseType: agencyScope,
          agencyScope,
          currentProcedureNode: activeCurrentProcedureNode.value,
          currentTrackCode: currentTrackCode.value,
          executionProcedureStatus: activeExecutionProcedureStatus.value,
          baseStatus,
          agencyStage,
          agencyMatter,
          intakeMode: store.config.intakeMode || 'STANDARD',
        },
        currentProcedureNode: activeCurrentProcedureNode.value,
        currentTrackCode: currentTrackCode.value,
        executionProcedureStatus: activeExecutionProcedureStatus.value,
        compatDerivedBaseStatus: compatDerivedBaseStatus.value,
        compatDerivedAgencyStage: compatDerivedAgencyStage.value,
        compatDerivedMainStatusCode: compatDerivedMainStatusCode.value,
        compatDerivedStageCode: compatDerivedStageCode.value,
        currentStage: currentStage.value,
        stageHistory: stageHistory.value,
        basic: basicForm.value,
        creditorDocType: creditorDocType.value || undefined,
        caseSourceStatus: caseSourceStatus.value || undefined,
        caseName: autoCaseName.value,
        parties: partiesList.value,
        legalBasis: normalizedLegalBasis.value,
        legalBasisSummary: legalBasisSummary.value,
        stageFields: {
          ...stageFields.value,
          enforcementCourt: resolvedExecutionCourt || undefined,
          enforcementCaseNo: resolvedExecutionCaseNo || undefined,
        },
        claimItems: submitClaimItems.value,
        clues: clueItems.value,
        assets: assetItems.value,
        materials: materialItems.value,
        matterGoal: isSingleMatter.value ? matterGoal.value : undefined,
        closeRule: closeRule.value,
        collectionGoal: collectionGoal.value,
      },
    })
    store.draftId = result.draftId
    store.draftState = 'SAVED'
    store.draftLastSavedAt = new Date().toLocaleTimeString('zh-CN')
  } catch {
    store.draftState = 'FAILED'
  }
}

// ── Checkout ──
function openCheckout() {
  if (!ensureBusinessDictsReady()) return

  const step1Ok = validateStep1Required()
  const step2Ok = validateStep2Required()
  const step3Ok = validateStep3Required()

  if (!step1Ok || !step2Ok || !step3Ok) {
    if (!step1Ok) currentStep.value = 1
    else if (!step2Ok) currentStep.value = 2
    else currentStep.value = 3
    scrollToFirstErrorAndFocus()
    return
  }
  store.enterCheckout()
}

function closeCheckout() {
  store.backToWorkspace()
}

function mapLegacyRoleToPartyRole(rawRole: unknown): PartyRole | null {
  const role = String(rawRole || '').trim().toUpperCase()
  if (!role) return null
  if (role === 'CLIENT' || role === 'APPLICANT' || role === 'APPLICANT_EXECUTION' || role === 'PLAINTIFF') return 'CLIENT'
  if (role === 'RESPONDENT' || role === 'PERSON_SUBJECT_TO_EXECUTION' || role === 'DEBTOR' || role === 'DEFENDANT') return 'RESPONDENT'
  return null
}

function mapCaseSubjectToPartyItem(s: CaseSubjectRelation): PartyItem {
  const partyRole = mapLegacyRoleToPartyRole((s as any).caseRoleCode || (s as any).roleInCase || (s as any).roleCode) || 'RESPONDENT'
  return {
    ...createParty(partyRole),
    role: partyRole,
    name: pickFirstText((s as any).subjectName, (s as any).name),
    idNumber: pickFirstText((s as any).anchorId, (s as any).idNumber),
    phone: pickFirstText((s as any).caseSpecificContact, (s as any).contactPhone, (s as any).contactMobile),
    address: pickFirstText((s as any).caseSpecificAddress, (s as any).address),
    baseCategoryCode: pickFirstText((s as any).baseCategoryCode) || undefined,
    mainProcedureCode: pickFirstText((s as any).mainProcedureCode) || undefined,
    subProcedureCode: pickFirstText((s as any).subProcedureCode) || undefined,
    procedureRoleCode: pickFirstText((s as any).procedureRoleCode, (s as any).caseRoleCode, (s as any).roleInCase) || undefined,
    relationTags: Array.isArray((s as any).relationTags) ? (s as any).relationTags.filter((tag: unknown) => typeof tag === 'string') : [],
    matchedHistoryId: pickFirstText((s as any).subjectId) || undefined,
  }
}

function buildClientInfoPayloadForSubmit() {
  const firstClient = clientPartyEntries.value[0]?.party
  const model = firstClient ? toClientPartyCardModel(firstClient) : null
  const normalized = normalizeClientInfo(model, model?.name || '')
  const fallbackClientName = pickFirstText(
    model?.name,
    partiesList.value.find(p => p.role === 'CLIENT' && p.name.trim())?.name,
    partiesList.value.find(p => p.name.trim())?.name,
    '未命名委托人'
  )
  return {
    ...normalized,
    clientName: pickFirstText(normalized.clientName, fallbackClientName),
    entrustmentScenario: entrustmentScenario.value,
    reEntrustChainRemark: reEntrustChainRemark.value.trim(),
  }
}

async function syncCaseSubjectsForEdit(caseId: string, intakeSubjects: Array<Record<string, any>>) {
  const existing = await caseSubjectApi.list(caseId).catch(() => [] as CaseSubjectRelation[])
  const existingClient = existing.filter((r) => mapLegacyRoleToPartyRole((r as any).caseRoleCode || (r as any).roleInCase) === 'CLIENT')
  const existingRespondent = existing.filter((r) => mapLegacyRoleToPartyRole((r as any).caseRoleCode || (r as any).roleInCase) === 'RESPONDENT')
  const desiredClient = intakeSubjects.filter((s) => s.type === 'client')
  const desiredRespondent = intakeSubjects.filter((s) => s.type === 'respondent')

  const syncByRole = async (
    desired: Array<Record<string, any>>,
    current: CaseSubjectRelation[],
    roleCode: 'CLIENT' | 'RESPONDENT'
  ) => {
    const maxLen = Math.max(desired.length, current.length)
    for (let i = 0; i < maxLen; i += 1) {
      const d = desired[i]
      const c = current[i]
      if (d && c) {
        await caseSubjectApi.update(caseId, c.relationId, {
          roleInCase: roleCode,
          baseCategoryCode: d.baseCategoryCode,
          mainProcedureCode: d.mainProcedureCode,
          subProcedureCode: d.subProcedureCode,
          procedureRoleCode: d.procedureRoleCode,
          relationTags: Array.isArray(d.relationTags) ? d.relationTags : [],
        })
        await caseSubjectApi.update(caseId, c.relationId, {
          roleInCase: roleCode,
          ...(d.name ? { name: d.name } : {}),
          ...(d.idNumber ? { idNumber: d.idNumber } : {}),
          ...(d.phone ? { phone: d.phone } : {}),
          ...(d.address ? { address: d.address } : {}),
        } as any)
      } else if (d && !c) {
        await caseSubjectApi.add(caseId, {
          name: d.name,
          anchorId: d.idNumber,
          subjectType: d.subjectKind === 'NATURAL_PERSON' ? 'NATURAL_PERSON' : (d.subjectKind === 'UNINCORPORATED_ORG' ? 'UNINCORPORATED_ORG' : 'LEGAL_PERSON'),
          caseRoleCode: roleCode as any,
          baseCategoryCode: d.baseCategoryCode,
          mainProcedureCode: d.mainProcedureCode,
          subProcedureCode: d.subProcedureCode,
          procedureRoleCode: d.procedureRoleCode,
          relationTags: Array.isArray(d.relationTags) ? d.relationTags : [],
          contacts: d.phone ? [{ type: 'PHONE', value: d.phone }] : undefined,
          addresses: d.address ? [{ type: 'DOMICILE', value: d.address }] : undefined,
        })
      } else if (!d && c) {
        await caseSubjectApi.remove(caseId, c.relationId)
      }
    }
  }

  await syncByRole(desiredClient, existingClient, 'CLIENT')
  await syncByRole(desiredRespondent, existingRespondent, 'RESPONDENT')
}

// ── Submit ──
const submitting = ref(false)

async function handleSubmit(intent: SubmitIntent) {
  if (!ensureBusinessDictsReady()) {
    return
  }
  const hasClient = partiesList.value.some(p => p.role === 'CLIENT' && p.name.trim())
  if (!hasClient) {
    alert('请至少填写委托人信息后再正式创建案件')
    return
  }
  const hasRespondent = partiesList.value.some(p => p.role === 'RESPONDENT' && p.name.trim())
  if (!hasRespondent) {
    alert('请至少填写一位对方当事人后再正式创建案件')
    return
  }

  store.setSubmitting()
  submitting.value = true
  submitErrorMessage.value = ''
  try {
    const agencyScope = activeAgencyScope.value || 'STAGE_PROCESS'
    const compat = currentProcedureCompat.value
    const baseStatus = agencyScope === 'FULL_PROCESS'
      ? (compat.baseStatus || undefined)
      : undefined
    const agencyStage = agencyScope === 'STAGE_PROCESS'
      ? (compat.agencyStage || undefined)
      : undefined
    const agencyMatter = agencyScope === 'MATTER_PROCESS' ? getEngineAgencyMatter(store.config) : undefined
    const clientInfoPayload = buildClientInfoPayloadForSubmit()
    const resolvedClientName = pickFirstText(clientInfoPayload.clientName, '未命名委托人')
    const resolvedCaseCategory = String(basicForm.value.caseCategory || compat.caseCategory || '').trim()
    if (!resolvedCaseCategory) {
      submitErrorMessage.value = '请选择案件类别'
      return
    }
    const resolvedProcedureCategoryL1 = String(basicForm.value.procedureCategoryL1 || '').trim() || undefined
    const resolvedStageCode = compat.stageCode || effectiveStageCode.value
    const resolvedMainStatusCode = compat.mainStatusCode || undefined
    const resolvedLawyerEntryStageCode = compat.lawyerEntryStageCode || undefined
    const resolvedPreProcedureType = resolvedPreProcedureTypeCode.value || undefined
    const resolvedProcedureCategoryL2 = isNonlitProcedureTypeRequired.value
      ? resolvedPreProcedureType
      : isLitigationProcedureTypeRequired.value
        ? (resolvedLitigationProcedureTypeCode.value || undefined)
        : isArbitrationProcedureTypeRequired.value
          ? (resolvedArbitrationProcedureTypeCode.value || undefined)
          : (String(basicForm.value.procedureCategoryL2 || '').trim() || undefined)
    const resolvedExecutionCourt = allowExecutionCourt.value ? String(stageFields.value.enforcementCourt || '').trim() : ''
    const resolvedExecutionCaseNo = allowExecutionCaseNo.value ? String(stageFields.value.enforcementCaseNo || '').trim() : ''
    const resolvedLegalBasisPayload = (requiresLegalBasis.value || Object.values(normalizedLegalBasis.value).some((value) => String(value || '').trim()))
      ? normalizedLegalBasis.value
      : undefined
    const resolvedClaimItems = submitClaimItems.value
    const assistantLawyerIds = normalizeCaseTeamUserIds(
      basicForm.value.assistantLawyerIds,
      [basicForm.value.supervisingLawyerId, basicForm.value.leadLawyerId],
    )

    const finalCaseNameValue = finalCaseName.value || autoCaseName.value || '未命名案件'
    const intakeSubjects = partiesList.value
      .filter((p) => (p.role === 'CLIENT' || p.role === 'RESPONDENT') && p.name.trim())
      .map((p) => {
        const procedureDefaults = resolveSubmitProcedureDefaults(p.role, resolvedCaseCategory, activeCurrentProcedureNode.value)
        const detected = identifySubjectType(String(p.idNumber || ''))
        const extra = getPartyCorpExtra(p)
        const companyHint = extra.partyKind === 'company' || String(p.idType || '').toUpperCase() === 'BUSINESS_LICENSE'
        const subjectKind = detected?.lv1 === 'UNINCORPORATED_ORG'
          ? 'UNINCORPORATED_ORG'
          : detected?.lv1 === 'LEGAL_PERSON'
            ? 'LEGAL_PERSON'
            : companyHint
              ? 'LEGAL_PERSON'
              : 'NATURAL_PERSON'
        const rawId = String(p.idNumber || '').trim().toUpperCase()
        const inferredIdType = subjectKind === 'NATURAL_PERSON'
          ? (/^\d{17}[\dX]$/.test(rawId) ? 'ID_CARD' : 'OTHER_ID')
          : (/^[0-9A-HJ-NP-RT-UW-Y]{18}$/.test(rawId) ? 'BUSINESS_LICENSE' : 'OTHER_ID')
        const normalizedIdType = String(p.idType || '').trim() || inferredIdType
        const normalizedClientExtra = p.role === 'CLIENT'
          ? normalizeClientInfo(getPartyCorpExtra(p), p.name || '')
          : null

        return {
          type: p.role === 'CLIENT' ? 'client' : 'respondent',
          subjectKind,
          name: p.name,
          idType: normalizedIdType,
          idNumber: p.idNumber,
          mobile: p.role === 'CLIENT' ? pickFirstText(normalizedClientExtra?.principalPhone, p.phone) : undefined,
          phone: p.role === 'CLIENT' ? pickFirstText(normalizedClientExtra?.principalPhone, p.phone, normalizedClientExtra?.designatedContactPhone) : undefined,
          address: p.role === 'CLIENT' ? pickFirstText(normalizedClientExtra?.domicileAddress, p.address) : p.address,
          legalRepName: p.role === 'CLIENT' ? normalizedClientExtra?.legalRepName || undefined : undefined,
          legalRepIdNumber: p.role === 'CLIENT' ? normalizedClientExtra?.legalRepIdNumber || undefined : undefined,
          designatedContactName: p.role === 'CLIENT' ? normalizedClientExtra?.designatedContactName || undefined : undefined,
          designatedContactIdentity: p.role === 'CLIENT' ? normalizedClientExtra?.designatedContactIdentity || undefined : undefined,
          designatedContactPhone: p.role === 'CLIENT' ? normalizedClientExtra?.designatedContactPhone || undefined : undefined,
          designatedContactAddress: p.role === 'CLIENT' ? normalizedClientExtra?.designatedContactAddress || undefined : undefined,
          emergencyContactName: p.role === 'CLIENT' ? normalizedClientExtra?.emergencyContactName || undefined : undefined,
          emergencyContactMobile: p.role === 'CLIENT' ? normalizedClientExtra?.emergencyContactMobile || undefined : undefined,
          baseCategoryCode: procedureDefaults.baseCategoryCode,
          mainProcedureCode: procedureDefaults.mainProcedureCode,
          subProcedureCode: procedureDefaults.subProcedureCode,
          procedureRoleCode: procedureDefaults.procedureRoleCode,
          relationTags: Array.isArray(p.relationTags) ? p.relationTags.filter(tag => typeof tag === 'string') : [],
          subjectId: p.matchedHistoryId || undefined,
        }
      })

    const intakeSnapshot = {
      config: {
        caseType: agencyScope,
        agencyScope,
        currentProcedureNode: activeCurrentProcedureNode.value,
        currentTrackCode: currentTrackCode.value,
        executionProcedureStatus: activeExecutionProcedureStatus.value,
        baseStatus,
        agencyStage,
        agencyMatter,
        intakeMode: store.config.intakeMode || 'STANDARD',
        caseCategory: resolvedCaseCategory,
        procedureCategoryL1: resolvedProcedureCategoryL1,
        procedureCategoryL2: resolvedProcedureCategoryL2,
      },
      currentProcedureNode: activeCurrentProcedureNode.value,
      currentTrackCode: currentTrackCode.value,
      executionProcedureStatus: activeExecutionProcedureStatus.value,
      compatDerivedBaseStatus: compatDerivedBaseStatus.value,
      compatDerivedAgencyStage: compatDerivedAgencyStage.value,
      compatDerivedMainStatusCode: compatDerivedMainStatusCode.value,
      compatDerivedStageCode: compatDerivedStageCode.value,
      procedureCategoryL1: resolvedProcedureCategoryL1,
      procedureCategoryL2: resolvedProcedureCategoryL2,
      currentStep: currentStep.value,
      source: 'DIRECT_STANDARD_CREATE',
      clientInfo: clientInfoPayload,
      caseCategory: resolvedCaseCategory,
      caseSourceStatus: caseSourceStatus.value || undefined,
      assignment: {
        sourceLawyerId: basicForm.value.sourceLawyerId || null,
        supervisingLawyerId: basicForm.value.supervisingLawyerId || null,
        leadLawyerId: basicForm.value.leadLawyerId || null,
        assistantIds: assistantLawyerIds,
      },
      entrustmentConfig: {
        scenario: entrustmentScenario.value,
        applicantSameAsClient: applicantSameAsClient.value,
        reEntrustChainRemark: reEntrustChainRemark.value.trim() || undefined,
      },
      executionBasis: {
        sourceType: legalBasisSummary.value.sourceType,
        creditorDocType: creditorDocType.value || undefined,
        executionBasisNo: normalizedLegalBasis.value.docNo || undefined,
        stageCode: resolvedStageCode,
      },
      preProcedureTypeCode: resolvedPreProcedureType,
      legalBasisSummary: resolvedLegalBasisPayload ? legalBasisSummary.value : undefined,
      legalBasis: resolvedLegalBasisPayload,
      stageFields: {
        ...stageFields.value,
        enforcementCourt: resolvedExecutionCourt || undefined,
        enforcementCaseNo: resolvedExecutionCaseNo || undefined,
      },
      claimItems: resolvedClaimItems,
    }

    const submitPayload = {
      intakeMode: store.config.intakeMode || 'STANDARD',
      caseType: agencyScope,
      agencyScope,
      currentProcedureNode: activeCurrentProcedureNode.value,
      currentTrackCode: currentTrackCode.value,
      executionProcedureStatus: activeExecutionProcedureStatus.value,
      baseStatus,
      agencyStage,
      agencyMatter,
      procedureCategoryL1: resolvedProcedureCategoryL1,
      procedureCategoryL2: resolvedProcedureCategoryL2,
      mainStatusCode: resolvedMainStatusCode,
      lawyerEntryStageCode: resolvedLawyerEntryStageCode,
      preProcedureTypeCode: resolvedPreProcedureType,
      caseName: finalCaseNameValue,
      clientName: resolvedClientName,
      filingCourt: resolvedExecutionCourt || undefined,
      clientInfo: clientInfoPayload,
      baseInfo: {
        caseName: finalCaseNameValue,
        intakeDate: basicForm.value.intakeDate || undefined,
        calculationBaseDate: basicForm.value.calculationBaseDate || undefined,
        summary: basicForm.value.summary || undefined,
      },
      causeCode: basicForm.value.causeCode,           // 标准案由代码
      causeRemark: basicForm.value.causeRemark,        // 补充说明
      caseCategory: resolvedCaseCategory,
      summary: basicForm.value.summary || undefined,
      riskLevel: basicForm.value.riskLevel || 'MEDIUM',
      principalAmount: String(basicForm.value.targetAmount || principalTotal.value || 0),
      interestAmount: basicForm.value.interestAmount || undefined,
      penaltyAmount: basicForm.value.penaltyAmount || undefined,
      delayInterestAmount: basicForm.value.delayInterestAmount || undefined,
      otherFeeAmount: basicForm.value.otherFeeAmount || undefined,
      executionTotalAmount: executionTotalAmount.value > 0 ? String(executionTotalAmount.value) : undefined,
      targetAmount: basicForm.value.targetAmount,
      calculationBaseDate: basicForm.value.calculationBaseDate || undefined,
      targetAmountType: basicForm.value.targetAmountType,
      creditorDocType: creditorDocType.value || undefined,
      executionBasisNo: normalizedLegalBasis.value.docNo || undefined,
      caseSourceStatus: caseSourceStatus.value || undefined,
      legalBasis: resolvedLegalBasisPayload,
      stageFields: intakeSnapshot.stageFields,
      claimItems: resolvedClaimItems,
      applicantSameAsClient: applicantSameAsClient.value,
      entrustmentConfig: intakeSnapshot.entrustmentConfig,
      status: 'ACTIVE',
      stageCode: resolvedStageCode,
      sourceLawyerId: basicForm.value.sourceLawyerId,  // 新增：案源律师 userId
      managerLawyerId: basicForm.value.supervisingLawyerId || undefined,
      leadLawyerId: basicForm.value.leadLawyerId || undefined,
      ...(assistantLawyerIds.length && !isEditMode.value ? { roleAssignments: { assistantIds: assistantLawyerIds } } : {}),
      subjects: intakeSubjects,
      intakeSnapshot: JSON.stringify(intakeSnapshot),
      submitIntent: intent,
      draftId: store.draftId,
    }

    console.debug('[case-create] submit payload keys:', Object.keys(submitPayload))
    console.debug('[case-create] submit payload subject sample:', submitPayload.subjects?.[0] || null)

    let caseId = ''
    let caseNo = 'N/A'
    let initializedStageTaskCount = 0
    const needsExecutionStatusSync = agencyScope === 'FULL_PROCESS' && activeCurrentProcedureNode.value === 'EXECUTION_ACTIVE'
    if (isEditMode.value && editCaseId.value) {
      const currentCaseMembers = await permApi.listCaseMembers(editCaseId.value).catch(() => [] as CaseMemberDTO[])
      const result = await caseApi.updateCase(editCaseId.value, submitPayload)
      caseId = result.caseId || (result as any).id || editCaseId.value
      caseNo = result.caseNo || caseNo
      await syncCaseTeamAssignments(caseId, currentCaseMembers, {
        leadLawyerId: basicForm.value.leadLawyerId,
        assistantLawyerIds,
      })
      await syncCaseSubjectsForEdit(caseId, intakeSubjects as Array<Record<string, any>>)
      if (needsExecutionStatusSync && caseId) {
        try {
          await caseApi.updateCase(caseId, {
            stageCode: resolvedStageCode,
            filingCourt: resolvedExecutionCourt || undefined,
          })
          await caseApi.updateCaseCurrentStatus(caseId, {
            mainStatusCode: resolvedMainStatusCode,
            lawyerEntryStageCode: resolvedLawyerEntryStageCode,
          })
        } catch (syncErr) {
          console.warn('[case-create] execution status sync skipped:', syncErr)
        }
      }
    } else {
      const result = await caseApi.submitIntakeCase(submitPayload)
      caseId = result.caseId || (result as any).id
      caseNo = result.caseNo || caseNo
      initializedStageTaskCount = Number((result as any)?.initializedStageTaskCount || 0)
      if (needsExecutionStatusSync && caseId) {
        try {
          await caseApi.updateCase(caseId, {
            stageCode: resolvedStageCode,
            filingCourt: resolvedExecutionCourt || undefined,
          })
          await caseApi.updateCaseCurrentStatus(caseId, {
            mainStatusCode: resolvedMainStatusCode,
            lawyerEntryStageCode: resolvedLawyerEntryStageCode,
          })
        } catch (syncErr) {
          console.warn('[case-create] execution status sync skipped:', syncErr)
        }
      }
    }

    store.setSuccess({
      caseId,
      caseNo,
      caseType: agencyScope,
      stageOrMainItem: agencyScope === 'MATTER_PROCESS'
        ? (agencyMatter || currentProcedureNodeLabel.value || '标准模式')
        : currentProcedureNodeLabel.value,
      nextRoute: `/app/cases/${caseId}/detail?tab=workbench&from=${isEditMode.value ? 'edit' : 'create'}&workspace=workbench`,
      submitIntent: intent,
      taskInit: { initialized: initializedStageTaskCount > 0, count: initializedStageTaskCount },
      battleCenterInit: intent !== 'GO_MATTER_PANEL',
    })
  } catch (e: any) {
    store.phase = 'CHECKOUT'
    const friendlyMessage = '案件保存失败，请检查案件信息或联系管理员。'
    submitErrorMessage.value = friendlyMessage
    toast.error(friendlyMessage)
    console.error('[case-create] submit failed:', e?.response?.data || e)
  } finally {
    submitting.value = false
  }
}

// ── Milestone navigation ──
async function onMilestoneFinish() {
  const d = store.milestoneData
  try {
    if (!d) {
      await router.push(buildCaseListLocation('all', 'mine'))
      return
    }

    const caseId = d.caseId || ''
    const intent = d.submitIntent

    if (intent === 'RETURN_LIST') {
      await router.push(buildCaseListLocation('all', 'mine'))
      return
    }

    if (caseId) {
      await router.push({ name: 'case-detail-tabs', params: { caseId }, query: { tab: 'workbench', from: 'create', workspace: 'workbench' } })
      return
    }

    if (d.nextRoute) {
      await router.push(d.nextRoute)
      return
    }

    await router.push(buildCaseListLocation('all', 'mine'))
  } catch {
    router.push(buildCaseListLocation('all', 'mine'))
  }
}

// ── Checkout props ──
const defaultIntent = computed<SubmitIntent>(() =>
  (activeAgencyScope.value || 'STAGE_PROCESS') === 'MATTER_PROCESS'
    ? 'GO_MATTER_PANEL'
    : 'GO_BATTLE_CENTER'
)

// ── Risk hints for checkout ──
const riskHints = computed<string[]>(() => {
  const hints: string[] = []
  if (validationWarnings.value.length) {
    validationWarnings.value.forEach(w => hints.push(`${w.section}：${w.message}`))
  }
  return hints
})

// ── Task preview based on config ──
const taskPreview = computed(() => ({ total: 0, templates: [] as string[] }))

async function loadCaseForEdit(caseId: string) {
  const [detail, relations, caseMembers] = await Promise.all([
    caseApi.getCaseDetail(caseId),
    caseSubjectApi.list(caseId).catch(() => [] as CaseSubjectRelation[]),
    permApi.listCaseMembers(caseId).catch(() => [] as CaseMemberDTO[]),
  ])

  const stageData = parseObjectLike(detail.stageData)
  const detailLegalBasis = parseObjectLike(detail.legalBasis)
  const intakeSnapshot = parseObjectLike(stageData.intakeSnapshot)
  const snapshotConfig = parseObjectLike(intakeSnapshot.config)
  const restoredAgencyScope = normalizeEngineCaseType(
    pickFirstText(
      stageData?.config?.agencyScope,
      stageData?.agencyModel?.agencyScope,
      snapshotConfig.agencyScope,
      snapshotConfig.caseType,
      (detail as any).caseType,
    ),
  )
  const restoredBaseStatus = pickFirstText(
    stageData?.config?.baseStatus,
    stageData?.agencyModel?.baseStatus,
    snapshotConfig.baseStatus,
  )
  const restoredAgencyStage = pickFirstText(
    stageData?.config?.agencyStage,
    stageData?.config?.processEntryStage,
    stageData?.agencyModel?.agencyStage,
    snapshotConfig.agencyStage,
    snapshotConfig.processEntryStage,
  )
  const restoredAgencyMatter = pickFirstText(
    stageData?.config?.agencyMatter,
    stageData?.agencyModel?.agencyMatter,
    snapshotConfig.agencyMatter,
  )
  store.config = {
    ...store.config,
    caseType: restoredAgencyScope || undefined,
    currentProcedureNode: normalizeCurrentProcedureNodeValue(
      stageData.currentProcedureNode,
      intakeSnapshot.currentProcedureNode,
      snapshotConfig.currentProcedureNode,
    ),
    currentTrackCode: normalizeCurrentTrackCodeValue(
      stageData.currentTrackCode,
      intakeSnapshot.currentTrackCode,
      snapshotConfig.currentTrackCode,
    ),
    executionProcedureStatus: normalizeExecutionProcedureStatusValue(
      stageData.executionProcedureStatus,
      intakeSnapshot.executionProcedureStatus,
      snapshotConfig.executionProcedureStatus,
    ),
    baseStatus: restoredBaseStatus === 'HAS_ENFORCEMENT_BASIS' || restoredBaseStatus === 'NO_ENFORCEMENT_BASIS'
      ? restoredBaseStatus as EngineConfigState['baseStatus']
      : undefined,
    agencyStage: restoredAgencyStage || undefined,
    processEntryStage: restoredAgencyStage || undefined,
    agencyMatter: restoredAgencyMatter || undefined,
    mainItemCodes: restoredAgencyMatter ? [restoredAgencyMatter] : [],
    mainItemCode: restoredAgencyMatter || undefined,
    subItemCodes: [],
    intakeMode: 'STANDARD',
  }
  const teamAssignments = deriveCaseTeamAssignments(caseMembers)
  const stageAssistantIds = Array.isArray(stageData.assistantIds)
    ? stageData.assistantIds
    : (Array.isArray(stageData.assignment?.assistantIds) ? stageData.assignment.assistantIds : teamAssignments.assistantLawyerIds)
  const normalizedClientInfo = normalizeClientInfo(stageData.clientInfo, detail.clientName || '')
  const rawScenario = pickFirstText(stageData?.entrustmentConfig?.scenario, normalizedClientInfo.entrustmentScenario)
  if (rawScenario === 'CLIENT_IS_PARTY' || rawScenario === 'SEPARATE_AGENT' || rawScenario === 'RE_ENTRUST_FINAL_CONTACT' || rawScenario === 'MULTI_CLIENT_MULTI_PARTY') {
    entrustmentScenario.value = rawScenario as EntrustmentScenario
  }
  reEntrustChainRemark.value = pickFirstText(stageData?.entrustmentConfig?.reEntrustChainRemark, normalizedClientInfo.reEntrustChainRemark)
  const rawCause = pickFirstText(detail.causeOfAction)
  const [legacyCauseCode, ...legacyRemarkParts] = rawCause.includes('|') ? rawCause.split('|') : [rawCause]

  basicForm.value.caseName = pickFirstText(detail.caseName)
  basicForm.value.caseNameManual = !!pickFirstText(detail.caseName)
  basicForm.value.caseCategory = normalizeCaseCategoryForForm(
    stageData.caseCategory,
    (detail as any).caseCategory,
    detail.caseType,
  )
  const detailCurrentProcedureNode = normalizeCurrentProcedureNodeValue(
    stageData.currentProcedureNode,
    intakeSnapshot.currentProcedureNode,
    snapshotConfig.currentProcedureNode,
    (detail as any).currentProcedureNode,
  )
  basicForm.value.procedureCategoryL1 = pickFirstText(
    stageData.procedureCategoryL1,
    intakeSnapshot.procedureCategoryL1,
    snapshotConfig.procedureCategoryL1,
    (detail as any).procedureCategoryL1,
    detailCurrentProcedureNode === 'NONLITIGATION_ACTIVE'
      ? 'NON_LITIGATION'
      : detailCurrentProcedureNode === 'LITIGATION_ACTIVE'
        ? 'LITIGATION'
        : detailCurrentProcedureNode === 'ARBITRATION_ACTIVE'
          ? 'ARBITRATION'
        : '',
  )
  basicForm.value.procedureCategoryL2 = detailCurrentProcedureNode === 'NONLITIGATION_ACTIVE'
    ? normalizeNonlitSubtype(
        (detail as any).preProcedureTypeCode,
        stageData.preProcedureTypeCode,
        intakeSnapshot.preProcedureTypeCode,
        stageData.procedureCategoryL2,
        intakeSnapshot.procedureCategoryL2,
        snapshotConfig.procedureCategoryL2,
        (detail as any).procedureCategoryL2,
      )
    : detailCurrentProcedureNode === 'LITIGATION_ACTIVE'
      ? normalizeLitigationSubtype(
          stageData.procedureCategoryL2,
          intakeSnapshot.procedureCategoryL2,
          snapshotConfig.procedureCategoryL2,
          (detail as any).procedureCategoryL2,
        )
      : detailCurrentProcedureNode === 'ARBITRATION_ACTIVE'
        ? normalizeArbitrationSubtype(
            stageData.procedureCategoryL2,
            intakeSnapshot.procedureCategoryL2,
            snapshotConfig.procedureCategoryL2,
            (detail as any).procedureCategoryL2,
          )
      : ''
  basicForm.value.causeCode = pickFirstText(stageData.causeCode, legacyCauseCode) || null
  basicForm.value.causeRemark = pickFirstText(stageData.causeRemark, legacyRemarkParts.join('|'))
  basicForm.value.intakeDate = pickFirstText(detail.intakeDate, getTodayDateString())
  const amountSummary = resolveCaseAmountSummary(detail)
  basicForm.value.calculationBaseDate = pickFirstText(amountSummary.calculationBaseDate, stageData.calculationBaseDate, (detail as any).calculationBaseDate)
  basicForm.value.summary = ''
  basicForm.value.riskLevel = pickFirstText(detail.riskLevel, 'MEDIUM')
  basicForm.value.targetAmount = pickFirstText(amountSummary.principalAmount, detail.principalAmount)
  basicForm.value.interestAmount = pickFirstText(amountSummary.interestAmount, (detail as any).interestAmount)
  basicForm.value.penaltyAmount = pickFirstText(amountSummary.penaltyAmount, (detail as any).penaltyAmount)
  basicForm.value.delayInterestAmount = pickFirstText(amountSummary.delayInterestAmount, (detail as any).delayInterestAmount)
  basicForm.value.otherFeeAmount = pickFirstText(amountSummary.otherFeeAmount, (detail as any).otherFeeAmount)
  basicForm.value.sourceLawyerId = pickFirstText(stageData.sourceLawyerId, detail.managerLawyerId) || null
  basicForm.value.supervisingLawyerId = pickFirstText(stageData.supervisingLawyerId, detail.managerLawyerId) || null
  basicForm.value.leadLawyerId = pickFirstText(stageData.leadLawyerId, teamAssignments.leadLawyerId) || null
  basicForm.value.assistantLawyerIds = normalizeCaseTeamUserIds(stageAssistantIds, [basicForm.value.supervisingLawyerId, basicForm.value.leadLawyerId])
  creditorDocType.value = pickFirstText((detail as any).creditorDocType, stageData.creditorDocType, stageData.executionBasis?.creditorDocType, stageData.legalBasis?.docType)
  caseSourceStatus.value = pickFirstText((detail as any).caseSourceStatus, stageData.caseSourceStatus, 'PRE_FILING')

  Object.assign(legalBasis.value, {
    sourceType: pickFirstText(detailLegalBasis.sourceType, stageData.legalBasis?.sourceType),
    docType: creditorDocType.value,
    docTypeCode: creditorDocType.value,
    docName: selectedExecutionBasisTypeLabel.value,
    docNo: pickFirstText((detail as any).executionBasisNo, detailLegalBasis.docNo, stageData.executionBasisNo, stageData.executionBasis?.executionBasisNo, stageData.legalBasis?.docNo),
    makingCourt: pickFirstText(detailLegalBasis.makingCourt, detailLegalBasis.issuingOrg, stageData.legalBasis?.makingCourt, stageData.legalBasis?.issuingOrg),
    makingDate: pickFirstText(detailLegalBasis.makingDate, stageData.legalBasis?.makingDate),
    effectiveDate: pickFirstText(detailLegalBasis.effectiveDate, detailLegalBasis.effectiveAt, stageData.legalBasis?.effectiveDate, stageData.legalBasis?.effectiveAt),
    performanceDueDate: pickFirstText(detailLegalBasis.performanceDueDate, stageData.legalBasis?.performanceDueDate),
    judgmentContent: pickFirstText(detailLegalBasis.judgmentContent, detailLegalBasis.judgmentText, stageData.legalBasis?.judgmentContent, stageData.legalBasis?.judgmentText),
    issuingOrg: pickFirstText(detailLegalBasis.issuingOrg, detailLegalBasis.makingCourt, stageData.legalBasis?.issuingOrg, stageData.legalBasis?.makingCourt),
    effectiveAt: pickFirstText(detailLegalBasis.effectiveAt, detailLegalBasis.effectiveDate, stageData.legalBasis?.effectiveAt, stageData.legalBasis?.effectiveDate),
    judgmentText: pickFirstText(detailLegalBasis.judgmentText, detailLegalBasis.judgmentContent, stageData.legalBasis?.judgmentText, stageData.legalBasis?.judgmentContent),
  })

  Object.assign(stageFields.value, {
    enforcementCourt: pickFirstText(stageData?.stageFields?.enforcementCourt, stageData.executionCourt, stageData.executionCourtName, detail.filingCourt),
    enforcementCaseNo: pickFirstText(stageData?.stageFields?.enforcementCaseNo, stageData.executionCaseNo),
  })

  const stageClaimItems = Array.isArray(stageData.claimItems)
    ? stageData.claimItems
    : (Array.isArray(stageData.intakeFallback?.claimItems) ? stageData.intakeFallback.claimItems : [])
  if (!basicForm.value.targetAmount && stageClaimItems.length) {
    const firstClaimItem = stageClaimItems.find((item: any) => {
      const category = String(item?.category || '').toUpperCase()
      return String(item?.amount || '').trim() && (category === 'PRINCIPAL' || category === 'BASE_AMOUNT')
    }) || stageClaimItems.find((item: any) => String(item?.amount || '').trim())
    if (firstClaimItem) {
      basicForm.value.targetAmount = String(firstClaimItem.amount || '').trim()
    }
  }

  const fromRelations = relations
    .map(mapCaseSubjectToPartyItem)
    .filter((p) => p.role === 'CLIENT' || p.role === 'RESPONDENT')

  const fallbackSubjects = Array.isArray((stageData as any)?.intakeFallback?.subjects)
    ? (stageData as any).intakeFallback.subjects
    : []

  const fromFallback = fallbackSubjects
    .map((s: any) => {
      const role = String(s.type || '').toLowerCase() === 'client' ? 'CLIENT' : (String(s.type || '').toLowerCase() === 'respondent' ? 'RESPONDENT' : '')
      if (!role) return null
      const p = createParty(role as PartyRole)
      p.name = pickFirstText(s.name)
      p.idNumber = pickFirstText(s.idNumber)
      p.phone = pickFirstText(s.phone)
      p.address = pickFirstText(s.address)
      p.baseCategoryCode = pickFirstText(s.baseCategoryCode) || p.baseCategoryCode
      p.mainProcedureCode = pickFirstText(s.mainProcedureCode) || p.mainProcedureCode
      p.subProcedureCode = pickFirstText(s.subProcedureCode) || p.subProcedureCode
      p.procedureRoleCode = pickFirstText(s.procedureRoleCode) || p.procedureRoleCode
      p.relationTags = Array.isArray(s.relationTags) ? s.relationTags.filter((tag: unknown) => typeof tag === 'string') : []
      return p
    })
    .filter((x: PartyItem | null): x is PartyItem => !!x)

  partiesList.value = fromRelations.length > 0 ? fromRelations : fromFallback

  if (partiesList.value.length === 0) {
    const fallbackClient = createParty('CLIENT')
    fallbackClient.name = pickFirstText(detail.clientName)
    partiesList.value = [fallbackClient]
  }

  const firstClient = partiesList.value.find((p) => p.role === 'CLIENT')
  if (firstClient) {
    firstClient.address = pickFirstText(normalizedClientInfo.domicileAddress, firstClient.address)
    firstClient.phone = pickFirstText(normalizedClientInfo.principalPhone, firstClient.phone)
    ;(firstClient as any).corpExtra = {
      ...(firstClient as any).corpExtra,
      partyKind: (identifySubjectType(firstClient.idNumber)?.lv1 || '').toUpperCase() === 'NATURAL_PERSON' ? 'person' : 'company',
      principalPhone: normalizedClientInfo.principalPhone,
      domicileAddress: normalizedClientInfo.domicileAddress,
      legalRepName: normalizedClientInfo.legalRepName,
      legalRepIdNumber: normalizedClientInfo.legalRepIdNumber,
      designatedContactName: normalizedClientInfo.designatedContactName,
      designatedContactIdentity: normalizedClientInfo.designatedContactIdentity,
      designatedContactPhone: normalizedClientInfo.designatedContactPhone,
      designatedContactAddress: normalizedClientInfo.designatedContactAddress,
      emergencyContactName: normalizedClientInfo.emergencyContactName,
      emergencyContactMobile: normalizedClientInfo.emergencyContactMobile,
      contactName: normalizedClientInfo.designatedContactName,
      contactTitle: normalizedClientInfo.designatedContactIdentity,
      contactPhone: normalizedClientInfo.designatedContactPhone,
    }
  }

  ensurePartyMinimumRows()
  syncDateSegmentsFromValue(basicForm.value.intakeDate)
  syncCalcDateSegmentsFromValue(basicForm.value.calculationBaseDate)
}

// ── Lifecycle ──
onMounted(async () => {
  document.addEventListener('mousedown', handleCauseOutsideClick)
  basicForm.value.intakeDate = getTodayDateString()
  syncDateSegmentsFromValue(basicForm.value.intakeDate)
  syncCalcDateSegmentsFromValue(basicForm.value.calculationBaseDate)

  if (!users.value.length) {
    users.value = PREVIEW_TEAM_USERS
  }
  if (!basicForm.value.sourceLawyerId) {
    basicForm.value.sourceLawyerId = users.value[0]?.userId || null
  }

  // ── 字典优先加载：阶段、事项、组合规则、用户列表以及新增字典 ──
  {
    const usePreviewFallback = shouldUseLocalPreviewFallback()
    if (usePreviewFallback) {
      stageOptions.value = PREVIEW_STAGE_OPTIONS
      causeOfActionDict.value = PREVIEW_CAUSE_OF_ACTION_OPTIONS
      idTypeDict.value = PREVIEW_ID_TYPE_OPTIONS
      clueSourceCategoryDict.value = PREVIEW_CLUE_SOURCE_CATEGORY_OPTIONS
      users.value = PREVIEW_TEAM_USERS
      const currentUserId = resolveCurrentUserId()
      const matchedSourceLawyerId = users.value.find((item) => item.userId === currentUserId)?.userId || users.value[0]?.userId || null
      if (!basicForm.value.sourceLawyerId && matchedSourceLawyerId) {
        basicForm.value.sourceLawyerId = matchedSourceLawyerId
      }
      allMainMatters.value = PREVIEW_MAIN_MATTERS
      applyMainMatterOptions(store.config.caseType)
      dictLoadError.value = ''
    } else {
    const [
      stageOptionResult,
      dictMainResult,
      userListResult,
      causeOfActionResult,
    ] = await Promise.allSettled([
      caseApi.getStageOptions('STAGE_PROCESS'),
      dictApi.listStandardMatters({ intakeOnly: true }),
      userApi.listUsers({ pageSize: 500 }), // 加载最多500个用户
      dictApi.listCauseOfAction({ status: 'ENABLED' }), // 新增：案由字典
    ])

    const dictLoadMessages: string[] = []
    const fallbackStageOptions = usePreviewFallback ? PREVIEW_STAGE_OPTIONS : []
    const fallbackCauseOptions = usePreviewFallback ? PREVIEW_CAUSE_OF_ACTION_OPTIONS : []
    const fallbackMainMatters = usePreviewFallback ? PREVIEW_MAIN_MATTERS : []

    idTypeDict.value = PREVIEW_ID_TYPE_OPTIONS
    clueSourceCategoryDict.value = PREVIEW_CLUE_SOURCE_CATEGORY_OPTIONS

    if (stageOptionResult.status === 'fulfilled' && Array.isArray(stageOptionResult.value?.options) && stageOptionResult.value.options.length) {
      stageOptions.value = stageOptionResult.value.options.map((item) => ({
        code: item.stage,
        name: item.label,
        desc: item.description,
      }))
    } else if (fallbackStageOptions.length) {
      stageOptions.value = fallbackStageOptions
    } else {
      stageOptions.value = []
      dictLoadMessages.push(
        stageOptionResult.status === 'rejected'
          ? resolveLoadErrorMessage(stageOptionResult.reason, '案件阶段目录加载失败，请稍后重试')
          : '案件阶段目录为空，请检查平台标准字典配置'
      )
    }

    const causeOfActionList = causeOfActionResult.status === 'fulfilled' ? causeOfActionResult.value : []
    if (causeOfActionList?.length) {
      causeOfActionDict.value = causeOfActionList
    } else if (fallbackCauseOptions.length) {
      causeOfActionDict.value = fallbackCauseOptions
    } else {
      causeOfActionDict.value = []
      dictLoadMessages.push(
        causeOfActionResult.status === 'rejected'
          ? resolveLoadErrorMessage(causeOfActionResult.reason, '案由字典加载失败，请稍后重试')
          : '案由字典为空，请检查平台标准字典配置'
      )
    }

    const userList = userListResult.status === 'fulfilled' ? userListResult.value : { items: PREVIEW_TEAM_USERS }
    const userItems = userList?.items ?? (Array.isArray(userList) ? userList : [])
    users.value = userItems.length ? userItems : PREVIEW_TEAM_USERS
    const currentUserId = resolveCurrentUserId()
    const matchedSourceLawyerId = users.value.find((item) => item.userId === currentUserId)?.userId || users.value[0]?.userId || null
    if (!basicForm.value.sourceLawyerId && matchedSourceLawyerId) {
      basicForm.value.sourceLawyerId = matchedSourceLawyerId
    }

    const dictMain = dictMainResult.status === 'fulfilled'
      ? dictMainResult.value.map(mapStandardMatterToMainMatter)
      : []
    if (dictMain?.length) {
      allMainMatters.value = dictMain
      applyMainMatterOptions(store.config.caseType)
    } else if (fallbackMainMatters.length) {
      allMainMatters.value = fallbackMainMatters
      applyMainMatterOptions(store.config.caseType)
    } else {
      allMainMatters.value = []
      mainItemOptions.value = []
      subItemOptions.value = []
      comboRules.value = []
      dictLoadMessages.push(
        dictMainResult.status === 'rejected'
          ? resolveLoadErrorMessage(dictMainResult.reason, '事项目录加载失败，请稍后重试')
          : '事项目录为空，请检查平台标准字典配置'
      )
    }

    dictLoadError.value = Array.from(new Set(dictLoadMessages)).join('；')
    }
  }

  await loadProcedureRoleDictOptions()

  if (isEditMode.value && editCaseId.value) {
    try {
      await loadCaseForEdit(editCaseId.value)
    } catch (err) {
      console.error('Failed to load case for edit:', err)
      alert('案件编辑数据加载失败，请返回重试')
    }
  }

  // ── 尝试恢复保存的草案（如果存在） ──
  if (!isEditMode.value && store.draftId) {
    try {
      const draftData = await caseApi.getCaseDraft(store.draftId)
      if (draftData?.payload) {
        rehydrateDraftData(draftData.payload)
        syncDateSegmentsFromValue(basicForm.value.intakeDate)
        syncCalcDateSegmentsFromValue(basicForm.value.calculationBaseDate)
        ensurePartyMinimumRows()
      }
    } catch (err) {
      console.warn('Failed to load draft:', err)
      // 继续进行，允许用户重新开始
    }
  }

  if (!basicForm.value.intakeDate) {
    basicForm.value.intakeDate = getTodayDateString()
    syncDateSegmentsFromValue(basicForm.value.intakeDate)
  }
  syncCalcDateSegmentsFromValue(basicForm.value.calculationBaseDate)
  ensurePartyMinimumRows()
  if (!basicForm.value.sourceLawyerId) {
    const currentUserId = resolveCurrentUserId()
    if (currentUserId && users.value.some((item) => item.userId === currentUserId)) {
      basicForm.value.sourceLawyerId = currentUserId
    }
  }
})

onUnmounted(() => {
  document.removeEventListener('mousedown', handleCauseOutsideClick)
  // Preserve draft state - don't reset
})
</script>

<template>
  <div class="engine-page theme-ops-density" :class="`engine-page--${store.phase.toLowerCase()}`">
    <!-- Header -->
    <header class="engine-page__header">
      <BusinessBackButton class="engine-page__back" />
      <h1 class="engine-page__title">{{ pageTitle }}</h1>
      <p class="engine-page__subtitle">{{ pageSubtitle }}</p>
      <p v-if="dictLoadError" class="field-error-msg engine-page__dict-error">{{ dictLoadError }}</p>
      <p v-if="submitErrorMessage" class="field-error-msg engine-page__submit-error">{{ submitErrorMessage }}</p>
    </header>

    <!-- Phase: CONFIG -->
    <template v-if="store.phase === 'CONFIG'">
      <div class="engine-config-shell">
        <EngineConfigPanel
          :value="store.config"
          :stage-options="stageOptions"
          :main-item-options="mainItemOptions"
          :sub-item-options="subItemOptions"
          :combo-rules="comboRules"
          @change="onConfigChange"
          @continue="onConfigContinue"
        />
      </div>
    </template>

    <!-- Phase: WORKSPACE / CHECKOUT -->
    <template v-else-if="store.phase === 'WORKSPACE' || store.phase === 'CHECKOUT'">
      <div class="engine-workspace">
        <ConfigSummaryBar
          :summary-text="configSummaryText"
          :locked="store.configLocked"
          @unlock="requestUnlock"
        />

        <!-- ═══ 三步向导步骤条 ═══ -->
        <div class="wizard-stepper">
          <div
            v-for="(step, i) in WIZARD_STEPS"
            :key="step.key"
            class="wizard-stepper__item"
            :class="{
              'wizard-stepper__item--active': currentStep === i + 1,
              'wizard-stepper__item--done': currentStep > i + 1,
            }"
          >
            <div
              class="wizard-stepper__circle"
              @click="currentStep > i + 1 ? goToStep(i + 1) : undefined"
            >
              <span v-if="currentStep > i + 1">✓</span>
              <span v-else>{{ i + 1 }}</span>
            </div>
            <span class="wizard-stepper__label">{{ step.label }}</span>
            <div v-if="i < WIZARD_STEPS.length - 1" class="wizard-stepper__line" />
          </div>
        </div>

        <!-- ═══ Step 1: 委托人信息 ═══ -->
        <div v-if="currentStep === 1" class="wizard-step-content">
          <div class="wz-scenario-panel">
            <div class="wz-scenario-panel__head">
              <div class="wz-scenario-panel__title">业务场景</div>
              <div class="wz-scenario-panel__hint">选择当前建档关系，系统将自动应用对应录入规则。</div>
            </div>
            <div class="wz-scenario-grid" role="tablist" aria-label="业务场景切换">
              <button
                v-for="opt in ENTRUSTMENT_SCENARIO_OPTIONS"
                :key="opt.value"
                type="button"
                class="wz-scenario-item"
                :class="{ 'wz-scenario-item--active': entrustmentScenario === opt.value }"
                @click="entrustmentScenario = opt.value"
              >
                <div class="wz-scenario-item__title">{{ opt.title }}</div>
              </button>
            </div>
            <div class="wz-scenario-item__desc">{{ selectedEntrustmentScenarioOption.desc }}</div>
          </div>

          <div class="wz-section-header">
            <span>委托人主体建档</span>
            <span v-if="step1RequiredIssueCount > 0" class="wz-section-header__alert">有 {{ step1RequiredIssueCount }} 项必填未完成</span>
          </div>
          <div v-if="entrustmentScenario === 'RE_ENTRUST_FINAL_CONTACT'" class="wz-reentrust-box">
            <label class="form-label">转委托授权链路备注</label>
            <textarea
              v-model="reEntrustChainRemark"
              class="form-input form-textarea"
              placeholder="示例：甲委托乙，乙再委托丙；仅与丙指定联系人对接。"
              rows="2"
            />
          </div>
          <div class="party-card-list">
            <div
              v-for="(entry, idx) in clientPartyEntries"
              :key="`client-${entry.index}`"
              class="party-card-list__item"
            >
              <ClientPartyCard
                :model-value="toClientPartyCardModel(entry.party)"
                :title="clientPartyEntries.length > 1 ? `委托人 ${idx + 1}` : '委托人'"
                :required="true"
                :scenario-label="selectedEntrustmentScenarioOption.title"
                :can-remove="clientPartyEntries.length > 1"
                :errors="stepErrors.step1[idx] || {}"
                :compact-contact-by-default="entrustmentScenario === 'CLIENT_IS_PARTY'"
                :lock-designated-contact="entrustmentScenario === 'RE_ENTRUST_FINAL_CONTACT' && idx !== finalContactOwnerIndex"
                :lock-hint="entrustmentScenario === 'RE_ENTRUST_FINAL_CONTACT' && idx !== finalContactOwnerIndex ? '该委托人联系人已锁定，转委托场景下仅可维护唯一最终对接人。' : ''"
                @update:model-value="updateClientPartyAt(entry.index, $event)"
                @remove="removeClientParty(entry.index)"
              />
            </div>
          </div>
          <p v-if="step1GlobalError" class="field-error-msg">{{ step1GlobalError }}</p>

          <div class="wz-step-actions">
            <div class="wz-step-actions__tools">
              <button type="button" class="party-card-list__add" @click="addClientParty">+ 新增委托人</button>
              <div class="party-batch-row">
                <label class="party-batch-row__label">批量新增</label>
                <input v-model.number="clientBatchCount" type="number" min="1" max="20" class="party-batch-row__input" />
                <button type="button" class="party-card-list__add" @click="addClientPartyBatch">确认新增</button>
              </div>
            </div>
            <p class="wz-role-note">说明：{{ entrustmentRoleNote }}</p>
          </div>
        </div>

        <!-- ═══ Step 2: 相对方 ═══ -->
        <div v-else-if="currentStep === 2" class="wizard-step-content">
          <div class="wz-section-header">
            <span>对方当事人主体建档</span>
            <span v-if="step2RequiredIssueCount > 0" class="wz-section-header__alert">有 {{ step2RequiredIssueCount }} 项必填未完成</span>
          </div>
          <div class="party-card-list">
            <div
              v-for="(entry, idx) in respondentEntries"
              :key="`respondent-${entry.index}`"
              class="party-card-list__item"
            >
              <RespondentList
                :title="respondentEntries.length > 1 ? `对方当事人 ${idx + 1}` : '对方当事人'"
                :can-remove="respondentEntries.length > 1"
                :model-value="{ name: entry.party.name, idNumber: entry.party.idNumber, address: entry.party.address }"
                :errors="stepErrors.step2[idx] || {}"
                @update:model-value="updateRespondentAt(entry.index, $event)"
                @remove="removeRespondentParty(entry.index)"
              />
              <SubjectSharePanel
                :anchor-id="entry.party.idNumber"
                :party-name="entry.party.name"
                @import="onSubjectImport($event, entry.index)"
              />
            </div>
          </div>

          <div class="wz-step-actions">
            <div class="wz-step-actions__tools">
              <button type="button" class="party-card-list__add" @click="addRespondentParty">+ 新增对方当事人</button>
              <div class="party-batch-row">
                <label class="party-batch-row__label">批量新增</label>
                <input v-model.number="respondentBatchCount" type="number" min="1" max="20" class="party-batch-row__input" />
                <button type="button" class="party-card-list__add" @click="addRespondentPartyBatch">确认新增</button>
              </div>
            </div>
            <p class="wz-role-note">说明：请按程序相对方维度维护主体信息，支持逐条编辑与批量补齐。</p>
          </div>
        </div>

        <!-- ═══ Step 3: 案件基本信息 ═══ -->
        <div v-else-if="currentStep === 3" class="wizard-step-content">
          <div class="wz-section-header">
            <span>{{ step3Title }}</span>
            <span v-if="step3RequiredIssueCount > 0" class="wz-section-header__alert">有 {{ step3RequiredIssueCount }} 项必填未完成</span>
          </div>

          <section class="wz-stage-card">
            <div class="wz-stage-card__title">{{ step3CardTitle }}</div>

            <div class="form-grid form-grid--stage3 stage3-block">
              <div class="form-field">
                <label class="form-label">案件编号</label>
                <div class="case-no-field">
                  <div class="case-no-preview">{{ generatedCaseNoHint }}</div>
                </div>
              </div>

              <div class="form-field">
                <label class="form-label">收案时间<span class="required">*</span></label>
                <div :class="['dsi-wrap', { 'dsi-wrap--error': stepErrors.step3.intakeDate }]" @click="onDsiWrapClick">
                  <span v-if="!dateY && !dateM && !dateD" class="dsi-mask-placeholder">yyyy/mm/dd</span>
                  <input ref="dateYearRef" class="dsi-seg dsi-year" :value="dateY" placeholder="" maxlength="4" inputmode="numeric" @input="onDateYearInput" /><span class="dsi-sep">/</span><input ref="dateMonthRef" class="dsi-seg dsi-month" :value="dateM" placeholder="" maxlength="2" inputmode="numeric" @input="onDateMonthInput" @keydown="onDateMonthKeydown" /><span class="dsi-sep">/</span><input ref="dateDayRef" class="dsi-seg dsi-day" :value="dateD" placeholder="" maxlength="2" inputmode="numeric" @input="onDateDayInput" @keydown="onDateDayKeydown" />
                  <input ref="datePickerRef" type="date" class="dsi-hidden-picker" tabindex="-1" @change="onDatePicked" />
                  <button type="button" class="dsi-cal-btn" title="选择日期" @click.stop="openDatePicker">📅</button>
                </div>
                <p v-if="stepErrors.step3.intakeDate" class="field-error-msg">{{ stepErrors.step3.intakeDate }}</p>
              </div>
            </div>

            <div class="form-grid form-grid--stage3 form-grid--stage3-basic stage3-block">
              <div class="form-field">
                <label class="form-label">案件类别<span class="required">*</span></label>
                <select
                  v-model="basicForm.caseCategory"
                  :class="['form-input', 'form-select', { 'form-input--error': stepErrors.step3.caseCategory }]"
                >
                  <option value="" disabled>请选择案件类别</option>
                  <option v-for="opt in CASE_CATEGORY_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
                </select>
                <p v-if="stepErrors.step3.caseCategory" class="field-error-msg">{{ stepErrors.step3.caseCategory }}</p>
                <p v-else-if="isFullProcessWithEnforcementBasis" class="field-hint">进入执行准备或执行程序时通常优先选择“执行案件”，仍可按业务路径调整。</p>
              </div>

              <div class="form-field form-field--cause" ref="causeSelectRef">
                <label class="form-label">初定案由<span class="required">*</span></label>
                <div class="cause-combobox" :class="{ 'cause-combobox--error': stepErrors.step3.causeCode }">
                  <input
                    v-model="causeSearchKeyword"
                    type="text"
                    class="form-input cause-combobox__input"
                    :class="{ 'form-input--error': stepErrors.step3.causeCode }"
                    placeholder="请输入关键字筛选（如：合同纠纷）"
                    @focus="onCauseInputFocus"
                    @keydown="onCauseInputKeydown"
                  />
                  <div v-if="showCauseDropdown" class="cause-combobox__dropdown">
                    <button
                      v-for="(c, idx) in filteredCauseOptions"
                      :key="c.code"
                      type="button"
                      class="cause-combobox__option"
                      :class="{ 'cause-combobox__option--active': idx === causeHighlightIndex, 'cause-combobox__option--selected': c.code === basicForm.causeCode }"
                      @mouseenter="causeHighlightIndex = idx"
                      @click="selectCause(c.code)"
                    >
                      {{ c.name }}
                    </button>
                    <div v-if="filteredCauseOptions.length === 0" class="cause-combobox__empty">无匹配案由</div>
                  </div>
                </div>
                <p v-if="stepErrors.step3.causeCode" class="field-error-msg">{{ stepErrors.step3.causeCode }}</p>
              </div>
            </div>

            <div v-if="isProcedureCategoryL2Required" class="wz-stage-subtitle">{{ currentProcedureTypeSectionTitle }}</div>

            <div v-if="isProcedureCategoryL2Required" class="form-grid form-grid--stage3 stage3-block">
              <div class="form-field">
                <label class="form-label">{{ currentProcedureTypeFieldLabel }}<span class="required">*</span></label>
                <select
                  v-model="basicForm.procedureCategoryL2"
                  :class="['form-input', 'form-select', { 'form-input--error': stepErrors.step3.preProcedureTypeCode }]"
                  @change="stepErrors.step3 = { ...stepErrors.step3, preProcedureTypeCode: undefined }"
                >
                  <option value="" disabled>{{ currentProcedureTypePlaceholder }}</option>
                  <option v-for="opt in currentProcedureTypeOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
                </select>
                <p v-if="stepErrors.step3.preProcedureTypeCode" class="field-error-msg">{{ stepErrors.step3.preProcedureTypeCode }}</p>
                <p v-else class="field-hint">{{ currentProcedureTypeHint }}</p>
              </div>
            </div>

            <div class="form-grid form-grid--stage3 stage3-block">
              <div class="form-field form-field--full">
                <div class="case-name-head">
                  <label class="form-label">案件名称</label>
                  <button type="button" class="case-name-reset" @click="resetCaseNameToAuto">重新生成</button>
                </div>
                <input
                  :class="['form-input', { 'form-input--error': stepErrors.step3.caseName }]"
                  :value="basicForm.caseName"
                  :placeholder="caseNamePlaceholder"
                  @input="onCaseNameInput"
                />
                <p v-if="stepErrors.step3.caseName" class="field-error-msg">{{ stepErrors.step3.caseName }}</p>
                <span v-else class="field-hint">{{ caseNameAutoHint }}</span>
              </div>
            </div>

            <div v-if="isFullProcessWithEnforcementBasis" class="wz-stage-subtitle">执行依据</div>

            <div v-if="isFullProcessWithEnforcementBasis" class="form-grid form-grid--stage3 stage3-block">
              <div class="form-field">
                <label class="form-label">执行依据来源<span class="required">*</span></label>
                <select
                  v-model="legalBasis.sourceType"
                  :class="['form-input', 'form-select', { 'form-input--error': stepErrors.step3.sourceType }]"
                  @change="stepErrors.step3 = { ...stepErrors.step3, sourceType: undefined }"
                >
                  <option value="">请选择执行依据来源</option>
                  <option v-for="opt in LEGAL_BASIS_SOURCE_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
                </select>
                <p v-if="stepErrors.step3.sourceType" class="field-error-msg">{{ stepErrors.step3.sourceType }}</p>
              </div>

              <div class="form-field">
                <label class="form-label">执行依据类型<span class="required">*</span></label>
                <select
                  v-model="creditorDocType"
                  :class="['form-input', 'form-select', { 'form-input--error': stepErrors.step3.creditorDocType }]"
                  @change="stepErrors.step3 = { ...stepErrors.step3, creditorDocType: undefined }"
                >
                  <option value="">请选择执行依据类型</option>
                  <option v-for="opt in EXECUTION_BASIS_TYPE_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
                </select>
                <p v-if="stepErrors.step3.creditorDocType" class="field-error-msg">{{ stepErrors.step3.creditorDocType }}</p>
              </div>

              <div class="form-field">
                <label class="form-label">文书案号<span class="required">*</span></label>
                <input
                  v-model="legalBasis.docNo"
                  :class="['form-input', { 'form-input--error': stepErrors.step3.executionBasisNo }]"
                  placeholder="如：(2024)沪0101民初123号"
                  @input="stepErrors.step3 = { ...stepErrors.step3, executionBasisNo: undefined }"
                />
                <p v-if="stepErrors.step3.executionBasisNo" class="field-error-msg">{{ stepErrors.step3.executionBasisNo }}</p>
              </div>

              <div class="form-field">
                <label class="form-label">作出机构<span class="required">*</span></label>
                <input
                  v-model="legalBasis.issuingOrg"
                  :class="['form-input', { 'form-input--error': stepErrors.step3.makingCourt }]"
                  placeholder="如：上海市浦东新区人民法院 / 上海仲裁委员会"
                  @input="stepErrors.step3 = { ...stepErrors.step3, makingCourt: undefined }"
                />
                <p v-if="stepErrors.step3.makingCourt" class="field-error-msg">{{ stepErrors.step3.makingCourt }}</p>
              </div>
            </div>

            <div v-if="isFullProcessWithEnforcementBasis" class="form-grid form-grid--stage3 stage3-block">
              <div class="form-field">
                <label class="form-label">作出时间</label>
                <div :class="['dsi-wrap', { 'dsi-wrap--error': stepErrors.step3.makingDate }]" @click="onMakingDsiWrapClick">
                  <span v-if="!makingDateY && !makingDateM && !makingDateD" class="dsi-mask-placeholder">yyyy/mm/dd</span>
                  <input ref="makingDateYearRef" class="dsi-seg dsi-year" :value="makingDateY" placeholder="" maxlength="4" inputmode="numeric" @input="onMakingDateYearInput" /><span class="dsi-sep">/</span><input ref="makingDateMonthRef" class="dsi-seg dsi-month" :value="makingDateM" placeholder="" maxlength="2" inputmode="numeric" @input="onMakingDateMonthInput" @keydown="onMakingDateMonthKeydown" /><span class="dsi-sep">/</span><input ref="makingDateDayRef" class="dsi-seg dsi-day" :value="makingDateD" placeholder="" maxlength="2" inputmode="numeric" @input="onMakingDateDayInput" @keydown="onMakingDateDayKeydown" />
                  <input ref="makingDatePickerRef" type="date" class="dsi-hidden-picker" tabindex="-1" @change="onMakingDatePicked" />
                  <button type="button" class="dsi-cal-btn" title="选择日期" @click.stop="openMakingDatePicker">📅</button>
                </div>
                <p v-if="stepErrors.step3.makingDate" class="field-error-msg">{{ stepErrors.step3.makingDate }}</p>
              </div>

              <div class="form-field">
                <label class="form-label">生效日期</label>
                <div class="dsi-wrap" @click="onEffectiveDsiWrapClick">
                  <span v-if="!effectiveDateY && !effectiveDateM && !effectiveDateD" class="dsi-mask-placeholder">yyyy/mm/dd</span>
                  <input ref="effectiveDateYearRef" class="dsi-seg dsi-year" :value="effectiveDateY" placeholder="" maxlength="4" inputmode="numeric" @input="onEffectiveDateYearInput" /><span class="dsi-sep">/</span><input ref="effectiveDateMonthRef" class="dsi-seg dsi-month" :value="effectiveDateM" placeholder="" maxlength="2" inputmode="numeric" @input="onEffectiveDateMonthInput" @keydown="onEffectiveDateMonthKeydown" /><span class="dsi-sep">/</span><input ref="effectiveDateDayRef" class="dsi-seg dsi-day" :value="effectiveDateD" placeholder="" maxlength="2" inputmode="numeric" @input="onEffectiveDateDayInput" @keydown="onEffectiveDateDayKeydown" />
                  <input ref="effectiveDatePickerRef" type="date" class="dsi-hidden-picker" tabindex="-1" @change="onEffectiveDatePicked" />
                  <button type="button" class="dsi-cal-btn" title="选择日期" @click.stop="openEffectiveDatePicker">📅</button>
                </div>
              </div>

              <div class="form-field">
                <label class="form-label">履行期限</label>
                <input v-model="legalBasis.performanceDueDate" class="form-input" placeholder="如：判决生效后十日内 / 2024-08-31" />
              </div>
            </div>

            <div v-if="isFullProcessWithEnforcementBasis" class="form-grid form-grid--stage3 stage3-block">
              <div class="form-field form-field--full">
                <label class="form-label">依据主文</label>
                <textarea
                  v-model="legalBasis.judgmentContent"
                  class="form-input form-textarea"
                  placeholder="拆分录入前，先保留主文原文或摘要，后续用于执行标的标准化。"
                  rows="4"
                />
                <span class="field-hint">这里记录执行依据主文原文或摘要，便于后续识别履行内容。</span>
              </div>
            </div>

            <div v-if="allowExecutionCourt || allowExecutionCaseNo" class="wz-stage-subtitle">{{ executionStageInfoTitle }}</div>

            <div v-if="allowExecutionCourt || allowExecutionCaseNo" class="form-grid form-grid--stage3 stage3-block">
              <div v-if="allowExecutionCourt" class="form-field">
                <label class="form-label">执行法院<span v-if="requiresExecutionAnchorFields" class="required">*</span></label>
                <input
                  v-model="stageFields.enforcementCourt"
                  :class="['form-input', { 'form-input--error': stepErrors.step3.executionCourt }]"
                  placeholder="如：上海市浦东新区人民法院"
                  @input="stepErrors.step3 = { ...stepErrors.step3, executionCourt: undefined }"
                />
                <p v-if="stepErrors.step3.executionCourt" class="field-error-msg">{{ stepErrors.step3.executionCourt }}</p>
                <span class="field-hint">{{ requiresExecutionAnchorFields ? '终本续管案件需以原执行案件为锚点，执行法院为提交必填。' : '本轮先作为前端兼容字段保存；后续主执行 proceeding 建立后应以其 filingCourt 为准。' }}</span>
              </div>

              <div v-if="allowExecutionCaseNo" class="form-field">
                <label class="form-label">执行案号<span v-if="requiresExecutionAnchorFields" class="required">*</span></label>
                <input
                  v-model="stageFields.enforcementCaseNo"
                  :class="['form-input', { 'form-input--error': stepErrors.step3.executionCaseNo }]"
                  placeholder="如：(2025)沪0115执123号"
                  @input="stepErrors.step3 = { ...stepErrors.step3, executionCaseNo: undefined }"
                />
                <p v-if="stepErrors.step3.executionCaseNo" class="field-error-msg">{{ stepErrors.step3.executionCaseNo }}</p>
                <span class="field-hint">{{ requiresExecutionAnchorFields ? '终本续管案件需填写原执行案号，作为当前续管工作的唯一执行锚点。' : '本轮先作为前端兼容字段保存；后续主执行 proceeding 建立后应以其 proceedingNo 为准。' }}</span>
              </div>
            </div>

            <div class="form-grid form-grid--stage3 stage3-block">
              <div class="form-field">
                <label class="form-label">{{ isFullProcessWithEnforcementBasis ? '本金' : '标的本金' }}</label>
                <input v-model="basicForm.targetAmount" :class="['form-input', { 'form-input--error': stepErrors.step3.targetAmount }]" type="number" placeholder="0.00" min="0" />
                <p v-if="stepErrors.step3.targetAmount" class="field-error-msg">{{ stepErrors.step3.targetAmount }}</p>
                <span v-if="isFullProcessWithEnforcementBasis" class="field-hint">录入执行依据确定的本金金额，保存时会进入统一金额摘要与标的明细。</span>
              </div>

              <div class="form-field">
                <label class="form-label">执行依据确定的利息</label>
                <input v-model="basicForm.interestAmount" :class="['form-input', { 'form-input--error': stepErrors.step3.interestAmount }]" type="number" placeholder="0.00" min="0" />
                <p v-if="stepErrors.step3.interestAmount" class="field-error-msg">{{ stepErrors.step3.interestAmount }}</p>
              </div>

              <div class="form-field">
                <label class="form-label">违约金</label>
                <input v-model="basicForm.penaltyAmount" :class="['form-input', { 'form-input--error': stepErrors.step3.penaltyAmount }]" type="number" placeholder="0.00" min="0" />
                <p v-if="stepErrors.step3.penaltyAmount" class="field-error-msg">{{ stepErrors.step3.penaltyAmount }}</p>
              </div>

              <div class="form-field">
                <label class="form-label">迟延履行利息</label>
                <input v-model="basicForm.delayInterestAmount" :class="['form-input', { 'form-input--error': stepErrors.step3.delayInterestAmount }]" type="number" placeholder="0.00" min="0" />
                <p v-if="stepErrors.step3.delayInterestAmount" class="field-error-msg">{{ stepErrors.step3.delayInterestAmount }}</p>
              </div>

              <div class="form-field">
                <label class="form-label">其他费用</label>
                <input v-model="basicForm.otherFeeAmount" :class="['form-input', { 'form-input--error': stepErrors.step3.otherFeeAmount }]" type="number" placeholder="0.00" min="0" />
                <p v-if="stepErrors.step3.otherFeeAmount" class="field-error-msg">{{ stepErrors.step3.otherFeeAmount }}</p>
              </div>

              <div class="form-field">
                <label class="form-label">计算基准日</label>
                <div class="dsi-wrap" @click="onCalcDsiWrapClick">
                  <span v-if="!calcDateY && !calcDateM && !calcDateD" class="dsi-mask-placeholder">yyyy/mm/dd</span>
                  <input ref="calcDateYearRef" class="dsi-seg dsi-year" :value="calcDateY" placeholder="" maxlength="4" inputmode="numeric" @input="onCalcDateYearInput" /><span class="dsi-sep">/</span><input ref="calcDateMonthRef" class="dsi-seg dsi-month" :value="calcDateM" placeholder="" maxlength="2" inputmode="numeric" @input="onCalcDateMonthInput" @keydown="onCalcDateMonthKeydown" /><span class="dsi-sep">/</span><input ref="calcDateDayRef" class="dsi-seg dsi-day" :value="calcDateD" placeholder="" maxlength="2" inputmode="numeric" @input="onCalcDateDayInput" @keydown="onCalcDateDayKeydown" />
                  <input ref="calcDatePickerRef" type="date" class="dsi-hidden-picker" tabindex="-1" @change="onCalcDatePicked" />
                  <button type="button" class="dsi-cal-btn" title="选择日期" @click.stop="openCalcDatePicker">📅</button>
                </div>
              </div>

              <div class="form-field">
                <label class="form-label">执行总金额</label>
                <input :value="executionTotalAmount.toFixed(2)" class="form-input" type="text" readonly placeholder="自动汇总" />
                <span class="field-hint">按本金 + 利息 + 违约金 + 迟延履行利息 + 其他费用统一汇总。</span>
              </div>
            </div>

            <div class="form-grid form-grid--stage3-lawyers stage3-block">
              <div class="form-field" :class="{ 'form-field--has-error': stepErrors.step3.sourceLawyerId }">
                <label class="form-label">案源律师<span class="required">*</span></label>
                <LawyerSelector
                  v-model="basicForm.sourceLawyerId"
                  :users="users"
                  placeholder="搜索律师..."
                />
                <p v-if="stepErrors.step3.sourceLawyerId" class="field-error-msg">{{ stepErrors.step3.sourceLawyerId }}</p>
              </div>

              <div class="form-field">
                <label class="form-label">主管律师</label>
                <LawyerSelector
                  v-model="basicForm.supervisingLawyerId"
                  :users="users"
                  placeholder="搜索主管律师（选填）"
                />
              </div>

              <div class="form-field">
                <label class="form-label">主办律师</label>
                <LawyerSelector
                  v-model="basicForm.leadLawyerId"
                  :users="users"
                  placeholder="搜索律师（选填）"
                />
              </div>

              <div class="form-field form-field--full">
                <label class="form-label">协作成员</label>
                <LawyerSelector
                  v-model="basicForm.assistantLawyerIds"
                  :users="assistantLawyerOptions"
                  placeholder="搜索协作成员（可多选）"
                  multiple
                />
                <span class="field-hint">选填。这里录入的协作成员会同步进入案件成员并获得案件可见性。</span>
              </div>
            </div>

            <div v-if="!isFullProcessWithEnforcementBasis" class="form-grid form-grid--stage3 stage3-block">
              <div class="form-field form-field--full">
                <label class="form-label">案情摘要</label>
                <textarea
                  v-model="basicForm.summary"
                  class="form-input form-textarea"
                  placeholder="简要描述案件背景与核心诉求"
                  rows="3"
                />
              </div>
            </div>
          </section>
        </div>

        <!-- 步骤导航按钮 -->
        <div class="wizard-nav-row">
          <button
            v-if="currentStep > 1"
            class="btn-wizard-prev"
            type="button"
            @click="currentStep--"
          >← 上一步</button>
          <button
            v-if="currentStep < WIZARD_STEPS.length"
            class="btn-wizard-next"
            type="button"
            @click="goToStep(currentStep + 1)"
          >下一步 →</button>
        </div>
      </div>

      <BottomActionBar
        :draft-state="store.draftState"
        :last-saved-at="store.draftLastSavedAt"
        :has-validation-error="validationErrors.length > 0"
        :blocking-error-count="validationErrors.length"
        :show-config-action="true"
        @save-draft="saveDraft"
        @unlock-config="requestUnlock"
        @open-checkout="openCheckout"
      />
    </template>

    <!-- Checkout Drawer -->
    <CheckoutDrawer
      :visible="store.phase === 'CHECKOUT'"
      :summary="{
        config: store.config,
        basic: { caseName: finalCaseName, caseCategory: basicForm.caseCategory, causeOfAction: resolvedCauseText, intakeDate: basicForm.intakeDate, calculationBaseDate: basicForm.calculationBaseDate, sourceLawyerId: basicForm.sourceLawyerId, supervisingLawyerId: basicForm.supervisingLawyerId, leadLawyerId: basicForm.leadLawyerId, assistantLawyerIds: basicForm.assistantLawyerIds, targetAmount: basicForm.targetAmount, interestAmount: basicForm.interestAmount, penaltyAmount: basicForm.penaltyAmount, delayInterestAmount: basicForm.delayInterestAmount, otherFeeAmount: basicForm.otherFeeAmount, executionTotalAmount, targetAmountType: basicForm.targetAmountType },
        parties: { list: partiesList.filter(p => p.name.trim()) },
        business: { legalBasis: normalizedLegalBasis, principalTotal, executionTotalAmount, claimCount: submitClaimItems.length, stageFields },
      }"
      :validation-items="validationItems"
      :risk-hints="riskHints"
      :task-preview="taskPreview"
      :quota="{ currentUsed: 12, total: 100, willConsume: 1 }"
      :default-intent="defaultIntent"
      @submit="handleSubmit"
      @back="closeCheckout"
    />

    <!-- Milestone Overlay -->
    <MilestoneOverlay
      :visible="store.phase === 'SUCCESS'"
      :data="store.milestoneData"
      @finish="onMilestoneFinish"
      @skip="onMilestoneFinish"
    />

    <!-- Unlock Confirm Dialog -->
    <Teleport to="body">
      <div v-if="showUnlockConfirm" class="unlock-overlay" @click.self="cancelUnlock">
        <div class="unlock-dialog">
          <h3>⚠️ 确认解锁配置？</h3>
          <p>解锁后将根据清空矩阵规则对已填数据进行重置：</p>
          <ul class="clear-matrix-hint">
            <li>切换建档通道 → 全部数据清零</li>
            <li>切换阶段/事项 → 保留基础+主体，重置业务+补充</li>
            <li>切换建档深度 → 保留全部数据，需复审可见字段</li>
          </ul>
          <div class="unlock-dialog__actions">
            <button class="btn-cancel" @click="cancelUnlock">取消</button>
            <button class="btn-confirm-danger" @click="confirmUnlock">确认解锁</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.engine-page {
  --surface: var(--ops-surface, #f6f8fc);
  --surface-container-low: var(--ops-surface-container-low, #f0f3ff);
  --surface-container-lowest: var(--ops-surface-container-lowest, #ffffff);
  --surface-container-high: var(--ops-surface-container-high, #dfe8ff);
  --primary: var(--ops-primary, #3557c2);
  --primary-container: var(--ops-primary-container, #2f54eb);
  --text-primary: var(--ops-on-surface, #111c2d);
  --text-secondary: var(--ops-on-secondary-container, #586579);
  --border-default: var(--ops-ghost-border, rgba(196, 197, 217, 0.15));
  --bg-page: var(--surface);
  --bg-panel: var(--surface-container-lowest);
  --bg-soft: var(--surface-container-low);
  --brand-primary: var(--primary);
  --brand-primary-weak: var(--surface-container-high);
  min-height: 100vh;
  background: var(--bg-page, #f9f9ff);
  padding: 14px 0;
  font-family: 'Manrope', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  color: var(--text-primary, #0f172a);
  width: 100%;
}

.engine-page__header {
  margin-bottom: 14px;
}

.engine-page__back {
  background: none;
  border: none;
  color: var(--brand-primary, #3557c2);
  cursor: pointer;
  font-size: 13px;
  padding: 0;
  margin-bottom: 6px;
  display: inline-block;
}

.engine-page__back:hover {
  text-decoration: underline;
}

.engine-page__title {
  margin: 0;
  font-size: 24px;
  font-weight: 800;
  color: var(--text-primary, #0f172a);
}

.engine-page__subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--text-secondary, #475569);
}

.engine-config-shell {
  padding: 0 24px 24px;
}

/* Workspace layout */
.engine-workspace {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 0 24px 24px;
  max-width: 940px;
  margin: 0 auto;
}

/* ── 三步向导步骤条 ── */
.wizard-stepper {
  display: flex;
  align-items: center;
  padding: 20px 0 8px;
}

.wizard-stepper__item {
  display: flex;
  align-items: center;
  flex: 1;
  position: relative;
}

.wizard-stepper__circle {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 2px solid var(--border-default, #ddd);
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  font-weight: 600;
  color: var(--on-surface-variant, #888);
  cursor: default;
  flex-shrink: 0;
  transition: all 0.2s;
  z-index: 1;
}

.wizard-stepper__item--active .wizard-stepper__circle {
  border-color: var(--color-primary, #0a66ff);
  background: var(--color-primary, #0a66ff);
  color: #fff;
}

.wizard-stepper__item--done .wizard-stepper__circle {
  border-color: #137333;
  background: #137333;
  color: #fff;
  cursor: pointer;
}

.wizard-stepper__label {
  font-size: 13px;
  font-weight: 500;
  color: var(--on-surface-variant, #888);
  margin-left: 8px;
  white-space: nowrap;
}

.wizard-stepper__item--active .wizard-stepper__label {
  color: var(--color-primary, #0a66ff);
}

.wizard-stepper__item--done .wizard-stepper__label {
  color: #137333;
}

.wizard-stepper__line {
  flex: 1;
  height: 2px;
  background: var(--border-default, #ddd);
  margin: 0 8px;
}

.wizard-stepper__item--done + .wizard-stepper__item .wizard-stepper__line,
.wizard-stepper__item--done .wizard-stepper__line {
  background: #137333;
}

/* ── 向导内容区 ── */
.wizard-step-content {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.wz-scenario-panel {
  background: var(--surface-container-low, #f0f3ff);
  border-radius: 6px;
  padding: 10px 12px;
}

.wz-scenario-panel__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.wz-scenario-panel__title {
  font-size: 12px;
  font-weight: 700;
  color: var(--on-surface, #111c2d);
}

.wz-scenario-panel__hint {
  font-size: 12px;
  color: var(--on-surface-variant, #7a8499);
}

.wz-scenario-grid {
  display: flex;
  align-items: center;
  overflow-x: auto;
  scrollbar-width: thin;
  gap: 8px;
  padding: 8px 0 6px;
}

.wz-scenario-item {
  flex: 0 0 auto;
  min-width: 180px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-align: left;
  border: 1px solid rgba(196, 197, 217, 0.35);
  background: var(--surface-container-lowest, #ffffff);
  border-radius: 4px;
  padding: 0 12px;
  cursor: pointer;
}

.wz-scenario-item--active {
  background: var(--surface-container-high, #dfe8ff);
  border-color: rgba(53, 87, 194, 0.48);
  box-shadow: inset 0 0 0 1px rgba(53, 87, 194, 0.4);
}

.wz-scenario-item__title {
  font-size: 12px;
  font-weight: 700;
  color: var(--on-surface, #111c2d);
}

.wz-scenario-item__desc {
  font-size: 12px;
  color: var(--on-surface-variant, #7a8499);
  line-height: 1.5;
  margin-top: 4px;
}

.wz-reentrust-box {
  background: var(--surface-container-lowest, #ffffff);
  border-radius: 6px;
  padding: 10px;
}

.wz-section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 15px;
  font-weight: 700;
  color: var(--on-surface, #111c2d);
  padding: 2px 0 8px;
}

.wz-section-header__alert {
  font-size: 12px;
  font-weight: 600;
  color: #b42318;
}

.wz-role-note {
  font-size: 12px;
  color: var(--on-surface-variant, #5f6e86);
  margin: 0;
  padding: 0;
}

.party-card-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.party-card-list__item {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.party-card-list__add,
.party-card-list__remove {
  align-self: flex-start;
  border: 1px solid rgba(196, 197, 217, 0.35);
  border-radius: 4px;
  background: var(--surface-container-lowest, #fff);
  color: var(--primary, #0037d0);
  font-size: 12px;
  font-weight: 600;
  padding: 8px 12px;
  cursor: pointer;
}

.wz-step-actions {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: 6px;
  background: var(--surface-container-lowest, #fff);
}

.wz-step-actions__tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.party-batch-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.party-batch-row__label {
  font-size: 12px;
  color: var(--on-surface-variant, #5f6e86);
}

.party-batch-row__input {
  width: 76px;
  height: 32px;
  border: 1px solid rgba(196, 197, 217, 0.35);
  border-radius: 4px;
  padding: 0 8px;
  font-size: 13px;
  background: var(--surface-container-lowest, #fff);
}

.party-card-list__remove {
  color: #c62828;
  border-color: rgba(198, 40, 40, 0.35);
}

.party-card-list__add:hover,
.party-card-list__remove:hover {
  background: var(--surface-container-high, #dfe8ff);
}

.wz-stage-cards {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.wz-stage-card {
  background: var(--surface-container-lowest, #fff);
  border-radius: 8px;
  padding: 16px;
  box-shadow: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
}

.wz-stage-card__title {
  font-size: 13px;
  font-weight: 700;
  color: var(--on-surface, #111c2d);
  margin-bottom: 12px;
  letter-spacing: 0.05px;
}

/* ── 日期分段输入 ── */
.dsi-wrap {
  display: inline-flex;
  align-items: center;
  position: relative;
  border: 1px solid var(--outline, #ccc);
  border-radius: 6px;
  padding: 0 8px;
  width: 100%;
  height: 36px;
  background: var(--surface, #fff);
  transition: border-color .15s;
  cursor: text;
}
.dsi-wrap:focus-within { border-color: var(--primary, #1976d2); }
.dsi-seg {
  border: none; outline: none; background: transparent;
  text-align: center; font-size: 14px;
  font-family: inherit; color: inherit;
  padding: 4px 0; height: 100%; box-sizing: border-box;
}
.dsi-year { width: 48px; }
.dsi-month, .dsi-day { width: 30px; }
.dsi-sep { color: #999; font-size: 14px; user-select: none; padding: 0 1px; }
.dsi-hidden-picker {
  position: absolute; width: 0; height: 0; opacity: 0;
  pointer-events: none; overflow: hidden; border: none;
}
.dsi-cal-btn {
  border: none; background: transparent; cursor: pointer;
  font-size: 16px; padding: 0 2px 0 4px; line-height: 1;
  flex-shrink: 0;
}
.dsi-mask-placeholder {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: #6b7f9f;
  font-size: 14px;
  pointer-events: none;
}

/* ── 步骤导航按钮 ── */
.wizard-nav-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 0 4px;
}

.btn-wizard-prev,
.btn-wizard-next {
  padding: 10px 24px;
  border-radius: 6px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s;
  border: none;
}

.btn-wizard-prev {
  background: #f5f5f5;
  color: var(--on-surface, #333);
  margin-right: auto;
}

.btn-wizard-prev:hover {
  background: #e8e8e8;
}

.btn-wizard-next {
  background: linear-gradient(135deg, var(--primary, #0037d0) 0%, var(--primary-container, #1b4dff) 100%);
  color: #fff;
  margin-left: auto;
}

.btn-wizard-next:hover {
  filter: brightness(0.96);
}

/* Form fields */
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 20px;
}

.form-grid--stage3 {
  gap: 16px 20px;
}

.form-grid--stage3-basic {
  grid-template-columns: minmax(180px, 0.75fr) minmax(0, 1.25fr);
}

.stage3-block + .stage3-block {
  margin-top: 12px;
}

.form-grid--stage3-lawyers {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px 20px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-field--full {
  grid-column: 1 / -1;
}

.form-field--cause {
  min-width: 0;
}

.form-label {
  font-size: 12px;
  font-weight: 700;
  color: #24324d;
}

.required {
  color: #ef4444;
}

.form-input {
  padding: 8px 10px;
  border: 1px solid rgba(134, 154, 189, 0.55);
  border-radius: 4px;
  background: var(--bg-panel, #ffffff);
  color: var(--text-primary, #0f172a);
  font-size: 14px;
  font-family: inherit;
  transition: border-color 0.15s, background-color 0.15s;
  outline: none;
}

.form-input::placeholder {
  color: #6b7f9f;
}

.form-input:hover {
  border-color: rgba(90, 125, 181, 0.72);
}

.form-input:focus {
  border-color: var(--primary, #3557c2);
  border-width: 2px;
  background: #ffffff;
  box-shadow: none;
}

.form-input--readonly {
  display: flex;
  align-items: center;
  min-height: 38px;
  background: #f6f8fc;
  color: #24324d;
}

.form-input--error {
  border-color: #d32f2f !important;
  background-color: #fff5f5;
}

.dsi-wrap--error {
  border-color: #d32f2f !important;
  background-color: #fff5f5;
}

.field-error-msg {
  margin: 3px 0 0;
  font-size: 11px;
  color: #d32f2f;
  line-height: 1.4;
}

.form-select {
  appearance: auto;
  cursor: pointer;
}

.cause-combobox {
  position: relative;
}

.cause-combobox__input {
  width: 100%;
}

.cause-combobox--error .cause-combobox__input {
  border-color: #d32f2f !important;
  background-color: #fff5f5;
}

.cause-combobox__dropdown {
  position: absolute;
  z-index: 20;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  max-height: 220px;
  overflow-y: auto;
  background: #fff;
  border: 1px solid rgba(90, 125, 181, 0.35);
  border-radius: 6px;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
}

.cause-combobox__option {
  width: 100%;
  text-align: left;
  border: none;
  background: transparent;
  padding: 8px 10px;
  font-size: 13px;
  color: var(--text-primary, #0f172a);
  cursor: pointer;
}

.cause-combobox__option:hover,
.cause-combobox__option--active {
  background: rgba(0, 55, 208, 0.08);
}

.cause-combobox__option--selected {
  font-weight: 700;
}

.cause-combobox__empty {
  padding: 10px;
  font-size: 12px;
  color: var(--text-secondary, #6b7280);
}

.form-textarea {
  resize: vertical;
  min-height: 82px;
}

.field-hint {
  font-size: 11px;
  color: var(--text-secondary, #586579);
}

.wz-stage-subtitle {
  margin-top: 14px;
  font-size: 12px;
  font-weight: 700;
  color: #3557c2;
}

.case-no-field {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.case-no-switch {
  display: inline-flex;
  width: fit-content;
  gap: 4px;
  padding: 4px;
  border-radius: 6px;
  background: var(--surface-container-low, #f0f3ff);
}

.case-no-switch__btn {
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--text-secondary, #586579);
  font-size: 12px;
  font-weight: 700;
  padding: 6px 12px;
  cursor: pointer;
}

.case-no-switch__btn--active {
  background: var(--surface-container-lowest, #ffffff);
  color: var(--primary, #0037d0);
  box-shadow: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
}

.case-no-preview {
  min-height: 36px;
  display: flex;
  align-items: center;
  padding: 0 12px;
  border-radius: 4px;
  background: var(--surface-container-low, #f0f3ff);
  color: var(--text-secondary, #586579);
  font-size: 13px;
}

.case-name-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.case-name-reset {
  border: none;
  background: none;
  color: var(--primary, #0037d0);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  padding: 0;
}

.form-textarea--sm {
  min-height: 46px;
}

/* Amount with type */
.amount-with-type {
  display: flex;
  gap: 8px;
}

.amount-input {
  flex: 1;
}

.type-select {
  width: 110px;
  flex-shrink: 0;
}

/* Mode hint */
.mode-hint {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  padding: 10px 16px;
  background: var(--surface-container-high, #dfe8ff);
  border-radius: 6px;
  font-size: 12px;
  color: var(--text-secondary, #586579);
}

.mode-hint__icon {
  font-size: 16px;
}

/* Auto case name banner */
.auto-name-banner {
  background: var(--surface-container-low, #f0f3ff);
  border-radius: 6px;
  padding: 10px 12px;
  margin-bottom: 12px;
}

.auto-name-banner__label {
  display: block;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary, #475569);
  margin-bottom: 4px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.auto-name-banner__value {
  font-size: 16px;
  font-weight: 700;
  color: var(--primary, #0037d0);
  line-height: 1.4;
}

.auto-name-banner__value--placeholder {
  color: var(--text-secondary, #94a3b8);
  font-weight: 500;
  font-size: 13px;
}

/* Parties */
.btn-import {
  background: var(--surface-container-lowest, #ffffff);
  border: 1px solid var(--border-default, rgba(196, 197, 217, 0.15));
  border-radius: 4px;
  padding: 6px 14px;
  font-size: 12px;
  font-weight: 600;
  color: var(--primary, #0037d0);
  cursor: pointer;
  transition: all 0.15s;
}

.btn-import:hover {
  background: var(--surface-container-high, #dfe8ff);
}

.party-role-select {
  border: none;
  background: transparent;
  font-size: 13px;
  font-weight: 700;
  color: var(--primary, #0037d0);
  cursor: pointer;
  appearance: auto;
  padding: 0;
}

/* Party cards */
.party-card-engine {
  position: relative;
  border: 1px solid var(--border-default, #e2e8f0);
  border-radius: 6px;
  padding: 10px;
  margin-bottom: 8px;
  background: var(--bg-panel, #ffffff);
}

.party-card-engine--principal {
  border-color: rgba(10, 102, 255, 0.35);
  background: linear-gradient(180deg, rgba(10, 102, 255, 0.08) 0%, rgba(255, 255, 255, 0.98) 48%);
  box-shadow: 0 0 24px rgba(17, 28, 45, 0.04);
}

.party-card-engine--principal::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
  background: linear-gradient(180deg, #0a66ff 0%, #39a7ff 100%);
  border-radius: 6px 0 0 6px;
}

.party-card-engine__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.party-card-engine__actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.party-match-hint {
  margin-top: 8px;
  padding: 8px 12px;
  background: rgba(16, 185, 129, 0.08);
  border: 1px solid rgba(16, 185, 129, 0.2);
  border-radius: 8px;
  font-size: 12px;
  color: #065f46;
  cursor: pointer;
}

.btn-remove {
  background: none;
  border: none;
  color: #ef4444;
  font-size: 12px;
  cursor: pointer;
}

.btn-add-party {
  width: 100%;
  padding: 12px;
  border: 2px dashed var(--border-default, #e2e8f0);
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary, #475569);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s;
}

.btn-add-party:hover {
  border-color: rgba(0, 55, 208, 0.35);
  color: var(--primary, #0037d0);
}

.parties-add-row {
  display: flex;
  gap: 8px;
  margin-top: 2px;
  flex-wrap: wrap;
}

.parties-add-row .btn-add-party {
  flex: 1;
  min-width: 120px;
}

/* Sub-sections */
.sub-section {
  margin-bottom: 14px;
}

.sub-section__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.sub-section__title {
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 700;
  color: var(--text-primary, #0f172a);
  padding-bottom: 0;
  display: inline-block;
}

.sub-section__header .sub-section__title {
  margin-bottom: 0;
}

.sub-section__hint {
  font-size: 12px;
  color: var(--text-secondary, #94a3b8);
  margin: -6px 0 14px;
}

/* Principal badge */
.principal-badge {
  background: linear-gradient(135deg, #0037d0 0%, #1b4dff 100%);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  padding: 4px 12px;
  border-radius: 4px;
  white-space: nowrap;
}

/* Claim item cards */
.claim-item-card {
  border: 1px solid var(--border-default, #e2e8f0);
  border-radius: 6px;
  padding: 14px;
  margin-bottom: 10px;
  background: var(--bg-panel, #ffffff);
}

.claim-item-card__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.claim-category-select {
  max-width: 220px;
  font-weight: 600;
}

/* Clue item cards */
.clue-item-card {
  border: 1px solid var(--border-default, #e2e8f0);
  border-radius: 6px;
  padding: 14px;
  margin-bottom: 10px;
  background: var(--bg-panel, #ffffff);
}

.clue-item-card__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

/* Asset item cards */
.asset-item-card {
  border: 1px solid var(--border-default, #e2e8f0);
  border-radius: 6px;
  padding: 14px;
  margin-bottom: 10px;
  background: var(--bg-panel, #ffffff);
}

.asset-item-card__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

/* Material item cards */
.material-item-card {
  border: 1px solid var(--border-default, #e2e8f0);
  border-radius: 6px;
  padding: 14px;
  margin-bottom: 10px;
  background: var(--bg-panel, #ffffff);
}

.material-item-card__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

/* Item pack badges (single-matter) */
.item-pack-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}

.item-pack-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 4px 12px;
  border-radius: 4px;
}

.item-pack-badge--main {
  background: linear-gradient(135deg, #0037d0 0%, #1b4dff 100%);
  color: #fff;
}

.item-pack-badge--sub {
  background: var(--surface-container-high, #dfe8ff);
  color: var(--primary, #0037d0);
}

.item-pack-badge--rule {
  background: rgba(16, 185, 129, 0.1);
  color: #065f46;
  border: 1px solid rgba(16, 185, 129, 0.2);
}

/* Unlock dialog */
.unlock-overlay {
  position: fixed;
  inset: 0;
  z-index: 3000;
  background: rgba(15, 23, 42, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
}

.unlock-dialog {
  background: var(--bg-panel, #ffffff);
  border-radius: 6px;
  padding: 28px 32px;
  max-width: 440px;
  box-shadow: 0 0 24px rgba(17, 28, 45, 0.04);
}

.unlock-dialog h3 {
  margin: 0 0 8px;
  font-size: 18px;
}

.unlock-dialog p {
  font-size: 13px;
  color: var(--text-secondary, #475569);
  margin: 0 0 12px;
  line-height: 1.6;
}

.clear-matrix-hint {
  margin: 0 0 20px;
  padding-left: 18px;
  font-size: 12px;
  color: var(--text-secondary, #64748b);
  line-height: 2;
}

.clear-matrix-hint li {
  border-bottom: 1px solid rgba(196, 197, 217, 0.15);
  padding-bottom: 2px;
}

.unlock-dialog__actions {
  display: flex;
  gap: 10px;
  justify-content: center;
}

.btn-cancel {
  padding: 10px 24px;
  border: 1px solid var(--border-default, #e2e8f0);
  border-radius: 4px;
  background: transparent;
  color: var(--text-primary, #0f172a);
  font-size: 13px;
  cursor: pointer;
}

.btn-confirm-danger {
  padding: 10px 24px;
  border: none;
  border-radius: 4px;
  background: #ef4444;
  color: #fff;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

@media (max-width: 768px) {
  .engine-page {
    padding: 10px;
  }

  .engine-workspace {
    flex-direction: column;
  }

  .form-grid {
    grid-template-columns: 1fr;
  }

  .form-grid--stage3-basic {
    grid-template-columns: 1fr;
  }

  .form-grid--stage3-lawyers {
    grid-template-columns: 1fr;
  }

  .wz-scenario-grid {
    flex-wrap: nowrap;
  }

  .wz-scenario-panel__head,
  .wz-step-actions__tools {
    flex-direction: column;
    align-items: flex-start;
  }

  .wz-stage-card {
    padding: 12px;
  }

  .parties-add-row {
    flex-direction: column;
  }
}
</style>
