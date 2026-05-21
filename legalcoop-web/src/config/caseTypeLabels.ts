/**
 * 案件类型标签映射 — 替代旧 caseTemplates.ts 的纯查找功能
 *
 * 新建档引擎使用 dictionary.ts + case-engine.ts 驱动；
 * 此文件仅为列表页/详情页等展示视图提供 code→label 查找。
 */

// ── 二级类型 code → { label, icon, category } ──────
const TYPE_MAP: Record<string, { label: string; icon: string; category: string }> = {
  // 全流程代理
  exec_full:        { label: '执行全流程（已有生效法律文书）', icon: '⚖️', category: '全流程代理' },
  lit_exec_full:    { label: '诉讼 + 执行全流程',             icon: '⚖️', category: '全流程代理' },
  arb_exec_full:    { label: '仲裁 + 执行全流程',             icon: '⚖️', category: '全流程代理' },
  nonlit_exec_full: { label: '非诉 + 执行全流程',             icon: '⚖️', category: '全流程代理' },
  // 执行专项代理
  exec_first_sp:    { label: '首次执行专项',     icon: '🎯', category: '执行专项代理' },
  exec_resume_sp:   { label: '恢复执行专项',     icon: '🎯', category: '执行专项代理' },
  exec_final_mgmt:  { label: '终本管理与复执推进', icon: '🎯', category: '执行专项代理' },
  exec_objection_sp:{ label: '执行异议专项',     icon: '🎯', category: '执行专项代理' },
  exec_review_sp:   { label: '执行复议专项',     icon: '🎯', category: '执行专项代理' },
  exec_supervise_sp:{ label: '执行监督专项',     icon: '🎯', category: '执行专项代理' },
  exec_cross_sp:    { label: '交叉执行专项',     icon: '🎯', category: '执行专项代理' },
  // 财产专项
  prop_investigate:  { label: '财产调查专项',       icon: '🏠', category: '财产专项' },
  prop_control:      { label: '财产控制专项',       icon: '🏠', category: '财产专项' },
  prop_dispose:      { label: '财产处置专项',       icon: '🏠', category: '财产专项' },
  prop_distribute:   { label: '执行款分配与异议',   icon: '🏠', category: '财产专项' },
  // 衍生诉讼
  deriv_objection_suit: { label: '执行异议之诉', icon: '📑', category: '衍生诉讼' },
  deriv_other_suit:     { label: '其他衍生诉讼', icon: '📑', category: '衍生诉讼' },
  // 强制措施
  enforce_measure:   { label: '强制措施推进',     icon: '🔒', category: '强制措施' },
  enforce_criminal:  { label: '拒执罪推进',       icon: '🔒', category: '强制措施' },
  enforce_complaint: { label: '违法违纪投诉举报', icon: '🔒', category: '强制措施' },
  // 其他专项
  other_preservation: { label: '财产保全专项', icon: '📌', category: '其他专项' },
  other_advance_exec: { label: '先予执行专项', icon: '📌', category: '其他专项' },
  // ── 新双通道顶层类型 ──
  FULL_PROCESS:  { label: '全流程案件', icon: '⚖️', category: '全流程案件' },
  SINGLE_MATTER: { label: '单一事项案件', icon: '🎯', category: '单一事项案件' },
  FULL_PROCESS_CASE:  { label: '全流程案件', icon: '⚖️', category: '全流程案件' },
  SINGLE_MATTER_CASE: { label: '单一事项案件', icon: '🎯', category: '单一事项案件' },
}

// 旧 code 兼容
const LEGACY: Record<string, string> = {
  full_agency: '全流程代理', exec_first: '首次执行', exec_resume: '恢复执行',
  exec_special: '执行专项', property_invest: '财产调查', enforcement: '强制措施',
  preservation: '财产保全', litigation: '诉讼代理', arbitration: '仲裁代理',
}

/** 根据 caseType code 返回可读标签 */
export function getTypeLabel(code: string): string {
  return TYPE_MAP[code]?.label ?? LEGACY[code] ?? code
}

/** 兼容旧 getTemplateByCode — 返回 { code, name, icon, category, description } */
export function getTemplateByCode(code: string): { code: string; name: string; icon: string; category: string; description: string } | null {
  const entry = TYPE_MAP[code]
  if (!entry) return null
  return { code, name: entry.label, icon: entry.icon, category: entry.category, description: '' }
}

// ── 阶段标签（旧阶段体系，仅供展示兼容） ──────
const STAGE_MAP: Record<string, string> = {
  INTAKE: '收案审批中', REVIEW: '收案审批中',
  INVESTIGATE: '正在办理中', EXECUTE: '正在办理中',
  ENFORCE: '正在办理中', SETTLE: '正在办理中',
  PAUSED: '暂停办理', WITHDRAWN: '解除委托',
  EXEC_COMPLETED: '结案归档', CLOSED: '结案归档',
  // 诉前阶段
  PRE_LIT_PREP: '诉前准备', PRE_LITIGATION_PREP: '诉前准备',
  LITIGATION: '诉讼中', POST_LITIGATION: '诉后阶段',
  ARBITRATION: '仲裁中', MEDIATION: '调解中',
  PRESERVATION: '保全阶段', APPEAL: '上诉中',
  // 主状态新口径
  PRE_PROCEDURE_NOT_STARTED: '前置程序启动前',
  PRE_PROCEDURE_ONGOING: '前置程序进行中',
  PRE_EXECUTION: '申请执行前',
  EXECUTION_APPLICATION: '申请执行中',
  FIRST_ENFORCEMENT: '首次执行中',
  POST_TERMINATION_THIS_TIME_MANAGING: '终本续管中',
  RESTORED_ENFORCEMENT: '恢复执行中',
  POST_TERMINATED_EXECUTION: '终结执行后',
}

export function getStageLabel(code: string): string {
  return STAGE_MAP[code] ?? code
}

// ── 兼容旧 TemplateField 类型（CaseReviewDetailView 使用） ──
export interface TemplateField {
  key: string
  label: string
  type: 'text' | 'textarea' | 'number' | 'select' | 'date' | 'radio'
  placeholder?: string
  required?: boolean
  options?: { value: string; label: string }[]
  group?: string
}

// ── 字段组定义（精简保留，仅审核详情页使用） ──────
const FIELD_GROUPS: Record<string, { label: string; fields: TemplateField[] }> = {
  basic: {
    label: '基本信息',
    fields: [
      { key: 'caseName', label: '案件/项目名称', type: 'text', required: true },
      { key: 'caseSource', label: '案件来源', type: 'select', options: [{ value: 'REFERRAL', label: '转介绍' }, { value: 'SELF_DEV', label: '自主开发' }, { value: 'PLATFORM', label: '平台分配' }, { value: 'OTHER', label: '其他' }] },
      { key: 'caseDeveloper', label: '案源开发人', type: 'text' },
      { key: 'recoveryRateEstimate', label: '回款率预估', type: 'text' },
      { key: 'recoveryCycleEstimate', label: '回款周期预估', type: 'text' },
    ],
  },
  parties: { label: '当事人信息', fields: [] },
  legalBasis: {
    label: '执行依据',
    fields: [
      { key: 'docName', label: '执行依据种类', type: 'text' },
      { key: 'docNo', label: '文书文号', type: 'text' },
      { key: 'issuingOrg', label: '作出机构', type: 'text' },
      { key: 'issuedAt', label: '作出时间', type: 'date' },
      { key: 'effectiveAt', label: '生效时间', type: 'date' },
      { key: 'performPeriod', label: '履行期间', type: 'text' },
      { key: 'judgmentText', label: '依据主文', type: 'textarea' },
    ],
  },
  amountItems: { label: '执行标的', fields: [] },
  feeAgreement: {
    label: '律师费约定',
    fields: [
      { key: 'feeType', label: '计费方式', type: 'select', options: [{ value: 'fixed', label: '计件收费' }, { value: 'hourly', label: '计时收费' }, { value: 'risk', label: '风险收费' }] },
      { key: 'feeDetail', label: '具体约定', type: 'textarea' },
    ],
  },
  expenses: {
    label: '相关费用约定',
    fields: [
      { key: 'travelExpense', label: '异地办案差旅费承担方', type: 'radio', options: [{ value: 'client', label: '委托人' }, { value: 'firm', label: '受托方' }] },
      { key: 'courtFee', label: '诉讼/仲裁/执行费用承担方', type: 'radio', options: [{ value: 'client', label: '委托人' }, { value: 'firm', label: '受托方' }] },
      { key: 'otherExpenseNote', label: '第三方费用及其他相关费用约定', type: 'textarea' },
    ],
  },
  relatedCase: {
    label: '关联案件',
    fields: [
      { key: 'relatedCaseNo', label: '关联主案案号', type: 'text' },
      { key: 'relatedRelation', label: '关联关系', type: 'text' },
    ],
  },
  specialGoal: {
    label: '专项目标',
    fields: [
      { key: 'specialGoal', label: '本次专项目标', type: 'textarea' },
      { key: 'deadline', label: '期限要求', type: 'date' },
    ],
  },
  clueInit: { label: '已知财产信息或线索', fields: [] },
}

// 类型 code → fieldGroups 列表
const TYPE_FIELD_GROUPS: Record<string, string[]> = {
  exec_full:        ['basic', 'parties', 'legalBasis', 'amountItems', 'feeAgreement', 'expenses', 'clueInit'],
  lit_exec_full:    ['basic', 'parties', 'legalBasis', 'amountItems', 'feeAgreement', 'expenses', 'clueInit'],
  arb_exec_full:    ['basic', 'parties', 'legalBasis', 'amountItems', 'feeAgreement', 'expenses', 'clueInit'],
  nonlit_exec_full: ['basic', 'parties', 'legalBasis', 'amountItems', 'feeAgreement', 'expenses', 'clueInit'],
  exec_first_sp:    ['basic', 'parties', 'legalBasis', 'amountItems', 'feeAgreement', 'expenses'],
  exec_resume_sp:   ['basic', 'parties', 'legalBasis', 'relatedCase', 'feeAgreement'],
  exec_final_mgmt:  ['basic', 'parties', 'relatedCase', 'feeAgreement'],
  exec_objection_sp:['basic', 'parties', 'relatedCase', 'specialGoal', 'feeAgreement'],
  exec_review_sp:   ['basic', 'parties', 'relatedCase', 'specialGoal', 'feeAgreement'],
  exec_supervise_sp:['basic', 'parties', 'relatedCase', 'specialGoal', 'feeAgreement'],
  exec_cross_sp:    ['basic', 'parties', 'relatedCase', 'specialGoal', 'feeAgreement'],
  prop_investigate:  ['basic', 'parties', 'relatedCase', 'specialGoal', 'feeAgreement', 'clueInit'],
  prop_control:      ['basic', 'parties', 'relatedCase', 'specialGoal', 'feeAgreement'],
  prop_dispose:      ['basic', 'parties', 'relatedCase', 'specialGoal', 'feeAgreement'],
  prop_distribute:   ['basic', 'parties', 'relatedCase', 'amountItems', 'feeAgreement'],
  deriv_objection_suit: ['basic', 'parties', 'relatedCase', 'legalBasis', 'specialGoal', 'feeAgreement'],
  deriv_other_suit:     ['basic', 'parties', 'relatedCase', 'legalBasis', 'specialGoal', 'feeAgreement'],
  enforce_measure:   ['basic', 'parties', 'relatedCase', 'specialGoal', 'feeAgreement'],
  enforce_criminal:  ['basic', 'parties', 'relatedCase', 'specialGoal', 'feeAgreement'],
  enforce_complaint: ['basic', 'parties', 'relatedCase', 'specialGoal', 'feeAgreement'],
  other_preservation:['basic', 'parties', 'amountItems', 'specialGoal', 'feeAgreement'],
  other_advance_exec:['basic', 'parties', 'relatedCase', 'amountItems', 'specialGoal', 'feeAgreement'],
}

/** 兼容旧 getTypeByCode — 返回 { category: { icon, label }, type: { label } } */
export function getTypeByCode(code: string): { category: { icon: string; label: string }; type: { label: string } } | undefined {
  const entry = TYPE_MAP[code]
  if (!entry) return undefined
  return { category: { icon: entry.icon, label: entry.category }, type: { label: entry.label } }
}

/** 兼容旧 getFieldGroupsForType */
export function getFieldGroupsForType(typeCode: string): { label: string; fields: TemplateField[] }[] {
  const groups = TYPE_FIELD_GROUPS[typeCode]
  if (!groups) return []
  return groups
    .map(g => FIELD_GROUPS[g])
    .filter((group): group is { label: string; fields: TemplateField[] } => !!group)
}
