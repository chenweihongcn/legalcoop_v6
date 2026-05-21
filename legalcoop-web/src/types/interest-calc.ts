/**
 * interest-calc.ts — 利息计算引擎前端类型体系
 * 金额结构 · 回款冲抵 · 迟延履行 · 暂停事件 · LPR参数
 */

// ── 录入模式（已废弃，保留类型以兼容旧调用） ──
/** @deprecated 已砍掉三模式切换，全功能单模式 */
export type InputMode = 'QUICK' | 'STANDARD' | 'PROFESSIONAL'

/** @deprecated 已砍掉三模式切换 */
export const INPUT_MODE_META: Record<InputMode, { label: string; icon: string; desc: string }> = {
  QUICK:        { label: '极速模式', icon: '⚡', desc: '录入关键金额，快速建立框架' },
  STANDARD:     { label: '标准模式', icon: '📊', desc: '拆分各构成项，配置基数关系' },
  PROFESSIONAL: { label: '专业模式', icon: '🔬', desc: '完整规则链 · 回款冲抵 · 暂停事件 · 时间轴明细' },
}

// ── 金额构成项类别 ──
// Unified superset: covers both InterestCalcView and FundTabView claim categories
export type AmountCategory =
  | 'PRINCIPAL'                     // 本金
  | 'GENERAL_INTEREST_FIXED'        // 一般利息（固定）
  | 'GENERAL_INTEREST_FLOATING'     // 一般利息（浮动/按利率）
  | 'PENALTY'                       // 违约金
  | 'CASE_FEE'                      // 诉讼/仲裁费
  | 'PRESERVATION_FEE'              // 保全费
  | 'APPRAISAL_FEE'                 // 评估费（原 EVALUATION_FEE）
  | 'AUCTION_FEE'                   // 拍卖费
  | 'ANNOUNCEMENT_FEE'              // 公告费
  | 'EXECUTION_FEE_ADVANCE'         // 执行费垫付
  | 'LAWYER_FEE'                    // 律师费
  | 'DELAY_INTEREST'                // 迟延履行利息（系统计算）
  | 'OTHER_MONEY'                   // 其他（原 OTHER）

/** @deprecated Use GENERAL_INTEREST_FLOATING */
export type AmountCategoryLegacy = 'GENERAL_INTEREST_FLOAT' | 'EVALUATION_FEE' | 'OTHER'

export const AMOUNT_CATEGORY_LABELS: Record<AmountCategory, string> = {
  PRINCIPAL:               '本金',
  GENERAL_INTEREST_FIXED:  '一般利息（固定）',
  GENERAL_INTEREST_FLOATING: '一般利息（浮动）',
  PENALTY:                 '违约金',
  CASE_FEE:                '诉讼/仲裁费',
  PRESERVATION_FEE:        '保全费',
  APPRAISAL_FEE:           '评估费',
  AUCTION_FEE:             '拍卖费',
  ANNOUNCEMENT_FEE:        '公告费',
  EXECUTION_FEE_ADVANCE:   '执行费垫付',
  LAWYER_FEE:              '律师费',
  DELAY_INTEREST:          '迟延履行利息',
  OTHER_MONEY:             '其他',
}

/** Map legacy category codes to canonical ones */
export function normalizeCategory(cat: string): AmountCategory {
  const map: Record<string, AmountCategory> = {
    GENERAL_INTEREST_FLOAT: 'GENERAL_INTEREST_FLOATING',
    EVALUATION_FEE: 'APPRAISAL_FEE',
    OTHER: 'OTHER_MONEY',
  }
  return (map[cat] || cat) as AmountCategory
}

// ── 金额值类型 ──
export type AmountValueType = 'EXACT' | 'ESTIMATE'

// ── 金额行数据来源模式 ──
export type AmountSourceMode = 'MANUAL' | 'ENGINE'

// ── 金额行来源追溯类型 ──
export type TitleSourceType = 'CONTRACT_CLAUSE' | 'JUDGMENT' | 'ARBITRATION' | 'NOTARIZATION' | 'SYSTEM_RULE' | 'MANUAL_ADJUSTMENT'

export const TITLE_SOURCE_TYPE_LABELS: Record<TitleSourceType, string> = {
  CONTRACT_CLAUSE: '合同条款',
  JUDGMENT: '裁判文书',
  ARBITRATION: '仲裁裁决',
  NOTARIZATION: '公证文书',
  SYSTEM_RULE: '系统规则',
  MANUAL_ADJUSTMENT: '人工调整',
}

export interface SourceReference {
  sourceType?: TitleSourceType
  docNo?: string
  clause?: string
  note?: string
}

// ── 金额构成项（前端状态） ──
export interface AmountLineItem {
  id: string
  category: AmountCategory
  label: string
  amount: number            // 统一为 number（手填值，始终保留）
  valueType: AmountValueType
  inDelayBase: boolean      // 是否进入迟延履行利息基数
  rateBasis?: string        // 利率来源标识（如 LPR_1Y）
  rateValue?: number        // 利率数值
  startDate?: string        // 起算日（逐项可配）
  note: string
  sortOrder: number
  /** 数据来源模式：MANUAL=手动输入, ENGINE=引擎自动计算 */
  sourceMode: AmountSourceMode
  /** 引擎自动计算金额（仅运行时，不持久化） */
  autoCalcAmount?: number
  /** 引擎计算概要说明（仅运行时） */
  autoCalcNote?: string
  /** §10.3.1 来源追溯：执行依据类型 */
  titleSourceType?: TitleSourceType | null
  /** §10.3.1 来源追溯：执行依据文号 */
  titleSourceNo?: string | null
  /** §10.3.1 来源追溯：结构化来源引用 */
  sourceReference?: SourceReference
}

// ── 迟延履行利息起算配置 ──
export interface DelayInterestStartConfig {
  /** 推导模式：自动推导 | 手工指定 */
  deriveMode: 'AUTO' | 'MANUAL'
  /** 文书生效日 */
  effectiveDate: string
  /** 自动履行期天数（如15天、10天） */
  autoFulfillDays: number
  /** 履行期限届满日（可由 effectiveDate + autoFulfillDays 推导） */
  fulfillmentDeadline: string
  /** 迟延履行利息起算日（= fulfillmentDeadline 次日） */
  delayStartDate: string
}

// ── 迟延履行利率方案 ──
export type DelayRateScheme = 'DAILY_RATE' | 'LPR_MULTIPLE' | 'FIXED_ANNUAL' | 'TABLE_FLOAT' | 'SNAPSHOT_LOCK' | 'SEGMENT_SWITCH' | 'AUTO_LEGAL'

export interface DelayInterestRateConfig {
  scheme: DelayRateScheme
  /** DAILY_RATE模式: 日万分之X */
  dailyRate?: number
  /** LPR_MULTIPLE模式: 倍数 */
  lprMultiple?: number
  /** LPR_MULTIPLE模式: LPR口径 */
  lprTenor?: 'LPR_1Y' | 'LPR_5Y'
  /** FIXED_ANNUAL模式: 年化利率 */
  annualRate?: number
  // V1.1 fields
  rateSourceType?: string
  rateTableCode?: string
  rateApplyMode?: string
  rateSpreadMode?: string
  rateSpreadValue?: number | null
  rateLockedValue?: number | null
  segmentSwitchDate?: string
  segmentBeforeConfig?: Record<string, unknown> | null
  segmentAfterConfig?: Record<string, unknown> | null
  judgmentPatternCode?: string
}

// ── 两分法：一般债务利息配置 ──
export interface GeneralInterestConfig {
  /** 利率方案（复用 DelayRateScheme） */
  scheme: DelayRateScheme
  dailyRate?: number
  lprMultiple?: number
  lprTenor?: 'LPR_1Y' | 'LPR_5Y'
  annualRate?: number
  rateSourceType?: string
  rateTableCode?: string
  rateApplyMode?: string
  rateSpreadMode?: string
  rateSpreadValue?: number | null
  rateLockedValue?: number | null
  segmentSwitchDate?: string
  segmentBeforeConfig?: Record<string, unknown> | null
  segmentAfterConfig?: Record<string, unknown> | null
  judgmentPatternCode?: string
  /** 起算日 */
  startDate?: string
  /** 截止日（留空 = 计算截止日） */
  endDate?: string
  /** 利率上限 */
  rateCap?: RateCapMode
  rateCapCustomValue?: number
  /** 计息方式 */
  calcMethod?: InterestCalcMethod
  /** 基数递减模式 */
  baseReduceMode?: BaseReduceMode
  /** 复利 */
  compoundEnabled?: boolean
  compoundPeriod?: 'MONTHLY' | 'QUARTERLY' | 'YEARLY'
  /** 逾期利率分段 */
  hasOverdueRate?: boolean
  /** 合同到期日（分段点） */
  contractEndDate?: string
  /** 逾期利率方案 */
  overdueScheme?: DelayRateScheme
  overdueAnnualRate?: number
  overdueLprMultiple?: number
  overdueDailyRate?: number
  /** AUTO_LEGAL配置 */
  autoLegalConfig?: AutoLegalConfig
}

// ── 两分法：加倍部分债务利息（法释〔2014〕8号） ──
/** 法定固定日万分之1.75，不可修改 */
export const DOUBLE_INTEREST_DAILY_RATE = 1.75 // 万分之

/**
 * 加倍基数自动规则：
 * - AUTO_INCLUDE：自动纳入加倍基数（本金、诉讼费、保全费、违约金、评估费、拍卖费、公告费）
 * - AUTO_EXCLUDE：自动排除（一般利息、迟延利息）
 * - MANUAL_DEFAULT_EXCLUDE：默认排除，但可手动勾选（律师费、执行费垫付）
 * - AUTO_EXCLUDE_ALWAYS：其他类别默认排除
 */
export type DoubleBaseRule = 'AUTO_INCLUDE' | 'AUTO_EXCLUDE' | 'MANUAL_DEFAULT_EXCLUDE'

export const DOUBLE_BASE_RULES: Record<AmountCategory, DoubleBaseRule> = {
  PRINCIPAL:                'AUTO_INCLUDE',
  CASE_FEE:                 'AUTO_INCLUDE',
  PRESERVATION_FEE:         'AUTO_INCLUDE',
  PENALTY:                  'AUTO_INCLUDE',
  APPRAISAL_FEE:            'AUTO_INCLUDE',
  AUCTION_FEE:              'AUTO_INCLUDE',
  ANNOUNCEMENT_FEE:         'AUTO_INCLUDE',
  GENERAL_INTEREST_FIXED:   'AUTO_EXCLUDE',
  GENERAL_INTEREST_FLOATING:'AUTO_EXCLUDE',
  DELAY_INTEREST:           'AUTO_EXCLUDE',
  LAWYER_FEE:               'MANUAL_DEFAULT_EXCLUDE',
  EXECUTION_FEE_ADVANCE:    'MANUAL_DEFAULT_EXCLUDE',
  OTHER_MONEY:              'AUTO_EXCLUDE',
}

// ── 回款冲抵目标 ──
export type OffsetTarget = AmountCategory

export interface RepaymentRecord {
  id: string
  date: string
  amount: number
  /** 冲抵模式：自动 | 手工 */
  offsetMode: 'AUTO' | 'MANUAL'
  /** 手工模式下的冲抵明细 */
  offsets: RepaymentOffset[]
  note: string
}

export interface RepaymentOffset {
  target: OffsetTarget
  amount: number
}

// ── 默认冲抵顺序 ──
export const DEFAULT_OFFSET_ORDER: OffsetTarget[] = [
  'CASE_FEE',
  'PRESERVATION_FEE',
  'APPRAISAL_FEE',
  'AUCTION_FEE',
  'ANNOUNCEMENT_FEE',
  'EXECUTION_FEE_ADVANCE',
  'LAWYER_FEE',
  'GENERAL_INTEREST_FIXED',
  'GENERAL_INTEREST_FLOATING',
  'PENALTY',
  'PRINCIPAL',
  'OTHER_MONEY',
  // DELAY_INTEREST 不进入默认自动冲抵——受更严格规则约束
]

// ── 时间轴事件（暂停/终止/恢复） ──
export type TimelineEventType = 'SUSPEND' | 'TERMINATE' | 'RESUME' | 'OTHER_INTERRUPT'

export const TIMELINE_EVENT_LABELS: Record<TimelineEventType, string> = {
  SUSPEND:         '暂停执行',
  TERMINATE:       '终止执行',
  RESUME:          '恢复执行',
  OTHER_INTERRUPT: '其他中断',
}

export interface TimelineEvent {
  id: string
  type: TimelineEventType
  startDate: string
  endDate?: string
  /** 是否暂停迟延履行利息计算 */
  pauseDelayInterest: boolean
  reason: string
  note: string
}

// ── 计算结果 ──
export interface CalcPeriodLine {
  periodStart: string
  periodEnd: string
  days: number
  baseAmount: number
  dailyRate: number
  interestAmount: number
  eventNote?: string
}

export interface CalcResultSummary {
  /** 各构成项小计 */
  principalTotal: number
  generalInterestTotal: number
  penaltyTotal: number
  feesTotal: number
  otherTotal: number
  /** 迟延履行利息（系统计算）— 兼容旧格式合计 */
  delayInterestTotal: number
  /** 两分法：一般债务利息合计 */
  generalDebtInterestTotal?: number
  /** 两分法：加倍部分债务利息合计 */
  doubleInterestTotal?: number
  /** 已回款合计 */
  totalPaid: number
  /** 总应收 = 各项合计 */
  grandTotal: number
  /** 剩余未清 = 总应收 - 已回款 */
  outstandingTotal: number
  /** 是否含预估值 */
  hasEstimates: boolean
  /** 计算截止日 */
  asOfDate: string
}

export interface CalcResultDetail {
  summary: CalcResultSummary
  /** 兼容旧格式：合并所有迟延利息期间 */
  delayPeriods: CalcPeriodLine[]
  /** 两分法：一般债务利息分段 */
  generalInterestPeriods?: CalcPeriodLine[]
  /** 两分法：加倍部分债务利息分段 */
  doubleInterestPeriods?: CalcPeriodLine[]
  /** 回款冲抵后各项剩余 */
  outstandingBreakdown: Array<{
    category: AmountCategory
    label: string
    original: number
    paid: number
    outstanding: number
    valueType: AmountValueType
  }>
}

// ── 利息计算器完整状态（前端聚合） ──
export interface InterestCalcState {
  caseId: string
  inputMode: InputMode
  /** 金额构成项 */
  amountLines: AmountLineItem[]
  /** 迟延履行起算配置 */
  delayStartConfig: DelayInterestStartConfig
  /** 迟延履行利率配置（兼容旧单一模式） */
  delayRateConfig: DelayInterestRateConfig
  /** 两分法：一般债务利息配置 */
  generalInterestConfig?: GeneralInterestConfig
  /** 回款记录 */
  repayments: RepaymentRecord[]
  /** 时间轴事件 */
  timelineEvents: TimelineEvent[]
  /** 最新计算结果 */
  latestResult: CalcResultDetail | null
  /** 计算截止日 */
  calcAsOfDate: string
}

// ── LPR 利率维护 ──
export interface LprRateEntry {
  id?: string
  indexCode: 'LPR_1Y' | 'LPR_5Y'
  effectiveDate: string
  rateValue: number       // 百分比值，如3.85
  sourceLabel?: string
}

export const LPR_INDEX_LABELS: Record<string, string> = {
  LPR_1Y: '一年期LPR',
  LPR_5Y: '五年期以上LPR',
}

// ── 利率上限模式 ──
export type RateCapMode = 'NONE' | 'LPR_4X' | 'FIXED_24PCT' | 'FIXED_36PCT' | 'AUTO_LEGAL_CAP' | 'CUSTOM'

export const RATE_CAP_LABELS: Record<RateCapMode, string> = {
  NONE:           '无上限',
  LPR_4X:         'LPR四倍（2020.08.20后民间借贷）',
  FIXED_24PCT:    '年利率24%（2020.08.20前民间借贷）',
  FIXED_36PCT:    '年利率36%（自然债务区间）',
  AUTO_LEGAL_CAP: '自动适用法定上限',
  CUSTOM:         '自定义上限',
}

// ── 计息方式 ──
export type InterestCalcMethod = 'DAILY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY'

export const INTEREST_CALC_METHOD_LABELS: Record<InterestCalcMethod, string> = {
  DAILY:     '按日计息',
  MONTHLY:   '按月计息',
  QUARTERLY: '按季计息',
  YEARLY:    '按年计息',
}

// ── 一般利息基数递减模式 ──
export type BaseReduceMode = 'FIXED' | 'REDUCE_ON_REPAY'

export const BASE_REDUCE_MODE_LABELS: Record<BaseReduceMode, string> = {
  FIXED:            '固定基数（不递减）',
  REDUCE_ON_REPAY:  '随回款递减',
}

// ── 违约金计算模式 ──
export type PenaltyCalcMode = 'FIXED' | 'DAILY_RATE' | 'PERCENTAGE'

export const PENALTY_CALC_MODE_LABELS: Record<PenaltyCalcMode, string> = {
  FIXED:      '固定金额',
  DAILY_RATE: '日万分比 × 天数 × 基数',
  PERCENTAGE: '总额百分比',
}

// ── PBOC贷款基准利率分档 ──
export type PbocLoanTenor =
  | 'PBOC_LOAN_6M'
  | 'PBOC_LOAN_1Y'
  | 'PBOC_LOAN_1_3Y'
  | 'PBOC_LOAN_3_5Y'
  | 'PBOC_LOAN_5Y_PLUS'

export const PBOC_LOAN_TENOR_LABELS: Record<PbocLoanTenor, string> = {
  PBOC_LOAN_6M:      '六个月以内（含）',
  PBOC_LOAN_1Y:      '一年以内（含）',
  PBOC_LOAN_1_3Y:    '一至三年（含）',
  PBOC_LOAN_3_5Y:    '三至五年（含）',
  PBOC_LOAN_5Y_PLUS: '五年以上',
}

// ── AUTO_LEGAL 利率自动切换配置 ──
export interface AutoLegalConfig {
  /** PBOC贷款基准利率分档（2019.08.20前段适用） */
  pbocTenor: PbocLoanTenor
  /** LPR口径（2019.08.20后段适用） */
  lprTenor: 'LPR_1Y' | 'LPR_5Y'
  /** 倍数（如1.0=同期、1.3=1.3倍） */
  multiple: number
  /** 利率体系切换日（默认2019-08-20） */
  switchDate: string
}

// ── 案件类型 ──
export type CaseType =
  | 'PRIVATE_LENDING'
  | 'FINANCIAL_LOAN'
  | 'SALES_CONTRACT'
  | 'LABOR_DISPUTE'
  | 'CONSTRUCTION'
  | 'REAL_ESTATE'
  | 'TORT'
  | 'OTHER'

export interface CaseTypeTemplate {
  type: CaseType
  label: string
  icon: string
  /** 默认利率方案 */
  defaultScheme: DelayRateScheme
  /** 默认利率上限 */
  defaultRateCap: RateCapMode
  /** 默认年利率（FIXED_ANNUAL方案时） */
  defaultAnnualRate?: number
  /** 默认倍数（LPR_MULTIPLE / AUTO_LEGAL） */
  defaultMultiple?: number
  /** 是否默认启用复利 */
  compoundDefault?: boolean
  /** 默认复利周期 */
  compoundPeriod?: 'MONTHLY' | 'QUARTERLY' | 'YEARLY'
  /** 默认费用项类别 */
  defaultCategories: AmountCategory[]
  /** 提示文案 */
  hint: string
}

export const CASE_TYPE_TEMPLATES: CaseTypeTemplate[] = [
  {
    type: 'PRIVATE_LENDING', label: '民间借贷', icon: '🤝',
    defaultScheme: 'AUTO_LEGAL', defaultRateCap: 'AUTO_LEGAL_CAP',
    defaultMultiple: 1, compoundDefault: false,
    defaultCategories: ['PRINCIPAL', 'GENERAL_INTEREST_FIXED', 'CASE_FEE', 'LAWYER_FEE'],
    hint: '适用民间借贷司法解释，利率上限自动校验',
  },
  {
    type: 'FINANCIAL_LOAN', label: '金融借款', icon: '🏦',
    defaultScheme: 'TABLE_FLOAT', defaultRateCap: 'NONE',
    compoundDefault: true, compoundPeriod: 'QUARTERLY',
    defaultCategories: ['PRINCIPAL', 'GENERAL_INTEREST_FLOATING', 'PENALTY', 'CASE_FEE', 'PRESERVATION_FEE'],
    hint: '银行/金融机构贷款，支持复利和浮动利率',
  },
  {
    type: 'SALES_CONTRACT', label: '买卖合同', icon: '📦',
    defaultScheme: 'LPR_MULTIPLE', defaultRateCap: 'NONE',
    defaultMultiple: 1, compoundDefault: false,
    defaultCategories: ['PRINCIPAL', 'PENALTY', 'CASE_FEE'],
    hint: '货款纠纷，逾期付款违约金',
  },
  {
    type: 'LABOR_DISPUTE', label: '劳动争议', icon: '👷',
    defaultScheme: 'FIXED_ANNUAL', defaultRateCap: 'NONE',
    defaultAnnualRate: 0, compoundDefault: false,
    defaultCategories: ['PRINCIPAL', 'CASE_FEE'],
    hint: '工资/赔偿金/经济补偿，通常无约定利率',
  },
  {
    type: 'CONSTRUCTION', label: '建设工程', icon: '🏗️',
    defaultScheme: 'AUTO_LEGAL', defaultRateCap: 'NONE',
    defaultMultiple: 1, compoundDefault: false,
    defaultCategories: ['PRINCIPAL', 'GENERAL_INTEREST_FLOATING', 'CASE_FEE', 'APPRAISAL_FEE'],
    hint: '工程款纠纷，常涉及鉴定评估费',
  },
  {
    type: 'REAL_ESTATE', label: '房屋买卖', icon: '🏠',
    defaultScheme: 'AUTO_LEGAL', defaultRateCap: 'NONE',
    defaultMultiple: 1, compoundDefault: false,
    defaultCategories: ['PRINCIPAL', 'PENALTY', 'CASE_FEE', 'PRESERVATION_FEE'],
    hint: '房产交易纠纷',
  },
  {
    type: 'TORT', label: '侵权赔偿', icon: '⚖️',
    defaultScheme: 'FIXED_ANNUAL', defaultRateCap: 'NONE',
    defaultAnnualRate: 0, compoundDefault: false,
    defaultCategories: ['PRINCIPAL', 'CASE_FEE'],
    hint: '人身/财产损害赔偿',
  },
  {
    type: 'OTHER', label: '其他', icon: '📋',
    defaultScheme: 'FIXED_ANNUAL', defaultRateCap: 'NONE',
    compoundDefault: false,
    defaultCategories: ['PRINCIPAL'],
    hint: '自定义配置所有参数',
  },
]

// ── LPR改革关键日期 ──
/** LPR改革日期：2019年8月20日，之前用PBOC贷款基准利率，之后用LPR */
export const LPR_REFORM_DATE = '2019-08-20'
/** 民间借贷新规生效日：2020年8月20日，之后利率上限改为LPR四倍 */
export const PRIVATE_LENDING_NEW_RULE_DATE = '2020-08-20'
/** 民法典施行日 */
export const CIVIL_CODE_DATE = '2021-01-01'
