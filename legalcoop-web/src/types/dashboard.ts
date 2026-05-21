/**
 * 项目首页总览 / 团队总览 — 类型定义
 * Dashboard 类型系统：五层信息架构（规模·结构·运行·风险·结果）
 *
 * 设计原则：展示 + 判断 + 进入
 *   - 图表负责形成整体感
 *   - 清单负责形成动作感
 */

// ═══════════════════════════════════════════
// 信息五层
// ═══════════════════════════════════════════

/** 信息层级 */
export type InfoLayer = 'SCALE' | 'STRUCTURE' | 'OPERATIONS' | 'RISK' | 'RESULTS'

export const INFO_LAYER_META: Record<InfoLayer, { label: string; icon: string; description: string }> = {
  SCALE:      { label: '规模层', icon: '📊', description: '项目总量、标的总额、团队人力' },
  STRUCTURE:  { label: '结构层', icon: '🧩', description: '阶段分布、类型占比、人员负载' },
  OPERATIONS: { label: '运行层', icon: '⚡', description: '任务流转、审批进度、停滞预警' },
  RISK:       { label: '风险层', icon: '🔥', description: '高风险项目、逾期任务、阻塞事项' },
  RESULTS:    { label: '结果层', icon: '💰', description: '回收金额、执行效率、趋势变化' },
}

// ═══════════════════════════════════════════
// 角色视角
// ═══════════════════════════════════════════

/** 角色视角类型 */
export type DashboardRole = 'LEADER' | 'LEAD_LAWYER' | 'LAWYER' | 'ASSISTANT'

export const DASHBOARD_ROLE_META: Record<DashboardRole, { label: string; description: string }> = {
  LEADER:      { label: '负责人视角', description: '团队全局、决策待拍板、人员负载' },
  LEAD_LAWYER: { label: '主办律师视角', description: '我的案件运行健康度、关键节点' },
  LAWYER:      { label: '执行律师视角', description: '今日待办、紧急任务、进度跟踪' },
  ASSISTANT:   { label: '助理视角', description: '分配任务、材料截止、辅助提醒' },
}

// ═══════════════════════════════════════════
// 规模层 — Scale
// ═══════════════════════════════════════════

export interface ScaleMetrics {
  /** 项目总数 */
  totalCases: number
  /** 进行中项目 */
  activeCases: number
  /** 本月新增 */
  monthNewCases: number
  /** 标的总额（分） */
  totalPrincipal: number
  /** 执行总金额（统一口径） */
  totalExecutionAmount?: number
  /** 利息应收总额 */
  interestReceivable: number
  /** 团队成员数 */
  teamMemberCount: number
  /** 人均项目数 */
  avgCasesPerPerson: number
}

// ═══════════════════════════════════════════
// 结构层 — Structure
// ═══════════════════════════════════════════

export interface StageDistribution {
  stageCode: string
  stageLabel: string
  count: number
  percentage: number
}

export interface CaseTypeBreakdown {
  typeCode: string
  typeLabel: string
  count: number
  totalPrincipal: number
  totalExecutionAmount?: number
}

export interface WorkloadItem {
  userId: string
  userName: string
  roleLabel: string
  activeCases: number
  pendingTasks: number
  overdueTasks: number
  /** 负载评估: LIGHT / NORMAL / HEAVY / OVERLOAD */
  loadLevel: 'LIGHT' | 'NORMAL' | 'HEAVY' | 'OVERLOAD'
}

export interface StructureMetrics {
  stageDistribution: StageDistribution[]
  caseTypeBreakdown: CaseTypeBreakdown[]
  workloadBalance: WorkloadItem[]
}

// ═══════════════════════════════════════════
// 运行层 — Operations
// ═══════════════════════════════════════════

export interface OperationsMetrics {
  /** 待处理任务总数 */
  pendingTasks: number
  /** 今日到期任务 */
  todayDueTasks: number
  /** 本周到期任务 */
  weekDueTasks: number
  /** 逾期任务 */
  overdueTasks: number
  /** 待审批数 */
  pendingApprovals: number
  /** 停滞案件数（>N天无动态） */
  stalledCases: number
  /** 平均任务处理时长（小时） */
  avgTaskHours: number
  /** 平均审批处理时长（小时） */
  avgApprovalHours: number
}

// ═══════════════════════════════════════════
// 风险层 — Risk
// ═══════════════════════════════════════════

export type AlertLevel = 'CRITICAL' | 'WARNING' | 'INFO'

export interface RiskAlert {
  id: string
  level: AlertLevel
  category: 'OVERDUE_TASK' | 'HIGH_RISK_CASE' | 'STALLED_CASE' | 'DEADLINE_NEAR' | 'BLOCKED' | 'APPROVAL_TIMEOUT'
  title: string
  description: string
  /** 关联案件ID */
  caseId?: string
  caseName?: string
  /** 关联任务ID */
  taskId?: string
  /** 截止时间 */
  dueAt?: string
  /** 停滞天数 */
  stalledDays?: number
  createdAt: string
}

export const ALERT_LEVEL_META: Record<AlertLevel, { label: string; color: string; icon: string }> = {
  CRITICAL: { label: '严重', color: '#ef4444', icon: '🔴' },
  WARNING:  { label: '警告', color: '#f59e0b', icon: '🟡' },
  INFO:     { label: '提示', color: '#3b82f6', icon: '🔵' },
}

export const RISK_CATEGORY_LABELS: Record<RiskAlert['category'], string> = {
  OVERDUE_TASK: '逾期任务',
  HIGH_RISK_CASE: '高风险案件',
  STALLED_CASE: '停滞案件',
  DEADLINE_NEAR: '临期预警',
  BLOCKED: '阻塞事项',
  APPROVAL_TIMEOUT: '审批超时',
}

export interface RiskMetrics {
  /** 高风险案件数 */
  highRiskCases: number
  /** 严重告警数 */
  criticalAlerts: number
  /** 警告数 */
  warningAlerts: number
  /** 告警列表 */
  alerts: RiskAlert[]
}

// ═══════════════════════════════════════════
// 结果层 — Results
// ═══════════════════════════════════════════

export interface RecoveryTrend {
  month: string        // YYYY-MM
  recoveredAmount: number
  casesClosed: number
  newCases: number
}

export interface ResultsMetrics {
  /** 累计回收金额 */
  totalRecovered: number
  /** 本月回收金额 */
  monthRecovered: number
  /** 回收率 (%) */
  recoveryRate: number
  /** 本月结案数 */
  monthClosedCases: number
  /** 平均结案周期（天） */
  avgCloseDays: number
  /** 近6月趋势 */
  trends: RecoveryTrend[]
}

// ═══════════════════════════════════════════
// 待拍板事项区（负责人专属）
// ═══════════════════════════════════════════

export interface DecisionItem {
  id: string
  type: 'APPROVAL' | 'STAGE_CHANGE' | 'RISK_ESCALATION' | 'RESOURCE_REQUEST'
  title: string
  description: string
  caseId?: string
  caseName?: string
  initiator: string
  initiatedAt: string
  urgency: 'URGENT' | 'NORMAL'
}

export const DECISION_TYPE_META: Record<DecisionItem['type'], { label: string; icon: string }> = {
  APPROVAL:          { label: '审批待决', icon: '📋' },
  STAGE_CHANGE:      { label: '阶段变更', icon: '🔄' },
  RISK_ESCALATION:   { label: '风险上报', icon: '⚠️' },
  RESOURCE_REQUEST:  { label: '资源申请', icon: '🙋' },
}

// ═══════════════════════════════════════════
// 高优先级清单（跨角色通用导航入口）
// ═══════════════════════════════════════════

export interface HighPriorityItem {
  id: string
  type: 'OVERDUE_TASK' | 'PENDING_APPROVAL' | 'NEAR_DEADLINE' | 'RETURNED_TASK' | 'STALLED_CASE'
  title: string
  caseName?: string
  caseId?: string
  dueAt?: string
  overdueDays?: number
  assignee?: string
}

export const HIGH_PRIORITY_TYPE_META: Record<HighPriorityItem['type'], { label: string; icon: string; color: string }> = {
  OVERDUE_TASK:     { label: '逾期任务', icon: '🔴', color: '#ef4444' },
  PENDING_APPROVAL: { label: '待审批', icon: '📋', color: '#f59e0b' },
  NEAR_DEADLINE:    { label: '临期', icon: '⏰', color: '#f97316' },
  RETURNED_TASK:    { label: '退回修改', icon: '↩️', color: '#8b5cf6' },
  STALLED_CASE:     { label: '停滞案件', icon: '⚠️', color: '#6b7280' },
}

// ═══════════════════════════════════════════
// 总览聚合 DTO
// ═══════════════════════════════════════════

export interface DashboardOverview {
  /** 角色视角 */
  role: DashboardRole
  /** 规模层 */
  scale: ScaleMetrics
  /** 结构层 */
  structure: StructureMetrics
  /** 运行层 */
  operations: OperationsMetrics
  /** 风险层 */
  risk: RiskMetrics
  /** 结果层 */
  results: ResultsMetrics
  /** 待拍板事项（仅负责人） */
  decisions?: DecisionItem[]
  /** 高优先级清单 */
  highPriority: HighPriorityItem[]
  /** 数据快照时间 */
  snapshotAt: string
}

// ═══════════════════════════════════════════
// 总览面板 Tab
// ═══════════════════════════════════════════

export type DashboardTab = 'OVERVIEW' | 'WORKLOAD' | 'RISK_CENTER' | 'RESULTS'

export const DASHBOARD_TABS: Array<{ key: DashboardTab; label: string; icon: string; description: string }> = [
  { key: 'OVERVIEW',    label: '全局总览', icon: '📊', description: '五层信息一屏掌握' },
  { key: 'WORKLOAD',    label: '负载均衡', icon: '⚖️', description: '团队工作量分布' },
  { key: 'RISK_CENTER', label: '风险中心', icon: '🔥', description: '告警与风险事项' },
  { key: 'RESULTS',     label: '结果趋势', icon: '💰', description: '回收效率与趋势' },
]
