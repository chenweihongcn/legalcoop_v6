import { getMainStatusLabel } from './caseStageStatus'

export const BUSINESS_STAGE_CODES = [
  'PRE_PROCEDURE_NOT_STARTED',
  'PRE_PROCEDURE_ONGOING',
  'PRE_EXECUTION',
  'EXECUTION_APPLICATION',
  'FIRST_ENFORCEMENT',
  'POST_TERMINATION_THIS_TIME_MANAGING',
  'RESTORED_ENFORCEMENT',
  'POST_TERMINATED_EXECUTION',
] as const

export type BusinessStageCode = (typeof BUSINESS_STAGE_CODES)[number]

export interface BusinessStageSource {
  stageCode?: string | null
  mainStatusCode?: string | null
  lifecycleStatus?: string | null
}

const BUSINESS_STAGE_ALIASES: Record<string, BusinessStageCode> = {
  CONSULTATION_ASSESSMENT: 'PRE_PROCEDURE_NOT_STARTED',
  PRE_LITIGATION: 'PRE_PROCEDURE_ONGOING',
  IN_LITIGATION_ARBITRATION: 'PRE_PROCEDURE_ONGOING',
  EFFECTIVE_INSTRUMENT: 'EXECUTION_APPLICATION',
  BEFORE_ENFORCEMENT_FILING: 'FIRST_ENFORCEMENT',
  IN_ENFORCEMENT: 'POST_TERMINATION_THIS_TIME_MANAGING',
  POST_TERMINATION: 'RESTORED_ENFORCEMENT',
  RESUME_ENFORCEMENT: 'POST_TERMINATED_EXECUTION',
  PRE_LIT_PREP: 'PRE_PROCEDURE_NOT_STARTED',
  PRE_EXEC_REVIEW: 'PRE_EXECUTION',
  APPLY_EXEC: 'EXECUTION_APPLICATION',
  FIRST_EXEC: 'FIRST_ENFORCEMENT',
  RESUME_EXEC: 'RESTORED_ENFORCEMENT',
  CLOSED: 'POST_TERMINATED_EXECUTION',
  INTAKE: 'PRE_PROCEDURE_NOT_STARTED',
  FILING: 'PRE_PROCEDURE_NOT_STARTED',
  PRE_FILING: 'PRE_PROCEDURE_NOT_STARTED',
  REVIEW: 'PRE_PROCEDURE_NOT_STARTED',
  INVESTIGATE: 'PRE_EXECUTION',
  EXECUTE: 'EXECUTION_APPLICATION',
  ENFORCE: 'FIRST_ENFORCEMENT',
  IN_EXECUTION: 'FIRST_ENFORCEMENT',
  SETTLE: 'POST_TERMINATED_EXECUTION',
  SETTLEMENT: 'POST_TERMINATED_EXECUTION',
  RESUMED_EXEC: 'RESTORED_ENFORCEMENT',
  EXEC_COMPLETED: 'POST_TERMINATED_EXECUTION',
  ARCHIVED: 'POST_TERMINATED_EXECUTION',
  PAUSED: 'POST_TERMINATED_EXECUTION',
  SUSPENDED: 'POST_TERMINATED_EXECUTION',
  HOLD: 'POST_TERMINATED_EXECUTION',
  WITHDRAWN: 'POST_TERMINATED_EXECUTION',
  TERMINATED_MANDATE: 'POST_TERMINATED_EXECUTION',
  CANCELLED_MANDATE: 'POST_TERMINATED_EXECUTION',
}

export const BUSINESS_STAGE_OPTIONS = BUSINESS_STAGE_CODES.map((code) => ({
  code,
  label: getMainStatusLabel(code) || code,
})) as Array<{ code: BusinessStageCode; label: string }>

export function normalizeBusinessStageCode(rawCode?: string | null): BusinessStageCode | '' {
  const normalized = String(rawCode || '').trim().toUpperCase()
  if (!normalized) return ''
  if (BUSINESS_STAGE_CODES.includes(normalized as BusinessStageCode)) {
    return normalized as BusinessStageCode
  }
  return BUSINESS_STAGE_ALIASES[normalized] || ''
}

export function resolveBusinessStageCodeForDetail(source?: BusinessStageSource | null): BusinessStageCode {
  const stageCode = normalizeBusinessStageCode(source?.stageCode)
  const mainStatusCode = normalizeBusinessStageCode(source?.mainStatusCode)

  // Detail views should follow the explicitly saved stage first.
  // Some environments can return a stale mainStatusCode shadow field after edit.
  if (stageCode) return stageCode

  if (mainStatusCode) return mainStatusCode

  const lifecycleStatus = String(source?.lifecycleStatus || '').trim().toUpperCase()
  if (lifecycleStatus === 'STARTING' || lifecycleStatus === 'INTAKE_REVIEWING' || lifecycleStatus === 'PENDING_SIGN_OR_ACCEPT') {
    return 'PRE_PROCEDURE_NOT_STARTED'
  }
  if (lifecycleStatus === 'COMPLETED' || lifecycleStatus === 'HANDLING_TERMINATED' || lifecycleStatus === 'CLOSURE_PENDING_ARCHIVE' || lifecycleStatus === 'ARCHIVED') {
    return 'POST_TERMINATED_EXECUTION'
  }
  return 'FIRST_ENFORCEMENT'
}