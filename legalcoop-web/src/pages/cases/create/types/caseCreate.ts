export type AgencyScope = 'FULL_PROCESS' | 'STAGE_PROCESS' | 'MATTER_PROCESS'

export type CaseType = AgencyScope | 'SINGLE_MATTER'

export type BaseStatus = 'HAS_ENFORCEMENT_BASIS' | 'NO_ENFORCEMENT_BASIS'

export type IntakeMode = 'QUICK' | 'STANDARD' | 'PROFESSIONAL'

export type FullProcessStage =
  | 'PRE_PROCEDURE_NOT_STARTED'
  | 'PRE_PROCEDURE_ONGOING'
  | 'PRE_EXECUTION'
  | 'EXECUTION_APPLICATION'
  | 'FIRST_ENFORCEMENT'
  | 'POST_TERMINATION_THIS_TIME_MANAGING'
  | 'RESTORED_ENFORCEMENT'
  | 'POST_TERMINATED_EXECUTION'

export type PartyType = 'NATURAL_PERSON' | 'LEGAL_PERSON' | 'UNINCORPORATED_ORG'

export interface SingleMatterMainItem {
  code: string
  label: string
  groupCode?: string
  groupLabel?: string
  description?: string
}

export interface SingleMatterSubItem {
  code: string
  label: string
  parentMainCode: string
  description?: string
}

export interface RoleAssignmentFormState {
  principalId: string
  caseManagerId?: string
  assistantIds: string[]
}

export interface BaseInfoFormState {
  caseName: string
  causeOfAction?: string
  filingCourt?: string
  intakeDate?: string
  amountValueType: 'EXACT' | 'ESTIMATE'
  amount?: number
}

export interface ClientInfoFormState {
  clientName: string
  clientContact?: string
  clientPhone?: string
}

export interface PartyFormState {
  id?: string
  role: string
  type: PartyType
  name: string
  idNumberOrUscc?: string
  phone?: string
  address?: string
  sourceType?: string
  syncedFromClient?: boolean
}

export interface DynamicFormGroup {
  groupCode: string
  groupTitle: string
  fields: DynamicFieldConfig[]
}

export interface DynamicFieldConfig {
  key: string
  label: string
  type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'radio' | 'checkbox'
  placeholder?: string
  options?: Array<{ label: string; value: string }>
}

export interface DynamicIntakeFormConfig {
  visibleGroups: string[]
  requiredFields: string[]
  groups: DynamicFormGroup[]
}

export interface ClueFormState {
  clueType: string
  sourceType: string
  summary: string
}

export interface AssetFormState {
  level1Type: string
  level2Type?: string
  valuation?: number
  sourceType?: string
}

export interface ClaimItemFormState {
  itemCode: string
  amount?: number
}

export interface AttachmentFormState {
  materialType: string
  fileName: string
  fileUrl?: string
}

export interface CaseCreateFormState {
  caseType: CaseType | ''
  baseStatus?: BaseStatus
  agencyStage?: FullProcessStage
  processEntryStage?: FullProcessStage
  agencyMatter?: string
  mainItemCode?: string
  subItemCodes: string[]
  intakeMode: IntakeMode | ''
  baseInfo: BaseInfoFormState
  clientInfo: ClientInfoFormState
  roleAssignments: RoleAssignmentFormState
  parties: PartyFormState[]
  businessData: Record<string, unknown>
  clues: ClueFormState[]
  assets: AssetFormState[]
  claimItems: ClaimItemFormState[]
  attachments: AttachmentFormState[]
}

export interface CaseCreateDraftData {
  draftId?: string
  version?: number
  formState: CaseCreateFormState
  updatedAt?: string
}

export type SubmitIntent = 'RETURN_LIST' | 'CONTINUE_APPEND' | 'GO_CASE_DETAIL' | 'GO_BATTLE_CENTER' | 'GO_MATTER_PANEL'

export interface CreateCasePayload {
  caseType: AgencyScope
  agencyScope: AgencyScope
  baseStatus?: BaseStatus
  agencyStage?: FullProcessStage
  agencyMatter?: string
  intakeMode: IntakeMode
  submitIntent: SubmitIntent
  baseInfo: BaseInfoFormState
  clientInfo: ClientInfoFormState
  roleAssignments: RoleAssignmentFormState
  parties: PartyFormState[]
  businessData: Record<string, unknown>
  claimItems: ClaimItemFormState[]
  clues: ClueFormState[]
  assets: AssetFormState[]
  attachments: AttachmentFormState[]
}

export interface WizardLoadingState {
  pageLoading: boolean
  configLoading: boolean
  savingDraft: boolean
  submitting: boolean
}

export interface WizardSubmitState {
  success: boolean
  createdCaseId?: string
  createdCaseNo?: string
  taskCount?: number
  partyCount?: number
  lastIntent?: SubmitIntent
  errorMessage?: string
}

export interface CreateCaseResult {
  caseId: string
  caseNo: string
  caseType: AgencyScope
  intakeMode: IntakeMode
  currentStage?: string
  mainItemCode?: string
  agencyStage?: string
  agencyMatter?: string
  caseName?: string
  caseStatus: string
  taskCount: number
  partyCount: number
  battleCenterReady: boolean
  intakeInitialized: boolean
}
