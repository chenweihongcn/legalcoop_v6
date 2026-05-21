/**
 * 利息计算子组件共享类型
 */

/** V1.1 判决模板 */
export interface JudgmentPattern {
  id: string
  code: string
  category: string
  label: string
  description?: string
  rateSourceType: string
  rateTableCode: string
  rateApplyMode: string
  rateSpreadMode: string
  rateSpreadValue: number | null
  segmentRuleType: string
  previewTemplate?: string
}

/** 金额格式化 */
export function money(v: number | string): string {
  const n = Number(v || 0)
  if (Number.isNaN(n)) return '0.00'
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
