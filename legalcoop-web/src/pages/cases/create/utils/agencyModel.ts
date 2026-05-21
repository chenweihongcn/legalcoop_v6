import type {
  AgencyScope,
  BaseStatus,
  CaseCreateFormState,
  FullProcessStage,
} from '../types/caseCreate'

export interface AgencySelection {
  agencyScope: AgencyScope | ''
  baseStatus?: BaseStatus
  agencyStage?: FullProcessStage
  agencyMatter?: string
  stageOrMainItem?: string
}

function normalizeToken(value: unknown): string {
  return String(value || '').trim().toUpperCase()
}

export function normalizeAgencyScope(value: unknown): AgencyScope | '' {
  const token = normalizeToken(value)
  if (token === 'SINGLE_MATTER') return 'MATTER_PROCESS'
  if (token === 'FULL_PROCESS' || token === 'STAGE_PROCESS' || token === 'MATTER_PROCESS') {
    return token as AgencyScope
  }
  return ''
}

export function normalizeBaseStatus(value: unknown): BaseStatus | '' {
  const token = normalizeToken(value)
  if (token === 'HAS_ENFORCEMENT_BASIS' || token === 'NO_ENFORCEMENT_BASIS') {
    return token as BaseStatus
  }
  return ''
}

function normalizeStage(value: unknown): FullProcessStage | undefined {
  const token = normalizeToken(value)
  return token ? token as FullProcessStage : undefined
}

function normalizeMatter(value: unknown): string | undefined {
  const token = normalizeToken(value)
  return token || undefined
}

export function getCanonicalAgencySelection(
  formState: Pick<CaseCreateFormState, 'caseType' | 'baseStatus' | 'agencyStage' | 'processEntryStage' | 'agencyMatter' | 'mainItemCode'>,
): AgencySelection {
  const explicitScope = normalizeAgencyScope(formState.caseType)
  const baseStatus = normalizeBaseStatus(formState.baseStatus)
  const agencyStage = normalizeStage(formState.agencyStage || formState.processEntryStage)
  const agencyMatter = normalizeMatter(formState.agencyMatter || formState.mainItemCode)

  let agencyScope = explicitScope

  // Transitional compatibility: the old "FULL_PROCESS + 选阶段" UI is now a STAGE_PROCESS case.
  if (agencyScope === 'FULL_PROCESS' && !baseStatus) {
    if (agencyStage) {
      agencyScope = 'STAGE_PROCESS'
    } else if (agencyMatter) {
      agencyScope = 'MATTER_PROCESS'
    }
  }

  if (!agencyScope) {
    if (baseStatus) {
      agencyScope = 'FULL_PROCESS'
    } else if (agencyStage) {
      agencyScope = 'STAGE_PROCESS'
    } else if (agencyMatter) {
      agencyScope = 'MATTER_PROCESS'
    }
  }

  return {
    agencyScope,
    baseStatus: agencyScope === 'FULL_PROCESS' && baseStatus ? baseStatus : undefined,
    agencyStage: agencyScope === 'STAGE_PROCESS' ? agencyStage : undefined,
    agencyMatter: agencyScope === 'MATTER_PROCESS' ? agencyMatter : undefined,
    stageOrMainItem:
      agencyScope === 'FULL_PROCESS'
        ? (baseStatus || undefined)
        : agencyScope === 'STAGE_PROCESS'
          ? agencyStage
          : agencyMatter,
  }
}
