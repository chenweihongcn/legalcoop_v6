// ══════════════════════════════════════════════════════════════
// 权限体系 — 类型系统
// 五维权限：身份 · 数据 · 动作 · 流程 · 视角
// ══════════════════════════════════════════════════════════════

// ── 组织级角色 ──────────────────────────────────────────────
export type OrgRoleCode =
  | 'OWNER'             // 组织 Owner
  | 'TEAM_ADMIN'        // 租户管理员
  | 'TEAM_LEAD'         // 团队主管
  | 'LEAD_LAWYER'       // 主办律师
  | 'ASSOCIATE_LAWYER'  // 执行律师
  | 'LITIGATION_LAWYER' // 诉讼律师
  | 'FINANCE_OFFICER'   // 财务专员
  | 'PARALEGAL'         // 律师助理
  | 'EXTERNAL'          // 外协
  | 'READONLY'          // 只读查看
  | 'PLATFORM_ADMIN'    // 平台管理
  | 'CLIENT_VIEWER'     // 客户

export interface OrgRole {
  code: OrgRoleCode
  name: string
  description: string
  icon: string
  level: number         // 权限层级: 越小越高
  isSystem: boolean     // 系统内置角色不可删除
  permissionCeiling: string[]  // 权限上限
}

export const ORG_ROLE_DEFS: OrgRole[] = [
  { code: 'OWNER',             name: '组织 Owner',   description: '最高权限，拥有全部管理与业务能力',  icon: '👑', level: 0, isSystem: true, permissionCeiling: ['*'] },
  { code: 'TEAM_ADMIN',        name: '租户管理员',   description: '租户内全面管理权限',              icon: '🛡️', level: 1, isSystem: true, permissionCeiling: ['*'] },
  { code: 'TEAM_LEAD',         name: '团队主管',     description: '团队层面管理与业务指挥',          icon: '🎯', level: 2, isSystem: true, permissionCeiling: ['*'] },
  { code: 'LEAD_LAWYER',       name: '主办律师',     description: '高操作权 + 有边界的流程发起权',    icon: '⚡', level: 3, isSystem: true, permissionCeiling: [] },
  { code: 'ASSOCIATE_LAWYER',  name: '执行律师',     description: '执行推进与资产追踪',              icon: '🔨', level: 4, isSystem: true, permissionCeiling: [] },
  { code: 'LITIGATION_LAWYER', name: '诉讼律师',     description: '程序攻防链条的专业角色',          icon: '⚖️', level: 4, isSystem: true, permissionCeiling: [] },
  { code: 'FINANCE_OFFICER',   name: '财务专员',     description: '案件财务维度的专业视角',          icon: '💰', level: 5, isSystem: true, permissionCeiling: [] },
  { code: 'PARALEGAL',         name: '律师助理',     description: '支撑性推进与辅助提交',            icon: '📋', level: 5, isSystem: true, permissionCeiling: [] },
  { code: 'EXTERNAL',          name: '外协',         description: '受控开放的任务驱动权限',          icon: '🔗', level: 6, isSystem: true, permissionCeiling: [] },
  { code: 'READONLY',          name: '只读查看',     description: '知情但不操作',                   icon: '👁️', level: 7, isSystem: true, permissionCeiling: [] },
  { code: 'PLATFORM_ADMIN',    name: '平台督办',     description: '偏监督、偏洞察、偏平台治理',      icon: '🏛️', level: 1, isSystem: true, permissionCeiling: [] },
  { code: 'CLIENT_VIEWER',     name: '客户',         description: '当事人门户查看',                 icon: '🤝', level: 8, isSystem: true, permissionCeiling: [] },
]

// ── 案件级角色 ──────────────────────────────────────────────
export type CaseRoleCode =
  | 'CASE_MANAGER'         // 负责人 — 案件最终责任人
  | 'CASE_LEAD_LAWYER'     // 主办律师 — 主链推进
  | 'CASE_ASSISTANT'       // 协作成员 — 支撑性推进
  | 'CASE_LITIGATION'      // 诉讼律师 — 程序攻防
  | 'CASE_FINANCE'         // 财务 — 费用/结算
  | 'CASE_EXTERNAL'        // 外协 — 受控开放
  | 'CASE_READONLY'        // 只读

export interface CaseRole {
  code: CaseRoleCode
  name: string
  description: string
  icon: string
  defaultPerspective: CasePerspective
  canAssign: boolean    // 是否可被分配到案件
  impliedBy: OrgRoleCode[]  // 哪些组织角色可以担任此案件角色
}

/** 案件视角（作战中心默认首屏） */
export type CasePerspective =
  | 'COMMANDER'         // 战略指挥盘（负责人）
  | 'EXECUTOR'          // 战术推进盘（主办/执行）
  | 'SUPPORT'           // 执行支撑盘（协作）
  | 'LITIGATOR'         // 程序攻防盘（诉讼律师）
  | 'FINANCE_VIEW'      // 财务结算盘
  | 'SUPERVISOR'        // 平台督办盘

export const CASE_ROLE_DEFS: CaseRole[] = [
  {
    code: 'CASE_MANAGER', name: '负责人',
    description: '案件最终责任人：全局态势、拍板关键动作、审批流程决策',
    icon: '🎯', defaultPerspective: 'COMMANDER', canAssign: true,
    impliedBy: ['OWNER', 'TEAM_ADMIN', 'TEAM_LEAD', 'LEAD_LAWYER'],
  },
  {
    code: 'CASE_LEAD_LAWYER', name: '主办律师',
    description: '高操作权 + 有边界的流程发起权',
    icon: '⚡', defaultPerspective: 'EXECUTOR', canAssign: true,
    impliedBy: ['LEAD_LAWYER', 'ASSOCIATE_LAWYER'],
  },
  {
    code: 'CASE_ASSISTANT', name: '协作成员',
    description: '支撑性推进：补充材料、更新节点、协同办理',
    icon: '📋', defaultPerspective: 'SUPPORT', canAssign: true,
    impliedBy: ['ASSOCIATE_LAWYER', 'PARALEGAL'],
  },
  {
    code: 'CASE_LITIGATION', name: '诉讼律师',
    description: '程序攻防链条：诉讼策略、证据链、程序节点',
    icon: '⚖️', defaultPerspective: 'LITIGATOR', canAssign: true,
    impliedBy: ['LITIGATION_LAWYER', 'LEAD_LAWYER'],
  },
  {
    code: 'CASE_FINANCE', name: '财务',
    description: '费用项、回款记录、结算信息',
    icon: '💰', defaultPerspective: 'FINANCE_VIEW', canAssign: true,
    impliedBy: ['FINANCE_OFFICER'],
  },
  {
    code: 'CASE_EXTERNAL', name: '外协',
    description: '受控开放、任务驱动、范围明确',
    icon: '🔗', defaultPerspective: 'SUPPORT', canAssign: true,
    impliedBy: ['EXTERNAL'],
  },
  {
    code: 'CASE_READONLY', name: '只读',
    description: '查看被授权案件摘要与进度',
    icon: '👁️', defaultPerspective: 'COMMANDER', canAssign: true,
    impliedBy: ['READONLY', 'CLIENT_VIEWER'],
  },
]

// ── 权限维度 ────────────────────────────────────────────────
export type PermDimension = 'IDENTITY' | 'DATA' | 'ACTION' | 'PROCESS' | 'PERSPECTIVE'

export const PERM_DIMENSION_LABELS: Record<PermDimension, string> = {
  IDENTITY:    '身份权限',
  DATA:        '数据权限',
  ACTION:      '动作权限',
  PROCESS:     '流程权限',
  PERSPECTIVE: '视角权限',
}

// ── 权限点（最小授权单位） ────────────────────────────────
export interface PermissionPoint {
  code: string
  label: string
  dimension: PermDimension
  category: string        // 分组 key
  description: string
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  requiresAudit: boolean
}

export const PERM_CATEGORIES = [
  // ─ 身份权限
  { key: 'identity', label: '身份与角色', dimension: 'IDENTITY' as PermDimension, icon: '🪪' },
  // ─ 数据权限
  { key: 'data.case', label: '案件数据', dimension: 'DATA' as PermDimension, icon: '📋' },
  { key: 'data.block', label: '区块可见度', dimension: 'DATA' as PermDimension, icon: '🧩' },
  { key: 'data.finance', label: '财务数据', dimension: 'DATA' as PermDimension, icon: '💰' },
  { key: 'data.audit', label: '审计数据', dimension: 'DATA' as PermDimension, icon: '📜' },
  // ─ 动作权限
  { key: 'action.case', label: '案件动作', dimension: 'ACTION' as PermDimension, icon: '⚡' },
  { key: 'action.doc', label: '文书动作', dimension: 'ACTION' as PermDimension, icon: '📄' },
  { key: 'action.task', label: '任务动作', dimension: 'ACTION' as PermDimension, icon: '✅' },
  { key: 'action.subject', label: '主体动作', dimension: 'ACTION' as PermDimension, icon: '🔗' },
  { key: 'action.asset', label: '资产线索', dimension: 'ACTION' as PermDimension, icon: '🏛️' },
  { key: 'action.export', label: '导出动作', dimension: 'ACTION' as PermDimension, icon: '📤' },
  // ─ 流程权限
  { key: 'process.stage', label: '阶段流转', dimension: 'PROCESS' as PermDimension, icon: '🔄' },
  { key: 'process.approval', label: '审批权', dimension: 'PROCESS' as PermDimension, icon: '✍️' },
  { key: 'process.convert', label: '转化权', dimension: 'PROCESS' as PermDimension, icon: '🔀' },
  // ─ 视角权限
  { key: 'perspective', label: '视角控制', dimension: 'PERSPECTIVE' as PermDimension, icon: '👁️' },
]

/** 全部权限点定义 */
export const PERMISSION_POINTS: PermissionPoint[] = [
  // ── 身份 ────────────────────────
  { code: 'IDENTITY.ORG_ROLE.VIEW',        label: '查看组织角色',     dimension: 'IDENTITY', category: 'identity', description: '查看团队角色列表',                riskLevel: 'LOW',      requiresAudit: false },
  { code: 'IDENTITY.ORG_ROLE.MANAGE',      label: '管理组织角色',     dimension: 'IDENTITY', category: 'identity', description: '编辑、创建和调整组织角色',          riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'IDENTITY.CASE_ROLE.ASSIGN',     label: '分配项目角色',     dimension: 'IDENTITY', category: 'identity', description: '在项目中指定成员角色',             riskLevel: 'MEDIUM',   requiresAudit: true },
  { code: 'IDENTITY.CASE_ROLE.MANAGE',     label: '管理项目角色',     dimension: 'IDENTITY', category: 'identity', description: '修改项目成员角色配置',             riskLevel: 'HIGH',     requiresAudit: true },

  // ── 数据 · 案件 ────────────────
  { code: 'DATA.CASE.VIEW_ALL',            label: '查看全部案件',     dimension: 'DATA', category: 'data.case', description: '查看团队全部案件',                     riskLevel: 'MEDIUM',   requiresAudit: false },
  { code: 'DATA.CASE.VIEW_OWN',            label: '查看参与案件',     dimension: 'DATA', category: 'data.case', description: '查看自己负责、主办或协作的案件',         riskLevel: 'LOW',      requiresAudit: false },
  { code: 'DATA.CASE.VIEW_MANAGED',        label: '查看负责案件',     dimension: 'DATA', category: 'data.case', description: '查看自己作为负责人的案件',               riskLevel: 'LOW',      requiresAudit: false },
  { code: 'DATA.CASE.VIEW_DETAIL',         label: '查看案件详情',     dimension: 'DATA', category: 'data.case', description: '查看案件完整详情',                      riskLevel: 'LOW',      requiresAudit: false },

  // ── 数据 · 区块 ────────────────
  { code: 'DATA.BLOCK.BASIC_INFO',         label: '基础信息区',       dimension: 'DATA', category: 'data.block', description: '查看项目基础信息区块',                  riskLevel: 'LOW',      requiresAudit: false },
  { code: 'DATA.BLOCK.SUBJECT',            label: '主体信息区',       dimension: 'DATA', category: 'data.block', description: '查看主体信息',                         riskLevel: 'LOW',      requiresAudit: false },
  { code: 'DATA.BLOCK.ASSET_CLUE',         label: '财产线索区',       dimension: 'DATA', category: 'data.block', description: '查看财产线索信息',                     riskLevel: 'MEDIUM',   requiresAudit: false },
  { code: 'DATA.BLOCK.DOCUMENT',           label: '文书区',           dimension: 'DATA', category: 'data.block', description: '查看文书和卷宗',                       riskLevel: 'MEDIUM',   requiresAudit: false },
  { code: 'DATA.BLOCK.COLLABORATION',      label: '协同记录区',       dimension: 'DATA', category: 'data.block', description: '查看内部协同记录',                     riskLevel: 'MEDIUM',   requiresAudit: false },
  { code: 'DATA.BLOCK.AUDIT_LOG',          label: '审计日志区',       dimension: 'DATA', category: 'data.block', description: '查看审计操作日志',                     riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'DATA.BLOCK.STRATEGY',           label: '策略信息区',       dimension: 'DATA', category: 'data.block', description: '查看内部策略和判断',                   riskLevel: 'HIGH',     requiresAudit: false },

  // ── 数据 · 财务 ────────────────
  { code: 'DATA.FINANCE.VIEW_FEE',         label: '查看费用',         dimension: 'DATA', category: 'data.finance', description: '查看费用项',                        riskLevel: 'MEDIUM',   requiresAudit: false },
  { code: 'DATA.FINANCE.VIEW_PAYMENT',     label: '查看回款',         dimension: 'DATA', category: 'data.finance', description: '查看回款记录',                      riskLevel: 'MEDIUM',   requiresAudit: false },
  { code: 'DATA.FINANCE.VIEW_SETTLEMENT',  label: '查看结算',         dimension: 'DATA', category: 'data.finance', description: '查看结算明细',                      riskLevel: 'HIGH',     requiresAudit: false },

  // ── 数据 · 审计 ────────────────
  { code: 'DATA.AUDIT.VIEW',               label: '查看审计日志',     dimension: 'DATA', category: 'data.audit', description: '查看系统审计日志',                     riskLevel: 'MEDIUM',   requiresAudit: false },
  { code: 'DATA.AUDIT.EXPORT',             label: '导出审计日志',     dimension: 'DATA', category: 'data.audit', description: '导出审计日志（敏感）',                  riskLevel: 'HIGH',     requiresAudit: true },

  // ── 动作 · 案件 ────────────────
  { code: 'ACTION.CASE.CREATE',            label: '创建案件',         dimension: 'ACTION', category: 'action.case', description: '发起新案件',                       riskLevel: 'MEDIUM',   requiresAudit: true },
  { code: 'ACTION.CASE.EDIT',              label: '编辑案件',         dimension: 'ACTION', category: 'action.case', description: '修改案件基础信息',                  riskLevel: 'MEDIUM',   requiresAudit: true },
  { code: 'ACTION.CASE.DELETE_DRAFT',      label: '删除草稿',         dimension: 'ACTION', category: 'action.case', description: '删除未提交的案件草稿',              riskLevel: 'MEDIUM',   requiresAudit: true },
  { code: 'ACTION.CASE.SUBMIT',            label: '正式提交',         dimension: 'ACTION', category: 'action.case', description: '将案件正式提交到收案审核',           riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'ACTION.CASE.CLOSE',             label: '结案',             dimension: 'ACTION', category: 'action.case', description: '关闭案件',                         riskLevel: 'CRITICAL', requiresAudit: true },
  { code: 'ACTION.CASE.ARCHIVE',           label: '归档',             dimension: 'ACTION', category: 'action.case', description: '案件归档',                         riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'ACTION.CASE.MEMBER_MANAGE',     label: '管理案件成员',     dimension: 'ACTION', category: 'action.case', description: '维护负责人、主办律师和协作成员分工',   riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'ACTION.CASE.APPEND_ITEM',       label: '追加事项',         dimension: 'ACTION', category: 'action.case', description: '向运行中的案件追加事项',             riskLevel: 'MEDIUM',   requiresAudit: true },

  // ── 动作 · 文书 ────────────────
  { code: 'ACTION.DOC.READ',               label: '查看文书',         dimension: 'ACTION', category: 'action.doc', description: '查看生成的文书',                     riskLevel: 'LOW',      requiresAudit: false },
  { code: 'ACTION.DOC.GENERATE',           label: '生成文书',         dimension: 'ACTION', category: 'action.doc', description: '使用模板生成文书',                   riskLevel: 'MEDIUM',   requiresAudit: true },
  { code: 'ACTION.DOC.SUBMIT',             label: '提交文书',         dimension: 'ACTION', category: 'action.doc', description: '正式提交文书',                       riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'ACTION.DOC.FINALIZE',           label: '定稿文书',         dimension: 'ACTION', category: 'action.doc', description: '文书定稿（不可撤回）',               riskLevel: 'CRITICAL', requiresAudit: true },

  // ── 动作 · 任务 ────────────────
  { code: 'ACTION.TASK.VIEW_ALL',          label: '查看全部任务',     dimension: 'ACTION', category: 'action.task', description: '查看项目全部任务',                  riskLevel: 'LOW',      requiresAudit: false },
  { code: 'ACTION.TASK.VIEW_OWN',          label: '查看自己任务',     dimension: 'ACTION', category: 'action.task', description: '查看自己的任务',                    riskLevel: 'LOW',      requiresAudit: false },
  { code: 'ACTION.TASK.CREATE',            label: '创建任务',         dimension: 'ACTION', category: 'action.task', description: '创建任务',                          riskLevel: 'LOW',      requiresAudit: true },
  { code: 'ACTION.TASK.ASSIGN',            label: '分配任务',         dimension: 'ACTION', category: 'action.task', description: '将任务指派给他人',                  riskLevel: 'MEDIUM',   requiresAudit: true },
  { code: 'ACTION.TASK.COMPLETE',          label: '完成任务',         dimension: 'ACTION', category: 'action.task', description: '标记任务完成',                      riskLevel: 'MEDIUM',   requiresAudit: true },
  { code: 'ACTION.TASK.REASSIGN',          label: '重新指派',         dimension: 'ACTION', category: 'action.task', description: '重新指派任务责任人',                riskLevel: 'HIGH',     requiresAudit: true },

  // ── 动作 · 主体 ────────────────
  { code: 'ACTION.SUBJECT.VIEW',           label: '查看主体',         dimension: 'ACTION', category: 'action.subject', description: '查看主体信息',                  riskLevel: 'LOW',      requiresAudit: false },
  { code: 'ACTION.SUBJECT.UPDATE',         label: '维护主体',         dimension: 'ACTION', category: 'action.subject', description: '编辑主体信息',                  riskLevel: 'MEDIUM',   requiresAudit: true },
  { code: 'ACTION.SUBJECT.ADD',            label: '追加主体',         dimension: 'ACTION', category: 'action.subject', description: '追加项目主体',                  riskLevel: 'HIGH',     requiresAudit: true },

  // ── 动作 · 资产线索 ────────────
  { code: 'ACTION.ASSET.VIEW',             label: '查看资产',         dimension: 'ACTION', category: 'action.asset', description: '查看财产资产',                    riskLevel: 'LOW',      requiresAudit: false },
  { code: 'ACTION.ASSET.CREATE',           label: '录入资产',         dimension: 'ACTION', category: 'action.asset', description: '录入财产信息',                    riskLevel: 'MEDIUM',   requiresAudit: true },
  { code: 'ACTION.ASSET.UPDATE',           label: '更新资产',         dimension: 'ACTION', category: 'action.asset', description: '修改财产信息',                    riskLevel: 'MEDIUM',   requiresAudit: true },
  { code: 'ACTION.CLUE.VIEW',              label: '查看线索',         dimension: 'ACTION', category: 'action.asset', description: '查看项目线索',                    riskLevel: 'LOW',      requiresAudit: false },
  { code: 'ACTION.CLUE.CREATE',            label: '录入线索',         dimension: 'ACTION', category: 'action.asset', description: '录入线索信息',                    riskLevel: 'MEDIUM',   requiresAudit: true },
  { code: 'ACTION.CLUE.CONVERT',           label: '转化线索',         dimension: 'ACTION', category: 'action.asset', description: '将线索转化为确认资产',             riskLevel: 'HIGH',     requiresAudit: true },

  // ── 动作 · 导出 ────────────────
  { code: 'ACTION.EXPORT.CASE_REPORT',     label: '导出项目报告',     dimension: 'ACTION', category: 'action.export', description: '导出项目状态报告',               riskLevel: 'MEDIUM',   requiresAudit: true },
  { code: 'ACTION.EXPORT.FINANCE',         label: '导出财务数据',     dimension: 'ACTION', category: 'action.export', description: '导出财务相关数据',               riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'ACTION.EXPORT.SENSITIVE',       label: '导出敏感明细',     dimension: 'ACTION', category: 'action.export', description: '导出敏感业务明细',               riskLevel: 'CRITICAL', requiresAudit: true },

  // ── 流程 · 阶段流转 ────────────
  { code: 'PROCESS.STAGE.TRANSITION',      label: '阶段流转',         dimension: 'PROCESS', category: 'process.stage', description: '推动项目阶段正式跨越',          riskLevel: 'CRITICAL', requiresAudit: true },
  { code: 'PROCESS.STAGE.ROLLBACK',        label: '阶段回退',         dimension: 'PROCESS', category: 'process.stage', description: '将项目回退到前一阶段',           riskLevel: 'CRITICAL', requiresAudit: true },
  { code: 'PROCESS.MATTER.CLOSE',          label: '关闭事项',         dimension: 'PROCESS', category: 'process.stage', description: '确认事项已办结',                riskLevel: 'HIGH',     requiresAudit: true },

  // ── 流程 · 审批 ────────────────
  { code: 'PROCESS.APPROVAL.INTAKE',       label: '收案审批',         dimension: 'PROCESS', category: 'process.approval', description: '审批项目收案申请',            riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'PROCESS.APPROVAL.CONVERT',      label: '转全流程审批',     dimension: 'PROCESS', category: 'process.approval', description: '审批转全流程申请',            riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'PROCESS.APPROVAL.LITIGATION',   label: '诉讼审批',         dimension: 'PROCESS', category: 'process.approval', description: '审批诉讼动作发起',            riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'PROCESS.APPROVAL.RESUME',       label: '恢复执行审批',     dimension: 'PROCESS', category: 'process.approval', description: '审批恢复执行申请',            riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'PROCESS.APPROVAL.SETTLEMENT',   label: '结算审批',         dimension: 'PROCESS', category: 'process.approval', description: '审批费用结算',               riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'PROCESS.APPROVAL.DOC_FINALIZE', label: '文书定稿审批',     dimension: 'PROCESS', category: 'process.approval', description: '审批文书定稿确认',            riskLevel: 'HIGH',     requiresAudit: true },

  // ── 流程 · 转化 ────────────────
  { code: 'PROCESS.CONVERT.FULL_PROCESS',  label: '发起转全流程',     dimension: 'PROCESS', category: 'process.convert', description: '发起转全流程申请',             riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'PROCESS.CONVERT.LITIGATION',    label: '发起诉讼申请',     dimension: 'PROCESS', category: 'process.convert', description: '发起诉讼动作申请',             riskLevel: 'HIGH',     requiresAudit: true },
  { code: 'PROCESS.CONVERT.RESUME',        label: '发起恢复执行',     dimension: 'PROCESS', category: 'process.convert', description: '发起恢复执行申请',             riskLevel: 'HIGH',     requiresAudit: true },

  // ── 视角 ────────────────────────
  { code: 'PERSPECTIVE.COMMANDER',         label: '战略指挥盘',       dimension: 'PERSPECTIVE', category: 'perspective', description: '负责人默认视角',               riskLevel: 'LOW',      requiresAudit: false },
  { code: 'PERSPECTIVE.EXECUTOR',          label: '战术推进盘',       dimension: 'PERSPECTIVE', category: 'perspective', description: '执行律师默认视角',             riskLevel: 'LOW',      requiresAudit: false },
  { code: 'PERSPECTIVE.SUPPORT',           label: '执行支撑盘',       dimension: 'PERSPECTIVE', category: 'perspective', description: '协办默认视角',                riskLevel: 'LOW',      requiresAudit: false },
  { code: 'PERSPECTIVE.LITIGATOR',         label: '程序攻防盘',       dimension: 'PERSPECTIVE', category: 'perspective', description: '诉讼律师默认视角',             riskLevel: 'LOW',      requiresAudit: false },
  { code: 'PERSPECTIVE.FINANCE',           label: '财务结算盘',       dimension: 'PERSPECTIVE', category: 'perspective', description: '财务默认视角',                riskLevel: 'LOW',      requiresAudit: false },
  { code: 'PERSPECTIVE.SUPERVISOR',        label: '平台督办盘',       dimension: 'PERSPECTIVE', category: 'perspective', description: '平台督办默认视角',             riskLevel: 'LOW',      requiresAudit: false },
]

// ── 默认角色-权限映射 ───────────────────────────────────────
export type RolePermMap = Record<string, string[]>

/** 案件角色 → 默认权限点 */
export const DEFAULT_CASE_ROLE_PERMS: Record<CaseRoleCode, string[]> = {
  CASE_MANAGER: [
    // 数据：全面
    'DATA.CASE.VIEW_ALL', 'DATA.CASE.VIEW_OWN', 'DATA.CASE.VIEW_MANAGED', 'DATA.CASE.VIEW_DETAIL',
    'DATA.BLOCK.BASIC_INFO', 'DATA.BLOCK.SUBJECT', 'DATA.BLOCK.ASSET_CLUE', 'DATA.BLOCK.DOCUMENT',
    'DATA.BLOCK.COLLABORATION', 'DATA.BLOCK.AUDIT_LOG', 'DATA.BLOCK.STRATEGY',
    'DATA.FINANCE.VIEW_FEE', 'DATA.FINANCE.VIEW_PAYMENT', 'DATA.FINANCE.VIEW_SETTLEMENT',
    'DATA.AUDIT.VIEW',
    // 动作：拍板级
    'ACTION.CASE.CREATE', 'ACTION.CASE.EDIT', 'ACTION.CASE.DELETE_DRAFT', 'ACTION.CASE.SUBMIT',
    'ACTION.CASE.CLOSE', 'ACTION.CASE.ARCHIVE', 'ACTION.CASE.MEMBER_MANAGE', 'ACTION.CASE.APPEND_ITEM',
    'ACTION.DOC.READ', 'ACTION.DOC.GENERATE', 'ACTION.DOC.SUBMIT', 'ACTION.DOC.FINALIZE',
    'ACTION.TASK.VIEW_ALL', 'ACTION.TASK.CREATE', 'ACTION.TASK.ASSIGN', 'ACTION.TASK.COMPLETE', 'ACTION.TASK.REASSIGN',
    'ACTION.SUBJECT.VIEW', 'ACTION.SUBJECT.UPDATE', 'ACTION.SUBJECT.ADD',
    'ACTION.ASSET.VIEW', 'ACTION.ASSET.CREATE', 'ACTION.ASSET.UPDATE',
    'ACTION.CLUE.VIEW', 'ACTION.CLUE.CREATE', 'ACTION.CLUE.CONVERT',
    'ACTION.EXPORT.CASE_REPORT', 'ACTION.EXPORT.FINANCE',
    // 流程：全面控制
    'PROCESS.STAGE.TRANSITION', 'PROCESS.STAGE.ROLLBACK', 'PROCESS.MATTER.CLOSE',
    'PROCESS.APPROVAL.INTAKE', 'PROCESS.APPROVAL.CONVERT', 'PROCESS.APPROVAL.LITIGATION',
    'PROCESS.APPROVAL.RESUME', 'PROCESS.APPROVAL.SETTLEMENT', 'PROCESS.APPROVAL.DOC_FINALIZE',
    'PROCESS.CONVERT.FULL_PROCESS', 'PROCESS.CONVERT.LITIGATION', 'PROCESS.CONVERT.RESUME',
    // 视角
    'PERSPECTIVE.COMMANDER',
    // 身份
    'IDENTITY.ORG_ROLE.VIEW', 'IDENTITY.CASE_ROLE.ASSIGN', 'IDENTITY.CASE_ROLE.MANAGE',
  ],
  CASE_LEAD_LAWYER: [
    'DATA.CASE.VIEW_OWN', 'DATA.CASE.VIEW_DETAIL',
    'DATA.BLOCK.BASIC_INFO', 'DATA.BLOCK.SUBJECT', 'DATA.BLOCK.ASSET_CLUE', 'DATA.BLOCK.DOCUMENT',
    'DATA.BLOCK.COLLABORATION', 'DATA.BLOCK.STRATEGY',
    'DATA.FINANCE.VIEW_FEE',
    // 动作：高操作权
    'ACTION.CASE.CREATE', 'ACTION.CASE.EDIT', 'ACTION.CASE.SUBMIT', 'ACTION.CASE.APPEND_ITEM',
    'ACTION.DOC.READ', 'ACTION.DOC.GENERATE', 'ACTION.DOC.SUBMIT',
    'ACTION.TASK.VIEW_ALL', 'ACTION.TASK.CREATE', 'ACTION.TASK.ASSIGN', 'ACTION.TASK.COMPLETE',
    'ACTION.SUBJECT.VIEW', 'ACTION.SUBJECT.UPDATE', 'ACTION.SUBJECT.ADD',
    'ACTION.ASSET.VIEW', 'ACTION.ASSET.CREATE', 'ACTION.ASSET.UPDATE',
    'ACTION.CLUE.VIEW', 'ACTION.CLUE.CREATE', 'ACTION.CLUE.CONVERT',
    'ACTION.EXPORT.CASE_REPORT',
    // 流程：有边界的发起权
    'PROCESS.MATTER.CLOSE',
    'PROCESS.CONVERT.FULL_PROCESS', 'PROCESS.CONVERT.LITIGATION', 'PROCESS.CONVERT.RESUME',
    // 视角
    'PERSPECTIVE.EXECUTOR',
    'IDENTITY.ORG_ROLE.VIEW', 'IDENTITY.CASE_ROLE.ASSIGN',
  ],
  CASE_ASSISTANT: [
    'DATA.CASE.VIEW_OWN', 'DATA.CASE.VIEW_DETAIL',
    'DATA.BLOCK.BASIC_INFO', 'DATA.BLOCK.SUBJECT', 'DATA.BLOCK.ASSET_CLUE', 'DATA.BLOCK.DOCUMENT',
    'DATA.BLOCK.COLLABORATION',
    // 动作：支撑性
    'ACTION.CASE.EDIT',
    'ACTION.DOC.READ', 'ACTION.DOC.GENERATE',
    'ACTION.TASK.VIEW_OWN', 'ACTION.TASK.CREATE', 'ACTION.TASK.COMPLETE',
    'ACTION.SUBJECT.VIEW',
    'ACTION.ASSET.VIEW', 'ACTION.ASSET.CREATE',
    'ACTION.CLUE.VIEW', 'ACTION.CLUE.CREATE',
    // 视角
    'PERSPECTIVE.SUPPORT',
    'IDENTITY.ORG_ROLE.VIEW',
  ],
  CASE_LITIGATION: [
    'DATA.CASE.VIEW_OWN', 'DATA.CASE.VIEW_DETAIL',
    'DATA.BLOCK.BASIC_INFO', 'DATA.BLOCK.SUBJECT', 'DATA.BLOCK.DOCUMENT',
    'DATA.BLOCK.COLLABORATION', 'DATA.BLOCK.STRATEGY',
    // 动作：诉讼专业
    'ACTION.DOC.READ', 'ACTION.DOC.GENERATE', 'ACTION.DOC.SUBMIT',
    'ACTION.TASK.VIEW_OWN', 'ACTION.TASK.CREATE', 'ACTION.TASK.COMPLETE',
    'ACTION.SUBJECT.VIEW',
    'ACTION.ASSET.VIEW',
    'ACTION.CLUE.VIEW',
    // 流程：程序性
    'PROCESS.CONVERT.LITIGATION',
    // 视角
    'PERSPECTIVE.LITIGATOR',
    'IDENTITY.ORG_ROLE.VIEW',
  ],
  CASE_FINANCE: [
    'DATA.CASE.VIEW_OWN', 'DATA.CASE.VIEW_DETAIL',
    'DATA.BLOCK.BASIC_INFO',
    'DATA.FINANCE.VIEW_FEE', 'DATA.FINANCE.VIEW_PAYMENT', 'DATA.FINANCE.VIEW_SETTLEMENT',
    // 动作：财务
    'ACTION.EXPORT.FINANCE',
    'ACTION.TASK.VIEW_OWN', 'ACTION.TASK.COMPLETE',
    // 视角
    'PERSPECTIVE.FINANCE',
    'IDENTITY.ORG_ROLE.VIEW',
  ],
  CASE_EXTERNAL: [
    'DATA.CASE.VIEW_OWN', 'DATA.CASE.VIEW_DETAIL',
    'DATA.BLOCK.BASIC_INFO',
    // 动作：受控开放
    'ACTION.TASK.VIEW_OWN', 'ACTION.TASK.COMPLETE',
    'ACTION.DOC.READ',
    // 视角
    'PERSPECTIVE.SUPPORT',
  ],
  CASE_READONLY: [
    'DATA.CASE.VIEW_OWN', 'DATA.CASE.VIEW_DETAIL',
    'DATA.BLOCK.BASIC_INFO', 'DATA.BLOCK.SUBJECT',
  ],
}

// ── 数据边界定义 ────────────────────────────────────────────
export type DataScope = 'ALL' | 'TEAM' | 'MANAGED' | 'PARTICIPATED' | 'ASSIGNED' | 'NONE'

export const DATA_SCOPE_LABELS: Record<DataScope, string> = {
  ALL:          '全部案件',
  TEAM:         '团队全部',
  MANAGED:      '负责案件',
  PARTICIPATED: '参与案件',
  ASSIGNED:     '分配案件',
  NONE:         '无',
}

export interface DataBoundary {
  caseScope: DataScope
  blockVisibility: Record<string, boolean>
  financeAccess: boolean
  auditAccess: boolean
  sensitiveAccess: boolean
}

/** 各案件角色的默认数据边界 */
export const DEFAULT_DATA_BOUNDARIES: Record<CaseRoleCode, DataBoundary> = {
  CASE_MANAGER: {
    caseScope: 'ALL',
    blockVisibility: { basicInfo: true, subject: true, assetClue: true, document: true, collaboration: true, auditLog: true, strategy: true },
    financeAccess: true, auditAccess: true, sensitiveAccess: true,
  },
  CASE_LEAD_LAWYER: {
    caseScope: 'PARTICIPATED',
    blockVisibility: { basicInfo: true, subject: true, assetClue: true, document: true, collaboration: true, auditLog: false, strategy: true },
    financeAccess: false, auditAccess: false, sensitiveAccess: false,
  },
  CASE_ASSISTANT: {
    caseScope: 'PARTICIPATED',
    blockVisibility: { basicInfo: true, subject: true, assetClue: true, document: true, collaboration: true, auditLog: false, strategy: false },
    financeAccess: false, auditAccess: false, sensitiveAccess: false,
  },
  CASE_LITIGATION: {
    caseScope: 'PARTICIPATED',
    blockVisibility: { basicInfo: true, subject: true, assetClue: false, document: true, collaboration: true, auditLog: false, strategy: true },
    financeAccess: false, auditAccess: false, sensitiveAccess: false,
  },
  CASE_FINANCE: {
    caseScope: 'PARTICIPATED',
    blockVisibility: { basicInfo: true, subject: false, assetClue: false, document: false, collaboration: false, auditLog: false, strategy: false },
    financeAccess: true, auditAccess: false, sensitiveAccess: false,
  },
  CASE_EXTERNAL: {
    caseScope: 'ASSIGNED',
    blockVisibility: { basicInfo: true, subject: false, assetClue: false, document: false, collaboration: false, auditLog: false, strategy: false },
    financeAccess: false, auditAccess: false, sensitiveAccess: false,
  },
  CASE_READONLY: {
    caseScope: 'PARTICIPATED',
    blockVisibility: { basicInfo: true, subject: true, assetClue: false, document: false, collaboration: false, auditLog: false, strategy: false },
    financeAccess: false, auditAccess: false, sensitiveAccess: false,
  },
}

// ── 审计追责 ────────────────────────────────────────────────
export interface PermAuditEntry {
  id: string
  timestamp: string
  userId: string
  userName: string
  action: string
  permCode: string
  caseId?: string
  detail: string
  result: 'ALLOWED' | 'DENIED' | 'ESCALATED'
}

// ── 权限概览面板 ────────────────────────────────────────────
export type PermPanelTab = 'ORG_ROLES' | 'CASE_ROLES' | 'PERM_MATRIX' | 'DATA_BOUNDARY' | 'AUDIT_TRAIL'

export const PERM_PANEL_TABS: Array<{ key: PermPanelTab; label: string; icon: string; desc: string }> = [
  { key: 'ORG_ROLES',      label: '组织角色',   icon: '🪪', desc: '团队层面的基础权限身份' },
  { key: 'CASE_ROLES',     label: '案件角色',   icon: '📂', desc: '案件内的责任与操作身份' },
  { key: 'PERM_MATRIX',    label: '权限矩阵',   icon: '🔐', desc: '角色与权限点的可维护映射' },
  { key: 'DATA_BOUNDARY',  label: '数据边界',   icon: '🧩', desc: '案件可见范围与区块控制' },
  { key: 'AUDIT_TRAIL',    label: '审计追责',   icon: '📜', desc: '权限操作日志与越权记录' },
]

// ── 风险等级样式 ────────────────────────────────────────────
export const RISK_COLORS: Record<string, string> = {
  LOW:      '#22c55e',
  MEDIUM:   '#f59e0b',
  HIGH:     '#ef4444',
  CRITICAL: '#dc2626',
}

export const RISK_LABELS: Record<string, string> = {
  LOW:      '低',
  MEDIUM:   '中',
  HIGH:     '高',
  CRITICAL: '极高',
}
