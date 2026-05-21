/** 经验事项来源类型 */
export type ExperienceSourceType = 'SYSTEM' | 'PLAYBOOK' | 'MANUAL' | 'RETROSPECTIVE'

/** 经验事项优先级 */
export type ExperiencePriority = 'HIGH' | 'MEDIUM' | 'LOW'

/** 经验事项状态 */
export type ExperienceStatus = 'ENABLED' | 'DISABLED' | 'CANDIDATE'

/** 经验事项 */
export interface ExperienceItem {
  id: string
  stageCode: string
  caseTypePattern: string
  tagPattern: string[]
  title: string
  description: string
  priority: ExperiencePriority
  sourceType: ExperienceSourceType
  sourceId?: string
  usageCount: number
  successRate: number
  status: ExperienceStatus
  createdBy?: string
  createdAt: string
  updatedAt: string
}

/** 阶段任务进度项 */
export interface StageTaskProgressItem {
  taskCode: string
  taskName: string
  required: boolean
  status: string
  completed: boolean
  source: 'TEMPLATE' | 'TRANSITION_RULE' | 'TEMPLATE_AND_RULE'
  ownerRoleCode?: string
  taskId?: string | null
  ownerUserId?: string | null
  completionNote?: string | null
}

/** 下一阶段模板预览项 */
export interface StageTaskTemplatePreviewItem {
  taskCode: string
  taskName: string
  required: boolean
  taskType: string
  taskCategory: string
  ownerRoleCode: string
  defaultDueDays?: number | null
}

/** 阶段任务进度（stage-guidance API） */
export interface StageTaskProgressResult {
  fromStageCode: string
  toStageCode: string
  totalTasks: number
  totalRequiredTasks: number
  completedRequiredTasks: number
  canAdvance: boolean
  missingRequiredTaskCodes: string[]
  missingRequiredTaskNames: string[]
  blockMode: 'NONE' | 'SOFT' | 'HARD'
  messageTemplate?: string
  requiredFieldRules: Array<Record<string, unknown>>
  items: StageTaskProgressItem[]
  nextStageTemplates: StageTaskTemplatePreviewItem[]
}

/** 阶段主事项规则命中项 */
export interface StageMatterRuleProgressItem {
  ruleCode: string
  ruleName: string
  blockMode: 'NONE' | 'SOFT' | 'HARD'
  requiredMainItemCodes: string[]
  requiredAnyOfMainItemCodes: string[]
  missingMainItemCodes: string[]
  anyOfSatisfied: boolean
  satisfied: boolean
  messageTemplate?: string
}

/** 阶段主事项门控进度 */
export interface StageMatterProgressResult {
  hasRules: boolean
  currentMainItemCodes: string[]
  totalRules: number
  failedRules: number
  canAdvance: boolean
  blockMode: 'NONE' | 'SOFT' | 'HARD'
  messageTemplate?: string
  items: StageMatterRuleProgressItem[]
}

/** P1-C: 协作门禁检查项 */
export interface CollabGateItem {
  ruleId: string
  gateLevel: 'SOFT' | 'HARD'
  category: 'JUDGE' | 'AGENCY' | 'PARTY'
  minCount: number
  currentCount: number
  passed: boolean
  description: string
}

/** P1-C: 协作门禁进度 */
export interface CollabGateProgressResult {
  hasRules: boolean
  items: CollabGateItem[]
  canAdvance: boolean
  softBlocked?: boolean
  failedCount?: number
  hardFailedCount?: number
}

/** P1-C: 期限建议项 */
export interface DeadlineSuggestion {
  id: string
  ruleCode: string
  deadlineName: string
  deadlineDays: number
  deadlineDesc: string
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'
}

/** 阶段推进指导结果（stage-guidance API 返回） */
export interface StageGuidanceResult {
  currentStage: string
  nextStage: string
  taskProgress: StageTaskProgressResult | null
  matterProgress?: StageMatterProgressResult | null
  collabGateProgress?: CollabGateProgressResult | null
  recommendations: ExperienceItem[]
  matterRecalc?: {
    at?: string
    reason?: string
    previousMatterCode?: string
    previousMatterCodes?: string[]
    removedMatterCodes?: string[]
    keptMatterCodes?: string[]
    allowedMatterCodes?: string[]
    previousMainItemCode?: string
    previousMainItemCodes?: string[]
    removedMainItemCodes?: string[]
    keptMainItemCodes?: string[]
    mainItemCode?: string
    caseType?: string
    allowedMainItemCodes?: string[]
    keptSubItemCodes?: string[]
    classificationPreserved?: boolean
  } | null
}

/** 采纳经验事项请求 */
export interface AdoptPayload {
  caseId: string
}

/** 新增经验事项请求 */
export interface CreateExperiencePayload {
  stageCode: string
  caseTypePattern?: string
  title: string
  description?: string
  priority?: ExperiencePriority
}

export const SOURCE_TYPE_LABELS: Record<ExperienceSourceType, string> = {
  SYSTEM: '系统推荐',
  PLAYBOOK: '打法沉淀',
  MANUAL: '人工录入',
  RETROSPECTIVE: '复盘提取',
}

export const PRIORITY_META: Record<ExperiencePriority, { label: string; color: string }> = {
  HIGH: { label: '高', color: '#dc2626' },
  MEDIUM: { label: '中', color: '#f59e0b' },
  LOW: { label: '低', color: '#64748b' },
}

/** 阶段码 -> 中文标签映射 */
export const STAGE_LABELS: Record<string, string> = {
  PRE_PROCEDURE_NOT_STARTED: '前置程序启动前',
  PRE_PROCEDURE_ONGOING: '前置程序进行中',
  PRE_EXECUTION: '申请执行前',
  EXECUTION_APPLICATION: '申请执行中',
  FIRST_ENFORCEMENT: '首次执行中',
  POST_TERMINATION_THIS_TIME_MANAGING: '终本续管中',
  RESTORED_ENFORCEMENT: '恢复执行中',
  POST_TERMINATED_EXECUTION: '终结执行后',
  // runtime aliases
  INTAKE: '前置程序启动前',
  PRE_FILING: '前置程序启动前',
  FILING: '前置程序进行中',
  REVIEW: '前置程序进行中',
  PRE_EXEC_REVIEW: '申请执行前',
  APPLY_EXEC: '申请执行中',
  FIRST_EXEC: '首次执行中',
  IN_EXECUTION: '首次执行中',
  RESUME_EXEC: '恢复执行中',
  RESUMED_EXEC: '恢复执行中',
  CLOSED: '终结执行后',
}
