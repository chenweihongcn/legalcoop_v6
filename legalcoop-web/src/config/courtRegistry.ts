/**
 * Court registry — common courts in China for case filing.
 * Supports search by name / city / province.
 */

export interface CourtOption {
  code: string
  name: string
  level: 'supreme' | 'high' | 'intermediate' | 'basic'
  province: string
  city?: string
}

export const COURT_REGISTRY: CourtOption[] = [
  // ── 最高人民法院 ──
  { code: 'COURT-ZGFY', name: '最高人民法院', level: 'supreme', province: '北京' },
  // ── 高级人民法院 ──
  { code: 'COURT-BJGJFY', name: '北京市高级人民法院', level: 'high', province: '北京' },
  { code: 'COURT-SHGJFY', name: '上海市高级人民法院', level: 'high', province: '上海' },
  { code: 'COURT-GDGJFY', name: '广东省高级人民法院', level: 'high', province: '广东' },
  { code: 'COURT-JSGJFY', name: '江苏省高级人民法院', level: 'high', province: '江苏' },
  { code: 'COURT-ZJGJFY', name: '浙江省高级人民法院', level: 'high', province: '浙江' },
  { code: 'COURT-SDGJFY', name: '山东省高级人民法院', level: 'high', province: '山东' },
  { code: 'COURT-SCGJFY', name: '四川省高级人民法院', level: 'high', province: '四川' },
  { code: 'COURT-HBGJFY', name: '湖北省高级人民法院', level: 'high', province: '湖北' },
  { code: 'COURT-HNGJFY', name: '湖南省高级人民法院', level: 'high', province: '湖南' },
  { code: 'COURT-FJGJFY', name: '福建省高级人民法院', level: 'high', province: '福建' },
  { code: 'COURT-AHGJFY', name: '安徽省高级人民法院', level: 'high', province: '安徽' },
  { code: 'COURT-HNJFY', name: '河南省高级人民法院', level: 'high', province: '河南' },
  { code: 'COURT-HEBGJFY', name: '河北省高级人民法院', level: 'high', province: '河北' },
  { code: 'COURT-LNGJFY', name: '辽宁省高级人民法院', level: 'high', province: '辽宁' },
  { code: 'COURT-JLGJFY', name: '吉林省高级人民法院', level: 'high', province: '吉林' },
  { code: 'COURT-HLJGJFY', name: '黑龙江省高级人民法院', level: 'high', province: '黑龙江' },
  { code: 'COURT-SXGJFY', name: '山西省高级人民法院', level: 'high', province: '山西' },
  { code: 'COURT-SXNGJFY', name: '陕西省高级人民法院', level: 'high', province: '陕西' },
  { code: 'COURT-CQGJFY', name: '重庆市高级人民法院', level: 'high', province: '重庆' },
  { code: 'COURT-TJGJFY', name: '天津市高级人民法院', level: 'high', province: '天津' },
  { code: 'COURT-GXGJFY', name: '广西壮族自治区高级人民法院', level: 'high', province: '广西' },
  { code: 'COURT-YNGJFY', name: '云南省高级人民法院', level: 'high', province: '云南' },
  { code: 'COURT-GZGJFY', name: '贵州省高级人民法院', level: 'high', province: '贵州' },
  { code: 'COURT-JXGJFY', name: '江西省高级人民法院', level: 'high', province: '江西' },
  { code: 'COURT-GSGJFY', name: '甘肃省高级人民法院', level: 'high', province: '甘肃' },
  { code: 'COURT-NMGJFY', name: '内蒙古自治区高级人民法院', level: 'high', province: '内蒙古' },
  { code: 'COURT-XJGJFY', name: '新疆维吾尔自治区高级人民法院', level: 'high', province: '新疆' },
  { code: 'COURT-XZGJFY', name: '西藏自治区高级人民法院', level: 'high', province: '西藏' },
  { code: 'COURT-QHGJFY', name: '青海省高级人民法院', level: 'high', province: '青海' },
  { code: 'COURT-NXGJFY', name: '宁夏回族自治区高级人民法院', level: 'high', province: '宁夏' },
  { code: 'COURT-HNDSGJFY', name: '海南省高级人民法院', level: 'high', province: '海南' },
  // ── 上海中级人民法院 ──
  { code: 'COURT-SH1ZJ', name: '上海市第一中级人民法院', level: 'intermediate', province: '上海', city: '上海' },
  { code: 'COURT-SH2ZJ', name: '上海市第二中级人民法院', level: 'intermediate', province: '上海', city: '上海' },
  { code: 'COURT-SH3ZJ', name: '上海市第三中级人民法院', level: 'intermediate', province: '上海', city: '上海' },
  { code: 'COURT-SHJRSFY', name: '上海金融法院', level: 'intermediate', province: '上海', city: '上海' },
  { code: 'COURT-SHSHY', name: '上海海事法院', level: 'intermediate', province: '上海', city: '上海' },
  { code: 'COURT-SHZSCQFY', name: '上海知识产权法院', level: 'intermediate', province: '上海', city: '上海' },
  // ── 上海基层法院 ──
  { code: 'COURT-SHHPFY', name: '上海市黄浦区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHXHFY', name: '上海市徐汇区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHCNFY', name: '上海市长宁区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHJAFY', name: '上海市静安区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHPTFY', name: '上海市普陀区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHHKFY', name: '上海市虹口区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHYPFY', name: '上海市杨浦区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHMNFY', name: '上海市闵行区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHBSFY', name: '上海市宝山区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHJDFY', name: '上海市嘉定区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHPDFY', name: '上海市浦东新区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHJSFY', name: '上海市金山区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHSJFY', name: '上海市松江区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHQPFY', name: '上海市青浦区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHFXFY', name: '上海市奉贤区人民法院', level: 'basic', province: '上海', city: '上海' },
  { code: 'COURT-SHCMFY', name: '上海市崇明区人民法院', level: 'basic', province: '上海', city: '上海' },
  // ── 主要城市中级法院 ──
  { code: 'COURT-BJ1ZJ', name: '北京市第一中级人民法院', level: 'intermediate', province: '北京', city: '北京' },
  { code: 'COURT-BJ2ZJ', name: '北京市第二中级人民法院', level: 'intermediate', province: '北京', city: '北京' },
  { code: 'COURT-BJ3ZJ', name: '北京市第三中级人民法院', level: 'intermediate', province: '北京', city: '北京' },
  { code: 'COURT-BJ4ZJ', name: '北京市第四中级人民法院', level: 'intermediate', province: '北京', city: '北京' },
  { code: 'COURT-BJJRSFY', name: '北京金融法院', level: 'intermediate', province: '北京', city: '北京' },
  { code: 'COURT-GZ', name: '广州市中级人民法院', level: 'intermediate', province: '广东', city: '广州' },
  { code: 'COURT-SZ', name: '深圳市中级人民法院', level: 'intermediate', province: '广东', city: '深圳' },
  { code: 'COURT-NJ', name: '南京市中级人民法院', level: 'intermediate', province: '江苏', city: '南京' },
  { code: 'COURT-SZ2', name: '苏州市中级人民法院', level: 'intermediate', province: '江苏', city: '苏州' },
  { code: 'COURT-HZ', name: '杭州市中级人民法院', level: 'intermediate', province: '浙江', city: '杭州' },
  { code: 'COURT-NB', name: '宁波市中级人民法院', level: 'intermediate', province: '浙江', city: '宁波' },
  { code: 'COURT-CD', name: '成都市中级人民法院', level: 'intermediate', province: '四川', city: '成都' },
  { code: 'COURT-CQ1ZJ', name: '重庆市第一中级人民法院', level: 'intermediate', province: '重庆', city: '重庆' },
  { code: 'COURT-WH', name: '武汉市中级人民法院', level: 'intermediate', province: '湖北', city: '武汉' },
  { code: 'COURT-CS', name: '长沙市中级人民法院', level: 'intermediate', province: '湖南', city: '长沙' },
  { code: 'COURT-TJ1ZJ', name: '天津市第一中级人民法院', level: 'intermediate', province: '天津', city: '天津' },
  { code: 'COURT-XA', name: '西安市中级人民法院', level: 'intermediate', province: '陕西', city: '西安' },
  { code: 'COURT-ZZ', name: '郑州市中级人民法院', level: 'intermediate', province: '河南', city: '郑州' },
  { code: 'COURT-JN', name: '济南市中级人民法院', level: 'intermediate', province: '山东', city: '济南' },
  { code: 'COURT-QD', name: '青岛市中级人民法院', level: 'intermediate', province: '山东', city: '青岛' },
  { code: 'COURT-SY', name: '沈阳市中级人民法院', level: 'intermediate', province: '辽宁', city: '沈阳' },
  { code: 'COURT-DL', name: '大连市中级人民法院', level: 'intermediate', province: '辽宁', city: '大连' },
  { code: 'COURT-XM', name: '厦门市中级人民法院', level: 'intermediate', province: '福建', city: '厦门' },
  { code: 'COURT-FZ', name: '福州市中级人民法院', level: 'intermediate', province: '福建', city: '福州' },
  { code: 'COURT-HF', name: '合肥市中级人民法院', level: 'intermediate', province: '安徽', city: '合肥' },
]

/** Debt claim categories — aligned with interest module frozen contract */
export const DEBT_CATEGORIES = [
  { value: 'PRINCIPAL', label: '本金', defaultLabel: '借款本金', amountMode: 'FIXED' as const },
  { value: 'GENERAL_INTEREST_FIXED', label: '一般利息（已确定金额）', defaultLabel: '判决确认一般利息', amountMode: 'FIXED' as const },
  { value: 'GENERAL_INTEREST_FLOATING', label: '一般利息（按利率计算）', defaultLabel: '一般利息', amountMode: 'RATE_CALC' as const },
  { value: 'DOUBLED_DELAY_INTEREST', label: '加倍部分债务利息', defaultLabel: '加倍部分债务利息', amountMode: 'RATE_CALC' as const },
  { value: 'CASE_FEE', label: '诉讼/仲裁费用', defaultLabel: '诉讼/仲裁费用', amountMode: 'FIXED' as const },
  { value: 'PRESERVATION_FEE', label: '保全费用', defaultLabel: '保全费用', amountMode: 'FIXED' as const },
  { value: 'APPRAISAL_FEE', label: '评估费用', defaultLabel: '评估费用', amountMode: 'FIXED' as const },
  { value: 'AUCTION_FEE', label: '拍卖费用', defaultLabel: '拍卖费用', amountMode: 'FIXED' as const },
  { value: 'ANNOUNCEMENT_FEE', label: '公告费用', defaultLabel: '公告费用', amountMode: 'FIXED' as const },
  { value: 'EXECUTION_FEE_ADVANCE', label: '执行垫付费用', defaultLabel: '执行垫付费用', amountMode: 'FIXED' as const },
  { value: 'OTHER_MONEY', label: '其他款项', defaultLabel: '其他款项', amountMode: 'FIXED' as const },
]

/** Rate reference types for interest calculation */
export const RATE_REF_TYPES = [
  { value: 'DOCUMENT', label: '按文书约定' },
  { value: 'LPR', label: '按 LPR' },
  { value: 'BENCHMARK', label: '按贷款基准利率' },
  { value: 'CUSTOM', label: '自定义利率' },
]

/** Related case relationship types */
export const RELATED_CASE_TYPES = [
  { value: 'RESUME_EXEC', label: '恢复执行' },
  { value: 'ADD_CHANGE_DEBTOR', label: '追加/变更被执行人' },
  { value: 'EXEC_TO_BANKRUPT', label: '执转破' },
  { value: 'PARTICIPATE_DISTRIB', label: '参与分配' },
  { value: 'SUBROGATION', label: '代位权' },
  { value: 'REVOCATION', label: '撤销权' },
  { value: 'OBJECTION', label: '执行异议' },
  { value: 'APPEAL', label: '上诉案件' },
  { value: 'RETRIAL', label: '再审案件' },
  { value: 'OTHER', label: '其他' },
]

/** Search courts by keyword */
export function searchCourts(keyword: string, limit = 15): CourtOption[] {
  if (!keyword.trim()) return COURT_REGISTRY.slice(0, limit)
  const kw = keyword.trim().toLowerCase()
  return COURT_REGISTRY
    .filter(c => c.name.includes(kw) || c.province.includes(kw) || (c.city && c.city.includes(kw)))
    .slice(0, limit)
}

/** Court level labels */
export const COURT_LEVEL_LABELS: Record<string, string> = {
  supreme: '最高院', high: '高级', intermediate: '中级', basic: '基层',
}
