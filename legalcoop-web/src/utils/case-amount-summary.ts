import type { CaseAmountSummaryDisplay, CaseAmountSummarySnapshot, CaseDetailDTO } from '../types/cases'

interface ClaimAmountLike {
  category?: unknown
  itemCode?: unknown
  code?: unknown
  amount?: unknown
}

export interface ResolvedCaseAmountSummary {
  principalAmount: number | null
  interestAmount: number | null
  penaltyAmount: number | null
  delayInterestAmount: number | null
  otherFeeAmount: number | null
  executionTotalAmount: number | null
  calculationBaseDate: string | null
  amountSourceType: string | null
  amountSourceNote: string | null
  amountSummary: CaseAmountSummarySnapshot | null
}

export interface CaseAmountSummaryLike {
  principalAmount?: unknown
  executionTotalAmount?: unknown
  amountSummary?: unknown
}

function parseObjectLike(value: unknown): Record<string, any> {
  if (!value) return {}
  if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>
  if (typeof value !== 'string') return {}
  try {
    const parsed = JSON.parse(value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, any> : {}
  } catch {
    return {}
  }
}

function numericOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const normalized = typeof value === 'string' ? value.trim() : value
  if (normalized === '') return null
  const num = Number(normalized)
  return Number.isFinite(num) ? num : null
}

function firstNumeric(...values: unknown[]): number | null {
  for (const value of values) {
    const num = numericOrNull(value)
    if (num !== null) return num
  }
  return null
}

function firstText(...values: unknown[]): string | null {
  for (const value of values) {
    if (value === null || value === undefined) continue
    const text = String(value).trim()
    if (text) return text
  }
  return null
}

function normalizeCategory(value: unknown): string {
  return String(value || '').trim().toUpperCase()
}

function sumClaimAmounts(items: ClaimAmountLike[], categories: string[]): number | null {
  const expected = new Set(categories.map(normalizeCategory))
  let matched = false
  let total = 0
  for (const item of items) {
    const category = normalizeCategory(item.category ?? item.itemCode ?? item.code)
    if (!expected.has(category)) continue
    const amount = numericOrNull(item.amount)
    if (amount === null) continue
    matched = true
    total += amount
  }
  return matched ? total : null
}

function sumNumbers(values: Array<number | null>): number | null {
  const resolved = values.filter((value): value is number => value !== null)
  if (!resolved.length) return null
  return resolved.reduce((sum, value) => sum + value, 0)
}

export function resolveCaseExecutionTotalAmount(summaryLike: CaseAmountSummaryLike | null | undefined): number | null {
  const amountSummary = parseObjectLike(summaryLike?.amountSummary) as CaseAmountSummarySnapshot
  const amountSummaryDisplay: CaseAmountSummaryDisplay | null = amountSummary?.display && typeof amountSummary.display === 'object'
    ? amountSummary.display as CaseAmountSummaryDisplay
    : null
  return firstNumeric(
    summaryLike?.executionTotalAmount,
    amountSummaryDisplay?.executionTotalAmount,
    summaryLike?.principalAmount,
  )
}

export function resolveCaseAmountSummary(detail: CaseDetailDTO | null | undefined): ResolvedCaseAmountSummary {
  const stageData = parseObjectLike(detail?.stageData)
  const intakeFallback = parseObjectLike(stageData.intakeFallback)
  const stageAmountSummary = parseObjectLike(stageData.amountLedger) as CaseAmountSummarySnapshot
  const amountSummary = (detail?.amountSummary || stageAmountSummary || null) as CaseAmountSummarySnapshot | null
  const amountSummaryDisplay: CaseAmountSummaryDisplay | null = amountSummary?.display && typeof amountSummary.display === 'object'
    ? amountSummary.display as CaseAmountSummaryDisplay
    : null
  const claimItems = Array.isArray(detail?.claimItems)
    ? detail.claimItems as unknown as ClaimAmountLike[]
    : Array.isArray(stageData.claimItems)
      ? stageData.claimItems as ClaimAmountLike[]
      : Array.isArray(intakeFallback.claimItems)
        ? intakeFallback.claimItems as ClaimAmountLike[]
        : []

  const principalAmount = firstNumeric(
    amountSummaryDisplay?.principalAmount,
    detail?.principalAmount,
    stageData.principalAmount,
    sumClaimAmounts(claimItems, ['PRINCIPAL', 'BASE_AMOUNT']),
  )
  const interestAmount = firstNumeric(
    amountSummaryDisplay?.interestAmount,
    detail?.interestAmount,
    stageData.interestAmount,
    sumClaimAmounts(claimItems, ['GENERAL_INTEREST_FIXED', 'GENERAL_INTEREST_FLOATING', 'GENERAL_INTEREST_FLOAT', 'SIMPLE_INTEREST', 'RATE_INTEREST', 'INTEREST', 'OVERDUE_INTEREST', 'OVERDUE_INTEREST_FIXED', 'OVERDUE_INTEREST_FLOATING', 'PENALTY_INTEREST']),
  )
  const penaltyAmount = firstNumeric(
    amountSummaryDisplay?.penaltyAmount,
    detail?.penaltyAmount,
    stageData.penaltyAmount,
    sumClaimAmounts(claimItems, ['PENALTY']),
  )
  const delayInterestAmount = firstNumeric(
    amountSummaryDisplay?.delayInterestAmount,
    detail?.delayInterestAmount,
    stageData.delayInterestAmount,
    stageData.delayInterest,
    stageData.latePaymentInterest,
    sumClaimAmounts(claimItems, ['DELAY_INTEREST', 'DOUBLED_DELAY_INTEREST']),
  )
  const otherFeeAmount = firstNumeric(
    amountSummaryDisplay?.otherFeeAmount,
    detail?.otherFeeAmount,
    stageData.otherFeeAmount,
    stageData.otherFees,
    stageData.otherExpense,
    sumClaimAmounts(claimItems, ['OTHER_MONEY', 'OTHER', 'OTHER_FEE', 'CASE_FEE', 'LITIGATION_FEE', 'ARBITRATION_FEE', 'PRESERVATION_FEE', 'APPRAISAL_FEE', 'EVALUATION_FEE', 'AUCTION_FEE', 'ANNOUNCEMENT_FEE', 'EXECUTION_FEE_ADVANCE', 'EXECUTION_FEE', 'LAWYER_FEE']),
  )
  const executionTotalAmount = firstNumeric(
    amountSummaryDisplay?.executionTotalAmount,
    detail?.executionTotalAmount,
    stageData.executionTotalAmount,
    sumNumbers([principalAmount, interestAmount, penaltyAmount, delayInterestAmount, otherFeeAmount]),
  )

  return {
    principalAmount,
    interestAmount,
    penaltyAmount,
    delayInterestAmount,
    otherFeeAmount,
    executionTotalAmount,
    calculationBaseDate: firstText(amountSummaryDisplay?.calculationBaseDate, detail?.calculationBaseDate, stageData.calculationBaseDate),
    amountSourceType: firstText(detail?.amountSourceType, amountSummary?.sourceType, stageData.amountSourceType),
    amountSourceNote: firstText(detail?.amountSourceNote, amountSummary?.sourceNote, stageData.amountSourceNote),
    amountSummary,
  }
}