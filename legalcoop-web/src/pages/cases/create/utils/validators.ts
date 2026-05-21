/**
 * 案件创建向导表单校验函数
 */
import type { CaseCreateFormState } from '../types/caseCreate'
import { getCanonicalAgencySelection } from './agencyModel'

/** Step1: 案件类型 + 入口阶段 / 事项选择 */
export function validateStep1(formState: CaseCreateFormState): string[] {
  const errors: string[] = []
  const agencySelection = getCanonicalAgencySelection(formState)

  if (!formState.caseType || !agencySelection.agencyScope) {
    errors.push('请选择案件类型')
  }
  if (agencySelection.agencyScope === 'FULL_PROCESS' && !agencySelection.baseStatus) {
    errors.push('请选择执行依据状态')
  }
  if (agencySelection.agencyScope === 'STAGE_PROCESS' && !agencySelection.agencyStage) {
    errors.push('请选择进入阶段')
  }
  if (agencySelection.agencyScope === 'MATTER_PROCESS' && !agencySelection.agencyMatter) {
    errors.push('请选择事项')
  }
  return errors
}

/** Step2: 录入模式 */
export function validateStep2(formState: CaseCreateFormState): string[] {
  if (!formState.intakeMode) {
    return ['请选择录入模式']
  }
  return []
}

/** Step3: 基本信息 + 委托人 */
export function validateStep3(formState: CaseCreateFormState): string[] {
  const errors: string[] = []
  if (!formState.baseInfo.caseName?.trim()) {
    errors.push('请输入案件名称')
  }
  if (!formState.clientInfo.clientName?.trim()) {
    errors.push('请输入委托人姓名')
  }
  return errors
}

/** 基本必填校验（后续步骤通用） */
export function validateBaseRequired(formState: CaseCreateFormState): string[] {
  const errors: string[] = []
  if (!formState.baseInfo.caseName?.trim()) {
    errors.push('请输入案件名称')
  }
  if (!formState.clientInfo.clientName?.trim()) {
    errors.push('请输入委托人姓名')
  }
  if (formState.parties.length === 0) {
    errors.push('请至少添加一个主体')
  }
  return errors
}

/** 动态必填校验（按配置驱动） */
export function validateDynamicRequired(
  formState: CaseCreateFormState,
  requiredFields: string[],
): string[] {
  const errors: string[] = []
  for (const field of requiredFields) {
    const value = formState.businessData[field]
    if (value === undefined || value === null || value === '') {
      errors.push(`请填写必填项: ${field}`)
    }
  }
  return errors
}
