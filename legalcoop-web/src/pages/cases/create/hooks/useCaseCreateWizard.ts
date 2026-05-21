import { computed, reactive, ref, watch } from 'vue'
import { caseCreateApi } from '../services/caseCreateApi'
import type {
  CaseCreateFormState,
  CaseType,
  FullProcessStage,
  IntakeMode,
  SubmitIntent,
  WizardLoadingState,
  WizardSubmitState,
} from '../types/caseCreate'
import { buildCreatePayload } from '../utils/buildCreatePayload'
import { buildEmptyFormState } from '../utils/normalizeDraft'
import { getCanonicalAgencySelection, normalizeAgencyScope } from '../utils/agencyModel'
import { validateBaseRequired, validateDynamicRequired, validateStep1, validateStep2, validateStep3 } from '../utils/validators'
import { useCaseDraft } from './useCaseDraft'
import { useDynamicIntakeConfig } from './useDynamicIntakeConfig'

export function useCaseCreateWizard() {
  const currentStep = ref(1)
  const formState = reactive<CaseCreateFormState>(buildEmptyFormState())
  const loadingState = reactive<WizardLoadingState>({
    pageLoading: false,
    configLoading: false,
    savingDraft: false,
    submitting: false,
  })
  const submitState = reactive<WizardSubmitState>({ success: false })

  const { draftState, draftSavedMessage, saveDraft: saveDraftByApi, loadDraft, deleteDraft, clearSavedMessage } = useCaseDraft()
  const { config: dynamicConfig, loading: dynamicConfigLoading, refresh: refreshDynamicConfig } = useDynamicIntakeConfig()

  const isStepValid = computed(() => validateCurrentStep().length === 0)

  function setCaseType(caseType: CaseType) {
    formState.caseType = normalizeAgencyScope(caseType) || caseType
    formState.baseStatus = undefined
    formState.agencyStage = undefined
    formState.processEntryStage = undefined
    formState.agencyMatter = undefined
    formState.mainItemCode = undefined
    formState.subItemCodes = []
  }

  function setEntryStage(stage: FullProcessStage) {
    formState.agencyStage = stage
    formState.processEntryStage = stage
  }

  function setSingleItems(mainItemCode: string, subItemCodes: string[]) {
    formState.agencyMatter = mainItemCode || undefined
    formState.mainItemCode = mainItemCode
    formState.subItemCodes = subItemCodes
  }

  function setIntakeMode(mode: IntakeMode) {
    formState.intakeMode = mode
  }

  function updateFormSection<K extends keyof CaseCreateFormState>(key: K, value: CaseCreateFormState[K]) {
    ;(formState[key] as CaseCreateFormState[K]) = value
  }

  function nextStep() {
    const errors = validateCurrentStep()
    if (errors.length > 0) {
      submitState.errorMessage = errors[0]
      return
    }
    submitState.errorMessage = ''
    if (currentStep.value < 8) {
      currentStep.value += 1
    }
  }

  function prevStep() {
    submitState.errorMessage = ''
    if (currentStep.value > 1) {
      currentStep.value -= 1
    }
  }

  function jumpToStep(step: number) {
    if (step >= 1 && step <= 8) {
      currentStep.value = step
    }
  }

  async function saveDraft() {
    loadingState.savingDraft = true
    try {
      await saveDraftByApi(formState)
    } finally {
      loadingState.savingDraft = false
    }
  }

  async function submit(intent: SubmitIntent) {
    loadingState.submitting = true
    submitState.errorMessage = ''
    try {
      const payload = buildCreatePayload(formState, intent)
      const result = await caseCreateApi.createCase(payload as unknown as Record<string, unknown>)
      submitState.success = true
      submitState.createdCaseId = result.caseId
      submitState.createdCaseNo = result.caseNo
      submitState.taskCount = result.taskCount || 0
      submitState.partyCount = result.partyCount || 0
      submitState.lastIntent = intent

      // Navigation is now handled by the caller (CaseCreateWizard)
      // after the milestone transition completes
    } catch (error) {
      submitState.errorMessage = error instanceof Error ? error.message : '提交失败'
    } finally {
      loadingState.submitting = false
    }
  }

  function validateCurrentStep(): string[] {
    if (currentStep.value === 1) return validateStep1(formState)
    if (currentStep.value === 2) return validateStep2(formState)
    if (currentStep.value === 3) return validateStep3(formState)
    if (currentStep.value === 4 || currentStep.value === 5) return validateBaseRequired(formState)
    if (currentStep.value === 6 || currentStep.value === 7) return validateDynamicRequired(formState, dynamicConfig.value.requiredFields)
    return []
  }

  watch(
    [
      () => formState.caseType,
      () => formState.baseStatus,
      () => formState.agencyStage,
      () => formState.processEntryStage,
      () => formState.agencyMatter,
      () => formState.mainItemCode,
      () => formState.intakeMode,
    ],
    async ([, , , , , , intakeMode]) => {
      const agencySelection = getCanonicalAgencySelection(formState)
      if (!agencySelection.agencyScope || !intakeMode) {
        return
      }
      loadingState.configLoading = true
      try {
        await refreshDynamicConfig({
          caseType: agencySelection.agencyScope,
          agencyStage: agencySelection.agencyStage,
          processEntryStage: agencySelection.agencyStage,
          agencyMatter: agencySelection.agencyMatter,
          mainItemCode: agencySelection.agencyMatter,
          intakeMode,
        })
      } finally {
        loadingState.configLoading = false
      }
    },
    { immediate: true },
  )

  // ── 委托人 → RIGHT_OWNER 自动同步 ──
  watch(
    [() => formState.clientInfo.clientName, () => formState.clientInfo.clientPhone],
    ([clientName, clientPhone]) => {
      if (!clientName) return
      const syncedIdx = formState.parties.findIndex(
        (p) => p.role === 'RIGHT_OWNER' && p.syncedFromClient === true,
      )
      if (syncedIdx >= 0) {
        // 更新已有的同步条目
        formState.parties[syncedIdx] = {
          ...formState.parties[syncedIdx],
          name: clientName,
          phone: clientPhone || '',
        }
      } else {
        // 没有手动添加的 RIGHT_OWNER 时才自动创建
        const hasRightOwner = formState.parties.some((p) => p.role === 'RIGHT_OWNER')
        if (!hasRightOwner) {
          formState.parties.push({
            role: 'RIGHT_OWNER',
            type: 'NATURAL_PERSON',
            name: clientName,
            phone: clientPhone || '',
            idNumberOrUscc: '',
            address: '',
            sourceType: 'CLIENT_SYNC',
            syncedFromClient: true,
          })
        }
      }
    },
  )

  return {
    currentStep,
    formState,
    draftState,
    dynamicConfig,
    loadingState,
    submitState,
    dynamicConfigLoading,
    draftSavedMessage,
    isStepValid,
    setCaseType,
    setEntryStage,
    setSingleItems,
    setIntakeMode,
    updateFormSection,
    nextStep,
    prevStep,
    jumpToStep,
    saveDraft,
    loadDraft,
    deleteDraft,
    clearSavedMessage,
    submit,
  }
}
