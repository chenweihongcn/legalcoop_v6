export type CaseBusinessDomain = 'execution' | 'litigation' | 'arbitration' | 'nonlit' | 'general'
export type CaseCategoryCode = 'EXECUTION' | 'LITIGATION_EXECUTION' | 'ARBITRATION_EXECUTION' | 'NON_LITIGATION_EXECUTION'

const EXECUTION_MAIN_STATUS = new Set([
  'PRE_EXECUTION',
  'EXECUTION_APPLICATION',
  'FIRST_ENFORCEMENT',
  'POST_TERMINATION_THIS_TIME_MANAGING',
  'RESTORED_ENFORCEMENT',
  'POST_TERMINATED_EXECUTION',
])

const ENUM_LIKE_RE = /^[A-Z][A-Z0-9_]*$/
const CAUSE_CODE_RE = /^COA_[A-Z0-9_]+$/
const CASE_CATEGORY_LABELS: Record<CaseCategoryCode, string> = {
  EXECUTION: '执行案件',
  LITIGATION_EXECUTION: '诉讼及执行案件',
  ARBITRATION_EXECUTION: '仲裁及执行案件',
  NON_LITIGATION_EXECUTION: '非诉及执行案件',
}

const CASE_CATEGORY_ALIASES: Record<string, CaseCategoryCode> = {
  EXEC: 'EXECUTION',
  EXEC_FULL: 'EXECUTION',
  EXECUTION_FULL: 'EXECUTION',
  EXECUTION_CASE: 'EXECUTION',
  FULL_PROCESS: 'EXECUTION',
  SINGLE_MATTER: 'EXECUTION',
  FULL_PROCESS_CASE: 'EXECUTION',
  SINGLE_MATTER_CASE: 'EXECUTION',
  LIT: 'LITIGATION_EXECUTION',
  LITIGATION: 'LITIGATION_EXECUTION',
  LIT_EXEC: 'LITIGATION_EXECUTION',
  LIT_EXEC_FULL: 'LITIGATION_EXECUTION',
  LITIGATION_CASE: 'LITIGATION_EXECUTION',
  LITIGATION_EXECUTION_CASE: 'LITIGATION_EXECUTION',
  ARB: 'ARBITRATION_EXECUTION',
  ARBITRATION: 'ARBITRATION_EXECUTION',
  ARB_EXEC: 'ARBITRATION_EXECUTION',
  ARB_EXEC_FULL: 'ARBITRATION_EXECUTION',
  ARBITRATION_CASE: 'ARBITRATION_EXECUTION',
  ARBITRATION_EXECUTION_CASE: 'ARBITRATION_EXECUTION',
  NON_LITIGATION: 'NON_LITIGATION_EXECUTION',
  NONLITIGATION: 'NON_LITIGATION_EXECUTION',
  NONLIT: 'NON_LITIGATION_EXECUTION',
  NONLIT_CASE: 'NON_LITIGATION_EXECUTION',
  NONLIT_EXEC: 'NON_LITIGATION_EXECUTION',
  NONLIT_EXEC_FULL: 'NON_LITIGATION_EXECUTION',
  NON_LITIGATION_EXECUTION_CASE: 'NON_LITIGATION_EXECUTION',
  NONLIT_TO_EXECUTION: 'NON_LITIGATION_EXECUTION',
}

const CASE_CATEGORY_CODE_VALUES = new Set(Object.keys(CASE_CATEGORY_LABELS))
const CHINESE_CHAR_RE = /[\u4e00-\u9fa5]/
const CASE_NAME_CODE_RE = /COA_[A-Z0-9_]+/gi
const CURRENT_PROCEDURE_DISPLAY_LABELS: Record<string, string> = {
  FRONTEND_ACTIVE: '前端处置 / 尚未立案',
  NONLITIGATION_ACTIVE: '非诉程序中',
  LITIGATION_ACTIVE: '诉讼中',
  ARBITRATION_ACTIVE: '仲裁中',
  PRE_EXECUTION_READY: '待申请执行 / 执行准备',
  EXECUTION_ACTIVE: '已进入执行程序',
  SPECIAL_SERVICE_ACTIVE: '专项服务中',
}

const CURRENT_PROCEDURE_ENTRY_LABELS: Record<string, string> = {
  NONLITIGATION_ACTIVE: '非诉程序介入',
  LITIGATION_ACTIVE: '诉讼程序介入',
  ARBITRATION_ACTIVE: '仲裁程序介入',
}

function parseObjectRecord(value: unknown): Record<string, any> {
  if (!value) return {}
  if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, any> : {}
    } catch {
      return {}
    }
  }
  return {}
}

function normalizeProcedureNodeCode(value: unknown): string {
  return String(value || '').trim().toUpperCase()
}

function resolveCurrentProcedureNodeCode(source?: {
  currentProcedureNode?: unknown
  stageData?: unknown
  intakeSnapshot?: unknown
  config?: unknown
} | null): string {
  if (!source) return ''

  const record = source as Record<string, unknown>
  const stageData = parseObjectRecord(record.stageData)
  const intakeSnapshot = parseObjectRecord(record.intakeSnapshot || stageData.intakeSnapshot)
  const stageConfig = parseObjectRecord(record.config || stageData.config)
  const intakeConfig = parseObjectRecord(intakeSnapshot.config)

  const candidates = [
    record.currentProcedureNode,
    stageData.currentProcedureNode,
    stageConfig.currentProcedureNode,
    intakeSnapshot.currentProcedureNode,
    intakeConfig.currentProcedureNode,
  ]

  for (const candidate of candidates) {
    const normalized = normalizeProcedureNodeCode(candidate)
    if (normalized) return normalized
  }

  return ''
}

export function resolveCurrentProcedureDisplayLabel(source?: {
  currentProcedureNode?: unknown
  stageData?: unknown
  intakeSnapshot?: unknown
  config?: unknown
} | null): string {
  const code = resolveCurrentProcedureNodeCode(source)
  return CURRENT_PROCEDURE_DISPLAY_LABELS[code] || ''
}

export function resolveCurrentProcedureEntryDisplayLabel(source?: {
  currentProcedureNode?: unknown
  stageData?: unknown
  intakeSnapshot?: unknown
  config?: unknown
} | null): string {
  const code = resolveCurrentProcedureNodeCode(source)
  return CURRENT_PROCEDURE_ENTRY_LABELS[code] || ''
}

export function isEnumLike(value: unknown): boolean {
  const raw = String(value || '').trim().toUpperCase()
  if (!raw) return false
  return ENUM_LIKE_RE.test(raw)
}

export function isCauseCode(value: unknown): boolean {
  const raw = String(value || '').trim().toUpperCase()
  if (!raw) return false
  return CAUSE_CODE_RE.test(raw)
}

export function safeDisplayText(primary: unknown, fallback: unknown = '', finalFallback = ''): string {
  const first = String(primary || '').trim()
  if (first) return first
  const second = String(fallback || '').trim()
  if (second) return second
  return String(finalFallback || '').trim()
}

function normalizeCaseCategoryByHeuristic(rawValue: unknown): CaseCategoryCode | '' {
  const raw = String(rawValue || '').trim()
  if (!raw) return ''

  if (raw.includes('仲裁')) return 'ARBITRATION_EXECUTION'
  if (raw.includes('非诉')) return 'NON_LITIGATION_EXECUTION'
  if (raw.includes('诉讼')) return 'LITIGATION_EXECUTION'
  if (raw.includes('执行')) return 'EXECUTION'

  const upper = raw.toUpperCase()
  if (CASE_CATEGORY_CODE_VALUES.has(upper)) return upper as CaseCategoryCode
  const mapped = CASE_CATEGORY_ALIASES[upper]
  if (mapped) return mapped

  if (upper.includes('ARB') || upper.includes('ARBITRATION')) return 'ARBITRATION_EXECUTION'
  if (upper.includes('NONLIT') || upper.includes('NON_LIT')) return 'NON_LITIGATION_EXECUTION'
  if (upper.includes('LIT')) return 'LITIGATION_EXECUTION'
  if (upper.includes('EXEC') || upper.includes('ENFORCEMENT')) return 'EXECUTION'

  return ''
}

export function normalizeCaseCategoryCode(rawValue: unknown): CaseCategoryCode | '' {
  return normalizeCaseCategoryByHeuristic(rawValue)
}

export function resolveCaseCategory(input: {
  caseCategory?: unknown
  caseType?: unknown
  workflowType?: unknown
  procedureType?: unknown
  legacyType?: unknown
}): { code: CaseCategoryCode | ''; label: string; hasInput: boolean; mapped: boolean } {
  const candidates = [
    input.caseCategory,
    input.caseType,
    input.workflowType,
    input.procedureType,
    input.legacyType,
  ]

  let hasInput = false
  for (const rawCandidate of candidates) {
    const raw = String(rawCandidate || '').trim()
    if (!raw) continue
    hasInput = true

    const mappedCode = normalizeCaseCategoryCode(raw)
    if (mappedCode) {
      return { code: mappedCode, label: CASE_CATEGORY_LABELS[mappedCode], hasInput: true, mapped: true }
    }

    if (CHINESE_CHAR_RE.test(raw) && !isEnumLike(raw.toUpperCase())) {
      return { code: '', label: raw, hasInput: true, mapped: true }
    }
  }

  return { code: '', label: '', hasInput, mapped: false }
}

export function resolveCaseCategoryDisplay(input: {
  caseCategory?: unknown
  caseType?: unknown
  workflowType?: unknown
  procedureType?: unknown
  legacyType?: unknown
}): string {
  const resolved = resolveCaseCategory(input)
  if (resolved.label) return resolved.label
  return resolved.hasInput ? '未识别案件类别' : ''
}

export function formatCaseCategory(rawValue: unknown): string {
  const raw = String(rawValue || '').trim()
  if (!raw) return ''

  const normalized = normalizeCaseCategoryCode(raw)
  if (normalized) return CASE_CATEGORY_LABELS[normalized]

  if (CHINESE_CHAR_RE.test(raw) && !isEnumLike(raw.toUpperCase())) {
    return raw
  }

  return '未识别案件类别'
}

export function sanitizeCaseDisplayName(rawValue: unknown): string {
  const raw = String(rawValue || '').trim()
  if (!raw) return ''

  const removedCodes = raw
    .replace(CASE_NAME_CODE_RE, ' ')
    .replace(/[()（）]\s*[()（）]/g, ' ')
    .replace(/[|｜]+/g, ' ')
    .replace(/[_]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-_:：;；,.，·]+/, '')
    .replace(/[\s\-_:：;；,.，·]+$/, '')
    .trim()

  return removedCodes
}

export function buildCaseDisplayName(input: {
  caseName?: unknown
  clientName?: unknown
  causeLabel?: unknown
  caseCategoryLabel?: unknown
  fallback?: string
}): string {
  const direct = sanitizeCaseDisplayName(input.caseName)
  if (direct) return direct

  const client = sanitizeCaseDisplayName(input.clientName)
  const cause = sanitizeCaseDisplayName(input.causeLabel)
  const category = formatCaseCategory(input.caseCategoryLabel)
  const suffix = category ? category.replace(/案件$/, '案') : ''
  const stitched = `${client}${cause}${suffix}`.trim()
  if (stitched) return stitched

  const fallback = sanitizeCaseDisplayName(input.fallback)
  return fallback || '未命名案件'
}

export function parseCauseRaw(rawValue: unknown): { code: string; remark: string; text: string } {
  const raw = String(rawValue || '').trim()
  if (!raw) return { code: '', remark: '', text: '' }

  const sepIndex = raw.indexOf('|')
  if (sepIndex >= 0) {
    const code = raw.slice(0, sepIndex).trim()
    const remark = raw.slice(sepIndex + 1).trim()
    if (code) return { code, remark, text: '' }
  }

  if (isEnumLike(raw)) {
    return { code: raw.toUpperCase(), remark: '', text: '' }
  }

  return { code: '', remark: '', text: raw }
}

export function resolveCauseDisplay(
  rawCause: unknown,
  causeLabelMap: Record<string, string>,
): { display: string; code: string; mapped: boolean } {
  const parsed = parseCauseRaw(rawCause)
  if (parsed.text) {
    return { display: parsed.text, code: '', mapped: true }
  }

  const code = String(parsed.code || '').trim().toUpperCase()
  if (!code) {
    return { display: '', code: '', mapped: true }
  }

  const mappedLabel = String(causeLabelMap[code] || '').trim()
  if (mappedLabel) {
    const display = parsed.remark ? `${mappedLabel}（${parsed.remark}）` : mappedLabel
    return { display, code, mapped: true }
  }

  return { display: '未识别案由', code, mapped: false }
}

export const RELATION_SOURCE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'MANUAL_CREATE', label: '手动创建' },
  { value: 'DIRECT_STANDARD_CREATE', label: '手动创建' },
  { value: 'CLUE_TO_CASE', label: '线索转案件' },
  { value: 'LITIGATION_TO_EXECUTION', label: '诉讼转执行' },
  { value: 'ARBITRATION_TO_EXECUTION', label: '仲裁转执行' },
  { value: 'NONLIT_TO_EXECUTION', label: '非诉转执行' },
  { value: 'TERMINATED_RESUME_EXECUTION', label: '终本恢复执行' },
  { value: 'EXTERNAL_IMPORT', label: '外部导入' },
  { value: 'HISTORY_CASE_COPY', label: '历史案件复制' },
  { value: 'RELATED_ACCOUNT_IMPORT', label: '关联账号导入' },
  { value: 'RELATED_CASE_IMPORT', label: '关联案件导入' },
]

const RELATION_SOURCE_LABELS: Record<string, string> = RELATION_SOURCE_OPTIONS.reduce<Record<string, string>>((acc, item) => {
  acc[item.value] = item.label
  return acc
}, {})

const RELATION_SOURCE_ALIASES: Record<string, string> = {
  MANUAL: 'MANUAL_CREATE',
  MANUAL_CREATED: 'MANUAL_CREATE',
  DIRECT_CREATE: 'DIRECT_STANDARD_CREATE',
  CLUE_CREATE: 'CLUE_TO_CASE',
  LIT_TO_EXEC: 'LITIGATION_TO_EXECUTION',
  ARB_TO_EXEC: 'ARBITRATION_TO_EXECUTION',
  NONLIT_TO_EXEC: 'NONLIT_TO_EXECUTION',
  RESUME_EXECUTION: 'TERMINATED_RESUME_EXECUTION',
  IMPORT_EXTERNAL: 'EXTERNAL_IMPORT',
  COPY_FROM_HISTORY: 'HISTORY_CASE_COPY',
  COPY_HISTORY: 'HISTORY_CASE_COPY',
  ACCOUNT_IMPORT: 'RELATED_ACCOUNT_IMPORT',
  CASE_IMPORT: 'RELATED_CASE_IMPORT',
}

export function resolveRelationSourceDisplay(rawValue: unknown): { display: string; code: string; causeLike: boolean } {
  const raw = String(rawValue || '').trim()
  if (!raw) return { display: '', code: '', causeLike: false }

  const upper = raw.toUpperCase()
  if (isCauseCode(upper)) {
    return { display: '', code: upper, causeLike: true }
  }

  const normalizedCode = RELATION_SOURCE_ALIASES[upper] || upper
  const label = RELATION_SOURCE_LABELS[normalizedCode]
  if (label) return { display: label, code: normalizedCode, causeLike: false }

  if (isEnumLike(upper)) {
    return { display: '未识别来源', code: normalizedCode, causeLike: false }
  }

  return { display: raw, code: normalizedCode, causeLike: false }
}

export function inferCaseBusinessDomain(input: {
  caseCategory?: unknown
  caseType?: unknown
  mainStatusCode?: unknown
  stageCode?: unknown
}): CaseBusinessDomain {
  const caseCategory = normalizeCaseCategoryCode(input.caseCategory)
  const caseType = String(input.caseType || '').trim().toUpperCase()
  const mainStatusCode = String(input.mainStatusCode || '').trim().toUpperCase()
  const stageCode = String(input.stageCode || '').trim().toUpperCase()

  if (EXECUTION_MAIN_STATUS.has(mainStatusCode)) return 'execution'
  if (caseCategory === 'ARBITRATION_EXECUTION') return 'arbitration'
  if (caseCategory === 'NON_LITIGATION_EXECUTION') return 'nonlit'
  if (caseCategory === 'LITIGATION_EXECUTION') return 'litigation'
  if (caseCategory === 'EXECUTION') return 'execution'
  if (caseType.includes('ARB') || caseType.includes('ARBITRATION') || caseType.includes('仲裁')) return 'arbitration'
  if (caseType.includes('NONLIT') || caseType.includes('非诉')) return 'nonlit'
  if (caseType.includes('LIT') || caseType.includes('诉讼')) return 'litigation'
  if (caseType.includes('EXEC') || caseType.includes('ENFORCEMENT') || caseType.includes('执行')) return 'execution'
  if (stageCode.includes('EXEC') || stageCode.includes('ENFORCEMENT')) return 'execution'

  return 'general'
}

export function getCourtLabel(domain: CaseBusinessDomain): string {
  if (domain === 'execution') return '执行法院'
  if (domain === 'litigation') return '管辖法院'
  if (domain === 'arbitration') return '仲裁机构'
  if (domain === 'nonlit') return '办理机构'
  return '管辖 / 执行机构'
}

export function getDocFieldLabels(domain: CaseBusinessDomain): { docNo: string; docDate: string; docType: string } {
  if (domain === 'execution') {
    return {
      docNo: '执行依据文号',
      docDate: '执行依据日期',
      docType: '执行依据文书类型',
    }
  }
  return {
    docNo: '关联文书文号',
    docDate: '关联文书日期',
    docType: '关联文书类型',
  }
}

export interface CaseSemanticsSource {
  stageData?: unknown
  caseCategory?: unknown
  caseType?: unknown
  mainStatusCode?: unknown
  stageCode?: unknown
}

export interface CaseListPresentationSource extends CaseSemanticsSource {
  clientName?: unknown
  applicantName?: unknown
  applicantNames?: unknown
  applicantCount?: unknown
  respondentName?: unknown
  respondentNames?: unknown
  respondentCount?: unknown
  managerLawyer?: unknown
  supervisingLawyerName?: unknown
  leadLawyerName?: unknown
  sourceLawyerName?: unknown
  assistantLawyerName?: unknown
  assistantLawyerNames?: unknown
  latestProgress?: unknown
  recoveredAmount?: unknown
}

export interface CasePartyDisplaySummary {
  fullText: string
  summaryText: string
  count: number
  hiddenCount: number
  isEmpty: boolean
}

function parseObjectLike(value: unknown): Record<string, any> {
  if (!value) return {}
  if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch {
      return {}
    }
  }
  return {}
}

function pickStageText(...values: unknown[]): string {
  for (const value of values) {
    const text = String(value || '').trim()
    if (text) return text
  }
  return ''
}

function normalizeDisplayName(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    for (const key of ['subjectName', 'name', 'label', 'displayName', 'title', 'text', 'value']) {
      const text = String(record[key] || '').trim()
      if (text) return text
    }
  }
  return String(value).trim()
}

function uniqueDisplayNames(values: string[]): string[] {
  const seen = new Set<string>()
  return values.filter((value) => {
    const text = value.trim()
    if (!text || seen.has(text)) return false
    seen.add(text)
    return true
  })
}

function parseDisplayNameArray(value: unknown): string[] {
  if (Array.isArray(value)) return uniqueDisplayNames(value.map((item) => normalizeDisplayName(item)))
  if (typeof value === 'string') {
    const raw = value.trim()
    if (!raw) return []
    if (raw.startsWith('[')) {
      try {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) return parseDisplayNameArray(parsed)
      } catch {
        return []
      }
    }
    return uniqueDisplayNames(raw.split(/[,;，；、]/).map((item) => normalizeDisplayName(item)))
  }
  const single = normalizeDisplayName(value)
  return single ? [single] : []
}

function parseDisplayNameList(value: unknown): string[] {
  if (!value) return []
  if (Array.isArray(value)) {
    return uniqueDisplayNames(value.map((item) => normalizeDisplayName(item)).filter(Boolean))
  }
  if (typeof value === 'string') {
    const raw = value.trim()
    if (!raw) return []
    if (raw.startsWith('[')) {
      try {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          return uniqueDisplayNames(parsed.map((item) => normalizeDisplayName(item)).filter(Boolean))
        }
      } catch {
        // Fall through to plain-text split.
      }
    }
    return uniqueDisplayNames(raw.split(/[、,，;；]/).map((item) => item.trim()).filter(Boolean))
  }
  return []
}

function numericCount(value: unknown): number {
  const num = Number(value)
  return Number.isFinite(num) && num > 0 ? Math.floor(num) : 0
}

function resolvePrimaryPartyCandidates(input?: CaseListPresentationSource | null): string[] {
  const stageData = parseObjectLike(input?.stageData)
  const intakeSnapshot = parseObjectLike(stageData.intakeSnapshot)
  const importData = parseObjectLike(intakeSnapshot.importData)
  return uniqueDisplayNames([
    ...parseDisplayNameList(input?.applicantNames),
    ...parseDisplayNameList(stageData.applicantNames),
    ...parseDisplayNameList(stageData.clientNames),
    ...parseDisplayNameList(intakeSnapshot.applicantNames),
    ...parseDisplayNameList(intakeSnapshot.clientNames),
    ...parseDisplayNameList(intakeSnapshot.applicantSubjects),
    ...parseDisplayNameList(importData.applicantSubjects),
    ...parseDisplayNameList(input?.applicantName),
    ...parseDisplayNameList(input?.clientName),
  ])
}

function resolveOppositePartyCandidates(input?: CaseListPresentationSource | null): string[] {
  const stageData = parseObjectLike(input?.stageData)
  const intakeSnapshot = parseObjectLike(stageData.intakeSnapshot)
  const importData = parseObjectLike(intakeSnapshot.importData)
  return uniqueDisplayNames([
    ...parseDisplayNameList(input?.respondentNames),
    ...parseDisplayNameList(stageData.respondentNames),
    ...parseDisplayNameList(stageData.counterpartNames),
    ...parseDisplayNameList(intakeSnapshot.respondentNames),
    ...parseDisplayNameList(intakeSnapshot.counterpartNames),
    ...parseDisplayNameList(intakeSnapshot.respondentSubjects),
    ...parseDisplayNameList(importData.respondentSubjects),
    ...parseDisplayNameList(input?.respondentName),
  ])
}

export function resolveCasePartyDisplay(
  input?: CaseListPresentationSource | null,
  side: 'primary' | 'opposite' = 'primary',
  options: { summaryLimit?: number } = {},
): CasePartyDisplaySummary {
  const stageData = parseObjectLike(input?.stageData)
  const intakeSnapshot = parseObjectLike(stageData.intakeSnapshot)
  const names = side === 'primary'
    ? resolvePrimaryPartyCandidates(input)
    : resolveOppositePartyCandidates(input)

  const explicitCount = side === 'primary'
    ? Math.max(
        numericCount(input?.applicantCount),
        numericCount(stageData.applicantCount),
        numericCount(intakeSnapshot.applicantCount),
      )
    : Math.max(
        numericCount(input?.respondentCount),
        numericCount(stageData.respondentCount),
        numericCount(intakeSnapshot.respondentCount),
      )

  const count = Math.max(names.length, explicitCount)
  const fullText = names.join('、')
  const summaryLimit = Math.max(1, Math.floor(options.summaryLimit || 2))
  const summaryNames = names.slice(0, summaryLimit)
  const hiddenCount = Math.max(count - summaryNames.length, 0)
  const summaryBase = summaryNames.join('、')
  const summaryText = hiddenCount > 0
    ? `${summaryBase ? `${summaryBase} ` : ''}等${count}人`
    : summaryBase

  return {
    fullText,
    summaryText,
    count,
    hiddenCount,
    isEmpty: !summaryText,
  }
}

function normalizeProgressCandidate(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') {
    return value.replace(/\s+/g, ' ').trim()
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => normalizeProgressCandidate(item))
      .filter(Boolean)
      .join('；')
      .trim()
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    for (const key of ['latestProgress', 'summary', 'title', 'text', 'note', 'remark', 'value']) {
      const text = normalizeProgressCandidate(record[key])
      if (text) return text
    }
  }
  return String(value).replace(/\s+/g, ' ').trim()
}

const LIST_PROGRESS_DYNAMIC_HINT_RE = /跟进|沟通|联系|提交|申请|立案|查控|冻结|扣划|回款|到账|分配|送达|排期|开庭|调解|补正|审批|审核|任务|推进|反馈|通知|法院|法官|财产|执行|移送|结案|归档|受理|录入|核对|办理|介入|启动/u

const LEGAL_DOCUMENT_TEXT_RE = /判决主文|裁定如下|判决如下|本院认为|综上所述|依照《|依据《|本判决为终审判决|如不服本判决|判令|裁判结果|诉讼请求|事实与理由|执行依据|文书正文|判项|^主文$|^正文$|^摘要$|^裁判结果$|^判决主文$|判决生效之日起|本判决生效之日|裁定生效之日|借款人民币|约定到期后未归还|委托律师处理|后续执行事宜|(?:原告|被告|申请人|被申请人).{0,24}(偿还|支付|返还|履行|承担|给付)|黑盒测试自动创建案件/u

function isListSuitableProgressText(text: string): boolean {
  if (!text) return false
  if (LEGAL_DOCUMENT_TEXT_RE.test(text)) return false
  if (/[；;。]/.test(text) && !LIST_PROGRESS_DYNAMIC_HINT_RE.test(text)) return false
  if (text.length > 24 && !LIST_PROGRESS_DYNAMIC_HINT_RE.test(text)) return false
  return true
}

export function resolveCaseBaseStatus(input?: CaseSemanticsSource | null): string {
  const stageData = parseObjectLike(input?.stageData)
  const stageConfig = parseObjectLike(stageData.config)
  const agencyModel = parseObjectLike(stageData.agencyModel)
  const intakeConfig = parseObjectLike(parseObjectLike(stageData.intakeSnapshot).config)
  return pickStageText(stageConfig.baseStatus, agencyModel.baseStatus, intakeConfig.baseStatus).toUpperCase()
}

export function usesGenericCaseSemantics(input?: CaseSemanticsSource | null): boolean {
  return resolveCaseBaseStatus(input) === 'NO_ENFORCEMENT_BASIS'
}

export function resolveCasePartyLabels(input?: CaseSemanticsSource | null): { primary: string; opposite: string } {
  if (usesGenericCaseSemantics(input)) {
    return { primary: '委托人', opposite: '相对方' }
  }
  return { primary: '申请执行人', opposite: '被执行人' }
}

export function resolveCaseAmountLabel(input?: CaseSemanticsSource | null): string {
  if (!usesGenericCaseSemantics(input)) return '执行总金额'
  const domain = inferCaseBusinessDomain({
    caseCategory: input?.caseCategory,
    caseType: input?.caseType,
    mainStatusCode: input?.mainStatusCode,
    stageCode: input?.stageCode,
  })
  return ['litigation', 'arbitration', 'nonlit'].includes(domain) ? '主张金额' : '标的金额'
}

export function resolveCaseCollectionAmountLabel(inputs?: Array<CaseSemanticsSource | null | undefined>): string {
  const labels = [...new Set((inputs || []).map((item) => resolveCaseAmountLabel(item)).filter(Boolean))]
  const singleLabel = labels[0]
  return labels.length === 1 && singleLabel ? singleLabel : '案件金额'
}

export function resolveCaseCollectionAmountNote(
  inputs: Array<CaseSemanticsSource | null | undefined> | undefined,
  scopeLabel: string,
): string {
  const amountLabel = resolveCaseCollectionAmountLabel(inputs)
  if (amountLabel === '案件金额') {
    return `按${scopeLabel}累计案件金额口径统计，已按案件基础状态自动上下文化`
  }
  return `按${scopeLabel}累计统一${amountLabel}口径统计`
}

export function resolveWorkbenchProgressMilestones(input?: CaseSemanticsSource | null): string[] {
  if (!usesGenericCaseSemantics(input)) {
    return ['收案研判', '执行准备', '财产查控', '措施推进', '案款分配', '结案归档']
  }

  const domain = inferCaseBusinessDomain({
    caseCategory: input?.caseCategory,
    caseType: input?.caseType,
    mainStatusCode: input?.mainStatusCode,
    stageCode: input?.stageCode,
  })
  const preparationLabel = domain === 'arbitration'
    ? '仲裁准备'
    : domain === 'nonlit'
      ? '非诉准备'
      : domain === 'litigation'
        ? '程序准备'
        : '方案准备'

  return ['收案研判', preparationLabel, '材料沉淀', '财产梳理', '款项安排', '结案归档']
}

export function resolveCaseLatestProgressText(input?: CaseListPresentationSource | null): string {
  const stageData = parseObjectLike(input?.stageData)
  const intakeSnapshot = parseObjectLike(stageData.intakeSnapshot)
  const progressSummary = parseObjectLike(stageData.progressSummary)
  return pickStageText(
    input?.latestProgress,
    progressSummary.latestProgress,
    stageData.latestProgress,
    stageData.currentProgress,
    stageData.summary,
    intakeSnapshot.latestProgress,
    intakeSnapshot.summary,
  )
}

export function resolveCaseListLatestProgressText(input?: CaseListPresentationSource | null): string {
  const stageData = parseObjectLike(input?.stageData)
  const intakeSnapshot = parseObjectLike(stageData.intakeSnapshot)
  const progressSummary = parseObjectLike(stageData.progressSummary)
  const candidates = [
    input?.latestProgress,
    progressSummary.latestTimelineSummary,
    progressSummary.latestActionSummary,
    progressSummary.latestFollowUpSummary,
    progressSummary.latestTaskSummary,
    progressSummary.latestProgress,
    stageData.latestProgress,
    stageData.currentProgress,
    intakeSnapshot.latestProgress,
  ]

  for (const candidate of candidates) {
    const text = normalizeProgressCandidate(candidate)
    if (isListSuitableProgressText(text)) return text
  }
  return ''
}

export function resolveCaseListLawyerNames(input?: CaseListPresentationSource | null): {
  supervisingLawyer: string
  leadLawyer: string
  sourceLawyer: string
  assistantLawyers: string[]
} {
  const stageData = parseObjectLike(input?.stageData)
  const assignment = parseObjectLike(stageData.assignment)
  const intakeSnapshot = parseObjectLike(stageData.intakeSnapshot)
  const intakeAssignment = parseObjectLike(intakeSnapshot.assignment)
  const assistantLawyers = uniqueDisplayNames([
    ...parseDisplayNameArray(input?.assistantLawyerNames),
    ...parseDisplayNameArray(input?.assistantLawyerName),
    ...parseDisplayNameArray(assignment.assistantLawyerNames),
    ...parseDisplayNameArray(assignment.assistantLawyerName),
    ...parseDisplayNameArray(assignment.assistantNames),
    ...parseDisplayNameArray(assignment.assistants),
    ...parseDisplayNameArray(stageData.assistantLawyerNames),
    ...parseDisplayNameArray(stageData.assistantLawyerName),
    ...parseDisplayNameArray(stageData.assistantNames),
    ...parseDisplayNameArray(intakeAssignment.assistantLawyerNames),
    ...parseDisplayNameArray(intakeAssignment.assistantLawyerName),
    ...parseDisplayNameArray(intakeAssignment.assistantNames),
    ...parseDisplayNameArray(intakeSnapshot.assistantLawyerNames),
    ...parseDisplayNameArray(intakeSnapshot.assistantNames),
  ])
  return {
    supervisingLawyer: pickStageText(
      input?.supervisingLawyerName,
      input?.managerLawyer,
      assignment.supervisingLawyerName,
      intakeAssignment.supervisingLawyerName,
    ),
    leadLawyer: pickStageText(
      input?.leadLawyerName,
      assignment.leadLawyerName,
      intakeAssignment.leadLawyerName,
    ),
    sourceLawyer: pickStageText(
      input?.sourceLawyerName,
      assignment.sourceLawyerName,
      intakeAssignment.sourceLawyerName,
    ),
    assistantLawyers,
  }
}
