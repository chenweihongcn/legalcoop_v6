import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type {
  EngineConfigState, EnginePhase,
  SectionStatus, DraftSaveState, MilestoneData,
  CreateByEngineResponse,
} from '../types/case-engine'
import { getEngineAgencyMatter, getEngineAgencyStage, resolveEngineAgencyScope } from '../types/case-engine'

export const useCaseIntakeStore = defineStore('caseIntake', () => {
  // ── Phase ──
  const phase = ref<EnginePhase>('CONFIG')

  // ── Config state ──
  const configLocked = ref(false)
  const config = ref<EngineConfigState>({
    caseType: undefined,
    baseStatus: undefined,
    agencyStage: undefined,
    processEntryStage: undefined,
    agencyMatter: undefined,
    mainItemCodes: [],
    mainItemCode: undefined,
    subItemCodes: [],
    intakeMode: undefined,
  })

  // ── Section status ──
  const sectionStatuses = ref<Record<string, SectionStatus>>({
    basic: 'NOT_STARTED',
    procedure: 'NOT_STARTED',
    amount: 'NOT_STARTED',
    client: 'NOT_STARTED',
    parties: 'NOT_STARTED',
    business: 'NOT_STARTED',
    supplementary: 'NOT_STARTED',
  })

  // ── Form model ──
  const formModel = ref<Record<string, any>>({
    basic: {},
    parties: [],
    business: {},
    clues: [],
    assets: [],
    amounts: {},
    materials: [],
  })

  // ── Draft ──
  const draftId = ref<string>()
  const draftVersion = ref<number>(0)
  const draftState = ref<DraftSaveState>('IDLE')
  const draftLastSavedAt = ref<string>()

  // ── Auto-save ──
  const autoSaveEnabled = ref(true)
  const autoSaveTimer = ref<ReturnType<typeof setTimeout> | null>(null)
  const autoSaveDirty = ref(false)

  function markDirty() {
    autoSaveDirty.value = true
  }

  function scheduleAutoSave(saveFn: () => Promise<void>, delayMs = 3000) {
    if (!autoSaveEnabled.value) return
    if (autoSaveTimer.value) clearTimeout(autoSaveTimer.value)
    autoSaveTimer.value = setTimeout(async () => {
      if (autoSaveDirty.value && phase.value === 'WORKSPACE') {
        await saveFn()
        autoSaveDirty.value = false
      }
    }, delayMs)
  }

  // ── Milestone ──
  const milestoneData = ref<MilestoneData | null>(null)

  // ── Computed helpers ──
  const isConfigComplete = computed(() => {
    const c = config.value
    const agencyScope = resolveEngineAgencyScope(c)
    if (!agencyScope || !c.intakeMode) return false
    if (agencyScope === 'FULL_PROCESS' && !c.baseStatus) return false
    if (agencyScope === 'STAGE_PROCESS' && !getEngineAgencyStage(c)) return false
    if (agencyScope === 'MATTER_PROCESS' && !getEngineAgencyMatter(c)) return false
    return true
  })

  const configSummaryText = computed(() => {
    const c = config.value
    const agencyScope = resolveEngineAgencyScope(c)
    const typeLabel = agencyScope === 'FULL_PROCESS'
      ? '全流程代理'
      : agencyScope === 'STAGE_PROCESS'
        ? '阶段代理'
        : agencyScope === 'MATTER_PROCESS'
          ? '专项事项代理'
          : '未配置'
    const entry = c.baseStatus || getEngineAgencyStage(c) || getEngineAgencyMatter(c) || ''
    const modeLabel = ({ QUICK: '极速模式', STANDARD: '标准模式', PROFESSIONAL: '专业模式' } as Record<string, string>)[c.intakeMode || ''] || ''
    return `${typeLabel} / ${entry} / ${modeLabel}`
  })

  const isQuickMode = computed(() => config.value.intakeMode === 'QUICK')
  const isStandardMode = computed(() => config.value.intakeMode === 'STANDARD')
  const isProfessionalMode = computed(() => config.value.intakeMode === 'PROFESSIONAL')

  const hasValidationErrors = computed(() =>
    Object.values(sectionStatuses.value).some(s => s === 'ERROR')
  )

  const blockingErrorCount = computed(() =>
    Object.values(sectionStatuses.value).filter(s => s === 'ERROR').length
  )

  // ── Actions ──
  function lockConfig() {
    if (!isConfigComplete.value) return
    configLocked.value = true
    phase.value = 'WORKSPACE'
  }

  /** Clear matrix: what resets when config unlocks or type/stage/mode changes */
  function applyClearMatrix(prevConfig: EngineConfigState, nextConfig: EngineConfigState) {
    const typeChanged = prevConfig.caseType !== nextConfig.caseType
    const stageChanged = getEngineAgencyStage(prevConfig) !== getEngineAgencyStage(nextConfig)
    const itemChanged = getEngineAgencyMatter(prevConfig) !== getEngineAgencyMatter(nextConfig)
    const modeChanged = prevConfig.intakeMode !== nextConfig.intakeMode

    if (typeChanged) {
      // Full reset: all sections, parties, business, supplementary
      formModel.value = { basic: {}, parties: [], business: {}, clues: [], assets: [], amounts: {}, materials: [] }
      resetAllSections()
    } else if (stageChanged || itemChanged) {
      // Keep basic + parties, reset business + supplementary
      formModel.value.business = {}
      formModel.value.clues = []
      formModel.value.assets = []
      formModel.value.materials = []
      sectionStatuses.value.business = 'NOT_STARTED'
      sectionStatuses.value.supplementary = 'NOT_STARTED'
    } else if (modeChanged) {
      // Keep all data, just re-evaluate visibility (handled in view)
      // Mark sections in-progress so user reviews
      if (sectionStatuses.value.basic === 'COMPLETED') sectionStatuses.value.basic = 'IN_PROGRESS'
      if (sectionStatuses.value.business === 'COMPLETED') sectionStatuses.value.business = 'IN_PROGRESS'
    }
  }

  function resetAllSections() {
    sectionStatuses.value = {
      basic: 'NOT_STARTED',
      parties: 'NOT_STARTED',
      business: 'NOT_STARTED',
      supplementary: 'NOT_STARTED',
    }
  }

  function requestUnlock() {
    configLocked.value = false
    phase.value = 'CONFIG'
    resetAllSections()
  }

  function enterCheckout() {
    if (hasValidationErrors.value) return
    phase.value = 'CHECKOUT'
  }

  function backToWorkspace() {
    phase.value = 'WORKSPACE'
  }

  function setSubmitting() {
    phase.value = 'SUBMITTING'
  }

  function setSuccess(data: CreateByEngineResponse) {
    phase.value = 'SUCCESS'
    milestoneData.value = {
      caseId: data.caseId,
      caseNo: data.caseNo,
      caseType: data.caseType,
      stageOrItem: data.stageOrMainItem,
      initializedTasks: data.taskInit.count,
      battleCenterReady: data.battleCenterInit,
      nextRoute: data.nextRoute,
      submitIntent: (data as any).submitIntent,
    }
  }

  function updateSectionStatus(key: string, status: SectionStatus) {
    sectionStatuses.value[key] = status
  }

  function $reset() {
    phase.value = 'CONFIG'
    configLocked.value = false
    config.value = {
      caseType: undefined,
      baseStatus: undefined,
      agencyStage: undefined,
      processEntryStage: undefined,
      agencyMatter: undefined,
      mainItemCodes: [],
      mainItemCode: undefined,
      subItemCodes: [],
      intakeMode: undefined,
    }
    sectionStatuses.value = { basic: 'NOT_STARTED', procedure: 'NOT_STARTED', amount: 'NOT_STARTED', client: 'NOT_STARTED', parties: 'NOT_STARTED', business: 'NOT_STARTED', supplementary: 'NOT_STARTED' }
    formModel.value = { basic: {}, parties: [], business: {}, clues: [], assets: [], amounts: {}, materials: [] }
    draftId.value = undefined
    draftVersion.value = 0
    draftState.value = 'IDLE'
    draftLastSavedAt.value = undefined
    milestoneData.value = null
    autoSaveDirty.value = false
    if (autoSaveTimer.value) { clearTimeout(autoSaveTimer.value); autoSaveTimer.value = null }
  }

  return {
    phase, configLocked, config,
    sectionStatuses, formModel,
    draftId, draftVersion, draftState, draftLastSavedAt,
    milestoneData,
    autoSaveEnabled, autoSaveDirty,
    isConfigComplete, configSummaryText, hasValidationErrors, blockingErrorCount,
    isQuickMode, isStandardMode, isProfessionalMode,
    lockConfig, requestUnlock, applyClearMatrix, enterCheckout, backToWorkspace,
    setSubmitting, setSuccess, updateSectionStatus, markDirty, scheduleAutoSave, $reset,
  }
})
