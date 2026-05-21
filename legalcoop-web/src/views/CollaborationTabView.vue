<script setup lang="ts">
import { ref, computed, reactive, onMounted, watch } from 'vue'
import { useAuthStore } from '../stores/auth'
import { extractApiError } from '../composables/useApiError'
import apiClient from '../api/client'
import ExternalAssignmentDeck from '../components/case/ExternalAssignmentDeck.vue'
import '../styles/workbench-ledger.css'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'

const props = defineProps<{ caseId: string }>()
const auth = useAuthStore()
const role = computed(() => auth.roleCode || 'paralegal')
const canCreateJudge = computed(() => ['assistant_lawyer','senior_lawyer','team_lead','team_admin','TEAM_LEAD','TEAM_ADMIN'].includes(role.value))

// ── Category config ──
const categories = [
  { key: 'JUDGE', icon: '🏛', label: '法官对接' },
  { key: 'AGENCY', icon: '🏢', label: '协助单位' },
  { key: 'PARTY', icon: '🤝', label: '当事人' },
  { key: 'SETTLEMENT', icon: '🤝', label: '和解谈判' },
] as const

const settlementOutcomes = [
  { value: 'PROPOSED', label: '已提出方案' },
  { value: 'COUNTER', label: '对方还价' },
  { value: 'AGREED', label: '双方达成一致' },
  { value: 'REJECTED', label: '和解破裂' },
  { value: 'EXECUTING', label: '履行中' },
  { value: 'FULFILLED', label: '已全部履行' },
  { value: 'BREACHED', label: '违约/逾期' },
]
const settlementOutcomeMap = Object.fromEntries(settlementOutcomes.map(s => [s.value, s]))

const judgeTypes = [
  { value: 'INTERVIEW', label: '约谈' }, { value: 'PHONE', label: '电话' },
  { value: 'ONSITE', label: '现场' }, { value: 'WRITTEN', label: '书面' },
  { value: 'ONLINE', label: '线上' },
]
const agencyTypes = [
  { value: 'BANK', label: '银行' }, { value: 'PROPERTY_REG', label: '不动产登记' },
  { value: 'VEHICLE_REG', label: '车管所' }, { value: 'BUSINESS_REG', label: '工商局' },
  { value: 'POLICE', label: '公安' }, { value: 'APPRAISER', label: '评估机构' },
  { value: 'AUCTION', label: '拍卖机构' }, { value: 'OTHER', label: '其他' },
]
const actionTypes = [
  { value: 'QUERY', label: '查询' }, { value: 'FREEZE', label: '冻结' },
  { value: 'UNFREEZE', label: '解冻' }, { value: 'SEAL', label: '查封' },
  { value: 'UNSEAL', label: '解封' }, { value: 'TRANSFER', label: '过户' },
  { value: 'ASSIST', label: '协查' }, { value: 'APPRAISE', label: '评估' },
  { value: 'AUCTION_EXEC', label: '拍卖' }, { value: 'OTHER', label: '其他' },
]
const partyRoles = [
  { value: 'APPLICANT', label: '申请人' }, { value: 'RESPONDENT', label: '被执行人' },
  { value: 'AGENT', label: '代理人' }, { value: 'GUARANTOR', label: '担保人' },
  { value: 'THIRD_PARTY', label: '第三人' }, { value: 'OTHER', label: '其他' },
]
const partyMethods = [
  { value: 'VISIT', label: '来访接待' }, { value: 'PHONE', label: '电话' },
  { value: 'WECHAT', label: '微信' }, { value: 'EMAIL', label: '邮件' },
  { value: 'VIDEO', label: '视频' },
]
const resultStatuses = [
  { value: 'COMPLETED', label: '已完成', color: '#34c759' },
  { value: 'FOLLOW_UP', label: '需跟进', color: '#ff9500' },
  { value: 'IN_PROGRESS', label: '办理中', color: '#007aff' },
  { value: 'REJECTED', label: '被退回', color: '#ff3b30' },
  { value: 'PENDING', label: '待确认', color: '#8e8e93' },
]
const resultStatusMap = Object.fromEntries(resultStatuses.map(s => [s.value, s]))
const catMap = Object.fromEntries(categories.map(c => [c.key, c]))

// ── State ──
interface CollabItem {
  collabId: string; category: string; type: string; title: string;
  contactName: string | null; contactOrg: string | null; contactPhone: string | null;
  occurredAt: string; content: string;
  resultStatus: string; resultNote: string | null;
  nextDate: string | null; relatedClueId: string | null;
  detailJson: Record<string, unknown>; createdBy: string; createdAt: string;
  updatedAt?: string | null;
  judgeId?: string | null; courtId?: string | null;
  relatedDocumentIds?: string[]; relatedFundIds?: string[]; relatedEvidenceIds?: string[];
  clientVisible?: boolean; clientSummary?: string | null;
  attachmentIds?: string[];
}

// Cross-module resource types
interface ResourceItem { id: string; title: string; type?: string; status?: string; amount?: number }


interface JudgeEntry {
  judgeId: string; name: string; courtId: string | null; courtName: string | null;
  division: string | null; title: string | null; phone: string | null;
  tags: string[]; note: string | null;
}

interface CourtEntry {
  courtId: string; name: string; level: string | null;
  province: string | null; city: string | null;
}

const items = ref<CollabItem[]>([])
const loading = ref(false)
const error = ref('')
const activeTab = ref('ALL')
const selectedItem = ref<CollabItem | null>(null)
const showCreate = ref(false)
const creating = ref(false)
const editingItem = ref<CollabItem | null>(null)
const deleting = ref(false)
const deleteConfirmId = ref<string | null>(null)
const sortField = ref<'occurredAt' | 'createdAt'>('occurredAt')
const sortOrder = ref<'desc' | 'asc'>('desc')
const filterStatus = ref<string>('')

// ── Judge directory state ──
const judgeSuggestions = ref<JudgeEntry[]>([])
const courtSuggestions = ref<CourtEntry[]>([])
const showJudgeMatch = ref(false)
const judgeMatchCandidates = ref<JudgeEntry[]>([])
const pendingJudgeAction = ref<{ name: string; courtName: string } | null>(null)
const selectedJudgeId = ref<string | null>(null)
const selectedCourtId = ref<string | null>(null)

// ── Cross-module resource state ──
const showResourcePicker = ref(false)
const availableClues = ref<ResourceItem[]>([])
const availableDocs = ref<ResourceItem[]>([])
const availableFunds = ref<ResourceItem[]>([])
const availableEvidences = ref<ResourceItem[]>([])
const pickedDocIds = ref<string[]>([])
const pickedFundIds = ref<string[]>([])
const pickedEvidenceIds = ref<string[]>([])
const resourcesLoading = ref(false)

// ── Attachment state ──
interface AttachmentFile { fileId: string; fileName: string; fileSize: number; contentType: string; status?: string }
const pendingAttachments = ref<File[]>([])
const uploadedAttachments = ref<AttachmentFile[]>([])
const attachmentUploading = ref(false)
const attachmentError = ref('')
// For detail panel: resolved file metadata for the selected item
const detailAttachments = ref<AttachmentFile[]>([])

// ── P0-D: Profile state ──
const showProfile = ref(false)
const profileType = ref<'judge' | 'court' | 'party'>('judge')
const profileData = ref<Record<string, any> | null>(null)
const profileLoading = ref(false)

// ── P1-C: Deadline suggestions state ──
import type { DeadlineSuggestion } from '../types/stageGuidance'
const showDeadlineSuggestions = ref(false)
const deadlineSuggestions = ref<DeadlineSuggestion[]>([])
const deadlineCreatingId = ref('')

// ── P1-A: Execution Measures state ──
interface MeasureItem {
  measureId: string; caseId: string; measureType: string; targetDescription: string | null
  relatedClueId: string | null; relatedCollabId: string | null; status: string
  rulingNo: string | null; appliedAt: string | null; approvedAt: string | null
  executedAt: string | null; effectiveUntil: string | null; disposedAt: string | null
  amountInvolved: number | null; resultNote: string | null; detailJson: Record<string,any>
  createdBy: string; updatedBy: string; createdAt: string; updatedAt: string
  allowedTransitions?: string[]
  amountApplied: number | null; amountActual: number | null; amountRecovered: number | null
  legalDeadlineDays: number | null; autoEffectiveUntil: string | null; renewalCount: number
  parentMeasureId: string | null; attachmentIds: string[]
  legalDeadlineConfig?: { maxDays: number | null; renewalMaxDays: number | null; renewalMaxCount: number; label: string } | null
  childrenCount?: number
  children?: { measureId: string; measureType: string; targetDescription: string | null; status: string; amountApplied: number | null; createdAt: string }[]
}
const measureTypes = [
  { value: 'FREEZE_BANK', label: '冻结银行账户', icon: '🏦' },
  { value: 'FREEZE_PROPERTY', label: '冻结不动产', icon: '🏠' },
  { value: 'SEIZURE', label: '查封', icon: '🔒' },
  { value: 'DETENTION', label: '拘留', icon: '⛓' },
  { value: 'RESTRICT_EXIT', label: '限制出境', icon: '✈️' },
  { value: 'RESTRICT_SPEND', label: '限制高消费', icon: '🚫' },
  { value: 'GARNISHMENT', label: '扣划', icon: '💸' },
  { value: 'AUCTION', label: '拍卖', icon: '🔨' },
  { value: 'SEARCH', label: '搜查', icon: '🔍' },
  { value: 'CREDIT_PUNISHMENT', label: '纳入失信', icon: '📋' },
  { value: 'OTHER', label: '其他', icon: '📝' },
]
const measureStatusLabels: Record<string, { label: string; color: string }> = {
  DRAFTED: { label: '草稿', color: '#8e8e93' },
  APPLIED: { label: '已申请', color: '#007aff' },
  APPROVED: { label: '已批准', color: '#5856d6' },
  EXECUTED: { label: '已执行', color: '#ff9500' },
  EFFECTIVE: { label: '生效中', color: '#34c759' },
  EXPIRED: { label: '已到期', color: '#ff3b30' },
  DISPOSED: { label: '已解除', color: '#8e8e93' },
  FAILED: { label: '失败', color: '#ff3b30' },
  REJECTED: { label: '已驳回', color: '#af52de' },
  SUSPENDED: { label: '已中止', color: '#ff9500' },
  RENEWAL_APPLIED: { label: '续期申请中', color: '#007aff' },
}
const LEGAL_DEADLINE_MAP: Record<string, { maxDays: number | null; renewalMaxDays: number | null; renewalMaxCount: number; label: string }> = {
  FREEZE_BANK:       { maxDays: 365,  renewalMaxDays: 365,  renewalMaxCount: 1, label: '银行冻结' },
  FREEZE_PROPERTY:   { maxDays: 1095, renewalMaxDays: 730,  renewalMaxCount: 1, label: '不动产冻结' },
  SEIZURE:           { maxDays: 1095, renewalMaxDays: 730,  renewalMaxCount: 1, label: '查封' },
  DETENTION:         { maxDays: 15,   renewalMaxDays: null, renewalMaxCount: 0, label: '拘留' },
  RESTRICT_EXIT:     { maxDays: 365,  renewalMaxDays: null, renewalMaxCount: 0, label: '限制出境' },
  RESTRICT_SPEND:    { maxDays: null,  renewalMaxDays: null, renewalMaxCount: 0, label: '限制高消费' },
  GARNISHMENT:       { maxDays: null,  renewalMaxDays: null, renewalMaxCount: 0, label: '扣划' },
  AUCTION:           { maxDays: null,  renewalMaxDays: null, renewalMaxCount: 0, label: '拍卖' },
  SEARCH:            { maxDays: null,  renewalMaxDays: null, renewalMaxCount: 0, label: '搜查' },
  CREDIT_PUNISHMENT: { maxDays: null,  renewalMaxDays: null, renewalMaxCount: 0, label: '纳入失信' },
  OTHER:             { maxDays: null,  renewalMaxDays: null, renewalMaxCount: 0, label: '其他' },
}
const measures = ref<MeasureItem[]>([])
const measuresTotal = ref(0)
const measuresLoading = ref(false)
const measuresPage = ref(1)
const showMeasureForm = ref(false)
const editingMeasure = ref<MeasureItem | null>(null)
const selectedMeasure = ref<MeasureItem | null>(null)
const measCreating = ref(false)
const measForm = reactive({
  measureType: 'FREEZE_BANK', targetDescription: '', rulingNo: '',
  appliedAt: '', effectiveUntil: '', amountInvolved: '',
  resultNote: '', relatedCollabId: '',
  amountApplied: '', amountActual: '', amountRecovered: '',
  parentMeasureId: '',
})
// Phase 3.2: Agency linkage
const agencyCollabs = ref<{ collabId: string; contactOrg: string; contactName: string; title: string }[]>([])
async function fetchAgencyCollabs() {
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/cases/${props.caseId}/collaborations?category=AGENCY`)
    agencyCollabs.value = (res.data?.data || []).map((c: any) => ({ collabId: c.collabId, contactOrg: c.contactOrg || '', contactName: c.contactName || '', title: c.title || '' }))
  } catch { agencyCollabs.value = [] }
}
// Phase 2: Transition modal state
const showTransitionModal = ref(false)
const transitionTarget = ref<{ measureId: string; newStatus: string; currentStatus: string; measureType: string } | null>(null)
const transitionReason = ref('')
const transitionRenewalDays = ref<number | ''>('')
const transitionSubmitting = ref(false)

async function fetchMeasures() {
  measuresLoading.value = true
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/cases/${props.caseId}/execution-measures?page=${measuresPage.value}&pageSize=50`)
    const d = res.data?.data || {}
    measures.value = d.items || []
    measuresTotal.value = d.total || 0
  } catch { measures.value = [] }
  finally { measuresLoading.value = false }
}
async function handleCreateMeasure() {
  measCreating.value = true
  try {
    const apiClient = (await import('../api/client')).default
    const payload: any = { measureType: measForm.measureType, targetDescription: measForm.targetDescription || undefined, rulingNo: measForm.rulingNo || undefined, resultNote: measForm.resultNote || undefined }
    if (measForm.appliedAt) payload.appliedAt = measForm.appliedAt
    if (measForm.effectiveUntil) payload.effectiveUntil = measForm.effectiveUntil
    if (measForm.amountInvolved) payload.amountInvolved = parseFloat(measForm.amountInvolved)
    if (measForm.relatedCollabId) payload.relatedCollabId = measForm.relatedCollabId
    if (measForm.amountApplied) payload.amountApplied = parseFloat(measForm.amountApplied)
    if (measForm.amountActual) payload.amountActual = parseFloat(measForm.amountActual)
    if (measForm.amountRecovered) payload.amountRecovered = parseFloat(measForm.amountRecovered)
    if (measForm.parentMeasureId) payload.parentMeasureId = measForm.parentMeasureId
    if (editingMeasure.value) {
      await apiClient.patch(`/api/tenant/cases/${props.caseId}/execution-measures/${editingMeasure.value.measureId}`, payload)
    } else {
      await apiClient.post(`/api/tenant/cases/${props.caseId}/execution-measures`, payload)
    }
    showMeasureForm.value = false; editingMeasure.value = null
    resetMeasForm()
    await fetchMeasures()
    await fetchMeasSummary()
  } catch (e: any) { error.value = extractApiError(e).message }
  finally { measCreating.value = false }
}
const REASON_REQUIRED_TRANSITIONS = ['REJECTED', 'SUSPENDED', 'RENEWAL_APPLIED']
const RENEWAL_CONFIRM_TRANSITIONS = new Set(['RENEWAL_APPLIED'])
function requestTransition(measureId: string, newStatus: string) {
  const m = selectedMeasure.value || measures.value.find(x => x.measureId === measureId)
  if (REASON_REQUIRED_TRANSITIONS.includes(newStatus) || (newStatus === 'EFFECTIVE' && m?.status === 'RENEWAL_APPLIED')) {
    transitionTarget.value = { measureId, newStatus, currentStatus: m?.status || '', measureType: m?.measureType || '' }
    transitionReason.value = ''
    const dlCfg = LEGAL_DEADLINE_MAP[m?.measureType || '']
    transitionRenewalDays.value = (newStatus === 'EFFECTIVE' && m?.status === 'RENEWAL_APPLIED') ? (dlCfg?.renewalMaxDays || dlCfg?.maxDays || 365) : ''
    showTransitionModal.value = true
    return
  }
  doTransition(measureId, newStatus)
}
async function doTransition(measureId: string, newStatus: string, reason?: string, renewalDays?: number) {
  try {
    const apiClient = (await import('../api/client')).default
    const body: any = { status: newStatus }
    if (reason) body.reason = reason
    if (renewalDays) body.renewalDays = renewalDays
    await apiClient.post(`/api/tenant/cases/${props.caseId}/execution-measures/${measureId}/transition`, body)
    await fetchMeasures()
    await fetchMeasSummary()
    if (selectedMeasure.value?.measureId === measureId) {
      const res = await apiClient.get(`/api/tenant/cases/${props.caseId}/execution-measures/${measureId}`)
      selectedMeasure.value = res.data?.data || null
    }
  } catch (e: any) { error.value = extractApiError(e).message }
}
async function confirmTransition() {
  if (!transitionTarget.value) return
  transitionSubmitting.value = true
  try {
    await doTransition(transitionTarget.value.measureId, transitionTarget.value.newStatus, transitionReason.value || undefined, transitionRenewalDays.value ? Number(transitionRenewalDays.value) : undefined)
    showTransitionModal.value = false
    transitionTarget.value = null
  } finally { transitionSubmitting.value = false }
}
function cancelTransition() { showTransitionModal.value = false; transitionTarget.value = null }
async function handleDeleteMeasure(measureId: string) {
  if (!confirm('确认删除此执行措施？')) return
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.delete(`/api/tenant/cases/${props.caseId}/execution-measures/${measureId}`)
    if (selectedMeasure.value?.measureId === measureId) selectedMeasure.value = null
    await fetchMeasures()
  } catch (e: any) { error.value = extractApiError(e).message }
}
function startEditMeasure(m: MeasureItem) {
  editingMeasure.value = m; showMeasureForm.value = true
  measForm.measureType = m.measureType; measForm.targetDescription = m.targetDescription || ''
  measForm.rulingNo = m.rulingNo || ''; measForm.appliedAt = m.appliedAt?.substring(0,10) || ''
  measForm.effectiveUntil = m.effectiveUntil?.substring(0,10) || ''
  measForm.amountInvolved = m.amountInvolved ? String(m.amountInvolved) : ''
  measForm.resultNote = m.resultNote || ''; measForm.relatedCollabId = m.relatedCollabId || ''
  measForm.amountApplied = m.amountApplied ? String(m.amountApplied) : ''
  measForm.amountActual = m.amountActual ? String(m.amountActual) : ''
  measForm.amountRecovered = m.amountRecovered ? String(m.amountRecovered) : ''
  measForm.parentMeasureId = m.parentMeasureId || ''
}
function resetMeasForm() {
  measForm.measureType = 'FREEZE_BANK'; measForm.targetDescription = ''; measForm.rulingNo = ''
  measForm.appliedAt = ''; measForm.effectiveUntil = ''; measForm.amountInvolved = ''
  measForm.resultNote = ''; measForm.relatedCollabId = ''
  measForm.amountApplied = ''; measForm.amountActual = ''; measForm.amountRecovered = ''
  measForm.parentMeasureId = ''
}
async function selectMeasure(m: MeasureItem) {
  selectedMeasure.value = m
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/cases/${props.caseId}/execution-measures/${m.measureId}`)
    if (res.data?.data) selectedMeasure.value = res.data.data
  } catch { /* keep list item */ }
}
const FLOW_ORDER = ['DRAFTED','APPLIED','APPROVED','EXECUTED','EFFECTIVE']
function flowReached(current: string, step: string): boolean {
  const ci = FLOW_ORDER.indexOf(current); const si = FLOW_ORDER.indexOf(step)
  if (ci < 0) return false // terminal states like EXPIRED/DISPOSED/FAILED
  return si <= ci
}
function isExpiringSoon(dateStr: string): boolean {
  const d = new Date(dateStr); const now = new Date()
  const diffDays = (d.getTime() - now.getTime()) / (1000*60*60*24)
  return diffDays >= 0 && diffDays <= 7
}
function expiryUrgency(dateStr: string | null): { level: string; color: string; label: string } {
  if (!dateStr) return { level: 'NONE', color: '#8e8e93', label: '' }
  const d = new Date(dateStr); const now = new Date()
  const diffDays = (d.getTime() - now.getTime()) / (1000*60*60*24)
  if (diffDays < 0) return { level: 'OVERDUE', color: '#ff3b30', label: '已过期' }
  if (diffDays <= 3) return { level: 'CRITICAL', color: '#ff3b30', label: `剩${Math.ceil(diffDays)}天` }
  if (diffDays <= 7) return { level: 'HIGH', color: '#ff9500', label: `剩${Math.ceil(diffDays)}天` }
  if (diffDays <= 30) return { level: 'MEDIUM', color: '#ffcc00', label: `剩${Math.ceil(diffDays)}天` }
  return { level: 'LOW', color: '#34c759', label: `剩${Math.ceil(diffDays)}天` }
}
function computedDeadlineHint(): string {
  const cfg = LEGAL_DEADLINE_MAP[measForm.measureType]
  if (!cfg?.maxDays) return ''
  return `法定期限 ${cfg.maxDays} 天` + (cfg.renewalMaxCount > 0 ? `，可续期 ${cfg.renewalMaxCount} 次（每次 ${cfg.renewalMaxDays} 天）` : '，不可续期')
}
const measSummary = ref<{ totalCount: number; expiringCount: number; totalApplied: number; totalActual: number; totalRecovered: number } | null>(null)
async function fetchMeasSummary() {
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/cases/${props.caseId}/execution-measures-summary`)
    measSummary.value = res.data?.data || null
  } catch { /* ignore */ }
}

// ── P1-B: Follow-up chain ──
interface FollowUpItem {
  followUpId: string; parentCollabId: string; caseId: string
  actionRequired: string; dueDate: string | null; assignedTo: string | null
  assignedToName: string | null; status: string; priority: string
  completedAt: string | null; resultNote: string | null; resultCollabId: string | null
  createdBy: string; createdAt: string; updatedAt: string
}
const followUps = ref<FollowUpItem[]>([])
const followUpsLoading = ref(false)
const showFollowUpForm = ref(false)
const fuCreating = ref(false)
const fuForm = reactive({ actionRequired: '', dueDate: '', assignedTo: '', assignedToName: '', priority: 'NORMAL' as string })

const priorityLabels: Record<string, { label: string; icon: string; color: string }> = {
  URGENT: { label: '紧急', icon: '🔴', color: '#ff3b30' },
  HIGH: { label: '高', icon: '🟠', color: '#ff9500' },
  NORMAL: { label: '普通', icon: '🔵', color: '#007aff' },
  LOW: { label: '低', icon: '⚪', color: '#8e8e93' },
}
const fuStatusLabels: Record<string, { label: string; color: string; icon: string }> = {
  PENDING: { label: '待处理', color: '#007aff', icon: '⏳' },
  DONE: { label: '已完成', color: '#34c759', icon: '✅' },
  OVERDUE: { label: '已超期', color: '#ff3b30', icon: '⚠️' },
  CANCELLED: { label: '已取消', color: '#8e8e93', icon: '🚫' },
}

async function fetchFollowUps(collabId: string) {
  followUpsLoading.value = true
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/cases/${props.caseId}/collaborations/${collabId}/follow-ups`)
    followUps.value = res.data?.data?.items || []
  } catch { followUps.value = [] } finally { followUpsLoading.value = false }
}

async function handleCreateFollowUp() {
  if (!selectedItem.value || !fuForm.actionRequired) return
  fuCreating.value = true
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.post(`/api/tenant/cases/${props.caseId}/collaborations/${selectedItem.value.collabId}/follow-ups`, {
      actionRequired: fuForm.actionRequired, dueDate: fuForm.dueDate || null,
      assignedTo: fuForm.assignedTo || null, assignedToName: fuForm.assignedToName || null,
      priority: fuForm.priority
    })
    showFollowUpForm.value = false
    fuForm.actionRequired = ''; fuForm.dueDate = ''; fuForm.assignedTo = ''; fuForm.assignedToName = ''; fuForm.priority = 'NORMAL'
    await fetchFollowUps(selectedItem.value.collabId)
  } catch { } finally { fuCreating.value = false }
}

async function handleCompleteFollowUp(fu: FollowUpItem) {
  if (!selectedItem.value) return
  const note = prompt('完成备注（可选）：')
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.patch(`/api/tenant/cases/${props.caseId}/collaborations/${selectedItem.value.collabId}/follow-ups/${fu.followUpId}`, {
      status: 'DONE', resultNote: note || undefined
    })
    await fetchFollowUps(selectedItem.value.collabId)
  } catch { }
}

async function handleCancelFollowUp(fu: FollowUpItem) {
  if (!selectedItem.value || !confirm('确认取消此跟进？')) return
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.patch(`/api/tenant/cases/${props.caseId}/collaborations/${selectedItem.value.collabId}/follow-ups/${fu.followUpId}`, {
      status: 'CANCELLED'
    })
    await fetchFollowUps(selectedItem.value.collabId)
  } catch { }
}

let judgeSearchTimer: ReturnType<typeof setTimeout> | null = null
let courtSearchTimer: ReturnType<typeof setTimeout> | null = null

const form = reactive({
  category: 'JUDGE' as string,
  // Common
  title: '', content: '', occurredAt: '', resultStatus: 'COMPLETED', resultNote: '', nextDate: '',
  // Judge
  judgeName: '', courtName: '', judgeType: 'PHONE', location: '', judgeId: '' as string, courtId: '' as string,
  // Agency
  agencyType: 'BANK', agencyName: '', contactName: '', contactPhone: '', actionType: 'QUERY', relatedClueId: '',
  // Party
  partyRole: 'APPLICANT', partyMethod: 'PHONE', partyName: '', followUp: '',
  // Settlement
  settlementRound: 1, settlementProposer: '我方', settlementOurTerms: '', settlementCounterTerms: '', settlementOutcome: 'PROPOSED', settlementTotalAmount: '', settlementDeadline: '',
  // P1-D: Client visibility
  clientVisible: false, clientSummary: '',
})

// ── Computed ──
const filteredItems = computed(() => {
  let list = items.value
  if (activeTab.value !== 'ALL') list = list.filter(i => i.category === activeTab.value)
  if (filterStatus.value) list = list.filter(i => i.resultStatus === filterStatus.value)
  const field = sortField.value
  const dir = sortOrder.value === 'desc' ? -1 : 1
  return [...list].sort((a, b) => {
    const va = (a as Record<string,unknown>)[field] as string || ''
    const vb = (b as Record<string,unknown>)[field] as string || ''
    return va < vb ? -dir : va > vb ? dir : 0
  })
})

const stats = computed(() => {
  const s = { judge: 0, agency: 0, party: 0, settlement: 0, followUp: 0, upcoming: 0 }
  const now = new Date()
  const week = new Date(now.getTime() + 7*24*60*60*1000)
  for (const it of items.value) {
    if (it.category === 'JUDGE') s.judge++
    else if (it.category === 'AGENCY') s.agency++
    else if (it.category === 'PARTY') s.party++
    else if (it.category === 'SETTLEMENT') s.settlement++
    if (it.resultStatus === 'FOLLOW_UP' || it.resultStatus === 'IN_PROGRESS') s.followUp++
    if (it.nextDate) { const nd = new Date(it.nextDate); if (nd > now && nd <= week) s.upcoming++ }
  }
  return s
})

const catCount = computed(() => {
  const m: Record<string,number> = {}
  for (const it of items.value) m[it.category] = (m[it.category]||0) + 1
  return m
})

const dashboardMetrics = computed(() => [
  {
    key: 'JUDGE',
    label: '法官对接',
    value: String(stats.value.judge),
    note: '法院与承办法官沟通记录',
    clickable: true,
    active: activeTab.value === 'JUDGE' && !filterStatus.value,
  },
  {
    key: 'AGENCY',
    label: '协助联络',
    value: String(stats.value.agency),
    note: '银行、登记机构等协作事项',
    clickable: true,
    active: activeTab.value === 'AGENCY' && !filterStatus.value,
  },
  {
    key: 'PARTY',
    label: '当事人沟通',
    value: String(stats.value.party),
    note: '申请人、被执行人与代理人互动',
    clickable: true,
    active: activeTab.value === 'PARTY' && !filterStatus.value,
  },
  {
    key: 'SETTLEMENT',
    label: '和解谈判',
    value: String(stats.value.settlement),
    note: stats.value.settlement ? '已登记谈判或履行记录' : '当前无和解谈判记录',
    clickable: true,
    active: activeTab.value === 'SETTLEMENT' && !filterStatus.value,
    tone: stats.value.settlement ? 'info' : undefined,
  },
  {
    key: 'FOLLOW_UP',
    label: '待跟进',
    value: String(stats.value.followUp),
    note: stats.value.followUp ? '仍需继续推进或回访' : '当前无待跟进事项',
    clickable: true,
    active: activeTab.value === 'ALL' && filterStatus.value === 'FOLLOW_UP',
    tone: stats.value.followUp ? 'warning' : undefined,
  },
  {
    key: 'UPCOMING',
    label: '近期约定',
    value: String(stats.value.upcoming),
    note: stats.value.upcoming ? '7天内存在约定或履行节点' : '7天内暂无约定节点',
    tone: stats.value.upcoming ? 'info' : undefined,
  },
])

function handleDashboardMetricClick(metricKey: string) {
  if (metricKey === 'FOLLOW_UP') {
    activeTab.value = 'ALL'
    filterStatus.value = 'FOLLOW_UP'
    return
  }
  if (metricKey === 'UPCOMING') return
  activeTab.value = metricKey
  filterStatus.value = ''
}

// ── API ──
async function fetchAll() {
  loading.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/cases/${props.caseId}/collaborations`)
    items.value = res.data.data || []
  } catch (e: unknown) { const info = extractApiError(e); error.value = info.message }
  finally { loading.value = false }
}

function resetForm() {
  form.title = ''; form.content = ''; form.occurredAt = ''; form.resultStatus = 'COMPLETED'
  form.resultNote = ''; form.nextDate = ''
  form.judgeName = ''; form.courtName = ''; form.judgeType = 'PHONE'; form.location = ''
  form.judgeId = ''; form.courtId = ''
  form.agencyType = 'BANK'; form.agencyName = ''; form.contactName = ''; form.contactPhone = ''
  form.actionType = 'QUERY'; form.relatedClueId = ''
  form.partyRole = 'APPLICANT'; form.partyMethod = 'PHONE'; form.partyName = ''; form.followUp = ''
  form.settlementRound = 1; form.settlementProposer = '我方'; form.settlementOurTerms = ''; form.settlementCounterTerms = ''; form.settlementOutcome = 'PROPOSED'; form.settlementTotalAmount = ''; form.settlementDeadline = ''
  form.clientVisible = false; form.clientSummary = ''
  selectedJudgeId.value = null; selectedCourtId.value = null
  pickedDocIds.value = []; pickedFundIds.value = []; pickedEvidenceIds.value = []
  showResourcePicker.value = false
  pendingAttachments.value = []; uploadedAttachments.value = []; attachmentError.value = ''
  judgeSuggestions.value = []; courtSuggestions.value = []
}

function autoTitle(): string {
  const c = form.category
  if (c === 'JUDGE') return `${form.judgeName || '法官'}${judgeTypes.find(t=>t.value===form.judgeType)?.label||''} · ${form.courtName||'法院'}`
  if (c === 'AGENCY') return `${agencyTypes.find(t=>t.value===form.agencyType)?.label||''} · ${form.agencyName||'单位'} · ${actionTypes.find(t=>t.value===form.actionType)?.label||''}`
  if (c === 'PARTY') return `${partyRoles.find(t=>t.value===form.partyRole)?.label||''} ${form.partyName||''} · ${partyMethods.find(t=>t.value===form.partyMethod)?.label||''}`
  if (c === 'SETTLEMENT') return `和解第${form.settlementRound}轮 · ${form.settlementProposer || '提出'} · ${settlementOutcomeMap[form.settlementOutcome]?.label || ''}`
  return '协作记录'
}

async function handleCreate() {
  creating.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    const c = form.category
    const detailJson: Record<string,unknown> = {}
    let contactName = '', contactOrg = '', type = ''
    let judgeId: string | null = null, courtId: string | null = null
    
    if (c === 'JUDGE') {
      // Ensure judge directory entry
      judgeId = await ensureJudgeEntry()
      if (judgeId === '__PENDING__') { creating.value = false; return } // waiting for match popup
      courtId = selectedCourtId.value || null
      type = form.judgeType; contactName = form.judgeName; contactOrg = form.courtName
      detailJson.location = form.location; detailJson.judgeName = form.judgeName; detailJson.courtName = form.courtName
    } else if (c === 'AGENCY') {
      type = form.actionType; contactName = form.contactName; contactOrg = form.agencyName
      detailJson.agencyType = form.agencyType; detailJson.agencyName = form.agencyName; detailJson.actionType = form.actionType
    } else if (c === 'PARTY') {
      type = form.partyMethod; contactName = form.partyName
      detailJson.partyRole = form.partyRole; detailJson.method = form.partyMethod; detailJson.followUp = form.followUp
    } else if (c === 'SETTLEMENT') {
      type = 'SETTLEMENT_ROUND'; contactName = form.settlementProposer
      detailJson.roundNo = form.settlementRound; detailJson.proposer = form.settlementProposer
      detailJson.ourTerms = form.settlementOurTerms; detailJson.counterTerms = form.settlementCounterTerms
      detailJson.outcome = form.settlementOutcome
      if (form.settlementTotalAmount) { detailJson.totalAmount = parseFloat(form.settlementTotalAmount) }
      if (form.settlementDeadline) { detailJson.deadline = form.settlementDeadline }
    }

    const resp = await apiClient.post(`/api/tenant/cases/${props.caseId}/collaborations`, {
      category: c, type, title: form.title || autoTitle(),
      contactName: contactName || null, contactOrg: contactOrg || null,
      contactPhone: form.contactPhone || null,
      occurredAt: form.occurredAt || new Date().toISOString(),
      content: form.content, resultStatus: form.resultStatus,
      resultNote: form.resultNote || null, nextDate: form.nextDate || null,
      relatedClueId: form.relatedClueId || null, detailJson,
      judgeId, courtId,
      relatedDocumentIds: pickedDocIds.value.length ? pickedDocIds.value : [],
      relatedFundIds: pickedFundIds.value.length ? pickedFundIds.value : [],
      relatedEvidenceIds: pickedEvidenceIds.value.length ? pickedEvidenceIds.value : [],
      clientVisible: form.clientVisible, clientSummary: form.clientSummary || null,
      attachmentIds: await uploadPendingAttachments(),
    })
    showCreate.value = false; resetForm()
    // P1-C: Show deadline suggestions if any
    const dl = resp.data?.data?.deadlineSuggestions
    if (dl && dl.length > 0) {
      deadlineSuggestions.value = dl
      showDeadlineSuggestions.value = true
    }
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '创建失败' }
  finally { creating.value = false }
}

function selectItem(it: CollabItem) {
  selectedItem.value = it
  // Fetch attachment metadata for detail panel
  if (it.attachmentIds?.length) { fetchAttachmentMeta(it.attachmentIds) }
  else { detailAttachments.value = [] }
}
function fmtDate(s: string | null) { return s ? s.substring(0, 10) : '' }
function fmtDateTime(s: string | null) { return s ? s.substring(0, 16).replace('T', ' ') : '' }

// ── Judge/Court directory search ──
async function searchJudges(q: string) {
  if (!q || q.length < 1) { judgeSuggestions.value = []; return }
  try {
    const res = await apiClient.get(`/api/tenant/judge-directory?q=${encodeURIComponent(q)}`)
    judgeSuggestions.value = res.data?.data || []
  } catch { judgeSuggestions.value = [] }
}
async function searchCourts(q: string) {
  if (!q || q.length < 1) { courtSuggestions.value = []; return }
  try {
    const res = await apiClient.get(`/api/tenant/court-directory?q=${encodeURIComponent(q)}`)
    courtSuggestions.value = res.data?.data || []
  } catch { courtSuggestions.value = [] }
}

// ── Fetch available cross-module resources ──
async function fetchResources() {
  if (availableClues.value.length || resourcesLoading.value) return
  resourcesLoading.value = true
  try {
    const apiClient = (await import('../api/client')).default
    const cid = props.caseId
    const [clueRes, docRes, fundRes, evRes] = await Promise.allSettled([
      apiClient.get(`/api/tenant/cases/${cid}/clues`),
      apiClient.get(`/api/tenant/cases/${cid}/documents`),
      apiClient.get(`/api/tenant/cases/${cid}/fund-transactions`),
      apiClient.get(`/api/tenant/cases/${cid}/evidences`),
    ])
    const extract = (r: PromiseSettledResult<any>) => r.status === 'fulfilled' ? (r.value.data?.data || r.value.data || []) : []
    availableClues.value = (extract(clueRes) as any[]).map(c => ({ id: c.clueId || c.id, title: c.title || c.summary || c.clue_type || '线索', type: c.clueType || c.clue_type, status: c.verificationStatus || c.verification_status, amount: c.amount }))
    availableDocs.value = (extract(docRes) as any[]).map(d => ({ id: d.id, title: d.title || d.file_name || '文书', type: d.documentType || d.document_type, status: d.status }))
    availableFunds.value = (extract(fundRes) as any[]).map(f => ({ id: f.id, title: f.payerName || f.payer_name || f.type || '款项', type: f.type, status: f.status, amount: f.amount }))
    availableEvidences.value = (extract(evRes) as any[]).map(e => ({ id: e.id, title: e.title || '证据', type: e.evidenceType || e.evidence_type, status: e.status }))
  } catch { /* silent */ }
  finally { resourcesLoading.value = false }
}

// ── Attachment upload functions ──
function onAttachmentSelect(ev: Event) {
  const input = ev.target as HTMLInputElement
  if (input.files) {
    for (const f of Array.from(input.files)) {
      if (f.size > 50 * 1024 * 1024) { attachmentError.value = `${f.name} 超过50MB限制`; continue }
      pendingAttachments.value.push(f)
    }
    input.value = ''
  }
}
function removePendingAttachment(idx: number) { pendingAttachments.value.splice(idx, 1) }
function removeUploadedAttachment(idx: number) { uploadedAttachments.value.splice(idx, 1) }

async function uploadPendingAttachments(): Promise<string[]> {
  if (!pendingAttachments.value.length && uploadedAttachments.value.length) {
    return uploadedAttachments.value.map(a => a.fileId)
  }
  if (!pendingAttachments.value.length) return uploadedAttachments.value.map(a => a.fileId)
  attachmentUploading.value = true; attachmentError.value = ''
  const newIds: string[] = []
  try {
    const { evidenceApi } = await import('../api/evidence')
    for (const file of pendingAttachments.value) {
      const presign = await evidenceApi.presignUpload(
        file.name, file.type || 'application/octet-stream', file.size, 'ATTACHMENT')
      const uploadRes = await fetch(presign.uploadUrl, {
        method: 'PUT', body: file,
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
      })
      if (!uploadRes.ok) throw new Error(`上传失败: ${file.name} (${uploadRes.status})`)
      await evidenceApi.completeUpload(presign.fileId, '', file.size)
      uploadedAttachments.value.push({ fileId: presign.fileId, fileName: file.name, fileSize: file.size, contentType: file.type, status: 'ACTIVE' })
      newIds.push(presign.fileId)
    }
    pendingAttachments.value = []
  } catch (e: any) { attachmentError.value = e.message || '附件上传失败' }
  finally { attachmentUploading.value = false }
  return [...uploadedAttachments.value.map(a => a.fileId)]
}

async function fetchAttachmentMeta(ids: string[]) {
  if (!ids.length) { detailAttachments.value = []; return }
  const apiClient = (await import('../api/client')).default
  const results: AttachmentFile[] = []
  await Promise.allSettled(ids.map(async (fid) => {
    try {
      const res = await apiClient.get(`/api/tenant/files/${fid}`)
      const d = res.data?.data
      if (d) results.push({ fileId: d.fileId, fileName: d.fileName, fileSize: d.fileSize, contentType: d.contentType, status: d.status })
    } catch { results.push({ fileId: fid, fileName: fid, fileSize: 0, contentType: '', status: 'UNKNOWN' }) }
  }))
  detailAttachments.value = results
}

async function downloadAttachment(fileId: string) {
  try {
    const { evidenceApi } = await import('../api/evidence')
    const { downloadUrl } = await evidenceApi.presignDownload(fileId)
    window.open(downloadUrl, '_blank')
  } catch { /* silent */ }
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}

// ── P0-D: Profile fetch ──
async function openJudgeProfile(judgeId: string) {
  profileType.value = 'judge'; showProfile.value = true; profileLoading.value = true; profileData.value = null
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/judge-profiles/${judgeId}`)
    profileData.value = res.data?.data || null
  } catch { profileData.value = null }
  finally { profileLoading.value = false }
}
async function openCourtProfile(courtId: string) {
  profileType.value = 'court'; showProfile.value = true; profileLoading.value = true; profileData.value = null
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/court-profiles/${courtId}`)
    profileData.value = res.data?.data || null
  } catch { profileData.value = null }
  finally { profileLoading.value = false }
}

function onJudgeNameInput() {
  if (judgeSearchTimer) clearTimeout(judgeSearchTimer)
  selectedJudgeId.value = null; form.judgeId = ''
  judgeSearchTimer = setTimeout(() => searchJudges(form.judgeName), 300)
}
function onCourtNameInput() {
  if (courtSearchTimer) clearTimeout(courtSearchTimer)
  selectedCourtId.value = null; form.courtId = ''
  courtSearchTimer = setTimeout(() => searchCourts(form.courtName), 300)
}
function pickJudge(j: JudgeEntry) {
  form.judgeName = j.name; form.judgeId = j.judgeId; selectedJudgeId.value = j.judgeId
  if (j.courtName) { form.courtName = j.courtName; form.courtId = j.courtId || ''; selectedCourtId.value = j.courtId }
  judgeSuggestions.value = []
}
function pickCourt(c: CourtEntry) {
  form.courtName = c.name; form.courtId = c.courtId; selectedCourtId.value = c.courtId
  courtSuggestions.value = []
}
async function ensureJudgeEntry(): Promise<string | null> {
  if (selectedJudgeId.value) return selectedJudgeId.value
  if (!form.judgeName) return null
  // Check fuzzy match
  await searchJudges(form.judgeName)
  const exact = judgeSuggestions.value.filter(j => j.name === form.judgeName && (!form.courtName || j.courtName === form.courtName))
  const exactMatch = exact[0]
  if (exactMatch && exact.length === 1) {
    selectedJudgeId.value = exactMatch.judgeId; form.judgeId = exactMatch.judgeId
    judgeSuggestions.value = []
    return exactMatch.judgeId
  }
  if (judgeSuggestions.value.length > 0) {
    judgeMatchCandidates.value = judgeSuggestions.value
    pendingJudgeAction.value = { name: form.judgeName, courtName: form.courtName }
    showJudgeMatch.value = true
    return '__PENDING__'
  }
  // Auto-create
  try {
    const res = await apiClient.post('/api/tenant/judge-directory', { name: form.judgeName, courtName: form.courtName || null })
    const jid = res.data?.data?.judgeId
    if (jid) { selectedJudgeId.value = jid; form.judgeId = jid }
    return jid || null
  } catch { return null }
}
function confirmJudgeMatch(j: JudgeEntry) {
  pickJudge(j)
  showJudgeMatch.value = false; judgeMatchCandidates.value = []
  pendingJudgeAction.value = null
  // Re-trigger create/update
  if (editingItem.value) handleUpdate()
  else handleCreate()
}
async function createNewJudgeFromMatch() {
  showJudgeMatch.value = false; judgeMatchCandidates.value = []
  const info = pendingJudgeAction.value
  pendingJudgeAction.value = null
  if (!info) return
  try {
    const res = await apiClient.post('/api/tenant/judge-directory', { name: info.name, courtName: info.courtName || null })
    const jid = res.data?.data?.judgeId
    if (jid) { selectedJudgeId.value = jid; form.judgeId = jid }
  } catch { /* proceed without */ }
  if (editingItem.value) handleUpdate()
  else handleCreate()
}

function toggleCreate() {
  if (showCreate.value) { showCreate.value = false; editingItem.value = null; return }
  // Sync form category with active tab
  if (activeTab.value !== 'ALL') {
    form.category = activeTab.value
  }
  editingItem.value = null
  resetForm()
  showCreate.value = true
}

function startEdit(it: CollabItem) {
  editingItem.value = it
  form.category = it.category
  form.title = it.title || ''
  form.content = it.content || ''
  form.occurredAt = it.occurredAt ? it.occurredAt.substring(0, 16) : ''
  form.resultStatus = it.resultStatus || 'COMPLETED'
  form.resultNote = it.resultNote || ''
  form.nextDate = it.nextDate || ''
  form.contactPhone = it.contactPhone || ''
  form.relatedClueId = it.relatedClueId || ''
  form.clientVisible = it.clientVisible || false
  form.clientSummary = it.clientSummary || ''
  const dj = it.detailJson || {}
  if (it.category === 'JUDGE') {
    form.judgeType = it.type || 'PHONE'
    form.judgeName = it.contactName || ''
    form.courtName = it.contactOrg || ''
    form.location = (dj.location as string) || ''
    form.judgeId = it.judgeId || ''; selectedJudgeId.value = it.judgeId || null
    form.courtId = it.courtId || ''; selectedCourtId.value = it.courtId || null
  } else if (it.category === 'AGENCY') {
    form.actionType = it.type || 'QUERY'
    form.agencyType = (dj.agencyType as string) || 'BANK'
    form.agencyName = it.contactOrg || ''
    form.contactName = it.contactName || ''
  } else if (it.category === 'PARTY') {
    form.partyMethod = it.type || 'PHONE'
    form.partyRole = (dj.partyRole as string) || 'APPLICANT'
    form.partyName = it.contactName || ''
    form.followUp = (dj.followUp as string) || ''
  } else if (it.category === 'SETTLEMENT') {
    form.settlementRound = (dj.roundNo as number) || 1
    form.settlementProposer = it.contactName || (dj.proposer as string) || '我方'
    form.settlementOurTerms = (dj.ourTerms as string) || ''
    form.settlementCounterTerms = (dj.counterTerms as string) || ''
    form.settlementOutcome = (dj.outcome as string) || 'PROPOSED'
    form.settlementTotalAmount = dj.totalAmount ? String(dj.totalAmount) : ''
    form.settlementDeadline = (dj.deadline as string) || ''
  }
  showCreate.value = true
  // Pre-populate linked resources
  pickedDocIds.value = Array.isArray(it.relatedDocumentIds) ? [...it.relatedDocumentIds] : []
  pickedFundIds.value = Array.isArray(it.relatedFundIds) ? [...it.relatedFundIds] : []
  pickedEvidenceIds.value = Array.isArray(it.relatedEvidenceIds) ? [...it.relatedEvidenceIds] : []
  if (pickedDocIds.value.length || pickedFundIds.value.length || pickedEvidenceIds.value.length) {
    showResourcePicker.value = true; fetchResources()
  }
  // Pre-populate attachments
  pendingAttachments.value = []
  uploadedAttachments.value = []
  if (Array.isArray(it.attachmentIds) && it.attachmentIds.length) {
    fetchAttachmentMeta(it.attachmentIds).then(() => {
      uploadedAttachments.value = [...detailAttachments.value]
    })
  }
}

async function handleUpdate() {
  if (!editingItem.value) return
  creating.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    const c = form.category
    const detailJson: Record<string,unknown> = {}
    let contactName = '', contactOrg = '', type = ''
    let judgeId: string | null = null, courtId: string | null = null
    if (c === 'JUDGE') {
      judgeId = await ensureJudgeEntry()
      if (judgeId === '__PENDING__') { creating.value = false; return }
      courtId = selectedCourtId.value || null
      type = form.judgeType; contactName = form.judgeName; contactOrg = form.courtName
      detailJson.location = form.location; detailJson.judgeName = form.judgeName; detailJson.courtName = form.courtName
    } else if (c === 'AGENCY') {
      type = form.actionType; contactName = form.contactName; contactOrg = form.agencyName
      detailJson.agencyType = form.agencyType; detailJson.agencyName = form.agencyName; detailJson.actionType = form.actionType
    } else if (c === 'PARTY') {
      type = form.partyMethod; contactName = form.partyName
      detailJson.partyRole = form.partyRole; detailJson.method = form.partyMethod; detailJson.followUp = form.followUp
    } else if (c === 'SETTLEMENT') {
      type = 'SETTLEMENT_ROUND'; contactName = form.settlementProposer
      detailJson.roundNo = form.settlementRound; detailJson.proposer = form.settlementProposer
      detailJson.ourTerms = form.settlementOurTerms; detailJson.counterTerms = form.settlementCounterTerms
      detailJson.outcome = form.settlementOutcome
      if (form.settlementTotalAmount) { detailJson.totalAmount = parseFloat(form.settlementTotalAmount) }
      if (form.settlementDeadline) { detailJson.deadline = form.settlementDeadline }
    }
    await apiClient.patch(`/api/tenant/cases/${props.caseId}/collaborations/${editingItem.value.collabId}`, {
      category: c, type, title: form.title || autoTitle(),
      contactName: contactName || null, contactOrg: contactOrg || null,
      contactPhone: form.contactPhone || null,
      occurredAt: form.occurredAt || undefined,
      content: form.content, resultStatus: form.resultStatus,
      resultNote: form.resultNote || null, nextDate: form.nextDate || null,
      relatedClueId: form.relatedClueId || null, detailJson,
      judgeId, courtId,
      relatedDocumentIds: pickedDocIds.value,
      relatedFundIds: pickedFundIds.value,
      relatedEvidenceIds: pickedEvidenceIds.value,
      clientVisible: form.clientVisible, clientSummary: form.clientSummary || null,
      attachmentIds: await uploadPendingAttachments(),
    })
    showCreate.value = false; editingItem.value = null; resetForm()
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '更新失败' }
  finally { creating.value = false }
}

function requestDelete(id: string) { deleteConfirmId.value = id }

async function confirmDelete() {
  if (!deleteConfirmId.value) return
  deleting.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.delete(`/api/tenant/cases/${props.caseId}/collaborations/${deleteConfirmId.value}`)
    if (selectedItem.value?.collabId === deleteConfirmId.value) selectedItem.value = null
    deleteConfirmId.value = null
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '删除失败' }
  finally { deleting.value = false }
}

function toggleSort() {
  sortOrder.value = sortOrder.value === 'desc' ? 'asc' : 'desc'
}

// ── P1-F: Settlement Compliance Plans ──
interface CompliancePlan {
  id: string; caseId: string; collabId: string; installmentNo: number
  dueDate: string; amount: number; currency: string; status: string
  paidDate: string | null; paidAmount: number | null
  fundTxId: string | null; note: string | null; alertTaskId: string | null
  createdAt: string; updatedAt: string
}
interface ComplianceSummary { totalAmount: number; paidAmount: number; overdueCount: number; pendingCount: number }
const compliancePlans = ref<CompliancePlan[]>([])
const complianceSummary = ref<ComplianceSummary>({ totalAmount: 0, paidAmount: 0, overdueCount: 0, pendingCount: 0 })
const complianceLoading = ref(false)
const showComplianceForm = ref(false)
const complianceCreating = ref(false)
const compForm = reactive({
  installments: [{ installmentNo: 1, dueDate: '', amount: '', note: '' }] as { installmentNo: number; dueDate: string; amount: string; note: string }[]
})
function addCompInstallment() {
  const next = compForm.installments.length + 1
  compForm.installments.push({ installmentNo: next, dueDate: '', amount: '', note: '' })
}
function removeCompInstallment(idx: number) {
  if (compForm.installments.length > 1) { compForm.installments.splice(idx, 1) }
}

async function fetchCompliancePlans(collabId: string) {
  complianceLoading.value = true
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/cases/${props.caseId}/settlement-compliance?collabId=${collabId}`)
    const d = res.data?.data || {}
    compliancePlans.value = d.items || []
    complianceSummary.value = d.summary || { totalAmount: 0, paidAmount: 0, overdueCount: 0, pendingCount: 0 }
  } catch { compliancePlans.value = [] }
  finally { complianceLoading.value = false }
}

async function createCompliancePlans() {
  if (!selectedItem.value) { return }
  complianceCreating.value = true
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.post(`/api/tenant/cases/${props.caseId}/settlement-compliance`, {
      collabId: selectedItem.value.collabId,
      installments: compForm.installments.map(i => ({
        installmentNo: i.installmentNo, dueDate: i.dueDate,
        amount: parseFloat(i.amount) || 0, note: i.note || undefined
      }))
    })
    showComplianceForm.value = false
    compForm.installments = [{ installmentNo: 1, dueDate: '', amount: '', note: '' }]
    await fetchCompliancePlans(selectedItem.value.collabId)
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '创建履行计划失败' }
  finally { complianceCreating.value = false }
}

async function markCompliancePaid(plan: CompliancePlan) {
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.patch(`/api/tenant/cases/${props.caseId}/settlement-compliance/${plan.id}`, {
      status: 'PAID', paidDate: new Date().toISOString().slice(0, 10), paidAmount: plan.amount,
      autoLinkFund: true, installmentNo: plan.installmentNo
    })
    if (selectedItem.value) { await fetchCompliancePlans(selectedItem.value.collabId) }
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '标记失败' }
}

async function checkOverdue() {
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.post(`/api/tenant/cases/${props.caseId}/settlement-compliance/check-overdue`, {})
    const d = res.data?.data || {}
    if (d.alertsCreated > 0) { error.value = `已生成 ${d.alertsCreated} 条逾期预警任务` }
    if (selectedItem.value) { await fetchCompliancePlans(selectedItem.value.collabId) }
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '检查失败' }
}

const complianceStatusMap: Record<string, { label: string; color: string }> = {
  PENDING: { label: '待履行', color: '#ff9500' },
  PAID: { label: '已到账', color: '#34c759' },
  OVERDUE: { label: '逾期', color: '#ff3b30' },
  WAIVED: { label: '已豁免', color: '#8e8e93' },
  CANCELLED: { label: '已取消', color: '#8e8e93' },
}

watch(() => props.caseId, fetchAll)
onMounted(fetchAll)
watch(() => activeTab.value, (v) => { if (v === 'MEASURE') { fetchMeasures(); fetchMeasSummary() } })
watch(() => selectedItem.value, (item) => {
  if (item) {
    fetchFollowUps(item.collabId)
    if (item.category === 'SETTLEMENT') { fetchCompliancePlans(item.collabId) }
    else { compliancePlans.value = [] }
  } else {
    followUps.value = []
    compliancePlans.value = []
  }
})
</script>

<template>
  <div class="collab-center theme-ops-density theme-workbench-ledger">
    <WorkbenchDashboardStrip v-if="activeTab !== 'EXTERNAL'" :metrics="dashboardMetrics" @metric-click="handleDashboardMetricClick" />

    <!-- Tab bar -->
    <div class="tab-bar">
      <button class="tab-btn" :class="{ active: activeTab === 'ALL' }" @click="activeTab = 'ALL'">
        全部 ({{ items.length }})
      </button>
      <button v-for="cat in categories" :key="cat.key" class="tab-btn"
              :class="{ active: activeTab === cat.key }"
              @click="activeTab = cat.key">
        {{ cat.icon }} {{ cat.label }} ({{ catCount[cat.key] || 0 }})
      </button>
      <button class="tab-btn measure-tab" :class="{ active: activeTab === 'MEASURE' }" @click="activeTab = 'MEASURE'">
        ⚖️ 执行措施 ({{ measuresTotal }})
      </button>
      <button class="tab-btn" :class="{ active: activeTab === 'EXTERNAL' }" @click="activeTab = 'EXTERNAL'">
        🛰 外协授权
      </button>
      <div class="tab-controls" v-if="activeTab !== 'MEASURE' && activeTab !== 'EXTERNAL'">
        <select v-model="filterStatus" class="filter-select" title="按状态筛选">
          <option value="">全部状态</option>
          <option v-for="s in resultStatuses" :key="s.value" :value="s.value">{{ s.label }}</option>
        </select>
        <button class="sort-btn" @click="toggleSort" :title="sortOrder === 'desc' ? '最新在前' : '最早在前'">
          {{ sortOrder === 'desc' ? '↓ 最新' : '↑ 最早' }}
        </button>
      </div>
      <WorkbenchActionButton v-if="activeTab !== 'MEASURE' && activeTab !== 'EXTERNAL'" variant="primary" @click="toggleCreate">
        {{ showCreate ? '✕ 取消' : '+ 新增' }}
      </WorkbenchActionButton>
      <WorkbenchActionButton v-else-if="activeTab === 'EXTERNAL'" variant="primary" @click="activeTab = 'EXTERNAL'">
        外协授权工作台
      </WorkbenchActionButton>
      <WorkbenchActionButton v-else variant="primary" @click="showMeasureForm = !showMeasureForm; editingMeasure = null; resetMeasForm()">
        {{ showMeasureForm ? '✕ 取消' : '+ 新增措施' }}
      </WorkbenchActionButton>
    </div>

    <div v-if="error" class="error-banner">{{ error }}</div>

    <template v-if="activeTab === 'EXTERNAL'">
      <ExternalAssignmentDeck :caseId="caseId" />
    </template>

    <!-- ═══ P1-A: Execution Measures View (Enhanced V078) ═══ -->
    <template v-else-if="activeTab === 'MEASURE'">
      <!-- Summary bar -->
      <div v-if="measSummary" class="meas-summary-bar">
        <div class="summary-item"><span class="summary-num">{{ measSummary.totalCount }}</span><span class="summary-label">总措施</span></div>
        <div class="summary-item" :class="{ warn: measSummary.expiringCount > 0 }"><span class="summary-num">{{ measSummary.expiringCount }}</span><span class="summary-label">30天内到期</span></div>
        <div class="summary-item"><span class="summary-num">¥{{ Number(measSummary.totalApplied || 0).toLocaleString() }}</span><span class="summary-label">申请金额</span></div>
        <div class="summary-item"><span class="summary-num">¥{{ Number(measSummary.totalActual || 0).toLocaleString() }}</span><span class="summary-label">实际金额</span></div>
        <div class="summary-item highlight"><span class="summary-num">¥{{ Number(measSummary.totalRecovered || 0).toLocaleString() }}</span><span class="summary-label">已回款</span></div>
      </div>
      <!-- Measure create/edit form -->
      <div v-if="showMeasureForm" class="create-panel">
        <div class="panel-title">{{ editingMeasure ? '✏️ 编辑措施' : '📝 新增执行措施' }}</div>
        <div class="form-row">
          <label>措施类型</label>
          <select v-model="measForm.measureType" class="form-input">
            <option v-for="mt in measureTypes" :key="mt.value" :value="mt.value">{{ mt.icon }} {{ mt.label }}</option>
          </select>
          <span v-if="computedDeadlineHint()" class="deadline-hint">⏱ {{ computedDeadlineHint() }}</span>
        </div>
        <div class="form-row">
          <label>执行对象</label>
          <input v-model="measForm.targetDescription" class="form-input" placeholder="如：张三 - 工商银行尾号1234" />
        </div>
        <div class="form-grid">
          <div class="form-row">
            <label>裁定书编号</label>
            <input v-model="measForm.rulingNo" class="form-input" placeholder="(2024)执保xxx号" />
          </div>
          <div class="form-row">
            <label>涉及金额(旧)</label>
            <input v-model="measForm.amountInvolved" type="number" class="form-input" placeholder="0.00" />
          </div>
        </div>
        <div class="form-grid form-grid-3">
          <div class="form-row">
            <label>申请金额</label>
            <input v-model="measForm.amountApplied" type="number" class="form-input" placeholder="0.00" />
          </div>
          <div class="form-row">
            <label>实际金额</label>
            <input v-model="measForm.amountActual" type="number" class="form-input" placeholder="0.00" />
          </div>
          <div class="form-row">
            <label>已回款金额</label>
            <input v-model="measForm.amountRecovered" type="number" class="form-input" placeholder="0.00" />
          </div>
        </div>
        <div class="form-grid">
          <div class="form-row">
            <label>申请日期</label>
            <input v-model="measForm.appliedAt" type="date" class="form-input" />
          </div>
          <div class="form-row">
            <label>有效期至</label>
            <input v-model="measForm.effectiveUntil" type="date" class="form-input" />
          </div>
        </div>
        <div class="form-grid">
          <div class="form-row">
            <label>关联父措施</label>
            <select v-model="measForm.parentMeasureId" class="form-input">
              <option value="">无</option>
              <option v-for="pm in measures.filter(x => x.measureId !== editingMeasure?.measureId)" :key="pm.measureId" :value="pm.measureId">
                {{ measureTypes.find(t => t.value === pm.measureType)?.label || pm.measureType }} - {{ pm.targetDescription || pm.measureId.substring(0,8) }}
              </option>
            </select>
          </div>
          <div class="form-row">
            <label>关联协助单位</label>
            <select v-model="measForm.relatedCollabId" class="form-input" @focus="fetchAgencyCollabs()">
              <option value="">无</option>
              <option v-for="ac in agencyCollabs" :key="ac.collabId" :value="ac.collabId">
                🏢 {{ ac.contactOrg || ac.title }} {{ ac.contactName ? '(' + ac.contactName + ')' : '' }}
              </option>
            </select>
            <span v-if="['FREEZE_BANK','FREEZE_PROPERTY','SEIZURE','GARNISHMENT'].includes(measForm.measureType) && !measForm.relatedCollabId" class="agency-hint">💡 可关联已有协助单位记录</span>
          </div>
        </div>
        <div class="form-row">
          <label>备注</label>
          <textarea v-model="measForm.resultNote" class="form-input" rows="2" placeholder="执行结果备注"></textarea>
        </div>
        <div class="create-actions">
          <button class="btn-primary" :disabled="measCreating" @click="handleCreateMeasure()">
            {{ measCreating ? '提交中...' : editingMeasure ? '✓ 更新' : '✓ 保存' }}
          </button>
          <button class="btn-ghost" @click="showMeasureForm = false; editingMeasure = null">取消</button>
        </div>
      </div>

      <div v-if="measuresLoading" class="loading-state">加载中...</div>
      <div v-else class="measures-split">
        <!-- Measures list -->
        <div class="collab-list">
          <div v-if="!measures.length" class="list-empty">暂无执行措施</div>
          <div v-for="m in measures" :key="m.measureId" class="list-item measure-item"
               :class="{ active: selectedMeasure?.measureId === m.measureId, 'expiry-warn': m.effectiveUntil && ['MEDIUM','HIGH'].includes(expiryUrgency(m.effectiveUntil).level) && m.status === 'EFFECTIVE', 'expiry-critical': m.effectiveUntil && expiryUrgency(m.effectiveUntil).level === 'CRITICAL' && m.status === 'EFFECTIVE', 'expiry-overdue': m.effectiveUntil && expiryUrgency(m.effectiveUntil).level === 'OVERDUE' && m.status === 'EFFECTIVE' }"
               @click="selectMeasure(m)">
            <div class="item-head">
              <span class="item-icon">{{ measureTypes.find(t => t.value === m.measureType)?.icon || '📝' }}</span>
              <span class="item-title">{{ measureTypes.find(t => t.value === m.measureType)?.label || m.measureType }}</span>
              <span class="status-badge" :style="{ background: (measureStatusLabels[m.status]?.color || '#8e8e93') + '22', color: measureStatusLabels[m.status]?.color || '#8e8e93' }">
                {{ measureStatusLabels[m.status]?.label || m.status }}
              </span>
              <span v-if="m.renewalCount" class="renewal-badge">🔄{{ m.renewalCount }}</span>
            </div>
            <div class="item-sub" v-if="m.targetDescription">🎯 {{ m.targetDescription }}</div>
            <div class="item-meta">
              <span v-if="m.amountApplied">📋 申请¥{{ Number(m.amountApplied).toLocaleString() }}</span>
              <span v-else-if="m.amountInvolved">💰 ¥{{ Number(m.amountInvolved).toLocaleString() }}</span>
              <span v-if="m.amountRecovered && Number(m.amountRecovered) > 0" class="recovered-tag">✅ 回款¥{{ Number(m.amountRecovered).toLocaleString() }}</span>
              <span v-if="m.effectiveUntil && m.status === 'EFFECTIVE'" :style="{ color: expiryUrgency(m.effectiveUntil).color, fontWeight: expiryUrgency(m.effectiveUntil).level === 'CRITICAL' || expiryUrgency(m.effectiveUntil).level === 'OVERDUE' ? '600' : '400' }">
                ⏰ {{ expiryUrgency(m.effectiveUntil).label }} ({{ m.effectiveUntil.substring(0,10) }})
              </span>
              <span v-else-if="m.effectiveUntil">⏰ 至 {{ m.effectiveUntil.substring(0,10) }}</span>
              <span>📅 {{ m.createdAt.substring(0,10) }}</span>
            </div>
            <!-- Status flow bar -->
            <div class="status-flow">
              <span v-for="st in ['DRAFTED','APPLIED','APPROVED','EXECUTED','EFFECTIVE']" :key="st" class="flow-dot"
                    :class="{ reached: flowReached(m.status, st), current: m.status === st }">
              </span>
            </div>
          </div>
        </div>

        <!-- Measure detail panel -->
        <div class="collab-detail" v-if="selectedMeasure">
          <div class="detail-head">
            <span>{{ measureTypes.find(t => t.value === selectedMeasure?.measureType)?.icon || '📝' }} {{ measureTypes.find(t => t.value === selectedMeasure?.measureType)?.label || selectedMeasure?.measureType || '' }}</span>
            <div class="detail-actions">
              <button class="btn-sm" @click="startEditMeasure(selectedMeasure!)">✏️</button>
              <button class="btn-sm danger" @click="handleDeleteMeasure(selectedMeasure!.measureId)">🗑</button>
            </div>
          </div>
          <div class="detail-meta">
            <span class="status-badge lg" :style="{ background: (measureStatusLabels[selectedMeasure.status]?.color || '#8e8e93') + '22', color: measureStatusLabels[selectedMeasure.status]?.color }">
              {{ measureStatusLabels[selectedMeasure.status]?.label }}
            </span>
            <span v-if="selectedMeasure.renewalCount" class="renewal-badge">🔄 已续期{{ selectedMeasure.renewalCount }}次</span>
            <span v-if="selectedMeasure.targetDescription">🎯 {{ selectedMeasure.targetDescription }}</span>
            <span v-if="selectedMeasure.rulingNo">📄 {{ selectedMeasure.rulingNo }}</span>
          </div>
          <!-- Legal deadline info -->
          <div v-if="selectedMeasure.legalDeadlineConfig?.maxDays" class="deadline-info-bar">
            <span>⏱ 法定期限: {{ selectedMeasure.legalDeadlineDays || selectedMeasure.legalDeadlineConfig.maxDays }}天</span>
            <span v-if="selectedMeasure.legalDeadlineConfig.renewalMaxCount > 0"> · 可续期{{ selectedMeasure.legalDeadlineConfig.renewalMaxCount }}次(每次{{ selectedMeasure.legalDeadlineConfig.renewalMaxDays }}天)</span>
            <span v-else> · 不可续期</span>
          </div>
          <!-- Full status flow bar with labels -->
          <div class="status-flow-full">
            <div v-for="st in ['DRAFTED','APPLIED','APPROVED','EXECUTED','EFFECTIVE']" :key="st" class="flow-step"
                 :class="{ reached: flowReached(selectedMeasure.status, st), current: selectedMeasure.status === st }">
              <div class="flow-circle"></div>
              <div class="flow-label">{{ measureStatusLabels[st]?.label }}</div>
            </div>
          </div>
          <!-- Branch states (if applicable) -->
          <div class="branch-states" v-if="['REJECTED','SUSPENDED','RENEWAL_APPLIED','EXPIRED','DISPOSED','FAILED'].includes(selectedMeasure.status)">
            <span class="branch-badge" :style="{ background: (measureStatusLabels[selectedMeasure.status]?.color || '#8e8e93') + '18', color: measureStatusLabels[selectedMeasure.status]?.color, borderColor: measureStatusLabels[selectedMeasure.status]?.color }">
              {{ measureStatusLabels[selectedMeasure.status]?.label }}
            </span>
            <span class="branch-hint" v-if="selectedMeasure.status === 'REJECTED'">可重新提交申请</span>
            <span class="branch-hint" v-else-if="selectedMeasure.status === 'SUSPENDED'">可恢复生效或解除</span>
            <span class="branch-hint" v-else-if="selectedMeasure.status === 'RENEWAL_APPLIED'">等待续期审批</span>
            <span class="branch-hint" v-else-if="selectedMeasure.status === 'FAILED'">可退回草稿重新起草</span>
          </div>
          <!-- Amount triple -->
          <div class="meas-amount-triple" v-if="selectedMeasure.amountApplied || selectedMeasure.amountActual || selectedMeasure.amountRecovered">
            <div class="amount-item"><label>申请金额</label><span>¥{{ Number(selectedMeasure.amountApplied || 0).toLocaleString() }}</span></div>
            <div class="amount-item"><label>实际金额</label><span>¥{{ Number(selectedMeasure.amountActual || 0).toLocaleString() }}</span></div>
            <div class="amount-item highlight"><label>已回款</label><span>¥{{ Number(selectedMeasure.amountRecovered || 0).toLocaleString() }}</span></div>
            <div class="amount-bar" v-if="selectedMeasure.amountApplied && Number(selectedMeasure.amountApplied) > 0">
              <div class="bar-fill actual" :style="{ width: Math.min(100, (Number(selectedMeasure.amountActual || 0) / Number(selectedMeasure.amountApplied)) * 100) + '%' }"></div>
              <div class="bar-fill recovered" :style="{ width: Math.min(100, (Number(selectedMeasure.amountRecovered || 0) / Number(selectedMeasure.amountApplied)) * 100) + '%' }"></div>
            </div>
          </div>
          <!-- Detail fields -->
          <div class="meas-detail-grid">
            <div v-if="selectedMeasure.amountInvolved && !selectedMeasure.amountApplied"><label>涉及金额</label><span>¥{{ Number(selectedMeasure.amountInvolved).toLocaleString() }}</span></div>
            <div v-if="selectedMeasure.appliedAt"><label>申请日期</label><span>{{ selectedMeasure.appliedAt.substring(0,10) }}</span></div>
            <div v-if="selectedMeasure.approvedAt"><label>批准日期</label><span>{{ selectedMeasure.approvedAt.substring(0,10) }}</span></div>
            <div v-if="selectedMeasure.executedAt"><label>执行日期</label><span>{{ selectedMeasure.executedAt.substring(0,10) }}</span></div>
            <div v-if="selectedMeasure.effectiveUntil"><label>有效期至</label>
              <span :style="{ color: expiryUrgency(selectedMeasure.effectiveUntil).color, fontWeight: expiryUrgency(selectedMeasure.effectiveUntil).level === 'CRITICAL' || expiryUrgency(selectedMeasure.effectiveUntil).level === 'OVERDUE' ? '600' : '400' }">
                {{ selectedMeasure.effectiveUntil.substring(0,10) }}
                <template v-if="selectedMeasure.status === 'EFFECTIVE'"> ({{ expiryUrgency(selectedMeasure.effectiveUntil).label }})</template>
              </span>
            </div>
            <div v-if="selectedMeasure.autoEffectiveUntil && selectedMeasure.autoEffectiveUntil !== selectedMeasure.effectiveUntil"><label>系统计算到期</label><span>{{ selectedMeasure.autoEffectiveUntil.substring(0,10) }}</span></div>
            <div v-if="selectedMeasure.disposedAt"><label>解除日期</label><span>{{ selectedMeasure.disposedAt.substring(0,10) }}</span></div>
            <div v-if="selectedMeasure.parentMeasureId"><label>父措施</label><span>{{ measures.find(x => x.measureId === selectedMeasure!.parentMeasureId)?.targetDescription || selectedMeasure.parentMeasureId.substring(0,8) }}</span></div>
            <div v-if="selectedMeasure.childrenCount"><label>子措施</label><span>{{ selectedMeasure.childrenCount }}个</span></div>
            <div v-if="selectedMeasure.relatedCollabId"><label>🏢 关联协助单位</label><span>{{ agencyCollabs.find(a => a.collabId === selectedMeasure!.relatedCollabId)?.contactOrg || selectedMeasure.relatedCollabId.substring(0,8) }}</span></div>
            <div v-if="selectedMeasure.resultNote"><label>备注</label><span>{{ selectedMeasure.resultNote }}</span></div>
          </div>
          <!-- Transition reason/history display -->
          <div v-if="selectedMeasure.detailJson?.transitionReasons?.length" class="transition-history">
            <div class="transition-hist-title">📋 状态变更记录</div>
            <div v-for="(tr, i) in selectedMeasure.detailJson.transitionReasons" :key="i" class="transition-hist-item">
              <span class="th-badge" :style="{ color: measureStatusLabels[tr.to]?.color }">{{ measureStatusLabels[tr.from]?.label }} → {{ measureStatusLabels[tr.to]?.label }}</span>
              <span v-if="tr.reason" class="th-reason">「{{ tr.reason }}」</span>
              <span class="th-date">{{ tr.at?.substring(0,10) }}</span>
            </div>
          </div>
          <!-- Renewal history display -->
          <div v-if="selectedMeasure.detailJson?.renewalHistory?.length" class="renewal-history">
            <div class="renewal-hist-title">🔄 续期历史</div>
            <div v-for="(rh, i) in selectedMeasure.detailJson.renewalHistory" :key="i" class="renewal-hist-item">
              <span>第{{ Number(i) + 1 }}次续期: {{ rh.renewalDays }}天</span>
              <span v-if="rh.previousUntil" class="rh-old">原到期: {{ rh.previousUntil.substring(0,10) }}</span>
              <span class="rh-date">{{ rh.renewedAt?.substring(0,10) }}</span>
            </div>
          </div>
          <!-- Measure chain (children) -->
          <div v-if="selectedMeasure.children?.length" class="measure-chain">
            <div class="chain-title">🔗 关联子措施</div>
            <div v-for="child in selectedMeasure.children" :key="child.measureId" class="chain-item"
                 @click="selectMeasure(measures.find(x => x.measureId === child.measureId) || child as any)">
              <span class="chain-icon">{{ measureTypes.find(t => t.value === child.measureType)?.icon || '📝' }}</span>
              <span class="chain-label">{{ measureTypes.find(t => t.value === child.measureType)?.label }}</span>
              <span class="status-badge sm" :style="{ background: (measureStatusLabels[child.status]?.color || '#8e8e93') + '22', color: measureStatusLabels[child.status]?.color }">
                {{ measureStatusLabels[child.status]?.label }}
              </span>
              <span v-if="child.amountApplied" class="chain-amount">¥{{ Number(child.amountApplied).toLocaleString() }}</span>
            </div>
          </div>
          <!-- State transition buttons -->
          <div class="transition-actions" v-if="selectedMeasure.allowedTransitions?.length">
            <div class="transition-title">状态推进</div>
            <div class="transition-btns">
              <button v-for="ns in selectedMeasure.allowedTransitions" :key="ns" class="transition-btn"
                      :style="{ borderColor: measureStatusLabels[ns]?.color, color: measureStatusLabels[ns]?.color }"
                      @click="requestTransition(selectedMeasure!.measureId, ns)">
                → {{ measureStatusLabels[ns]?.label }}
              </button>
            </div>
          </div>
        </div>
        <div v-else class="detail-empty">
          <div class="empty-icon">⚖️</div>
          <div class="empty-text">选择执行措施查看详情</div>
        </div>
      </div>

      <!-- Transition confirmation modal -->
      <Teleport to="body">
        <div v-if="showTransitionModal && transitionTarget" class="modal-overlay" @click.self="cancelTransition">
          <div class="modal-card transition-modal">
            <div class="modal-title">
              {{ transitionTarget.newStatus === 'REJECTED' ? '⛔ 确认驳回' :
                 transitionTarget.newStatus === 'SUSPENDED' ? '⏸ 确认中止' :
                 transitionTarget.newStatus === 'RENEWAL_APPLIED' ? '🔄 申请续期' :
                 (transitionTarget.newStatus === 'EFFECTIVE' && transitionTarget.currentStatus === 'RENEWAL_APPLIED') ? '✅ 确认续期生效' :
                 '状态推进确认' }}
            </div>
            <div class="modal-body">
              <div class="modal-status-flow">
                <span class="msf-from" :style="{ color: measureStatusLabels[transitionTarget.currentStatus]?.color }">{{ measureStatusLabels[transitionTarget.currentStatus]?.label }}</span>
                <span class="msf-arrow">→</span>
                <span class="msf-to" :style="{ color: measureStatusLabels[transitionTarget.newStatus]?.color }">{{ measureStatusLabels[transitionTarget.newStatus]?.label }}</span>
              </div>
              <!-- Renewal days picker -->
              <div v-if="transitionTarget.newStatus === 'EFFECTIVE' && transitionTarget.currentStatus === 'RENEWAL_APPLIED'" class="modal-field">
                <label>续期天数</label>
                <input v-model.number="transitionRenewalDays" type="number" min="1" class="form-input" placeholder="续期天数" />
                <span v-if="LEGAL_DEADLINE_MAP[transitionTarget.measureType]?.renewalMaxDays" class="modal-hint">
                  法定最大: {{ LEGAL_DEADLINE_MAP[transitionTarget.measureType]?.renewalMaxDays }}天
                </span>
              </div>
              <!-- Reason input -->
              <div class="modal-field">
                <label>{{ transitionTarget.newStatus === 'REJECTED' ? '驳回原因' :
                         transitionTarget.newStatus === 'SUSPENDED' ? '中止原因' :
                         transitionTarget.newStatus === 'RENEWAL_APPLIED' ? '续期说明' : '备注' }}
                  <span v-if="['REJECTED','SUSPENDED'].includes(transitionTarget.newStatus)" class="required-mark">*</span>
                </label>
                <textarea v-model="transitionReason" class="form-input" rows="3"
                  :placeholder="transitionTarget.newStatus === 'REJECTED' ? '请填写驳回原因…' :
                               transitionTarget.newStatus === 'SUSPENDED' ? '请填写中止原因（如：当事人提出异议）…' :
                               transitionTarget.newStatus === 'RENEWAL_APPLIED' ? '续期申请说明…' : '可选备注…'">
                </textarea>
              </div>
            </div>
            <div class="modal-actions">
              <button class="btn-primary" :disabled="transitionSubmitting || (['REJECTED','SUSPENDED'].includes(transitionTarget.newStatus) && !transitionReason.trim())"
                      @click="confirmTransition">
                {{ transitionSubmitting ? '提交中...' : '确认' }}
              </button>
              <button class="btn-ghost" @click="cancelTransition">取消</button>
            </div>
          </div>
        </div>
      </Teleport>
    </template>

    <!-- ═══ Collaboration records (non-MEASURE tabs) ═══ -->
    <template v-else>
    <!-- Create/Edit form -->
    <div v-if="showCreate" class="create-panel">
      <div class="panel-title">{{ editingItem ? '✏️ 编辑记录' : '📝 新增记录' }}</div>
      <!-- Category selector -->
      <div class="cat-selector">
        <button v-for="cat in categories" :key="cat.key" class="cat-btn"
                :class="{ active: form.category === cat.key, disabled: cat.key === 'JUDGE' && !canCreateJudge }"
                :disabled="cat.key === 'JUDGE' && !canCreateJudge"
                @click="form.category = cat.key">
          <span class="cat-icon">{{ cat.icon }}</span>
          <span>{{ cat.label }}</span>
        </button>
      </div>

      <div class="dynamic-form">
        <!-- Judge fields -->
        <template v-if="form.category === 'JUDGE'">
          <div class="fg3">
            <div class="fg"><label>对接方式 <span class="req">*</span></label>
              <select v-model="form.judgeType">
                <option v-for="t in judgeTypes" :key="t.value" :value="t.value">{{ t.label }}</option>
              </select>
            </div>
            <div class="fg search-field"><label>法官/书记员 <span class="req">*</span></label>
              <input v-model="form.judgeName" placeholder="输入姓名搜索" @input="onJudgeNameInput" autocomplete="off" />
              <span v-if="selectedJudgeId" class="linked-badge" title="已关联法官目录">✓ 已关联</span>
              <ul v-if="judgeSuggestions.length > 0" class="suggest-list">
                <li v-for="j in judgeSuggestions" :key="j.judgeId" @click="pickJudge(j)">
                  <strong>{{ j.name }}</strong><span v-if="j.courtName" class="suggest-sub"> · {{ j.courtName }}</span>
                  <span v-if="j.title" class="suggest-sub"> · {{ j.title }}</span>
                </li>
              </ul>
            </div>
            <div class="fg search-field"><label>法院</label>
              <input v-model="form.courtName" placeholder="输入法院名搜索" @input="onCourtNameInput" autocomplete="off" />
              <span v-if="selectedCourtId" class="linked-badge" title="已关联法院目录">✓</span>
              <ul v-if="courtSuggestions.length > 0" class="suggest-list">
                <li v-for="c in courtSuggestions" :key="c.courtId" @click="pickCourt(c)">
                  <strong>{{ c.name }}</strong><span v-if="c.level" class="suggest-sub"> · {{ c.level }}</span>
                  <span v-if="c.province" class="suggest-sub"> · {{ c.province }}{{ c.city }}</span>
                </li>
              </ul>
            </div>
          </div>
          <div class="fg3">
            <div class="fg"><label>对接日期</label>
              <input v-model="form.occurredAt" type="datetime-local" />
            </div>
            <div class="fg"><label>地点</label>
              <input v-model="form.location" placeholder="法官办公室 / 执行指挥中心" />
            </div>
            <div class="fg"><label>下次约定</label>
              <input v-model="form.nextDate" type="date" />
            </div>
          </div>
        </template>

        <!-- Agency fields -->
        <template v-else-if="form.category === 'AGENCY'">
          <div class="fg3">
            <div class="fg"><label>单位类型 <span class="req">*</span></label>
              <select v-model="form.agencyType">
                <option v-for="t in agencyTypes" :key="t.value" :value="t.value">{{ t.label }}</option>
              </select>
            </div>
            <div class="fg"><label>单位名称 <span class="req">*</span></label>
              <input v-model="form.agencyName" placeholder="如：工商银行朝阳支行" />
            </div>
            <div class="fg"><label>事项类型</label>
              <select v-model="form.actionType">
                <option v-for="t in actionTypes" :key="t.value" :value="t.value">{{ t.label }}</option>
              </select>
            </div>
          </div>
          <div class="fg3">
            <div class="fg"><label>联系人</label>
              <input v-model="form.contactName" placeholder="对接人姓名" />
            </div>
            <div class="fg"><label>联系电话</label>
              <input v-model="form.contactPhone" placeholder="手机号" />
            </div>
            <div class="fg"><label>联络日期</label>
              <input v-model="form.occurredAt" type="datetime-local" />
            </div>
          </div>
        </template>

        <!-- Party fields -->
        <template v-else-if="form.category === 'PARTY'">
          <div class="fg3">
            <div class="fg"><label>沟通方式</label>
              <select v-model="form.partyMethod">
                <option v-for="t in partyMethods" :key="t.value" :value="t.value">{{ t.label }}</option>
              </select>
            </div>
            <div class="fg"><label>对方身份</label>
              <select v-model="form.partyRole">
                <option v-for="t in partyRoles" :key="t.value" :value="t.value">{{ t.label }}</option>
              </select>
            </div>
            <div class="fg"><label>对方姓名 <span class="req">*</span></label>
              <input v-model="form.partyName" placeholder="姓名" />
            </div>
          </div>
          <div class="fg3">
            <div class="fg"><label>沟通日期</label>
              <input v-model="form.occurredAt" type="datetime-local" />
            </div>
            <div class="fg"><label>联系电话</label>
              <input v-model="form.contactPhone" placeholder="手机号" />
            </div>
            <div class="fg"><label>下次约定</label>
              <input v-model="form.nextDate" type="date" />
            </div>
          </div>
        </template>

        <!-- Settlement fields -->
        <template v-else-if="form.category === 'SETTLEMENT'">
          <div class="fg3">
            <div class="fg"><label>轮次 <span class="req">*</span></label>
              <input v-model.number="form.settlementRound" type="number" min="1" placeholder="第几轮" />
            </div>
            <div class="fg"><label>提出方 <span class="req">*</span></label>
              <input v-model="form.settlementProposer" placeholder="我方 / 对方 / 第三方" />
            </div>
            <div class="fg"><label>当前结果</label>
              <select v-model="form.settlementOutcome">
                <option v-for="o in settlementOutcomes" :key="o.value" :value="o.value">{{ o.label }}</option>
              </select>
            </div>
          </div>
          <div class="fg-full"><label>我方条件</label>
            <textarea v-model="form.settlementOurTerms" rows="2" placeholder="我方提出的和解条件（金额、期限、方式等）"></textarea>
          </div>
          <div class="fg-full"><label>对方条件/还价</label>
            <textarea v-model="form.settlementCounterTerms" rows="2" placeholder="对方还价条件（如有）"></textarea>
          </div>
          <div class="fg3">
            <div class="fg"><label>和解总金额</label>
              <input v-model="form.settlementTotalAmount" type="number" step="0.01" placeholder="0.00" />
            </div>
            <div class="fg"><label>履行截止日</label>
              <input v-model="form.settlementDeadline" type="date" />
            </div>
            <div class="fg"><label>谈判日期</label>
              <input v-model="form.occurredAt" type="datetime-local" />
            </div>
          </div>
        </template>

        <!-- Common fields -->
        <div class="form-divider"></div>
        <div class="fg-full"><label>沟通内容 <span class="req">*</span></label>
          <textarea v-model="form.content" rows="3" placeholder="详细记录沟通/办理内容..."></textarea>
        </div>
        <div class="fg3">
          <div class="fg"><label>结果</label>
            <select v-model="form.resultStatus">
              <option v-for="s in resultStatuses" :key="s.value" :value="s.value">{{ s.label }}</option>
            </select>
          </div>
          <div class="fg"><label>结果说明</label>
            <input v-model="form.resultNote" placeholder="补充说明..." />
          </div>
          <div class="fg" v-if="form.category === 'PARTY'"><label>后续事项</label>
            <input v-model="form.followUp" placeholder="需跟进的事项" />
          </div>
          <div class="fg" v-else></div>
        </div>
        <div class="auto-title">
          自动标题: <strong>{{ autoTitle() }}</strong>
        </div>

        <!-- 关联资源折叠区 -->
        <div class="form-divider"></div>
        <div class="resource-toggle" @click="showResourcePicker = !showResourcePicker; if(showResourcePicker) fetchResources()">
          <span class="resource-toggle-icon">{{ showResourcePicker ? '▼' : '▶' }}</span>
          <span>🔗 关联资源</span>
          <span class="resource-count" v-if="pickedDocIds.length + pickedFundIds.length + pickedEvidenceIds.length">
            ({{ pickedDocIds.length + pickedFundIds.length + pickedEvidenceIds.length }})
          </span>
        </div>
        <div v-if="showResourcePicker" class="resource-picker">
          <div v-if="resourcesLoading" class="resource-loading">加载关联资源...</div>
          <template v-else>
            <!-- Documents -->
            <div class="resource-group" v-if="availableDocs.length">
              <div class="resource-group-label">📄 文书 ({{ pickedDocIds.length }}/{{ availableDocs.length }})</div>
              <div class="resource-chips">
                <label v-for="d in availableDocs" :key="d.id" class="resource-chip" :class="{ selected: pickedDocIds.includes(d.id) }">
                  <input type="checkbox" :value="d.id" v-model="pickedDocIds" hidden />
                  <span>{{ d.title }}</span>
                  <span v-if="d.type" class="chip-type">{{ d.type }}</span>
                </label>
              </div>
            </div>
            <!-- Funds -->
            <div class="resource-group" v-if="availableFunds.length">
              <div class="resource-group-label">💰 款项 ({{ pickedFundIds.length }}/{{ availableFunds.length }})</div>
              <div class="resource-chips">
                <label v-for="f in availableFunds" :key="f.id" class="resource-chip" :class="{ selected: pickedFundIds.includes(f.id) }">
                  <input type="checkbox" :value="f.id" v-model="pickedFundIds" hidden />
                  <span>{{ f.title }}</span>
                  <span v-if="f.amount" class="chip-amount">¥{{ f.amount }}</span>
                </label>
              </div>
            </div>
            <!-- Evidences -->
            <div class="resource-group" v-if="availableEvidences.length">
              <div class="resource-group-label">📋 证据 ({{ pickedEvidenceIds.length }}/{{ availableEvidences.length }})</div>
              <div class="resource-chips">
                <label v-for="ev in availableEvidences" :key="ev.id" class="resource-chip" :class="{ selected: pickedEvidenceIds.includes(ev.id) }">
                  <input type="checkbox" :value="ev.id" v-model="pickedEvidenceIds" hidden />
                  <span>{{ ev.title }}</span>
                  <span v-if="ev.type" class="chip-type">{{ ev.type }}</span>
                </label>
              </div>
            </div>
            <div v-if="!availableDocs.length && !availableFunds.length && !availableEvidences.length" class="resource-empty">
              当前案件暂无可关联资源
            </div>
          </template>
        </div>
      </div>

      <!-- 附件上传区 -->
      <div class="form-divider"></div>
      <div class="attachment-section">
        <div class="attachment-header">
          <span>📎 附件资料</span>
          <span class="attachment-hint">支持图片、PDF、Word等文件，单个不超过50MB</span>
        </div>
        <div class="attachment-upload-area">
          <label class="attachment-upload-btn">
            <input type="file" multiple hidden @change="onAttachmentSelect" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.zip,.rar" />
            <span>+ 选择文件</span>
          </label>
        </div>
        <div v-if="attachmentError" class="attachment-error">{{ attachmentError }}</div>
        <!-- Uploaded files (already on server) -->
        <div v-if="uploadedAttachments.length" class="attachment-list">
          <div v-for="(a, idx) in uploadedAttachments" :key="'u-'+a.fileId" class="attachment-item uploaded">
            <span class="att-icon">✅</span>
            <span class="att-name">{{ a.fileName }}</span>
            <span class="att-size">{{ formatFileSize(a.fileSize) }}</span>
            <button class="att-remove" @click="removeUploadedAttachment(idx)" title="移除">×</button>
          </div>
        </div>
        <!-- Pending files (not yet uploaded) -->
        <div v-if="pendingAttachments.length" class="attachment-list">
          <div v-for="(f, idx) in pendingAttachments" :key="'p-'+idx" class="attachment-item pending">
            <span class="att-icon">📄</span>
            <span class="att-name">{{ f.name }}</span>
            <span class="att-size">{{ formatFileSize(f.size) }}</span>
            <button class="att-remove" @click="removePendingAttachment(idx)" title="移除">×</button>
          </div>
        </div>
        <div v-if="attachmentUploading" class="attachment-uploading">⏳ 正在上传附件...</div>
      </div>

      <!-- P1-D: Client visibility -->
      <div class="form-section client-visible-section">
        <label class="toggle-label">
          <input type="checkbox" v-model="form.clientVisible" />
          <span class="toggle-text">👁️ 对委托人可见</span>
        </label>
        <div v-if="form.clientVisible" class="client-summary-wrap">
          <label class="f-label">客户可见摘要 <span class="hint">（脱敏后展示给委托人）</span></label>
          <textarea v-model="form.clientSummary" rows="2" class="f-input" placeholder="请填写可对客户展示的进展摘要…"></textarea>
        </div>
      </div>

      <div class="create-actions">
        <button class="btn-primary" :disabled="creating" @click="editingItem ? handleUpdate() : handleCreate()">
          {{ creating ? '提交中...' : editingItem ? '✓ 更新记录' : '✓ 保存记录' }}
        </button>
        <button class="btn-ghost" @click="showCreate = false; editingItem = null">取消</button>
      </div>
    </div>

    <div v-if="loading" class="loading-state">加载中...</div>

    <!-- Split layout -->
    <div v-else class="collab-split">
      <!-- LEFT: list -->
      <div class="collab-list">
        <div v-if="!filteredItems.length" class="list-empty">
          {{ activeTab === 'ALL' ? '暂无协作记录' : `暂无${catMap[activeTab]?.label || ''}记录` }}
        </div>
        <div v-for="it in filteredItems" :key="it.collabId"
             class="list-item" :class="{ active: selectedItem?.collabId === it.collabId }"
             @click="selectItem(it)">
          <div class="item-top">
            <span class="item-cat-icon">{{ catMap[it.category]?.icon || '📋' }}</span>
            <span class="item-title">{{ it.title || '无标题' }}</span>
            <span class="item-date">{{ fmtDate(it.occurredAt) }}</span>
          </div>
          <div class="item-bottom">
            <span class="item-org" v-if="it.contactOrg">{{ it.contactOrg }}</span>
            <span class="item-name" v-if="it.contactName">{{ it.contactName }}</span>
            <span class="item-status" :style="{ color: resultStatusMap[it.resultStatus]?.color || '#aaa' }">
              {{ resultStatusMap[it.resultStatus]?.label || it.resultStatus }}
            </span>
            <span v-if="it.clientVisible" class="client-badge" title="委托人可见">👁️</span>
          </div>
          <div class="item-next" v-if="it.nextDate">
            📅 下次: {{ it.nextDate }}
          </div>
        </div>
      </div>

      <!-- RIGHT: detail -->
      <div class="collab-detail">
        <template v-if="selectedItem">
          <div class="detail-header">
            <div class="detail-header-top">
              <div>
                <span class="detail-cat">{{ catMap[selectedItem.category]?.icon }} {{ catMap[selectedItem.category]?.label }}</span>
                <h4>{{ selectedItem.title }}</h4>
              </div>
              <div class="detail-actions">
                <button class="btn-edit" @click="startEdit(selectedItem!)" title="编辑">✏️ 编辑</button>
                <button class="btn-delete" @click="requestDelete(selectedItem!.collabId)" title="删除">🗑 删除</button>
              </div>
            </div>
            <span class="detail-status" :style="{ color: resultStatusMap[selectedItem.resultStatus]?.color }">
              {{ resultStatusMap[selectedItem.resultStatus]?.label || selectedItem.resultStatus }}
            </span>
          </div>

          <div class="detail-meta">
            <span v-if="selectedItem.contactName">👤 {{ selectedItem.contactName }}</span>
            <span v-if="selectedItem.contactOrg">🏢 {{ selectedItem.contactOrg }}</span>
            <span v-if="selectedItem.contactPhone">📞 {{ selectedItem.contactPhone }}</span>
            <span v-if="selectedItem.judgeId" class="linked-tag clickable" @click="openJudgeProfile(selectedItem!.judgeId!)">🔗 法官画像</span>
            <span v-if="selectedItem.courtId" class="linked-tag clickable" @click="openCourtProfile(selectedItem!.courtId!)">🏛 法院画像</span>
            <span>📅 {{ fmtDateTime(selectedItem.occurredAt) }}</span>
            <span>✍ {{ selectedItem.createdBy }}</span>
          </div>

          <!-- Category-specific fields -->
          <div class="detail-extra" v-if="selectedItem.detailJson">
            <template v-if="selectedItem.category === 'JUDGE'">
              <div class="extra-item" v-if="selectedItem.detailJson.location">📍 地点: {{ selectedItem.detailJson.location }}</div>
            </template>
            <template v-else-if="selectedItem.category === 'AGENCY'">
              <div class="extra-item" v-if="selectedItem.detailJson.agencyType">
                📌 类型: {{ agencyTypes.find(t => t.value === selectedItem!.detailJson.agencyType)?.label }}
              </div>
              <div class="extra-item" v-if="selectedItem.detailJson.actionType">
                ⚡ 事项: {{ actionTypes.find(t => t.value === selectedItem!.detailJson.actionType)?.label }}
              </div>
            </template>
            <template v-else-if="selectedItem.category === 'PARTY'">
              <div class="extra-item" v-if="selectedItem.detailJson.partyRole">
                🏷 身份: {{ partyRoles.find(t => t.value === selectedItem!.detailJson.partyRole)?.label }}
              </div>
              <div class="extra-item" v-if="selectedItem.detailJson.method">
                📱 方式: {{ partyMethods.find(t => t.value === selectedItem!.detailJson.method)?.label }}
              </div>
            </template>
            <template v-else-if="selectedItem.category === 'SETTLEMENT'">
              <div class="extra-item" v-if="selectedItem.detailJson.roundNo">
                🔄 第 {{ selectedItem.detailJson.roundNo }} 轮
              </div>
              <div class="extra-item" v-if="selectedItem.detailJson.proposer">
                👤 提出方: {{ selectedItem.detailJson.proposer }}
              </div>
              <div class="extra-item" v-if="selectedItem.detailJson.outcome">
                📊 结果: <span class="settle-outcome-chip" :class="'outcome-' + selectedItem.detailJson.outcome">{{ settlementOutcomeMap[selectedItem.detailJson.outcome as string]?.label || selectedItem.detailJson.outcome }}</span>
              </div>
              <div class="extra-item" v-if="selectedItem.detailJson.totalAmount">
                💰 和解金额: ¥{{ Number(selectedItem.detailJson.totalAmount).toLocaleString() }}
              </div>
              <div class="extra-item" v-if="selectedItem.detailJson.deadline">
                📅 履行截止: {{ selectedItem.detailJson.deadline }}
              </div>
              <div class="extra-item terms-block" v-if="selectedItem.detailJson.ourTerms">
                <strong>📋 我方条件:</strong><br/>{{ selectedItem.detailJson.ourTerms }}
              </div>
              <div class="extra-item terms-block" v-if="selectedItem.detailJson.counterTerms">
                <strong>📋 对方条件:</strong><br/>{{ selectedItem.detailJson.counterTerms }}
              </div>
            </template>
          </div>

          <!-- P1-D: Client visibility indicator -->
          <div class="client-visible-info" v-if="selectedItem.clientVisible">
            <span class="cv-badge">👁️ 委托人可见</span>
            <span class="cv-summary" v-if="selectedItem.clientSummary">摘要: {{ selectedItem.clientSummary }}</span>
          </div>

          <div class="detail-content">
            <h5>沟通/办理内容</h5>
            <p>{{ selectedItem.content || '暂无内容' }}</p>
          </div>

          <div class="detail-result" v-if="selectedItem.resultNote">
            <h5>结果说明</h5>
            <p>{{ selectedItem.resultNote }}</p>
          </div>

          <div class="detail-followup" v-if="selectedItem.detailJson?.followUp">
            <span class="followup-tag">📌 后续事项</span>
            {{ selectedItem.detailJson.followUp }}
          </div>

          <div class="detail-next" v-if="selectedItem.nextDate">
            <span class="next-tag">📅 下次约定</span>
            {{ selectedItem.nextDate }}
          </div>

          <div class="detail-updated" v-if="selectedItem.updatedAt && selectedItem.updatedAt !== selectedItem.createdAt">
            <span>最近编辑: {{ fmtDateTime(selectedItem.updatedAt) }}</span>
          </div>

          <!-- Linked resources cards -->
          <div class="linked-resources" v-if="(selectedItem.relatedDocumentIds?.length || 0) + (selectedItem.relatedFundIds?.length || 0) + (selectedItem.relatedEvidenceIds?.length || 0) > 0">
            <h5>🔗 关联资源</h5>
            <div class="resource-cards">
              <div v-for="did in selectedItem.relatedDocumentIds || []" :key="'d-'+did" class="resource-card doc">
                <span class="rc-icon">📄</span><span class="rc-label">{{ did }}</span>
              </div>
              <div v-for="fid in selectedItem.relatedFundIds || []" :key="'f-'+fid" class="resource-card fund">
                <span class="rc-icon">💰</span><span class="rc-label">{{ fid }}</span>
              </div>
              <div v-for="eid in selectedItem.relatedEvidenceIds || []" :key="'e-'+eid" class="resource-card evidence">
                <span class="rc-icon">📋</span><span class="rc-label">{{ eid }}</span>
              </div>
            </div>
          </div>

          <!-- Attachments display -->
          <div class="detail-attachments" v-if="detailAttachments.length">
            <h5>📎 附件资料 ({{ detailAttachments.length }})</h5>
            <div class="att-cards">
              <div v-for="a in detailAttachments" :key="a.fileId" class="att-card" @click="downloadAttachment(a.fileId)" title="点击下载">
                <span class="att-card-icon">{{ a.contentType?.startsWith('image/') ? '🖼️' : a.fileName?.endsWith('.pdf') ? '📕' : '📄' }}</span>
                <div class="att-card-info">
                  <span class="att-card-name">{{ a.fileName }}</span>
                  <span class="att-card-size">{{ formatFileSize(a.fileSize) }}</span>
                </div>
                <span class="att-card-dl">⬇</span>
              </div>
            </div>
          </div>

          <!-- P1-B: Follow-up chain timeline -->
          <div class="follow-up-section">
            <div class="fu-header">
              <h5>🔗 跟进链 <span class="fu-count" v-if="followUps.length">({{ followUps.length }})</span></h5>
              <button class="btn-sm" @click="showFollowUpForm = !showFollowUpForm">{{ showFollowUpForm ? '取消' : '+ 新增跟进' }}</button>
            </div>

            <!-- Create follow-up form -->
            <div v-if="showFollowUpForm" class="fu-form">
              <div class="fu-form-row">
                <input v-model="fuForm.actionRequired" placeholder="跟进事项描述 *" class="input-full" />
              </div>
              <div class="fu-form-row fu-form-grid">
                <div>
                  <label>截止日期</label>
                  <input v-model="fuForm.dueDate" type="date" />
                </div>
                <div>
                  <label>指派人</label>
                  <input v-model="fuForm.assignedToName" placeholder="姓名" />
                </div>
                <div>
                  <label>优先级</label>
                  <select v-model="fuForm.priority">
                    <option value="LOW">⚪ 低</option>
                    <option value="NORMAL">🔵 普通</option>
                    <option value="HIGH">🟠 高</option>
                    <option value="URGENT">🔴 紧急</option>
                  </select>
                </div>
              </div>
              <button class="btn-primary-sm" :disabled="fuCreating || !fuForm.actionRequired" @click="handleCreateFollowUp">
                {{ fuCreating ? '创建中...' : '创建跟进' }}
              </button>
            </div>

            <!-- Timeline -->
            <div v-if="followUpsLoading" class="fu-loading">加载中...</div>
            <div v-else-if="followUps.length === 0 && !showFollowUpForm" class="fu-empty">暂无跟进记录</div>
            <div v-else class="fu-timeline">
              <div v-for="fu in followUps" :key="fu.followUpId"
                   class="fu-item" :class="[fu.status.toLowerCase(), fu.priority.toLowerCase()]">
                <div class="fu-dot" :style="{ background: fuStatusLabels[fu.status]?.color || '#888' }"></div>
                <div class="fu-content">
                  <div class="fu-top">
                    <span class="fu-status-badge" :style="{ color: fuStatusLabels[fu.status]?.color }">
                      {{ fuStatusLabels[fu.status]?.icon }} {{ fuStatusLabels[fu.status]?.label }}
                    </span>
                    <span class="fu-priority" v-if="fu.priority !== 'NORMAL'" :style="{ color: priorityLabels[fu.priority]?.color }">
                      {{ priorityLabels[fu.priority]?.icon }} {{ priorityLabels[fu.priority]?.label }}
                    </span>
                    <span class="fu-date">{{ fmtDateTime(fu.createdAt) }}</span>
                  </div>
                  <div class="fu-action">{{ fu.actionRequired }}</div>
                  <div class="fu-meta">
                    <span v-if="fu.assignedToName">👤 {{ fu.assignedToName }}</span>
                    <span v-if="fu.dueDate" :class="{ 'text-warn': fu.status === 'OVERDUE' }">📅 截止: {{ fu.dueDate }}</span>
                    <span v-if="fu.completedAt">✅ 完成于: {{ fmtDateTime(fu.completedAt) }}</span>
                  </div>
                  <div class="fu-result" v-if="fu.resultNote">📝 {{ fu.resultNote }}</div>
                  <div class="fu-actions" v-if="fu.status === 'PENDING' || fu.status === 'OVERDUE'">
                    <button class="btn-sm success" @click="handleCompleteFollowUp(fu)">✅ 完成</button>
                    <button class="btn-sm ghost" @click="handleCancelFollowUp(fu)">取消</button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- P1-F: Settlement Compliance Plans -->
          <div v-if="selectedItem.category === 'SETTLEMENT'" class="compliance-section">
            <div class="comp-header">
              <h5>📋 履行计划 <span class="comp-count" v-if="compliancePlans.length">({{ compliancePlans.length }}期)</span></h5>
              <div class="comp-header-actions">
                <button class="btn-sm warn" @click="checkOverdue" title="检查逾期并生成预警">🔍 检查逾期</button>
                <button class="btn-sm" @click="showComplianceForm = !showComplianceForm">{{ showComplianceForm ? '取消' : '+ 创建履行计划' }}</button>
              </div>
            </div>

            <!-- Summary strip -->
            <div v-if="compliancePlans.length" class="comp-summary">
              <span class="comp-kpi">💰 总额: ¥{{ complianceSummary.totalAmount.toLocaleString() }}</span>
              <span class="comp-kpi paid">✅ 已到账: ¥{{ complianceSummary.paidAmount.toLocaleString() }}</span>
              <span class="comp-kpi warn" v-if="complianceSummary.overdueCount">⚠ 逾期: {{ complianceSummary.overdueCount }}期</span>
              <span class="comp-kpi">⏳ 待履行: {{ complianceSummary.pendingCount }}期</span>
            </div>

            <!-- Create form -->
            <div v-if="showComplianceForm" class="comp-form">
              <div class="comp-form-title">分期履行计划</div>
              <div v-for="(inst, idx) in compForm.installments" :key="idx" class="comp-inst-row">
                <span class="comp-inst-no">第{{ inst.installmentNo }}期</span>
                <input v-model="inst.dueDate" type="date" class="comp-input" placeholder="到期日" />
                <input v-model="inst.amount" type="number" step="0.01" class="comp-input" placeholder="金额" />
                <input v-model="inst.note" class="comp-input comp-note" placeholder="备注" />
                <button v-if="compForm.installments.length > 1" class="btn-sm danger" @click="removeCompInstallment(idx)">✕</button>
              </div>
              <div class="comp-form-actions">
                <button class="btn-sm" @click="addCompInstallment">+ 增加一期</button>
                <button class="btn-primary btn-sm" :disabled="complianceCreating" @click="createCompliancePlans">
                  {{ complianceCreating ? '创建中...' : '确认创建' }}
                </button>
              </div>
            </div>

            <!-- Plan list -->
            <div v-if="complianceLoading" class="comp-loading">加载履行计划...</div>
            <div v-else-if="compliancePlans.length" class="comp-timeline">
              <div v-for="plan in compliancePlans" :key="plan.id" class="comp-item" :class="'comp-' + plan.status.toLowerCase()">
                <div class="comp-item-header">
                  <span class="comp-item-no">第{{ plan.installmentNo }}期</span>
                  <span class="comp-status-chip" :style="{ background: complianceStatusMap[plan.status]?.color || '#8e8e93' }">
                    {{ complianceStatusMap[plan.status]?.label || plan.status }}
                  </span>
                </div>
                <div class="comp-item-body">
                  <span>📅 {{ plan.dueDate }}</span>
                  <span>💰 ¥{{ Number(plan.amount).toLocaleString() }}</span>
                  <span v-if="plan.paidDate">✅ {{ plan.paidDate }} 到账 ¥{{ Number(plan.paidAmount || 0).toLocaleString() }}</span>
                  <span v-if="plan.note" class="comp-note-text">📝 {{ plan.note }}</span>
                </div>
                <div class="comp-item-actions" v-if="plan.status === 'PENDING' || plan.status === 'OVERDUE'">
                  <button class="btn-sm success" @click="markCompliancePaid(plan)">💰 确认到账</button>
                </div>
                <div class="comp-item-alert" v-if="plan.alertTaskId">
                  ⚠️ 已生成逾期预警任务
                </div>
              </div>
            </div>
            <div v-else-if="!showComplianceForm" class="comp-empty">
              暂无履行计划。如已达成和解，可创建分期履行计划进行跟踪。
            </div>
          </div>
        </template>

        <!-- Delete confirmation overlay -->
        <div v-if="deleteConfirmId" class="delete-confirm-overlay" @click.self="deleteConfirmId = null">
          <div class="delete-confirm-dialog">
            <div class="delete-confirm-icon">⚠️</div>
            <div class="delete-confirm-title">确认删除</div>
            <div class="delete-confirm-msg">该协作记录删除后不可恢复，是否继续？</div>
            <div class="delete-confirm-actions">
              <button class="btn-danger" :disabled="deleting" @click="confirmDelete">
                {{ deleting ? '删除中...' : '确认删除' }}
              </button>
              <button class="btn-ghost" @click="deleteConfirmId = null">取消</button>
            </div>
          </div>
        </div>

        <!-- Judge match confirmation overlay -->
        <div v-if="showJudgeMatch" class="delete-confirm-overlay" @click.self="showJudgeMatch = false">
          <div class="judge-match-dialog">
            <div class="judge-match-title">发现相似法官</div>
            <div class="judge-match-hint">以下法官与输入的"{{ pendingJudgeAction?.name }}"相似，是否为同一人？</div>
            <ul class="judge-match-list">
              <li v-for="j in judgeMatchCandidates" :key="j.judgeId" @click="confirmJudgeMatch(j)">
                <strong>{{ j.name }}</strong>
                <span v-if="j.courtName"> · {{ j.courtName }}</span>
                <span v-if="j.title"> · {{ j.title }}</span>
                <span class="match-select">选择 ›</span>
              </li>
            </ul>
            <div class="judge-match-actions">
              <button class="btn-primary-sm" @click="createNewJudgeFromMatch">都不是，新建联系人</button>
              <button class="btn-ghost" @click="showJudgeMatch = false">取消</button>
            </div>
          </div>
        </div>

        <div v-else class="detail-empty">
          <div class="empty-icon">🤝</div>
          <div>选择一条记录查看详情</div>
          <div class="hint">或点击"+ 新增"创建新的协作记录</div>
        </div>
      </div>
    </div>
    </template>

    <!-- P0-D: Profile overlay -->
    <div v-if="showProfile" class="profile-overlay" @click.self="showProfile = false">
      <div class="profile-panel">
        <div class="profile-header">
          <span class="profile-type-badge">{{ profileType === 'judge' ? '🏛 法官画像' : profileType === 'court' ? '🏢 法院画像' : '👤 当事人画像' }}</span>
          <button class="profile-close" @click="showProfile = false">✕</button>
        </div>
        <div v-if="profileLoading" class="profile-loading">加载中...</div>
        <div v-else-if="!profileData" class="profile-empty">暂无画像数据</div>
        <template v-else>
          <!-- Judge profile -->
          <template v-if="profileType === 'judge'">
            <div class="profile-name">{{ profileData.name }}</div>
            <div class="profile-info">
              <span v-if="profileData.courtName">🏢 {{ profileData.courtName }}</span>
              <span v-if="profileData.division">📁 {{ profileData.division }}</span>
              <span v-if="profileData.title">🏷 {{ profileData.title }}</span>
              <span v-if="profileData.phone">📞 {{ profileData.phone }}</span>
            </div>
            <div class="profile-tags" v-if="profileData.styleTags?.length">
              <span v-for="t in profileData.styleTags" :key="t" class="style-tag">{{ t }}</span>
            </div>
            <div class="profile-tags" v-if="profileData.tags?.length">
              <span v-for="t in profileData.tags" :key="t" class="manual-tag">{{ t }}</span>
            </div>
            <div class="profile-stats">
              <div class="ps-item"><div class="ps-val">{{ profileData.stats?.totalRecords || 0 }}</div><div class="ps-lbl">对接次数</div></div>
              <div class="ps-item"><div class="ps-val">{{ profileData.stats?.caseCount || 0 }}</div><div class="ps-lbl">涉及案件</div></div>
              <div class="ps-item"><div class="ps-val">{{ profileData.stats?.avgResponseDays || '-' }}</div><div class="ps-lbl">平均响应(天)</div></div>
            </div>
            <div class="profile-section" v-if="profileData.typeDistribution?.length">
              <div class="ps-title">对接方式分布</div>
              <div class="dist-bars">
                <div v-for="d in profileData.typeDistribution" :key="d.type" class="dist-row">
                  <span class="dist-label">{{ d.type }}</span>
                  <div class="dist-bar"><div class="dist-fill" :style="{ width: Math.min(100, (d.count / (profileData.stats?.totalRecords || 1)) * 100) + '%' }"></div></div>
                  <span class="dist-count">{{ d.count }}</span>
                </div>
              </div>
            </div>
            <div class="profile-section" v-if="profileData.statusDistribution?.length">
              <div class="ps-title">结果状态分布</div>
              <div class="dist-bars">
                <div v-for="s in profileData.statusDistribution" :key="s.status" class="dist-row">
                  <span class="dist-label">{{ s.status }}</span>
                  <div class="dist-bar"><div class="dist-fill status-fill" :style="{ width: Math.min(100, (s.count / (profileData.stats?.totalRecords || 1)) * 100) + '%' }"></div></div>
                  <span class="dist-count">{{ s.count }}</span>
                </div>
              </div>
            </div>
            <div class="profile-section" v-if="profileData.recentRecords?.length">
              <div class="ps-title">最近记录</div>
              <div class="recent-list">
                <div v-for="r in profileData.recentRecords" :key="r.collabId" class="recent-item">
                  <span class="recent-title">{{ r.title }}</span>
                  <span class="recent-date">{{ r.occurredAt?.substring(0,10) }}</span>
                </div>
              </div>
            </div>
            <div class="profile-section" v-if="profileData.stats?.firstContact">
              <div class="ps-title">时间线</div>
              <div class="profile-info">
                <span>首次联络: {{ profileData.stats.firstContact?.substring(0,10) }}</span>
                <span>最近联络: {{ profileData.stats.lastContact?.substring(0,10) }}</span>
              </div>
            </div>
          </template>

          <!-- Court profile -->
          <template v-else-if="profileType === 'court'">
            <div class="profile-name">{{ profileData.name }}</div>
            <div class="profile-info">
              <span v-if="profileData.level">📊 {{ profileData.level }}</span>
              <span v-if="profileData.province">📍 {{ profileData.province }}{{ profileData.city }}</span>
            </div>
            <div class="profile-stats">
              <div class="ps-item"><div class="ps-val">{{ profileData.stats?.totalRecords || 0 }}</div><div class="ps-lbl">协作记录</div></div>
              <div class="ps-item"><div class="ps-val">{{ profileData.stats?.caseCount || 0 }}</div><div class="ps-lbl">涉及案件</div></div>
              <div class="ps-item"><div class="ps-val">{{ profileData.stats?.judgeCount || 0 }}</div><div class="ps-lbl">关联法官</div></div>
            </div>
            <div class="profile-section" v-if="profileData.judges?.length">
              <div class="ps-title">法官列表</div>
              <div class="judge-list">
                <div v-for="j in profileData.judges" :key="j.judgeId" class="judge-card" @click="openJudgeProfile(j.judgeId)">
                  <span class="jc-name">{{ j.name }}</span>
                  <span v-if="j.title" class="jc-title">{{ j.title }}</span>
                  <span v-if="j.division" class="jc-div">{{ j.division }}</span>
                </div>
              </div>
            </div>
          </template>
        </template>
      </div>
    </div>
  </div>

  <!-- P1-C: Deadline suggestion popup -->
  <div v-if="showDeadlineSuggestions" class="dl-overlay" @click.self="showDeadlineSuggestions = false">
    <div class="dl-panel">
      <div class="dl-header">
        <span class="dl-icon">⏰</span>
        <h4>法律期限建议</h4>
        <span class="dl-sub">基于本次协作记录，系统建议添加以下期限提醒</span>
      </div>
      <div class="dl-list">
        <div v-for="item in deadlineSuggestions" :key="item.id" class="dl-item">
          <div class="dl-row">
            <span class="dl-name">{{ item.deadlineName }}</span>
            <span class="dl-days">{{ item.deadlineDays }}天</span>
            <span class="dl-priority" :class="item.priority.toLowerCase()">{{ { LOW: '低', NORMAL: '普通', HIGH: '高', URGENT: '紧急' }[item.priority] }}</span>
          </div>
          <p class="dl-desc" v-if="item.deadlineDesc">{{ item.deadlineDesc }}</p>
        </div>
      </div>
      <div class="dl-actions">
        <button class="btn-secondary" @click="showDeadlineSuggestions = false">暂不添加</button>
        <button class="btn-primary" @click="showDeadlineSuggestions = false">知道了</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.collab-center { display: flex; flex-direction: column; height: 100%; gap: 12px; color: var(--wb-text-body, #344054); }

/* Stats */
.stats-bar { display: flex; gap: 8px; flex-wrap: wrap; }
.stat-card { flex: 1; min-width: 80px; background: var(--color-surface, #1e1e1e); border: 1px solid var(--color-border, #333); border-radius: 10px; padding: 10px 14px; text-align: center; }
.stat-value { font-size: 20px; font-weight: 800; font-family: 'SF Mono', monospace; }
.stat-label { font-size: 10px; color: var(--color-text-secondary, #aaa); margin-top: 2px; }
.stat-card.warn .stat-value { color: #ff9500; }
.stat-card.info .stat-value { color: #007aff; }

/* Tabs */
.tab-bar { display: flex; gap: 4px; align-items: center; padding: 6px; background: var(--wb-content-surface, #fff); border-radius: 8px; border: 1px solid var(--wb-border, #e4e7ec); box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.tab-btn { padding: 6px 14px; background: transparent; border: 1px solid transparent; border-radius: 6px; color: var(--wb-text-muted, #667085); font-size: 12px; font-weight: 600; cursor: pointer; transition: all 0.15s; white-space: nowrap; }
.tab-btn:hover { background: var(--wb-row-hover, #f9fafb); color: var(--wb-text-strong, #101828); }
.tab-btn.active { background: var(--wb-primary, #0f4c81); color: #fff; }

/* Create form */
.create-panel { background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 12px; padding: 16px; max-height: 50vh; overflow-y: auto; }
.cat-selector { display: flex; gap: 6px; margin-bottom: 12px; }
.cat-btn { display: flex; align-items: center; gap: 5px; background: var(--color-bg, #121212); border: 2px solid transparent; border-radius: 8px; padding: 8px 16px; cursor: pointer; font-size: 13px; color: var(--color-text, #fff); transition: all 0.2s; font-weight: 600; }
.cat-btn:hover { border-color: var(--color-border, #444); }
.cat-btn.active { border-color: var(--color-primary, #5856d6); background: rgba(88,86,214,0.12); }
.cat-btn.disabled { opacity: 0.35; cursor: not-allowed; }
.cat-icon { font-size: 18px; }

.form-divider { height: 1px; background: var(--color-border, #333); margin: 12px 0; }
.dynamic-form { display: flex; flex-direction: column; }
.fg3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; margin-bottom: 10px; }
.fg { display: flex; flex-direction: column; gap: 3px; }
.fg-full { display: flex; flex-direction: column; gap: 3px; margin-bottom: 10px; }
.fg label, .fg-full label { font-size: 11px; color: var(--color-text-secondary, #aaa); font-weight: 600; }
.req { color: #ff3b30; }
.fg input, .fg select, .fg-full input, .fg-full textarea {
  padding: 7px 10px; border: 1px solid var(--color-border, #333); border-radius: 6px;
  background: var(--color-bg, #121212); color: var(--color-text, #fff); font-size: 13px;
}
.fg input:focus, .fg select:focus, .fg-full input:focus, .fg-full textarea:focus { border-color: var(--color-primary, #5856d6); outline: none; }
.fg-full textarea { font-family: inherit; resize: vertical; }
.auto-title { font-size: 12px; color: var(--color-text-secondary, #aaa); padding: 4px 0; }
.auto-title strong { color: var(--color-primary, #5856d6); }
.create-actions { display: flex; gap: 10px; margin-top: 8px; }

/* Buttons */
.btn-primary { padding: 6px 14px; border: none; border-radius: 6px; background: var(--color-primary, #5856d6); color: #fff; font-size: 12px; font-weight: 600; cursor: pointer; }
.btn-primary:hover { filter: brightness(1.1); }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
.btn-ghost { padding: 6px 14px; border: 1px solid var(--color-border, #333); border-radius: 6px; background: transparent; color: var(--color-text, #fff); font-size: 12px; cursor: pointer; }

.error-banner { background: rgba(255,59,48,0.1); color: #ff3b30; padding: 8px 12px; border-radius: 8px; font-size: 12px; }
.loading-state { text-align: center; padding: 40px; color: var(--color-text-secondary, #aaa); }

/* Split layout */
.collab-split { display: flex; flex: 1; gap: 1px; background: var(--wb-border, #e4e7ec); border-radius: 12px; overflow: hidden; min-height: 0; }
.collab-list { width: 320px; min-width: 280px; background: var(--wb-content-surface, #fff); overflow-y: auto; padding: 6px; flex-shrink: 0; }
.collab-detail { flex: 1; background: var(--wb-content-surface, #fff); padding: 16px; overflow-y: auto; }

/* List items */
.list-empty { text-align: center; padding: 40px; color: var(--color-text-secondary, #aaa); font-size: 13px; }
.list-item { padding: 10px 12px; border-radius: 8px; cursor: pointer; transition: background 0.15s; border-left: 3px solid transparent; margin-bottom: 2px; }
.list-item:hover { background: var(--wb-row-hover, #f9fafb); }
.list-item.active { background: rgba(15, 76, 129, 0.08); border-left-color: var(--wb-primary, #0f4c81); }
.item-top { display: flex; align-items: center; gap: 6px; margin-bottom: 4px; }
.item-cat-icon { font-size: 14px; }
.item-title { flex: 1; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.item-date { font-size: 10px; color: var(--color-text-secondary, #aaa); flex-shrink: 0; }
.item-bottom { display: flex; gap: 6px; font-size: 11px; color: var(--color-text-secondary, #aaa); }
.item-org { background: rgba(255,255,255,0.06); padding: 1px 6px; border-radius: 3px; }
.item-name { white-space: nowrap; }
.item-status { margin-left: auto; font-weight: 600; flex-shrink: 0; }
.item-next { font-size: 10px; color: #007aff; margin-top: 3px; }

/* Detail */
.detail-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; color: var(--color-text-secondary, #aaa); }
.empty-icon { font-size: 48px; margin-bottom: 8px; }
.hint { font-size: 12px; opacity: 0.6; margin-top: 4px; }

.detail-header { margin-bottom: 12px; }
.detail-cat { font-size: 12px; color: var(--color-text-secondary, #aaa); }
.detail-header h4 { font-size: 16px; font-weight: 700; margin: 4px 0; }
.detail-status { font-size: 12px; font-weight: 700; }

.detail-meta { display: flex; gap: 12px; flex-wrap: wrap; font-size: 12px; color: var(--color-text-secondary, #aaa); margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid var(--color-border, #333); }

.detail-extra { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; }
.extra-item { font-size: 12px; color: var(--color-text-secondary, #aaa); padding: 4px 8px; background: rgba(255,255,255,0.03); border-radius: 4px; }

.detail-content { margin-bottom: 12px; }
.detail-content h5 { font-size: 11px; color: var(--color-text-secondary, #aaa); font-weight: 700; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.5px; }
.detail-content p { font-size: 13px; line-height: 1.7; white-space: pre-wrap; }

.detail-result { margin-bottom: 12px; background: rgba(255,255,255,0.02); padding: 10px; border-radius: 6px; }
.detail-result h5 { font-size: 11px; color: var(--color-text-secondary, #aaa); font-weight: 700; margin-bottom: 4px; }
.detail-result p { font-size: 13px; }

.detail-followup { font-size: 12px; color: #f59e0b; background: rgba(245,158,11,0.08); padding: 8px 12px; border-radius: 6px; margin-bottom: 8px; }
.followup-tag { font-weight: 700; margin-right: 4px; }

.detail-next { font-size: 12px; color: #007aff; background: rgba(0,122,255,0.08); padding: 8px 12px; border-radius: 6px; }
.next-tag { font-weight: 700; margin-right: 4px; }

/* P0-A: Edit/Delete/Sort/Filter additions */
.panel-title { font-size: 14px; font-weight: 700; margin-bottom: 10px; color: var(--color-text, #fff); }
.tab-controls { display: flex; gap: 4px; margin-left: auto; align-items: center; }
.filter-select { padding: 4px 8px; border: 1px solid var(--color-border, #333); border-radius: 6px; background: var(--color-bg, #121212); color: var(--color-text, #fff); font-size: 11px; cursor: pointer; }
.sort-btn { padding: 4px 10px; border: 1px solid var(--color-border, #333); border-radius: 6px; background: transparent; color: var(--color-text-secondary, #aaa); font-size: 11px; cursor: pointer; font-weight: 600; white-space: nowrap; }
.sort-btn:hover { border-color: var(--color-primary, #5856d6); color: var(--color-text, #fff); }

.detail-header-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.detail-actions { display: flex; gap: 6px; flex-shrink: 0; }
.btn-edit { padding: 4px 10px; border: 1px solid var(--color-border, #444); border-radius: 6px; background: transparent; color: var(--color-text, #fff); font-size: 12px; cursor: pointer; white-space: nowrap; }
.btn-edit:hover { border-color: var(--color-primary, #5856d6); background: rgba(88,86,214,0.1); }
.btn-delete { padding: 4px 10px; border: 1px solid rgba(255,59,48,0.3); border-radius: 6px; background: transparent; color: #ff3b30; font-size: 12px; cursor: pointer; white-space: nowrap; }
.btn-delete:hover { border-color: #ff3b30; background: rgba(255,59,48,0.1); }

.detail-updated { font-size: 11px; color: var(--color-text-secondary, #666); margin-top: 12px; padding-top: 8px; border-top: 1px solid var(--color-border, #333); }

.delete-confirm-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000; }
.delete-confirm-dialog { background: var(--color-surface, #1e1e1e); border: 1px solid var(--color-border, #333); border-radius: 14px; padding: 24px; text-align: center; min-width: 280px; max-width: 360px; }
.delete-confirm-icon { font-size: 36px; margin-bottom: 8px; }
.delete-confirm-title { font-size: 16px; font-weight: 700; color: var(--color-text, #fff); margin-bottom: 6px; }
.delete-confirm-msg { font-size: 13px; color: var(--color-text-secondary, #aaa); margin-bottom: 16px; line-height: 1.5; }
.delete-confirm-actions { display: flex; gap: 10px; justify-content: center; }
.btn-danger { padding: 8px 20px; border: none; border-radius: 8px; background: #ff3b30; color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
.btn-danger:hover { filter: brightness(1.1); }
.btn-danger:disabled { opacity: 0.5; cursor: not-allowed; }

/* Search+suggest fields */
.search-field { position: relative; }
.linked-badge { position: absolute; right: 10px; top: 32px; font-size: 11px; color: #30d158; font-weight: 600; pointer-events: none; }
.suggest-list { position: absolute; top: 100%; left: 0; right: 0; z-index: 50; background: var(--color-surface, #1e1e1e); border: 1px solid var(--color-border, #333); border-radius: 8px; max-height: 180px; overflow-y: auto; list-style: none; margin: 2px 0 0; padding: 0; box-shadow: 0 4px 12px rgba(0,0,0,0.3); }
.suggest-list li { padding: 8px 12px; cursor: pointer; font-size: 13px; border-bottom: 1px solid var(--color-border-light, #2a2a2a); }
.suggest-list li:last-child { border-bottom: none; }
.suggest-list li:hover { background: var(--color-bg-hover, #333); }
.suggest-list li strong { color: var(--color-text, #fff); }
.suggest-sub { color: var(--color-text-secondary, #999); font-size: 11px; margin-left: 4px; }

/* Judge match dialog */
.judge-match-dialog { background: var(--color-surface, #1e1e1e); border: 1px solid var(--color-border, #333); border-radius: 14px; padding: 24px; min-width: 320px; max-width: 440px; }
.judge-match-title { font-size: 16px; font-weight: 700; color: var(--color-text, #fff); margin-bottom: 6px; }
.judge-match-hint { font-size: 13px; color: var(--color-text-secondary, #aaa); margin-bottom: 12px; line-height: 1.5; }
.judge-match-list { list-style: none; padding: 0; margin: 0 0 14px; }
.judge-match-list li { padding: 10px 12px; cursor: pointer; border: 1px solid var(--color-border, #333); border-radius: 8px; margin-bottom: 6px; font-size: 13px; display: flex; align-items: center; gap: 4px; }
.judge-match-list li:hover { background: var(--color-bg-hover, #333); border-color: #007aff; }
.match-select { margin-left: auto; color: #007aff; font-size: 12px; font-weight: 600; }
.judge-match-actions { display: flex; gap: 10px; justify-content: center; }
.btn-primary-sm { padding: 8px 16px; border: none; border-radius: 8px; background: #007aff; color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
.btn-primary-sm:hover { filter: brightness(1.1); }

/* P0-C: Resource picker & linked resource cards */
.resource-toggle { display: flex; align-items: center; gap: 6px; cursor: pointer; padding: 6px 0; font-size: 13px; font-weight: 600; color: var(--color-text, #fff); user-select: none; }
.resource-toggle:hover { color: var(--color-primary, #5856d6); }
.resource-toggle-icon { font-size: 10px; width: 14px; color: var(--color-text-secondary, #aaa); }
.resource-count { font-size: 11px; color: var(--color-primary, #5856d6); font-weight: 700; }
.resource-picker { padding: 8px 0; }
.resource-loading { font-size: 12px; color: var(--color-text-secondary, #aaa); padding: 8px; }
.resource-group { margin-bottom: 10px; }
.resource-group-label { font-size: 11px; font-weight: 700; color: var(--color-text-secondary, #aaa); margin-bottom: 4px; }
.resource-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.resource-chip { display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; border: 1px solid var(--color-border, #333); border-radius: 16px; font-size: 12px; cursor: pointer; transition: all 0.15s; color: var(--color-text, #fff); background: var(--color-bg, #121212); }
.resource-chip:hover { border-color: var(--color-primary, #5856d6); }
.resource-chip.selected { border-color: var(--color-primary, #5856d6); background: rgba(88,86,214,0.15); }
.chip-type { font-size: 10px; color: var(--color-text-secondary, #999); background: rgba(255,255,255,0.06); padding: 1px 5px; border-radius: 3px; }
.chip-amount { font-size: 10px; color: #34c759; font-weight: 600; }
.resource-empty { font-size: 12px; color: var(--color-text-secondary, #666); padding: 8px; }

.linked-resources { margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--color-border, #333); }
.linked-resources h5 { font-size: 11px; color: var(--color-text-secondary, #aaa); font-weight: 700; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; }
.resource-cards { display: flex; flex-wrap: wrap; gap: 6px; }
.resource-card { display: inline-flex; align-items: center; gap: 4px; padding: 5px 10px; border-radius: 8px; font-size: 12px; background: rgba(255,255,255,0.04); border: 1px solid var(--color-border, #333); }
.resource-card.doc { border-color: rgba(0,122,255,0.3); }
.resource-card.fund { border-color: rgba(52,199,89,0.3); }
.resource-card.evidence { border-color: rgba(255,149,0,0.3); }
.rc-icon { font-size: 14px; }
.rc-label { color: var(--color-text, #fff); max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.linked-tag { color: #30d158; font-size: 11px; font-weight: 600; }
.linked-tag.clickable { cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
.linked-tag.clickable:hover { color: #5856d6; }

/* P0-D: Profile overlay */
.profile-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.45); display: flex; justify-content: flex-end; z-index: 1000; }
.profile-panel { width: 420px; max-width: 90vw; background: var(--color-surface, #1e1e1e); border-left: 1px solid var(--color-border, #333); height: 100%; overflow-y: auto; padding: 20px; animation: slideIn 0.2s ease; }
@keyframes slideIn { from { transform: translateX(100%); } to { transform: translateX(0); } }
.profile-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.profile-type-badge { font-size: 14px; font-weight: 700; color: var(--color-text, #fff); }
.profile-close { background: none; border: 1px solid var(--color-border, #444); border-radius: 6px; color: var(--color-text-secondary, #aaa); cursor: pointer; font-size: 14px; padding: 4px 10px; }
.profile-close:hover { color: var(--color-text, #fff); border-color: var(--color-text, #fff); }
.profile-loading { text-align: center; padding: 40px; color: var(--color-text-secondary, #aaa); }
.profile-empty { text-align: center; padding: 40px; color: var(--color-text-secondary, #666); }
.profile-name { font-size: 22px; font-weight: 800; margin-bottom: 8px; color: var(--color-text, #fff); }
.profile-info { display: flex; flex-wrap: wrap; gap: 10px; font-size: 12px; color: var(--color-text-secondary, #aaa); margin-bottom: 12px; }
.profile-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.style-tag { display: inline-block; padding: 3px 10px; border-radius: 12px; font-size: 12px; font-weight: 600; background: rgba(88,86,214,0.15); color: var(--color-primary, #5856d6); border: 1px solid rgba(88,86,214,0.3); }
.manual-tag { display: inline-block; padding: 3px 10px; border-radius: 12px; font-size: 12px; background: rgba(255,255,255,0.06); color: var(--color-text-secondary, #ccc); border: 1px solid var(--color-border, #444); }
.profile-stats { display: flex; gap: 12px; margin-bottom: 16px; }
.ps-item { flex: 1; background: var(--color-bg, #121212); border: 1px solid var(--color-border, #333); border-radius: 10px; padding: 12px 8px; text-align: center; }
.ps-val { font-size: 20px; font-weight: 800; font-family: 'SF Mono', monospace; color: var(--color-text, #fff); }
.ps-lbl { font-size: 10px; color: var(--color-text-secondary, #aaa); margin-top: 2px; }
.profile-section { margin-bottom: 14px; }
.ps-title { font-size: 11px; font-weight: 700; color: var(--color-text-secondary, #aaa); margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px; }
.dist-bars { display: flex; flex-direction: column; gap: 4px; }
.dist-row { display: flex; align-items: center; gap: 8px; }
.dist-label { width: 80px; font-size: 11px; color: var(--color-text-secondary, #ccc); text-align: right; flex-shrink: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dist-bar { flex: 1; height: 8px; background: rgba(255,255,255,0.06); border-radius: 4px; overflow: hidden; }
.dist-fill { height: 100%; background: var(--color-primary, #5856d6); border-radius: 4px; transition: width 0.3s; }
.dist-fill.status-fill { background: #34c759; }
.dist-count { width: 28px; font-size: 11px; color: var(--color-text-secondary, #aaa); text-align: right; font-weight: 600; }
.recent-list { display: flex; flex-direction: column; gap: 4px; }
.recent-item { display: flex; justify-content: space-between; align-items: center; padding: 6px 8px; background: rgba(255,255,255,0.02); border-radius: 6px; font-size: 12px; }
.recent-title { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-text, #fff); }
.recent-date { flex-shrink: 0; color: var(--color-text-secondary, #aaa); font-size: 11px; margin-left: 8px; }
.judge-list { display: flex; flex-wrap: wrap; gap: 6px; }
.judge-card { display: flex; align-items: center; gap: 6px; padding: 8px 12px; border: 1px solid var(--color-border, #333); border-radius: 8px; cursor: pointer; font-size: 12px; transition: all 0.15s; }
.judge-card:hover { border-color: var(--color-primary, #5856d6); background: rgba(88,86,214,0.08); }
.jc-name { font-weight: 600; color: var(--color-text, #fff); }
.jc-title { color: var(--color-text-secondary, #aaa); }
.jc-div { color: var(--color-text-secondary, #888); font-size: 11px; }

/* P1-A: Execution Measures */
.measure-tab { border-left: 1px solid var(--color-border, #333); margin-left: 4px; padding-left: 12px; }
.measures-split { display: flex; gap: 0; height: calc(100vh - 320px); min-height: 400px; }
.measures-split .collab-list { flex: 0 0 380px; }
.measures-split .collab-detail { flex: 1; }
.measure-item .status-flow { display: flex; gap: 4px; margin-top: 6px; }
.flow-dot { width: 8px; height: 8px; border-radius: 50%; background: rgba(255,255,255,0.1); border: 1px solid var(--color-border, #444); }
.flow-dot.reached { background: var(--color-primary, #5856d6); border-color: var(--color-primary, #5856d6); }
.flow-dot.current { box-shadow: 0 0 6px var(--color-primary, #5856d6); }
.status-flow-full { display: flex; justify-content: space-between; margin: 16px 0; position: relative; }
.status-flow-full::before { content: ''; position: absolute; top: 10px; left: 20px; right: 20px; height: 2px; background: var(--color-border, #333); }
.flow-step { display: flex; flex-direction: column; align-items: center; position: relative; z-index: 1; }
.flow-circle { width: 20px; height: 20px; border-radius: 50%; background: var(--color-bg, #121212); border: 2px solid var(--color-border, #444); margin-bottom: 4px; }
.flow-step.reached .flow-circle { background: var(--color-primary, #5856d6); border-color: var(--color-primary, #5856d6); }
.flow-step.current .flow-circle { box-shadow: 0 0 8px var(--color-primary, #5856d6); transform: scale(1.15); }
.flow-label { font-size: 10px; color: var(--color-text-secondary, #888); }
.flow-step.reached .flow-label { color: var(--color-primary, #5856d6); font-weight: 600; }
.flow-step.current .flow-label { color: var(--color-text, #fff); }
.meas-detail-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 16px; margin: 12px 0; font-size: 12px; }
.meas-detail-grid > div { display: flex; flex-direction: column; gap: 2px; }
.meas-detail-grid label { color: var(--color-text-secondary, #888); font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; }
.meas-detail-grid span { color: var(--color-text, #fff); }
.text-warn { color: #ff9500 !important; font-weight: 700; }
.transition-actions { margin-top: 16px; border-top: 1px solid var(--color-border, #333); padding-top: 12px; }
.transition-title { font-size: 11px; color: var(--color-text-secondary, #aaa); font-weight: 700; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; }
.transition-btns { display: flex; flex-wrap: wrap; gap: 8px; }
.transition-btn { padding: 6px 16px; border-radius: 8px; border: 1px solid; background: transparent; cursor: pointer; font-size: 12px; font-weight: 600; transition: all 0.15s; }
.transition-btn:hover { background: rgba(255,255,255,0.05); }
.status-badge.lg { font-size: 12px; padding: 4px 12px; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.btn-sm.danger { color: #ff3b30; border-color: rgba(255,59,48,0.3); }
.btn-sm.danger:hover { background: rgba(255,59,48,0.1); }

/* Measures form: .form-row / .form-input */
.create-panel .form-row { display: flex; flex-direction: column; gap: 4px; margin-bottom: 10px; }
.create-panel .form-row label { font-size: 12px; color: var(--color-text-secondary, #586579); font-weight: 600; letter-spacing: 0.05px; }
.create-panel .form-row .form-input {
  padding: 7px 10px; border: 1px solid var(--color-border, rgba(196,197,217,0.35));
  border-radius: 4px; background: var(--color-surface-lowest, #ffffff);
  color: var(--color-text, #111c2d); font-size: 13px; font-family: inherit;
  transition: border-color 0.15s;
}
.create-panel .form-row .form-input:focus { border-color: var(--color-primary, #0037d0); outline: none; border-width: 2px; padding: 6px 9px; }
.create-panel .form-row select.form-input { appearance: auto; cursor: pointer; }
.create-panel .form-row textarea.form-input { resize: vertical; min-height: 48px; font-family: inherit; }
.create-panel .form-grid { margin-bottom: 0; }
.create-panel .form-grid .form-row { margin-bottom: 0; }
.create-panel .panel-title { font-size: 14px; font-weight: 700; color: var(--color-text, #111c2d); margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid var(--color-border, rgba(196,197,217,0.15)); }

/* V078: Enhanced measures styles */
.meas-summary-bar { display: flex; gap: 2px; margin-bottom: 12px; background: var(--color-surface-container-low, #f0f3ff); border: 1px solid var(--color-border, rgba(196,197,217,0.15)); border-radius: 10px; padding: 10px 16px; }
.summary-item { flex: 1; text-align: center; border-right: 1px solid var(--color-border, rgba(196,197,217,0.15)); }
.summary-item:last-child { border-right: none; }
.summary-num { display: block; font-size: 16px; font-weight: 700; color: var(--color-text, #111c2d); letter-spacing: 0.1px; }
.summary-label { display: block; font-size: 10px; color: var(--color-text-secondary, #586579); margin-top: 2px; text-transform: uppercase; letter-spacing: 0.5px; }
.summary-item.warn .summary-num { color: #ff9500; }
.summary-item.highlight .summary-num { color: #34c759; }
.deadline-hint { font-size: 11px; color: #ff9500; margin-left: 8px; font-weight: 500; }
.deadline-info-bar { font-size: 11px; color: #ff9500; background: rgba(255,149,0,0.08); padding: 6px 12px; border-radius: 6px; margin: 8px 0; }
.form-grid-3 { grid-template-columns: 1fr 1fr 1fr; }
.renewal-badge { font-size: 10px; color: #007aff; font-weight: 600; margin-left: 4px; }
.recovered-tag { color: #34c759; font-weight: 500; }
.meas-amount-triple { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; margin: 12px 0; padding: 10px; background: var(--color-surface-container-low, #f0f3ff); border: 1px solid var(--color-border, rgba(196,197,217,0.15)); border-radius: 8px; }
.amount-item { text-align: center; }
.amount-item label { display: block; font-size: 10px; color: var(--color-text-secondary, #586579); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 2px; }
.amount-item span { font-size: 14px; font-weight: 600; color: var(--color-text, #111c2d); }
.amount-item.highlight span { color: #34c759; }
.amount-bar { grid-column: 1/-1; height: 6px; background: rgba(255,255,255,0.08); border-radius: 3px; position: relative; overflow: hidden; }
.bar-fill { position: absolute; top: 0; left: 0; height: 100%; border-radius: 3px; }
.bar-fill.actual { background: #5856d6; z-index: 1; }
.bar-fill.recovered { background: #34c759; z-index: 2; }
.expiry-warn { border-left: 3px solid #ff9500 !important; }

/* Phase 2-4: Transition modal + chain + history */
.modal-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.5); z-index: 9999; display: flex; align-items: center; justify-content: center; }
.modal-card { background: var(--color-bg-elevated, #1e1e1e); border: 1px solid var(--color-border, #333); border-radius: 12px; padding: 24px; min-width: 420px; max-width: 500px; box-shadow: 0 8px 32px rgba(0,0,0,0.4); }
.modal-title { font-size: 16px; font-weight: 700; margin-bottom: 16px; }
.modal-body { margin-bottom: 20px; }
.modal-status-flow { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; font-size: 14px; font-weight: 600; }
.msf-arrow { color: var(--color-text-secondary, #888); }
.modal-field { margin-bottom: 12px; }
.modal-field > label { display: block; font-size: 12px; color: var(--color-text-secondary, #888); margin-bottom: 4px; font-weight: 600; }
.modal-field textarea.form-input { resize: vertical; min-height: 60px; }
.modal-hint { font-size: 11px; color: #ff9500; margin-top: 4px; display: block; }
.modal-actions { display: flex; gap: 8px; justify-content: flex-end; }
.required-mark { color: #ff3b30; }
.transition-history { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--color-border, #333); }
.transition-hist-title { font-size: 11px; color: var(--color-text-secondary, #888); font-weight: 700; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; }
.transition-hist-item { display: flex; align-items: center; gap: 8px; font-size: 12px; margin-bottom: 6px; padding: 4px 8px; background: rgba(255,255,255,0.02); border-radius: 4px; }
.th-badge { font-weight: 600; white-space: nowrap; }
.th-reason { color: var(--color-text, #fff); font-style: italic; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.th-date { color: var(--color-text-secondary, #888); font-size: 10px; white-space: nowrap; margin-left: auto; }
.renewal-history { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--color-border, #333); }
.renewal-hist-title { font-size: 11px; color: var(--color-text-secondary, #888); font-weight: 700; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; }
.renewal-hist-item { display: flex; gap: 12px; font-size: 12px; margin-bottom: 4px; }
.rh-old { color: var(--color-text-secondary, #888); }
.rh-date { color: var(--color-text-secondary, #888); font-size: 10px; margin-left: auto; }
.measure-chain { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--color-border, #333); }
.chain-title { font-size: 11px; color: var(--color-text-secondary, #888); font-weight: 700; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; }
.chain-item { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 6px; cursor: pointer; font-size: 12px; transition: background 0.15s; }
.chain-item:hover { background: rgba(255,255,255,0.05); }
.chain-icon { font-size: 14px; }
.chain-label { font-weight: 500; }
.chain-amount { margin-left: auto; color: var(--color-text-secondary, #888); }
.status-badge.sm { font-size: 10px; padding: 1px 6px; border-radius: 4px; }
.branch-states { display: flex; align-items: center; gap: 8px; margin: 8px 0; }
.branch-badge { font-size: 12px; font-weight: 600; padding: 4px 12px; border-radius: 6px; border: 1px solid; }
.branch-hint { font-size: 11px; color: var(--color-text-secondary, #888); font-style: italic; }
.agency-hint { font-size: 11px; color: #007aff; margin-top: 4px; display: block; }

/* Phase 4.2: Expiry warning animation */
@keyframes expiry-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}
.expiry-warn { border-left: 3px solid #ff9500 !important; animation: expiry-pulse 2s ease-in-out infinite; }
.list-item.measure-item.expiry-critical { border-left: 3px solid #ff3b30 !important; animation: expiry-pulse 1s ease-in-out infinite; }
.list-item.measure-item.expiry-overdue { border-left: 3px solid #ff3b30 !important; background: rgba(255,59,48,0.06); animation: expiry-pulse 0.8s ease-in-out infinite; }

/* P1-B: Follow-up chain */
.follow-up-section { margin-top: 16px; border-top: 1px solid var(--color-border, #333); padding-top: 12px; }
.fu-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.fu-header h5 { margin: 0; font-size: 13px; font-weight: 700; }
.fu-count { color: var(--color-text-secondary, #888); font-weight: 400; }
.fu-form { background: rgba(255,255,255,0.03); border: 1px solid var(--color-border, #333); border-radius: 8px; padding: 12px; margin-bottom: 12px; }
.fu-form-row { margin-bottom: 8px; }
.fu-form-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
.fu-form-grid label { display: block; font-size: 10px; color: var(--color-text-secondary, #888); margin-bottom: 2px; text-transform: uppercase; }
.fu-form-grid input, .fu-form-grid select { width: 100%; padding: 6px 8px; background: var(--color-bg, #121212); border: 1px solid var(--color-border, #333); border-radius: 6px; color: var(--color-text, #fff); font-size: 12px; }
.input-full { width: 100%; padding: 8px 10px; background: var(--color-bg, #121212); border: 1px solid var(--color-border, #333); border-radius: 6px; color: var(--color-text, #fff); font-size: 12px; }
.fu-loading, .fu-empty { color: var(--color-text-secondary, #888); font-size: 12px; text-align: center; padding: 16px 0; }
.fu-timeline { position: relative; padding-left: 20px; }
.fu-timeline::before { content: ''; position: absolute; left: 7px; top: 8px; bottom: 8px; width: 2px; background: var(--color-border, #333); }
.fu-item { position: relative; margin-bottom: 12px; }
.fu-dot { position: absolute; left: -17px; top: 6px; width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--color-bg, #121212); z-index: 1; }
.fu-content { background: rgba(255,255,255,0.03); border: 1px solid var(--color-border, #333); border-radius: 8px; padding: 10px 12px; }
.fu-item.overdue .fu-content { border-color: rgba(255,59,48,0.3); background: rgba(255,59,48,0.05); }
.fu-item.urgent .fu-content { border-left: 3px solid #ff3b30; }
.fu-item.high .fu-content { border-left: 3px solid #ff9500; }
.fu-top { display: flex; align-items: center; gap: 8px; font-size: 11px; margin-bottom: 4px; }
.fu-status-badge { font-weight: 600; }
.fu-priority { font-size: 10px; }
.fu-date { color: var(--color-text-secondary, #888); margin-left: auto; }
.fu-action { font-size: 13px; font-weight: 500; margin-bottom: 4px; }
.fu-meta { display: flex; gap: 12px; font-size: 11px; color: var(--color-text-secondary, #aaa); }
.fu-result { font-size: 11px; color: var(--color-text-secondary, #aaa); margin-top: 4px; font-style: italic; }
.fu-actions { display: flex; gap: 8px; margin-top: 6px; }
.btn-sm.success { color: #34c759; border-color: rgba(52,199,89,0.3); }
.btn-sm.success:hover { background: rgba(52,199,89,0.1); }
.btn-sm.ghost { color: var(--color-text-secondary, #888); border: none; }

/* P1-C: Deadline suggestion popup */
.dl-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.5); z-index: 2000; display: flex; align-items: center; justify-content: center; }
.dl-panel { background: var(--color-surface, #1a1a2e); border: 1px solid var(--color-border, #333); border-radius: 12px; padding: 20px 24px; max-width: 500px; width: 90%; max-height: 70vh; display: flex; flex-direction: column; }
.dl-header { margin-bottom: 16px; }
.dl-header h4 { margin: 4px 0; font-size: 16px; }
.dl-icon { font-size: 20px; }
.dl-sub { font-size: 12px; color: var(--color-text-secondary, #888); }
.dl-list { overflow-y: auto; flex: 1; display: flex; flex-direction: column; gap: 10px; }
.dl-item { background: rgba(255,255,255,0.03); border: 1px solid var(--color-border, #333); border-radius: 8px; padding: 10px 12px; }
.dl-row { display: flex; align-items: center; gap: 10px; }
.dl-name { font-weight: 600; font-size: 14px; flex: 1; }
.dl-days { font-size: 13px; color: var(--color-text-secondary, #aaa); }
.dl-priority { font-size: 11px; padding: 1px 6px; border-radius: 4px; font-weight: 500; }
.dl-priority.urgent { background: #fef2f2; color: #dc2626; }
.dl-priority.high { background: #fffbeb; color: #d97706; }
.dl-priority.normal { background: #f0fdf4; color: #16a34a; }
.dl-priority.low { background: #f8fafc; color: #64748b; }
.dl-desc { margin: 4px 0 0; font-size: 12px; color: var(--color-text-secondary, #888); }
.dl-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px; }

/* P1-D: Client visibility */
.client-visible-section { margin: 12px 0 0; padding: 10px 14px; border: 1px dashed var(--color-border, #555); border-radius: 8px; background: rgba(59,130,246,0.04); }
.toggle-label { display: flex; align-items: center; gap: 8px; cursor: pointer; font-size: 14px; }
.toggle-label input[type="checkbox"] { width: 16px; height: 16px; accent-color: var(--color-primary, #3b82f6); }
.toggle-text { font-weight: 500; color: var(--color-text, #e0e0e0); }
.client-summary-wrap { margin-top: 8px; }
.client-summary-wrap .hint { font-size: 12px; color: var(--color-text-secondary, #888); font-weight: 400; }
.client-badge { font-size: 12px; margin-left: 4px; opacity: 0.75; }
.client-visible-info { display: flex; align-items: center; gap: 10px; padding: 8px 12px; margin: 8px 0; background: rgba(59,130,246,0.06); border-radius: 6px; border: 1px solid rgba(59,130,246,0.15); font-size: 13px; }
.cv-badge { font-weight: 600; color: var(--color-primary, #3b82f6); }
.cv-summary { color: var(--color-text-secondary, #aaa); flex: 1; }

/* ── P1-F: Settlement & Compliance Plan ── */
.stat-card.settle { border-color: #5856d6; }
.settle-outcome-chip { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 12px; font-weight: 600; }
.outcome-PROPOSED { background: rgba(0,122,255,0.15); color: #007aff; }
.outcome-COUNTER { background: rgba(255,149,0,0.15); color: #ff9500; }
.outcome-AGREED { background: rgba(52,199,89,0.15); color: #34c759; }
.outcome-REJECTED { background: rgba(255,59,48,0.15); color: #ff3b30; }
.outcome-EXECUTING { background: rgba(88,86,214,0.15); color: #5856d6; }
.outcome-FULFILLED { background: rgba(52,199,89,0.15); color: #34c759; }
.outcome-BREACHED { background: rgba(255,59,48,0.15); color: #ff3b30; }
.terms-block { margin-top: 4px; line-height: 1.5; white-space: pre-wrap; }

/* Compliance section */
.compliance-section { margin-top: 16px; padding: 12px; background: var(--color-surface-alt, rgba(88,86,214,0.04)); border: 1px solid rgba(88,86,214,0.15); border-radius: 8px; }
.comp-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.comp-header h5 { font-size: 14px; font-weight: 700; margin: 0; color: var(--color-text, #e0e0e0); }
.comp-count { font-weight: 400; font-size: 12px; color: var(--color-text-secondary, #aaa); }
.comp-header-actions { display: flex; gap: 6px; }
.comp-summary { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 10px; font-size: 13px; }
.comp-kpi { padding: 4px 10px; border-radius: 6px; background: var(--color-surface, #1e1e1e); border: 1px solid var(--color-border, #333); }
.comp-kpi.paid { color: #34c759; border-color: rgba(52,199,89,0.3); }
.comp-kpi.warn { color: #ff3b30; border-color: rgba(255,59,48,0.3); }

.comp-form { padding: 10px; background: var(--color-surface, #1e1e1e); border: 1px solid var(--color-border, #333); border-radius: 6px; margin-bottom: 10px; }
.comp-form-title { font-size: 13px; font-weight: 600; margin-bottom: 8px; color: var(--color-text, #e0e0e0); }
.comp-inst-row { display: flex; align-items: center; gap: 6px; margin-bottom: 6px; }
.comp-inst-no { font-weight: 600; font-size: 12px; min-width: 50px; color: var(--color-text-secondary, #aaa); }
.comp-input { flex: 1; padding: 5px 8px; border: 1px solid var(--color-border, #444); border-radius: 4px; background: var(--color-input-bg, #111); color: var(--color-text, #e0e0e0); font-size: 13px; }
.comp-note { flex: 2; }
.comp-form-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }

.comp-timeline { display: flex; flex-direction: column; gap: 6px; }
.comp-item { padding: 8px 12px; border-radius: 6px; border-left: 3px solid var(--color-border, #444); background: var(--color-surface, #1e1e1e); }
.comp-item.comp-paid { border-left-color: #34c759; }
.comp-item.comp-overdue { border-left-color: #ff3b30; background: rgba(255,59,48,0.04); }
.comp-item.comp-pending { border-left-color: #ff9500; }
.comp-item-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
.comp-item-no { font-weight: 700; font-size: 13px; color: var(--color-text, #e0e0e0); }
.comp-status-chip { display: inline-block; padding: 2px 8px; border-radius: 10px; font-size: 11px; font-weight: 600; color: #fff; }
.comp-item-body { display: flex; flex-wrap: wrap; gap: 10px; font-size: 12px; color: var(--color-text-secondary, #aaa); }
.comp-item-actions { margin-top: 6px; }
.comp-item-alert { margin-top: 4px; font-size: 12px; color: #ff9500; }
.comp-note-text { font-style: italic; }
/* ── Attachment styles ── */
.attachment-section { margin-top: 8px; }
.attachment-header { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; font-weight: 600; font-size: 13px; }
.attachment-hint { font-size: 11px; color: var(--color-text-secondary, #888); font-weight: 400; }
.attachment-upload-area { margin-bottom: 6px; }
.attachment-upload-btn { display: inline-flex; align-items: center; gap: 4px; padding: 6px 14px; border-radius: 6px; border: 1px dashed var(--color-border, #555); background: transparent; color: var(--color-primary, #5856d6); cursor: pointer; font-size: 13px; transition: background .15s; }
.attachment-upload-btn:hover { background: rgba(88,86,214,0.08); }
.attachment-error { color: #ff3b30; font-size: 12px; margin-bottom: 4px; }
.attachment-uploading { color: var(--color-primary, #5856d6); font-size: 12px; padding: 4px 0; }
.attachment-list { display: flex; flex-direction: column; gap: 4px; margin-top: 4px; }
.attachment-item { display: flex; align-items: center; gap: 6px; padding: 4px 8px; border-radius: 5px; background: var(--color-surface, #1e1e1e); font-size: 12px; }
.attachment-item.pending { opacity: 0.7; }
.att-icon { font-size: 14px; }
.att-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-text, #e0e0e0); }
.att-size { font-size: 11px; color: var(--color-text-secondary, #888); white-space: nowrap; }
.att-remove { background: none; border: none; color: #ff3b30; cursor: pointer; font-size: 16px; padding: 0 4px; line-height: 1; }
.detail-attachments { margin-top: 12px; }
.detail-attachments h5 { font-size: 13px; margin-bottom: 6px; font-weight: 600; }
.att-cards { display: flex; flex-direction: column; gap: 6px; }
.att-card { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 6px; background: var(--color-surface, #1e1e1e); cursor: pointer; transition: background .15s; }
.att-card:hover { background: rgba(88,86,214,0.08); }
.att-card-icon { font-size: 20px; }
.att-card-info { flex: 1; display: flex; flex-direction: column; min-width: 0; }
.att-card-name { font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-text, #e0e0e0); }
.att-card-size { font-size: 11px; color: var(--color-text-secondary, #888); }
.att-card-dl { font-size: 14px; opacity: 0.5; }
.comp-loading { text-align: center; padding: 16px; font-size: 13px; color: var(--color-text-secondary, #aaa); }
.comp-empty { text-align: center; padding: 16px; font-size: 13px; color: var(--color-text-secondary, #666); }
</style>
