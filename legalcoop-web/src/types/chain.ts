import type { RouteLocationRaw } from 'vue-router'

/**
 * 主链路 — 类型定义
 * 产品主链路：新建案件 → canonical cases（mine/team + view）→ 我的任务 → 案件作战中心 → 总览
 *
 * 核心概念：
 *   - ChainNode：主链路上的五个节点
 *   - ChainOrigin：用户从哪个节点进入当前页面
 *   - ChainIntent：用户进入时携带的动作意图
 */

// ═══════════════════════════════════════════
// 主链路节点
// ═══════════════════════════════════════════

/** 主链路五节点 */
export type ChainNode = 'CREATE' | 'MY_CASES' | 'MY_TASKS' | 'BATTLE_CENTER' | 'DASHBOARD'

export const CHAIN_NODE_META: Record<ChainNode, {
  label: string
  icon: string
  path: string
  description: string
}> = {
  CREATE:        { label: '新建案件', icon: '➕', path: '/app/cases/create', description: '把委托纳入系统' },
  MY_CASES:      { label: '我的案件', icon: '💼', path: '/app/cases?view=all&scope=mine',     description: '个人案件空间' },
  MY_TASKS:      { label: '我的任务', icon: '📌', path: '/app/personal-dashboard?tab=tasks',     description: '动作驱动面' },
  BATTLE_CENTER: { label: '作战中心', icon: '🎯', path: '',                  description: '个案深处理引擎' },
  DASHBOARD:     { label: '案件总监', icon: '📊', path: '/app/dashboard',    description: '俯视管理层' },
}

/** 主链路顺序（非严格线性，实为闭环，此处用于面包屑排序） */
export const CHAIN_ORDER: ChainNode[] = ['DASHBOARD', 'MY_CASES', 'MY_TASKS', 'BATTLE_CENTER']

// ═══════════════════════════════════════════
// 来源追踪
// ═══════════════════════════════════════════

/** 导航来源（query param: from） */
export type ChainOrigin = 'my-cases' | 'my-tasks' | 'dashboard' | 'create' | 'cases' | 'direct'

export const ORIGIN_BACK_ROUTES: Record<ChainOrigin, { to: RouteLocationRaw; label: string }> = {
  'my-cases':  { to: { name: 'cases', query: { view: 'all', scope: 'mine' } }, label: '返回我的案件' },
  'my-tasks':  { to: { name: 'personal-dashboard' }, label: '返回我的任务' },
  'dashboard': { to: { name: 'dashboard' }, label: '返回案件总监' },
  'create':    { to: { name: 'cases', query: { view: 'all', scope: 'mine' } }, label: '返回我的案件' },
  'cases':     { to: { name: 'cases', query: { view: 'all', scope: 'team' } }, label: '返回团队案件' },
  'direct':    { to: { name: 'cases', query: { view: 'all', scope: 'mine' } }, label: '返回我的案件' },
}

// ═══════════════════════════════════════════
// 动作意图
// ═══════════════════════════════════════════

/** 进入作战中心时的动作意图（query param: intent） */
export type ChainIntent =
  | 'task_documents'   // 从文书相关任务进入
  | 'task_evidence'    // 从证据相关任务进入
  | 'task_funds'       // 从费用相关任务进入
  | 'task_events'      // 从事件相关任务进入
  | 'task_risk'        // 从风险相关任务进入
  | 'task_general'     // 从一般任务进入
  | 'approval_pending' // 从待审批进入
  | 'risk_alert'       // 从风险告警进入
  | 'decision'         // 从待拍板事项进入
  | 'overview'         // 从总览概况进入

/** 意图 → 推荐角色视角映射 */
export const INTENT_TO_ROLE: Record<ChainIntent, string> = {
  task_documents:   'ASSISTANT',
  task_evidence:    'EXECUTOR',
  task_funds:       'ASSISTANT',
  task_events:      'EXECUTOR',
  task_risk:        'MANAGER',
  task_general:     'EXECUTOR',
  approval_pending: 'MANAGER',
  risk_alert:       'MANAGER',
  decision:         'MANAGER',
  overview:         'MANAGER',
}

// ═══════════════════════════════════════════
// 建档后去向
// ═══════════════════════════════════════════

/** 建档完成后去向选项 */
export type PostCreateDestination = 'BATTLE_CENTER' | 'MY_CASES' | 'CONTINUE_EDIT'

export const POST_CREATE_META: Record<PostCreateDestination, { label: string; icon: string; description: string }> = {
  BATTLE_CENTER: { label: '进入作战中心', icon: '🎯', description: '直接开始办案' },
  MY_CASES:      { label: '返回我的案件', icon: '💼', description: '先回案件空间整理' },
  CONTINUE_EDIT: { label: '继续补录信息', icon: '✏️', description: '材料还没录完' },
}
