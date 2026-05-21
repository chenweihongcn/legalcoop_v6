import { ref } from 'vue'
import { caseCreateApi } from '../services/caseCreateApi'
import { normalizeDraft } from '../utils/normalizeDraft'
import { getCanonicalAgencySelection, normalizeAgencyScope } from '../utils/agencyModel'
import type { CaseCreateDraftData, CaseCreateFormState } from '../types/caseCreate'

function buildDraftRequest(formState: CaseCreateFormState, currentDraft: CaseCreateDraftData | null): Record<string, unknown> {
  const agencySelection = getCanonicalAgencySelection(formState)
  const agencyScope = agencySelection.agencyScope || normalizeAgencyScope(formState.caseType) || 'FULL_PROCESS'
  const persistedFormState: CaseCreateFormState = {
    ...formState,
    caseType: agencyScope,
    baseStatus: agencySelection.baseStatus,
    agencyStage: agencySelection.agencyStage,
    processEntryStage: agencySelection.agencyStage,
    agencyMatter: agencySelection.agencyMatter,
    mainItemCode: agencySelection.agencyMatter,
    subItemCodes: [],
  }

  return {
    draftId: currentDraft?.draftId,
    version: currentDraft?.version ?? 0,
    caseType: agencyScope,
    intakeMode: formState.intakeMode || 'STANDARD',
    payload: {
      config: {
        agencyScope,
        baseStatus: agencySelection.baseStatus,
        agencyStage: agencySelection.agencyStage,
        agencyMatter: agencySelection.agencyMatter,
      },
      formState: persistedFormState,
    },
  }
}

export function useCaseDraft() {
  const draftState = ref<CaseCreateDraftData | null>(null)
  const draftSavedMessage = ref('')

  async function saveDraft(formState: CaseCreateFormState) {
    const payload = buildDraftRequest(formState, draftState.value)
    const next = draftState.value?.draftId
      ? await caseCreateApi.updateDraft(draftState.value.draftId, payload)
      : await caseCreateApi.createDraft(payload)
    draftState.value = normalizeDraft(next)
    draftSavedMessage.value = '草稿已保存'
    return draftState.value
  }

  async function loadDraft(draftId: string) {
    const detail = await caseCreateApi.getDraftDetail(draftId)
    draftState.value = normalizeDraft(detail)
    return draftState.value
  }

  async function deleteDraft() {
    if (!draftState.value?.draftId) {
      return
    }
    await caseCreateApi.deleteDraft(draftState.value.draftId, draftState.value.version)
    draftState.value = null
    draftSavedMessage.value = '草稿已删除'
  }

  function clearSavedMessage() {
    draftSavedMessage.value = ''
  }

  return {
    draftState,
    draftSavedMessage,
    saveDraft,
    loadDraft,
    deleteDraft,
    clearSavedMessage,
  }
}
