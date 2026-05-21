<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import apiClient from '../../api/client'
import { investigationBranchApi } from '../../api/cases'
import { taskApi } from '../../api/tasks'
import { extractApiError } from '../../composables/useApiError'
import { useToast } from '../../composables/useToast'

const props = defineProps<{ caseId: string }>()

const scopeKeys = ['documents', 'evidences', 'fields', 'clues', 'orders', 'tasks'] as const
const resourceScopeKeys = ['documents', 'evidences', 'clues', 'orders', 'tasks'] as const
type ScopeKey = typeof scopeKeys[number]
type ResourceScopeKey = typeof resourceScopeKeys[number]
type CollaboratorStatus = 'ACTIVE' | 'DISABLED' | 'BLACKLISTED'
type CollaborationRoleCode = 'INVESTIGATION_VENDOR' | 'READONLY_VENDOR'
type AllowedActionCode = 'view_assigned_order' | 'view_assigned_documents' | 'upload_material' | 'submit_report' | 'reply_question'
type AssignmentStatus = 'ACTIVE' | 'REVOKED'
type VisibilityScope = Partial<Record<ScopeKey, string[]>>
type ScopeTextMap = Record<ScopeKey, string>

interface ResourceScopeOption {
  id: string
  title: string
  meta: string
}

interface ExternalCollaborator {
  collaboratorId: string
  orgName: string
  contactName: string | null
  contactMobile: string | null
  contactEmail: string | null
  status: CollaboratorStatus
  remark: string | null
  createdAt: string | null
  updatedAt: string | null
}

interface ExternalAssignment {
  assignmentId: string
  collaboratorId: string
  orgName: string
  contactName: string | null
  contactMobile: string | null
  contactEmail: string | null
  collaborationRoleCode: CollaborationRoleCode
  visibilityScope: VisibilityScope
  allowedActions: AllowedActionCode[]
  status: AssignmentStatus
  assignedBy: string | null
  assignedAt: string | null
  expireAt: string | null
  revokedAt: string | null
}

interface AssignmentDraft {
  enabled: boolean
  collaborationRoleCode: CollaborationRoleCode
  expireAt: string
  allowedActions: AllowedActionCode[]
  scopeText: ScopeTextMap
}

interface DeckRow {
  collaborator: ExternalCollaborator
  draft: AssignmentDraft
  assigned: boolean
  scopeCount: number
  invalid: boolean
}

const roleOptions: Array<{ value: CollaborationRoleCode; label: string; description: string }> = [
  { value: 'INVESTIGATION_VENDOR', label: '调查协作', description: '可回传材料和调查结论' },
  { value: 'READONLY_VENDOR', label: '只读协作', description: '仅查看授权订单和资料' },
]

const actionOptions: Array<{ value: AllowedActionCode; label: string }> = [
  { value: 'view_assigned_order', label: '查看授权订单' },
  { value: 'view_assigned_documents', label: '查看授权文书' },
  { value: 'upload_material', label: '上传材料' },
  { value: 'submit_report', label: '提交报告' },
  { value: 'reply_question', label: '回复补充问题' },
]

const scopeFieldOptions: Array<{ key: ScopeKey; label: string; hint: string; placeholder: string }> = [
  { key: 'orders', label: '授权订单', hint: '当前以调查分支作为外协工单候选', placeholder: '例如 ORDER-001, ORDER-002' },
  { key: 'tasks', label: '授权任务', hint: '从案件任务池选择允许协作的任务', placeholder: '例如 TASK-101, TASK-102' },
  { key: 'documents', label: '授权文书', hint: '允许查看的文书编号', placeholder: '例如 DOC-001, DOC-002' },
  { key: 'evidences', label: '授权证据', hint: '允许查看的证据编号', placeholder: '例如 EV-001, EV-002' },
  { key: 'clues', label: '授权线索', hint: '允许查看的线索编号', placeholder: '例如 CLU-001, CLU-002' },
  { key: 'fields', label: '字段白名单', hint: '补充字段或数据点代码', placeholder: '例如 debtor_name, case_amount' },
]

const statusLabelMap: Record<CollaboratorStatus, string> = {
  ACTIVE: '启用',
  DISABLED: '停用',
  BLACKLISTED: '黑名单',
}

const toast = useToast()

const loading = ref(false)
const saving = ref(false)
const creatingCollaborator = ref(false)
const error = ref('')

const collaborators = ref<ExternalCollaborator[]>([])
const assignments = ref<ExternalAssignment[]>([])
const selectedCollaboratorId = ref('')
const showCreateCollaborator = ref(false)
const resourceScopeLoading = ref(false)

const filters = reactive({
  keyword: '',
  registryStatus: 'ALL',
  assignmentState: 'ALL',
  role: 'ALL',
  expiryWindow: 'ALL',
})

const newCollaborator = reactive({
  orgName: '',
  contactName: '',
  contactMobile: '',
  contactEmail: '',
  status: 'ACTIVE' as CollaboratorStatus,
  remark: '',
})

const draftMap = reactive<Record<string, AssignmentDraft>>({})
const resourceScopeCatalog = reactive<Record<ResourceScopeKey, ResourceScopeOption[]>>({
  documents: [],
  evidences: [],
  clues: [],
  orders: [],
  tasks: [],
})

function emptyScopeText(): ScopeTextMap {
  return {
    documents: '',
    evidences: '',
    fields: '',
    clues: '',
    orders: '',
    tasks: '',
  }
}

function splitCommaList(rawValue: string): string[] {
  return Array.from(
    new Set(
      String(rawValue || '')
        .split(/[\n,，]/)
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  )
}

function isResourceScopeKey(key: ScopeKey): key is ResourceScopeKey {
  return resourceScopeKeys.includes(key as ResourceScopeKey)
}

function selectedScopeValues(draft: AssignmentDraft, key: ScopeKey): string[] {
  return splitCommaList(draft.scopeText[key])
}

function setSelectedScopeValues(draft: AssignmentDraft, key: ScopeKey, values: string[]) {
  draft.scopeText[key] = values.join(', ')
}

function toggleScopeSelection(draft: AssignmentDraft, key: ScopeKey, value: string) {
  const next = new Set(selectedScopeValues(draft, key))
  if (next.has(value)) next.delete(value)
  else next.add(value)
  setSelectedScopeValues(draft, key, Array.from(next))
}

function removeScopeSelection(draft: AssignmentDraft, key: ScopeKey, value: string) {
  const next = selectedScopeValues(draft, key).filter((item) => item !== value)
  setSelectedScopeValues(draft, key, next)
}

function getResourceScopeOptions(key: ScopeKey): ResourceScopeOption[] {
  return isResourceScopeKey(key) ? resourceScopeCatalog[key] : []
}

function getUnknownScopeValues(draft: AssignmentDraft, key: ScopeKey): string[] {
  if (!isResourceScopeKey(key)) return []
  const optionIds = new Set(resourceScopeCatalog[key].map((option) => option.id))
  return selectedScopeValues(draft, key).filter((value) => !optionIds.has(value))
}

function isScopeValueSelected(draft: AssignmentDraft, key: ScopeKey, value: string): boolean {
  return selectedScopeValues(draft, key).includes(value)
}

function unwrapListPayload(response: any): any[] {
  const payload = response?.data?.data ?? response?.data
  if (Array.isArray(payload)) return payload
  if (Array.isArray(payload?.items)) return payload.items
  return []
}

function mapResourceScopeOption(rawValue: any, fallbackLabel: string): ResourceScopeOption {
  const id = String(rawValue?.id || rawValue?.clueId || rawValue?.documentId || rawValue?.evidenceId || '').trim()
  const title = String(rawValue?.title || rawValue?.file_name || rawValue?.fileName || rawValue?.summary || rawValue?.clue_type || fallbackLabel).trim()
  const meta = String(rawValue?.documentType || rawValue?.document_type || rawValue?.evidenceType || rawValue?.evidence_type || rawValue?.verificationStatus || rawValue?.verification_status || rawValue?.status || '').trim()
  return {
    id,
    title: title || fallbackLabel,
    meta,
  }
}

function buildScopeText(scope?: VisibilityScope): ScopeTextMap {
  const next = emptyScopeText()
  for (const key of scopeKeys) {
    next[key] = Array.isArray(scope?.[key]) ? scope![key]!.join(', ') : ''
  }
  return next
}

function buildDraft(collaborator?: ExternalCollaborator, assignment?: ExternalAssignment): AssignmentDraft {
  const defaultActions: AllowedActionCode[] = collaborator?.status === 'ACTIVE'
    ? ['view_assigned_order', 'upload_material', 'submit_report']
    : []
  return {
    enabled: assignment?.status === 'ACTIVE',
    collaborationRoleCode: assignment?.collaborationRoleCode || 'INVESTIGATION_VENDOR',
    expireAt: assignment?.expireAt ? assignment.expireAt.slice(0, 10) : '',
    allowedActions: Array.isArray(assignment?.allowedActions) && assignment!.allowedActions.length
      ? [...assignment!.allowedActions]
      : defaultActions,
    scopeText: buildScopeText(assignment?.visibilityScope),
  }
}

const assignmentMap = computed<Record<string, ExternalAssignment>>(() => {
  const next: Record<string, ExternalAssignment> = {}
  for (const assignment of assignments.value) {
    if (assignment.status === 'ACTIVE') next[assignment.collaboratorId] = assignment
  }
  return next
})

function syncDrafts() {
  const nextDrafts: Record<string, AssignmentDraft> = {}
  for (const collaborator of collaborators.value) {
    nextDrafts[collaborator.collaboratorId] = buildDraft(collaborator, assignmentMap.value[collaborator.collaboratorId])
  }
  for (const key of Object.keys(draftMap)) delete draftMap[key]
  for (const [key, value] of Object.entries(nextDrafts)) draftMap[key] = value
}

function getDraft(collaboratorId: string): AssignmentDraft {
  return draftMap[collaboratorId] || buildDraft()
}

function countScopeEntries(draft: AssignmentDraft): number {
  return scopeKeys.reduce((count, key) => count + splitCommaList(draft.scopeText[key]).length, 0)
}

function summarizeScope(draft: AssignmentDraft): string {
  const summary = scopeFieldOptions
    .map((option) => {
      const size = splitCommaList(draft.scopeText[option.key]).length
      return size ? `${option.label}${size}` : ''
    })
    .filter(Boolean)
  return summary.length ? summary.slice(0, 2).join(' · ') : '未配置'
}

function summarizeActions(draft: AssignmentDraft): string {
  if (!draft.allowedActions.length) return '未配置'
  const labels = draft.allowedActions.map((actionCode) => actionOptions.find((option) => option.value === actionCode)?.label || actionCode)
  return labels.slice(0, 2).join(' / ')
}

function computeExpiryState(expireAt: string): 'NONE' | 'OVERDUE' | 'WITHIN_7' | 'FUTURE' {
  if (!expireAt) return 'NONE'
  const current = new Date()
  const target = new Date(`${expireAt}T23:59:59`)
  if (Number.isNaN(target.getTime())) return 'NONE'
  const diffDays = (target.getTime() - current.getTime()) / (1000 * 60 * 60 * 24)
  if (diffDays < 0) return 'OVERDUE'
  if (diffDays <= 7) return 'WITHIN_7'
  return 'FUTURE'
}

function formatDate(dateValue: string | null): string {
  if (!dateValue) return '--'
  return dateValue.slice(0, 10)
}

const selectedCount = computed(() => collaborators.value.filter((item) => getDraft(item.collaboratorId).enabled).length)

const incompleteCount = computed(() => collaborators.value.filter((item) => {
  const draft = getDraft(item.collaboratorId)
  return draft.enabled && (item.status !== 'ACTIVE' || !draft.allowedActions.length || countScopeEntries(draft) === 0)
}).length)

const metrics = computed(() => {
  const enabledDrafts = collaborators.value
    .map((item) => ({ collaborator: item, draft: getDraft(item.collaboratorId) }))
    .filter((entry) => entry.draft.enabled)
  const readonlyCount = enabledDrafts.filter((entry) => entry.draft.collaborationRoleCode === 'READONLY_VENDOR').length
  const expiringSoonCount = enabledDrafts.filter((entry) => computeExpiryState(entry.draft.expireAt) === 'WITHIN_7').length
  return {
    registryTotal: collaborators.value.length,
    assignedCount: enabledDrafts.length,
    readonlyCount,
    expiringSoonCount,
  }
})

const deckRows = computed<DeckRow[]>(() => {
  return collaborators.value
    .map((collaborator) => {
      const draft = getDraft(collaborator.collaboratorId)
      const assigned = draft.enabled
      const scopeCount = countScopeEntries(draft)
      return {
        collaborator,
        draft,
        assigned,
        scopeCount,
        invalid: assigned && (collaborator.status !== 'ACTIVE' || !draft.allowedActions.length || scopeCount === 0),
      }
    })
    .filter((row) => {
      const keyword = filters.keyword.trim().toLowerCase()
      if (filters.registryStatus !== 'ALL' && row.collaborator.status !== filters.registryStatus) return false
      if (filters.assignmentState === 'ASSIGNED' && !row.assigned) return false
      if (filters.assignmentState === 'UNASSIGNED' && row.assigned) return false
      if (filters.role !== 'ALL' && row.draft.collaborationRoleCode !== filters.role) return false
      if (filters.expiryWindow === 'WITHIN_7' && computeExpiryState(row.draft.expireAt) !== 'WITHIN_7') return false
      if (filters.expiryWindow === 'OVERDUE' && computeExpiryState(row.draft.expireAt) !== 'OVERDUE') return false
      if (keyword) {
        const joined = [row.collaborator.orgName, row.collaborator.contactName, row.collaborator.contactMobile, row.collaborator.contactEmail].join(' ').toLowerCase()
        if (!joined.includes(keyword)) return false
      }
      return true
    })
})

const selectedCollaborator = computed<ExternalCollaborator | null>(() => {
  return collaborators.value.find((item) => item.collaboratorId === selectedCollaboratorId.value) || null
})

const selectedDraft = computed<AssignmentDraft | null>(() => {
  return selectedCollaborator.value ? getDraft(selectedCollaborator.value.collaboratorId) : null
})

function resetFilters() {
  filters.keyword = ''
  filters.registryStatus = 'ALL'
  filters.assignmentState = 'ALL'
  filters.role = 'ALL'
  filters.expiryWindow = 'ALL'
}

function resetCreateCollaboratorForm() {
  newCollaborator.orgName = ''
  newCollaborator.contactName = ''
  newCollaborator.contactMobile = ''
  newCollaborator.contactEmail = ''
  newCollaborator.status = 'ACTIVE'
  newCollaborator.remark = ''
}

function resetDraftState() {
  syncDrafts()
  error.value = ''
}

function selectCollaborator(collaboratorId: string) {
  selectedCollaboratorId.value = collaboratorId
}

function setAssignmentEnabled(collaboratorId: string, enabled: boolean) {
  const draft = getDraft(collaboratorId)
  draft.enabled = enabled
  if (enabled && !draft.allowedActions.length) {
    draft.allowedActions = ['view_assigned_order', 'upload_material', 'submit_report']
  }
}

function clearAssignment(collaboratorId: string) {
  const collaborator = collaborators.value.find((item) => item.collaboratorId === collaboratorId)
  draftMap[collaboratorId] = buildDraft(collaborator)
}

async function fetchCollaborators() {
  const response = await apiClient.get('/api/tenant/external-collaborators', { params: { status: 'ALL' } })
  collaborators.value = response.data?.data?.items || []
}

async function fetchAssignments() {
  const response = await apiClient.get(`/api/tenant/cases/${props.caseId}/external-assignments`, { params: { status: 'ACTIVE' } })
  assignments.value = response.data?.data?.assignments || []
}

async function fetchResourceScopeCatalog() {
  resourceScopeLoading.value = true
  try {
    const caseId = props.caseId
    const [documentsResult, evidencesResult, cluesResult, ordersResult, tasksResult] = await Promise.allSettled([
      apiClient.get(`/api/tenant/cases/${caseId}/documents`),
      apiClient.get(`/api/tenant/cases/${caseId}/evidences`),
      apiClient.get(`/api/tenant/cases/${caseId}/clues`),
      investigationBranchApi.list(caseId),
      taskApi.list(caseId),
    ])
    resourceScopeCatalog.documents = documentsResult.status === 'fulfilled'
      ? unwrapListPayload(documentsResult.value)
        .map((item) => mapResourceScopeOption(item, '文书'))
        .filter((item) => item.id)
      : []
    resourceScopeCatalog.evidences = evidencesResult.status === 'fulfilled'
      ? unwrapListPayload(evidencesResult.value)
        .map((item) => mapResourceScopeOption(item, '证据'))
        .filter((item) => item.id)
      : []
    resourceScopeCatalog.clues = cluesResult.status === 'fulfilled'
      ? unwrapListPayload(cluesResult.value)
        .map((item) => mapResourceScopeOption(item, '线索'))
        .filter((item) => item.id)
      : []
    resourceScopeCatalog.orders = ordersResult.status === 'fulfilled'
      ? (ordersResult.value.branches || [])
        .map((branch) => ({
          id: String(branch.id || '').trim(),
          title: String(branch.title || branch.clueNo || '调查分支').trim(),
          meta: [branch.clueNo, branch.status, branch.clueType].filter(Boolean).join(' · '),
        }))
        .filter((item) => item.id)
      : []
    resourceScopeCatalog.tasks = tasksResult.status === 'fulfilled'
      ? (tasksResult.value || [])
        .map((task) => ({
          id: String(task.taskId || '').trim(),
          title: String(task.title || '案件任务').trim(),
          meta: [task.taskType, task.status, task.priority].filter(Boolean).join(' · '),
        }))
        .filter((item) => item.id)
      : []
  } finally {
    resourceScopeLoading.value = false
  }
}

async function loadDeck() {
  loading.value = true
  error.value = ''
  try {
    await Promise.all([fetchCollaborators(), fetchAssignments(), fetchResourceScopeCatalog()])
    syncDrafts()
  } catch (e: unknown) {
    error.value = extractApiError(e).message
  } finally {
    loading.value = false
  }
}

function buildVisibilityScope(draft: AssignmentDraft): VisibilityScope {
  const visibilityScope: VisibilityScope = {}
  for (const key of scopeKeys) {
    const values = splitCommaList(draft.scopeText[key])
    if (values.length) visibilityScope[key] = values
  }
  return visibilityScope
}

async function handleSaveAssignments() {
  saving.value = true
  error.value = ''
  try {
    const payload = collaborators.value.flatMap((collaborator) => {
      const draft = getDraft(collaborator.collaboratorId)
      if (!draft.enabled) return []
      if (collaborator.status !== 'ACTIVE') {
        throw new Error(`${collaborator.orgName} 当前不是启用状态，不能保留在案件授权清单中`)
      }
      const visibilityScope = buildVisibilityScope(draft)
      if (!Object.keys(visibilityScope).length) {
        throw new Error(`${collaborator.orgName} 尚未配置可见范围`)
      }
      if (!draft.allowedActions.length) {
        throw new Error(`${collaborator.orgName} 至少需要选择一项允许动作`)
      }
      return [{
        collaboratorId: collaborator.collaboratorId,
        collaborationRoleCode: draft.collaborationRoleCode,
        expireAt: draft.expireAt || null,
        allowedActions: draft.allowedActions,
        visibilityScope,
      }]
    })
    await apiClient.put(`/api/tenant/cases/${props.caseId}/external-assignments`, { assignments: payload })
    toast.success(`已保存 ${payload.length} 条外协授权`)
    await loadDeck()
  } catch (e: unknown) {
    error.value = extractApiError(e).message
    toast.error(error.value)
  } finally {
    saving.value = false
  }
}

async function handleCreateCollaborator() {
  creatingCollaborator.value = true
  error.value = ''
  try {
    if (!newCollaborator.orgName.trim()) {
      throw new Error('请填写外协单位名称')
    }
    const response = await apiClient.post('/api/tenant/external-collaborators', {
      orgName: newCollaborator.orgName.trim(),
      contactName: newCollaborator.contactName.trim() || null,
      contactMobile: newCollaborator.contactMobile.trim() || null,
      contactEmail: newCollaborator.contactEmail.trim() || null,
      status: newCollaborator.status,
      remark: newCollaborator.remark.trim() || null,
    })
    const collaboratorId = response.data?.data?.collaboratorId as string | undefined
    resetCreateCollaboratorForm()
    showCreateCollaborator.value = false
    await fetchCollaborators()
    syncDrafts()
    if (collaboratorId && draftMap[collaboratorId]) {
      selectedCollaboratorId.value = collaboratorId
      draftMap[collaboratorId].enabled = true
    }
    toast.success('外协单位已加入名录')
  } catch (e: unknown) {
    error.value = extractApiError(e).message
    toast.error(error.value)
  } finally {
    creatingCollaborator.value = false
  }
}

watch(
  () => props.caseId,
  () => {
    void loadDeck()
  },
  { immediate: true },
)

watch(deckRows, (rows) => {
  if (!rows.length) {
    selectedCollaboratorId.value = ''
    return
  }
  if (!rows.some((row) => row.collaborator.collaboratorId === selectedCollaboratorId.value)) {
    const firstRow = rows[0]
    if (firstRow) selectedCollaboratorId.value = firstRow.collaborator.collaboratorId
  }
})
</script>

<template>
  <section class="external-deck">
    <header class="external-hero">
      <div>
        <p class="external-eyebrow">案件外协授权工作台</p>
        <h3 class="external-title">律师侧控制名录，案件侧发放范围</h3>
        <p class="external-subtitle">名录是租户级资产，当前页面只处理本案授权范围、角色和到期控制，不直接开放正式案件资料给外协单位。</p>
      </div>
      <div class="external-hero-actions">
        <button type="button" class="deck-btn deck-btn-secondary" @click="loadDeck" :disabled="loading || saving">刷新</button>
        <button type="button" class="deck-btn deck-btn-primary" @click="handleSaveAssignments" :disabled="loading || saving">
          {{ saving ? '保存中...' : `保存授权 (${selectedCount})` }}
        </button>
      </div>
    </header>

    <section class="external-kpi-strip">
      <article class="external-kpi-card">
        <span class="external-kpi-label">名录总数</span>
        <strong class="external-kpi-value">{{ metrics.registryTotal }}</strong>
      </article>
      <article class="external-kpi-card">
        <span class="external-kpi-label">本案已授权</span>
        <strong class="external-kpi-value">{{ metrics.assignedCount }}</strong>
      </article>
      <article class="external-kpi-card" :class="{ 'external-kpi-card--warn': metrics.expiringSoonCount > 0 }">
        <span class="external-kpi-label">7天内到期</span>
        <strong class="external-kpi-value">{{ metrics.expiringSoonCount }}</strong>
      </article>
      <article class="external-kpi-card">
        <span class="external-kpi-label">只读协作</span>
        <strong class="external-kpi-value">{{ metrics.readonlyCount }}</strong>
      </article>
    </section>

    <section class="external-filter-bar">
      <label class="filter-field filter-field--keyword">
        <span class="filter-label">关键字</span>
        <input v-model.trim="filters.keyword" type="search" class="filter-input" placeholder="单位/联系人/手机号" />
      </label>
      <label class="filter-field">
        <span class="filter-label">名录状态</span>
        <select v-model="filters.registryStatus" class="filter-input">
          <option value="ALL">全部</option>
          <option value="ACTIVE">启用</option>
          <option value="DISABLED">停用</option>
          <option value="BLACKLISTED">黑名单</option>
        </select>
      </label>
      <label class="filter-field">
        <span class="filter-label">授权状态</span>
        <select v-model="filters.assignmentState" class="filter-input">
          <option value="ALL">全部</option>
          <option value="ASSIGNED">已授权</option>
          <option value="UNASSIGNED">未授权</option>
        </select>
      </label>
      <label class="filter-field">
        <span class="filter-label">协作角色</span>
        <select v-model="filters.role" class="filter-input">
          <option value="ALL">全部</option>
          <option v-for="roleOption in roleOptions" :key="roleOption.value" :value="roleOption.value">{{ roleOption.label }}</option>
        </select>
      </label>
      <label class="filter-field">
        <span class="filter-label">到期窗口</span>
        <select v-model="filters.expiryWindow" class="filter-input">
          <option value="ALL">全部</option>
          <option value="WITHIN_7">7天内到期</option>
          <option value="OVERDUE">已过期</option>
        </select>
      </label>
      <div class="filter-actions">
        <button type="button" class="deck-btn deck-btn-secondary" @click="resetFilters">重置筛选</button>
        <button type="button" class="deck-btn deck-btn-secondary" @click="resetDraftState">恢复未保存修改</button>
      </div>
    </section>

    <section class="external-batch-bar">
      <div>
        <strong>当前草稿：</strong>
        已选择 {{ selectedCount }} 家外协单位
        <span v-if="incompleteCount" class="batch-warn">· {{ incompleteCount }} 家待补足范围或动作</span>
      </div>
      <button type="button" class="deck-btn deck-btn-secondary" @click="showCreateCollaborator = !showCreateCollaborator">
        {{ showCreateCollaborator ? '收起新增名录' : '新增外协单位' }}
      </button>
    </section>

    <div v-if="error" class="external-error-banner">{{ error }}</div>

    <div class="external-workspace">
      <section class="external-table-card">
        <div class="external-table-header">
          <div>
            <h4>外协名录执行表</h4>
            <p>用表格完成批量勾选，用右侧编辑器补全授权范围。</p>
          </div>
        </div>

        <div v-if="loading" class="external-empty-state">正在加载外协名录与案件授权...</div>
        <div v-else-if="!deckRows.length" class="external-empty-state">
          <p>当前筛选下没有可用外协单位。</p>
          <button type="button" class="deck-btn deck-btn-secondary" @click="resetFilters">查看全部</button>
        </div>
        <div v-else class="external-table-scroll">
          <table class="external-table">
            <thead>
              <tr>
                <th>纳入</th>
                <th>外协单位</th>
                <th>名录状态</th>
                <th>案件角色</th>
                <th>可见范围</th>
                <th>允许动作</th>
                <th>到期日</th>
                <th>快捷操作</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in deckRows"
                :key="row.collaborator.collaboratorId"
                :class="{ 'is-selected': selectedCollaboratorId === row.collaborator.collaboratorId, 'is-invalid': row.invalid }"
                @click="selectCollaborator(row.collaborator.collaboratorId)"
              >
                <td>
                  <input
                    :checked="row.assigned"
                    type="checkbox"
                    class="row-checkbox"
                    @click.stop="setAssignmentEnabled(row.collaborator.collaboratorId, !row.assigned)"
                  />
                </td>
                <td>
                  <div class="vendor-main">{{ row.collaborator.orgName }}</div>
                  <div class="vendor-sub">
                    <span v-if="row.collaborator.contactName">{{ row.collaborator.contactName }}</span>
                    <span v-if="row.collaborator.contactMobile">{{ row.collaborator.contactMobile }}</span>
                    <span v-if="row.collaborator.contactEmail">{{ row.collaborator.contactEmail }}</span>
                  </div>
                </td>
                <td>
                  <span class="status-chip" :class="`status-chip--${row.collaborator.status.toLowerCase()}`">{{ statusLabelMap[row.collaborator.status] }}</span>
                </td>
                <td>
                  <span v-if="row.assigned" class="role-chip">{{ roleOptions.find((item) => item.value === row.draft.collaborationRoleCode)?.label }}</span>
                  <span v-else class="muted-text">未配置</span>
                </td>
                <td>
                  <span v-if="row.assigned" class="table-summary">{{ summarizeScope(row.draft) }}</span>
                  <span v-else class="muted-text">--</span>
                </td>
                <td>
                  <span v-if="row.assigned" class="table-summary">{{ summarizeActions(row.draft) }}</span>
                  <span v-else class="muted-text">--</span>
                </td>
                <td>
                  <span :class="{ 'text-warn': computeExpiryState(row.draft.expireAt) !== 'FUTURE' && computeExpiryState(row.draft.expireAt) !== 'NONE' }">{{ formatDate(row.draft.expireAt || null) }}</span>
                </td>
                <td>
                  <div class="row-actions">
                    <button type="button" class="table-action" @click.stop="selectCollaborator(row.collaborator.collaboratorId)">编辑</button>
                    <button v-if="row.assigned" type="button" class="table-action table-action--danger" @click.stop="clearAssignment(row.collaborator.collaboratorId)">移除</button>
                    <button v-else type="button" class="table-action" @click.stop="setAssignmentEnabled(row.collaborator.collaboratorId, true)">纳入</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <aside class="external-side-rail">
        <section class="side-card">
          <div class="side-card-header">
            <div>
              <p class="side-card-eyebrow">授权编辑器</p>
              <h4>{{ selectedCollaborator?.orgName || '选择外协单位' }}</h4>
            </div>
            <span v-if="selectedCollaborator" class="status-chip" :class="`status-chip--${selectedCollaborator.status.toLowerCase()}`">{{ statusLabelMap[selectedCollaborator.status] }}</span>
          </div>

          <template v-if="selectedCollaborator && selectedDraft">
            <div class="vendor-meta">
              <span v-if="selectedCollaborator.contactName">联系人：{{ selectedCollaborator.contactName }}</span>
              <span v-if="selectedCollaborator.contactMobile">电话：{{ selectedCollaborator.contactMobile }}</span>
              <span v-if="selectedCollaborator.contactEmail">邮箱：{{ selectedCollaborator.contactEmail }}</span>
            </div>

            <div v-if="selectedCollaborator.status !== 'ACTIVE' && selectedDraft.enabled" class="inline-warning">
              当前单位不在“启用”状态，保存前必须取消授权。
            </div>

            <div class="editor-grid editor-grid--two">
              <label class="editor-field editor-field--toggle">
                <span class="filter-label">纳入本案</span>
                <input
                  :checked="selectedDraft.enabled"
                  type="checkbox"
                  class="row-checkbox"
                  @change="setAssignmentEnabled(selectedCollaborator.collaboratorId, ($event.target as HTMLInputElement).checked)"
                />
              </label>
              <label class="editor-field">
                <span class="filter-label">协作角色</span>
                <select v-model="selectedDraft.collaborationRoleCode" class="filter-input" :disabled="!selectedDraft.enabled">
                  <option v-for="roleOption in roleOptions" :key="roleOption.value" :value="roleOption.value">{{ roleOption.label }}</option>
                </select>
              </label>
            </div>

            <label class="editor-field">
              <span class="filter-label">授权到期日</span>
              <input v-model="selectedDraft.expireAt" type="date" class="filter-input" :disabled="!selectedDraft.enabled" />
            </label>

            <div class="editor-section">
              <div class="editor-section-title">允许动作</div>
              <div class="action-grid">
                <label v-for="actionOption in actionOptions" :key="actionOption.value" class="action-pill" :class="{ 'action-pill--active': selectedDraft.allowedActions.includes(actionOption.value), 'action-pill--disabled': !selectedDraft.enabled }">
                  <input v-model="selectedDraft.allowedActions" type="checkbox" :value="actionOption.value" :disabled="!selectedDraft.enabled" />
                  <span>{{ actionOption.label }}</span>
                </label>
              </div>
            </div>

            <div class="editor-section">
              <div class="editor-section-title">可见范围</div>
              <div class="scope-grid">
                <label v-for="fieldOption in scopeFieldOptions" :key="fieldOption.key" class="editor-field">
                  <template v-if="isResourceScopeKey(fieldOption.key)">
                    <span class="scope-label-row">
                      <span>{{ fieldOption.label }}</span>
                      <small>{{ fieldOption.hint }}</small>
                    </span>
                    <div class="scope-resource-head">
                      <span>从案件现有资源选择</span>
                      <span class="scope-resource-count">{{ selectedScopeValues(selectedDraft, fieldOption.key).length }}/{{ getResourceScopeOptions(fieldOption.key).length || 0 }}</span>
                    </div>
                    <div v-if="resourceScopeLoading" class="scope-resource-empty">正在加载案件资源...</div>
                    <div v-else-if="getResourceScopeOptions(fieldOption.key).length" class="scope-option-grid">
                      <button
                        v-for="option in getResourceScopeOptions(fieldOption.key)"
                        :key="option.id"
                        type="button"
                        class="scope-option-card"
                        :class="{ 'scope-option-card--selected': isScopeValueSelected(selectedDraft, fieldOption.key, option.id) }"
                        :disabled="!selectedDraft.enabled"
                        @click="toggleScopeSelection(selectedDraft, fieldOption.key, option.id)"
                      >
                        <span class="scope-option-title">{{ option.title }}</span>
                        <span class="scope-option-id">{{ option.id }}</span>
                        <span v-if="option.meta" class="scope-option-meta">{{ option.meta }}</span>
                      </button>
                    </div>
                    <div v-else class="scope-resource-empty">当前案件暂无可选{{ fieldOption.label }}</div>
                    <div v-if="getUnknownScopeValues(selectedDraft, fieldOption.key).length" class="scope-legacy-list">
                      <button
                        v-for="value in getUnknownScopeValues(selectedDraft, fieldOption.key)"
                        :key="`${fieldOption.key}-${value}`"
                        type="button"
                        class="scope-legacy-chip"
                        @click="removeScopeSelection(selectedDraft, fieldOption.key, value)"
                      >
                        历史编号 {{ value }} ×
                      </button>
                    </div>
                  </template>
                  <template v-else>
                    <span class="scope-label-row">
                      <span>{{ fieldOption.label }}</span>
                      <small>{{ fieldOption.hint }}</small>
                    </span>
                    <textarea
                      v-model="selectedDraft.scopeText[fieldOption.key]"
                      class="scope-textarea"
                      rows="2"
                      :disabled="!selectedDraft.enabled"
                      :placeholder="fieldOption.placeholder"
                    />
                  </template>
                </label>
              </div>
            </div>

            <div class="editor-summary">
              <span>范围条目：{{ countScopeEntries(selectedDraft) }}</span>
              <span>允许动作：{{ selectedDraft.allowedActions.length }}</span>
              <span>名录更新：{{ formatDate(selectedCollaborator.updatedAt) }}</span>
            </div>
          </template>
          <div v-else class="external-empty-state external-empty-state--compact">
            请选择一条外协单位记录进行授权编辑。
          </div>
        </section>

        <section class="side-card">
          <div class="side-card-header">
            <div>
              <p class="side-card-eyebrow">租户级名录</p>
              <h4>新增外协单位</h4>
            </div>
          </div>

          <template v-if="showCreateCollaborator">
            <div class="editor-grid">
              <label class="editor-field">
                <span class="filter-label">单位名称</span>
                <input v-model.trim="newCollaborator.orgName" class="filter-input" placeholder="例如：某某调查公司" />
              </label>
              <label class="editor-field">
                <span class="filter-label">联系人</span>
                <input v-model.trim="newCollaborator.contactName" class="filter-input" placeholder="联系人姓名" />
              </label>
              <div class="editor-grid editor-grid--two">
                <label class="editor-field">
                  <span class="filter-label">联系电话</span>
                  <input v-model.trim="newCollaborator.contactMobile" class="filter-input" placeholder="手机号码" />
                </label>
                <label class="editor-field">
                  <span class="filter-label">初始状态</span>
                  <select v-model="newCollaborator.status" class="filter-input">
                    <option value="ACTIVE">启用</option>
                    <option value="DISABLED">停用</option>
                  </select>
                </label>
              </div>
              <label class="editor-field">
                <span class="filter-label">联系邮箱</span>
                <input v-model.trim="newCollaborator.contactEmail" class="filter-input" placeholder="邮箱地址" />
              </label>
              <label class="editor-field">
                <span class="filter-label">备注</span>
                <textarea v-model.trim="newCollaborator.remark" class="scope-textarea" rows="3" placeholder="登记服务范围、常用地区、报价口径等" />
              </label>
            </div>
            <div class="side-card-actions">
              <button type="button" class="deck-btn deck-btn-secondary" @click="showCreateCollaborator = false">取消</button>
              <button type="button" class="deck-btn deck-btn-primary" @click="handleCreateCollaborator" :disabled="creatingCollaborator">
                {{ creatingCollaborator ? '创建中...' : '加入名录' }}
              </button>
            </div>
          </template>
          <template v-else>
            <div class="registry-note">
              新单位先进入租户级名录，再决定是否纳入当前案件授权。这样可以避免把外部单位混入内部成员模型。
            </div>
            <div class="side-card-actions">
              <button type="button" class="deck-btn deck-btn-secondary" @click="showCreateCollaborator = true">填写新增表单</button>
            </div>
          </template>
        </section>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.external-deck {
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-family: 'PingFang SC', 'Manrope', 'Microsoft YaHei', sans-serif;
  color: var(--color-text, #1e293b);
}

.external-hero,
.external-kpi-card,
.external-filter-bar,
.external-batch-bar,
.external-table-card,
.side-card {
  background: var(--lc-surface-lowest, var(--color-surface, #ffffff));
  border: 1px solid rgba(79, 100, 128, 0.16);
  border-radius: 6px;
}

.external-hero {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding: 16px;
}

.external-eyebrow,
.side-card-eyebrow,
.filter-label,
.external-kpi-label,
.editor-section-title,
.scope-label-row small {
  font-size: 11px;
  line-height: 1.4;
  color: var(--color-text-secondary, #64748b);
  letter-spacing: var(--letter-spacing-label, 0.05px);
}

.external-title,
.side-card-header h4,
.external-table-header h4 {
  font-family: 'Manrope', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-size: 18px;
  line-height: 1.25;
  color: var(--color-text, #1e293b);
}

.external-subtitle,
.external-table-header p,
.registry-note,
.vendor-sub,
.editor-summary,
.vendor-meta,
.batch-warn {
  font-size: 13px;
  line-height: 1.6;
  color: var(--color-text-secondary, #64748b);
}

.external-hero-actions,
.filter-actions,
.side-card-actions,
.row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.deck-btn,
.table-action,
.filter-input,
.scope-textarea {
  border-radius: 4px;
  font-size: 13px;
}

.deck-btn {
  min-height: 32px;
  padding: 0 12px;
  border: 1px solid rgba(79, 100, 128, 0.16);
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
}

.deck-btn:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.deck-btn-primary {
  border: none;
  background: linear-gradient(135deg, var(--color-primary, #1f4b99), var(--color-primary-functional, #2d6dcc));
  color: #ffffff;
  font-weight: 600;
}

.deck-btn-secondary {
  background: var(--lc-surface-lowest, var(--color-surface, #ffffff));
  color: var(--color-text, #1e293b);
}

.external-kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.external-kpi-card {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.external-kpi-card--warn {
  background: #fff7eb;
}

.external-kpi-value {
  font-family: 'Manrope', 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-size: 22px;
  font-weight: 700;
  line-height: 1.1;
}

.external-filter-bar,
.external-batch-bar,
.external-table-header,
.side-card,
.external-table-card {
  padding: 12px;
}

.external-filter-bar {
  display: grid;
  grid-template-columns: minmax(180px, 1.3fr) repeat(4, minmax(132px, 1fr)) auto;
  gap: 8px 12px;
  align-items: end;
}

.filter-field,
.editor-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.filter-field--keyword {
  min-width: 200px;
}

.filter-input,
.scope-textarea {
  width: 100%;
  border: 1px solid rgba(79, 100, 128, 0.16);
  background: var(--lc-surface-lowest, var(--color-surface, #ffffff));
  color: var(--color-text, #1e293b);
  outline: none;
}

.filter-input {
  min-height: 32px;
  padding: 0 10px;
}

.scope-textarea {
  padding: 8px 10px;
  resize: vertical;
  min-height: 68px;
  line-height: 1.6;
}

.filter-input:focus,
.scope-textarea:focus {
  border-color: var(--color-primary, #1f4b99);
}

.external-batch-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  font-size: 13px;
}

.external-error-banner,
.inline-warning {
  border-radius: 6px;
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.5;
}

.external-error-banner {
  background: var(--color-risk-high-soft, #fbe9e8);
  color: var(--color-risk-high, #c53a31);
  border: 1px solid rgba(197, 58, 49, 0.18);
}

.inline-warning {
  background: var(--color-risk-medium-soft, #fdf2e3);
  color: var(--color-risk-medium, #cb7a16);
}

.external-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1.7fr) 360px;
  gap: 12px;
  min-height: 0;
}

.external-table-card,
.side-card {
  min-height: 0;
}

.external-table-header,
.side-card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.external-table-scroll {
  overflow: auto;
}

.external-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}

.external-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--lc-surface-low, #f0f3ff);
  color: var(--color-text-secondary, #64748b);
  font-size: 11px;
  font-weight: 600;
  text-align: left;
  padding: 10px 8px;
}

.external-table tbody td {
  padding: 10px 8px;
  font-size: 13px;
  line-height: 1.5;
  vertical-align: top;
  border-top: 1px solid rgba(79, 100, 128, 0.08);
}

.external-table tbody tr {
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.external-table tbody tr:hover,
.external-table tbody tr.is-selected {
  background: var(--color-primary-soft, #eaf2ff);
}

.external-table tbody tr.is-invalid {
  background: #fff8f4;
}

.vendor-main,
.table-summary,
.role-chip,
.status-chip,
.table-action,
.editor-summary span {
  font-size: 12px;
}

.vendor-main {
  font-weight: 600;
  color: var(--color-text, #1e293b);
}

.vendor-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 4px;
}

.status-chip,
.role-chip {
  display: inline-flex;
  align-items: center;
  min-height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-weight: 600;
  background: #edf2f8;
  color: #41556f;
}

.status-chip--active {
  background: var(--color-risk-resolved-soft, #e7f6ee);
  color: var(--color-risk-resolved, #1f8a56);
}

.status-chip--disabled {
  background: var(--color-risk-low-soft, #eef2f7);
  color: var(--color-risk-low, #6c7a90);
}

.status-chip--blacklisted {
  background: var(--color-risk-high-soft, #fbe9e8);
  color: var(--color-risk-high, #c53a31);
}

.row-checkbox {
  width: 16px;
  height: 16px;
  accent-color: var(--color-primary, #1f4b99);
  cursor: pointer;
}

.muted-text {
  color: var(--color-text-secondary, #64748b);
}

.text-warn {
  color: var(--color-risk-medium, #cb7a16);
  font-weight: 600;
}

.table-action {
  min-height: 28px;
  padding: 0 8px;
  border: 1px solid rgba(79, 100, 128, 0.16);
  background: var(--lc-surface-lowest, var(--color-surface, #ffffff));
  color: var(--color-text, #1e293b);
  cursor: pointer;
}

.table-action--danger {
  color: var(--color-risk-high, #c53a31);
}

.external-side-rail {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.side-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.vendor-meta,
.editor-summary {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.editor-grid {
  display: grid;
  gap: 12px;
}

.editor-grid--two {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.editor-field--toggle {
  justify-content: end;
}

.editor-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.action-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.action-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 10px;
  border: 1px solid rgba(79, 100, 128, 0.16);
  border-radius: 4px;
  background: var(--lc-surface-lowest, var(--color-surface, #ffffff));
  font-size: 12px;
  cursor: pointer;
}

.action-pill--active {
  background: var(--color-primary-soft, #eaf2ff);
  border-color: rgba(31, 75, 153, 0.22);
}

.action-pill--disabled {
  opacity: 0.65;
}

.scope-grid {
  display: grid;
  gap: 12px;
}

.scope-resource-head {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--color-text-secondary, #64748b);
}

.scope-resource-count {
  font-weight: 600;
  color: var(--color-text, #1e293b);
}

.scope-option-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 8px;
}

.scope-option-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-height: 72px;
  padding: 10px;
  border: 1px solid rgba(79, 100, 128, 0.16);
  border-radius: 4px;
  background: var(--lc-surface-lowest, var(--color-surface, #ffffff));
  color: var(--color-text, #1e293b);
  text-align: left;
  cursor: pointer;
}

.scope-option-card:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.scope-option-card--selected {
  border-color: rgba(31, 75, 153, 0.28);
  background: var(--color-primary-soft, #eaf2ff);
}

.scope-option-title {
  font-size: 13px;
  font-weight: 600;
}

.scope-option-id,
.scope-option-meta,
.scope-resource-empty {
  font-size: 12px;
  color: var(--color-text-secondary, #64748b);
}

.scope-legacy-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.scope-legacy-chip {
  min-height: 28px;
  padding: 0 10px;
  border: 1px dashed rgba(79, 100, 128, 0.3);
  border-radius: 999px;
  background: #fffaf0;
  color: var(--color-text-secondary, #64748b);
  font-size: 12px;
  cursor: pointer;
}

.scope-label-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

.external-empty-state {
  min-height: 180px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 13px;
  color: var(--color-text-secondary, #64748b);
}

.external-empty-state--compact {
  min-height: 120px;
}

@media (max-width: 1280px) {
  .external-workspace {
    grid-template-columns: 1fr;
  }

  .external-side-rail {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 960px) {
  .external-hero,
  .external-batch-bar {
    flex-direction: column;
    align-items: stretch;
  }

  .external-kpi-strip,
  .external-filter-bar,
  .external-side-rail,
  .editor-grid--two {
    grid-template-columns: 1fr;
  }

  .external-table-scroll {
    overflow-x: auto;
  }

  .external-table {
    min-width: 900px;
  }
}
</style>