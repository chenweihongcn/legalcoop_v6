/**
 * 任务流 / 审批流 — 统一类型定义
 * Workflow Engine: 执行链 + 决策链，把案件推进从口头协作升级为系统驱动。
 *
 * 核心理念:
 *   任务流 = 执行链（可分派·可流转·可退回·可审计）
 *   审批流 = 决策链（关键动作的正式授权判断链）
 *   审批通过 → 自动推送后续任务 → 闭环
 */

// ═══════════════════════════════════════════
// 一、任务流状态机
// ═══════════════════════════════════════════

/** 任务状态 — 9态状态机 */
export type TaskFlowStatus =
  | 'PENDING_ACCEPT'      // 待接收
  | 'IN_PROGRESS'         // 进行中
  | 'PENDING_SUBMIT'      // 待提交（已有结果，尚未正式提交）
  | 'PENDING_REVIEW'      // 待审核（提交后等人确认）
  | 'RETURNED'            // 已退回（审核方退回）
  | 'PENDING_CORRECTION'  // 待补正（退回后需补正重提）
  | 'COMPLETED'           // 已完成
  | 'CLOSED'              // 已关闭（上游决策变化导致关闭）
  | 'CANCELLED'           // 已取消

export const TASK_FLOW_STATUS_META: Record<TaskFlowStatus, {
  label: string; color: string; icon: string; terminal: boolean
}> = {
  PENDING_ACCEPT:     { label: '待接收',   color: '#f59e0b', icon: '📩', terminal: false },
  IN_PROGRESS:        { label: '进行中',   color: '#2563eb', icon: '🔄', terminal: false },
  PENDING_SUBMIT:     { label: '待提交',   color: '#0ea5e9', icon: '📤', terminal: false },
  PENDING_REVIEW:     { label: '待审核',   color: '#7c3aed', icon: '👁️', terminal: false },
  RETURNED:           { label: '已退回',   color: '#dc2626', icon: '↩️', terminal: false },
  PENDING_CORRECTION: { label: '待补正',   color: '#ea580c', icon: '✏️', terminal: false },
  COMPLETED:          { label: '已完成',   color: '#16a34a', icon: '✅', terminal: true },
  CLOSED:             { label: '已关闭',   color: '#6b7280', icon: '🔒', terminal: true },
  CANCELLED:          { label: '已取消',   color: '#9ca3af', icon: '🚫', terminal: true },
}

/** 任务状态合法流转矩阵 */
export const TASK_TRANSITIONS: Record<TaskFlowStatus, TaskFlowStatus[]> = {
  PENDING_ACCEPT:     ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS:        ['PENDING_SUBMIT', 'COMPLETED', 'CANCELLED'],
  PENDING_SUBMIT:     ['PENDING_REVIEW', 'IN_PROGRESS'],
  PENDING_REVIEW:     ['COMPLETED', 'RETURNED'],
  RETURNED:           ['PENDING_CORRECTION', 'CANCELLED'],
  PENDING_CORRECTION: ['PENDING_SUBMIT', 'CANCELLED'],
  COMPLETED:          [],
  CLOSED:             [],
  CANCELLED:          [],
}

// ═══════════════════════════════════════════
// 二、审批流状态机
// ═══════════════════════════════════════════

/** 审批状态 — 8态状态机 */
export type ApprovalFlowStatus =
  | 'DRAFT'                   // 待发起（草稿）
  | 'PENDING_APPROVAL'        // 待审批
  | 'APPROVED'                // 审批通过
  | 'REJECTED'                // 审批驳回（原则上不同意）
  | 'RETURNED_CORRECTION'     // 退回补正（方向可以，内容不完整）
  | 'RESUBMITTED'             // 补正后重提
  | 'EXPIRED'                 // 已失效（案件情况变化）
  | 'WITHDRAWN'               // 已撤回（发起人主动撤回）

export const APPROVAL_FLOW_STATUS_META: Record<ApprovalFlowStatus, {
  label: string; color: string; icon: string; terminal: boolean
}> = {
  DRAFT:                 { label: '待发起', color: '#94a3b8', icon: '📝', terminal: false },
  PENDING_APPROVAL:      { label: '待审批', color: '#f59e0b', icon: '⏳', terminal: false },
  APPROVED:              { label: '已通过', color: '#16a34a', icon: '✅', terminal: true },
  REJECTED:              { label: '已驳回', color: '#dc2626', icon: '❌', terminal: true },
  RETURNED_CORRECTION:   { label: '退回补正', color: '#ea580c', icon: '↩️', terminal: false },
  RESUBMITTED:           { label: '补正重提', color: '#7c3aed', icon: '🔄', terminal: false },
  EXPIRED:               { label: '已失效', color: '#6b7280', icon: '⏰', terminal: true },
  WITHDRAWN:             { label: '已撤回', color: '#9ca3af', icon: '🔙', terminal: true },
}

/** 审批状态合法流转矩阵 */
export const APPROVAL_TRANSITIONS: Record<ApprovalFlowStatus, ApprovalFlowStatus[]> = {
  DRAFT:                 ['PENDING_APPROVAL', 'WITHDRAWN'],
  PENDING_APPROVAL:      ['APPROVED', 'REJECTED', 'RETURNED_CORRECTION', 'EXPIRED'],
  APPROVED:              [],
  REJECTED:              [],
  RETURNED_CORRECTION:   ['RESUBMITTED', 'WITHDRAWN', 'EXPIRED'],
  RESUBMITTED:           ['PENDING_APPROVAL'],
  EXPIRED:               [],
  WITHDRAWN:             [],
}

// ═══════════════════════════════════════════
// 三、任务来源与类型
// ═══════════════════════════════════════════

/** 任务来源 */
export type TaskSource =
  | 'SYSTEM_AUTO'          // 系统规则自动生成
  | 'SUPERVISOR_ASSIGN'    // 上层角色分派
  | 'USER_INITIATED'       // 用户自行发起
  | 'APPROVAL_FOLLOW_UP'   // 审批通过后自动推送

export const TASK_SOURCE_LABELS: Record<TaskSource, string> = {
  SYSTEM_AUTO: '系统自动',
  SUPERVISOR_ASSIGN: '上层分派',
  USER_INITIATED: '自行发起',
  APPROVAL_FOLLOW_UP: '审批后推送',
}

/** 任务类型 */
export type TaskType =
  | 'MATERIAL_SUPPLEMENT'    // 补充材料
  | 'DOCUMENT_PREPARE'       // 文书准备
  | 'CLUE_VERIFY'            // 线索核验
  | 'ASSET_RECORD'           // 财产录入
  | 'INVESTIGATION_PREP'     // 调查令准备
  | 'EVIDENCE_SUBMIT'        // 证据提交
  | 'SUBJECT_COMPLETE'       // 完善主体信息
  | 'REPORT_SUBMIT'          // 专项报告提交
  | 'COURT_FOLLOW_UP'        // 法院跟进
  | 'CORRECTION_HANDLE'      // 补正处理
  | 'INTEREST_SUPPLEMENT'    // 利息结构补录
  | 'SUBSIDIARY_ITEM'        // 附属事项
  | 'FILING_APPLICATION'     // 立案申请
  | 'ENFORCEMENT_TRACK'      // 执行跟踪
  | 'DISPOSAL_FOLLOW'        // 处置跟进
  | 'AUDIT_ARCHIVE'          // 归档审计
  | 'CASE_EXECUTION'         // 案件执行（通用）
  | 'STAGE_ADVANCE'          // 阶段推进
  | 'OTHER'                  // 其他

export const TASK_TYPE_META: Record<TaskType, {
  label: string; icon: string; category: 'material' | 'submit' | 'execution' | 'investigation' | 'follow_up' | 'archive' | 'other'
}> = {
  MATERIAL_SUPPLEMENT:  { label: '补充材料',     icon: '📎', category: 'material' },
  DOCUMENT_PREPARE:     { label: '文书准备',     icon: '📄', category: 'submit' },
  CLUE_VERIFY:          { label: '线索核验',     icon: '🔍', category: 'investigation' },
  ASSET_RECORD:         { label: '财产录入',     icon: '💰', category: 'material' },
  INVESTIGATION_PREP:   { label: '调查令准备',   icon: '🔎', category: 'investigation' },
  EVIDENCE_SUBMIT:      { label: '证据提交',     icon: '📋', category: 'submit' },
  SUBJECT_COMPLETE:     { label: '完善主体信息', icon: '👤', category: 'material' },
  REPORT_SUBMIT:        { label: '专项报告',     icon: '📊', category: 'submit' },
  COURT_FOLLOW_UP:      { label: '法院跟进',     icon: '🏛️', category: 'follow_up' },
  CORRECTION_HANDLE:    { label: '补正处理',     icon: '✏️', category: 'execution' },
  INTEREST_SUPPLEMENT:  { label: '利息结构补录', icon: '📈', category: 'material' },
  SUBSIDIARY_ITEM:      { label: '附属事项',     icon: '📌', category: 'execution' },
  FILING_APPLICATION:   { label: '立案申请',     icon: '📂', category: 'submit' },
  ENFORCEMENT_TRACK:    { label: '执行跟踪',     icon: '🔨', category: 'follow_up' },
  DISPOSAL_FOLLOW:      { label: '处置跟进',     icon: '⚡', category: 'follow_up' },
  AUDIT_ARCHIVE:        { label: '归档审计',     icon: '🗄️', category: 'archive' },
  CASE_EXECUTION:       { label: '案件执行',     icon: '⚙️', category: 'execution' },
  STAGE_ADVANCE:        { label: '阶段推进',     icon: '🚀', category: 'execution' },
  OTHER:                { label: '其他',         icon: '📋', category: 'other' },
}

// ═══════════════════════════════════════════
// 四、审批动作类型
// ═══════════════════════════════════════════

/** 审批动作类型 — 只有真正需要授权的关键动作才进入审批流 */
export type ApprovalActionType =
  | 'LITIGATION_APPLY'         // 申请诉讼
  | 'RESUME_EXECUTION'         // 恢复执行
  | 'STAGE_TRANSITION'         // 阶段流转
  | 'CONVERT_FULL_PROCESS'     // 转全流程
  | 'ITEM_COMPLETION'          // 专项办结确认
  | 'SUBJECT_ADDITION'         // 追加关联主体
  | 'START_AUCTION'            // 启动拍卖
  | 'EXTERNAL_INVESTIGATION'   // 启动外协调查
  | 'DOCUMENT_FINALIZE'        // 关键文书定稿
  | 'ROLE_MAJOR_CHANGE'        // 角色重大调整
  | 'HIGH_RISK_ACTION'         // 高风险动作
  | 'SETTLEMENT_CONFIRM'       // 结算确认

export const APPROVAL_ACTION_META: Record<ApprovalActionType, {
  label: string; icon: string; riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  description: string
  /** 哪些组织角色可以发起 */
  allowedInitiators: string[]
  /** 默认审批人角色 */
  defaultApproverRole: string
  /** 通过后自动推送的任务类型（可选） */
  followUpTaskType?: TaskType
}> = {
  LITIGATION_APPLY: {
    label: '申请诉讼', icon: '⚖️', riskLevel: 'HIGH',
    description: '发起诉讼申请，通过后推送给诉讼律师承接',
    allowedInitiators: ['LEAD_LAWYER', 'ASSOCIATE_LAWYER', 'TEAM_LEAD'],
    defaultApproverRole: 'TEAM_LEAD',
    followUpTaskType: 'FILING_APPLICATION',
  },
  RESUME_EXECUTION: {
    label: '恢复执行', icon: '🔄', riskLevel: 'HIGH',
    description: '申请恢复已终本案件的执行程序',
    allowedInitiators: ['LEAD_LAWYER', 'ASSOCIATE_LAWYER'],
    defaultApproverRole: 'TEAM_LEAD',
    followUpTaskType: 'ENFORCEMENT_TRACK',
  },
  STAGE_TRANSITION: {
    label: '阶段流转', icon: '🚀', riskLevel: 'MEDIUM',
    description: '案件从当前阶段流转到下一阶段',
    allowedInitiators: ['LEAD_LAWYER', 'TEAM_LEAD', 'TEAM_ADMIN'],
    defaultApproverRole: 'TEAM_LEAD',
    followUpTaskType: 'STAGE_ADVANCE',
  },
  CONVERT_FULL_PROCESS: {
    label: '转全流程', icon: '🔀', riskLevel: 'HIGH',
    description: '单一事项案件升级为全流程案件',
    allowedInitiators: ['LEAD_LAWYER', 'TEAM_LEAD'],
    defaultApproverRole: 'TEAM_LEAD',
  },
  ITEM_COMPLETION: {
    label: '专项办结', icon: '🏁', riskLevel: 'MEDIUM',
    description: '确认专项事项正式办结完成',
    allowedInitiators: ['LEAD_LAWYER', 'ASSOCIATE_LAWYER'],
    defaultApproverRole: 'TEAM_LEAD',
    followUpTaskType: 'AUDIT_ARCHIVE',
  },
  SUBJECT_ADDITION: {
    label: '追加主体', icon: '👥', riskLevel: 'MEDIUM',
    description: '追加案件关联主体（被执行人/担保人等）',
    allowedInitiators: ['LEAD_LAWYER', 'ASSOCIATE_LAWYER'],
    defaultApproverRole: 'TEAM_LEAD',
    followUpTaskType: 'SUBJECT_COMPLETE',
  },
  START_AUCTION: {
    label: '启动拍卖', icon: '🔨', riskLevel: 'CRITICAL',
    description: '启动财产拍卖程序，涉及重大资源消耗',
    allowedInitiators: ['LEAD_LAWYER', 'TEAM_LEAD'],
    defaultApproverRole: 'OWNER',
    followUpTaskType: 'DISPOSAL_FOLLOW',
  },
  EXTERNAL_INVESTIGATION: {
    label: '外协调查', icon: '🔎', riskLevel: 'HIGH',
    description: '启动外部协助调查，涉及成本开销',
    allowedInitiators: ['LEAD_LAWYER', 'TEAM_LEAD'],
    defaultApproverRole: 'TEAM_LEAD',
    followUpTaskType: 'INVESTIGATION_PREP',
  },
  DOCUMENT_FINALIZE: {
    label: '文书定稿', icon: '📜', riskLevel: 'MEDIUM',
    description: '关键文书最终定稿确认',
    allowedInitiators: ['LEAD_LAWYER', 'ASSOCIATE_LAWYER', 'LITIGATION_LAWYER'],
    defaultApproverRole: 'TEAM_LEAD',
  },
  ROLE_MAJOR_CHANGE: {
    label: '角色调整', icon: '🔑', riskLevel: 'HIGH',
    description: '案件团队中的重大角色变更',
    allowedInitiators: ['TEAM_LEAD', 'TEAM_ADMIN'],
    defaultApproverRole: 'OWNER',
  },
  HIGH_RISK_ACTION: {
    label: '高风险动作', icon: '⚠️', riskLevel: 'CRITICAL',
    description: '涉及高风险的业务动作，需要上级审批',
    allowedInitiators: ['LEAD_LAWYER', 'TEAM_LEAD'],
    defaultApproverRole: 'OWNER',
  },
  SETTLEMENT_CONFIRM: {
    label: '结算确认', icon: '💲', riskLevel: 'HIGH',
    description: '案件费用结算的最终确认',
    allowedInitiators: ['LEAD_LAWYER', 'FINANCE_OFFICER'],
    defaultApproverRole: 'TEAM_LEAD',
  },
}

// ═══════════════════════════════════════════
// 五、任务优先级
// ═══════════════════════════════════════════

export type TaskPriority = 'URGENT' | 'HIGH' | 'NORMAL' | 'LOW'

export const TASK_PRIORITY_META: Record<TaskPriority, {
  label: string; color: string; weight: number
}> = {
  URGENT: { label: '紧急', color: '#dc2626', weight: 100 },
  HIGH:   { label: '高',   color: '#f59e0b', weight: 75 },
  NORMAL: { label: '中',   color: '#2563eb', weight: 50 },
  LOW:    { label: '低',   color: '#6b7280', weight: 25 },
}

// ═══════════════════════════════════════════
// 六、任务模板 — 阶段 × 任务映射
// ═══════════════════════════════════════════

export interface TaskTemplate {
  code: string
  taskType: TaskType
  title: string
  description: string
  defaultPriority: TaskPriority
  defaultAssigneeRole: string
  needsReview: boolean
  estimatedDays: number
}

// ═══════════════════════════════════════════
// 七、工作流实体 — 任务项
// ═══════════════════════════════════════════

/** 完整任务项 */
export interface WorkflowTask {
  taskId: string
  caseId: string
  caseNo?: string
  caseName?: string
  /** 任务标题 */
  title: string
  /** 任务描述 */
  description?: string
  /** 任务类型 */
  taskType: TaskType
  /** 当前状态 */
  status: TaskFlowStatus
  /** 优先级 */
  priority: TaskPriority
  /** 任务来源 */
  source: TaskSource
  /** 关联的案件阶段 */
  stageCode?: string
  /** 关联的事项代码（单一事项案件） */
  matterCode?: string
  /** 交付物描述 */
  deliverable?: string
  /** 如果没做完会卡住什么 */
  blocksWhat?: string

  // ── 责任人 ──
  /** 发起人 */
  initiatorId: string
  initiatorName?: string
  /** 当前责任人 */
  assigneeId: string
  assigneeName?: string
  /** 审核人（需要审核时） */
  reviewerId?: string
  reviewerName?: string

  // ── 时间线 ──
  createdAt: string
  assignedAt?: string
  acceptedAt?: string
  startedAt?: string
  submittedAt?: string
  reviewedAt?: string
  completedAt?: string
  closedAt?: string
  dueAt?: string

  // ── 退回/补正 ──
  returnReason?: string
  returnCount: number
  correctionNote?: string

  // ── 关联 ──
  /** 来源审批ID（审批通过后推送的任务） */
  sourceApprovalId?: string
  /** 后续审批ID（任务完成后触发的审批） */
  followUpApprovalId?: string
  /** 模板代码 */
  templateCode?: string
  /** 备注 */
  note?: string
  resultSummary?: string
}

// ═══════════════════════════════════════════
// 八、工作流实体 — 审批项
// ═══════════════════════════════════════════

/** 完整审批项 */
export interface WorkflowApproval {
  approvalId: string
  caseId: string
  caseNo?: string
  caseName?: string
  /** 审批动作类型 */
  actionType: ApprovalActionType
  /** 审批标题 */
  title: string
  /** 当前状态 */
  status: ApprovalFlowStatus
  /** 风险等级 */
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  /** 申请说明 */
  reason?: string

  // ── 角色 ──
  /** 发起人 */
  submitterId: string
  submitterName?: string
  /** 审批人 */
  approverId?: string
  approverName?: string

  // ── 决策 ──
  approveComment?: string
  rejectReason?: string
  returnComment?: string
  correctionNote?: string

  // ── 时间线 ──
  createdAt: string
  submittedAt?: string
  approvedAt?: string
  rejectedAt?: string
  returnedAt?: string
  resubmittedAt?: string
  expiredAt?: string
  withdrawnAt?: string

  // ── 后续衔接 ──
  /** 通过后自动推送的任务 */
  followUpTasks?: Array<{
    taskType: TaskType
    title: string
    assigneeRole: string
  }>
  /** 关联的任务ID */
  relatedTaskId?: string

  /** 补正次数 */
  correctionCount: number
}

// ═══════════════════════════════════════════
// 九、审计日志
// ═══════════════════════════════════════════

export type WorkflowAuditAction =
  | 'TASK_CREATED' | 'TASK_ASSIGNED' | 'TASK_ACCEPTED' | 'TASK_STARTED'
  | 'TASK_SUBMITTED' | 'TASK_REVIEWED' | 'TASK_RETURNED' | 'TASK_CORRECTED'
  | 'TASK_COMPLETED' | 'TASK_CLOSED' | 'TASK_CANCELLED' | 'TASK_REASSIGNED'
  | 'APPROVAL_CREATED' | 'APPROVAL_SUBMITTED' | 'APPROVAL_APPROVED'
  | 'APPROVAL_REJECTED' | 'APPROVAL_RETURNED' | 'APPROVAL_RESUBMITTED'
  | 'APPROVAL_EXPIRED' | 'APPROVAL_WITHDRAWN'

export const WORKFLOW_AUDIT_LABELS: Record<WorkflowAuditAction, string> = {
  TASK_CREATED: '任务创建', TASK_ASSIGNED: '任务分派', TASK_ACCEPTED: '任务接收',
  TASK_STARTED: '任务开始', TASK_SUBMITTED: '任务提交', TASK_REVIEWED: '任务审核',
  TASK_RETURNED: '任务退回', TASK_CORRECTED: '任务补正', TASK_COMPLETED: '任务完成',
  TASK_CLOSED: '任务关闭', TASK_CANCELLED: '任务取消', TASK_REASSIGNED: '任务重派',
  APPROVAL_CREATED: '审批创建', APPROVAL_SUBMITTED: '审批提交', APPROVAL_APPROVED: '审批通过',
  APPROVAL_REJECTED: '审批驳回', APPROVAL_RETURNED: '审批退回', APPROVAL_RESUBMITTED: '审批重提',
  APPROVAL_EXPIRED: '审批失效', APPROVAL_WITHDRAWN: '审批撤回',
}

export interface WorkflowAuditEntry {
  id: string
  /** 任务ID或审批ID */
  targetId: string
  targetType: 'TASK' | 'APPROVAL'
  caseId: string
  action: WorkflowAuditAction
  operatorId: string
  operatorName?: string
  detail?: string
  /** 状态变化：from → to */
  fromStatus?: string
  toStatus?: string
  createdAt: string
}

// ═══════════════════════════════════════════
// 十、工作流统计概览
// ═══════════════════════════════════════════

export interface WorkflowOverview {
  /** 任务统计 */
  taskStats: {
    total: number
    pending: number
    inProgress: number
    completed: number
    overdue: number
    returned: number
  }
  /** 审批统计 */
  approvalStats: {
    total: number
    pending: number
    approved: number
    rejected: number
    returned: number
    avgProcessHours: number
  }
  /** 今日动态 */
  todayActivity: {
    tasksCreated: number
    tasksCompleted: number
    approvalsSubmitted: number
    approvalsProcessed: number
  }
}

// ═══════════════════════════════════════════
// 十一、管理面板 Tab 定义
// ═══════════════════════════════════════════

export type WorkflowPanelTab =
  | 'TASK_FLOW'           // 任务流配置
  | 'APPROVAL_FLOW'       // 审批流配置
  | 'TASK_TEMPLATES'      // 任务模板
  | 'FLOW_RULES'          // 流转规则
  | 'EXECUTION_AUDIT'     // 执行审计

export const WORKFLOW_PANEL_TABS: Array<{
  key: WorkflowPanelTab; label: string; icon: string; description: string
}> = [
  { key: 'TASK_FLOW', label: '任务流', icon: '🧩', description: '执行链状态机与流转规则' },
  { key: 'APPROVAL_FLOW', label: '审批流', icon: '✅', description: '决策链状态机与授权规则' },
  { key: 'TASK_TEMPLATES', label: '任务模板', icon: '📋', description: '客观阶段执行任务模板基线' },
  { key: 'FLOW_RULES', label: '流转规则', icon: '⚙️', description: '审批通过→任务推送衔接规则' },
  { key: 'EXECUTION_AUDIT', label: '执行审计', icon: '🛡️', description: '全链路操作追踪与责任链' },
]

/** 风险等级颜色 */
export const RISK_LEVEL_COLORS: Record<string, string> = {
  LOW: '#16a34a',
  MEDIUM: '#f59e0b',
  HIGH: '#ea580c',
  CRITICAL: '#dc2626',
}
