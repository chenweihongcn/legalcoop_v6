/**
 * 将表单状态 + 提交意图组装为后端 API 所需的 CreateCasePayload
 */
import type {
  CaseCreateFormState,
  CreateCasePayload,
  AgencyScope,
  IntakeMode,
  SubmitIntent,
} from '../types/caseCreate'
import { getCanonicalAgencySelection } from './agencyModel'

export function buildCreatePayload(
  formState: CaseCreateFormState,
  intent: SubmitIntent,
): CreateCasePayload {
  const agencySelection = getCanonicalAgencySelection(formState)
  const caseType = agencySelection.agencyScope as AgencyScope
  const intakeMode = formState.intakeMode as IntakeMode

  const payload: CreateCasePayload = {
    caseType,
    agencyScope: caseType,
    baseStatus: agencySelection.baseStatus,
    agencyStage: agencySelection.agencyStage,
    agencyMatter: agencySelection.agencyMatter,
    intakeMode,
    submitIntent: intent,
    baseInfo: { ...formState.baseInfo },
    clientInfo: { ...formState.clientInfo },
    roleAssignments: { ...formState.roleAssignments },
    parties: formState.parties.map((p) => {
      // 剥离前端专用字段
      const { syncedFromClient, ...rest } = p
      return rest
    }),
    businessData: { ...formState.businessData },
    claimItems: [...formState.claimItems],
    clues: [...formState.clues],
    assets: [...formState.assets],
    attachments: [...formState.attachments],
  }

  return payload
}
