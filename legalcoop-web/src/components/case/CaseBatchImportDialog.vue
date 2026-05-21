<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import * as XLSX from 'xlsx'
import {
  caseApi,
  type CaseImportBatchConfig,
  type CaseImportCommitResult,
  type CaseImportPrecheckResult,
  type CaseImportRowResult,
  type CaseImportTemplateField,
  type CaseImportTemplateMeta,
} from '../../api/cases'
import { useToast } from '../../composables/useToast'
import { extractApiError } from '../../composables/useApiError'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
  (e: 'imported', payload: CaseImportCommitResult): void
}>()

type ParsedImportRow = Record<string, string>

const toast = useToast()

const TEMPLATE_INPUT_ROW_COUNT = 500
const STATIC_TEMPLATE_URL = '/case-bulk-import-template.xlsx'
const STATIC_TEMPLATE_DOWNLOAD_NAME = '案件批量导入模板.xlsx'
const TEMPLATE_TEXT_FIELD_KEYS = new Set([
  'externalCaseNo',
  'clientIdentityGroup',
  'respondentIdentityGroup',
  'executionBasisNo',
  'executionBasisDate',
  'performanceDueDays',
  'debtAmountRaw',
  'intakeDate',
  'sourceLawyerName',
  'managerLawyerName',
  'leadLawyerName',
])
const TEMPLATE_COLUMN_WIDTHS: Record<string, number> = {
  externalCaseNo: 18,
  caseCategory: 16,
  clientGroup: 26,
  clientIdentityGroup: 30,
  respondentGroup: 30,
  respondentIdentityGroup: 34,
  caseName: 26,
  causeCode: 20,
  executionBasisType: 18,
  executionBasisNo: 28,
  executionBasisOrg: 24,
  executionBasisDate: 18,
  performanceDueDays: 20,
  debtAmountRaw: 22,
  executionBasisText: 56,
  intakeDate: 14,
  sourceLawyerName: 14,
  managerLawyerName: 14,
  leadLawyerName: 14,
}
const FIELD_USER_TIPS: Record<string, string> = {
  externalCaseNo: '可留空，可填写原台账编号或外部编号，便于后续核对',
  caseCategory: '可留空，空白行会使用本次导入设置中的案件类别',
  clientGroup: '多个委托人请用中文分号或英文分号分隔',
  clientIdentityGroup: '与委托人顺序对应，不清楚可先留空',
  respondentGroup: '至少填写 1 个对方当事人，多个名称用分号分隔',
  respondentIdentityGroup: '与对方当事人顺序对应，不清楚可先留空',
  caseName: '不确定可留空，系统会按案件信息自动生成',
  causeCode: '优先填写模板提供的案由名称',
  executionBasisType: '如“民事判决书”“民事调解书”，不确定可按常用名称填写',
  executionBasisNo: '按文书原文填写，括号、年份、法院简称请保留完整',
  executionBasisOrg: '通常填写法院或仲裁机构名称',
  executionBasisDate: '建议按 yyyy/mm/dd 填写，便于预检识别',
  performanceDueDays: '填写数字即可，例如 10 表示十日内履行',
  debtAmountRaw: '优先填写单个本金金额；如含多笔金额，预检会提醒核对',
  executionBasisText: '可直接粘贴主文原文，支持换行',
  intakeDate: '建议按 yyyy/mm/dd 填写',
  sourceLawyerName: '优先填写成员姓名；如有同名，请改填登录名',
  managerLawyerName: '优先填写成员姓名；如有同名，请改填登录名',
  leadLawyerName: '优先填写成员姓名；如有同名，请改填登录名',
}
const DICTIONARY_GROUP_DESCRIPTIONS: Record<string, string> = {
  agencyScope: '先确定本次导入适用的代理范围，再补充对应设置',
  baseStatus: '仅在选择“全流程代理”时填写',
  agencyStage: '仅在选择“阶段代理”时填写',
  agencyMatter: '仅在选择“事项代理”时填写',
  caseCategory: '留空时按本次导入设置中的案件类别处理',
  defaultCaseCategory: 'Excel 中未填写案件类别时，统一按这里处理',
  riskLevel: '留空时按本次导入设置中的风险等级处理',
  defaultRiskLevel: 'Excel 中未填写风险等级时，统一按这里处理',
  causeCode: '优先从模板提供的案由中选择',
}
const COMMON_ERROR_ROWS = [
  {
    常见提示: '使用了旧模板或改动了表头',
    原因: '导入时只识别当前模板的前 19 列，列名和顺序都需要保持不变。',
    怎么处理: '请重新下载最新模板，并按原列顺序填写。',
  },
  {
    常见提示: '委托人或对方主体为空',
    原因: '至少需要 1 个有效委托人主体和 1 个有效对方主体。',
    怎么处理: '按“张三；李四；某公司”的形式补全主体名称。',
  },
  {
    常见提示: '导入设置未选完整',
    原因: '本次导入适用的代理范围、办理阶段或办理事项，需要先在页面上统一选择。',
    怎么处理: '请先补齐本次导入设置，再执行预检。',
  },
  {
    常见提示: '多主体与证件数量不一致',
    原因: '名称组与证件组无法一一对应。',
    怎么处理: '建议先在 Excel 中补齐；暂时无法补齐时，可先留空后再补录。',
  },
  {
    常见提示: '日期格式不规则',
    原因: '样本中存在 7 位日期、年月日期或明显异常日期。',
    怎么处理: '建议统一改为 yyyy/mm/dd，再重新预检。',
  },
  {
    常见提示: '债权金额是复合金额',
    原因: '一格里同时写了多笔金额或说明性文字。',
    怎么处理: '建议拆成单个本金金额；无法拆分时请先确认后再导入。',
  },
  {
    常见提示: '律师姓名重名',
    原因: '同名成员无法直接确认要分配给谁。',
    怎么处理: '请改填登录名后重新预检。',
  },
  {
    常见提示: '当前账号暂不能导入案件',
    原因: '当前账号还没有开通案件导入权限。',
    怎么处理: '请联系管理员开通后再操作。',
  },
  {
    常见提示: '文件超过大小限制',
    原因: '上传文件超过系统允许的最大大小。',
    怎么处理: '拆分为多个文件后重新导入。',
  },
  {
    常见提示: '超过单次最大导入行数',
    原因: '单次导入行数超过系统上限。',
    怎么处理: '按批次拆分文件，每次不要超过模板标注的最大行数。',
  },
]
const WORKFLOW_ROWS = [
  { 导入步骤: '1. 下载模板', 说明: '从案件列表下载最新模板，只填写案件业务信息。' },
  { 导入步骤: '2. 填写 Excel', 说明: '请在第一张工作表中逐行填写案件；多主体统一使用中文分号或英文分号分隔。' },
  { 导入步骤: '3. 选择导入设置', 说明: '上传前先选好本次导入统一使用的代理范围、办理阶段或办理事项、案件类别和风险等级。' },
  { 导入步骤: '4. 上传并预检', 说明: '上传 Excel 后先执行预检，先看哪些行可以继续导入，哪些行需要修改。' },
  { 导入步骤: '5. 修改异常', 说明: '根据失败明细优先修正主体、日期、金额、证件号等问题。' },
  { 导入步骤: '6. 正式导入', 说明: '预检通过后再正式导入，系统会按当前账号权限保存案件。' },
  { 导入步骤: '7. 导入后核对', 说明: '导入完成后，到案件列表或案件详情核对主体、执行依据和律师分配等信息。' },
]

const defaultBatchConfig = (): CaseImportBatchConfig => ({
  agencyScope: '',
  baseStatus: '',
  agencyStage: '',
  agencyMatter: '',
  defaultCaseCategory: '执行案件',
  defaultRiskLevel: '中',
})

const templateMeta = ref<CaseImportTemplateMeta | null>(null)
const templateLoading = ref(false)
const fileMeta = ref<{ name: string; size: number; ext: string } | null>(null)
const parsedHeaders = ref<string[]>([])
const parsedRows = ref<ParsedImportRow[]>([])
const localIssues = ref<string[]>([])
const precheckResult = ref<CaseImportPrecheckResult | null>(null)
const commitResult = ref<CaseImportCommitResult | null>(null)
const allowPartial = ref(false)
const parsing = ref(false)
const prechecking = ref(false)
const importing = ref(false)
const batchConfig = ref<CaseImportBatchConfig>(defaultBatchConfig())

const expectedHeaders = computed(() => templateMeta.value?.fields.map(field => field.label) ?? [])
const helperTemplateFields = computed(() => templateMeta.value?.helperFields ?? [])
const downloadableTemplateFields = computed(() => [...(templateMeta.value?.fields ?? []), ...helperTemplateFields.value])
const batchFields = computed(() => templateMeta.value?.batchFields ?? [])
const isBusy = computed(() => templateLoading.value || parsing.value || prechecking.value || importing.value)
const hasParsedFile = computed(() => !!fileMeta.value && parsedRows.value.length > 0)
const batchConfigIssues = computed(() => validateBatchConfigForm(batchConfig.value))
const canRunPrecheck = computed(() => hasParsedFile.value && !batchConfigIssues.value.length && !isBusy.value)
const canCommit = computed(() => {
  if (!precheckResult.value || isBusy.value || !!commitResult.value) return false
  if (batchConfigIssues.value.length > 0) return false
  if (!precheckResult.value.headerValidation.valid || precheckResult.value.fileIssues.length > 0) return false
  if (precheckResult.value.summary.validCount <= 0) return false
  if (precheckResult.value.summary.invalidCount > 0 && !allowPartial.value) return false
  return true
})
const localIssueText = computed(() => localIssues.value.join('；'))
const batchIssueText = computed(() => batchConfigIssues.value.join('；'))
const previewValidRows = computed(() => precheckResult.value?.validRows.slice(0, 8) ?? [])
const currentFailureRows = computed(() => {
  if (commitResult.value) {
    return [...commitResult.value.failedRows, ...commitResult.value.skippedInvalidRows]
  }
  return precheckResult.value?.invalidRows ?? []
})

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) {
      void ensureTemplateMeta()
      return
    }
    resetState()
    batchConfig.value = defaultBatchConfig()
  }
)

watch(batchConfig, () => {
  precheckResult.value = null
  commitResult.value = null
}, { deep: true })

watch(() => batchConfig.value.agencyScope, (scope) => {
  if (scope !== '全流程代理') batchConfig.value.baseStatus = ''
  if (scope !== '阶段代理') batchConfig.value.agencyStage = ''
  if (scope !== '事项代理') batchConfig.value.agencyMatter = ''
})

function normalizeCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).replace(/\r?\n/g, ' ').trim()
}

function formatFileSize(size: number): string {
  if (size >= 1024 * 1024) return `${(size / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(size / 1024, 0.1).toFixed(1)} KB`
}

function formatAmount(value: unknown): string {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return '—'
  return `¥${amount.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function resolvePreviewExecutionTotalAmount(row: CaseImportRowResult): number | null {
  const preview = row.preview as Record<string, unknown>
  const amount = Number(preview.executionTotalAmount ?? preview.principalAmount ?? null)
  return Number.isFinite(amount) ? amount : null
}

function getTemplateColumnWidth(field: CaseImportTemplateField): number {
  return TEMPLATE_COLUMN_WIDTHS[field.key] || Math.max(field.label.length * 2 + 4, 16)
}

function buildFieldNote(field: CaseImportTemplateField): string {
  const lines = [field.required ? '填写要求：必填' : '填写要求：可留空']
  if (field.requiredWhen) lines.push(`填写提示：${field.requiredWhen}`)
  if (field.description) lines.push(`填写说明：${field.description}`)
  if (field.options?.length) lines.push('可选值：请参考“可选值参考”工作表或单元格下拉列表')
  return lines.join('\n')
}

function buildGuideRows(fields: CaseImportTemplateField[]) {
  return fields.map((field) => ({
    字段: field.label,
    是否必填: field.required ? '必填' : field.requiredWhen ? '条件必填' : '可空',
    填写建议: field.description,
    示例: field.example || '',
    注意事项: field.requiredWhen || (field.options?.length ? '优先使用下拉选择，避免手填错误' : '按业务需要填写'),
    用户提示: FIELD_USER_TIPS[field.key] || (field.required ? '建议优先填写' : '按需填写'),
  }))
}

function buildBatchGuideRows(fields: CaseImportTemplateField[]) {
  return fields.map((field) => ({
    设置项: field.label,
    是否必填: field.required ? '必填' : field.requiredWhen ? '条件必填' : '可空',
    填写建议: field.description,
    示例: field.example || '',
    注意事项: field.requiredWhen || (field.options?.length ? '优先从下拉值中选择，避免手填出错' : '按本次导入统一设置'),
    用户提示: DICTIONARY_GROUP_DESCRIPTIONS[field.key] || FIELD_USER_TIPS[field.key] || '按本次导入统一设置',
  }))
}

function buildDropdownGroups(fields: CaseImportTemplateField[]) {
  const orderedKeys = ['agencyScope', 'baseStatus', 'agencyStage', 'agencyMatter', 'caseCategory', 'defaultCaseCategory', 'riskLevel', 'defaultRiskLevel', 'causeCode']
  return orderedKeys
    .map((key) => fields.find(field => field.key === key))
    .filter((field): field is CaseImportTemplateField => !!field)
    .map((field) => ({
      key: field.key,
      title: field.label,
      values: Array.from(new Set((field.options || []).map(item => normalizeCell(item)).filter(Boolean))),
      description: DICTIONARY_GROUP_DESCRIPTIONS[field.key] || field.description,
    }))
    .filter(group => group.values.length > 0)
}

function buildExampleRows(fields: CaseImportTemplateField[]) {
  const getOption = (key: string, index: number, fallback: string) => {
    const field = fields.find(item => item.key === key)
    return field?.options?.[index] || field?.options?.[0] || fallback
  }
  return [
    {
      externalCaseNo: 'LJ-2026-001',
      caseCategory: getOption('caseCategory', 0, '执行案件'),
      clientGroup: '北京示例科技有限公司',
      clientIdentityGroup: '91110108MA00000001',
      respondentGroup: '张三；李四',
      respondentIdentityGroup: '110101199001011234；110101199202023456',
      caseName: '',
      causeCode: getOption('causeCode', 0, '借款合同纠纷'),
      executionBasisType: '民事判决书',
      executionBasisNo: '(2025)京0105民初123号',
      executionBasisOrg: '北京市朝阳区人民法院',
      executionBasisDate: '2025/11/08',
      performanceDueDays: '10',
      debtAmountRaw: '128000',
      executionBasisText: '一、被告于判决生效后十日内向原告偿还借款本金 128000 元；二、驳回其他诉讼请求。',
      intakeDate: '2026/05/08',
      sourceLawyerName: 'zhangsan',
      managerLawyerName: '李主管',
      leadLawyerName: 'wangwu',
    },
    {
      externalCaseNo: 'LJ-2026-002',
      caseCategory: getOption('caseCategory', 0, '执行案件'),
      clientGroup: '上海示例商贸有限公司；上海乙公司',
      clientIdentityGroup: '91310000MA1K654321；91310000MA1K999999',
      respondentGroup: '杭州某某贸易有限公司',
      respondentIdentityGroup: '91330000MA1K888888',
      caseName: '',
      causeCode: getOption('causeCode', 1, '买卖合同纠纷'),
      executionBasisType: '民事调解书',
      executionBasisNo: '(2024)沪0115民初456号',
      executionBasisOrg: '上海市浦东新区人民法院',
      executionBasisDate: '2024/06/21',
      performanceDueDays: '30',
      debtAmountRaw: '56000',
      executionBasisText: '被告分三期支付货款，最后一期于 2024/07/21 前付清。',
      intakeDate: '2026/05/08',
      sourceLawyerName: 'zhangsan',
      managerLawyerName: '',
      leadLawyerName: 'wangwu',
    },
    {
      externalCaseNo: 'LJ-2026-003',
      caseCategory: getOption('caseCategory', 0, '执行案件'),
      clientGroup: '深圳示例供应链有限公司',
      clientIdentityGroup: '91440300MA5K123456',
      respondentGroup: '广州某某实业有限公司；王五',
      respondentIdentityGroup: '91440101MA59ABCDEFG；未知',
      caseName: '',
      causeCode: getOption('causeCode', 2, '服务合同纠纷'),
      executionBasisType: '仲裁裁决书',
      executionBasisNo: '(2023)深仲裁字第888号',
      executionBasisOrg: '深圳仲裁委员会',
      executionBasisDate: '2023/12/01',
      performanceDueDays: '15',
      debtAmountRaw: '98000/违约金另计',
      executionBasisText: '被申请人于裁决生效后十五日内支付服务费本金 98000 元及违约金。',
      intakeDate: '2026/05/08',
      sourceLawyerName: 'zhangsan',
      managerLawyerName: '李主管',
      leadLawyerName: 'wangwu',
    },
  ]
}

function normalizeBatchConfigPayload() {
  return {
    agencyScope: normalizeCell(batchConfig.value.agencyScope),
    baseStatus: normalizeCell(batchConfig.value.baseStatus),
    agencyStage: normalizeCell(batchConfig.value.agencyStage),
    agencyMatter: normalizeCell(batchConfig.value.agencyMatter),
    defaultCaseCategory: normalizeCell(batchConfig.value.defaultCaseCategory),
    defaultRiskLevel: normalizeCell(batchConfig.value.defaultRiskLevel),
  }
}

function validateBatchConfigForm(config: CaseImportBatchConfig): string[] {
  const normalized = {
    agencyScope: normalizeCell(config.agencyScope),
    baseStatus: normalizeCell(config.baseStatus),
    agencyStage: normalizeCell(config.agencyStage),
    agencyMatter: normalizeCell(config.agencyMatter),
    defaultCaseCategory: normalizeCell(config.defaultCaseCategory),
    defaultRiskLevel: normalizeCell(config.defaultRiskLevel),
  }
  const issues: string[] = []
  if (!normalized.agencyScope) {
    issues.push('请选择本次导入适用的代理范围')
  }
  if (normalized.agencyScope === '全流程代理' && !normalized.baseStatus) {
    issues.push('已选择全流程代理，请补充基础状态')
  }
  if (normalized.agencyScope === '阶段代理' && !normalized.agencyStage) {
    issues.push('已选择阶段代理，请补充办理阶段')
  }
  if (normalized.agencyScope === '事项代理' && !normalized.agencyMatter) {
    issues.push('已选择事项代理，请补充办理事项')
  }
  if (!normalized.defaultCaseCategory) {
    issues.push('请选择空白案件默认使用的案件类别')
  }
  if (!normalized.defaultRiskLevel) {
    issues.push('请选择空白案件默认使用的风险等级')
  }
  return issues
}

function getBatchFieldOptions(key: string): string[] {
  return batchFields.value.find(field => field.key === key)?.options || []
}

function getBatchFieldLabel(key: string): string {
  return batchFields.value.find(field => field.key === key)?.label || key
}

function triggerWorkbookDownload(fileName: string, buffer: ArrayBuffer) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function styleHeaderRow(row: any, fillColor = 'FF1F4B99') {
  row.height = 24
  row.eachCell((cell: any) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillColor } }
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFD9E2F2' } },
      left: { style: 'thin', color: { argb: 'FFD9E2F2' } },
      bottom: { style: 'thin', color: { argb: 'FFD9E2F2' } },
      right: { style: 'thin', color: { argb: 'FFD9E2F2' } },
    }
  })
}

function resetState() {
  fileMeta.value = null
  parsedHeaders.value = []
  parsedRows.value = []
  localIssues.value = []
  precheckResult.value = null
  commitResult.value = null
  allowPartial.value = false
}

async function ensureTemplateMeta() {
  if (templateMeta.value || templateLoading.value) return
  templateLoading.value = true
  try {
    templateMeta.value = await caseApi.getBatchImportTemplateMeta()
  } catch (error) {
    toast.error(extractApiError(error).message || '加载模板信息失败，请稍后重试')
  } finally {
    templateLoading.value = false
  }
}

function closeDialog() {
  if (isBusy.value) return
  emit('update:modelValue', false)
}

function compareHeaders(actual: string[], expected: string[]): string[] {
  const issues: string[] = []
  const normalizedActual = actual.map(item => item.replace(/\s+/g, ''))
  const normalizedExpected = expected.map(item => item.replace(/\s+/g, ''))
  const relevantActual = actual.slice(0, expected.length)
  const relevantActualNormalized = normalizedActual.slice(0, expected.length)
  const missing = expected.filter((header, index) => !relevantActualNormalized.includes(normalizedExpected[index] || ''))
  const unexpected = relevantActual.filter(header => !normalizedExpected.includes(header.replace(/\s+/g, '')))
  if (missing.length) issues.push(`缺少模板列：${missing.join('、')}`)
  if (unexpected.length) issues.push(`发现不属于模板的列：${unexpected.join('、')}`)
  const misordered: string[] = []
  const maxLength = expected.length
  for (let index = 0; index < maxLength; index += 1) {
    if ((relevantActualNormalized[index] || '') === (normalizedExpected[index] || '')) continue
    if (expected[index] || relevantActual[index]) {
      misordered.push(`第 ${index + 1} 列应为“${expected[index] || '空'}”，当前为“${relevantActual[index] || '空'}”`)
    }
  }
  if (misordered.length) issues.push(...misordered.slice(0, 4))
  return issues
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  await parseWorkbook(file)
  input.value = ''
}

async function parseWorkbook(file: File) {
  await ensureTemplateMeta()
  resetState()
  parsing.value = true
  try {
    const ext = normalizeCell(file.name.split('.').pop()).toLowerCase()
    const meta = templateMeta.value
    if (!meta) throw new Error('模板信息尚未准备好，请稍后重试')
    if (!meta.allowedExtensions.includes(ext)) {
      throw new Error('仅支持 .xls / .xlsx 文件')
    }
    if (file.size > meta.maxFileSize) {
      throw new Error(`文件大小不能超过 ${Math.round(meta.maxFileSize / 1024 / 1024)}MB`)
    }

    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: false, cellDates: true })
    const firstSheetName = workbook.SheetNames[0]
    if (!firstSheetName) throw new Error('Excel 文件中未找到工作表')
    const worksheet = workbook.Sheets[firstSheetName]
    if (!worksheet) throw new Error('无法读取 Excel 的第一个工作表')

    const matrix = XLSX.utils.sheet_to_json(worksheet, { header: 1, raw: false, defval: '' }) as Array<Array<unknown>>
    const headers = (matrix[0] || []).map(normalizeCell)
    const rows = matrix.slice(1)
      .filter(row => row.some(cell => normalizeCell(cell)))
      .map((row) => {
        const record: ParsedImportRow = {}
        headers.forEach((header, index) => {
          record[header] = normalizeCell(row[index])
        })
        return record
      })

    if (!headers.length) throw new Error('Excel 首行未识别到表头，请重新下载模板后填写')
    if (!rows.length) throw new Error('Excel 中没有可导入的数据，请先填写案件信息')

    fileMeta.value = { name: file.name, size: file.size, ext }
    parsedHeaders.value = headers
    parsedRows.value = rows
    localIssues.value = compareHeaders(headers, expectedHeaders.value)

    if (localIssues.value.length) {
      toast.error('表头与模板不一致，请重新下载模板并按原列顺序填写后再预检')
    } else {
      toast.info(`已读取 ${rows.length} 行，请先执行预检`)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Excel 读取失败，请稍后重试'
    localIssues.value = [message]
    toast.error(message)
  } finally {
    parsing.value = false
  }
}

async function downloadTemplate() {
  try {
    const staticTemplateResponse = await fetch(STATIC_TEMPLATE_URL, { cache: 'no-store' })
    if (staticTemplateResponse.ok) {
      const buffer = await staticTemplateResponse.arrayBuffer()
      triggerWorkbookDownload(STATIC_TEMPLATE_DOWNLOAD_NAME, buffer)
      return
    }
  } catch {
    // Fallback to the generated template if the static asset is unavailable.
  }

  await ensureTemplateMeta()
  const meta = templateMeta.value
  if (!meta) return

  try {
    const ExcelJSModule = await import('exceljs')
    const ExcelJS = ExcelJSModule.default
    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'LegalCoop'
    workbook.created = new Date()
    workbook.modified = new Date()
    const templateFields = downloadableTemplateFields.value

    const mainSheet = workbook.addWorksheet(meta.sheetName, {
      views: [{ state: 'frozen', ySplit: 1 }],
    })
    mainSheet.columns = templateFields.map(field => ({
      header: field.label,
      key: field.key,
      width: getTemplateColumnWidth(field),
    }))
    styleHeaderRow(mainSheet.getRow(1))
    mainSheet.autoFilter = `A1:${mainSheet.getColumn(templateFields.length).letter}1`
    mainSheet.addRows(Array.from({ length: TEMPLATE_INPUT_ROW_COUNT }, () => {
      const row: Record<string, string> = {}
      templateFields.forEach((field) => {
        row[field.key] = ''
      })
      return row
    }))

    templateFields.forEach((field, index) => {
      const columnIndex = index + 1
      const column = mainSheet.getColumn(columnIndex)
      column.alignment = { vertical: 'middle' }
      if (TEMPLATE_TEXT_FIELD_KEYS.has(field.key)) {
        column.numFmt = '@'
      }

      const headerCell = mainSheet.getCell(1, columnIndex)
      headerCell.note = buildFieldNote(field)
      if (field.required) {
        headerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC0392B' } }
      } else if (field.requiredWhen) {
        headerCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0AD4E' } }
      }
    })

    const guideSheet = workbook.addWorksheet('填写说明')
    guideSheet.columns = [
      { header: '字段', key: '字段', width: 24 },
      { header: '是否必填', key: '是否必填', width: 12 },
      { header: '填写建议', key: '填写建议', width: 38 },
      { header: '示例', key: '示例', width: 28 },
      { header: '注意事项', key: '注意事项', width: 42 },
      { header: '用户提示', key: '用户提示', width: 28 },
    ]
    guideSheet.addRows(buildGuideRows(templateFields))
    styleHeaderRow(guideSheet.getRow(1))
    guideSheet.views = [{ state: 'frozen', ySplit: 1 }]
    guideSheet.autoFilter = 'A1:F1'

    if (meta.batchFields?.length) {
      const batchSheet = workbook.addWorksheet('导入设置')
      batchSheet.columns = [
        { header: '设置项', key: '设置项', width: 24 },
        { header: '是否必填', key: '是否必填', width: 12 },
        { header: '填写建议', key: '填写建议', width: 38 },
        { header: '示例', key: '示例', width: 28 },
        { header: '注意事项', key: '注意事项', width: 42 },
        { header: '用户提示', key: '用户提示', width: 34 },
      ]
      batchSheet.addRows(buildBatchGuideRows(meta.batchFields))
      styleHeaderRow(batchSheet.getRow(1), 'FF0F766E')
      batchSheet.views = [{ state: 'frozen', ySplit: 1 }]
      batchSheet.autoFilter = 'A1:F1'
    }

    const dropdownGroups = buildDropdownGroups([...(meta.fields || []), ...(meta.batchFields || [])])
    const dictionarySheet = workbook.addWorksheet('可选值参考')
    dictionarySheet.columns = [
      { header: '类别', key: '类别', width: 24 },
      { header: '可选值', key: '可选值', width: 24 },
      { header: '说明', key: '说明', width: 44 },
    ]
    const dictionaryRows = dropdownGroups.flatMap(group =>
      group.values.map(value => ({
        类别: group.title,
        可选值: value,
        说明: group.description,
      }))
    )
    dictionarySheet.addRows(dictionaryRows)
    styleHeaderRow(dictionarySheet.getRow(1))
    dictionarySheet.views = [{ state: 'frozen', ySplit: 1 }]
    dictionarySheet.autoFilter = 'A1:C1'

    const dictionaryRangeByField = new Map<string, string>()
    let helperColumnIndex = 5
    dropdownGroups.forEach((group) => {
      const helperColumn = dictionarySheet.getColumn(helperColumnIndex)
      helperColumn.width = Math.max(group.title.length * 2 + 4, 20)
      dictionarySheet.getCell(1, helperColumnIndex).value = group.title
      dictionarySheet.getCell(1, helperColumnIndex).font = { bold: true, color: { argb: 'FF1F1F1F' } }
      dictionarySheet.getCell(1, helperColumnIndex).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE9EEF8' } }
      group.values.forEach((value, optionIndex) => {
        dictionarySheet.getCell(optionIndex + 2, helperColumnIndex).value = value
      })
      dictionaryRangeByField.set(group.key, `'可选值参考'!$${helperColumn.letter}$2:$${helperColumn.letter}$${group.values.length + 1}`)
      helperColumnIndex += 1
    })

    meta.fields.forEach((field, fieldIndex) => {
      const formula = dictionaryRangeByField.get(field.key)
      if (!formula) return
      for (let rowIndex = 2; rowIndex <= TEMPLATE_INPUT_ROW_COUNT + 1; rowIndex += 1) {
        mainSheet.getCell(rowIndex, fieldIndex + 1).dataValidation = {
          type: 'list',
          allowBlank: true,
          formulae: [formula],
          showInputMessage: true,
          promptTitle: field.label,
          prompt: DICTIONARY_GROUP_DESCRIPTIONS[field.key] || `请从下拉列表中选择${field.label}`,
          showErrorMessage: true,
          errorTitle: '请选择模板提供的可选值',
          error: `请从下拉列表中选择“${field.label}”`,
        }
      }
    })

    const exampleSheet = workbook.addWorksheet('填写示例')
    exampleSheet.columns = templateFields.map(field => ({
      header: field.label,
      key: field.key,
      width: getTemplateColumnWidth(field),
    }))
    exampleSheet.addRows(buildExampleRows(meta.fields))
    styleHeaderRow(exampleSheet.getRow(1))
    exampleSheet.views = [{ state: 'frozen', ySplit: 1 }]
    exampleSheet.autoFilter = `A1:${exampleSheet.getColumn(templateFields.length).letter}1`
    templateFields.forEach((field, index) => {
      if (TEMPLATE_TEXT_FIELD_KEYS.has(field.key)) {
        exampleSheet.getColumn(index + 1).numFmt = '@'
      }
    })

    const commonErrorSheet = workbook.addWorksheet('常见问题')
    commonErrorSheet.columns = [
      { header: '常见提示', key: '常见提示', width: 28 },
      { header: '原因', key: '原因', width: 42 },
      { header: '怎么处理', key: '怎么处理', width: 56 },
    ]
    commonErrorSheet.addRows(COMMON_ERROR_ROWS)
    styleHeaderRow(commonErrorSheet.getRow(1))
    commonErrorSheet.views = [{ state: 'frozen', ySplit: 1 }]
    commonErrorSheet.autoFilter = 'A1:C1'

    const workflowSheet = workbook.addWorksheet('操作步骤')
    workflowSheet.columns = [
      { header: '导入步骤', key: '导入步骤', width: 20 },
      { header: '说明', key: '说明', width: 80 },
    ]
    workflowSheet.addRows(WORKFLOW_ROWS)
    styleHeaderRow(workflowSheet.getRow(1))
    workflowSheet.views = [{ state: 'frozen', ySplit: 1 }]
    workflowSheet.autoFilter = 'A1:B1'

    const buffer = await workbook.xlsx.writeBuffer()
    triggerWorkbookDownload(`案件批量导入模板_${meta.version}.xlsx`, buffer)
  } catch (error) {
    toast.error(extractApiError(error).message || '下载模板失败，请稍后重试')
  }
}

async function runPrecheck() {
  if (!fileMeta.value || !parsedRows.value.length) return
  if (batchConfigIssues.value.length) {
    toast.error(batchIssueText.value || '请先补齐导入设置')
    return
  }
  prechecking.value = true
  precheckResult.value = null
  commitResult.value = null
  try {
    const result = await caseApi.precheckBatchImport({
      fileMeta: fileMeta.value,
      headers: parsedHeaders.value,
      rows: parsedRows.value,
      batchConfig: normalizeBatchConfigPayload(),
    })
    precheckResult.value = result
    allowPartial.value = result.summary.invalidCount > 0
    if (result.summary.invalidCount > 0) {
      toast.info(`预检完成：${result.summary.validCount} 行可继续导入，${result.summary.invalidCount} 行需先修改`)
    } else if ((result.summary.warningCount || 0) > 0) {
      toast.info(`预检通过：共 ${result.summary.validCount} 行可导入，另有 ${result.summary.warningCount} 条提醒建议先核对`)
    } else {
      toast.success(`预检通过：共 ${result.summary.validCount} 行可导入`)
    }
  } catch (error) {
    toast.error(extractApiError(error).message || '预检未完成，请稍后重试')
  } finally {
    prechecking.value = false
  }
}

async function commitImport() {
  if (!fileMeta.value || !precheckResult.value) return
  if (batchConfigIssues.value.length) {
    toast.error(batchIssueText.value || '请先补齐导入设置')
    return
  }
  importing.value = true
  commitResult.value = null
  try {
    const result = await caseApi.commitBatchImport({
      fileMeta: fileMeta.value,
      headers: parsedHeaders.value,
      rows: parsedRows.value,
      batchConfig: normalizeBatchConfigPayload(),
      allowPartial: allowPartial.value,
    })
    commitResult.value = result
    emit('imported', result)
    if (result.failedCount > 0) {
      toast.info(`导入完成：成功 ${result.successCount} 行，另有 ${result.failedCount} 行未导入`)
    } else {
      toast.success(`导入完成：已成功导入 ${result.successCount} 个案件`)
    }
  } catch (error: any) {
    const apiData = error?.response?.data?.data
    if (apiData?.created || apiData?.failedRows) {
      commitResult.value = apiData as CaseImportCommitResult
    } else if (apiData?.rows && apiData?.summary) {
      precheckResult.value = apiData as CaseImportPrecheckResult
    }
    toast.error(extractApiError(error).message || '正式导入未完成，请稍后重试')
  } finally {
    importing.value = false
  }
}

function buildIssueText(row: CaseImportRowResult): string {
  return row.issues.map(issue => `${issue.field}：${issue.message}`).join('；')
}

function buildWarningText(row: CaseImportRowResult): string {
  return (row.warnings || []).map(issue => `${issue.field}：${issue.message}`).join('；')
}

function downloadFailureReport(rows: CaseImportRowResult[], fileName: string) {
  if (!rows.length) return
  const workbook = XLSX.utils.book_new()
  const exportRows = rows.map((row) => {
    const source = parsedRows.value[row.rowNo - 2] || {}
    const record: Record<string, string | number> = {}
    expectedHeaders.value.forEach((header) => {
      record[header] = source[header] || ''
    })
    record['错误字段'] = Array.from(new Set(row.issues.map(issue => issue.field))).join(' / ')
    record['错误说明'] = buildIssueText(row)
    return record
  })
  const sheet = XLSX.utils.json_to_sheet(exportRows)
  sheet['!cols'] = [
    ...expectedHeaders.value.map(() => ({ wch: 18 })),
    { wch: 18 },
    { wch: 72 },
  ]
  XLSX.utils.book_append_sheet(workbook, sheet, '失败明细')
  XLSX.writeFile(workbook, fileName)
}
</script>

<template>
  <teleport to="body">
    <div v-if="modelValue" class="case-import-modal">
      <div class="case-import-modal__mask" @click="closeDialog" />
      <div class="case-import-modal__panel">
        <header class="case-import-modal__header">
          <div>
            <p class="case-import-modal__eyebrow">案件导入</p>
            <h2>批量导入案件</h2>
            <p class="case-import-modal__subtitle">下载模板、填写案件信息、先预检再导入。系统会按当前账号权限处理；主管律师、主办律师和协作成员会决定案件后续可见性。</p>
          </div>
          <button class="case-import-modal__close" :disabled="isBusy" @click="closeDialog">关闭</button>
        </header>

        <section class="case-import-modal__hero">
          <div class="hero-card">
            <span class="hero-card__label">当前模板</span>
            <strong>{{ templateMeta?.version || '加载中…' }}</strong>
          </div>
          <div class="hero-card">
            <span class="hero-card__label">单次最多</span>
            <strong>{{ templateMeta?.maxRows || 0 }} 行</strong>
          </div>
          <div class="hero-card">
            <span class="hero-card__label">文件大小</span>
            <strong>{{ templateMeta ? formatFileSize(templateMeta.maxFileSize) : '—' }}</strong>
          </div>
          <div class="case-import-modal__hero-actions">
            <button class="btn-secondary" :disabled="templateLoading || isBusy" @click="downloadTemplate">下载模板</button>
            <label class="btn-secondary btn-upload">
              上传 Excel
              <input type="file" accept=".xls,.xlsx" :disabled="isBusy" @change="handleFileChange" />
            </label>
          </div>
        </section>

        <section class="case-import-modal__body">
          <div v-if="templateMeta?.notes.length" class="info-card">
            <h3>填写前请注意</h3>
            <ul class="info-list">
              <li v-for="note in templateMeta.notes" :key="note">{{ note }}</li>
            </ul>
          </div>

          <div v-if="batchFields.length" class="info-card">
            <div class="table-card__header">
              <div>
                <h3>本次导入设置</h3>
                <p>请先选好本次导入统一使用的代理范围、办理阶段或办理事项、案件类别和风险等级。</p>
              </div>
            </div>
            <div class="batch-grid">
              <label class="field-card">
                <span class="field-label">{{ getBatchFieldLabel('agencyScope') }}</span>
                <select v-model="batchConfig.agencyScope" class="field-control" data-batch-field="agencyScope" :disabled="isBusy">
                  <option value="">请选择</option>
                  <option v-for="option in getBatchFieldOptions('agencyScope')" :key="`agencyScope-${option}`" :value="option">{{ option }}</option>
                </select>
                <span class="field-hint">{{ DICTIONARY_GROUP_DESCRIPTIONS.agencyScope }}</span>
              </label>

              <label class="field-card">
                <span class="field-label">{{ getBatchFieldLabel('baseStatus') }}</span>
                <select v-model="batchConfig.baseStatus" class="field-control" data-batch-field="baseStatus" :disabled="isBusy || batchConfig.agencyScope !== '全流程代理'">
                  <option value="">请选择</option>
                  <option v-for="option in getBatchFieldOptions('baseStatus')" :key="`baseStatus-${option}`" :value="option">{{ option }}</option>
                </select>
                <span class="field-hint">{{ DICTIONARY_GROUP_DESCRIPTIONS.baseStatus }}</span>
              </label>

              <label class="field-card">
                <span class="field-label">{{ getBatchFieldLabel('agencyStage') }}</span>
                <select v-model="batchConfig.agencyStage" class="field-control" data-batch-field="agencyStage" :disabled="isBusy || batchConfig.agencyScope !== '阶段代理'">
                  <option value="">请选择</option>
                  <option v-for="option in getBatchFieldOptions('agencyStage')" :key="`agencyStage-${option}`" :value="option">{{ option }}</option>
                </select>
                <span class="field-hint">{{ DICTIONARY_GROUP_DESCRIPTIONS.agencyStage }}</span>
              </label>

              <label class="field-card">
                <span class="field-label">{{ getBatchFieldLabel('agencyMatter') }}</span>
                <select v-model="batchConfig.agencyMatter" class="field-control" data-batch-field="agencyMatter" :disabled="isBusy || batchConfig.agencyScope !== '事项代理'">
                  <option value="">请选择</option>
                  <option v-for="option in getBatchFieldOptions('agencyMatter')" :key="`agencyMatter-${option}`" :value="option">{{ option }}</option>
                </select>
                <span class="field-hint">{{ DICTIONARY_GROUP_DESCRIPTIONS.agencyMatter }}</span>
              </label>

              <label class="field-card">
                <span class="field-label">{{ getBatchFieldLabel('defaultCaseCategory') }}</span>
                <select v-model="batchConfig.defaultCaseCategory" class="field-control" data-batch-field="defaultCaseCategory" :disabled="isBusy">
                  <option value="">请选择</option>
                  <option v-for="option in getBatchFieldOptions('defaultCaseCategory')" :key="`defaultCaseCategory-${option}`" :value="option">{{ option }}</option>
                </select>
                <span class="field-hint">空白案件类别将使用这里的默认值。</span>
              </label>

              <label class="field-card">
                <span class="field-label">{{ getBatchFieldLabel('defaultRiskLevel') }}</span>
                <select v-model="batchConfig.defaultRiskLevel" class="field-control" data-batch-field="defaultRiskLevel" :disabled="isBusy">
                  <option value="">请选择</option>
                  <option v-for="option in getBatchFieldOptions('defaultRiskLevel')" :key="`defaultRiskLevel-${option}`" :value="option">{{ option }}</option>
                </select>
                <span class="field-hint">空白风险等级将使用这里的默认值。</span>
              </label>
            </div>
          </div>

          <div v-if="fileMeta" class="file-card">
            <div>
              <p class="file-card__name">{{ fileMeta.name }}</p>
              <p class="file-card__meta">{{ parsedRows.length }} 行数据 · {{ formatFileSize(fileMeta.size) }}</p>
            </div>
            <button class="btn-secondary" :disabled="isBusy" @click="resetState">重新选择文件</button>
          </div>

          <div v-if="!fileMeta" class="empty-state">
            <strong>上传并预检</strong>
            <p>请先下载模板并在第一张工作表中填写案件信息。本页选择的导入设置无需写入 Excel，填写完成后再上传并预检。</p>
          </div>

          <div v-if="batchConfigIssues.length" class="state-banner state-banner--error">
            {{ batchIssueText }}
          </div>

          <div v-if="localIssues.length" class="state-banner state-banner--error">
            {{ localIssueText }}
          </div>

          <div v-if="hasParsedFile" class="summary-grid">
            <div class="summary-card">
              <span>已读取行数</span>
              <strong>{{ parsedRows.length }}</strong>
            </div>
            <div class="summary-card">
              <span>表头检查</span>
              <strong>{{ localIssues.length ? '待修改' : '已通过' }}</strong>
            </div>
            <div class="summary-card">
              <span>预检进度</span>
              <strong>{{ precheckResult ? '已完成' : '待开始' }}</strong>
            </div>
            <div class="summary-card">
              <span>导入设置</span>
              <strong>{{ batchConfigIssues.length ? '待补充' : '已就绪' }}</strong>
            </div>
          </div>

          <div v-if="precheckResult" class="result-card">
            <div class="result-card__header">
              <div>
                <h3>预检结果</h3>
                <p>
                  可继续导入 {{ precheckResult.summary.validCount }} 行，需先修改 {{ precheckResult.summary.invalidCount }} 行，
                  提醒 {{ precheckResult.summary.warningCount || 0 }} 条
                </p>
              </div>
              <label class="partial-switch">
                <input v-model="allowPartial" type="checkbox" :disabled="importing || !precheckResult.summary.invalidCount" />
                仅导入预检通过的行
              </label>
            </div>

            <div v-if="precheckResult.fileIssues.length || !precheckResult.headerValidation.valid" class="state-banner state-banner--error">
              <template v-if="precheckResult.fileIssues.length">
                {{ precheckResult.fileIssues.map(issue => `${issue.field}：${issue.message}`).join('；') }}
              </template>
              <template v-else>
                表头与模板不一致，请重新下载模板后按原列顺序填写。
              </template>
            </div>

            <div v-if="(precheckResult.summary.warningCount || 0) > 0" class="state-banner state-banner--warning">
              存在需先核对的提醒，建议重点检查日期、金额、证件号和执行依据信息。
            </div>

            <div v-if="previewValidRows.length" class="table-card">
              <div class="table-card__header">
                <h4>可导入行预览</h4>
                <span>展示前 {{ previewValidRows.length }} 行</span>
              </div>
              <table class="result-table">
                <thead>
                  <tr>
                    <th>行号</th>
                    <th>案件名称</th>
                    <th>委托人</th>
                    <th>代理范围</th>
                    <th>阶段/事项</th>
                    <th>类别</th>
                    <th>执行总金额</th>
                    <th>预警</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in previewValidRows" :key="`valid-${row.rowNo}`">
                    <td>{{ row.rowNo }}</td>
                    <td>{{ row.preview.caseName }}</td>
                    <td>{{ row.preview.clientName }}</td>
                    <td>{{ row.preview.agencyScopeLabel }}</td>
                    <td>{{ row.preview.stageOrMatterLabel || '' }}</td>
                    <td>{{ row.preview.caseCategoryLabel }}</td>
                    <td>{{ formatAmount(resolvePreviewExecutionTotalAmount(row)) }}</td>
                    <td>{{ buildWarningText(row) || '' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="precheckResult.invalidRows.length" class="table-card">
              <div class="table-card__header">
                <h4>需先修改的行</h4>
                <div class="table-card__actions">
                  <span>{{ precheckResult.invalidRows.length }} 行</span>
                  <button class="btn-secondary" @click="downloadFailureReport(precheckResult.invalidRows, `案件导入预检失败明细_${Date.now()}.xlsx`)">下载失败明细</button>
                </div>
              </div>
              <table class="result-table">
                <thead>
                  <tr>
                    <th>行号</th>
                    <th>案件名称</th>
                    <th>委托人</th>
                    <th>问题</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in precheckResult.invalidRows" :key="`invalid-${row.rowNo}`">
                    <td>{{ row.rowNo }}</td>
                    <td>{{ row.caseName || '待自动生成' }}</td>
                    <td>{{ row.clientName || '' }}</td>
                    <td>{{ buildIssueText(row) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div v-if="commitResult" class="result-card result-card--commit">
            <div class="result-card__header">
              <div>
                <h3>导入结果</h3>
                <p>已导入 {{ commitResult.successCount }} 行，未导入 {{ commitResult.failedCount }} 行</p>
              </div>
            </div>

            <div v-if="commitResult.created.length" class="table-card">
              <div class="table-card__header">
                <h4>已导入案件</h4>
                <span>{{ commitResult.created.length }} 行</span>
              </div>
              <table class="result-table">
                <thead>
                  <tr>
                    <th>行号</th>
                    <th>案件编号</th>
                    <th>案件名称</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in commitResult.created" :key="`created-${row.rowNo}`">
                    <td>{{ row.rowNo }}</td>
                    <td>{{ row.caseNo || row.caseId || '' }}</td>
                    <td>{{ row.caseName || '' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="currentFailureRows.length" class="table-card">
              <div class="table-card__header">
                <h4>未导入的行</h4>
                <div class="table-card__actions">
                  <span>{{ currentFailureRows.length }} 行</span>
                  <button class="btn-secondary" @click="downloadFailureReport(currentFailureRows, `案件导入失败明细_${Date.now()}.xlsx`)">下载失败明细</button>
                </div>
              </div>
              <table class="result-table">
                <thead>
                  <tr>
                    <th>行号</th>
                    <th>案件名称</th>
                    <th>问题</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in currentFailureRows" :key="`commit-fail-${row.rowNo}`">
                    <td>{{ row.rowNo }}</td>
                    <td>{{ row.caseName || '待自动生成' }}</td>
                    <td>{{ buildIssueText(row) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <footer class="case-import-modal__footer">
          <p class="footer-hint">正式导入后，案件会按当前账号权限保存，并沿用现有案件建档规则。</p>
          <div class="footer-actions">
            <button class="btn-secondary" :disabled="isBusy" @click="closeDialog">取消</button>
            <button v-if="!precheckResult" class="btn-primary" :disabled="!canRunPrecheck" @click="runPrecheck">
              {{ prechecking ? '预检中…' : '开始预检' }}
            </button>
            <button v-else-if="!commitResult" class="btn-primary" :disabled="!canCommit" @click="commitImport">
              {{ importing ? '导入中…' : '正式导入' }}
            </button>
            <button v-else class="btn-primary" :disabled="isBusy" @click="closeDialog">关闭</button>
          </div>
        </footer>
      </div>
    </div>
  </teleport>
</template>

<style scoped>
.case-import-modal {
  position: fixed;
  inset: 0;
  z-index: 70;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'PingFang SC', 'Manrope', sans-serif;
}

.case-import-modal__mask {
  position: absolute;
  inset: 0;
  background: rgba(8, 20, 48, 0.22);
  backdrop-filter: blur(6px);
}

.case-import-modal__panel {
  position: relative;
  width: min(1180px, calc(100vw - 40px));
  max-height: calc(100vh - 40px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 6px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.94) 0%, rgba(249, 250, 255, 0.98) 18%, rgba(255, 255, 255, 1) 100%),
    var(--surface-container-lowest);
  box-shadow:
    0 24px 48px rgba(4, 16, 38, 0.12),
    0 0 24px rgba(10, 85, 255, 0.04),
    inset 0 1px 0 rgba(255, 255, 255, 0.7);
}

.case-import-modal__header,
.case-import-modal__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 24px;
  background: rgba(255, 255, 255, 0.74);
}

.case-import-modal__header {
  background: rgba(240, 243, 255, 0.82);
}

.case-import-modal__footer {
  background: rgba(240, 243, 255, 0.78);
}

.case-import-modal__eyebrow {
  margin: 0 0 6px;
  font-size: 0.6875rem;
  color: var(--text-secondary);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.case-import-modal__header h2,
.result-card__header h3,
.table-card__header h4,
.info-card h3 {
  margin: 0;
  font-size: 1.1rem;
}

.case-import-modal__subtitle,
.result-card__header p,
.table-card__header span,
.file-card__meta,
.footer-hint,
.info-list,
.empty-state p {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--text-secondary);
  line-height: 1.65;
}

.case-import-modal__close,
.btn-secondary,
.btn-primary {
  min-height: var(--control-height-default);
  padding: 0 16px;
  border-radius: var(--radius-default);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform 0.18s ease, filter 0.18s ease, border-color 0.18s ease;
}

.case-import-modal__close,
.btn-secondary {
  border: 1px solid rgba(196, 197, 217, 0.28);
  background: var(--surface-container-lowest);
  color: var(--on-surface);
}

.btn-primary {
  border: none;
  color: #fff;
  background: var(--button-primary-bg);
}

.case-import-modal__close:hover,
.btn-secondary:hover,
.btn-primary:hover {
  filter: brightness(0.98);
  transform: translateY(-1px);
}

.case-import-modal__close:disabled,
.btn-secondary:disabled,
.btn-primary:disabled {
  cursor: not-allowed;
  opacity: 0.55;
  transform: none;
}

.case-import-modal__hero,
.case-import-modal__body {
  padding: 20px 24px;
}

.case-import-modal__hero {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
  gap: 12px;
  background: linear-gradient(180deg, rgba(244, 247, 255, 0.84) 0%, rgba(255, 255, 255, 0.68) 100%);
}

.hero-card,
.info-card,
.file-card,
.summary-card,
.result-card,
.table-card,
.empty-state,
.state-banner {
  border-radius: 6px;
  background: var(--surface-container-lowest);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.72);
}

.hero-card {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.hero-card__label,
.summary-card span {
  font-size: 0.6875rem;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.hero-card strong,
.summary-card strong {
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-size: 1.25rem;
  letter-spacing: 0.1px;
}

.case-import-modal__hero-actions {
  display: flex;
  align-items: stretch;
  justify-content: flex-end;
  gap: 10px;
}

.btn-upload {
  position: relative;
  overflow: hidden;
}

.btn-upload input {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.case-import-modal__body {
  flex: 1;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  background: var(--surface);
}

.info-card,
.result-card,
.table-card,
.empty-state,
.state-banner,
.file-card {
  padding: 18px 20px;
}

.info-list {
  margin-top: 10px;
  padding-left: 18px;
}

.file-card,
.result-card__header,
.table-card__header,
.footer-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.file-card__name {
  margin: 0 0 4px;
  font-weight: 600;
}

.empty-state {
  min-height: 120px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
}

.state-banner {
  color: #b2251a;
  background: rgba(255, 245, 244, 0.95);
}

.state-banner--warning {
  color: #8a5a00;
  background: rgba(255, 247, 221, 0.96);
}

.batch-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
  margin-top: 14px;
}

.field-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border-radius: 6px;
  background: rgba(247, 250, 255, 0.9);
  border: 1px solid rgba(196, 197, 217, 0.15);
}

.field-label {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--on-surface);
}

.field-control {
  min-height: var(--control-height-default);
  padding: 0 12px;
  border-radius: 4px;
  border: 1px solid rgba(196, 197, 217, 0.15);
  background: var(--surface-container-lowest);
  color: var(--on-surface);
  font-size: 0.875rem;
}

.field-control:focus {
  outline: none;
  border-color: var(--primary);
  box-shadow: 0 0 0 1px rgba(0, 55, 208, 0.14);
}

.field-control:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.field-hint {
  font-size: 0.75rem;
  line-height: 1.6;
  color: var(--text-secondary);
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.summary-card {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.partial-switch {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.table-card__actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.result-table {
  width: 100%;
  margin-top: 14px;
  border-collapse: collapse;
  font-size: 0.8125rem;
}

.result-table th,
.result-table td {
  padding: 10px 12px;
  border-bottom: 1px solid rgba(196, 197, 217, 0.15);
  text-align: left;
  vertical-align: top;
}

.result-table th {
  font-size: 0.6875rem;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.footer-hint {
  max-width: 58%;
}

@media (max-width: 1080px) {
  .case-import-modal__panel {
    width: calc(100vw - 24px);
    max-height: calc(100vh - 24px);
  }

  .case-import-modal__hero {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .case-import-modal__hero-actions {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }

  .summary-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .batch-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .case-import-modal__header,
  .case-import-modal__hero,
  .case-import-modal__body,
  .case-import-modal__footer {
    padding: 16px;
  }

  .case-import-modal__header,
  .case-import-modal__footer,
  .file-card,
  .result-card__header,
  .table-card__header,
  .footer-actions {
    flex-direction: column;
    align-items: stretch;
  }

  .summary-grid,
  .batch-grid,
  .case-import-modal__hero {
    grid-template-columns: 1fr;
  }

  .footer-hint {
    max-width: none;
  }

  .table-card__actions {
    width: 100%;
    justify-content: space-between;
  }
}
</style>