/**
 * 主体模型最终版（字段级）— 对齐《民法典》三大分类
 *
 * 五层结构：
 * 1. subject_profile  — 团队级主体主档
 * 2. case_subject_relation — 案件级主体关系
 * 3. identity anchor    — 强/中/弱锚点
 * 4. 扩展 JSON           — aliases / contacts / addresses
 * 5. 审计字段            — source / verified / confidence
 */

// ══════════════════════════════════════
// A. 主体类型一级 —— 民法典三分法
// ══════════════════════════════════════
export type SubjectTypeLv1 =
  | 'NATURAL_PERSON'       // 自然人
  | 'LEGAL_PERSON'         // 法人
  | 'UNINCORPORATED_ORG'   // 非法人组织

/** @deprecated 旧别名—兼容过渡期 */
export type SubjectType = SubjectTypeLv1

// ── 主体类型二级 ──
export type SubjectTypeLv2 =
  // 自然人
  | 'NP_ADULT'             // 完全民事行为能力人
  | 'NP_MINOR'             // 限制民事行为能力人（未成年）
  | 'NP_INCAPACITATED'     // 无民事行为能力人
  // 法人 — 营利法人
  | 'LP_PROFIT_COMPANY_LTD'       // 有限责任公司
  | 'LP_PROFIT_COMPANY_STOCK'     // 股份有限公司
  | 'LP_PROFIT_SOE'               // 国有企业法人
  | 'LP_PROFIT_COLLECTIVE'        // 集体企业法人
  | 'LP_PROFIT_OTHER'             // 其他营利法人
  // 法人 — 非营利法人
  | 'LP_NON_PROFIT_INSTITUTION'   // 事业单位法人
  | 'LP_NON_PROFIT_SOCIAL_ORG'    // 社会团体法人
  | 'LP_NON_PROFIT_FOUNDATION'    // 基金会法人
  | 'LP_NON_PROFIT_SOCIAL_SERVICE' // 社会服务机构法人
  // 法人 — 特别法人
  | 'LP_SPECIAL_GOV_ORGAN'        // 机关法人
  | 'LP_SPECIAL_RURAL_COLLECTIVE' // 农村集体经济组织法人
  | 'LP_SPECIAL_COOPERATIVE'      // 合作经济组织法人
  | 'LP_SPECIAL_VILLAGE_COMMITTEE' // 基层群众自治组织法人
  // 非法人组织
  | 'UO_SOLE_PROPRIETOR'          // 个人独资企业
  | 'UO_PARTNERSHIP_GENERAL'      // 普通合伙企业
  | 'UO_PARTNERSHIP_LIMITED'      // 有限合伙企业
  | 'UO_PARTNERSHIP_SPECIAL'      // 特殊普通合伙
  | 'UO_PROFESSIONAL_FIRM'        // 专业服务机构
  | 'UO_BRANCH'                   // 分支机构
  | 'UO_UNREGISTERED'             // 未注册团体/组织
  | 'UO_OTHER'                    // 其他非法人组织
  // 特殊：个体工商户（USCC 92 开头，介于自然人与法人之间）
  | 'INDIVIDUAL_BUSINESS'          // 个体工商户

// ── 一级类型标签字典 ──
export const SUBJECT_TYPE_LV1_LABELS: Record<SubjectTypeLv1, string> = {
  NATURAL_PERSON: '自然人',
  LEGAL_PERSON: '法人',
  UNINCORPORATED_ORG: '非法人组织',
}

// ── 二级类型标签字典 ──
export const SUBJECT_TYPE_LV2_LABELS: Partial<Record<SubjectTypeLv2, string>> = {
  NP_ADULT: '完全民事行为能力人',
  NP_MINOR: '限制民事行为能力人（未成年）',
  NP_INCAPACITATED: '无民事行为能力人',
  LP_PROFIT_COMPANY_LTD: '有限责任公司',
  LP_PROFIT_COMPANY_STOCK: '股份有限公司',
  LP_PROFIT_SOE: '国有企业法人',
  LP_PROFIT_COLLECTIVE: '集体企业法人',
  LP_PROFIT_OTHER: '其他营利法人',
  LP_NON_PROFIT_INSTITUTION: '事业单位法人',
  LP_NON_PROFIT_SOCIAL_ORG: '社会团体法人',
  LP_NON_PROFIT_FOUNDATION: '基金会法人',
  LP_NON_PROFIT_SOCIAL_SERVICE: '社会服务机构法人',
  LP_SPECIAL_GOV_ORGAN: '机关法人',
  LP_SPECIAL_RURAL_COLLECTIVE: '农村集体经济组织法人',
  LP_SPECIAL_COOPERATIVE: '合作经济组织法人',
  LP_SPECIAL_VILLAGE_COMMITTEE: '基层群众自治组织法人',
  UO_SOLE_PROPRIETOR: '个人独资企业',
  UO_PARTNERSHIP_GENERAL: '普通合伙企业',
  UO_PARTNERSHIP_LIMITED: '有限合伙企业',
  UO_PARTNERSHIP_SPECIAL: '特殊普通合伙',
  UO_PROFESSIONAL_FIRM: '专业服务机构',
  UO_BRANCH: '分支机构',
  UO_UNREGISTERED: '未注册团体/组织',
  UO_OTHER: '其他非法人组织',
  INDIVIDUAL_BUSINESS: '个体工商户',
}

// ── 二级类型 → 一级类型映射 ──
export function getTypeLv1FromLv2(lv2: SubjectTypeLv2): SubjectTypeLv1 {
  if (lv2.startsWith('NP_')) return 'NATURAL_PERSON'
  if (lv2.startsWith('LP_')) return 'LEGAL_PERSON'
  return 'UNINCORPORATED_ORG'
}

// ══════════════════════════════════════
// B. 代表人角色类型
// ══════════════════════════════════════
export type RepresentativeRoleType =
  | 'LEGAL_REPRESENTATIVE'  // 法定代表人（法人专用）
  | 'RESPONSIBLE_PERSON'    // 负责人（非法人组织 — 个人独资/分支机构）
  | 'EXECUTIVE_PARTNER'     // 执行事务合伙人（合伙企业）
  | 'INVESTOR'              // 出资人/投资人
  | 'OTHER_REPRESENTATIVE'  // 其他代表

export const REPRESENTATIVE_ROLE_LABELS: Record<RepresentativeRoleType, string> = {
  LEGAL_REPRESENTATIVE: '法定代表人',
  RESPONSIBLE_PERSON: '负责人',
  EXECUTIVE_PARTNER: '执行事务合伙人',
  INVESTOR: '出资人',
  OTHER_REPRESENTATIVE: '其他代表',
}

// ══════════════════════════════════════
// C. 案件角色代码
// ══════════════════════════════════════
export type CaseRoleCode =
  | 'CLIENT'                         // 委托人
  | 'APPLICANT_EXECUTION'            // 申请执行人
  | 'RESPONDENT'                     // 被执行人
  | 'PERSON_SUBJECT_TO_EXECUTION'    // 被执行人（人民法院用语）
  | 'THIRD_PARTY'                    // 第三人
  | 'OUTSIDER'                       // 案外人
  | 'GUARANTOR'                      // 担保人
  | 'SURETY'                         // 保证人
  | 'MORTGAGOR'                      // 抵押人
  | 'PLEDGOR'                        // 出质人
  | 'LEGAL_REPRESENTATIVE_IN_CASE'   // 本案法定代表人关联
  | 'ACTUAL_CONTROLLER'              // 实际控制人
  | 'BENEFICIAL_OWNER'               // 受益所有人
  | 'SPOUSE'                         // 被执行人配偶
  | 'CLUE_RELATED_PERSON'            // 线索关联人
  | 'RELATED_PERSON'                 // 通用关联人

/** @deprecated 旧别名—兼容过渡期 */
export type SubjectCaseRole = CaseRoleCode

export const CASE_ROLE_CODE_LABELS: Record<CaseRoleCode, string> = {
  CLIENT: '委托人',
  APPLICANT_EXECUTION: '申请执行人',
  RESPONDENT: '被执行人',
  PERSON_SUBJECT_TO_EXECUTION: '被执行人（法院）',
  THIRD_PARTY: '第三人',
  OUTSIDER: '案外人',
  GUARANTOR: '担保人',
  SURETY: '保证人',
  MORTGAGOR: '抵押人',
  PLEDGOR: '出质人',
  LEGAL_REPRESENTATIVE_IN_CASE: '法定代表人',
  ACTUAL_CONTROLLER: '实际控制人',
  BENEFICIAL_OWNER: '受益所有人',
  SPOUSE: '被执行人配偶',
  CLUE_RELATED_PERSON: '线索关联人',
  RELATED_PERSON: '关联人',
}

// ══════════════════════════════════════
// D. 锚点 / 来源 / 置信度
// ══════════════════════════════════════
export type IdentityAnchorLevel = 'STRONG' | 'MEDIUM' | 'WEAK'
export type DataConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW'
export type MergeStatus = 'NORMAL' | 'MERGED_FROM' | 'MERGED_TO'

export type InfoSourceType =
  | 'PARTY_PROVIDED'         // 当事人提供
  | 'COURT_INVESTIGATION'    // 法院调查
  | 'LAWYER_INVESTIGATION'   // 律师调查
  | 'FROM_OTHER_CASE'        // 来源于另案
  | 'MANUAL_CREATE'          // 人工创建
  | 'IMPORTED'               // 批量导入
  /** @deprecated 旧值兼容 */
  | 'CLIENT_PROVIDED'
  | 'SYSTEM_IMPORT'
  | 'MANUAL_ENTRY'

export type LiabilityType = 'DIRECT' | 'JOINT' | 'SUPPLEMENTARY' | 'UNKNOWN'
export type CaseRelationStatus = 'ACTIVE' | 'TRANSFERRED' | 'REMOVED'

// ── 信息来源条目 ──
export interface InfoSourceEntry {
  sourceType: InfoSourceType
  sourceCaseId?: string
  sourceCaseNo?: string
  sourceCaseName?: string
  recordedBy?: string
  recordedAt?: string
  note?: string
}

// ── 主体联系方式 ──
export interface SubjectContact {
  contactId?: string
  type: 'PHONE' | 'EMAIL' | 'FAX' | 'WECHAT' | 'OTHER'
  value: string
  label?: string
  source?: InfoSourceEntry
  verifiedAt?: string
}

// ── 主体地址 ──
export interface SubjectAddress {
  addressId?: string
  type: 'DOMICILE' | 'BUSINESS' | 'MAILING' | 'OTHER'
  value: string
  label?: string
  source?: InfoSourceEntry
}

// ── 主体别名 ──
export interface SubjectAlias {
  aliasId?: string
  name: string
  aliasType: 'FORMER_NAME' | 'SHORT_NAME' | 'ALIAS' | 'OTHER'
  source?: InfoSourceEntry
}

// ══════════════════════════════════════
// 主体主档（团队级长期对象）— 对齐 subject_profile 表
// ══════════════════════════════════════
export interface SubjectProfile {
  subjectId: string
  tenantId: string
  subjectNo?: string
  activeFlag?: boolean
  deletedFlag?: boolean
  status?: string
  note?: string

  // 一级/二级类型
  subjectType: SubjectTypeLv1
  subjectTypeLv2?: SubjectTypeLv2

  // 名称
  name: string
  nameNormalized?: string
  shortName?: string
  formerNames?: string[]

  // 强识别锚点
  anchorId: string
  idNumber?: string
  idNumberMasked?: string
  unifiedSocialCreditCode?: string
  orgRegisterNo?: string
  subjectIdentityHash?: string
  identityAnchorLevel?: IdentityAnchorLevel

  // 自然人专属
  gender?: string
  birthday?: string
  nationality?: string
  domicileAddress?: string
  residenceAddress?: string
  naturalPersonStatus?: 'NORMAL' | 'DECEASED' | 'UNKNOWN'

  // 法人/非法人组织专属
  establishmentDate?: string
  registeredAddress?: string
  businessAddress?: string
  registrationAuthority?: string
  businessScope?: string
  businessStatus?: 'ACTIVE' | 'REVOKED' | 'CANCELLED' | 'LIQUIDATING' | 'UNKNOWN'
  industryCategory?: string
  registeredCapital?: string

  // 联系方式（主档级）
  contactMobile?: string
  contactPhone?: string
  contactEmail?: string
  contactWechat?: string
  contactAddress?: string

  // 代表人/负责人
  representativeRoleType?: RepresentativeRoleType
  representativeName?: string
  representativeCertType?: string
  representativeCertNo?: string
  representativeContact?: string

  // 共享/审计
  sourceCaseId?: string
  sourceType?: InfoSourceType
  sourceOperatorId?: string
  sourceTime?: string
  latestVerifiedAt?: string
  latestVerifiedBy?: string
  dataConfidenceLevel?: DataConfidenceLevel
  mergeStatus?: MergeStatus

  // 通用扩展（legacy 兼容）
  aliases?: SubjectAlias[]
  contacts?: SubjectContact[]
  addresses?: SubjectAddress[]
  tags?: string[]

  // 关联案件摘要
  caseCount: number
  caseRoles?: SubjectCaseRoleSummary[]

  // 时间戳
  createdAt: string
  updatedAt: string
  createdBy?: string
}

// ── 主体在各案件中角色摘要 ──
export interface SubjectCaseRoleSummary {
  caseId: string
  caseNo: string
  caseName: string
  role: CaseRoleCode
  roleLabel: string
  addedAt: string
}

// ══════════════════════════════════════
// 案件级主体关系 — 对齐 case_subject_relation 表
// ══════════════════════════════════════
export interface CaseSubjectRelation {
  relationId: string
  caseId: string
  subjectId: string
  subjectNo?: string | null
  subjectName: string
  subjectType: SubjectTypeLv1
  anchorId: string
  relationStatus?: CaseRelationStatus | string

  // 本案角色
  caseRoleCode: CaseRoleCode
  caseRoleNameOverride?: string
  roleLabel: string
  roleOrder?: number
  isPrimaryRole?: boolean

  // 案件特有表达
  caseSpecificContact?: string
  caseSpecificAddress?: string
  caseSpecificRemark?: string
  litigationStatusInCase?: string
  executionStatusInCase?: string

  // 风险与责任
  liabilityType?: LiabilityType
  obligationAmount?: number
  isCoreTarget?: boolean
  isControlTarget?: boolean

  // 主体四层模型补充（同一主体可并存多角色）
  baseCategoryCode?: string
  mainProcedureCode?: string
  subProcedureCode?: string | null
  procedureRoleCode?: string
  procedureRoles?: Array<{
    baseCategoryCode?: string
    mainProcedureCode?: string
    subProcedureCode?: string | null
    procedureRoleCode?: string
  }>
  relationTags?: string[]

  // 来源
  sourceType?: InfoSourceType
  sourceCaseId?: string
  sourceRecordId?: string

  /** @deprecated — 旧字段兼容 */
  roleInCase?: CaseRoleCode
  localContacts?: SubjectContact[]
  localAddresses?: SubjectAddress[]
  caseNote?: string
  importSource?: InfoSourceEntry
  addedAt: string
}

export interface CaseSubjectRoleConvertRequest {
  sourceRelationId?: string
  targetRoleCode: string
  targetRoleInCase?: string
  mainProcedureCode?: string
  subProcedureCode?: string
  baseCategoryCode?: string
  relationTags?: string[]
  remark?: string
}

export interface CaseSubjectRoleConvertResult {
  caseId: string
  subjectId: string
  subjectIdStable: boolean
  subjectNo: string | null
  subjectNoStable: boolean
  subjectNoDisplay: string
  createdNewSubject: boolean
  sourceRelationId: string
  targetRelationId: string
  oldRelationStatus: string
  newRelationStatus: string
  fromRoleCode: string
  toRoleCode: string
  roleDisplayChinese: string
  needBackfill: boolean
}

// ══════════════════════════════════════
// 主体共享命中结果
// ══════════════════════════════════════
export interface SubjectMatchResult {
  matched: boolean
  profile?: SubjectProfile
  matchType: 'EXACT_ANCHOR' | 'WEAK_NAME' | 'NONE'
  weakCandidates?: SubjectProfile[]
}

// ══════════════════════════════════════
// API 请求/响应
// ══════════════════════════════════════
export interface SubjectCreateRequest {
  subjectType: SubjectTypeLv1
  subjectTypeLv2?: SubjectTypeLv2
  name: string
  anchorId?: string
  idNumber?: string
  unifiedSocialCreditCode?: string
  gender?: string
  birthday?: string
  nationality?: string
  representativeRoleType?: RepresentativeRoleType
  representativeName?: string
  registeredCapital?: string
  establishmentDate?: string
  businessScope?: string
  contactMobile?: string
  contactEmail?: string
  contactAddress?: string
  contacts?: Omit<SubjectContact, 'contactId'>[]
  addresses?: Omit<SubjectAddress, 'addressId'>[]
  aliases?: Omit<SubjectAlias, 'aliasId'>[]
  tags?: string[]
  sourceCaseId?: string
  sourceType?: InfoSourceType
}

export interface SubjectUpdateRequest {
  subjectType?: SubjectTypeLv1
  name?: string
  subjectNo?: string
  anchorId?: string
  idNumber?: string
  unifiedSocialCreditCode?: string
  subjectTypeLv2?: SubjectTypeLv2
  gender?: string
  birthday?: string
  nationality?: string
  representativeRoleType?: RepresentativeRoleType
  representativeName?: string
  registeredCapital?: string
  establishmentDate?: string
  contactPhone?: string
  contactWechat?: string
  residenceAddress?: string
  domicileAddress?: string
  businessScope?: string
  contactMobile?: string
  contactEmail?: string
  contactAddress?: string
  note?: string
  changeReason?: string
  tags?: string[]
}

export interface SubjectSearchParams {
  keyword?: string
  anchorId?: string
  subjectType?: SubjectTypeLv1
  pageNo?: number
  pageSize?: number
}

export interface SubjectSyncRequest {
  contacts?: Omit<SubjectContact, 'contactId'>[]
  addresses?: Omit<SubjectAddress, 'addressId'>[]
  aliases?: Omit<SubjectAlias, 'aliasId'>[]
  sourceType: InfoSourceType
  sourceCaseId?: string
  note?: string
}

// ── 角色标签映射 ──
export const SUBJECT_CASE_ROLE_LABELS: Record<string, string> = {
  CLIENT: '委托人',
  APPLICANT: '申请执行人/原告',
  RESPONDENT: '被执行人/被告',
  THIRD_PARTY: '第三人',
  GUARANTOR: '担保人',
  RELATED_ENTITY: '关联主体',
  LEGAL_REP: '法定代表人',
  ACTUAL_CONTROLLER: '实际控制人',
  INVESTIGATED: '被调查对象',
}

export const INFO_SOURCE_LABELS: Record<InfoSourceType, string> = {
  PARTY_PROVIDED: '当事人提供',
  COURT_INVESTIGATION: '法院调查',
  LAWYER_INVESTIGATION: '律师调查',
  MANUAL_CREATE: '人工创建',
  IMPORTED: '批量导入',
  CLIENT_PROVIDED: '当事人提供',
  FROM_OTHER_CASE: '来源于另案',
  SYSTEM_IMPORT: '系统导入',
  MANUAL_ENTRY: '人工补录',
}
