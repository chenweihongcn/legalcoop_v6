/**
 * interest-calc-engine.ts — 一般债务利息计算纯函数
 * 从 InterestCalcView.vue 的 performCalcLocal() 中提取，
 * 支持 reactive 实时联动和 performCalcLocal() 共同调用。
 */
import type {
  GeneralInterestConfig,
  CalcPeriodLine,
  RepaymentRecord,
} from '../types/interest-calc'
import {
  LPR_REFORM_DATE,
  PRIVATE_LENDING_NEW_RULE_DATE,
} from '../types/interest-calc'

// ── 利率条目（简化接口，避免依赖 funds.ts） ──
export interface RateEntry {
  effectiveDate: string
  rateValue: number
}

// ── 输入参数 ──
export interface ComputeGeneralInterestInput {
  config: GeneralInterestConfig
  principalTotal: number
  lprEntries: RateEntry[]
  pbocEntries: RateEntry[]
  repayments: RepaymentRecord[]
  /** 起算日兜底值（来自迟延起算日） */
  startDateFallback: string
  /** 计算截止日 */
  asOfDate: string
}

// ── 输出 ──
export interface ComputeGeneralInterestResult {
  total: number
  periods: CalcPeriodLine[]
  /** 概要描述（用于金额行展示） */
  summaryNote: string
}

// ── 辅助函数 ──
function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10)
}

function daysBetween(a: Date, b: Date): number {
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86400000))
}

function findRateInEntries(entries: RateEntry[], dateStr: string): number {
  let result = 0
  for (const r of entries) {
    if (r.effectiveDate <= dateStr) result = r.rateValue; else break
  }
  return result
}

/**
 * 计算一般债务利息（两分法第一部分）
 * 纯同步函数，无 API 依赖，执行时间 < 1ms
 */
export function computeGeneralInterest(input: ComputeGeneralInterestInput): ComputeGeneralInterestResult {
  const { config: gConf, principalTotal, lprEntries, pbocEntries, repayments, startDateFallback, asOfDate } = input

  const empty: ComputeGeneralInterestResult = { total: 0, periods: [], summaryNote: '' }

  const gStartDate = gConf.startDate || startDateFallback
  if (!gStartDate || principalTotal <= 0) return empty

  const gStart = new Date(gStartDate)
  const gEnd = gConf.endDate ? new Date(gConf.endDate) : new Date(asOfDate)
  if (isNaN(gStart.getTime()) || isNaN(gEnd.getTime()) || gEnd <= gStart) return empty

  const isLprFloat = gConf.scheme === 'LPR_MULTIPLE'
  const isAutoLegal = gConf.scheme === 'AUTO_LEGAL'
  const lprMultiple = gConf.lprMultiple || 1
  let fixedDailyRate = 0
  if (gConf.scheme === 'DAILY_RATE') fixedDailyRate = (gConf.dailyRate || 0) / 10000
  else if (gConf.scheme === 'FIXED_ANNUAL') fixedDailyRate = (gConf.annualRate || 0) / 100 / 365

  const autoMul = gConf.autoLegalConfig?.multiple || lprMultiple
  const switchDate = gConf.autoLegalConfig?.switchDate || LPR_REFORM_DATE

  // ── 利率解析 ──
  const resolveAnnualRate = (dateStr: string): { annual: number; note: string } => {
    if (isAutoLegal) {
      if (dateStr < switchDate) {
        const base = findRateInEntries(pbocEntries, dateStr)
        const annual = base * autoMul
        return { annual, note: `PBOC基准${(base * 100).toFixed(2)}%×${autoMul}倍 = ${(annual * 100).toFixed(2)}%` }
      } else {
        const base = findRateInEntries(lprEntries, dateStr)
        const annual = base * autoMul
        return { annual, note: `LPR${(base * 100).toFixed(2)}%×${autoMul}倍 = ${(annual * 100).toFixed(2)}%` }
      }
    } else if (isLprFloat) {
      const base = findRateInEntries(lprEntries, dateStr)
      const annual = base * lprMultiple
      return { annual, note: `年利率 ${(annual * 100).toFixed(2)}%` }
    } else {
      return { annual: fixedDailyRate * 365, note: `年利率 ${(fixedDailyRate * 365 * 100).toFixed(2)}%` }
    }
  }

  // ── 利率上限 ──
  const getRateCap = (dateStr: string): number | null => {
    const cap = gConf.rateCap || 'NONE'
    if (cap === 'NONE') return null
    if (cap === 'FIXED_24PCT') return 0.24
    if (cap === 'FIXED_36PCT') return 0.36
    if (cap === 'CUSTOM') return (gConf.rateCapCustomValue || 0) / 100
    if (cap === 'LPR_4X') {
      const lpr = findRateInEntries(lprEntries, dateStr)
      return lpr * 4
    }
    if (cap === 'AUTO_LEGAL_CAP') {
      if (dateStr >= PRIVATE_LENDING_NEW_RULE_DATE) {
        const lpr = findRateInEntries(lprEntries, dateStr)
        return lpr * 4
      }
      return 0.24
    }
    return null
  }

  // ── 构建切点 ──
  const startStr = fmtDate(gStart), endStr = fmtDate(gEnd)
  const cutPoints = new Set<string>([startStr, endStr])
  if (isLprFloat || isAutoLegal) {
    for (const r of lprEntries) { if (r.effectiveDate > startStr && r.effectiveDate < endStr) cutPoints.add(r.effectiveDate) }
  }
  if (isAutoLegal) {
    for (const r of pbocEntries) { if (r.effectiveDate > startStr && r.effectiveDate < endStr) cutPoints.add(r.effectiveDate) }
    if (switchDate > startStr && switchDate < endStr) cutPoints.add(switchDate)
    if (gConf.rateCap === 'AUTO_LEGAL_CAP' && PRIVATE_LENDING_NEW_RULE_DATE > startStr && PRIVATE_LENDING_NEW_RULE_DATE < endStr) {
      cutPoints.add(PRIVATE_LENDING_NEW_RULE_DATE)
    }
  }
  if (gConf.hasOverdueRate && gConf.contractEndDate && gConf.contractEndDate > startStr && gConf.contractEndDate < endStr) {
    cutPoints.add(gConf.contractEndDate)
  }
  if (gConf.baseReduceMode === 'REDUCE_ON_REPAY') {
    for (const rep of repayments) {
      if (rep.date > startStr && rep.date < endStr && (rep.amount || 0) > 0) cutPoints.add(rep.date)
    }
  }
  const sortedPoints = Array.from(cutPoints).sort()

  // ── 基数计算 ──
  let gBase = principalTotal
  let cumulativeRepay = 0

  // ── 复利 ──
  let compoundAccrued = 0
  let lastCompoundDate = startStr
  const shouldCompound = (from: string, to: string): boolean => {
    if (!gConf.compoundEnabled) return false
    const period = gConf.compoundPeriod || 'MONTHLY'
    const d1 = new Date(from), d2 = new Date(to)
    if (period === 'MONTHLY') return d1.getMonth() !== d2.getMonth() || d1.getFullYear() !== d2.getFullYear()
    if (period === 'QUARTERLY') return Math.floor(d1.getMonth() / 3) !== Math.floor(d2.getMonth() / 3) || d1.getFullYear() !== d2.getFullYear()
    if (period === 'YEARLY') return d1.getFullYear() !== d2.getFullYear()
    return false
  }

  let generalTotal = 0
  const generalPeriods: CalcPeriodLine[] = []
  let firstAnnualNote = ''

  for (let i = 0; i < sortedPoints.length - 1; i++) {
    const from = sortedPoints[i], to = sortedPoints[i + 1]
    if (!from || !to) continue
    const days = daysBetween(new Date(from), new Date(to))
    if (days <= 0) continue

    // 基数递减
    if (gConf.baseReduceMode === 'REDUCE_ON_REPAY') {
      for (const rep of repayments) {
        if (rep.date === from && (rep.amount || 0) > 0) cumulativeRepay += rep.amount || 0
      }
      gBase = Math.max(0, principalTotal - cumulativeRepay)
    }

    // 复利结转
    if (gConf.compoundEnabled && shouldCompound(lastCompoundDate, from)) {
      gBase += compoundAccrued
      generalPeriods.push({
        periodStart: from, periodEnd: from, days: 0, baseAmount: compoundAccrued,
        dailyRate: 0, interestAmount: 0, eventNote: `复利结转 ¥${compoundAccrued.toFixed(2)} 转入本金`,
      })
      compoundAccrued = 0
      lastCompoundDate = from
    }

    // 逾期分段
    const isOverdue = gConf.hasOverdueRate && gConf.contractEndDate && from >= gConf.contractEndDate
    let dailyRate: number, annualDisplay: number, noteText: string
    if (isOverdue && gConf.overdueScheme) {
      if (gConf.overdueScheme === 'FIXED_ANNUAL') {
        const r = (gConf.overdueAnnualRate || 0) / 100
        dailyRate = r / 365; annualDisplay = r; noteText = `逾期年利率 ${(r * 100).toFixed(2)}%`
      } else if (gConf.overdueScheme === 'DAILY_RATE') {
        dailyRate = (gConf.overdueDailyRate || 0) / 10000; annualDisplay = dailyRate * 365; noteText = `逾期日万分之${gConf.overdueDailyRate}`
      } else if (gConf.overdueScheme === 'LPR_MULTIPLE') {
        const { annual, note } = resolveAnnualRate(from)
        const mul = gConf.overdueLprMultiple || 1.5
        dailyRate = annual * mul / 365; annualDisplay = annual * mul; noteText = `逾期 ${note} ×${mul}`
      } else {
        const { annual, note } = resolveAnnualRate(from)
        dailyRate = annual / 365; annualDisplay = annual; noteText = `逾期 ${note}`
      }
    } else {
      const { annual, note } = resolveAnnualRate(from)
      dailyRate = annual / 365; annualDisplay = annual; noteText = note
    }

    // 利率上限校验
    const capRate = getRateCap(from)
    let capNote = ''
    if (capRate != null && annualDisplay > capRate) {
      dailyRate = capRate / 365
      capNote = ` [受限于上限${(capRate * 100).toFixed(2)}%]`
      annualDisplay = capRate
    }

    if (i === 0) firstAnnualNote = noteText

    const interest = Math.round(gBase * dailyRate * days * 100) / 100
    generalTotal += interest
    if (gConf.compoundEnabled) compoundAccrued += interest
    generalPeriods.push({ periodStart: from, periodEnd: to, days, baseAmount: gBase, dailyRate, interestAmount: interest, eventNote: noteText + capNote })
  }

  // 生成概要描述
  const totalDays = daysBetween(gStart, gEnd)
  const summaryNote = firstAnnualNote
    ? `${firstAnnualNote}，${totalDays}天，基数¥${principalTotal.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : ''

  return { total: generalTotal, periods: generalPeriods, summaryNote }
}
