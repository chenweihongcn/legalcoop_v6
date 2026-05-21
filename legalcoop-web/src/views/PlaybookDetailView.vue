<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import apiClient from '../api/client'
import { stageGuidanceApi } from '../api/stageGuidance'
import BusinessBackButton from '../components/common/BusinessBackButton.vue'
import { extractApiError } from '../composables/useApiError'
import { useToast } from '../composables/useToast'
import { useAuthStore } from '../stores'
import type { ExperienceItem, ExperienceStatus } from '../types/stageGuidance'

const route = useRoute()
const router = useRouter()
const toast = useToast()
const auth = useAuthStore()

const pb = ref<any>(null)
const loading = ref(false)
const error = ref('')
const editing = ref(false)
const saving = ref(false)
const actionBusy = ref('')
const form = ref<any>({})
const linkedExperienceItems = ref<ExperienceItem[]>([])
const experienceLoading = ref(false)
const experienceError = ref('')
const experienceBusyKey = ref('')

const boundaryFitText = ref('')
const boundaryNotApplicableText = ref('')
const submitNote = ref('')
const reviewNote = ref('')
const withdrawReason = ref('')
const discardReason = ref('')
const disableReason = ref('')

const newStep = ref({ day: '', action: '', detail: '', stage: '' })
const newWarning = ref({ level: 'MEDIUM', text: '' })
const newClue = ref({ label: '', priority: 'MEDIUM' })
const newTag = ref('')
const initialIntent = ref(String(route.query.intent || '').trim())

const caseTypeLabels: Record<string, string> = {
  exec_first: '首执',
  exec_intervene: '中途介入',
  exec_resume: '终本恢复',
  exec_settlement: '执行和解',
  exec_add_party: '追加被执行人',
  exec_objection: '执行异议',
  preservation: '财产保全',
  full_agency: '全权代理'
}

const kindMeta: Record<string, string> = {
  TYPE: '类型方法',
  BREAKTHROUGH: '破局方法',
  RECOVERY: '回款方法'
}

const statusMeta: Record<string, { label: string; tone: string }> = {
  EXTRACT_DRAFT: { label: '提炼草稿', tone: 'draft' },
  PENDING_REVIEW: { label: '待审核', tone: 'review' },
  PUBLISHED: { label: '已发布', tone: 'published' },
  DISABLED: { label: '已停用', tone: 'disabled' },
  DISCARDED: { label: '已作废', tone: 'discarded' }
}

const structuredKeyLabels: Record<string, string> = {
  summary: '概述',
  notes: '说明',
  items: '要点',
  debtorType: '债务人类型',
  amountBand: '金额区间',
  current: '当前阶段',
  next: '下一阶段',
  triggers: '判断触发',
  reasoning: '判断逻辑',
  routes: '回款路径',
  fitConditions: '适用条件',
  notApplicableSituations: '不适用情形',
  avgRecoveryRate: '平均回收率',
  avgDurationDays: '平均周期'
}

const statusInfo = computed(() => statusMeta[String(pb.value?.status || '').trim()] || { label: pb.value?.status || '未知状态', tone: 'unknown' })
const canEditDraft = computed(() => pb.value?.status === 'EXTRACT_DRAFT')
const canSubmit = computed(() => pb.value?.status === 'EXTRACT_DRAFT' && !editing.value)
const canDiscard = computed(() => pb.value?.status === 'EXTRACT_DRAFT' && !editing.value)
const canApprove = computed(() => pb.value?.status === 'PENDING_REVIEW')
const canReject = computed(() => pb.value?.status === 'PENDING_REVIEW')
const canWithdraw = computed(() => pb.value?.status === 'PENDING_REVIEW')
const canDisable = computed(() => pb.value?.status === 'PUBLISHED')
const canCopy = computed(() => ['PUBLISHED', 'DISABLED', 'DISCARDED'].includes(String(pb.value?.status || '')))
const canGovern = computed(() => auth.hasPermission('case_method:govern'))
const canExtractToExperiencePool = computed(() => canGovern.value && pb.value?.status === 'PUBLISHED')
const canManageExperiencePool = computed(() => canGovern.value && pb.value?.status === 'PUBLISHED')

const experienceStatusMeta: Record<ExperienceStatus, { label: string; tone: string }> = {
  CANDIDATE: { label: '候选', tone: 'candidate' },
  ENABLED: { label: '已启用', tone: 'enabled' },
  DISABLED: { label: '已停用', tone: 'disabled' }
}

const intentBanner = computed(() => {
  if (!initialIntent.value) return ''
  if (initialIntent.value === 'edit') return '已从编辑入口进入。当前仅“提炼草稿”允许修改。'
  if (initialIntent.value === 'review') return '已从审核入口进入。请在状态动作区完成通过或驳回。'
  if (initialIntent.value === 'publish') return '已从发布入口进入。发布动作已并入审核通过。'
  return ''
})

const sideFacts = computed(() => {
  if (!pb.value) return []
  return [
    { label: '方法类型', value: kindMeta[String(pb.value.methodKind || '').trim()] || pb.value.methodKind || '--' },
    { label: '案件类型', value: getCaseTypeLabel(pb.value.primaryCaseTypeCode || pb.value.caseType || '') },
    { label: '主阶段', value: String(pb.value.primaryStageCode || pb.value.stageCodes?.[0] || '--') },
    { label: '核心难点码', value: String(pb.value.primaryDifficultyCode || '--') },
    { label: '破局路径码', value: String(pb.value.primaryBreakthroughCode || '--') },
    { label: '回款路径码', value: String(pb.value.primaryRecoveryCode || '--') },
    { label: '版本', value: String(pb.value.currentVersion || 1) },
    { label: '来源类型', value: String(pb.value.sourceType || '--') }
  ]
})

function getCaseTypeLabel(code: string) {
  return caseTypeLabels[code] || code || '未设类型'
}

function formatDate(value: string) {
  return value ? value.slice(0, 10) : '--'
}

function experienceStatusLabel(status?: ExperienceStatus) {
  const key = String(status || 'CANDIDATE').trim().toUpperCase() as ExperienceStatus
  return experienceStatusMeta[key]?.label || key
}

function parseLines(value: string) {
  return value
    .split('\n')
    .map(item => item.trim())
    .filter(Boolean)
}

function describeStructured(value: unknown): string[] {
  if (value == null) return ['未填写']
  if (typeof value === 'string') return value.trim() ? [value.trim()] : ['未填写']
  if (typeof value === 'number' || typeof value === 'boolean') return [String(value)]
  if (Array.isArray(value)) {
    const items = value
      .flatMap(item => describeStructured(item))
      .filter(item => item !== '未填写')
    return items.length ? items : ['未填写']
  }
  if (typeof value === 'object') {
    const lines = Object.entries(value as Record<string, unknown>).flatMap(([key, raw]) => {
      if (raw == null || raw === '' || (Array.isArray(raw) && raw.length === 0)) return []
      const label = structuredKeyLabels[key] || key
      if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
        return [`${label}: ${String(raw)}`]
      }
      if (Array.isArray(raw)) {
        const nested = raw
          .flatMap(item => describeStructured(item))
          .filter(item => item !== '未填写')
        return nested.length ? [`${label}: ${nested.join(' / ')}`] : []
      }
      const nested = describeStructured(raw).filter(item => item !== '未填写')
      return nested.length ? [`${label}: ${nested.join('；')}`] : []
    })
    return lines.length ? lines : ['未填写']
  }
  return ['未填写']
}

function createEditableForm(source: any) {
  const draft = JSON.parse(JSON.stringify(source || {}))
  draft.summary = String(draft.summary || draft.description || '').trim()
  draft.tags = Array.isArray(draft.tags) ? draft.tags : []
  draft.investigationSteps = Array.isArray(draft.investigationSteps) ? draft.investigationSteps : []
  draft.clueChecklist = Array.isArray(draft.clueChecklist) ? draft.clueChecklist : []
  draft.riskWarnings = Array.isArray(draft.riskWarnings) ? draft.riskWarnings : []
  draft.applicableCases = draft.applicableCases && typeof draft.applicableCases === 'object' ? draft.applicableCases : {}
  draft.applicableStages = draft.applicableStages && typeof draft.applicableStages === 'object' ? draft.applicableStages : {}
  draft.coreDifficulties = draft.coreDifficulties && typeof draft.coreDifficulties === 'object' ? draft.coreDifficulties : {}
  draft.breakthroughAnalysis = draft.breakthroughAnalysis && typeof draft.breakthroughAnalysis === 'object' ? draft.breakthroughAnalysis : {}
  draft.recoveryPath = draft.recoveryPath && typeof draft.recoveryPath === 'object' ? draft.recoveryPath : {}
  draft.applicabilityBoundary = draft.applicabilityBoundary && typeof draft.applicabilityBoundary === 'object' ? draft.applicabilityBoundary : {}
  draft.primaryCaseTypeCode = String(draft.primaryCaseTypeCode || draft.caseType || '').trim()
  draft.primaryStageCode = String(draft.primaryStageCode || draft.stageCodes?.[0] || '').trim()
  draft.primaryDifficultyCode = String(draft.primaryDifficultyCode || '').trim()
  draft.primaryBreakthroughCode = String(draft.primaryBreakthroughCode || '').trim()
  draft.primaryRecoveryCode = String(draft.primaryRecoveryCode || '').trim()
  boundaryFitText.value = Array.isArray(draft.applicabilityBoundary.fitConditions) ? draft.applicabilityBoundary.fitConditions.join('\n') : ''
  boundaryNotApplicableText.value = Array.isArray(draft.applicabilityBoundary.notApplicableSituations) ? draft.applicabilityBoundary.notApplicableSituations.join('\n') : ''
  return draft
}

function buildRequestPayload() {
  const next = JSON.parse(JSON.stringify(form.value || {}))
  next.summary = String(next.summary || '').trim()
  next.description = next.summary
  next.primaryCaseTypeCode = String(next.primaryCaseTypeCode || '').trim()
  next.caseType = next.primaryCaseTypeCode
  next.caseTypeCodes = next.primaryCaseTypeCode ? [next.primaryCaseTypeCode] : []
  next.primaryStageCode = String(next.primaryStageCode || '').trim()
  next.stageCode = next.primaryStageCode
  next.stageCodes = next.primaryStageCode ? [next.primaryStageCode] : []
  next.primaryDifficultyCode = String(next.primaryDifficultyCode || '').trim()
  next.difficultyCodes = next.primaryDifficultyCode ? [next.primaryDifficultyCode] : []
  next.primaryBreakthroughCode = String(next.primaryBreakthroughCode || '').trim()
  next.breakthroughCodes = next.primaryBreakthroughCode ? [next.primaryBreakthroughCode] : []
  next.primaryRecoveryCode = String(next.primaryRecoveryCode || '').trim()
  next.recoveryCodes = next.primaryRecoveryCode ? [next.primaryRecoveryCode] : []
  next.tags = Array.isArray(next.tags) ? next.tags.map((tag: string) => String(tag || '').trim()).filter(Boolean) : []
  next.investigationSteps = Array.isArray(next.investigationSteps)
    ? next.investigationSteps
        .map((step: any, index: number) => ({
          order: index + 1,
          day: String(step.day || '').trim(),
          action: String(step.action || step.title || '').trim(),
          detail: String(step.detail || '').trim(),
          stage: String(step.stage || next.primaryStageCode || '').trim(),
          clueType: String(step.clueType || '').trim()
        }))
        .filter((step: any) => step.action)
    : []
  next.clueChecklist = Array.isArray(next.clueChecklist)
    ? next.clueChecklist
        .map((item: any) => ({
          label: String(item.label || item.type || '').trim(),
          priority: String(item.priority || 'MEDIUM').trim() || 'MEDIUM'
        }))
        .filter((item: any) => item.label)
    : []
  next.riskWarnings = Array.isArray(next.riskWarnings)
    ? next.riskWarnings
        .map((item: any) => ({
          level: String(item.level || 'MEDIUM').trim() || 'MEDIUM',
          text: String(item.text || item.description || '').trim()
        }))
        .filter((item: any) => item.text)
    : []
  next.applicableCases = { ...(next.applicableCases || {}), summary: String(next.applicableCases?.summary || '').trim() }
  next.applicableStages = { ...(next.applicableStages || {}), summary: String(next.applicableStages?.summary || '').trim() }
  next.coreDifficulties = { ...(next.coreDifficulties || {}), summary: String(next.coreDifficulties?.summary || '').trim() }
  next.breakthroughAnalysis = { ...(next.breakthroughAnalysis || {}), summary: String(next.breakthroughAnalysis?.summary || '').trim() }
  next.recoveryPath = { ...(next.recoveryPath || {}), summary: String(next.recoveryPath?.summary || '').trim() }
  next.applicabilityBoundary = {
    ...(next.applicabilityBoundary || {}),
    fitConditions: parseLines(boundaryFitText.value),
    notApplicableSituations: parseLines(boundaryNotApplicableText.value)
  }
  return next
}

function resetActionDrafts() {
  submitNote.value = ''
  reviewNote.value = ''
  withdrawReason.value = ''
  discardReason.value = ''
  disableReason.value = ''
}

function clearIntentQuery() {
  if (!route.query.intent) return
  const nextQuery = { ...route.query }
  delete nextQuery.intent
  router.replace({ path: route.path, query: nextQuery })
}

function handleInitialIntent() {
  if (!initialIntent.value) return
  if (initialIntent.value === 'edit') {
    if (pb.value?.status === 'EXTRACT_DRAFT') {
      startEdit()
    } else {
      toast.info('当前状态不可直接编辑，请先复制为新草稿。')
    }
  }
  clearIntentQuery()
  initialIntent.value = ''
}

async function fetchPlaybook() {
  loading.value = true
  error.value = ''
  try {
    const res = await apiClient.get(`/api/tenant/playbooks/${route.params.id}`)
    pb.value = res.data?.data
    form.value = createEditableForm(pb.value)
    resetActionDrafts()
    handleInitialIntent()
    await fetchLinkedExperienceItems()
  } catch (e: unknown) {
    error.value = extractApiError(e).message
  } finally {
    loading.value = false
  }
}

async function fetchLinkedExperienceItems() {
  experienceError.value = ''
  if (!canManageExperiencePool.value) {
    linkedExperienceItems.value = []
    return
  }
  experienceLoading.value = true
  try {
    const rows = await stageGuidanceApi.listExperienceItems({
      sourceId: String(route.params.id || ''),
      sourceType: 'PLAYBOOK'
    })
    linkedExperienceItems.value = rows.slice().sort((left, right) => {
      const leftRank = left.status === 'ENABLED' ? 0 : left.status === 'CANDIDATE' ? 1 : 2
      const rightRank = right.status === 'ENABLED' ? 0 : right.status === 'CANDIDATE' ? 1 : 2
      if (leftRank !== rightRank) return leftRank - rightRank
      return `${left.stageCode}-${left.title}`.localeCompare(`${right.stageCode}-${right.title}`)
    })
  } catch (e: unknown) {
    experienceError.value = extractApiError(e).message
  } finally {
    experienceLoading.value = false
  }
}

function startEdit() {
  if (!canEditDraft.value) {
    toast.info('当前状态不可编辑，请先复制为新草稿。')
    return
  }
  form.value = createEditableForm(pb.value)
  editing.value = true
}

function cancelEdit() {
  editing.value = false
  form.value = createEditableForm(pb.value)
}

async function saveEdit() {
  saving.value = true
  error.value = ''
  try {
    await apiClient.put(`/api/tenant/playbooks/${route.params.id}`, buildRequestPayload())
    editing.value = false
    toast.success('草稿已保存')
    await fetchPlaybook()
  } catch (e: unknown) {
    const info = extractApiError(e)
    error.value = info.message
    toast.error(info.message)
  } finally {
    saving.value = false
  }
}

async function runAction(actionKey: string, request: () => Promise<any>, successMessage: string, onSuccess?: (payload: any) => Promise<void> | void) {
  actionBusy.value = actionKey
  error.value = ''
  try {
    const res = await request()
    toast.success(successMessage)
    if (onSuccess) {
      await onSuccess(res.data?.data || res.data)
    } else {
      await fetchPlaybook()
    }
  } catch (e: unknown) {
    const info = extractApiError(e)
    error.value = info.message
    toast.error(info.message)
  } finally {
    actionBusy.value = ''
  }
}

function submitForReview() {
  runAction(
    'submit',
    () => apiClient.post(`/api/tenant/playbooks/${route.params.id}/submit-review`, { submitNote: submitNote.value.trim() || undefined }),
    '已提交审核'
  )
}

function approveReview() {
  runAction(
    'approve',
    () => apiClient.post(`/api/tenant/playbooks/${route.params.id}/review/approve`, { reviewNote: reviewNote.value.trim() || undefined }),
    '已审核通过'
  )
}

function rejectReview() {
  if (!reviewNote.value.trim()) {
    toast.error('驳回时必须填写审核说明')
    return
  }
  runAction(
    'reject',
    () => apiClient.post(`/api/tenant/playbooks/${route.params.id}/review/reject`, { reviewNote: reviewNote.value.trim() }),
    '已驳回为提炼草稿'
  )
}

function withdrawReview() {
  if (!withdrawReason.value.trim()) {
    toast.error('撤回待审核时必须填写撤回原因')
    return
  }
  runAction(
    'withdraw',
    () => apiClient.post(`/api/tenant/playbooks/${route.params.id}/withdraw`, { withdrawReason: withdrawReason.value.trim() }),
    '已撤回为提炼草稿'
  )
}

function discardDraft() {
  if (!discardReason.value.trim()) {
    toast.error('作废草稿时必须填写作废原因')
    return
  }
  runAction(
    'discard',
    () => apiClient.post(`/api/tenant/playbooks/${route.params.id}/discard`, { discardReason: discardReason.value.trim() }),
    '草稿已作废'
  )
}

function disableMethod() {
  if (!disableReason.value.trim()) {
    toast.error('停用已发布方法时必须填写停用原因')
    return
  }
  runAction(
    'disable',
    () => apiClient.post(`/api/tenant/playbooks/${route.params.id}/disable`, { disableReason: disableReason.value.trim() }),
    '方法已停用'
  )
}

function copyDraft() {
  runAction(
    'copy',
    () => apiClient.post(`/api/tenant/playbooks/${route.params.id}/copy-draft`),
    '已复制为新草稿',
    (payload) => {
      const nextId = payload?.id
      if (nextId) {
        router.push(`/app/playbooks/${nextId}/edit`)
      }
    }
  )
}

async function extractToExperiencePool() {
  if (!canExtractToExperiencePool.value) {
    toast.info('仅已发布方法可投影到阶段经验池。')
    return
  }
  actionBusy.value = 'extract'
  error.value = ''
  try {
    const res = await apiClient.post(`/api/tenant/case-methods/${route.params.id}/extract-items`)
    const extractedCount = Number(res.data?.data?.extractedCount || 0)
    if (extractedCount > 0) {
      toast.success(`已提取 ${extractedCount} 条阶段经验候选`)
    } else {
      toast.info('未新增阶段经验候选，现有候选可在阶段指导中继续采纳。')
    }
    await fetchLinkedExperienceItems()
  } catch (e: unknown) {
    const info = extractApiError(e)
    error.value = info.message
    toast.error(info.message)
  } finally {
    actionBusy.value = ''
  }
}

async function updateExperienceStatus(item: ExperienceItem, nextStatus: ExperienceStatus) {
  experienceBusyKey.value = `${item.id}:${nextStatus}`
  experienceError.value = ''
  try {
    await stageGuidanceApi.updateExperienceItemStatus(item.id, nextStatus)
    toast.success(nextStatus === 'ENABLED' ? '已启用阶段推荐' : '已停用阶段推荐')
    await fetchLinkedExperienceItems()
  } catch (e: unknown) {
    const info = extractApiError(e)
    experienceError.value = info.message
    toast.error(info.message)
  } finally {
    experienceBusyKey.value = ''
  }
}

function addStep() {
  const action = newStep.value.action.trim()
  if (!action) return
  form.value.investigationSteps.push({
    order: form.value.investigationSteps.length + 1,
    day: newStep.value.day.trim(),
    action,
    detail: newStep.value.detail.trim(),
    stage: newStep.value.stage.trim() || form.value.primaryStageCode || '',
    clueType: ''
  })
  newStep.value = { day: '', action: '', detail: '', stage: form.value.primaryStageCode || '' }
}

function removeStep(index: number) {
  form.value.investigationSteps.splice(index, 1)
}

function addWarning() {
  const text = newWarning.value.text.trim()
  if (!text) return
  form.value.riskWarnings.push({ level: newWarning.value.level, text })
  newWarning.value = { level: 'MEDIUM', text: '' }
}

function removeWarning(index: number) {
  form.value.riskWarnings.splice(index, 1)
}

function addClue() {
  const label = newClue.value.label.trim()
  if (!label) return
  form.value.clueChecklist.push({ label, priority: newClue.value.priority })
  newClue.value = { label: '', priority: 'MEDIUM' }
}

function removeClue(index: number) {
  form.value.clueChecklist.splice(index, 1)
}

function addTag() {
  const value = newTag.value.trim()
  if (!value) return
  if (!form.value.tags.includes(value)) form.value.tags.push(value)
  newTag.value = ''
}

function removeTag(index: number) {
  form.value.tags.splice(index, 1)
}

onMounted(fetchPlaybook)
</script>

<template>
  <div class="method-detail-page">
    <BusinessBackButton class="back-btn" />

    <div v-if="error" class="error-banner">{{ error }}</div>
    <div v-if="loading" class="loading-state">正在读取办案方法详情...</div>

    <template v-else-if="pb && editing">
      <div class="detail-shell detail-shell--editing">
        <section class="main-stage">
          <header class="detail-header">
            <div>
              <p class="eyebrow">办案方法编辑</p>
              <h1>{{ form.title || '未命名草稿' }}</h1>
              <p class="subtitle">当前仅开放提炼草稿编辑，目标是补齐提审前的关键结构化内容。</p>
            </div>
            <div class="header-actions">
              <button class="ops-btn-secondary action-btn" type="button" @click="cancelEdit">取消</button>
              <button class="ops-btn-primary action-btn" type="button" :disabled="saving" @click="saveEdit">
                {{ saving ? '保存中...' : '保存草稿' }}
              </button>
            </div>
          </header>

          <section class="document-card edit-grid edit-grid--top">
            <label class="field-block field-block--full">
              <span class="field-label">标题</span>
              <input v-model="form.title" class="ops-input text-input" type="text" placeholder="请输入方法标题" />
            </label>
            <label class="field-block field-block--full">
              <span class="field-label">摘要</span>
              <textarea v-model="form.summary" class="ops-input text-area" rows="3" placeholder="请输入方法摘要"></textarea>
            </label>
            <label class="field-block">
              <span class="field-label">案件类型码</span>
              <input v-model="form.primaryCaseTypeCode" class="ops-input text-input" type="text" placeholder="如 exec_first" />
            </label>
            <label class="field-block">
              <span class="field-label">主阶段码</span>
              <input v-model="form.primaryStageCode" class="ops-input text-input" type="text" placeholder="如 EXECUTION_APPLICATION" />
            </label>
            <label class="field-block">
              <span class="field-label">核心难点码</span>
              <input v-model="form.primaryDifficultyCode" class="ops-input text-input" type="text" placeholder="如 LOCATE_ASSET" />
            </label>
            <label class="field-block">
              <span class="field-label">破局路径码</span>
              <input v-model="form.primaryBreakthroughCode" class="ops-input text-input" type="text" placeholder="如 FREEZE_FIRST" />
            </label>
            <label class="field-block">
              <span class="field-label">回款路径码</span>
              <input v-model="form.primaryRecoveryCode" class="ops-input text-input" type="text" placeholder="如 PAYMENT_NEGOTIATION" />
            </label>
          </section>

          <section class="document-card edit-grid">
            <label class="field-block">
              <span class="field-label">适用案件</span>
              <textarea v-model="form.applicableCases.summary" class="ops-input text-area" rows="4" placeholder="请输入适用案件描述"></textarea>
            </label>
            <label class="field-block">
              <span class="field-label">适用阶段</span>
              <textarea v-model="form.applicableStages.summary" class="ops-input text-area" rows="4" placeholder="请输入适用阶段描述"></textarea>
            </label>
            <label class="field-block">
              <span class="field-label">核心难点说明</span>
              <textarea v-model="form.coreDifficulties.summary" class="ops-input text-area" rows="4" placeholder="请输入核心难点说明"></textarea>
            </label>
            <label class="field-block">
              <span class="field-label">破局判断</span>
              <textarea v-model="form.breakthroughAnalysis.summary" class="ops-input text-area" rows="4" placeholder="请输入破局判断"></textarea>
            </label>
            <label class="field-block">
              <span class="field-label">回款路径说明</span>
              <textarea v-model="form.recoveryPath.summary" class="ops-input text-area" rows="4" placeholder="请输入回款路径说明"></textarea>
            </label>
            <label class="field-block">
              <span class="field-label">适用条件</span>
              <textarea v-model="boundaryFitText" class="ops-input text-area" rows="4" placeholder="每行一条适用条件"></textarea>
            </label>
            <label class="field-block field-block--full">
              <span class="field-label">不适用情形</span>
              <textarea v-model="boundaryNotApplicableText" class="ops-input text-area" rows="4" placeholder="每行一条不适用情形"></textarea>
            </label>
          </section>

          <section class="document-card">
            <div class="section-head">
              <h2>标签</h2>
              <div class="inline-add">
                <input v-model="newTag" class="ops-input inline-input" type="text" placeholder="新增标签" @keyup.enter="addTag" />
                <button class="ops-btn-secondary mini-btn" type="button" @click="addTag">添加</button>
              </div>
            </div>
            <div class="tag-row" v-if="form.tags.length">
              <span v-for="(tag, index) in form.tags" :key="`${tag}-${index}`" class="tag-chip tag-chip--editable">
                {{ tag }}
                <button type="button" @click="removeTag(Number(index))">×</button>
              </span>
            </div>
            <p v-else class="empty-copy">暂未添加标签。</p>
          </section>

          <section class="document-card">
            <div class="section-head">
              <h2>操作路径</h2>
              <p class="section-note">至少补齐 3 条步骤后再提审。</p>
            </div>
            <div v-for="(step, index) in form.investigationSteps" :key="`${step.action}-${index}`" class="editable-row">
              <span class="row-order">{{ Number(index) + 1 }}</span>
              <input v-model="step.day" class="ops-input short-input" type="text" placeholder="D1" />
              <input v-model="step.stage" class="ops-input short-wide-input" type="text" placeholder="阶段码" />
              <input v-model="step.action" class="ops-input text-input flex-input" type="text" placeholder="步骤动作" />
              <input v-model="step.detail" class="ops-input text-input flex-input" type="text" placeholder="步骤说明" />
              <button class="remove-btn" type="button" @click="removeStep(Number(index))">×</button>
            </div>
            <div class="editable-row add-row">
              <span class="row-order">+</span>
              <input v-model="newStep.day" class="ops-input short-input" type="text" placeholder="Dn" />
              <input v-model="newStep.stage" class="ops-input short-wide-input" type="text" placeholder="阶段码" />
              <input v-model="newStep.action" class="ops-input text-input flex-input" type="text" placeholder="步骤动作" />
              <input v-model="newStep.detail" class="ops-input text-input flex-input" type="text" placeholder="步骤说明" @keyup.enter="addStep" />
              <button class="ops-btn-secondary mini-btn" type="button" @click="addStep">添加</button>
            </div>
          </section>

          <section class="split-grid split-grid--editor">
            <article class="document-card">
              <div class="section-head">
                <h2>关键线索</h2>
              </div>
              <div v-for="(item, index) in form.clueChecklist" :key="`${item.label}-${index}`" class="editable-row">
                <select v-model="item.priority" class="ops-input short-wide-input">
                  <option value="HIGH">高</option>
                  <option value="MEDIUM">中</option>
                  <option value="LOW">低</option>
                </select>
                <input v-model="item.label" class="ops-input text-input flex-input" type="text" placeholder="线索说明" />
                <button class="remove-btn" type="button" @click="removeClue(Number(index))">×</button>
              </div>
              <div class="editable-row add-row">
                <select v-model="newClue.priority" class="ops-input short-wide-input">
                  <option value="HIGH">高</option>
                  <option value="MEDIUM">中</option>
                  <option value="LOW">低</option>
                </select>
                <input v-model="newClue.label" class="ops-input text-input flex-input" type="text" placeholder="新增线索" @keyup.enter="addClue" />
                <button class="ops-btn-secondary mini-btn" type="button" @click="addClue">添加</button>
              </div>
            </article>

            <article class="document-card">
              <div class="section-head">
                <h2>风险提醒</h2>
              </div>
              <div v-for="(item, index) in form.riskWarnings" :key="`${item.text}-${index}`" class="editable-row">
                <select v-model="item.level" class="ops-input short-wide-input">
                  <option value="HIGH">高</option>
                  <option value="MEDIUM">中</option>
                  <option value="LOW">低</option>
                </select>
                <input v-model="item.text" class="ops-input text-input flex-input" type="text" placeholder="风险提醒" />
                <button class="remove-btn" type="button" @click="removeWarning(Number(index))">×</button>
              </div>
              <div class="editable-row add-row">
                <select v-model="newWarning.level" class="ops-input short-wide-input">
                  <option value="HIGH">高</option>
                  <option value="MEDIUM">中</option>
                  <option value="LOW">低</option>
                </select>
                <input v-model="newWarning.text" class="ops-input text-input flex-input" type="text" placeholder="新增风险提醒" @keyup.enter="addWarning" />
                <button class="ops-btn-secondary mini-btn" type="button" @click="addWarning">添加</button>
              </div>
            </article>
          </section>
        </section>

        <aside class="detail-rail">
          <section class="rail-card">
            <p class="rail-label">当前状态</p>
            <span class="status-chip" :class="`status-chip--${statusInfo.tone}`">{{ statusInfo.label }}</span>
            <p class="rail-note">编辑完成后先保存，再在阅读态执行提审或审核动作。</p>
          </section>
        </aside>
      </div>
    </template>

    <template v-else-if="pb">
      <div class="detail-shell">
        <section class="main-stage">
          <header class="detail-header">
            <div>
              <p class="eyebrow">办案方法详情</p>
              <h1>{{ pb.title }}</h1>
              <div class="headline-meta">
                <span class="status-chip" :class="`status-chip--${statusInfo.tone}`">{{ statusInfo.label }}</span>
                <span class="meta-chip">{{ kindMeta[pb.methodKind] || pb.methodKind || '办案方法' }}</span>
                <span class="meta-chip">{{ getCaseTypeLabel(pb.primaryCaseTypeCode || pb.caseType || '') }}</span>
                <span class="meta-chip">{{ pb.primaryStageCode || pb.stageCodes?.[0] || '未设阶段' }}</span>
              </div>
              <p class="subtitle">{{ pb.summary || pb.description || '暂无方法摘要。' }}</p>
            </div>
            <div class="header-actions">
              <button v-if="canEditDraft" class="ops-btn-primary action-btn" type="button" @click="startEdit">编辑草稿</button>
              <button v-if="canCopy" class="ops-btn-secondary action-btn" type="button" :disabled="actionBusy === 'copy'" @click="copyDraft">
                {{ actionBusy === 'copy' ? '复制中...' : '复制为新草稿' }}
              </button>
            </div>
          </header>

          <div v-if="intentBanner" class="intent-banner">{{ intentBanner }}</div>

          <section class="action-deck">
            <article v-if="canSubmit" class="action-card action-card--primary">
              <div>
                <p class="action-eyebrow">状态动作</p>
                <h2>提交审核</h2>
                <p>提交前确认标题、摘要、适用边界和操作路径都已经补齐。</p>
              </div>
              <textarea v-model="submitNote" class="ops-input text-area" rows="3" placeholder="提交备注，可选"></textarea>
              <button class="ops-btn-primary action-btn" type="button" :disabled="actionBusy === 'submit'" @click="submitForReview">
                {{ actionBusy === 'submit' ? '提交中...' : '提交审核' }}
              </button>
            </article>

            <article v-if="canApprove || canReject" class="action-card">
              <div>
                <p class="action-eyebrow">审核动作</p>
                <h2>审核与发布</h2>
                <p>审核通过会直接进入“已发布”；驳回则回退为提炼草稿。</p>
              </div>
              <textarea v-model="reviewNote" class="ops-input text-area" rows="3" placeholder="审核说明；驳回时必填"></textarea>
              <div class="action-row">
                <button class="ops-btn-primary action-btn" type="button" :disabled="actionBusy === 'approve'" @click="approveReview">
                  {{ actionBusy === 'approve' ? '处理中...' : '审核通过' }}
                </button>
                <button class="ops-btn-secondary action-btn" type="button" :disabled="actionBusy === 'reject'" @click="rejectReview">
                  {{ actionBusy === 'reject' ? '处理中...' : '驳回修改' }}
                </button>
              </div>
            </article>

            <article v-if="canWithdraw" class="action-card">
              <div>
                <p class="action-eyebrow">状态动作</p>
                <h2>撤回待审核</h2>
                <p>只有创建人或治理角色可撤回。撤回后回到提炼草稿。</p>
              </div>
              <textarea v-model="withdrawReason" class="ops-input text-area" rows="3" placeholder="撤回原因，必填"></textarea>
              <button class="ops-btn-secondary action-btn" type="button" :disabled="actionBusy === 'withdraw'" @click="withdrawReview">
                {{ actionBusy === 'withdraw' ? '处理中...' : '撤回待审核' }}
              </button>
            </article>

            <article v-if="canDiscard" class="action-card">
              <div>
                <p class="action-eyebrow">状态动作</p>
                <h2>作废草稿</h2>
                <p>作废后不会删除记录，但会退出有效工作面。</p>
              </div>
              <textarea v-model="discardReason" class="ops-input text-area" rows="3" placeholder="作废原因，必填"></textarea>
              <button class="ops-btn-secondary action-btn" type="button" :disabled="actionBusy === 'discard'" @click="discardDraft">
                {{ actionBusy === 'discard' ? '处理中...' : '作废草稿' }}
              </button>
            </article>

            <article v-if="canDisable" class="action-card">
              <div>
                <p class="action-eyebrow">状态动作</p>
                <h2>停用方法</h2>
                <p>停用后保留历史引用，但不再作为活跃方法继续使用。</p>
              </div>
              <textarea v-model="disableReason" class="ops-input text-area" rows="3" placeholder="停用原因，必填"></textarea>
              <button class="ops-btn-secondary action-btn" type="button" :disabled="actionBusy === 'disable'" @click="disableMethod">
                {{ actionBusy === 'disable' ? '处理中...' : '停用方法' }}
              </button>
            </article>

            <article v-if="canExtractToExperiencePool" class="action-card">
              <div>
                <p class="action-eyebrow">治理动作</p>
                <h2>投影到阶段经验池</h2>
                <p>将已发布方法的步骤、线索与风险提醒沉淀为阶段经验候选，供案件阶段指导推荐与采纳。</p>
              </div>
              <button class="ops-btn-secondary action-btn" type="button" :disabled="actionBusy === 'extract'" @click="extractToExperiencePool">
                {{ actionBusy === 'extract' ? '提取中...' : '生成阶段经验候选' }}
              </button>
            </article>
          </section>

          <section v-if="canManageExperiencePool" class="document-card">
            <div class="section-head section-head--stacked">
              <div>
                <h2>关联阶段经验</h2>
                <p class="section-note">投影后的事项默认进入候选态，启用后才会参与案件阶段指导推荐。</p>
              </div>
              <span class="meta-chip">{{ linkedExperienceItems.length }} 条</span>
            </div>

            <div v-if="experienceLoading" class="loading-state loading-state--inline">正在读取关联阶段经验...</div>
            <p v-else-if="experienceError" class="error-copy">{{ experienceError }}</p>
            <div v-else-if="linkedExperienceItems.length" class="experience-item-list">
              <article v-for="item in linkedExperienceItems" :key="item.id" class="experience-item-card">
                <div class="experience-item-main">
                  <div class="experience-item-topline">
                    <p class="experience-item-title">{{ item.title }}</p>
                    <span class="experience-status-chip" :class="`experience-status-chip--${String(item.status || '').toLowerCase()}`">
                      {{ experienceStatusLabel(item.status) }}
                    </span>
                  </div>
                  <p class="experience-item-meta">{{ item.stageCode || '未设阶段' }} · {{ item.description || '未填写说明' }}</p>
                </div>
                <div class="experience-item-actions">
                  <button
                    v-if="item.status === 'CANDIDATE' || item.status === 'DISABLED'"
                    class="ops-btn-secondary mini-btn"
                    type="button"
                    :disabled="experienceBusyKey === `${item.id}:ENABLED`"
                    @click="updateExperienceStatus(item, 'ENABLED')"
                  >
                    {{ experienceBusyKey === `${item.id}:ENABLED` ? '处理中...' : item.status === 'CANDIDATE' ? '启用推荐' : '重新启用' }}
                  </button>
                  <button
                    v-if="item.status === 'ENABLED'"
                    class="ops-btn-secondary mini-btn"
                    type="button"
                    :disabled="experienceBusyKey === `${item.id}:DISABLED`"
                    @click="updateExperienceStatus(item, 'DISABLED')"
                  >
                    {{ experienceBusyKey === `${item.id}:DISABLED` ? '处理中...' : '停用推荐' }}
                  </button>
                </div>
              </article>
            </div>
            <p v-else class="section-empty">尚未生成关联阶段经验候选。</p>
          </section>

          <section class="document-card">
            <div class="section-head">
              <h2>摘要与标签</h2>
              <div class="tag-row" v-if="pb.tags?.length">
                <span v-for="tag in pb.tags" :key="tag" class="tag-chip">{{ tag }}</span>
              </div>
            </div>
            <p class="body-copy">{{ pb.summary || pb.description || '暂无方法摘要。' }}</p>
          </section>

          <section class="split-grid">
            <article class="document-card">
              <h2>适用案件</h2>
              <ul class="bullet-list">
                <li v-for="line in describeStructured(pb.applicableCases)" :key="line">{{ line }}</li>
              </ul>
            </article>
            <article class="document-card">
              <h2>适用阶段</h2>
              <ul class="bullet-list">
                <li v-for="line in describeStructured(pb.applicableStages)" :key="line">{{ line }}</li>
              </ul>
            </article>
            <article class="document-card">
              <h2>核心难点说明</h2>
              <ul class="bullet-list">
                <li v-for="line in describeStructured(pb.coreDifficulties)" :key="line">{{ line }}</li>
              </ul>
            </article>
            <article class="document-card">
              <h2>破局判断</h2>
              <ul class="bullet-list">
                <li v-for="line in describeStructured(pb.breakthroughAnalysis)" :key="line">{{ line }}</li>
              </ul>
            </article>
            <article class="document-card">
              <h2>回款路径说明</h2>
              <ul class="bullet-list">
                <li v-for="line in describeStructured(pb.recoveryPath)" :key="line">{{ line }}</li>
              </ul>
            </article>
            <article class="document-card">
              <h2>适用边界</h2>
              <ul class="bullet-list">
                <li v-for="line in describeStructured(pb.applicabilityBoundary)" :key="line">{{ line }}</li>
              </ul>
            </article>
          </section>

          <section class="document-card" v-if="pb.investigationSteps?.length">
            <div class="section-head">
              <h2>操作路径</h2>
              <p class="section-note">{{ pb.investigationSteps.length }} 条已沉淀步骤</p>
            </div>
            <div class="timeline-list">
              <article v-for="(step, index) in pb.investigationSteps" :key="`${step.action || step.title}-${index}`" class="timeline-item">
                <div class="timeline-index">{{ Number(index) + 1 }}</div>
                <div>
                  <p class="timeline-title">{{ step.action || step.title || `步骤 ${Number(index) + 1}` }}</p>
                  <p class="timeline-meta">{{ step.stage || pb.primaryStageCode || '未设阶段' }} <span v-if="step.day">· {{ step.day }}</span></p>
                  <p v-if="step.detail" class="timeline-detail">{{ step.detail }}</p>
                </div>
              </article>
            </div>
          </section>

          <section class="split-grid">
            <article class="document-card" v-if="pb.clueChecklist?.length">
              <div class="section-head">
                <h2>关键线索</h2>
                <p class="section-note">至少 1 条方可满足发布门槛</p>
              </div>
              <div class="compact-list">
                <div v-for="(item, index) in pb.clueChecklist" :key="`${item.label || item.type}-${index}`" class="compact-item">
                  <span class="compact-kicker">{{ item.priority || 'MEDIUM' }}</span>
                  <span>{{ item.label || item.type }}</span>
                </div>
              </div>
            </article>

            <article class="document-card" v-if="pb.riskWarnings?.length">
              <div class="section-head">
                <h2>风险提醒</h2>
                <p class="section-note">至少 1 条方可满足发布门槛</p>
              </div>
              <div class="compact-list">
                <div v-for="(item, index) in pb.riskWarnings" :key="`${item.text}-${index}`" class="compact-item compact-item--warning">
                  <span class="compact-kicker">{{ item.level || 'MEDIUM' }}</span>
                  <span>{{ item.text }}</span>
                </div>
              </div>
            </article>
          </section>
        </section>

        <aside class="detail-rail">
          <section class="rail-card">
            <p class="rail-label">流转状态</p>
            <span class="status-chip" :class="`status-chip--${statusInfo.tone}`">{{ statusInfo.label }}</span>
            <div class="rail-stats">
              <div>
                <span class="rail-metric">{{ pb.stepsCount || 0 }}</span>
                <span class="rail-caption">步骤</span>
              </div>
              <div>
                <span class="rail-metric">{{ pb.cluesCount || 0 }}</span>
                <span class="rail-caption">线索</span>
              </div>
              <div>
                <span class="rail-metric">{{ pb.warningsCount || 0 }}</span>
                <span class="rail-caption">风险</span>
              </div>
            </div>
          </section>

          <section class="rail-card">
            <p class="rail-label">来源与效果</p>
            <ul class="bullet-list bullet-list--tight">
              <li>来源案件: {{ pb.sourceCaseId || '未关联' }}</li>
              <li>平均回收率: {{ Number(pb.avgRecoveryRate || 0) > 0 ? `${pb.avgRecoveryRate}%` : '未沉淀' }}</li>
              <li>平均周期: {{ Number(pb.avgDurationDays || 0) > 0 ? `${pb.avgDurationDays} 天` : '未沉淀' }}</li>
              <li>采纳次数: {{ pb.usageCount || 0 }}</li>
            </ul>
          </section>

          <section class="rail-card">
            <p class="rail-label">结构锚点</p>
            <ul class="bullet-list bullet-list--tight">
              <li v-for="item in sideFacts" :key="item.label">{{ item.label }}: {{ item.value }}</li>
            </ul>
          </section>

          <section class="rail-card">
            <p class="rail-label">审计信息</p>
            <ul class="bullet-list bullet-list--tight">
              <li>创建人: {{ pb.createdBy || '系统' }}</li>
              <li>创建时间: {{ formatDate(pb.createdAt) }}</li>
              <li>更新时间: {{ formatDate(pb.updatedAt) }}</li>
              <li>提交时间: {{ formatDate(pb.submittedAt) }}</li>
              <li>审核时间: {{ formatDate(pb.reviewedAt) }}</li>
            </ul>
          </section>
        </aside>
      </div>
    </template>
  </div>
</template>

<style scoped>
.method-detail-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  color: var(--text-primary, #111c2d);
}

.back-btn {
  align-self: flex-start;
  padding: 0;
  border: 0;
  background: none;
  color: var(--primary, #0a66ff);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.error-banner,
.intent-banner {
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--surface-container-low, #eaf1ff);
  font-size: 11px;
  letter-spacing: 0.05px;
}

.error-banner {
  background: rgba(197, 29, 19, 0.08);
  color: #9f2219;
}

.loading-state {
  padding: 40px 24px;
  border-radius: 6px;
  background: var(--surface-container-lowest, #ffffff);
  color: var(--text-secondary, #4f6382);
  font-size: 14px;
}

.detail-shell {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  gap: 12px;
}

.detail-shell--editing {
  grid-template-columns: minmax(0, 1fr) 240px;
}

.main-stage {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.detail-header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
}

.eyebrow,
.field-label,
.rail-label,
.action-eyebrow,
.section-note,
.subtitle,
.meta-chip,
.rail-caption,
.body-copy,
.bullet-list,
.compact-item,
.timeline-meta,
.timeline-detail,
.rail-note {
  font-size: 11px;
  letter-spacing: 0.05px;
}

.eyebrow,
.rail-label,
.action-eyebrow {
  margin: 0 0 6px;
  color: var(--text-secondary, #4f6382);
  font-weight: 700;
}

.detail-header h1 {
  margin: 0;
  font-size: 28px;
  line-height: 1.15;
}

.subtitle,
.body-copy,
.rail-note,
.timeline-detail,
.timeline-meta,
.bullet-list,
.compact-item {
  color: var(--text-secondary, #4f6382);
  line-height: 1.6;
}

.headline-meta,
.header-actions,
.action-row,
.section-head,
.tag-row,
.inline-add,
.editable-row,
.rail-stats {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}

.headline-meta {
  margin: 8px 0 0;
}

.meta-chip,
.tag-chip {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  background: rgba(10, 102, 255, 0.08);
  color: var(--primary, #0a66ff);
  font-weight: 700;
}

.tag-chip--editable button {
  margin-left: 6px;
  border: 0;
  background: none;
  color: inherit;
  font-size: 12px;
  cursor: pointer;
}

.status-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}

.status-chip--draft {
  background: rgba(245, 158, 11, 0.12);
  color: #9a6700;
}

.status-chip--review {
  background: rgba(10, 102, 255, 0.12);
  color: #0a66ff;
}

.status-chip--published {
  background: rgba(21, 128, 61, 0.12);
  color: #15803d;
}

.status-chip--disabled,
.status-chip--discarded,
.status-chip--unknown {
  background: rgba(79, 99, 130, 0.12);
  color: #4f6382;
}

.action-btn,
.mini-btn {
  min-height: 32px;
  padding: 0 14px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.mini-btn {
  padding: 0 10px;
  font-size: 12px;
}

.action-deck,
.split-grid,
.edit-grid {
  display: grid;
  gap: 12px;
}

.action-deck {
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
}

.split-grid,
.edit-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.split-grid--editor {
  align-items: start;
}

.edit-grid--top {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.document-card,
.action-card,
.rail-card {
  padding: 16px;
  border-radius: 6px;
  background: var(--surface-container-lowest, #ffffff);
}

.action-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  box-shadow: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
}

.action-card--primary {
  background: linear-gradient(180deg, rgba(10, 102, 255, 0.06), #ffffff 55%);
}

.action-card h2,
.document-card h2 {
  margin: 0;
  font-size: 18px;
}

.action-card p,
.section-note,
.rail-note {
  margin: 0;
}

.section-head {
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 10px;
}

.section-head--stacked {
  align-items: flex-start;
}

.field-block {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-block--full {
  grid-column: 1 / -1;
}

.text-input,
.inline-input,
.short-input,
.short-wide-input,
.text-area {
  width: 100%;
  padding: 8px 10px;
  font-size: 13px;
}

.text-area {
  resize: vertical;
}

.inline-input {
  width: 120px;
}

.short-input {
  width: 68px;
}

.short-wide-input {
  width: 120px;
}

.flex-input {
  flex: 1 1 160px;
}

.remove-btn {
  border: 0;
  background: none;
  color: #9f2219;
  font-size: 16px;
  cursor: pointer;
}

.row-order {
  width: 20px;
  color: var(--text-secondary, #4f6382);
  font-size: 11px;
  font-weight: 700;
  text-align: center;
}

.timeline-list,
.compact-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.timeline-item,
.compact-item {
  display: flex;
  gap: 12px;
  align-items: flex-start;
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--surface-container-low, #eaf1ff);
}

.timeline-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 999px;
  background: linear-gradient(135deg, #0a66ff 0%, #39a7ff 100%);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  flex-shrink: 0;
}

.timeline-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
}

.compact-item {
  justify-content: space-between;
}

.compact-item--warning {
  background: rgba(245, 158, 11, 0.12);
}

.loading-state--inline {
  padding: 16px 14px;
  font-size: 12px;
}

.error-copy {
  margin: 0;
  color: #9f2219;
  font-size: 12px;
}

.experience-item-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.experience-item-card {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 6px;
  background: rgba(17, 28, 45, 0.03);
}

.experience-item-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.experience-item-topline {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.experience-item-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary, #111c2d);
}

.experience-item-meta {
  margin: 0;
  font-size: 12px;
  color: var(--text-secondary, #5f6b7a);
  line-height: 1.5;
}

.experience-item-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.experience-status-chip {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.experience-status-chip--candidate {
  background: rgba(193, 132, 0, 0.12);
  color: #8a5a00;
}

.experience-status-chip--enabled {
  background: rgba(12, 128, 77, 0.12);
  color: #0d6b44;
}

.experience-status-chip--disabled {
  background: rgba(95, 107, 122, 0.12);
  color: #4f5c69;
}

.compact-kicker {
  flex-shrink: 0;
  font-size: 11px;
  font-weight: 700;
  color: var(--primary, #0a66ff);
}

.bullet-list {
  margin: 0;
  padding-left: 18px;
}

.bullet-list--tight {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.detail-rail {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rail-card {
  background: var(--surface-container-low, #eaf1ff);
}

.rail-stats {
  margin-top: 12px;
  justify-content: space-between;
}

.rail-metric {
  display: block;
  font-size: 24px;
  line-height: 1;
  font-weight: 800;
}

@media (max-width: 1180px) {
  .detail-shell,
  .detail-shell--editing {
    grid-template-columns: 1fr;
  }

  .detail-rail {
    order: -1;
  }

  .edit-grid--top {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 768px) {
  .detail-header,
  .section-head {
    flex-direction: column;
  }

  .split-grid,
  .edit-grid,
  .edit-grid--top,
  .action-deck {
    grid-template-columns: 1fr;
  }

  .detail-header h1 {
    font-size: 24px;
  }
}
</style>