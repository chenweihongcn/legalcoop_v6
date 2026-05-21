/**
 * 字典体系 — 统一类型定义
 * Dictionary System: the semantic foundation layer of the entire system.
 *
 * 五核心字典: 阶段 · 事项 · 财产 · 线索 · 阶段门控
 * 扩展字典: 来源 · 文书类型 · 任务类型 · 风险类型 · 措施类型 · 标签
 */

// ═══════════════════════════════════════════
// 通用字典枚举
// ═══════════════════════════════════════════

/** 字典大类 */
export type DictCategory =
  | 'STAGE'            // 阶段字典
  | 'CASE_STATUS'      // 案件状态字典
  | 'MATTER'           // 事项字典（含主事项、附属事项、组合规则）
  | 'PROPERTY'         // 财产字典（两级结构）
  | 'CLUE'             // 线索字典
  | 'STAGE_GATE'       // 阶段门控字典
  | 'IDENTITY_ROLE'    // 身份与角色字典（人员类型/案件角色）
  | 'SOURCE'           // 来源字典
  | 'DOC_TYPE'         // 文书类型字典
  | 'TASK_TYPE'        // 任务类型字典
  | 'RISK_TYPE'        // 风险类型字典
  | 'MEASURE_TYPE'     // 措施类型字典
  | 'TAG'              // 标签字典
  | 'CAUSE_OF_ACTION'  // 案由字典
  | 'CLUE_SOURCE_CATEGORY' // 线索来源大类
  | 'ID_TYPE'          // 证件类型

export const DICT_CATEGORY_LABELS: Record<DictCategory, string> = {
  STAGE: '阶段字典',
  CASE_STATUS: '案件状态',
  MATTER: '事项字典',
  PROPERTY: '财产字典',
  CLUE: '线索字典',
  STAGE_GATE: '阶段门控',
  IDENTITY_ROLE: '身份与角色',
  SOURCE: '来源字典',
  DOC_TYPE: '文书类型',
  TASK_TYPE: '任务类型',
  RISK_TYPE: '风险类型',
  MEASURE_TYPE: '措施类型',
  TAG: '标签',
  CAUSE_OF_ACTION: '案由',
  CLUE_SOURCE_CATEGORY: '线索来源',
  ID_TYPE: '证件类型',
}

/** 字典项状态：启用 / 停用 / 历史保留 */
export type DictItemStatus = 'ENABLED' | 'DISABLED' | 'HISTORICAL'

export const DICT_ITEM_STATUS_LABELS: Record<DictItemStatus, string> = {
  ENABLED: '启用',
  DISABLED: '停用',
  HISTORICAL: '历史保留',
}

export const DICT_ITEM_STATUS_COLORS: Record<DictItemStatus, string> = {
  ENABLED: '#10b981',
  DISABLED: '#ef4444',
  HISTORICAL: '#6b7280',
}

// ═══════════════════════════════════════════
// 阶段字典
// ═══════════════════════════════════════════

/** 阶段族：把阶段归入逻辑族群 */
// StageGroup 是阶段族分组码（分类维度），并非主状态码；为兼容历史数据保留现有编码。
export type StageGroup = 'PRE_LITIGATION' | 'LITIGATION' | 'ENFORCEMENT' | 'POST_ENFORCEMENT'

export const STAGE_GROUP_LABELS: Record<StageGroup, string> = {
  PRE_LITIGATION: '诉前阶段族',
  LITIGATION: '审理阶段族',
  ENFORCEMENT: '执行阶段族',
  POST_ENFORCEMENT: '终本后阶段族',
}

/** 阶段字典项 — 带有业务行为含义的节点定义 */
export interface StageDictItem {
  id: string
  code: string                       // 唯一 code，投入使用后不可变
  name: string                       // 显示名称
  description: string                // 业务定义
  icon: string                       // 图标 emoji
  sortOrder: number                  // 全流程排序位置
  isEntryPoint: boolean              // 是否可作为接入起点
  stageGroup: StageGroup             // 所属阶段族
  defaultTaskTemplates: string[]     // 默认任务模板 codes
  battleCenterFocus: string          // 作战中心重点提示
  statisticsGroup: string            // 统计归属
  tags: string[]                     // 自由标签
  status: DictItemStatus
  builtIn: boolean                   // 是否内置(内置项code不可改)
  createdAt: string
  updatedAt: string
}

// ═══════════════════════════════════════════
// 事项字典
// ═══════════════════════════════════════════

export interface MatterCategoryDictItem {
  categoryCode: string
  nameZh: string
  description: string
  sortOrder: number
  status: DictItemStatus
  builtIn: boolean
  createdAt?: string | null
  updatedAt?: string | null
}

export interface StandardMatterDictItem {
  matterCode: string
  categoryCode: string
  categoryNameZh?: string
  nameZh: string
  description: string
  sortOrder: number
  intakeEnabled: boolean
  status: DictItemStatus
  builtIn: boolean
  createdAt?: string | null
  updatedAt?: string | null
}

export interface StandardMatterCatalog {
  categories: MatterCategoryDictItem[]
  items: StandardMatterDictItem[]
  groups: Array<MatterCategoryDictItem & { items: StandardMatterDictItem[] }>
}

/** 主事项字典项 */
export interface MainMatterDictItem {
  id: string
  code: string
  name: string
  description: string
  icon: string
  groupCode: string              // 事项分组code (PROPERTY/EXECUTION/SPECIAL/DOCUMENT/OTHER)
  groupLabel: string             // 分组名称
  sortOrder: number
  defaultSubCodes: string[]      // 默认推荐的附属事项
  applicableCaseTypes: string[]  // 适用案件类型，空或*表示全部
  status: DictItemStatus
  builtIn: boolean
  createdAt: string
  updatedAt: string
}

/** 附属事项字典项 */
export interface SubMatterDictItem {
  id: string
  code: string
  name: string
  description: string
  sortOrder: number
  status: DictItemStatus
  builtIn: boolean
  createdAt: string
  updatedAt: string
}

/** 主事项→附属事项组合规则 */
export interface MatterComboRule {
  id: string
  mainItemCode: string
  validSubCodes: string[]        // 允许的附属事项codes
  recommendedSubCodes: string[]  // 推荐的附属事项codes
  forbiddenSubCodes: string[]    // 禁止的附属事项codes
  status: DictItemStatus
  updatedAt: string
}

/** 事项分组 */
export type MatterGroup = 'PROPERTY' | 'EXECUTION' | 'SPECIAL' | 'DOCUMENT' | 'OTHER'

export const MATTER_GROUP_LABELS: Record<MatterGroup, string> = {
  PROPERTY: '财产类',
  EXECUTION: '执行类',
  SPECIAL: '专项类',
  DOCUMENT: '文书类',
  OTHER: '其他',
}

// ═══════════════════════════════════════════
// 财产字典 (两级结构: 一级主类 + 二级细分)
// ═══════════════════════════════════════════

/** 财产字典项 */
export interface PropertyDictItem {
  id: string
  code: string
  name: string
  description: string
  icon: string
  level: 1 | 2                   // 层级
  parentCode: string | null      // 二级项指向一级项code
  sortOrder: number
  isCommon: boolean              // 是否常用项（常用靠前）
  status: DictItemStatus
  builtIn: boolean
  createdAt: string
  updatedAt: string
  children?: PropertyDictItem[]  // 仅一级项有，树形展示时用
}

/**
 * 财产核心目录由后端 PAC 提供。
 * 前端不再内置或缓存完整目录作为 fallback，请求失败必须由页面显式提示并阻止继续保存。
 */

// ═══════════════════════════════════════════
// 线索字典
// ═══════════════════════════════════════════

/** 线索字典项 */
export interface ClueDictItem {
  id: string
  code: string
  name: string
  description: string
  icon: string
  sortOrder: number
  isCommon: boolean
  clueCategory?: string | null    // 业务线索类型代码（用于 case_clue.clue_type）
  sourceCategory: string         // 线索来源大类 (COURT/LAWYER/CLIENT/OTHER_CASE/PUBLIC/OTHER)
  convertTarget: string | null   // 可转化为的目标类型 (如 PROPERTY/SUBJECT/null)
  propertyCode?: string | null   // 映射到财产字典 code（当 convertTarget=PROPERTY 时）
  detailSchemaJson?: Record<string, unknown> | null // 动态表单 schema
  status: DictItemStatus
  builtIn: boolean
  createdAt: string
  updatedAt: string
}

/** 线索来源大类 */
export type ClueSourceCategory = 'COURT' | 'LAWYER' | 'CLIENT' | 'OTHER_CASE' | 'PUBLIC' | 'OTHER'

export const CLUE_SOURCE_LABELS: Record<ClueSourceCategory, string> = {
  COURT: '法院调查',
  LAWYER: '律师调查',
  CLIENT: '当事人提供',
  OTHER_CASE: '另案来源',
  PUBLIC: '公开信息',
  OTHER: '其他来源',
}

export interface ClueStandardCategoryItem {
  categoryCode: string
  nameZh: string
  businessBoundary?: string | null
  sortOrder: number
  status: DictItemStatus
  builtIn: boolean
  createdAt?: string | null
  updatedAt?: string | null
}

export interface ClueStandardTypeItem {
  typeCode: string
  categoryCode: string
  typeKey: string
  nameZh: string
  description?: string | null
  sortOrder: number
  status: DictItemStatus
  builtIn: boolean
  createdAt?: string | null
  updatedAt?: string | null
}

export interface ClueStandardRuleItem {
  ruleCode: string
  clueTypeCode: string
  targetObjectType: string
  targetRefCode: string
  relationKind: string
  allowManual: boolean
  allowAutoSync: boolean
  requiresVerification: boolean
  evidenceRequired: boolean
  description?: string | null
  sortOrder: number
  status: DictItemStatus
  builtIn: boolean
  createdAt?: string | null
  updatedAt?: string | null
}

export interface ClueStandardCatalog {
  categories: ClueStandardCategoryItem[]
  types: ClueStandardTypeItem[]
  rules: ClueStandardRuleItem[]
}

export type ClueExtensionType = 'SOURCE' | 'CHANNEL' | 'TAG' | 'DISPLAY_ALIAS' | 'DESCRIPTION_TEMPLATE'

export const CLUE_EXTENSION_TYPE_LABELS: Record<ClueExtensionType, string> = {
  SOURCE: '来源',
  CHANNEL: '渠道',
  TAG: '标签',
  DISPLAY_ALIAS: '展示别名',
  DESCRIPTION_TEMPLATE: '说明模板',
}

export interface ClueExtensionItem {
  id: string
  tenantId: string
  appliesToTypeCode?: string | null
  extensionType: ClueExtensionType
  extensionCode: string
  displayName: string
  templateText?: string | null
  extraJson: Record<string, unknown>
  sortOrder: number
  status: DictItemStatus
  builtIn: boolean
  createdAt?: string | null
  updatedAt?: string | null
}

// ═══════════════════════════════════════════
// 字典变更日志
// ═══════════════════════════════════════════

export interface DictChangeLog {
  id: string
  category: DictCategory
  itemCode: string
  action: 'CREATE' | 'UPDATE' | 'DISABLE' | 'ENABLE' | 'REORDER'
  oldValues: Record<string, unknown> | null
  newValues: Record<string, unknown> | null
  operatorId: string
  operatorName: string
  createdAt: string
}

/** 身份与角色字典项（人员类型/案件角色） */
export interface IdentityDictItem {
  id?: string
  code: string
  name: string
  parentCode?: string
  sortOrder: number
  status: DictItemStatus
  description?: string
  builtIn?: boolean
  createdAt?: string
  updatedAt?: string
}
// ═══════════════════════════════════════════
// 扩展字典（案由 / 证件类型 / 线索来源大类）
// ═══════════════════════════════════════════

export interface CauseOfActionDictItem {
  id?: string
  code: string
  name: string
  description?: string
  applicableCaseTypes?: string[]
  applicableProcedureCodes?: string[]
  parentCode?: string | null
  level?: number
  category?: string
  sortOrder: number
  status: DictItemStatus
  builtIn?: boolean
  children?: CauseOfActionDictItem[]
  createdAt?: string
  updatedAt?: string
}

export interface ProcedureCategoryDictItem {
  code: string
  name: string
  parentCode: string | null
  level: number
  sortOrder: number
  status: DictItemStatus
  description?: string
  children?: ProcedureCategoryDictItem[]
}

export interface PrincipalNatureDictItem {
  code: string
  name: string
  sortOrder: number
  status: DictItemStatus
  description?: string
}

export interface IdTypeDictItem {
  id?: string
  code: string
  name: string
  description?: string
  pattern?: string
  placeholder?: string
  length?: number | [number, number]
  sortOrder: number
  status: DictItemStatus
  builtIn?: boolean
  createdAt?: string
  updatedAt?: string
}

export type ClueSourceCategoryCode = 'PARTY_PROVIDED' | 'COURT_PUBLIC' | 'LAWYER_SURVEY' | 'THIRD_PARTY_PLATFORM' | 'OTHER'

export interface ClueSourceCategoryDictItem {
  id?: string
  code: ClueSourceCategoryCode
  name: string
  description?: string
  sortOrder: number
  status: DictItemStatus
  builtIn?: boolean
  createdAt?: string
  updatedAt?: string
}

// ═══════════════════════════════════════════
// 案件状态字典
// ═══════════════════════════════════════════

export type CaseStatusDictType =
  | 'MAIN_STATUS'
  | 'TEAM_CASE_STATUS'
  | 'LAWYER_ENTRY_STAGE'
  | 'PRE_PROCEDURE_TYPE'
  | 'EXECUTION_PROGRESS_STATUS'
  | 'EXECUTION_CLOSE_TYPE'
  | 'TERMINATION_REASON'
  | 'SUBJECT_BASE_CATEGORY'
  | 'MAIN_PROCEDURE_TYPE'
  | 'SUB_PROCEDURE_TYPE'
  | 'CASE_PROCEDURE_ROLE'
  | 'SUBJECT_RELATION_TAG'
  | 'TASK_TYPE'
  | 'TASK_OWNER_ROLE'

export type CaseStatusDictLayer = 'RULE_SOURCE' | 'COMMUNICATION' | 'DERIVED' | 'ENUM'

export const CASE_STATUS_DICT_LAYER_LABELS: Record<CaseStatusDictLayer, string> = {
  RULE_SOURCE: '流程规则层',
  COMMUNICATION: '承办沟通层',
  DERIVED: '派生层',
  ENUM: '业务枚举层',
}

export const CASE_STATUS_DICT_LAYER_HINTS: Record<CaseStatusDictLayer, string> = {
  RULE_SOURCE: '主状态驱动流程规则、任务模板与流转约束。',
  COMMUNICATION: '对内对外统一沟通口径（五状态）。',
  DERIVED: '由主状态映射生成，默认只读。',
  ENUM: '流程附属业务枚举，供表单与规则引用。',
}

export const CASE_STATUS_DICT_TYPE_LABELS: Record<CaseStatusDictType, string> = {
  MAIN_STATUS: '案件主状态',
  TEAM_CASE_STATUS: '团队承办状态',
  LAWYER_ENTRY_STAGE: '律师介入阶段',
  PRE_PROCEDURE_TYPE: '前置程序类型',
  EXECUTION_PROGRESS_STATUS: '执行推进状态',
  EXECUTION_CLOSE_TYPE: '执行结案类型',
  TERMINATION_REASON: '终结执行原因',
  SUBJECT_BASE_CATEGORY: '主体基础类别',
  MAIN_PROCEDURE_TYPE: '主程序类型',
  SUB_PROCEDURE_TYPE: '子程序类型',
  CASE_PROCEDURE_ROLE: '程序角色',
  SUBJECT_RELATION_TAG: '主体关系标签',
  TASK_TYPE: '任务类型',
  TASK_OWNER_ROLE: '任务负责人角色',
}

export interface CaseStatusDictTypeMeta {
  layer: CaseStatusDictLayer
  editable: boolean
  source: string
}

export const CASE_STATUS_DICT_TYPE_META: Record<CaseStatusDictType, CaseStatusDictTypeMeta> = {
  MAIN_STATUS: { layer: 'RULE_SOURCE', editable: false, source: '流程规则真源，团队仅可调整展示配置' },
  TEAM_CASE_STATUS: { layer: 'COMMUNICATION', editable: true, source: '五状态承办口径' },
  LAWYER_ENTRY_STAGE: { layer: 'DERIVED', editable: false, source: '由 MAIN_STATUS 派生' },
  PRE_PROCEDURE_TYPE: { layer: 'ENUM', editable: true, source: '业务枚举' },
  EXECUTION_PROGRESS_STATUS: { layer: 'ENUM', editable: true, source: '业务枚举' },
  EXECUTION_CLOSE_TYPE: { layer: 'ENUM', editable: true, source: '业务枚举' },
  TERMINATION_REASON: { layer: 'ENUM', editable: true, source: '业务枚举' },
  SUBJECT_BASE_CATEGORY: { layer: 'ENUM', editable: true, source: '业务枚举' },
  MAIN_PROCEDURE_TYPE: { layer: 'ENUM', editable: true, source: '业务枚举' },
  SUB_PROCEDURE_TYPE: { layer: 'ENUM', editable: true, source: '业务枚举' },
  CASE_PROCEDURE_ROLE: { layer: 'ENUM', editable: true, source: '业务枚举' },
  SUBJECT_RELATION_TAG: { layer: 'ENUM', editable: true, source: '关系标签枚举' },
  TASK_TYPE: { layer: 'ENUM', editable: true, source: '业务枚举' },
  TASK_OWNER_ROLE: { layer: 'ENUM', editable: true, source: '业务枚举' },
}

export const CASE_STATUS_READONLY_DICT_TYPES: CaseStatusDictType[] = ['LAWYER_ENTRY_STAGE']

export interface CaseStatusDictItem {
  id?: string
  dictType: CaseStatusDictType
  code: string
  name: string
  description?: string
  displayLabel?: string
  helpText?: string
  iconName?: string
  accentColor?: string | null
  displayEnabled?: boolean
  mappingCode?: string | null
  sortOrder: number
  status: DictItemStatus
  builtIn?: boolean
  createdAt?: string
  updatedAt?: string
}

export interface StageFieldSchemaField {
  fieldCode?: string
  fieldName: string
  dataType: 'STRING' | 'TEXT' | 'NUMBER' | 'DECIMAL' | 'BOOLEAN' | 'DATE' | 'DATETIME' | 'ENUM' | 'JSON'
  required?: boolean
  dictType?: string
  readonly?: boolean
  sortNo?: number
  group?: string
  description?: string
}

export interface StageFieldSchemaDictItem {
  id?: string
  mainStatusCode: string
  schemaVersion: number
  fieldSchemaJson: {
    version?: number
    mainStatusCode?: string
    fields?: StageFieldSchemaField[]
    rules?: Array<Record<string, unknown>>
    ui?: Record<string, unknown>
  }
  enabled: boolean
  builtIn?: boolean
  createdAt?: string | null
  updatedAt?: string | null
}

export interface StageTaskTemplateDictItem {
  id?: string
  mainStatusCode: string
  taskCode: string
  taskName: string
  taskType: string
  taskCategory: string
  requiredFlag: boolean
  sortNo: number
  ownerRoleCode: string
  defaultDueDays?: number | null
  fieldSchemaJson?: Record<string, unknown>
  enabled: boolean
  builtIn?: boolean
}

export interface TransitionRuleDictItem {
  id?: string
  fromMainStatusCode: string
  toMainStatusCode: string
  blockMode: 'NONE' | 'SOFT' | 'HARD'
  requiredTaskCodes: string[]
  requiredFieldRules: Array<Record<string, unknown>>
  messageTemplate?: string
  enabled: boolean
  builtIn?: boolean
}

export interface StageMatterRuleDictItem {
  id?: string
  mainStatusCode: string
  code: string
  name: string
  requiredMatterCodes: string[]
  requiredAnyOfMatterCodes: string[]
  requiredMainItemCodes?: string[]
  requiredAnyOfMainItemCodes?: string[]
  blockMode: 'NONE' | 'SOFT' | 'HARD'
  messageTemplate?: string
  sortNo: number
  enabled: boolean
  builtIn?: boolean
}

export type StageMainMatterRuleDictItem = StageMatterRuleDictItem

export interface DictExportPayload {
  meta: {
    schemaVersion: string
    exportedAt: string
    tenantScope: string
    operator: string
    sourceEnv: string
  }
  dictionaries: Record<string, unknown[]>
}

export interface DictImportValidationResult {
  summary: {
    total: number
    valid: number
    invalid: number
  }
  confirmToken?: string
  confirmTokenExpiresAt?: string
  errors: Array<{
    errorCode: string
    recordPath: string
    message: string
    suggestion?: string
  }>
}

export interface DictImportCommitResult {
  importBatchId: string
  summary: {
    total: number
    inserted: number
    updated: number
    skipped: number
    failed: number
  }
  errors: Array<{
    errorCode: string
    recordPath: string
    message: string
    suggestion?: string
  }>
}

export interface DictImportBatchDetail {
  importBatchId: string
  status: string
  importMode: string
  operator?: string
  startedAt?: string | null
  finishedAt?: string | null
  summary: Record<string, unknown>
  errors: Array<Record<string, unknown>>
}

export const DEFAULT_CASE_STATUS_ITEMS: Omit<CaseStatusDictItem, 'id' | 'createdAt' | 'updatedAt'>[] = [
  { dictType: 'MAIN_STATUS', code: 'PRE_PROCEDURE_NOT_STARTED', name: '前置程序启动前', description: '已收案或已开始跟进，但尚未正式启动前置程序', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_STATUS', code: 'PRE_PROCEDURE_ONGOING', name: '前置程序进行中', description: '已经进入前置法律程序，但尚未进入执行准备阶段', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_STATUS', code: 'PRE_EXECUTION', name: '申请执行前', description: '已具备或基本具备执行依据，尚未正式提交申请执行材料', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_STATUS', code: 'EXECUTION_APPLICATION', name: '申请执行中', description: '已提交申请执行材料，处于审查、补正、受理、立案过程中', sortOrder: 40, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_STATUS', code: 'FIRST_ENFORCEMENT', name: '首次执行中', description: '案件第一次进入法院执行实施程序', sortOrder: 50, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_STATUS', code: 'POST_TERMINATION_THIS_TIME_MANAGING', name: '终本续管中', description: '案件已终结本次执行程序，进入终本后持续管理阶段', sortOrder: 60, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_STATUS', code: 'RESTORED_ENFORCEMENT', name: '恢复执行中', description: '案件再次进入执行实施程序', sortOrder: 70, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_STATUS', code: 'POST_TERMINATED_EXECUTION', name: '终结执行后', description: '案件已以终结执行方式退出执行主线', sortOrder: 80, status: 'ENABLED', builtIn: true },

  { dictType: 'LAWYER_ENTRY_STAGE', code: 'PRE_PROCEDURE_NOT_STARTED_ENTRY', name: '前置程序启动前介入', description: '与主状态一一对应', mappingCode: 'PRE_PROCEDURE_NOT_STARTED', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'LAWYER_ENTRY_STAGE', code: 'PRE_PROCEDURE_ONGOING_ENTRY', name: '前置程序进行中介入', description: '与主状态一一对应', mappingCode: 'PRE_PROCEDURE_ONGOING', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'LAWYER_ENTRY_STAGE', code: 'PRE_EXECUTION_ENTRY', name: '申请执行前介入', description: '与主状态一一对应', mappingCode: 'PRE_EXECUTION', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'LAWYER_ENTRY_STAGE', code: 'EXECUTION_APPLICATION_ENTRY', name: '申请执行中介入', description: '与主状态一一对应', mappingCode: 'EXECUTION_APPLICATION', sortOrder: 40, status: 'ENABLED', builtIn: true },
  { dictType: 'LAWYER_ENTRY_STAGE', code: 'FIRST_ENFORCEMENT_ENTRY', name: '首次执行中介入', description: '与主状态一一对应', mappingCode: 'FIRST_ENFORCEMENT', sortOrder: 50, status: 'ENABLED', builtIn: true },
  { dictType: 'LAWYER_ENTRY_STAGE', code: 'POST_TERMINATION_THIS_TIME_MANAGING_ENTRY', name: '终本续管中介入', description: '与主状态一一对应', mappingCode: 'POST_TERMINATION_THIS_TIME_MANAGING', sortOrder: 60, status: 'ENABLED', builtIn: true },
  { dictType: 'LAWYER_ENTRY_STAGE', code: 'RESTORED_ENFORCEMENT_ENTRY', name: '恢复执行中介入', description: '与主状态一一对应', mappingCode: 'RESTORED_ENFORCEMENT', sortOrder: 70, status: 'ENABLED', builtIn: true },
  { dictType: 'LAWYER_ENTRY_STAGE', code: 'POST_TERMINATED_EXECUTION_ENTRY', name: '终结执行后介入', description: '与主状态一一对应', mappingCode: 'POST_TERMINATED_EXECUTION', sortOrder: 80, status: 'ENABLED', builtIn: true },

  { dictType: 'PRE_PROCEDURE_TYPE', code: 'CIVIL_LITIGATION', name: '民事诉讼', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'PRE_PROCEDURE_TYPE', code: 'ADMIN_LITIGATION', name: '行政诉讼', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'PRE_PROCEDURE_TYPE', code: 'CRIMINAL_LITIGATION', name: '刑事诉讼', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'PRE_PROCEDURE_TYPE', code: 'LABOR_ARBITRATION', name: '劳动仲裁', sortOrder: 40, status: 'ENABLED', builtIn: true },
  { dictType: 'PRE_PROCEDURE_TYPE', code: 'COMMERCIAL_ARBITRATION', name: '民商事仲裁', sortOrder: 50, status: 'ENABLED', builtIn: true },
  { dictType: 'PRE_PROCEDURE_TYPE', code: 'PAYMENT_ORDER', name: '支付令', sortOrder: 60, status: 'ENABLED', builtIn: true },
  { dictType: 'PRE_PROCEDURE_TYPE', code: 'JUDICIAL_CONFIRMATION', name: '司法确认', sortOrder: 70, status: 'ENABLED', builtIn: true },
  { dictType: 'PRE_PROCEDURE_TYPE', code: 'SECURITY_REALIZATION', name: '实现担保物权', sortOrder: 80, status: 'ENABLED', builtIn: true },
  { dictType: 'PRE_PROCEDURE_TYPE', code: 'OTHER_PROCEDURE', name: '其他程序', sortOrder: 90, status: 'ENABLED', builtIn: true },

  { dictType: 'EXECUTION_PROGRESS_STATUS', code: 'NORMAL', name: '正常', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'EXECUTION_PROGRESS_STATUS', code: 'SUSPENDED', name: '中止执行', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'EXECUTION_PROGRESS_STATUS', code: 'STAYED', name: '暂缓执行', sortOrder: 30, status: 'ENABLED', builtIn: true },

  { dictType: 'EXECUTION_CLOSE_TYPE', code: 'TERMINATED_THIS_TIME', name: '终本', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'EXECUTION_CLOSE_TYPE', code: 'TERMINATED_EXECUTION', name: '终结执行', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'EXECUTION_CLOSE_TYPE', code: 'EXECUTED_COMPLETE', name: '执行完毕', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'EXECUTION_CLOSE_TYPE', code: 'ADMINISTRATIVE_CLOSED', name: '销案', sortOrder: 40, status: 'ENABLED', builtIn: true },
  { dictType: 'EXECUTION_CLOSE_TYPE', code: 'NON_ENFORCEMENT', name: '不予执行', sortOrder: 50, status: 'ENABLED', builtIn: true },
  { dictType: 'EXECUTION_CLOSE_TYPE', code: 'APPLICATION_REJECTED', name: '驳回申请', sortOrder: 60, status: 'ENABLED', builtIn: true },

  { dictType: 'TERMINATION_REASON', code: 'SETTLEMENT_WITHDRAWAL', name: '因执行和解撤回', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'TERMINATION_REASON', code: 'APPLICANT_WITHDRAWAL', name: '申请人主动撤回', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'TERMINATION_REASON', code: 'LEGAL_BASIS_REVOKED', name: '据以执行文书被撤销', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'TERMINATION_REASON', code: 'DEBTOR_DEAD_NO_ESTATE', name: '被执行人死亡且无遗产无义务承担人', sortOrder: 40, status: 'ENABLED', builtIn: true },
  { dictType: 'TERMINATION_REASON', code: 'OTHER_STATUTORY_REASON', name: '其他法定原因', sortOrder: 50, status: 'ENABLED', builtIn: true },

  { dictType: 'SUBJECT_BASE_CATEGORY', code: 'CREDITOR_SIDE', name: '债权人侧', description: '主体归属：债权主张方', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_BASE_CATEGORY', code: 'DEBTOR_SIDE', name: '债务人侧', description: '主体归属：债务承担方', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_BASE_CATEGORY', code: 'RELATED_PARTY', name: '关联人', description: '主体归属：关联主体', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_BASE_CATEGORY', code: 'OTHER_PARTICIPANT', name: '其他参与人', description: '主体归属：其他参与角色', sortOrder: 40, status: 'ENABLED', builtIn: true },

  { dictType: 'MAIN_PROCEDURE_TYPE', code: 'EXECUTION', name: '执行程序', description: '执行主链路', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_PROCEDURE_TYPE', code: 'LITIGATION', name: '诉讼程序', description: '诉讼主链路', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_PROCEDURE_TYPE', code: 'ARBITRATION_NON_LIT', name: '仲裁/非诉程序', description: '仲裁与非诉主链路', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'MAIN_PROCEDURE_TYPE', code: 'EXECUTION_DERIVED', name: '执行衍生程序', description: '异议、复议、参与分配等衍生链路', sortOrder: 40, status: 'ENABLED', builtIn: true },

  { dictType: 'SUB_PROCEDURE_TYPE', code: 'EXECUTION_MAIN', name: '执行主程序', mappingCode: 'EXECUTION', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'SUB_PROCEDURE_TYPE', code: 'LITIGATION_MAIN', name: '诉讼程序', mappingCode: 'LITIGATION', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'SUB_PROCEDURE_TYPE', code: 'ARBITRATION_NON_LIT_MAIN', name: '仲裁/非诉程序', mappingCode: 'ARBITRATION_NON_LIT', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'SUB_PROCEDURE_TYPE', code: 'EXECUTION_DERIVED_MAIN', name: '执行衍生程序', mappingCode: 'EXECUTION_DERIVED', sortOrder: 40, status: 'ENABLED', builtIn: true },

  { dictType: 'CASE_PROCEDURE_ROLE', code: 'APPLICANT_EXECUTION', name: '申请执行人', mappingCode: 'EXECUTION_MAIN', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'PERSON_SUBJECT_TO_EXECUTION', name: '被执行人', mappingCode: 'EXECUTION_MAIN', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'ASSIST_EXECUTION_OBLIGOR', name: '协助执行义务人', mappingCode: 'EXECUTION_MAIN', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'OUTSIDER', name: '案外人', mappingCode: 'EXECUTION_MAIN', sortOrder: 40, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'INTERESTED_PARTY', name: '利害关系人', mappingCode: 'EXECUTION_MAIN', sortOrder: 50, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'THIRD_PARTY', name: '第三人', mappingCode: 'EXECUTION_MAIN', sortOrder: 60, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'PLAINTIFF', name: '原告', mappingCode: 'LITIGATION_MAIN', sortOrder: 110, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'DEFENDANT', name: '被告', mappingCode: 'LITIGATION_MAIN', sortOrder: 120, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'ARBITRATION_APPLICANT', name: '仲裁申请人', mappingCode: 'ARBITRATION_NON_LIT_MAIN', sortOrder: 210, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'ARBITRATION_RESPONDENT', name: '仲裁被申请人', mappingCode: 'ARBITRATION_NON_LIT_MAIN', sortOrder: 220, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'EXECUTION_OBJECTION_APPLICANT', name: '执行异议申请人', mappingCode: 'EXECUTION_DERIVED_MAIN', sortOrder: 310, status: 'ENABLED', builtIn: true },
  { dictType: 'CASE_PROCEDURE_ROLE', code: 'REVIEW_APPLICANT', name: '复议申请人', mappingCode: 'EXECUTION_DERIVED_MAIN', sortOrder: 320, status: 'ENABLED', builtIn: true },

  { dictType: 'SUBJECT_RELATION_TAG', code: 'SPOUSE', name: '配偶', description: '自然人关系标签', mappingCode: 'NATURAL_PERSON', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_RELATION_TAG', code: 'PARENT', name: '父母', description: '自然人关系标签', mappingCode: 'NATURAL_PERSON', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_RELATION_TAG', code: 'CHILD', name: '子女', description: '自然人关系标签', mappingCode: 'NATURAL_PERSON', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_RELATION_TAG', code: 'SHAREHOLDER', name: '股东', description: '组织关系标签', mappingCode: 'LEGAL_PERSON,UNINCORPORATED_ORG', sortOrder: 110, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_RELATION_TAG', code: 'CONTROLLING_SHAREHOLDER', name: '控股股东', description: '组织关系标签', mappingCode: 'LEGAL_PERSON,UNINCORPORATED_ORG', sortOrder: 120, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_RELATION_TAG', code: 'ACTUAL_CONTROLLER', name: '实际控制人', description: '组织关系标签', mappingCode: 'LEGAL_PERSON,UNINCORPORATED_ORG', sortOrder: 130, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_RELATION_TAG', code: 'LEGAL_REPRESENTATIVE', name: '法定代表人', description: '组织关系标签', mappingCode: 'LEGAL_PERSON,UNINCORPORATED_ORG', sortOrder: 140, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_RELATION_TAG', code: 'AFFILIATED_ENTERPRISE', name: '关联企业', description: '组织关系标签', mappingCode: 'LEGAL_PERSON,UNINCORPORATED_ORG', sortOrder: 150, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_RELATION_TAG', code: 'NOMINAL_HOLDER', name: '名义持有人', description: '执行穿透标签', mappingCode: 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', sortOrder: 210, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_RELATION_TAG', code: 'BENEFICIAL_OWNER', name: '实际受益人', description: '执行穿透标签', mappingCode: 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', sortOrder: 220, status: 'ENABLED', builtIn: true },
  { dictType: 'SUBJECT_RELATION_TAG', code: 'LIQUIDATION_OBLIGOR', name: '清算义务人', description: '执行穿透标签', mappingCode: 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', sortOrder: 230, status: 'ENABLED', builtIn: true },

  { dictType: 'TASK_TYPE', code: 'INVESTIGATION', name: '调查任务', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'TASK_TYPE', code: 'MATERIAL', name: '材料任务', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'TASK_TYPE', code: 'COMMUNICATION', name: '沟通任务', sortOrder: 30, status: 'ENABLED', builtIn: true },

  { dictType: 'TASK_OWNER_ROLE', code: 'RESPONSIBLE_LAWYER', name: '主办律师', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { dictType: 'TASK_OWNER_ROLE', code: 'ASSISTANT_LAWYER', name: '协办律师', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { dictType: 'TASK_OWNER_ROLE', code: 'PARALEGAL', name: '法务助理', sortOrder: 30, status: 'ENABLED', builtIn: true },
]

// ═══════════════════════════════════════════
// 字典面板视图状态
// ═══════════════════════════════════════════

/** 当前激活的字典面板 tab */
export type DictPanelTab = 'STAGE' | 'CASE_STATUS' | 'MATTER' | 'PROPERTY' | 'CLUE' | 'IDENTITY_ROLE'

export const DICT_PANEL_TABS: Array<{ key: DictPanelTab; label: string; icon: string; description: string }> = [
  { key: 'STAGE', label: '阶段字典', icon: '🎯', description: '案件推进阶段的统一定义' },
  { key: 'CASE_STATUS', label: '案件状态', icon: '🧭', description: '主状态、介入阶段及执行结果状态字典' },
  { key: 'MATTER', label: '事项字典', icon: '📋', description: '专项事务的分类与组合规则' },
  { key: 'PROPERTY', label: '财产字典', icon: '🏛️', description: '资产两级分类框架' },
  { key: 'CLUE', label: '线索字典', icon: '🔍', description: '调查线索的统一分类语言' },
  { key: 'IDENTITY_ROLE', label: '身份与角色', icon: '👥', description: '主体归属、实体类型、程序角色与关系标签' },
]

// ═══════════════════════════════════════════
// 阶段门控字典（第五核心字典）
// ═══════════════════════════════════════════

/** 门控检查类型 — 定义"检查什么" */
export type GateCheckType =
  | 'TASK_COMPLETED'        // 指定任务模板须完成
  | 'MATERIAL_UPLOADED'     // 指定类型材料须上传
  | 'FIELD_FILLED'          // 指定业务字段须填写
  | 'DOCUMENT_FINALIZED'    // 指定文书须定稿
  | 'APPROVAL_PASSED'       // 指定审批须通过
  | 'SUBJECT_VERIFIED'      // 主体信息须核验完毕
  | 'CLUE_MIN_COUNT'        // 线索数量须达标
  | 'PROPERTY_RECORDED'     // 财产须已录入
  | 'AMOUNT_THRESHOLD'      // 金额须达到阈值
  | 'CUSTOM_EXPRESSION'     // 自定义条件表达式

export const GATE_CHECK_TYPE_LABELS: Record<GateCheckType, string> = {
  TASK_COMPLETED:      '任务完成',
  MATERIAL_UPLOADED:   '材料上传',
  FIELD_FILLED:        '字段填写',
  DOCUMENT_FINALIZED:  '文书定稿',
  APPROVAL_PASSED:     '审批通过',
  SUBJECT_VERIFIED:    '主体核验',
  CLUE_MIN_COUNT:      '线索数量',
  PROPERTY_RECORDED:   '财产录入',
  AMOUNT_THRESHOLD:    '金额阈值',
  CUSTOM_EXPRESSION:   '自定义条件',
}

/** 门控级别 */
export type GateLevel = 'HARD' | 'SOFT'

export const GATE_LEVEL_LABELS: Record<GateLevel, string> = {
  HARD: '硬门控',
  SOFT: '软门控',
}

export const GATE_LEVEL_META: Record<GateLevel, { label: string; color: string; icon: string; hint: string }> = {
  HARD: { label: '硬门控', color: '#dc2626', icon: '🔴', hint: '必须满足，否则阻断阶段推进' },
  SOFT: { label: '软门控', color: '#f59e0b', icon: '🟡', hint: '建议满足，不满足时提醒但不阻断' },
}

/** 阶段门控字典项 */
export interface StageGateDictItem {
  id: string
  code: string                      // 唯一 code
  name: string                      // 检查项名称
  description: string               // 业务说明
  fromStageCode: string             // 源阶段 code（引用阶段字典）
  toStageCode: string               // 目标阶段 code（引用阶段字典）
  checkType: GateCheckType          // 检查什么
  gateLevel: GateLevel              // 硬门控 / 软门控
  /** 检查目标引用 — 根据 checkType 语义不同 */
  checkTarget: string
  sortOrder: number
  status: DictItemStatus
  builtIn: boolean
  createdAt: string
  updatedAt: string
}

/** 阶段门控默认内置数据 — 新主状态体系 */
export const DEFAULT_STAGE_GATE_ITEMS: Omit<StageGateDictItem, 'id' | 'createdAt' | 'updatedAt'>[] = [
  { code: 'GATE_PRE_NOT_STARTED_TO_ONGOING', name: '前置程序已启动', description: '需完成前置程序路径确认', fromStageCode: 'PRE_PROCEDURE_NOT_STARTED', toStageCode: 'PRE_PROCEDURE_ONGOING', checkType: 'TASK_COMPLETED', gateLevel: 'HARD', checkTarget: 'PRE_PROCEDURE_PATH_DECISION', sortOrder: 10, status: 'ENABLED', builtIn: true },
  { code: 'GATE_PRE_ONGOING_TO_PRE_EXEC', name: '进入执前准备条件满足', description: '需完成前置程序核心文书与主体核验', fromStageCode: 'PRE_PROCEDURE_ONGOING', toStageCode: 'PRE_EXECUTION', checkType: 'TASK_COMPLETED', gateLevel: 'HARD', checkTarget: 'PRE_PROCEDURE_CORE_DOCS', sortOrder: 20, status: 'ENABLED', builtIn: true },
  { code: 'GATE_PRE_EXEC_TO_EXEC_APP', name: '执行立案材料齐备', description: '进入执行立案前需准备立案材料', fromStageCode: 'PRE_EXECUTION', toStageCode: 'EXECUTION_APPLICATION', checkType: 'TASK_COMPLETED', gateLevel: 'HARD', checkTarget: 'EXECUTION_APPLICATION_PREP', sortOrder: 30, status: 'ENABLED', builtIn: true },
  { code: 'GATE_EXEC_APP_TO_FIRST_ENF', name: '立案受理回执已确认', description: '首次执行需已收到受理回执', fromStageCode: 'EXECUTION_APPLICATION', toStageCode: 'FIRST_ENFORCEMENT', checkType: 'MATERIAL_UPLOADED', gateLevel: 'HARD', checkTarget: 'ENFORCEMENT_ACCEPTANCE_RECEIPT', sortOrder: 40, status: 'ENABLED', builtIn: true },
  { code: 'GATE_FIRST_ENF_TO_POST_TERM_MGMT', name: '终本材料已归档', description: '进入终本续管需完成终本裁定归档', fromStageCode: 'FIRST_ENFORCEMENT', toStageCode: 'POST_TERMINATION_THIS_TIME_MANAGING', checkType: 'MATERIAL_UPLOADED', gateLevel: 'HARD', checkTarget: 'TERMINATION_RULING', sortOrder: 50, status: 'ENABLED', builtIn: true },
  { code: 'GATE_POST_TERM_MGMT_TO_RESTORED', name: '恢复执行触发条件满足', description: '需具备新增可执行线索并完成评估', fromStageCode: 'POST_TERMINATION_THIS_TIME_MANAGING', toStageCode: 'RESTORED_ENFORCEMENT', checkType: 'CLUE_MIN_COUNT', gateLevel: 'HARD', checkTarget: '1', sortOrder: 60, status: 'ENABLED', builtIn: true },
  { code: 'GATE_RESTORED_TO_POST_TERMINATED', name: '恢复执行阶段结案材料齐备', description: '执行终结前应完成结案材料归档', fromStageCode: 'RESTORED_ENFORCEMENT', toStageCode: 'POST_TERMINATED_EXECUTION', checkType: 'TASK_COMPLETED', gateLevel: 'SOFT', checkTarget: 'RESTORED_ENFORCEMENT_CLOSURE', sortOrder: 70, status: 'ENABLED', builtIn: true },
]

// ─── 门控检查结果（供作战中心使用）───

/** 单条门控检查结果 */
export interface StageGateCheckItem {
  gateCode: string
  gateName: string
  gateLevel: GateLevel
  checkType: GateCheckType
  passed: boolean
  currentValue?: string
  expectedValue?: string
  hint?: string
}

/** 整体门控检查结果 */
export interface StageGateCheckResult {
  fromStageCode: string
  toStageCode: string
  totalGates: number
  passedCount: number
  hardGates: number
  hardPassed: number
  softGates: number
  softPassed: number
  canAdvance: boolean
  items: StageGateCheckItem[]
}
