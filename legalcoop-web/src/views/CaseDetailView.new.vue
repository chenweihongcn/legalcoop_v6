<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { extractApiError } from '../composables/useApiError'
import { useLawyerOptions } from '../composables/useLawyerOptions'
import { caseApi } from '../api/cases'
import { getTypeLabel } from '../config/caseTypeLabels'
import { getMainStatusLabel, toCaseHandlingStatus } from '../config/caseStageStatus'
import { BUSINESS_STAGE_CODES, BUSINESS_STAGE_OPTIONS, normalizeBusinessStageCode, resolveBusinessStageCodeForDetail } from '../config/caseBusinessStage'
import type { CaseDetailDTO } from '../types/cases'
import { useAuthStore } from '../stores/auth'
import apiClient from '../api/client'
import LawyerSelector from '../components/LawyerSelector.vue'
import GraphTabView from './GraphTabView.vue'
import PropertyPanoramaView from './PropertyPanoramaView.vue'
import EvidenceTabView from './EvidenceTabView.vue'
import DocumentTabView from './DocumentTabView.vue'
import TimelineTabView from './TimelineTabView.vue'
import TaskAlertTabView from './TaskAlertTabView.vue'
import AuditTabView from './AuditTabView.vue'
import FundTabView from './FundTabView.vue'
import ArchiveTabView from './ArchiveTabView.vue'
import CollaborationTabView from './CollaborationTabView.vue'
import ScheduleTabView from './ScheduleTabView.vue'
import CaseWorkbenchTabView from './CaseWorkbenchTabView.vue'
import StatementWorkbenchView from './StatementWorkbenchView.vue'
import FundSummaryBar from '../components/FundSummaryBar.vue'

const route = useRoute()
const router = useRouter()
const caseId = computed(() => route.params.caseId as string)

const detail = ref<CaseDetailDTO | null>(null)
const loading = ref(false)
const error = ref('')
const activeTab = ref('workbench')
const auth = useAuthStore()
const isTeamLead = computed(() => auth.roleCode === 'team_lead')
const railCollapsed = ref(false)
const { lawyerOptions, lawyerOptionsLoading, lawyerOptionsError, fetchLawyerOptions } = useLawyerOptions()

// ── Lifecycle ──
const LIFECYCLE_STAGES = ['STARTING', 'PROCESSING', 'PAUSED', 'HANDLING_TERMINATED', 'COMPLETED', 'ARCHIVED'] as const
const LIFECYCLE_LABELS: Record<string, string> = {
  STARTING: '启动中',
  PROCESSING: '办理中',
  STALLED: '停滞中',
  PAUSED: '暂停办理',
  HANDLING_TERMINATED: '终止办理',
  COMPLETED: '已办结',
  ARCHIVED: '已归档',
}

const OBJECTIVE_STAGES = BUSINESS_STAGE_CODES

const currentLifecycle = computed(() => {
  const d = detail.value
  if (!d) return 'PROCESSING'
  const lifecycle = String(d.lifecycleStatus || '').trim().toUpperCase()
  if (LIFECYCLE_STAGES.includes(lifecycle as any)) return lifecycle
  const handling = toCaseHandlingStatus(d.stageCode, d.status, d.mainStatusCode, d.lifecycleStatus)
  return LIFECYCLE_STAGES.includes(handling as any) ? handling : 'PROCESSING'
})

const currentObjectiveStageCode = computed(() => detail.value ? resolveBusinessStageCodeForDetail(detail.value) : 'FIRST_ENFORCEMENT')

const currentObjectiveStageIndex = computed(() => {
  const idx = OBJECTIVE_STAGES.indexOf(currentObjectiveStageCode.value as typeof OBJECTIVE_STAGES[number])
  return idx >= 0 ? idx : 0
})

const interventionObjectiveStageCode = computed(() => {
  const raw = String(detail.value?.lawyerEntryStageCode || '').trim().toUpperCase()
  const normalized = normalizeBusinessStageCode(raw.endsWith('_ENTRY') ? raw.replace(/_ENTRY$/, '') : raw)
  if (normalized) return normalized
  return currentObjectiveStageCode.value
})

const interventionObjectiveStageIndex = computed(() => {
  const idx = OBJECTIVE_STAGES.indexOf(interventionObjectiveStageCode.value as typeof OBJECTIVE_STAGES[number])
  return idx >= 0 ? idx : 0
})

const objectiveInterventionPercent = computed(() => {
  const current = currentObjectiveStageIndex.value
  const start = interventionObjectiveStageIndex.value
  const remainingStageCount = Math.max(OBJECTIVE_STAGES.length - start, 1)
  if (current < start) return 0
  return Math.round(((current - start + 1) / remainingStageCount) * 100)
})

const currentLifecycleIndex = computed(() => {
  const idx = LIFECYCLE_STAGES.indexOf(currentLifecycle.value as typeof LIFECYCLE_STAGES[number])
  return idx >= 0 ? idx : 0
})

const lifecycleProgressPercent = computed(() => Math.round(((currentLifecycleIndex.value + 1) / LIFECYCLE_STAGES.length) * 100))
const currentLifecycleLabel = computed(() => LIFECYCLE_LABELS[currentLifecycle.value] || currentLifecycle.value)
const currentObjectiveStageLabel = computed(() => getMainStatusLabel(currentObjectiveStageCode.value) || currentObjectiveStageCode.value)

const canTransition = computed(() => auth.roleCode === 'team_lead' || auth.isAdmin)
const availableTransitions = computed(() => LIFECYCLE_STAGES.filter(s => s !== currentLifecycle.value))

// ── Transition modal ──
interface TransitionRecord { id: string; fromStatus: string; toStatus: string; reason: string | null; operatorName: string; createdAt: string; isRollback?: boolean }
const transitionHistory = ref<TransitionRecord[]>([])
const showTransitionModal = ref(false)
const transitionTarget = ref('')
const transitionReason = ref('')
const transitionSaving = ref(false)
const transitionError = ref('')

function openTransitionModal(target: string) {
  transitionTarget.value = target
  transitionReason.value = ''
  transitionError.value = ''
  showTransitionModal.value = true
}

const needsReason = computed(() => {
  const fromIdx = LIFECYCLE_STAGES.indexOf(currentLifecycle.value as any)
  const toIdx = LIFECYCLE_STAGES.indexOf(transitionTarget.value as any)
  return fromIdx >= 0 && toIdx >= 0 && toIdx < fromIdx
})

function mapTransitionError(raw: string): string {
  if (!raw) return '状态流转失败，请稍后重试'
  if (raw.includes('toStatus is required') || raw.includes('请选择目标状态')) return '请选择目标状态'
  if (raw.includes('INVALID_STATUS') || raw.includes('目标状态无效')) return '目标状态无效'
  if (raw.includes('SELF_TRANSITION_NOT_ALLOWED')) return '目标状态与当前状态一致'
  if (raw.includes('TRANSITION_DENIED') || raw.includes('不允许')) return '当前状态不允许流转到目标状态'
  if (raw.includes('AUDIT_REASON_REQUIRED')) return '回退流转必须填写原因'
  if (raw.includes('INSUFFICIENT_PRIVILEGE')) return '当前流转需要更高权限'
  if (raw.includes('reason') || raw.includes('原因')) return '请填写流转原因'
  if (raw.includes('无权限') || raw.includes('FORBIDDEN')) return '无权限执行此操作，需要团队主管或管理员角色'
  return '状态流转失败，请稍后重试'
}

async function submitTransition() {
  if (needsReason.value && !transitionReason.value.trim()) {
    transitionError.value = '请填写流转原因'
    return
  }
  transitionSaving.value = true
  transitionError.value = ''
  try {
    await apiClient.post(`/api/tenant/cases/${caseId.value}/lifecycle-transition`, {
      toStatus: transitionTarget.value,
      reason: transitionReason.value || undefined,
    })
    showTransitionModal.value = false
    await fetchDetail()
    await fetchTransitionHistory()
  } catch (e: unknown) {
    transitionError.value = mapTransitionError((e as any)?.response?.data?.message || '')
  } finally { transitionSaving.value = false }
}

async function fetchTransitionHistory() {
  try {
    const res = await apiClient.get(`/api/tenant/cases/${caseId.value}/lifecycle-transitions`)
    transitionHistory.value = res.data?.items || []
  } catch { transitionHistory.value = [] }
}

// ── Tabs ──
const tabs = [
  { key: 'workbench', label: '工作台', icon: 'command' },
  { key: 'graph', label: '案件关系', icon: 'graph' },
  { key: 'property', label: '财产全景', icon: 'property' },
  { key: 'evidence', label: '证据中心', icon: 'evidence' },
  { key: 'statements', label: '资金流水', icon: 'statements' },
  { key: 'timeline', label: '时间线', icon: 'timeline' },
  { key: 'tasks', label: '任务/预警', icon: 'tasks' },
  { key: 'funds', label: '案款', icon: 'funds' },
  { key: 'files', label: '文件/卷宗', icon: 'files' },
  { key: 'audit', label: '审计', icon: 'audit' },
  { key: 'archive', label: '归档/复盘', icon: 'archive' },
  { key: 'collaboration', label: '协作/对接', icon: 'collab' },
  { key: 'schedule', label: '日程/计划', icon: 'schedule' },
]

const activeTabs = ['workbench', 'graph', 'property', 'evidence', 'statements', 'files', 'timeline', 'tasks', 'funds', 'audit', 'archive', 'collaboration', 'schedule']

const TAB_ICONS: Record<string, string> = {
  command: '◎', graph: '⊞', property: '◈', evidence: '⊡', statements: '⫘',
  timeline: '⊕', tasks: '⊘', funds: '⊜', files: '⊟', audit: '⊠',
  archive: '⊡', collab: '⊞', schedule: '⊙',
}

const fundSubView = ref('')

function setActiveTab(tab: string, subView?: string) {
  if (tab === 'assets' || tab === 'clues') tab = 'property'
  if (!activeTabs.includes(tab)) return
  if (tab === 'funds' && subView) fundSubView.value = subView
  if (activeTab.value === tab && !subView) return
  activeTab.value = tab
  router.replace({ query: { ...route.query, tab } })
}

function syncTabFromQuery() {
  let queryTab = Array.isArray(route.query.tab) ? route.query.tab[0] : route.query.tab
  if (queryTab === 'assets' || queryTab === 'clues') queryTab = 'property'
  if (typeof queryTab === 'string' && activeTabs.includes(queryTab)) {
    activeTab.value = queryTab
  }
}

// ── Edit modal ──
const showEdit = ref(false)
const editForm = ref<Record<string, any>>({})
const editStageBaseline = ref('')
const editManagerLawyerBaseline = ref('')
const editSaving = ref(false)
const editError = ref('')
const editStageOptions = BUSINESS_STAGE_OPTIONS

const riskLabels: Record<string, string> = { HIGH: '高风险', MEDIUM: '中等', NORMAL: '正常', LOW: '低风险' }

function openEditModal() {
  if (!detail.value) return
  if (!lawyerOptions.value.length && !lawyerOptionsLoading.value) {
    void fetchLawyerOptions()
  }
  const editableStageCode = resolveBusinessStageCodeForDetail(detail.value)
  const selectedManagerLawyerId = String(detail.value.managerLawyerId || detail.value.managerLawyer || '').trim()
  editStageBaseline.value = editableStageCode
  editManagerLawyerBaseline.value = selectedManagerLawyerId
  editForm.value = {
    caseName: detail.value.caseName ?? '',
    clientName: detail.value.clientName ?? '',
    stageCode: editableStageCode,
    riskLevel: detail.value.riskLevel ?? '',
    filingCourt: detail.value.filingCourt ?? '',
    managerLawyerId: selectedManagerLawyerId,
  }
  editError.value = ''
  showEdit.value = true
}

async function saveEdit() {
  editSaving.value = true
  editError.value = ''
  try {
    const fields: Record<string, string> = {}
    if (editForm.value.caseName !== (detail.value?.caseName || '')) fields.caseName = String(editForm.value.caseName || '')
    if (editForm.value.clientName !== (detail.value?.clientName || '')) fields.clientName = String(editForm.value.clientName || '')
    if (editForm.value.stageCode !== editStageBaseline.value) fields.stageCode = String(editForm.value.stageCode || '')
    if (editForm.value.riskLevel !== (detail.value?.riskLevel || '')) fields.riskLevel = String(editForm.value.riskLevel || '')
    if (editForm.value.filingCourt !== (detail.value?.filingCourt || '')) fields.filingCourt = String(editForm.value.filingCourt || '')
    if (editForm.value.managerLawyerId !== editManagerLawyerBaseline.value) fields.managerLawyerId = editForm.value.managerLawyerId || null
    if (Object.keys(fields).length === 0) { showEdit.value = false; return }
    const updated = await caseApi.updateCase(caseId.value, fields)
    showEdit.value = false
    await fetchDetail()
    if (updated?.matterRecalc?.currentMainItemCodeInvalid) {
      alert('阶段切换后原主事项已不适用，系统已自动清空，请在事项配置处重新选择。')
    } else if (updated?.matterRecalc?.subItemsTrimmed) {
      alert('阶段切换后子事项已按规则自动收敛，请确认事项组合。')
    }
  } catch (e: unknown) {
    editError.value = (e as any)?.response?.data?.message || '保存失败'
  } finally { editSaving.value = false }
}

// ── Close modal ──
const showClose = ref(false)
const closeForm = ref({ reason: '', resultNote: '' })
const closeSaving = ref(false)
const closeError = ref('')
const isClosed = computed(() => {
  const ls = String(detail.value?.lifecycleStatus || '').toUpperCase()
  const handling = String(detail.value?.handlingStatus || '').toUpperCase()
  return ['ARCHIVED', 'COMPLETED', 'HANDLING_TERMINATED'].includes(ls)
    || ['ARCHIVED', 'COMPLETED', 'HANDLING_TERMINATED'].includes(handling)
    || detail.value?.status === 'CLOSED'
})

function openCloseModal() {
  closeForm.value = { reason: '', resultNote: '' }
  closeError.value = ''
  showClose.value = true
}

async function submitClose() {
  if (!closeForm.value.reason.trim()) { closeError.value = '结案原因不能为空'; return }
  closeSaving.value = true
  closeError.value = ''
  try {
    await caseApi.closeCase(caseId.value, closeForm.value.reason, closeForm.value.resultNote)
    showClose.value = false
    await fetchDetail()
  } catch (e: unknown) {
    closeError.value = (e as any)?.response?.data?.message || '结案失败'
  } finally { closeSaving.value = false }
}

// ── Delete modal ──
const showDelete = ref(false)
const deleteConfirmInput = ref('')
const deleteDeleting = ref(false)
const deleteError = ref('')
const deleteConfirmMatch = computed(() => detail.value ? deleteConfirmInput.value.trim() === detail.value.caseNo : false)

function openDeleteModal() { deleteConfirmInput.value = ''; deleteError.value = ''; showDelete.value = true }

async function submitDelete() {
  if (!deleteConfirmMatch.value || !detail.value) return
  deleteDeleting.value = true
  deleteError.value = ''
  try {
    await caseApi.deleteCase(caseId.value)
    showDelete.value = false
    router.push({ name: 'cases' })
  } catch (e: unknown) {
    deleteError.value = (e as any)?.response?.data?.message || '删除失败'
  } finally { deleteDeleting.value = false }
}

async function fetchDetail() {
  loading.value = true
  error.value = ''
  try {
    detail.value = await caseApi.getCaseDetail(caseId.value)
  } catch (e: unknown) {
    error.value = extractApiError(e).message
  } finally { loading.value = false }
}

watch(caseId, fetchDetail)
watch(() => route.query.tab, syncTabFromQuery)
onMounted(() => { syncTabFromQuery(); fetchDetail(); fetchTransitionHistory(); void fetchLawyerOptions() })
</script>

<template>
  <div class="cd-shell theme-ops-density">
    <!-- Loading -->
    <div v-if="loading" class="cd-loading">
      <div class="cd-spinner" />
      <span>加载中…</span>
    </div>

    <!-- Error -->
    <div v-else-if="error" class="cd-error-page">
      <div class="cd-error-card">{{ error }}</div>
      <button class="cd-btn cd-btn--secondary" @click="router.push({ name: 'cases' })">返回列表</button>
    </div>

    <!-- Main content: Command Deck layout -->
    <template v-else-if="detail">
      <!-- ═══ LEFT RAIL ═══ -->
      <aside class="cd-rail" :class="{ 'cd-rail--collapsed': railCollapsed }">
        <!-- Back -->
        <button class="cd-rail-back" @click="router.push({ name: 'cases' })">
          <span class="cd-rail-back-icon">←</span>
          <span v-if="!railCollapsed" class="cd-rail-back-text">案件列表</span>
        </button>

        <!-- Case identity mini card -->
        <div class="cd-rail-identity" v-if="!railCollapsed">
          <h2 class="cd-rail-case-name">{{ detail.caseName }}</h2>
          <p class="cd-rail-case-no">{{ detail.caseNo }}</p>
          <div class="cd-rail-badges">
            <span :class="['cd-badge', `cd-badge--${currentLifecycle}`]">
              {{ currentObjectiveStageLabel }}
            </span>
            <span :class="['cd-badge', `cd-badge--risk-${detail.riskLevel}`]">
              {{ riskLabels[detail.riskLevel] ?? detail.riskLevel }}
            </span>
          </div>
        </div>

        <!-- Progress mini -->
        <div class="cd-rail-progress" v-if="!railCollapsed">
          <div class="cd-rail-progress-row">
            <span class="cd-rail-progress-label">客观阶段</span>
            <span class="cd-rail-progress-val">{{ objectiveInterventionPercent }}%</span>
          </div>
          <div class="cd-rail-track">
            <div class="cd-rail-fill cd-rail-fill--blue" :style="{ width: objectiveInterventionPercent + '%' }"></div>
          </div>
          <div class="cd-rail-progress-row">
            <span class="cd-rail-progress-label">承办状态</span>
            <span class="cd-rail-progress-val">{{ lifecycleProgressPercent }}%</span>
          </div>
          <div class="cd-rail-track">
            <div class="cd-rail-fill cd-rail-fill--green" :style="{ width: lifecycleProgressPercent + '%' }"></div>
          </div>
        </div>

        <!-- Navigation list -->
        <nav class="cd-rail-nav">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            class="cd-rail-item"
            :class="{
              'cd-rail-item--active': activeTab === tab.key,
              'cd-rail-item--disabled': !activeTabs.includes(tab.key)
            }"
            @click="setActiveTab(tab.key)"
            :title="tab.label"
          >
            <span class="cd-rail-item-icon">{{ TAB_ICONS[tab.icon] }}</span>
            <span v-if="!railCollapsed" class="cd-rail-item-label">{{ tab.label }}</span>
          </button>
        </nav>

        <!-- Rail footer actions -->
        <div class="cd-rail-footer" v-if="!railCollapsed">
          <button v-if="canTransition" class="cd-rail-action" @click="openTransitionModal(availableTransitions[0] || '')">
            状态流转
          </button>
          <button v-if="!isClosed" class="cd-rail-action" @click="openEditModal">编辑</button>
          <button v-if="!isClosed" class="cd-rail-action cd-rail-action--danger" @click="openCloseModal">结案</button>
          <button v-if="isTeamLead || auth.isAdmin" class="cd-rail-action cd-rail-action--danger" @click="openDeleteModal">删除</button>
        </div>

        <!-- Collapse toggle -->
        <button class="cd-rail-collapse" @click="railCollapsed = !railCollapsed">
          {{ railCollapsed ? '»' : '«' }}
        </button>
      </aside>

      <!-- ═══ MAIN STAGE ═══ -->
      <main class="cd-stage">
        <!-- Stage header bar -->
        <header class="cd-stage-header">
          <div class="cd-stage-header-left">
            <h1 class="cd-stage-title">{{ tabs.find(t => t.key === activeTab)?.label || '工作台' }}</h1>
            <span class="cd-stage-case-ref">{{ detail.caseNo }} · {{ getTypeLabel(detail.caseType) }}</span>
          </div>
          <div class="cd-stage-header-right">
            <span v-if="isClosed" class="cd-badge cd-badge--closed">已结案</span>
            <span class="cd-stage-lifecycle">{{ currentLifecycleLabel }}</span>
            <span class="cd-stage-objective">{{ currentObjectiveStageLabel }}</span>
          </div>
        </header>

        <!-- Fund Summary -->
        <FundSummaryBar :caseId="caseId" @navigate="setActiveTab" />

        <!-- Tab content -->
        <div class="cd-stage-content">
          <CaseWorkbenchTabView v-if="activeTab === 'workbench'" :caseId="caseId" @navigate="setActiveTab" @refresh-detail="fetchDetail" />
          <GraphTabView v-if="activeTab === 'graph'" :caseId="caseId" @navigate="setActiveTab" />
          <PropertyPanoramaView v-if="activeTab === 'property'" :caseId="caseId" @navigate="setActiveTab" />
          <EvidenceTabView v-if="activeTab === 'evidence'" :caseId="caseId" />
          <StatementWorkbenchView v-if="activeTab === 'statements'" :caseId="caseId" />
          <DocumentTabView v-if="activeTab === 'files'" :caseId="caseId" />
          <TimelineTabView v-if="activeTab === 'timeline'" :caseId="caseId" @navigate="setActiveTab" />
          <TaskAlertTabView v-if="activeTab === 'tasks'" :caseId="caseId" />
          <AuditTabView v-if="activeTab === 'audit'" :caseId="caseId" />
          <FundTabView v-if="activeTab === 'funds'" :caseId="caseId" :initialView="fundSubView" />
          <ArchiveTabView v-if="activeTab === 'archive'" :caseId="caseId" />
          <CollaborationTabView v-if="activeTab === 'collaboration'" :caseId="caseId" />
          <ScheduleTabView v-if="activeTab === 'schedule'" :caseId="caseId" />
          <div v-if="!activeTabs.includes(activeTab)" class="cd-placeholder">
            {{ tabs.find(t => t.key === activeTab)?.label }} — 待建设
          </div>
        </div>
      </main>
    </template>

    <!-- ═══ MODALS ═══ -->

    <!-- Lifecycle Transition Modal -->
    <div v-if="showTransitionModal" class="cd-overlay" @click.self="showTransitionModal = false">
      <div class="cd-modal">
        <div class="cd-modal-header">
          <h2>案件状态流转</h2>
          <button class="cd-modal-close" @click="showTransitionModal = false">×</button>
        </div>
        <div class="cd-modal-body">
          <p class="cd-transition-desc">
            {{ LIFECYCLE_LABELS[currentLifecycle] }} → <strong>{{ LIFECYCLE_LABELS[transitionTarget] }}</strong>
            <span v-if="needsReason">（回退）</span>
          </p>
          <div class="cd-transition-targets">
            <button
              v-for="t in availableTransitions"
              :key="t"
              class="cd-transition-chip"
              :class="{ 'cd-transition-chip--active': transitionTarget === t }"
              @click="transitionTarget = t"
            >{{ LIFECYCLE_LABELS[t] }}</button>
          </div>
          <div v-if="transitionError" class="cd-field-error">{{ transitionError }}</div>
          <div v-if="needsReason" class="cd-field">
            <label>回退原因 <span class="cd-required">*</span></label>
            <textarea v-model="transitionReason" rows="3" placeholder="请填写回退原因"></textarea>
          </div>
        </div>
        <div class="cd-modal-actions">
          <button class="cd-btn cd-btn--secondary" @click="showTransitionModal = false">取消</button>
          <button class="cd-btn cd-btn--primary" :disabled="transitionSaving" @click="submitTransition">
            {{ transitionSaving ? '提交中…' : '确认流转' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Edit Modal -->
    <div v-if="showEdit" class="cd-overlay" @click.self="showEdit = false">
      <div class="cd-modal">
        <div class="cd-modal-header">
          <h2>编辑案件</h2>
          <button class="cd-modal-close" @click="showEdit = false">×</button>
        </div>
        <div class="cd-modal-body">
          <div v-if="editError" class="cd-field-error">{{ editError }}</div>
          <div class="cd-field"><label>案件名称</label><input v-model="editForm.caseName" /></div>
          <div class="cd-field"><label>客户名称</label><input v-model="editForm.clientName" /></div>
          <div class="cd-field">
            <label>业务阶段</label>
            <select v-model="editForm.stageCode">
              <option v-for="option in editStageOptions" :key="option.code" :value="option.code">{{ option.label }}</option>
            </select>
            <div class="cd-field-hint">案件状态请使用左侧“状态流转”</div>
          </div>
          <div class="cd-field">
            <label>风险等级</label>
            <select v-model="editForm.riskLevel">
              <option value="LOW">低</option><option value="MEDIUM">中等</option>
              <option value="NORMAL">正常</option><option value="HIGH">高</option>
            </select>
          </div>
          <div class="cd-field"><label>管辖法院</label><input v-model="editForm.filingCourt" /></div>
          <div class="cd-field">
            <label>承办律师</label>
            <LawyerSelector
              v-model="editForm.managerLawyerId"
              :users="lawyerOptions"
              :placeholder="lawyerOptionsLoading ? '律师列表加载中…' : '请选择承办律师'"
              :error="lawyerOptionsError || undefined"
            />
          </div>
        </div>
        <div class="cd-modal-actions">
          <button class="cd-btn cd-btn--secondary" @click="showEdit = false">取消</button>
          <button class="cd-btn cd-btn--primary" :disabled="editSaving" @click="saveEdit">
            {{ editSaving ? '保存中…' : '保存' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Close Case Modal -->
    <div v-if="showClose" class="cd-overlay" @click.self="showClose = false">
      <div class="cd-modal">
        <div class="cd-modal-header">
          <h2>结案确认</h2>
          <button class="cd-modal-close" @click="showClose = false">×</button>
        </div>
        <div class="cd-modal-body">
          <div v-if="closeError" class="cd-field-error">{{ closeError }}</div>
          <div class="cd-field">
            <label>结案原因 <span class="cd-required">*</span></label>
            <textarea v-model="closeForm.reason" rows="3" placeholder="请输入结案原因…"></textarea>
          </div>
          <div class="cd-field">
            <label>执行结果备注</label>
            <textarea v-model="closeForm.resultNote" rows="2" placeholder="可选…"></textarea>
          </div>
        </div>
        <div class="cd-modal-actions">
          <button class="cd-btn cd-btn--secondary" @click="showClose = false">取消</button>
          <button class="cd-btn cd-btn--danger" :disabled="closeSaving" @click="submitClose">
            {{ closeSaving ? '结案中…' : '确认结案' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Delete Modal -->
    <div v-if="showDelete" class="cd-overlay" @click.self="showDelete = false">
      <div class="cd-modal cd-modal--danger">
        <div class="cd-modal-header">
          <h2>永久删除案件</h2>
          <button class="cd-modal-close" @click="showDelete = false">×</button>
        </div>
        <div class="cd-modal-body">
          <div class="cd-delete-warning">
            <strong>此操作不可撤销。</strong>将永久删除案件 <strong>{{ detail?.caseNo }}</strong> 及其所有关联数据。
          </div>
          <div v-if="deleteError" class="cd-field-error">{{ deleteError }}</div>
          <div class="cd-field">
            <label>请输入案件编号 <strong>{{ detail?.caseNo }}</strong> 以确认：</label>
            <input v-model="deleteConfirmInput" :placeholder="detail?.caseNo" autocomplete="off" />
          </div>
        </div>
        <div class="cd-modal-actions">
          <button class="cd-btn cd-btn--secondary" @click="showDelete = false">取消</button>
          <button class="cd-btn cd-btn--danger" :disabled="!deleteConfirmMatch || deleteDeleting" @click="submitDelete">
            {{ deleteDeleting ? '删除中…' : '确认永久删除' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ═══════════════════════════════════════
   Command Deck Shell — DESIGN.md §7.1
   ═══════════════════════════════════════ */

.cd-shell {
  display: flex;
  min-height: 100vh;
  background: var(--surface, var(--ops-surface));
  font-family: 'PingFang SC', -apple-system, BlinkMacSystemFont, sans-serif;
  color: var(--on-surface, var(--ops-on-surface));
}

/* ── Loading / Error ── */
.cd-loading {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--text-secondary, var(--ops-on-secondary-container));
  font-size: 0.875rem;
}
.cd-spinner {
  width: 28px; height: 28px;
  border: 2.5px solid var(--border-default, var(--ops-ghost-border));
  border-top-color: var(--primary, var(--ops-primary));
  border-radius: 50%;
  animation: cd-spin 0.7s linear infinite;
}
@keyframes cd-spin { to { transform: rotate(360deg); } }

.cd-error-page {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
}
.cd-error-card {
  background: rgba(197, 29, 19, 0.08);
  color: #c51d13;
  padding: 12px 20px;
  border-radius: var(--radius-default, 4px);
  font-size: 0.875rem;
}

/* ═══ LEFT RAIL ═══ §7.1: 224-264px */
.cd-rail {
  width: 240px;
  min-width: 240px;
  background: var(--surface-container-low, var(--ops-surface-container-low));
  display: flex;
  flex-direction: column;
  padding: 16px 0;
  gap: 4px;
  position: sticky;
  top: 0;
  height: 100vh;
  overflow-y: auto;
  overflow-x: hidden;
  transition: width 0.2s ease, min-width 0.2s ease;
}
.cd-rail--collapsed {
  width: 56px;
  min-width: 56px;
}

.cd-rail-back {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: none;
  border: none;
  cursor: pointer;
  color: var(--primary, var(--ops-primary));
  font-size: 0.8125rem;
  font-weight: 500;
  letter-spacing: var(--ops-letter-spacing-label, 0.05px);
  transition: background 0.15s;
}
.cd-rail-back:hover {
  background: var(--surface-container-high, var(--ops-surface-container-high));
}
.cd-rail-back-icon { font-size: 1rem; }

/* Case identity */
.cd-rail-identity {
  padding: 12px 16px;
  margin: 4px 8px;
  background: var(--surface-container-lowest, #fff);
  border-radius: var(--radius-medium, 6px);
}
.cd-rail-case-name {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 700;
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.cd-rail-case-no {
  margin: 4px 0 0;
  font-size: 0.75rem;
  font-family: 'Manrope', monospace;
  color: var(--text-secondary, var(--ops-on-secondary-container));
  letter-spacing: var(--ops-letter-spacing-label, 0.05px);
}
.cd-rail-badges {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 8px;
}

/* Badges — §5 Legal Status */
.cd-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: var(--radius-default, 4px);
  font-size: 0.6875rem;
  font-weight: 600;
  letter-spacing: var(--ops-letter-spacing-label, 0.05px);
  line-height: 1.6;
  white-space: nowrap;
}
.cd-badge--STARTING { background: rgba(10, 102, 255, 0.08); color: #0a66ff; }
.cd-badge--PROCESSING { background: rgba(10, 102, 255, 0.12); color: #0a66ff; }
.cd-badge--STALLED { background: rgba(245, 158, 11, 0.10); color: #b45309; }
.cd-badge--PAUSED { background: rgba(79, 99, 130, 0.08); color: #4f6382; }
.cd-badge--HANDLING_TERMINATED { background: rgba(197, 29, 19, 0.08); color: #c51d13; }
.cd-badge--COMPLETED { background: rgba(34, 197, 94, 0.08); color: #15803d; }
.cd-badge--ARCHIVED { background: rgba(79, 99, 130, 0.08); color: #4f6382; }
.cd-badge--closed { background: rgba(52, 199, 89, 0.1); color: #22863a; }
.cd-badge--risk-HIGH { background: rgba(197, 29, 19, 0.1); color: #c51d13; }
.cd-badge--risk-MEDIUM { background: rgba(245, 158, 11, 0.1); color: #b45309; }
.cd-badge--risk-NORMAL { background: rgba(52, 199, 89, 0.1); color: #22863a; }
.cd-badge--risk-LOW { background: rgba(79, 99, 130, 0.08); color: #4f6382; }

/* Rail progress bars */
.cd-rail-progress {
  padding: 8px 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.cd-rail-progress-row {
  display: flex;
  justify-content: space-between;
  font-size: 0.6875rem;
  color: var(--text-secondary, var(--ops-on-secondary-container));
}
.cd-rail-progress-val {
  font-family: 'Manrope', monospace;
  font-weight: 700;
  letter-spacing: var(--ops-letter-spacing-display, 0.1px);
}
.cd-rail-track {
  height: 4px;
  border-radius: 2px;
  background: rgba(196, 197, 217, 0.2);
  overflow: hidden;
}
.cd-rail-fill {
  height: 100%;
  border-radius: 2px;
  transition: width 0.4s ease;
}
.cd-rail-fill--blue { background: var(--primary, var(--ops-primary)); }
.cd-rail-fill--green { background: #22c55e; }

/* Navigation items */
.cd-rail-nav {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 8px 0;
  overflow-y: auto;
}
.cd-rail-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 16px;
  height: var(--control-height-default, 36px);
  background: none;
  border: none;
  cursor: pointer;
  font-size: 0.8125rem;
  color: var(--on-surface, var(--ops-on-surface));
  transition: background 0.12s;
  text-align: left;
  white-space: nowrap;
}
.cd-rail-item:hover {
  background: var(--surface-container-high, var(--ops-surface-container-high));
}
.cd-rail-item--active {
  background: var(--surface-container-lowest, #fff);
  font-weight: 600;
  color: var(--primary, var(--ops-primary));
}
.cd-rail-item--disabled {
  opacity: 0.38;
  cursor: default;
}
.cd-rail-item-icon {
  width: 20px;
  text-align: center;
  font-size: 0.875rem;
  flex-shrink: 0;
}

/* Rail footer */
.cd-rail-footer {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 8px 8px 0;
  border-top: 1px solid var(--border-default, var(--ops-ghost-border));
}
.cd-rail-action {
  display: flex;
  align-items: center;
  justify-content: center;
  height: var(--control-height-dense, 32px);
  background: var(--surface-container-lowest, #fff);
  border: 1px solid var(--border-default, var(--ops-ghost-border));
  border-radius: var(--radius-default, 4px);
  font-size: 0.75rem;
  cursor: pointer;
  transition: background 0.12s;
  color: var(--on-surface, var(--ops-on-surface));
}
.cd-rail-action:hover {
  background: var(--surface-container-high, var(--ops-surface-container-high));
}
.cd-rail-action--danger {
  color: #c51d13;
}

.cd-rail-collapse {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  background: none;
  border: none;
  cursor: pointer;
  color: var(--text-secondary, var(--ops-on-secondary-container));
  font-size: 1rem;
  transition: color 0.12s;
}
.cd-rail-collapse:hover { color: var(--primary, var(--ops-primary)); }

/* ═══ MAIN STAGE ═══ §7.1 fluid */
.cd-stage {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 16px 24px 24px;
  gap: 12px;
}

.cd-stage-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.cd-stage-header-left {
  display: flex;
  align-items: baseline;
  gap: 12px;
  min-width: 0;
}
.cd-stage-title {
  margin: 0;
  font-size: 1.25rem;
  font-weight: 700;
  font-family: 'PingFang SC', sans-serif;
  letter-spacing: var(--ops-letter-spacing-display, 0.1px);
}
.cd-stage-case-ref {
  font-size: 0.75rem;
  color: var(--text-secondary, var(--ops-on-secondary-container));
  font-family: 'Manrope', monospace;
  letter-spacing: var(--ops-letter-spacing-label, 0.05px);
  white-space: nowrap;
}
.cd-stage-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.75rem;
}
.cd-stage-lifecycle,
.cd-stage-objective {
  padding: 2px 8px;
  border-radius: var(--radius-default, 4px);
  background: var(--surface-container-low, var(--ops-surface-container-low));
  font-weight: 500;
  white-space: nowrap;
}

.cd-stage-content {
  flex: 1;
  min-height: 0;
  background: var(--surface-container-lowest, #fff);
  border-radius: var(--radius-medium, 6px);
  padding: 16px;
  box-shadow: var(--shadow-ambient, var(--ops-ambient-shadow));
}

.cd-placeholder {
  text-align: center;
  padding: 60px;
  color: var(--text-secondary, var(--ops-on-secondary-container));
  font-size: 0.9375rem;
}

/* ═══ MODALS ═══ */
.cd-overlay {
  position: fixed;
  inset: 0;
  background: rgba(17, 28, 45, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}
.cd-modal {
  background: var(--surface-container-lowest, #fff);
  border-radius: var(--radius-medium, 6px);
  width: 480px;
  max-width: 92vw;
  max-height: 85vh;
  overflow-y: auto;
  box-shadow: var(--ops-shadow-composite);
}
.cd-modal--danger {
  border: 1.5px solid rgba(197, 29, 19, 0.25);
}
.cd-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px 0;
}
.cd-modal-header h2 {
  margin: 0;
  font-size: 1.0625rem;
  font-weight: 700;
}
.cd-modal-close {
  background: none;
  border: none;
  font-size: 1.25rem;
  cursor: pointer;
  color: var(--text-secondary, var(--ops-on-secondary-container));
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-default, 4px);
  transition: background 0.12s;
}
.cd-modal-close:hover { background: rgba(17, 28, 45, 0.06); }
.cd-modal-body { padding: 16px 20px; }
.cd-modal-actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  padding: 0 20px 16px;
}

/* Fields */
.cd-field {
  margin-bottom: 12px;
}
.cd-field label {
  display: block;
  font-size: 0.75rem;
  font-weight: 500;
  margin-bottom: 4px;
  color: var(--text-secondary, var(--ops-on-secondary-container));
  letter-spacing: var(--ops-letter-spacing-label, 0.05px);
}
.cd-field input,
.cd-field select,
.cd-field textarea {
  width: 100%;
  padding: 0 10px;
  height: var(--control-height-default, 36px);
  border: 1px solid var(--border-default, var(--ops-ghost-border));
  border-radius: var(--radius-default, 4px);
  font-size: 0.875rem;
  background: var(--surface-container-lowest, #fff);
  color: var(--on-surface, var(--ops-on-surface));
  box-sizing: border-box;
  font-family: inherit;
  transition: border-color 0.15s;
}
.cd-field textarea {
  height: auto;
  padding: 8px 10px;
  resize: vertical;
}
.cd-field input:focus,
.cd-field select:focus,
.cd-field textarea:focus {
  outline: none;
  border-color: var(--primary, var(--ops-primary));
  border-width: 2px;
  padding-left: 9px;
}
.cd-field-error {
  background: rgba(197, 29, 19, 0.06);
  color: #c51d13;
  padding: 8px 12px;
  border-radius: var(--radius-default, 4px);
  font-size: 0.8125rem;
  margin-bottom: 12px;
}
.cd-required { color: #c51d13; }

/* Buttons — §5 & §7.7 */
.cd-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: var(--control-height-default, 36px);
  padding: 0 16px;
  border-radius: var(--radius-default, 4px);
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
  border: none;
  transition: opacity 0.15s;
  letter-spacing: var(--ops-letter-spacing-label, 0.05px);
}
.cd-btn:disabled { opacity: 0.45; cursor: default; }
.cd-btn--primary {
  background: var(--button-primary-bg, var(--ops-primary-gradient));
  color: #fff;
}
.cd-btn--secondary {
  background: var(--surface-container-lowest, #fff);
  color: var(--on-surface, var(--ops-on-surface));
  border: 1px solid var(--border-default, var(--ops-ghost-border));
}
.cd-btn--danger {
  background: #c51d13;
  color: #fff;
}

/* Transition modal extras */
.cd-transition-desc {
  margin: 0 0 12px;
  font-size: 0.875rem;
}
.cd-transition-targets {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.cd-transition-chip {
  padding: 4px 12px;
  border: 1px solid var(--border-default, var(--ops-ghost-border));
  border-radius: var(--radius-default, 4px);
  background: var(--surface-container-lowest, #fff);
  cursor: pointer;
  font-size: 0.75rem;
  transition: all 0.12s;
}
.cd-transition-chip:hover {
  background: var(--surface-container-high, var(--ops-surface-container-high));
}
.cd-transition-chip--active {
  background: rgba(10, 102, 255, 0.1);
  border-color: var(--primary, var(--ops-primary));
  color: var(--primary, var(--ops-primary));
  font-weight: 600;
}

.cd-delete-warning {
  background: rgba(197, 29, 19, 0.06);
  padding: 12px;
  border-radius: var(--radius-default, 4px);
  font-size: 0.8125rem;
  margin-bottom: 12px;
  line-height: 1.6;
}

/* ═══ RESPONSIVE — §9.1 ═══ */
@media (max-width: 1023px) {
  .cd-rail {
    width: 56px;
    min-width: 56px;
  }
  .cd-rail-identity,
  .cd-rail-progress,
  .cd-rail-footer,
  .cd-rail-back-text,
  .cd-rail-item-label { display: none; }
  .cd-stage { padding: 12px 16px 16px; }
}

@media (max-width: 767px) {
  .cd-shell { flex-direction: column; }
  .cd-rail {
    width: 100%;
    min-width: 100%;
    height: auto;
    position: relative;
    flex-direction: row;
    padding: 8px;
    overflow-x: auto;
    overflow-y: hidden;
  }
  .cd-rail-nav {
    flex-direction: row;
    gap: 2px;
    padding: 0;
  }
  .cd-rail-item { padding: 0 10px; }
  .cd-rail-identity,
  .cd-rail-progress,
  .cd-rail-footer,
  .cd-rail-collapse,
  .cd-rail-back { display: none; }
  .cd-stage { padding: 8px 12px 12px; }
  .cd-stage-content { padding: 12px; }
}
</style>
