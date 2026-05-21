/**
 * 草稿数据规范化 & 空表单工厂
 */
import type { CaseCreateDraftData, CaseCreateFormState } from '../types/caseCreate'
import { normalizeAgencyScope, normalizeBaseStatus } from './agencyModel'

type DraftPayloadShape = {
  formState?: Partial<CaseCreateFormState>
  config?: {
    agencyScope?: string
    baseStatus?: string
    agencyStage?: CaseCreateFormState['agencyStage']
    agencyMatter?: string
  }
}

type DraftDetailShape = Partial<CaseCreateDraftData> & {
  caseType?: string
  intakeMode?: CaseCreateFormState['intakeMode']
  payload?: DraftPayloadShape
}

/**
 * 服务端返回的草稿可能缺少部分字段，补全默认值
 */
export function normalizeDraft(raw: DraftDetailShape): CaseCreateDraftData {
  const payloadRoot = raw.payload && typeof raw.payload === 'object' ? raw.payload : undefined
  const payloadFormState = payloadRoot?.formState ?? raw.formState ?? {}
  const payloadConfig = payloadRoot?.config ?? {}
  const normalizedCaseType = normalizeAgencyScope(
    payloadFormState.caseType || payloadConfig.agencyScope || raw.caseType,
  )

  return {
    ...raw,
    formState: normalizeFormState({
      ...payloadFormState,
      caseType: normalizedCaseType,
      baseStatus: payloadFormState.baseStatus || normalizeBaseStatus(payloadConfig.baseStatus),
      agencyStage: payloadFormState.agencyStage || payloadFormState.processEntryStage || payloadConfig.agencyStage,
      processEntryStage: payloadFormState.processEntryStage || payloadFormState.agencyStage || payloadConfig.agencyStage,
      agencyMatter: payloadFormState.agencyMatter || payloadFormState.mainItemCode || payloadConfig.agencyMatter,
      mainItemCode: payloadFormState.mainItemCode || payloadFormState.agencyMatter || payloadConfig.agencyMatter,
      intakeMode: payloadFormState.intakeMode || raw.intakeMode || '',
    }),
  }
}

function normalizeFormState(s: Partial<CaseCreateFormState>): CaseCreateFormState {
  return {
    caseType: s.caseType || '',
    baseStatus: s.baseStatus,
    agencyStage: s.agencyStage || s.processEntryStage,
    processEntryStage: s.processEntryStage,
    agencyMatter: s.agencyMatter || s.mainItemCode,
    mainItemCode: s.mainItemCode,
    subItemCodes: s.subItemCodes ?? [],
    intakeMode: s.intakeMode || '',
    baseInfo: {
      caseName: '',
      amountValueType: 'EXACT',
      ...s.baseInfo,
    },
    clientInfo: {
      clientName: '',
      ...s.clientInfo,
    },
    roleAssignments: {
      principalId: '',
      assistantIds: [],
      ...s.roleAssignments,
    },
    parties: s.parties ?? [],
    businessData: s.businessData ?? {},
    clues: s.clues ?? [],
    assets: s.assets ?? [],
    claimItems: s.claimItems ?? [],
    attachments: s.attachments ?? [],
  }
}

/**
 * 创建空白表单状态
 */
export function buildEmptyFormState(): CaseCreateFormState {
  return normalizeFormState({})
}
