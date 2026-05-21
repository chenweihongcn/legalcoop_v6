/**
 * 证件号自动识别主体细分类型
 * 规则来源：统一社会信用代码编码规则 (GB 32100-2015) + 居民身份证号码标准
 */
import type { SubjectTypeLv1, SubjectTypeLv2 } from '../types/subjects'

export interface SubjectIdentifyResult {
  lv1: SubjectTypeLv1
  lv2: SubjectTypeLv2
  label: string
  /** 执行追加提示（仅对可追加类型有值） */
  execAddHint?: string
  /** 识别置信度 */
  confidence: 'HIGH' | 'MEDIUM' | 'LOW'
}

// ── 身份证校验 ──

function isValidBirthDate(s: string): boolean {
  const y = parseInt(s.slice(0, 4))
  const m = parseInt(s.slice(4, 6))
  const d = parseInt(s.slice(6, 8))
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
}

function isIdCard(clean: string): boolean {
  // 15位旧版身份证
  if (/^\d{15}$/.test(clean)) return true
  // 18位新版身份证：17位数字 + 校验码(数字或X)，且第7-14位是合法日期
  if (clean.length === 18 && /^\d{17}[0-9X]$/.test(clean)) {
    return isValidBirthDate(clean.slice(6, 14))
  }
  return false
}

// ── USCC 合法字符集 ──
const USCC_CHARSET = /^[0-9A-HJ-NP-RT-UW-Y]{18}$/

function isUscc(clean: string): boolean {
  return clean.length === 18 && USCC_CHARSET.test(clean)
}

// ── USCC 前两位登记管理部门+机构类别解析 ──

function identifyByUscc(code: string): SubjectIdentifyResult | null {
  if (!isUscc(code)) return null

  const reg = code.slice(0, 2) // 登记管理部门代码 + 机构类别代码
  const enterprisePrefix = code.slice(0, 3) // 企业场景下的关键三位前缀（如 911 / 913）

  // 91 — 工商登记 企业
  if (reg === '91') {
    // 显式前缀分流：911（一人公司/有限责任公司，法人）与 913（个人独资，非法人）必须严格区分。
    if (enterprisePrefix === '911') {
      return {
        lv1: 'LEGAL_PERSON', lv2: 'LP_PROFIT_COMPANY_LTD',
        label: '一人公司（有限责任公司）', confidence: 'HIGH',
        execAddHint: '可追加股东（一人公司举证责任倒置）',
      }
    }
    if (enterprisePrefix === '912') {
      return {
        lv1: 'LEGAL_PERSON', lv2: 'LP_PROFIT_COMPANY_STOCK',
        label: '股份有限公司', confidence: 'HIGH',
      }
    }
    if (enterprisePrefix === '913') {
      return {
        lv1: 'UNINCORPORATED_ORG', lv2: 'UO_SOLE_PROPRIETOR',
        label: '个人独资企业', confidence: 'HIGH',
        execAddHint: '可追加投资人承担无限责任',
      }
    }
    if (enterprisePrefix === '914') {
      return {
        lv1: 'UNINCORPORATED_ORG', lv2: 'UO_PARTNERSHIP_GENERAL',
        label: '合伙企业', confidence: 'HIGH',
        execAddHint: '可追加普通合伙人承担无限连带责任',
      }
    }
    // 其他 91x 工商登记企业
    return {
      lv1: 'LEGAL_PERSON', lv2: 'LP_PROFIT_OTHER',
      label: '企业法人', confidence: 'MEDIUM',
    }
  }

  // 92 — 个体工商户
  if (reg === '92') {
    return {
      lv1: 'UNINCORPORATED_ORG', lv2: 'INDIVIDUAL_BUSINESS',
      label: '个体工商户', confidence: 'HIGH',
      execAddHint: '可追加经营者个人财产',
    }
  }

  // 93 — 农民专业合作社
  if (reg === '93') {
    return {
      lv1: 'LEGAL_PERSON', lv2: 'LP_SPECIAL_COOPERATIVE',
      label: '农民专业合作社', confidence: 'HIGH',
    }
  }

  // 11/12 — 事业单位
  if (reg === '11' || reg === '12') {
    return {
      lv1: 'LEGAL_PERSON', lv2: 'LP_NON_PROFIT_INSTITUTION',
      label: '事业单位法人', confidence: 'HIGH',
    }
  }

  // 51 — 社会团体
  if (reg === '51') {
    return {
      lv1: 'LEGAL_PERSON', lv2: 'LP_NON_PROFIT_SOCIAL_ORG',
      label: '社会团体法人', confidence: 'HIGH',
    }
  }

  // 53 — 基金会
  if (reg === '53') {
    return {
      lv1: 'LEGAL_PERSON', lv2: 'LP_NON_PROFIT_FOUNDATION',
      label: '基金会法人', confidence: 'HIGH',
    }
  }

  // 52 — 民办非企业单位
  if (reg === '52') {
    const cat = code[2]
    if (cat === '1') {
      return {
        lv1: 'LEGAL_PERSON', lv2: 'LP_NON_PROFIT_SOCIAL_SERVICE',
        label: '社会服务机构法人', confidence: 'HIGH',
      }
    }
    if (cat === '2') {
      return {
        lv1: 'UNINCORPORATED_ORG', lv2: 'UO_PARTNERSHIP_GENERAL',
        label: '民办非企业(合伙)', confidence: 'HIGH',
        execAddHint: '可追加合伙人承担连带责任',
      }
    }
    if (cat === '3') {
      return {
        lv1: 'UNINCORPORATED_ORG', lv2: 'UO_OTHER',
        label: '民办非企业(个体)', confidence: 'HIGH',
      }
    }
    return {
      lv1: 'LEGAL_PERSON', lv2: 'LP_NON_PROFIT_SOCIAL_SERVICE',
      label: '民办非企业单位', confidence: 'MEDIUM',
    }
  }

  // 其他 USCC 前缀 — 默认法人
  return {
    lv1: 'LEGAL_PERSON', lv2: 'LP_PROFIT_OTHER',
    label: '组织(待确认)', confidence: 'LOW',
  }
}

// ── 主入口 ──

/**
 * 根据证件号码自动识别主体细分类型
 * @param rawCode 身份证号或统一社会信用代码（原始输入）
 * @returns 识别结果，无法识别时返回 null
 */
export function identifySubjectType(rawCode: string): SubjectIdentifyResult | null {
  if (!rawCode) return null
  const clean = rawCode.replace(/\s/g, '').toUpperCase()

  // 先检测身份证
  if (isIdCard(clean)) {
    return {
      lv1: 'NATURAL_PERSON',
      lv2: 'NP_ADULT',
      label: '自然人',
      confidence: clean.length === 18 ? 'HIGH' : 'MEDIUM',
    }
  }

  // 再检测 USCC
  return identifyByUscc(clean)
}

// ── 标签颜色工具 ──

export type SubjectTagColor = 'blue' | 'green' | 'orange' | 'amber'

export function getSubjectTagColor(lv1: SubjectTypeLv1, lv2?: SubjectTypeLv2): SubjectTagColor {
  if (lv2 === 'INDIVIDUAL_BUSINESS') return 'amber'
  switch (lv1) {
    case 'NATURAL_PERSON': return 'blue'
    case 'LEGAL_PERSON': return 'green'
    case 'UNINCORPORATED_ORG': return 'orange'
  }
}

export const SUBJECT_TAG_STYLES: Record<SubjectTagColor, { bg: string; color: string }> = {
  blue:   { bg: '#dbeafe', color: '#1d4ed8' },
  green:  { bg: '#dcfce7', color: '#15803d' },
  orange: { bg: '#ffedd5', color: '#c2410c' },
  amber:  { bg: '#fef3c7', color: '#b45309' },
}
