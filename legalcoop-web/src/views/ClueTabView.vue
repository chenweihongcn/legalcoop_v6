<script setup lang="ts">
import { ref, computed, onMounted, watch, reactive, inject } from 'vue'
import { useAuthStore } from '../stores/auth'
import { extractApiError } from '../composables/useApiError'
import { dictApi } from '../api/dictionary'
import type { ClueStandardCatalog, ClueStandardTypeItem } from '../types/dictionary'

const props = defineProps<{ caseId: string }>()
const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()
const auth = useAuthStore()
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const userRole = computed<string>(() => ((auth as any).roleCode || 'senior_lawyer').toLowerCase())
const canRegister = computed(() => ['paralegal','assistant_lawyer','senior_lawyer','team_lead'].includes(userRole.value))
const canVerify = computed(() => ['senior_lawyer','team_lead'].includes(userRole.value))
const currentUserId = computed(() => (auth as any).userId || '')

// ── Inline edit state ──
const inlineEditClueId = ref<string | null>(null)
const inlineEditField = ref<string | null>(null)
const inlineEditValue = ref<string>('')
const inlineEditSaving = ref(false)

function canEditClue(cl: ClueItem): boolean {
  if (userRole.value === 'team_lead' || userRole.value === 'team_admin') return true
  return !!currentUserId.value && cl.createdBy === currentUserId.value
}

function startInlineEdit(cl: ClueItem, field: string, currentValue: string | number | null | undefined, evt?: Event) {
  if (!canEditClue(cl)) return
  evt?.stopPropagation()
  inlineEditClueId.value = cl.clueId
  inlineEditField.value = field
  inlineEditValue.value = currentValue != null ? String(currentValue) : ''
}

function cancelInlineEdit() {
  inlineEditClueId.value = null
  inlineEditField.value = null
  inlineEditValue.value = ''
}

async function saveInlineEdit(cl: ClueItem) {
  if (!inlineEditField.value || inlineEditSaving.value) return
  const field = inlineEditField.value
  const newValue = String(inlineEditValue.value ?? '').trim()
  // skip if value unchanged
  const oldValue = String((cl as unknown as Record<string, unknown>)[field] ?? '')
  if (newValue === oldValue) { cancelInlineEdit(); return }
  inlineEditSaving.value = true
  try {
    const apiClient = (await import('../api/client')).default
    const payload: Record<string, unknown> = {}
    if (field === 'amount') payload.amount = newValue ? Number(newValue) : null
    else payload[field] = newValue || null
    await apiClient.patch(`/api/tenant/cases/${props.caseId}/clues/${cl.clueId}`, payload)
    cancelInlineEdit()
    await fetchAll()
    if (selectedClue.value?.clueId === cl.clueId) {
      selectedClue.value = clues.value.find(c => c.clueId === cl.clueId) || null
    }
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : '保存失败'
  } finally { inlineEditSaving.value = false }
}

function isEditing(clueId: string, field: string): boolean {
  return inlineEditClueId.value === clueId && inlineEditField.value === field
}

// ── Panorama integration (injected by PropertyPanoramaView) ──
const panoramaSwitchToLedger = inject<(clueId?: string) => void>('panoramaSwitchToLedger', () => {})
const panoramaOnClueSync = inject<(p: { synced: boolean; assetId?: string }) => void>('panoramaOnClueSync', () => {})
const panoramaRefreshKpi = inject<() => void>('panoramaRefreshKpi', () => {})

// Toast for sync feedback
const toastMsg = ref('')
const toastVisible = ref(false)
const toastAction = ref<{ label: string; handler: () => void } | null>(null)
function showToast(msg: string, action?: { label: string; handler: () => void }) {
  toastMsg.value = msg
  toastAction.value = action || null
  toastVisible.value = true
  window.setTimeout(() => { toastVisible.value = false; toastAction.value = null }, action ? 5000 : 2800)
}

// ── Categories ──
type ClueFormFamily = 'BANK_ACCOUNT' | 'PROPERTY' | 'VEHICLE' | 'EQUITY' | 'INCOME' | 'VALUABLE' | 'DIGITAL' | 'RECEIVABLE' | 'OTHER'

interface ClueTypeMeta {
  code: string
  label: string
  icon: string
  familyKey: ClueFormFamily
  categoryCode: string
  categoryLabel: string
  typeKey: string | null
  isStandard: boolean
  sortOrder: number
}

interface ClueEntryCategory {
  code: string
  label: string
  icon: string
  sortOrder: number
  types: ClueTypeMeta[]
}

const STANDARD_CATEGORY_UI_META: Record<string, { label: string; icon: string }> = {
  ASSET: { label: '财产线索', icon: '🏦' },
  SUBJECT: { label: '主体线索', icon: '👤' },
  ADDRESS: { label: '地址线索', icon: '📍' },
  BUSINESS: { label: '经营线索', icon: '🏭' },
  FUNDS: { label: '资金线索', icon: '💸' },
  JUDICIAL_ENFORCEMENT: { label: '司法执行线索', icon: '⚖️' },
  PERFORMANCE_REPAYMENT: { label: '履行还款线索', icon: '💰' },
  EVASION_ENFORCEMENT: { label: '规避执行线索', icon: '🕵️' },
  OTHER: { label: '其他线索', icon: '📁' },
}

const FORM_FAMILY_ICON_MAP: Record<ClueFormFamily, string> = {
  BANK_ACCOUNT: '💰',
  PROPERTY: '🏠',
  VEHICLE: '🚗',
  EQUITY: '📊',
  INCOME: '🏭',
  VALUABLE: '💎',
  DIGITAL: '🌐',
  RECEIVABLE: '📄',
  OTHER: '📁',
}

const FORM_FAMILY_BY_STANDARD_TYPE_KEY: Partial<Record<string, ClueFormFamily>> = {
  BANK_ACCOUNT: 'BANK_ACCOUNT',
  REAL_ESTATE: 'PROPERTY',
  VEHICLE: 'VEHICLE',
  EQUITY: 'EQUITY',
  STOCK: 'EQUITY',
  RECEIVABLE: 'RECEIVABLE',
  HOUSING_FUND_SOCIAL_SECURITY_SALARY: 'INCOME',
  EQUIPMENT: 'VALUABLE',
  INVENTORY: 'VALUABLE',
  DIGITAL_ASSET: 'DIGITAL',
  OTHER: 'OTHER',
}

const clueStandardCatalog = ref<ClueStandardCatalog | null>(null)
const clueCatalogError = ref('')
const entryCategories = ref<ClueEntryCategory[]>([])
const selectedEntryCategoryCode = ref('')

const standardCategorySortMap = computed(() => {
  const map: Record<string, number> = {}
  for (const category of clueStandardCatalog.value?.categories || []) {
    map[category.categoryCode] = Number(category.sortOrder || 0)
  }
  return map
})

const standardCategoryLabelMap = computed(() => {
  const map: Record<string, string> = {}
  for (const category of clueStandardCatalog.value?.categories || []) {
    if (category.status === 'ENABLED') {
      map[category.categoryCode] = category.nameZh
    }
  }
  for (const [code, meta] of Object.entries(STANDARD_CATEGORY_UI_META)) {
    if (!map[code]) map[code] = meta.label
  }
  return map
})

function resolveClueFormFamily(code: string, typeKey?: string | null, categoryCode?: string | null): ClueFormFamily {
  const normalizedTypeKey = String(typeKey || '').trim().toUpperCase()
  const normalizedCategoryCode = String(categoryCode || '').trim().toUpperCase()
  if (normalizedTypeKey && FORM_FAMILY_BY_STANDARD_TYPE_KEY[normalizedTypeKey]) return FORM_FAMILY_BY_STANDARD_TYPE_KEY[normalizedTypeKey]!
  if (normalizedCategoryCode === 'ASSET' && normalizedTypeKey === 'REAL_ESTATE') return 'PROPERTY'
  if (normalizedCategoryCode === 'ASSET' && normalizedTypeKey === 'VEHICLE') return 'VEHICLE'
  if (normalizedCategoryCode === 'ASSET' && normalizedTypeKey === 'BANK_ACCOUNT') return 'BANK_ACCOUNT'
  if (normalizedCategoryCode === 'ASSET' && normalizedTypeKey === 'EQUITY') return 'EQUITY'
  if (normalizedCategoryCode === 'ASSET' && normalizedTypeKey === 'RECEIVABLE') return 'RECEIVABLE'
  return 'OTHER'
}

function resolveClueTypeIcon(categoryCode: string | null | undefined, familyKey: ClueFormFamily): string {
  const normalizedCategoryCode = String(categoryCode || '').trim().toUpperCase()
  if (familyKey !== 'OTHER') return FORM_FAMILY_ICON_MAP[familyKey]
  return STANDARD_CATEGORY_UI_META[normalizedCategoryCode]?.icon || FORM_FAMILY_ICON_MAP.OTHER
}

function buildStandardClueTypeMeta(type: ClueStandardTypeItem): ClueTypeMeta {
  const familyKey = resolveClueFormFamily(type.typeCode, type.typeKey, type.categoryCode)
  const categoryLabel = standardCategoryLabelMap.value[type.categoryCode]
    || STANDARD_CATEGORY_UI_META[type.categoryCode]?.label
    || type.categoryCode
  return {
    code: type.typeCode,
    label: type.nameZh,
    icon: resolveClueTypeIcon(type.categoryCode, familyKey),
    familyKey,
    categoryCode: type.categoryCode,
    categoryLabel,
    typeKey: type.typeKey || null,
    isStandard: true,
    sortOrder: Number(type.sortOrder || 0),
  }
}

function groupClueTypeMetasByCategory(items: ClueTypeMeta[]): ClueEntryCategory[] {
  const grouped = new Map<string, ClueEntryCategory>()
  for (const item of items) {
    if (!grouped.has(item.categoryCode)) {
      grouped.set(item.categoryCode, {
        code: item.categoryCode,
        label: item.categoryLabel,
        icon: STANDARD_CATEGORY_UI_META[item.categoryCode]?.icon || item.icon,
        sortOrder: standardCategorySortMap.value[item.categoryCode] ?? 999,
        types: [],
      })
    }
    grouped.get(item.categoryCode)!.types.push(item)
  }
  return Array.from(grouped.values())
    .map((category) => ({
      ...category,
      types: [...category.types].sort((left, right) => {
        if (left.sortOrder !== right.sortOrder) return left.sortOrder - right.sortOrder
        return left.label.localeCompare(right.label, 'zh-CN')
      }),
    }))
    .sort((left, right) => {
      if (left.sortOrder !== right.sortOrder) return left.sortOrder - right.sortOrder
      return left.label.localeCompare(right.label, 'zh-CN')
    })
}

function applyDefaultEntryType(preferredCode?: string) {
  const availableTypes = entryCategories.value.flatMap(category => category.types)
  if (!availableTypes.length) return
  const nextType = availableTypes.find(type => type.code === preferredCode)
    || availableTypes.find(type => type.code === 'ASSET_BANK_ACCOUNT')
    || availableTypes.find(type => type.code === 'BANK_ACCOUNT')
    || availableTypes.find(type => type.categoryCode === 'ASSET')
    || availableTypes[0]
  if (!nextType) return
  selectedEntryCategoryCode.value = nextType.categoryCode
  form.clueType = nextType.code
}

async function loadClueEntryCatalog() {
  clueCatalogError.value = ''
  try {
    const catalog = await dictApi.getClueStandardCatalog()
    const enabledStandardTypes = (catalog.types || []).filter(type => type.status === 'ENABLED')
    if (!enabledStandardTypes.length) {
      throw new Error('平台标准线索目录为空，请检查平台配置')
    }
    clueStandardCatalog.value = catalog
    entryCategories.value = groupClueTypeMetasByCategory(enabledStandardTypes.map(buildStandardClueTypeMeta))
    applyDefaultEntryType(form.clueType || undefined)
  } catch (e: unknown) {
    clueStandardCatalog.value = null
    entryCategories.value = []
    selectedEntryCategoryCode.value = ''
    clueCatalogError.value = extractApiError(e).message || '平台标准线索目录加载失败'
    showCreate.value = false
  }
}

const clueTypeMetaMap = computed(() => {
  const map: Record<string, ClueTypeMeta> = {}
  for (const type of (clueStandardCatalog.value?.types || []).filter(item => item.status === 'ENABLED')) {
    const meta = buildStandardClueTypeMeta(type)
    map[meta.code] = meta
  }
  return map
})

function getClueTypeMeta(typeCode: string | null | undefined): ClueTypeMeta {
  const normalizedCode = String(typeCode || '').trim().toUpperCase()
  return clueTypeMetaMap.value[normalizedCode] || {
    code: normalizedCode || 'UNMAPPED_CLUE_TYPE',
    label: '未映射线索类型',
    icon: FORM_FAMILY_ICON_MAP.OTHER,
    familyKey: 'OTHER',
    categoryCode: 'OTHER',
    categoryLabel: standardCategoryLabelMap.value.OTHER || '其他线索',
    typeKey: null,
    isStandard: false,
    sortOrder: 9999,
  }
}

function clueTypeLabel(typeCode: string | null | undefined): string {
  return getClueTypeMeta(typeCode).label
}

function clueTypeIcon(typeCode: string | null | undefined): string {
  return getClueTypeMeta(typeCode).icon
}

function clueTypeCategoryLabel(typeCode: string | null | undefined): string {
  return getClueTypeMeta(typeCode).categoryLabel
}

function clueFormFamily(typeCode: string | null | undefined): ClueFormFamily {
  return getClueTypeMeta(typeCode).familyKey
}

const selectedEntryCategory = computed(() => {
  return entryCategories.value.find(category => category.code === selectedEntryCategoryCode.value) || entryCategories.value[0] || null
})

const entryTypeOptions = computed(() => selectedEntryCategory.value?.types || [])
const selectedFormTypeMeta = computed(() => getClueTypeMeta(form.clueType))
const activeFormFamily = computed<ClueFormFamily>(() => selectedFormTypeMeta.value.familyKey)

const createPanelCatalogNote = computed(() => {
  return '仅展示平台标准目录中文一级分类和中文二级类型，系统内部编码不在页面展示。'
})

const filterTypeOptions = computed(() => {
  const seen = new Set<string>()
  const options: ClueTypeMeta[] = []
  const addType = (code: string | null | undefined) => {
    const meta = getClueTypeMeta(code)
    if (!meta.code || seen.has(meta.code)) return
    seen.add(meta.code)
    options.push(meta)
  }
  for (const clue of clues.value) addType(clue.clueType)
  addType(form.clueType)
  return options.sort((left, right) => left.label.localeCompare(right.label, 'zh-CN'))
})

function selectEntryCategory(categoryCode: string) {
  const nextCategory = entryCategories.value.find(category => category.code === categoryCode)
  if (!nextCategory) return
  selectedEntryCategoryCode.value = categoryCode
  const nextType = nextCategory.types[0]
  if (nextType && nextType.code !== form.clueType) {
    form.clueType = nextType.code
    resetForm()
  }
}

function selectEntryType(typeCode: string) {
  if (typeCode === form.clueType) return
  form.clueType = typeCode
  resetForm()
}

const commonBanks = ['工商银行','农业银行','中国银行','建设银行','交通银行','邮储银行',
  '招商银行','浦发银行','中信银行','光大银行','华夏银行','民生银行',
  '兴业银行','平安银行','广发银行','北京银行','上海银行','其他']

const propertyTypes = [
  { value: 'RESIDENTIAL', label: '住宅' }, { value: 'COMMERCIAL', label: '商铺' },
  { value: 'OFFICE', label: '写字楼' }, { value: 'INDUSTRIAL', label: '工业/厂房' },
  { value: 'LAND', label: '土地使用权' }, { value: 'OTHER', label: '其他' },
]
const accountTypes = [
  { value: 'PERSONAL', label: '个人储蓄' }, { value: 'CORPORATE', label: '对公基本户' },
  { value: 'FIXED', label: '定期存款' }, { value: 'WEALTH', label: '理财产品' },
]

const sources = [
  { value: 'COURT_QUERY', label: '法院查控' },
  { value: 'REGISTRY', label: '登记查询' },
  { value: 'PARTY_REPORT', label: '当事人举报' },
  { value: 'LAWYER_FOUND', label: '律师调查' },
  { value: 'PUBLIC_INFO', label: '公开信息' },
  { value: 'AI_DISCOVERY', label: 'AI发现' },
  { value: 'ANONYMOUS_TIP', label: '匿名举报' },
]
const sourceMap = Object.fromEntries(sources.map(s => [s.value, s]))

const statusMap: Record<string, { label: string; color: string }> = {
  NEW: { label: '新发现', color: '#8e8e93' },
  PENDING: { label: '待核验', color: '#8e8e93' },
  VERIFYING: { label: '核验中', color: '#ff9500' },
  CONFIRMED: { label: '已确认', color: '#007aff' },
  DISPROVED: { label: '已排除', color: '#636366' },
  CLOSED: { label: '已关闭', color: '#636366' },
  VERIFIED: { label: '已核实', color: '#007aff' },
  FROZEN: { label: '已冻结/查封', color: '#ff6b35' },
  SEIZED: { label: '已扣押', color: '#e74c3c' },
  DISPOSED: { label: '已处置', color: '#9b59b6' },
  RECOVERED: { label: '已回收', color: '#34c759' },
  MERGED: { label: '已合并', color: '#5856d6' },
  DORMANT: { label: '休眠中', color: '#aeaeb2' },
}
const scoreLabels: Record<string, { label: string; color: string }> = {
  A: { label: 'A 高价值', color: '#34c759' },
  B: { label: 'B 中等', color: '#ff9500' },
  C: { label: 'C 待定', color: '#8e8e93' },
}
const trackTypes = [
  { value: 'BANK_QUERY', label: '银行查询' }, { value: 'PROPERTY_CHECK', label: '不动产核验' },
  { value: 'VEHICLE_QUERY', label: '车辆查询' }, { value: 'EQUITY_CHECK', label: '工商查询' },
  { value: 'COURT_QUERY', label: '法院查控' }, { value: 'FIELD_VISIT', label: '实地走访' },
  { value: 'ONLINE_SEARCH', label: '网络调查' }, { value: 'FREEZE_APPLY', label: '冻结申请' },
  { value: 'SEAL_APPLY', label: '查封申请' }, { value: 'OTHER', label: '其他' },
]
const trackTypeMap = Object.fromEntries(trackTypes.map(t => [t.value, t.label]))
const trackResults: Record<string, { label: string; color: string }> = {
  SUCCESS: { label: '成功', color: '#34c759' }, PARTIAL: { label: '部分完成', color: '#ff9500' },
  FAILED: { label: '未果', color: '#ff3b30' }, PENDING: { label: '等待中', color: '#8e8e93' },
}

// ── State ──
interface ClueItem {
  clueId: string; clueType: string; title: string; status: string;
  amount: number | null; currency: string; source: string; scoreCode: string;
  summary: string | null; clueNo: string | null; linkedSubjectId: string | null;
  detailJson: Record<string, unknown> | null; evidenceLevel: string | null;
  createdBy: string; createdAt: string; verifiedBy: string | null; verifiedAt: string | null;
}
interface TrackItem {
  trackId: string; type: string; title: string; note: string | null;
  status: string; result: string; resultAmount: number | null;
  operator: string; relatedClueId: string | null;
  occurredAt: string | null; createdAt: string;
}

const clues = ref<ClueItem[]>([])
const tracks = ref<TrackItem[]>([])
const loading = ref(false)
const error = ref('')
const selectedClue = ref<ClueItem | null>(null)
const selectedClueIds = ref<string[]>([])
const clueFilter = reactive({
  keyword: '',
  type: 'ALL',
  status: 'ALL',
  source: 'ALL',
  score: 'ALL',
  amountBand: 'ALL',
  sort: 'created_desc',
})

// ── Pagination ──
const currentPage = ref(1)
const pageSize = ref(30)

const showCreate = ref(false)
const creating = ref(false)
const showTrackForm = ref(false)
const creatingTrack = ref(false)
const showOpForm = ref('')  // 'freeze'|'dispose'|'recover'|''
const opSubmitting = ref(false)
const uploadingFile = ref(false)
const previewUrl = ref('')
const previewingFileId = ref('')
const previewLoading = ref(false)
const isClueListCollapsed = ref(false)

// ── Statements Tab ──
const activeTab = ref<'clues' | 'statements'>('clues')
const stmtAccounts = ref<any[]>([])
const stmtBatches = ref<any[]>([])
const stmtEntries = ref<any[]>([])
const stmtLoading = ref(false)
const stmtFilter = reactive({ accountId: '', keyword: '', isSuspicious: false })

async function fetchStatements() {
  stmtLoading.value = true
  try {
    const apiClient = (await import('../api/client')).default
    const [accRes, batRes, entRes] = await Promise.all([
      apiClient.get(`/api/tenant/cases/${props.caseId}/statement-accounts`),
      apiClient.get(`/api/tenant/cases/${props.caseId}/statement-batches`),
      apiClient.get(`/api/tenant/cases/${props.caseId}/statement-entries`, { params: stmtFilter })
    ])
    stmtAccounts.value = accRes.data?.data?.items || []
    stmtBatches.value = batRes.data?.data?.items || []
    stmtEntries.value = entRes.data?.data?.items || []
  } catch (e) {
    console.error('Failed to fetch statements', e)
  } finally { stmtLoading.value = false }
}

watch(() => stmtFilter, () => {
  if (activeTab.value === 'statements') fetchStatements()
}, { deep: true })
watch(activeTab, (v) => {
  if (v === 'statements' && !stmtAccounts.value.length) fetchStatements()
})

async function toggleSuspicious(entry: any) {
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.put(`/api/tenant/cases/${props.caseId}/statement-entries/${entry.id}/actions`, {
      action: 'TOGGLE_SUSPICIOUS', payload: { isSuspicious: !entry.isSuspicious }
    })
    await fetchStatements()
  } catch(e) { console.error('Error toggling suspicious', e) }
}
// ── Ops Form ──
const opForm = reactive({
  freezeAmount: '', freezeDate: '', freezeExpiry: '12', rulingNo: '', court: '',
  disposeMethod: 'AUCTION', disposeAmount: '', disposeDate: '', buyer: '',
  recoverAmount: '', recoverDate: '', recoverAccount: '',
  note: '',
})
function resetOpForm() {
  opForm.freezeAmount = ''; opForm.freezeDate = ''; opForm.freezeExpiry = '12';
  opForm.rulingNo = ''; opForm.court = ''; opForm.disposeMethod = 'AUCTION';
  opForm.disposeAmount = ''; opForm.disposeDate = ''; opForm.buyer = '';
  opForm.recoverAmount = ''; opForm.recoverDate = ''; opForm.recoverAccount = '';
  opForm.note = '';
}

// ── Dynamic form ──
const form = reactive({
  clueType: 'BANK_ACCOUNT', source: 'LAWYER_FOUND', title: '',
  amount: '', currency: 'CNY', summary: '', scoreCode: 'B', linkedSubjectId: '',
  // Bank
  bankName: '', branchName: '', accountNo: '', accountType: 'PERSONAL',
  // Property
  propertyType: 'RESIDENTIAL', province: '', district: '', address: '',
  area: '', certificateNo: '', mortgaged: false, mortgageAmount: '',
  // Vehicle
  plateNo: '', brand: '', vin: '', vehicleColor: '', location: '',
  // Equity
  companyName: '', creditCode: '', shareRatio: '', subscribedAmount: '', companyStatus: '正常营业',
  // Income
  employer: '', incomeType: 'SALARY', incomeFrequency: '',
  // Valuable
  itemDesc: '', storageLocation: '',
  // Digital
  platform: '', digitalAccount: '',
  // Receivable
  debtorName: '', dueDate: '', receivableAmount: '',
})

const trackForm = ref({
  type: 'BANK_QUERY', title: '', note: '', result: 'PENDING', resultAmount: '', occurredAt: '',
})

// ── Subject association (from history) ──
const knownSubjects = computed(() => {
  const set = new Set<string>()
  for (const cl of clues.value) {
    if (cl.linkedSubjectId) set.add(cl.linkedSubjectId)
  }
  return Array.from(set)
})

// ── Case subjects for combo dropdown ──
const caseSubjects = ref<Array<{ subjectId: string; name: string; roleInCase?: string }>>([])
async function fetchCaseSubjects() {
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/cases/${props.caseId}/subjects`)
    const items = res.data?.data?.items || res.data?.data || []
    caseSubjects.value = items.map((s: any) => ({
      subjectId: s.subjectId || s.subject_id || s.id,
      name: s.name || s.subjectName || '',
      roleInCase: s.roleInCase || s.role_in_case || ''
    })).filter((s: any) => s.name)
  } catch { /* 静默降级 */ }
}
const allSubjectOptions = computed(() => {
  const set = new Set<string>()
  const opts: Array<{ name: string; hint?: string }> = []
  for (const s of caseSubjects.value) {
    if (!set.has(s.name)) { set.add(s.name); opts.push({ name: s.name, hint: s.roleInCase }) }
  }
  for (const n of knownSubjects.value) {
    if (!set.has(n)) { set.add(n); opts.push({ name: n }) }
  }
  return opts
})
const subjectDropdownOpen = ref(false)
const subjectFilteredOptions = computed(() => {
  const q = String(inlineEditValue.value ?? '').trim().toLowerCase()
  if (!q) return allSubjectOptions.value
  return allSubjectOptions.value.filter(o => o.name.toLowerCase().includes(q))
})
function selectSubjectOption(name: string, cl: ClueItem) {
  inlineEditValue.value = name
  subjectDropdownOpen.value = false
  saveInlineEdit(cl)
}

// ── Account formatting ──
function formatAccountInput(e: Event) {
  const input = e.target as HTMLInputElement
  const raw = input.value.replace(/\s+/g, '').replace(/[^0-9]/g, '')
  form.accountNo = raw
  // Display with 4-digit grouping
  const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ')
  input.value = formatted
}
function formatAccountDisplay(acc: string): string {
  if (!acc) return ''
  return acc.replace(/(\d{4})(?=\d)/g, '$1 ')
}

// ── Show/hide full account ──
const showFullAccount = ref(false)

// ── Validation ──
interface ValidationHint { field: string; message: string; type: 'warn' | 'error' }
const validationHints = computed<ValidationHint[]>(() => {
  const hints: ValidationHint[] = []
  const t = activeFormFamily.value
  if (t === 'BANK_ACCOUNT') {
    const raw = form.accountNo.replace(/\s/g, '')
    if (raw && (raw.length < 16 || raw.length > 19)) hints.push({ field: 'accountNo', message: '银行卡号应为16-19位数字', type: 'warn' })
    if (raw && !/^\d+$/.test(raw)) hints.push({ field: 'accountNo', message: '账号应只包含数字', type: 'error' })
  }
  if (t === 'VEHICLE') {
    if (form.plateNo && !/^[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤川青藏琼宁][A-Z][·.]?[A-Z0-9]{5,6}$/.test(form.plateNo))
      hints.push({ field: 'plateNo', message: '车牌格式参考: 京A·12345', type: 'warn' })
    if (form.vin && (form.vin.length !== 17 || /[IOQ]/i.test(form.vin)))
      hints.push({ field: 'vin', message: 'VIN码应为17位(不含I/O/Q)', type: 'warn' })
  }
  if (t === 'EQUITY') {
    if (form.creditCode && form.creditCode.length !== 18)
      hints.push({ field: 'creditCode', message: '统一社会信用代码应为18位', type: 'warn' })
    if (form.shareRatio && (Number(form.shareRatio) < 0 || Number(form.shareRatio) > 100))
      hints.push({ field: 'shareRatio', message: '持股比例应在0-100之间', type: 'error' })
  }
  if (form.amount && Number(form.amount) < 0)
    hints.push({ field: 'amount', message: '金额应为正数', type: 'error' })
  if (t === 'PROPERTY' && form.area && Number(form.area) <= 0)
    hints.push({ field: 'area', message: '面积应为正数', type: 'warn' })
  return hints
})
function hintFor(field: string): ValidationHint | undefined {
  return validationHints.value.find(h => h.field === field)
}

const hasActiveFilters = computed(() => (
  clueFilter.keyword.trim() !== ''
  || clueFilter.type !== 'ALL'
  || clueFilter.status !== 'ALL'
  || clueFilter.source !== 'ALL'
  || clueFilter.score !== 'ALL'
  || clueFilter.amountBand !== 'ALL'
))

const filteredClues = computed(() => {
  const keyword = clueFilter.keyword.trim().toLowerCase()
  const items = clues.value.filter((clue) => {
    if (clueFilter.type !== 'ALL' && clue.clueType !== clueFilter.type) return false
    if (clueFilter.status !== 'ALL' && clue.status !== clueFilter.status) return false
    if (clueFilter.source !== 'ALL' && clue.source !== clueFilter.source) return false
    if (clueFilter.score !== 'ALL' && clue.scoreCode !== clueFilter.score) return false

    const amount = Number(clue.amount || 0)
    if (clueFilter.amountBand === 'HAS_AMOUNT' && amount <= 0) return false
    if (clueFilter.amountBand === 'HIGH_VALUE' && amount < 100000) return false
    if (clueFilter.amountBand === 'UNVALUED' && amount > 0) return false

    if (!keyword) return true

    const pool = [
      clue.title,
      clue.summary,
      clue.clueNo,
      clue.linkedSubjectId,
      clueTypeLabel(clue.clueType),
      sourceMap[clue.source]?.label,
      statusMap[clue.status]?.label,
    ]
      .filter(Boolean)
      .map((item) => String(item).toLowerCase())

    return pool.some((item) => item.includes(keyword))
  })

  const sorted = [...items]
  switch (clueFilter.sort) {
    case 'amount_desc':
      sorted.sort((left, right) => Number(right.amount || 0) - Number(left.amount || 0))
      break
    case 'amount_asc':
      sorted.sort((left, right) => Number(left.amount || 0) - Number(right.amount || 0))
      break
    case 'status':
      sorted.sort((left, right) => String(left.status).localeCompare(String(right.status), 'zh-CN'))
      break
    case 'created_asc':
      sorted.sort((left, right) => String(left.createdAt || '').localeCompare(String(right.createdAt || '')))
      break
    case 'created_desc':
    default:
      sorted.sort((left, right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')))
      break
  }

  return sorted
})

// ── Pagination derived ──
const totalPages = computed(() => Math.max(1, Math.ceil(filteredClues.value.length / pageSize.value)))
const paginatedClues = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return filteredClues.value.slice(start, start + pageSize.value)
})
// Reset page when filters change
watch(() => [clueFilter.keyword, clueFilter.type, clueFilter.status, clueFilter.source, clueFilter.score, clueFilter.amountBand], () => {
  currentPage.value = 1
})

const filteredStats = computed(() => {
  let total = 0
  let confirmed = 0
  let verifying = 0
  let frozen = 0
  let recovered = 0
  for (const clue of filteredClues.value) {
    const amount = Number(clue.amount) || 0
    total += amount
    const status = clue.status
    if (status === 'CONFIRMED' || status === 'VERIFIED') confirmed += amount
    if (status === 'VERIFYING') verifying += amount
    if (status === 'FROZEN' || status === 'SEIZED') frozen += amount
    if (status === 'RECOVERED') recovered += amount
    if (status === 'FROZEN' || status === 'SEIZED' || status === 'DISPOSED' || status === 'RECOVERED') confirmed += amount
  }
  return { total, confirmed, verifying, frozen, recovered, count: filteredClues.value.length }
})

const clueTrackCountMap = computed(() => {
  const result = new Map<string, number>()
  for (const track of tracks.value) {
    if (!track.relatedClueId) continue
    result.set(track.relatedClueId, (result.get(track.relatedClueId) || 0) + 1)
  }
  return result
})

const latestTrackMap = computed(() => {
  const result = new Map<string, TrackItem>()
  for (const track of tracks.value) {
    if (!track.relatedClueId) continue
    const current = result.get(track.relatedClueId)
    const currentStamp = String(current?.occurredAt || current?.createdAt || '')
    const nextStamp = String(track.occurredAt || track.createdAt || '')
    if (!current || nextStamp > currentStamp) {
      result.set(track.relatedClueId, track)
    }
  }
  return result
})

const activeFilterChips = computed(() => {
  const chips: Array<{ key: keyof typeof clueFilter; label: string }> = []
  if (clueFilter.keyword.trim()) chips.push({ key: 'keyword', label: `关键词: ${clueFilter.keyword.trim()}` })
  if (clueFilter.type !== 'ALL') chips.push({ key: 'type', label: `类型: ${clueTypeLabel(clueFilter.type)}` })
  if (clueFilter.status !== 'ALL') chips.push({ key: 'status', label: `状态: ${statusMap[clueFilter.status]?.label || clueFilter.status}` })
  if (clueFilter.source !== 'ALL') chips.push({ key: 'source', label: `来源: ${sourceMap[clueFilter.source]?.label || clueFilter.source}` })
  if (clueFilter.score !== 'ALL') chips.push({ key: 'score', label: `评分: ${clueFilter.score}` })
  if (clueFilter.amountBand !== 'ALL') {
    const amountMap: Record<string, string> = {
      HAS_AMOUNT: '已估值',
      HIGH_VALUE: '10万以上',
      UNVALUED: '未估值',
    }
    chips.push({ key: 'amountBand', label: `金额: ${amountMap[clueFilter.amountBand] || clueFilter.amountBand}` })
  }
  return chips
})

const typeDistribution = computed(() => {
  return Array.from(filteredClues.value.reduce((accumulator, item) => {
    accumulator.set(item.clueType, (accumulator.get(item.clueType) || 0) + 1)
    return accumulator
  }, new Map<string, number>()).entries())
    .map(([typeCode, count]) => ({ meta: getClueTypeMeta(typeCode), count }))
    .sort((left, right) => right.count - left.count)
    .slice(0, 5)
})

const clueListMeta = computed(() => {
  if (!clues.value.length) return '当前案件还没有任何调查线索'
  if (!filteredClues.value.length) return '当前筛选条件下没有匹配线索'
  if (!hasActiveFilters.value) return `共 ${filteredClues.value.length} 条线索，按最新录入排序`
  return `已筛出 ${filteredClues.value.length} / ${clues.value.length} 条线索`
})

const detailEmptyState = computed(() => {
  if (!clues.value.length) {
    return {
      title: '当前案件尚无线索',
      hint: canRegister.value ? '从上方新增调查线索开始，建立后续核验、冻结和回款链路。' : '等待团队录入首条调查线索后，这里会展示详情。',
    }
  }
  if (!filteredClues.value.length) {
    return {
      title: '当前筛选下没有结果',
      hint: '调整筛选条件或重置过滤器后，继续查看调查详情。',
    }
  }
  return {
    title: '选择一条线索查看详情',
    hint: '表格支持快速查看、状态推进与轨迹追踪。',
  }
})

const selectedWorkbenchClues = computed(() => {
  const idSet = new Set(selectedClueIds.value)
  return filteredClues.value.filter((item) => idSet.has(item.clueId))
})

const allVisibleSelected = computed(() => (
  filteredClues.value.length > 0
  && filteredClues.value.every((item) => selectedClueIds.value.includes(item.clueId))
))

const batchActionOptions = computed(() => {
  const selected = selectedWorkbenchClues.value
  if (!selected.length) return [] as Array<{ status: string; label: string }>

  const first = selected[0]
  if (!first) return [] as Array<{ status: string; label: string }>
  const rest = selected.slice(1)
  const initial = getNextStatuses(first)
    .filter((action) => !action.op)
    .map((action) => ({ status: action.status, label: action.label }))

  return initial.filter((candidate) => rest.every((item) => getNextStatuses(item).some((action) => !action.op && action.status === candidate.status)))
})

// Auto-generate title
function autoTitle(): string {
  const t = activeFormFamily.value
  if (t === 'BANK_ACCOUNT') return `${form.bankName || '银行'}${form.branchName ? form.branchName : ''}账户${form.accountNo ? ' ' + maskAccount(form.accountNo) : ''}`
  if (t === 'PROPERTY') return `${form.province || ''}${form.district || ''}${form.address || '不动产'}`
  if (t === 'VEHICLE') return `${form.plateNo || '车辆'}${form.brand ? ' ' + form.brand : ''}`
  if (t === 'EQUITY') return `${form.companyName || '公司'}股权${form.shareRatio ? ' ' + form.shareRatio + '%' : ''}`
  if (t === 'INCOME') return `${form.employer || ''}${form.incomeType === 'SALARY' ? '工资收入' : form.incomeType === 'RENT' ? '租金收入' : '经营收入'}`
  if (t === 'VALUABLE') return form.itemDesc || '贵重财物'
  if (t === 'DIGITAL') return `${form.platform || '网络'}资产${form.digitalAccount ? ' ' + form.digitalAccount : ''}`
  if (t === 'RECEIVABLE') return `${form.debtorName || ''}到期债权`
  return form.title || `${selectedFormTypeMeta.value.label}线索`
}

function maskAccount(acc: string): string {
  if (!acc) return ''
  const raw = acc.replace(/\s/g, '')
  if (raw.length <= 8) return formatAccountDisplay(raw)
  return raw.slice(0, 4) + ' **** **** ' + raw.slice(-4)
}

function buildDetailJson(): Record<string, unknown> {
  const t = activeFormFamily.value
  if (t === 'BANK_ACCOUNT') return { bankName: form.bankName, branchName: form.branchName, accountNo: form.accountNo, accountType: form.accountType }
  if (t === 'PROPERTY') return { propertyType: form.propertyType, province: form.province, district: form.district, address: form.address, area: Number(form.area) || 0, certificateNo: form.certificateNo, mortgaged: form.mortgaged, mortgageAmount: Number(form.mortgageAmount) || 0 }
  if (t === 'VEHICLE') return { plateNo: form.plateNo, brand: form.brand, vin: form.vin, color: form.vehicleColor, location: form.location }
  if (t === 'EQUITY') return { companyName: form.companyName, creditCode: form.creditCode, shareRatio: Number(form.shareRatio) || 0, subscribedAmount: Number(form.subscribedAmount) || 0, companyStatus: form.companyStatus }
  if (t === 'INCOME') return { employer: form.employer, incomeType: form.incomeType, frequency: form.incomeFrequency }
  if (t === 'VALUABLE') return { description: form.itemDesc, storageLocation: form.storageLocation }
  if (t === 'DIGITAL') return { platform: form.platform, account: form.digitalAccount }
  if (t === 'RECEIVABLE') return { debtorName: form.debtorName, dueDate: form.dueDate, receivableAmount: Number(form.receivableAmount) || 0 }
  return {}
}

// Detail display helper
function detailFields(cl: ClueItem): { label: string; value: string }[] {
  const d = cl.detailJson || {}; const out: { label: string; value: string }[] = []
  const add = (l: string, v: unknown) => { if (v) out.push({ label: l, value: String(v) }) }
  const family = clueFormFamily(cl.clueType)
  if (family === 'BANK_ACCOUNT') { add('开户行', d.bankName); add('支行', d.branchName); add('账号', showFullAccount.value ? formatAccountDisplay(String(d.accountNo || '')) : maskAccount(String(d.accountNo || ''))); add('类型', d.accountType === 'PERSONAL' ? '个人储蓄' : d.accountType === 'CORPORATE' ? '对公基本户' : d.accountType) }
  else if (family === 'PROPERTY') { add('类型', d.propertyType); add('省市', d.province); add('区县', d.district); add('地址', d.address); add('面积', d.area ? d.area + '㎡' : ''); add('权证号', d.certificateNo); if (d.mortgaged) add('抵押金额', '¥' + Number(d.mortgageAmount || 0).toLocaleString()) }
  else if (family === 'VEHICLE') { add('车牌', d.plateNo); add('品牌', d.brand); add('VIN', d.vin); add('颜色', d.color); add('位置', d.location) }
  else if (family === 'EQUITY') { add('公司', d.companyName); add('信用代码', d.creditCode); add('持股', d.shareRatio ? d.shareRatio + '%' : ''); add('认缴', d.subscribedAmount ? '¥' + Number(d.subscribedAmount).toLocaleString() : ''); add('状态', d.companyStatus) }
  else if (family === 'INCOME') { add('单位', d.employer); add('收入类型', d.incomeType); add('频率', d.frequency) }
  else if (family === 'DIGITAL') { add('平台', d.platform); add('账号', d.account) }
  else if (family === 'RECEIVABLE') { add('债务人', d.debtorName); add('到期日', d.dueDate); add('金额', d.receivableAmount ? '¥' + Number(d.receivableAmount).toLocaleString() : '') }
  return out
}

const selectedTracks = computed(() => selectedClue.value ? tracks.value.filter(t => t.relatedClueId === selectedClue.value?.clueId) : [])

// ── API ──
async function fetchAll() {
  loading.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    const [clueRes, trackRes] = await Promise.all([
      apiClient.get(`/api/tenant/cases/${props.caseId}/clues`),
      apiClient.get(`/api/tenant/cases/${props.caseId}/tracks`),
    ])
    clues.value = clueRes.data.data || []
    tracks.value = trackRes.data.data || []
  } catch (e: unknown) { const info = extractApiError(e); error.value = info.message }
  finally { loading.value = false }
}

function resetClueFilters() {
  clueFilter.keyword = ''
  clueFilter.type = 'ALL'
  clueFilter.status = 'ALL'
  clueFilter.source = 'ALL'
  clueFilter.score = 'ALL'
  clueFilter.amountBand = 'ALL'
  clueFilter.sort = 'created_desc'
}

function toggleClueSelection(clueId: string) {
  if (selectedClueIds.value.includes(clueId)) {
    selectedClueIds.value = selectedClueIds.value.filter((id) => id !== clueId)
    return
  }
  selectedClueIds.value = [...selectedClueIds.value, clueId]
}

function toggleSelectAllVisible() {
  if (allVisibleSelected.value) {
    selectedClueIds.value = selectedClueIds.value.filter((id) => !filteredClues.value.some((item) => item.clueId === id))
    return
  }
  const merged = new Set(selectedClueIds.value)
  for (const clue of filteredClues.value) merged.add(clue.clueId)
  selectedClueIds.value = Array.from(merged)
}

function clearClueSelection() {
  selectedClueIds.value = []
}

function resetForm() {
  form.title = ''; form.amount = ''; form.summary = ''; form.scoreCode = 'B'; form.linkedSubjectId = ''
  form.bankName = ''; form.branchName = ''; form.accountNo = ''; form.accountType = 'PERSONAL'
  form.propertyType = 'RESIDENTIAL'; form.province = ''; form.district = ''; form.address = ''
  form.area = ''; form.certificateNo = ''; form.mortgaged = false; form.mortgageAmount = ''
  form.plateNo = ''; form.brand = ''; form.vin = ''; form.vehicleColor = ''; form.location = ''
  form.companyName = ''; form.creditCode = ''; form.shareRatio = ''; form.subscribedAmount = ''; form.companyStatus = '正常营业'
  form.employer = ''; form.incomeType = 'SALARY'; form.incomeFrequency = ''
  form.itemDesc = ''; form.storageLocation = ''
  form.platform = ''; form.digitalAccount = ''
  form.debtorName = ''; form.dueDate = ''; form.receivableAmount = ''
}

async function handleCreate() {
  if (clueCatalogError.value || !entryCategories.value.length) {
    error.value = clueCatalogError.value || '平台标准线索目录未就绪，无法录入线索'
    return
  }
  creating.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    const title = form.title || autoTitle()
    await apiClient.post(`/api/tenant/cases/${props.caseId}/clues/standard`, {
      typeCode: form.clueType,
      clueType: form.clueType,
      source: form.source,
      title,
      amount: form.amount || undefined, currency: form.currency,
      summary: form.summary || undefined, scoreCode: form.scoreCode,
      linkedSubjectId: form.linkedSubjectId || undefined,
      detailJson: buildDetailJson(),
    })
    showCreate.value = false; resetForm()
    await fetchAll()
  } catch (e: unknown) { error.value = extractApiError(e).message || '创建失败' }
  finally { creating.value = false }
}

async function handleCreateTrack() {
  if (!selectedClue.value) return
  creatingTrack.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.post(`/api/tenant/cases/${props.caseId}/tracks`, {
      type: trackForm.value.type, title: trackForm.value.title,
      note: trackForm.value.note || undefined, result: trackForm.value.result,
      resultAmount: trackForm.value.resultAmount ? Number(trackForm.value.resultAmount) : undefined,
      occurredAt: trackForm.value.occurredAt || undefined,
      relatedClueId: selectedClue.value.clueId,
    })
    showTrackForm.value = false
    trackForm.value = { type: 'BANK_QUERY', title: '', note: '', result: 'PENDING', resultAmount: '', occurredAt: '' }
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '创建失败' }
  finally { creatingTrack.value = false }
}

// ── Track edit/delete ──
const editingTrackId = ref<string | null>(null)
function startEditTrack(t: any) {
  editingTrackId.value = t.trackId
  trackForm.value = {
    type: t.type, title: t.title, note: t.note || '', result: t.result || 'PENDING',
    resultAmount: t.resultAmount ? String(t.resultAmount) : '', occurredAt: t.occurredAt?.substring(0, 10) || ''
  }
  showTrackForm.value = true
}
async function handleSaveTrack() {
  if (editingTrackId.value) {
    creatingTrack.value = true
    try {
      const apiClient = (await import('../api/client')).default
      await apiClient.patch(`/api/tenant/cases/${props.caseId}/tracks/${editingTrackId.value}`, {
        type: trackForm.value.type, title: trackForm.value.title,
        note: trackForm.value.note || undefined, result: trackForm.value.result,
        resultAmount: trackForm.value.resultAmount ? Number(trackForm.value.resultAmount) : undefined,
        occurredAt: trackForm.value.occurredAt || undefined,
      })
      showTrackForm.value = false; editingTrackId.value = null
      trackForm.value = { type: 'BANK_QUERY', title: '', note: '', result: 'PENDING', resultAmount: '', occurredAt: '' }
      await fetchAll()
    } catch (e: unknown) { error.value = e instanceof Error ? e.message : '保存失败' }
    finally { creatingTrack.value = false }
  } else {
    await handleCreateTrack()
  }
}
async function confirmDeleteTrack(t: any) {
  if (!confirm(`确认删除轨迹「${t.title}」？`)) return
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.delete(`/api/tenant/cases/${props.caseId}/tracks/${t.trackId}`)
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '删除失败' }
}

async function updateClueStatus(status: string, extra?: Record<string, unknown>) {
  if (!selectedClue.value) return
  try {
    const apiClient = (await import('../api/client')).default
    const patchRes = await apiClient.patch(`/api/tenant/cases/${props.caseId}/clues/${selectedClue.value.clueId}`, { status, ...extra })
    const autoSynced = patchRes.data?.data?.autoSynced || patchRes.data?.autoSynced
    // Auto-create track for execution actions
    const trackTitle = status === 'FROZEN' ? `冻结/查封: ${extra?.rulingNo || ''}` :
      status === 'DISPOSED' ? `处置: ${extra?.disposeMethod === 'AUCTION' ? '司法拍卖' : extra?.disposeMethod === 'SALE' ? '变卖' : '以物抵债'}` :
      status === 'RECOVERED' ? `回款确认: ¥${Number(extra?.recoverAmount || 0).toLocaleString()}` : ''
    if (trackTitle && selectedClue.value) {
      try {
        await apiClient.post(`/api/tenant/cases/${props.caseId}/tracks`, {
          type: status === 'FROZEN' ? 'FREEZE_APPLY' : 'OTHER',
          title: trackTitle, result: 'SUCCESS',
          resultAmount: extra?.freezeAmount || extra?.disposeAmount || extra?.recoverAmount || null,
          relatedClueId: selectedClue.value.clueId, note: extra?.note || null,
        })
      } catch { /* track creation is best-effort */ }
    }
    showOpForm.value = ''; resetOpForm()
    await fetchAll()
    if (selectedClue.value) selectedClue.value = clues.value.find(c => c.clueId === selectedClue.value?.clueId) || null
    // ── Panorama linkage: toast + sync notification ──
    if (autoSynced?.synced) {
      panoramaOnClueSync({ synced: true, assetId: autoSynced.assetId })
      showToast('✅ 线索已确认，已自动同步至财产台账', {
        label: '查看台账',
        handler: () => panoramaSwitchToLedger(selectedClue.value?.clueId),
      })
    }
    panoramaRefreshKpi()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '操作失败' }
}

async function applyBatchStatus(status: string) {
  const ids = [...selectedClueIds.value]
  if (!ids.length) return
  try {
    const apiClient = (await import('../api/client')).default
    await Promise.all(ids.map((clueId) => apiClient.patch(`/api/tenant/cases/${props.caseId}/clues/${clueId}`, { status })))
    await fetchAll()
    selectedClueIds.value = []
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : '批量操作失败'
  }
}

async function handleOpSubmit() {
  if (!selectedClue.value) return
  opSubmitting.value = true
  try {
    if (showOpForm.value === 'freeze') {
      await updateClueStatus('FROZEN', {
        freezeAmount: opForm.freezeAmount, rulingNo: opForm.rulingNo,
        court: opForm.court, freezeDate: opForm.freezeDate,
        freezeExpiry: opForm.freezeExpiry, note: opForm.note,
      })
    } else if (showOpForm.value === 'dispose') {
      await updateClueStatus('DISPOSED', {
        disposeMethod: opForm.disposeMethod, disposeAmount: opForm.disposeAmount,
        disposeDate: opForm.disposeDate, buyer: opForm.buyer, note: opForm.note,
      })
    } else if (showOpForm.value === 'recover') {
      await updateClueStatus('RECOVERED', {
        recoverAmount: opForm.recoverAmount, recoverDate: opForm.recoverDate,
        recoverAccount: opForm.recoverAccount, note: opForm.note,
      })
    }
  } finally { opSubmitting.value = false }
}

// ── Export ──
function exportCluesToCsv() {
  const rows = filteredClues.value
  if (!rows.length) return
  const headers = ['编号', '标题', '类型', '来源', '状态', '评分', '金额', '创建时间']
  const csv = [
    headers.join(','),
    ...rows.map(cl => [
      cl.clueNo || '',
      `"${(cl.title || '').replace(/"/g, '""')}"`,
      clueTypeLabel(cl.clueType),
      sourceMap[cl.source]?.label || cl.source,
      statusMap[cl.status]?.label || cl.status,
      scoreLabels[cl.scoreCode]?.label || cl.scoreCode || '',
      cl.amount || '',
      cl.createdAt || '',
    ].join(',')),
  ].join('\n')
  const BOM = '\uFEFF'
  const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `线索调查_${props.caseId}_${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

async function handleFileUpload(e: Event) {
  const input = e.target as HTMLInputElement
  if (!input.files?.length || !selectedClue.value) return
  uploadingFile.value = true
  try {
    const file = input.files[0]!
    const { evidenceApi } = await import('../api/evidence')
    const apiClient = (await import('../api/client')).default
    let uploadedFileId = ''

    try {
      const presign = await evidenceApi.presignUpload(
        file.name,
        file.type || 'application/octet-stream',
        file.size,
        'CLUE_ATTACHMENT'
      )
      await fetch(presign.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
      })
      // Some legacy environments do not implement /files/complete; ignore 404.
      try {
        await evidenceApi.completeUpload(presign.fileId, '', file.size)
      } catch (completeErr: unknown) {
        const info = extractApiError(completeErr)
        if (info.status !== 404) throw completeErr
      }
      uploadedFileId = presign.fileId
    } catch (uploadErr: unknown) {
      const info = extractApiError(uploadErr)
      if (info.status !== 404) throw uploadErr

      // Fallback for old backend route.
      const formData = new FormData()
      formData.append('file', file)
      const legacyRes = await apiClient.post('/api/tenant/files/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      const legacyData = legacyRes.data?.data || legacyRes.data || {}
      uploadedFileId = String(legacyData.fileId || legacyData.id || '')
    }

    if (!uploadedFileId) throw new Error('上传成功但未返回文件ID')

    // Update clue's detailJson to add attachment
    const cl = selectedClue.value
    const dj = { ...(cl.detailJson || {}) }
    const atts = Array.isArray(dj.attachments) ? [...dj.attachments] : []
    atts.push({ fileId: uploadedFileId, fileName: file.name, size: file.size, uploadedAt: new Date().toISOString() })
    dj.attachments = atts
    await apiClient.patch(`/api/tenant/cases/${props.caseId}/clues/${cl.clueId}`, { detailJson: dj })
    await fetchAll()
    selectedClue.value = clues.value.find(c => c.clueId === cl.clueId) || null
  } catch (e: unknown) {
    error.value = extractApiError(e).message || '上传失败'
  }
  finally { uploadingFile.value = false; input.value = '' }
}

function selectClue(cl: ClueItem) { selectedClue.value = cl; showTrackForm.value = false; showOpForm.value = ''; previewUrl.value = ''; previewingFileId.value = '' }
function fmtAmt(n: number | null | undefined) { return n ? `¥${Number(n).toLocaleString()}` : '—' }
function fmtBigAmt(n: number) { return n >= 10000 ? `¥${(n/10000).toFixed(1)}万` : `¥${n.toLocaleString()}` }
function isBankType(cl: ClueItem) {
  const family = clueFormFamily(cl.clueType)
  const categoryCode = getClueTypeMeta(cl.clueType).categoryCode
  return family === 'BANK_ACCOUNT' || family === 'DIGITAL' || categoryCode === 'FUNDS'
}
function formatShortDate(input: string | null | undefined) {
  return input ? String(input).substring(0, 10) : '—'
}
function clueTrackCount(clueId: string) {
  return clueTrackCountMap.value.get(clueId) || 0
}

function latestTrackFor(clueId: string) {
  return latestTrackMap.value.get(clueId) || null
}

function openCreatePanel() {
  if (clueCatalogError.value || !entryCategories.value.length) {
    error.value = clueCatalogError.value || '平台标准线索目录未就绪，无法新增线索'
    return
  }
  applyDefaultEntryType(form.clueType || undefined)
  showCreate.value = true
}

function closeCreatePanel() {
  showCreate.value = false
}

function openTrackComposer(clue: ClueItem) {
  selectClue(clue)
  showOpForm.value = ''
  showTrackForm.value = true
}

function clearFilterChip(key: keyof typeof clueFilter) {
  if (key === 'keyword') clueFilter.keyword = ''
  else if (key === 'sort') clueFilter.sort = 'created_desc'
  else clueFilter[key] = 'ALL'
}

function selectedClueAttachmentCount(clue: ClueItem | null) {
  return clue ? getAttachments(clue).length : 0
}

function handleClueAction(clue: ClueItem, action: { status: string; label: string; op?: string }) {
  selectClue(clue)
  if (action.op) {
    showOpForm.value = action.op
    resetOpForm()
    return
  }
  void updateClueStatus(action.status)
}

function getNextStatuses(cl: ClueItem): { status: string; label: string; op?: string }[] {
  const s = cl.status; const acts: { status: string; label: string; op?: string }[] = []
  if ((s === 'NEW' || s === 'PENDING') && canVerify.value) acts.push({ status: 'VERIFYING', label: '→ 核验中' })
  if (s === 'VERIFYING' && canVerify.value) { acts.push({ status: 'CONFIRMED', label: '✓ 确认' }); acts.push({ status: 'DISPROVED', label: '✕ 排除' }) }
  if ((s === 'NEW' || s === 'PENDING') && canVerify.value) acts.push({ status: 'CONFIRMED', label: '✓ 直接确认' })
  // Phase 2: execution actions
  if (s === 'CONFIRMED' && canVerify.value) acts.push({ status: 'FROZEN', label: '🔒 冻结/查封', op: 'freeze' })
  if (s === 'FROZEN' && canVerify.value) {
    if (isBankType(cl)) {
      acts.push({ status: 'RECOVERED', label: '💰 扣划回款', op: 'recover' })
    } else {
      acts.push({ status: 'SEIZED', label: '📦 扣押' })
      acts.push({ status: 'DISPOSED', label: '📋 处置', op: 'dispose' })
    }
  }
  if (s === 'SEIZED' && canVerify.value) acts.push({ status: 'DISPOSED', label: '📋 处置', op: 'dispose' })
  if ((s === 'DISPOSED' || s === 'FROZEN') && canVerify.value) acts.push({ status: 'RECOVERED', label: '💰 回款确认', op: 'recover' })
  return acts
}

function getPrimaryNextStatus(cl: ClueItem): { status: string; label: string; op?: string } | null {
  return getNextStatuses(cl)[0] ?? null
}

function isAssetClue(cl: ClueItem | null): boolean {
  if (!cl) return false
  return getClueTypeMeta(cl.clueType).categoryCode === 'ASSET'
}

function canImportClueToLedger(cl: ClueItem | null): boolean {
  if (!cl || !isAssetClue(cl)) return false
  return ['CONFIRMED', 'VERIFIED', 'FROZEN', 'SEIZED', 'DISPOSED', 'RECOVERED'].includes(String(cl.status || '').toUpperCase())
}

function openSelectedClueInLedger() {
  if (!selectedClue.value) return
  panoramaSwitchToLedger(selectedClue.value.clueId)
}

function handleSubjectInlineBlur(cl: ClueItem) {
  window.setTimeout(() => {
    subjectDropdownOpen.value = false
    void saveInlineEdit(cl)
  }, 200)
}

function getAttachments(cl: ClueItem): { fileId: string; fileName: string; size: number }[] {
  const dj = cl.detailJson || {}
  return Array.isArray(dj.attachments) ? dj.attachments : []
}
function fmtFileSize(b: number): string { return b > 1048576 ? (b/1048576).toFixed(1)+'MB' : (b/1024).toFixed(0)+'KB' }
function isPdf(name: string): boolean { return name?.toLowerCase().endsWith('.pdf') }
function isImage(name: string): boolean { return /\.(jpg|jpeg|png|gif|webp|bmp|svg)$/i.test(name || '') }

const previewAttachment = computed(() => {
  if (!selectedClue.value || !previewingFileId.value) return null
  return getAttachments(selectedClue.value).find((att) => att.fileId === previewingFileId.value) || null
})

const previewKind = computed<'none' | 'pdf' | 'image' | 'other'>(() => {
  const fileName = previewAttachment.value?.fileName || ''
  if (!fileName || !previewUrl.value) return 'none'
  if (isImage(fileName)) return 'image'
  if (isPdf(fileName)) return 'pdf'
  return 'other'
})

const previewDisplayUrl = computed(() => {
  if (!previewUrl.value) return ''
  if (previewKind.value === 'pdf') return `${previewUrl.value}#toolbar=1&navpanes=0&view=FitH`
  return previewUrl.value
})

async function handleDownloadFile(fileId: string, fileName: string) {
  try {
    const { evidenceApi } = await import('../api/evidence')
    const { downloadUrl } = await evidenceApi.presignDownload(fileId)
    const a = document.createElement('a')
    a.href = downloadUrl; a.download = fileName; a.target = '_blank'; a.click()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '下载失败' }
}

async function handlePreviewFile(fileId: string, _fileName: string) {
  if (previewingFileId.value === fileId) { previewUrl.value = ''; previewingFileId.value = ''; return }
  previewLoading.value = true
  try {
    const { evidenceApi } = await import('../api/evidence')
    const { downloadUrl } = await evidenceApi.presignDownload(fileId)
    previewUrl.value = downloadUrl
    previewingFileId.value = fileId
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '预览失败' }
  finally { previewLoading.value = false }
}

watch(() => props.caseId, fetchAll)
watch(() => form.clueType, (typeCode) => {
  const meta = getClueTypeMeta(typeCode)
  if (meta.categoryCode && entryCategories.value.some(category => category.code === meta.categoryCode)) {
    selectedEntryCategoryCode.value = meta.categoryCode
  }
})
watch(filteredClues, (items) => {
  selectedClueIds.value = selectedClueIds.value.filter((id) => items.some((item) => item.clueId === id))
  if (!items.length) {
    selectedClue.value = null
    return
  }
  const firstItem = items[0]
  if (firstItem && (!selectedClue.value || !items.some(item => item.clueId === selectedClue.value?.clueId))) {
    selectClue(firstItem)
  }
})
onMounted(async () => {
  await loadClueEntryCatalog()
  await Promise.all([fetchAll(), fetchCaseSubjects()])
})
</script>

<template>
  <div class="clue-center">
    <div class="clue-header">
      <div class="header-tabs">
        <h3 :class="{ active: activeTab === 'clues' }" @click="activeTab = 'clues'">🔍 线索调查</h3>
        <h3 @click="emit('navigate', 'statements')">💸 资金流水调查 ↗</h3>
        <h3 @click="emit('navigate', 'investigation')" class="tab-link-secondary">📊 调查看板 ↗</h3>
      </div>
      <button v-if="canRegister && activeTab === 'clues'" class="btn-primary btn-header-cta" :disabled="!!clueCatalogError || !entryCategories.length" @click="showCreate ? closeCreatePanel() : openCreatePanel()">
        {{ showCreate ? '✕ 取消' : '+ 新增线索' }}
      </button>
    </div>

    <template v-if="activeTab === 'clues'">
      <!-- Stats -->
    <div class="stats-bar">
      <div class="stat-card"><div class="stat-value">{{ fmtBigAmt(filteredStats.total) }}</div><div class="stat-label">线索总值</div></div>
      <div class="stat-card confirmed"><div class="stat-value">{{ fmtBigAmt(filteredStats.confirmed) }}</div><div class="stat-label">已确认</div></div>
      <div class="stat-card verifying"><div class="stat-value">{{ fmtBigAmt(filteredStats.verifying) }}</div><div class="stat-label">核验中</div></div>
      <div class="stat-card frozen"><div class="stat-value">{{ fmtBigAmt(filteredStats.frozen) }}</div><div class="stat-label">已冻结</div></div>
      <div class="stat-card recovered"><div class="stat-value">{{ fmtBigAmt(filteredStats.recovered) }}</div><div class="stat-label">已回收</div></div>
      <div class="stat-card count"><div class="stat-value">{{ filteredStats.count }}</div><div class="stat-label">线索数</div></div>
    </div>
    <!-- Recovery progress -->
    <div v-if="filteredStats.recovered > 0 || filteredStats.frozen > 0" class="recovery-bar">
      <div class="recovery-label"><span>回收进度</span><strong>{{ filteredStats.total > 0 ? ((filteredStats.recovered / filteredStats.total) * 100).toFixed(1) : 0 }}%</strong></div>
      <div class="recovery-track">
        <div class="recovery-fill recovered" :style="{ width: (filteredStats.total > 0 ? (filteredStats.recovered / filteredStats.total) * 100 : 0) + '%' }"></div>
        <div class="recovery-fill frozen" :style="{ width: (filteredStats.total > 0 ? (filteredStats.frozen / filteredStats.total) * 100 : 0) + '%' }"></div>
      </div>
      <div class="recovery-legend">
        <span class="legend-item"><span class="dot" style="background:#34c759"></span>已回收 {{ fmtBigAmt(filteredStats.recovered) }}</span>
        <span class="legend-item"><span class="dot" style="background:#ff6b35"></span>已冻结 {{ fmtBigAmt(filteredStats.frozen) }}</span>
        <span class="legend-item"><span class="dot" style="background:#ddd"></span>未执行 {{ fmtBigAmt(filteredStats.total - filteredStats.recovered - filteredStats.frozen) }}</span>
      </div>
    </div>

    <div v-if="clueCatalogError || error" class="error-banner">{{ clueCatalogError || error }}</div>

    <!-- ═══ Dynamic Create Form ═══ -->
    <div v-if="showCreate" class="create-panel">
      <!-- Step 1: Type selector -->
      <div class="type-selector">
        <label class="type-label">选择一级分类:</label>
        <div class="type-grid">
          <button v-for="category in entryCategories" :key="category.code" class="type-btn"
                  :class="{ active: selectedEntryCategoryCode === category.code }"
                  @click="selectEntryCategory(category.code)">
            <span class="type-icon">{{ category.icon }}</span>
            <span class="type-name">{{ category.label }}</span>
          </button>
        </div>
        <label class="type-label type-label--secondary">选择二级类型:</label>
        <div class="type-grid type-grid--secondary">
          <button v-for="type in entryTypeOptions" :key="type.code" class="type-btn"
                  :class="{ active: form.clueType === type.code }"
                  @click="selectEntryType(type.code)">
            <span class="type-icon">{{ type.icon }}</span>
            <span class="type-name">{{ type.label }}</span>
          </button>
        </div>
        <div class="entry-catalog-note">{{ createPanelCatalogNote }}</div>
      </div>

      <div class="form-divider"></div>

      <!-- Dynamic fields by type -->
      <div class="dynamic-form">
        <div class="form-section-title">{{ selectedFormTypeMeta.icon }} {{ clueTypeCategoryLabel(form.clueType) }} / {{ selectedFormTypeMeta.label }}线索信息</div>

        <!-- ═══ BANK_ACCOUNT ═══ -->
        <template v-if="activeFormFamily === 'BANK_ACCOUNT'">
          <div class="fg3">
            <div class="fg">
              <label>开户银行 <span class="req">*</span></label>
              <select v-model="form.bankName">
                <option value="">请选择</option>
                <option v-for="b in commonBanks" :key="b" :value="b">{{ b }}</option>
              </select>
            </div>
            <div class="fg">
              <label>支行名称</label>
              <input v-model="form.branchName" placeholder="如：朝阳支行" />
            </div>
            <div class="fg">
              <label>账户类型</label>
              <select v-model="form.accountType">
                <option v-for="at in accountTypes" :key="at.value" :value="at.value">{{ at.label }}</option>
              </select>
            </div>
          </div>
          <div class="fg3">
            <div class="fg">
              <label>账号</label>
              <input :value="formatAccountDisplay(form.accountNo)" @input="formatAccountInput" placeholder="6222 0212 3456 7890" maxlength="25" />
              <span v-if="hintFor('accountNo')" class="field-hint" :class="hintFor('accountNo')?.type">{{ hintFor('accountNo')?.message }}</span>
            </div>
            <div class="fg">
              <label>余额估算 (¥)</label>
              <input v-model="form.amount" type="number" placeholder="0.00" />
              <span v-if="hintFor('amount')" class="field-hint" :class="hintFor('amount')?.type">{{ hintFor('amount')?.message }}</span>
            </div>
            <div class="fg"></div>
          </div>
        </template>

        <!-- ═══ PROPERTY ═══ -->
        <template v-else-if="activeFormFamily === 'PROPERTY'">
          <div class="fg3">
            <div class="fg">
              <label>产权类型 <span class="req">*</span></label>
              <select v-model="form.propertyType">
                <option v-for="pt in propertyTypes" :key="pt.value" :value="pt.value">{{ pt.label }}</option>
              </select>
            </div>
            <div class="fg">
              <label>所在省市</label>
              <input v-model="form.province" placeholder="如：北京市" />
            </div>
            <div class="fg">
              <label>区/县</label>
              <input v-model="form.district" placeholder="如：朝阳区" />
            </div>
          </div>
          <div class="fg-full">
            <label>详细地址 <span class="req">*</span></label>
            <input v-model="form.address" placeholder="如：XX小区3号楼1301室" />
          </div>
          <div class="fg3">
            <div class="fg">
              <label>面积 (㎡)</label>
              <input v-model="form.area" type="number" placeholder="128.5" />
            </div>
            <div class="fg">
              <label>权证号</label>
              <input v-model="form.certificateNo" placeholder="不动产权证号" />
            </div>
            <div class="fg">
              <label>评估价值 (¥)</label>
              <input v-model="form.amount" type="number" placeholder="0" />
            </div>
          </div>
          <div class="fg3">
            <div class="fg">
              <label>
                <input type="checkbox" v-model="form.mortgaged" style="margin-right: 4px" />
                已抵押
              </label>
            </div>
            <div class="fg" v-if="form.mortgaged">
              <label>抵押金额 (¥)</label>
              <input v-model="form.mortgageAmount" type="number" placeholder="0" />
            </div>
          </div>
        </template>

        <!-- ═══ VEHICLE ═══ -->
        <template v-else-if="activeFormFamily === 'VEHICLE'">
          <div class="fg3">
            <div class="fg">
              <label>车牌号 <span class="req">*</span></label>
              <input v-model="form.plateNo" placeholder="京A·88888" maxlength="10" />
              <span v-if="hintFor('plateNo')" class="field-hint" :class="hintFor('plateNo')?.type">{{ hintFor('plateNo')?.message }}</span>
            </div>
            <div class="fg">
              <label>品牌型号</label>
              <input v-model="form.brand" placeholder="如：宝马X5" />
            </div>
            <div class="fg">
              <label>颜色</label>
              <input v-model="form.vehicleColor" placeholder="黑色" />
            </div>
          </div>
          <div class="fg3">
            <div class="fg">
              <label>VIN码</label>
              <input v-model="form.vin" placeholder="车辆识别号" maxlength="17" style="text-transform: uppercase" />
              <span v-if="hintFor('vin')" class="field-hint" :class="hintFor('vin')?.type">{{ hintFor('vin')?.message }}</span>
            </div>
            <div class="fg">
              <label>评估价值 (¥)</label>
              <input v-model="form.amount" type="number" placeholder="0" />
            </div>
            <div class="fg">
              <label>存放位置</label>
              <input v-model="form.location" placeholder="已知存放地" />
            </div>
          </div>
        </template>

        <!-- ═══ EQUITY ═══ -->
        <template v-else-if="activeFormFamily === 'EQUITY'">
          <div class="fg3">
            <div class="fg">
              <label>目标公司 <span class="req">*</span></label>
              <input v-model="form.companyName" placeholder="公司全称" />
            </div>
            <div class="fg">
              <label>统一社会信用代码</label>
              <input v-model="form.creditCode" placeholder="91XXXXXXXXXX" maxlength="18" style="text-transform: uppercase" />
              <span v-if="hintFor('creditCode')" class="field-hint" :class="hintFor('creditCode')?.type">{{ hintFor('creditCode')?.message }}</span>
            </div>
            <div class="fg">
              <label>公司状态</label>
              <select v-model="form.companyStatus">
                <option>正常营业</option><option>注销</option><option>吊销</option>
              </select>
            </div>
          </div>
          <div class="fg3">
            <div class="fg">
              <label>持股比例 (%)</label>
              <input v-model="form.shareRatio" type="number" placeholder="30" />
              <span v-if="hintFor('shareRatio')" class="field-hint" :class="hintFor('shareRatio')?.type">{{ hintFor('shareRatio')?.message }}</span>
            </div>
            <div class="fg">
              <label>认缴金额 (¥)</label>
              <input v-model="form.subscribedAmount" type="number" placeholder="0" />
            </div>
            <div class="fg">
              <label>评估价值 (¥)</label>
              <input v-model="form.amount" type="number" placeholder="0" />
            </div>
          </div>
        </template>

        <!-- ═══ INCOME ═══ -->
        <template v-else-if="activeFormFamily === 'INCOME'">
          <div class="fg3">
            <div class="fg">
              <label>工作单位/经营主体 <span class="req">*</span></label>
              <input v-model="form.employer" placeholder="单位名称" />
            </div>
            <div class="fg">
              <label>收入类型</label>
              <select v-model="form.incomeType">
                <option value="SALARY">工资收入</option><option value="RENT">租金收入</option>
                <option value="BUSINESS">经营收入</option><option value="OTHER">其他收入</option>
              </select>
            </div>
            <div class="fg">
              <label>预估月收入 (¥)</label>
              <input v-model="form.amount" type="number" placeholder="0" />
            </div>
          </div>
        </template>

        <!-- ═══ VALUABLE ═══ -->
        <template v-else-if="activeFormFamily === 'VALUABLE'">
          <div class="fg-full">
            <label>物品描述 <span class="req">*</span></label>
            <input v-model="form.itemDesc" placeholder="如：劳力士潜航者手表 / 清代青花瓷瓶" />
          </div>
          <div class="fg3">
            <div class="fg">
              <label>评估价值 (¥)</label>
              <input v-model="form.amount" type="number" placeholder="0" />
            </div>
            <div class="fg">
              <label>存放位置</label>
              <input v-model="form.storageLocation" placeholder="已知存放地" />
            </div>
            <div class="fg"></div>
          </div>
        </template>

        <!-- ═══ DIGITAL ═══ -->
        <template v-else-if="activeFormFamily === 'DIGITAL'">
          <div class="fg3">
            <div class="fg">
              <label>平台名称 <span class="req">*</span></label>
              <select v-model="form.platform">
                <option value="">请选择</option>
                <option>支付宝</option><option>微信支付</option><option>京东金融</option>
                <option>数字货币</option><option>证券账户</option><option>其他</option>
              </select>
            </div>
            <div class="fg">
              <label>账号</label>
              <input v-model="form.digitalAccount" placeholder="手机号/邮箱/账号" />
            </div>
            <div class="fg">
              <label>评估金额 (¥)</label>
              <input v-model="form.amount" type="number" placeholder="0" />
            </div>
          </div>
        </template>

        <!-- ═══ RECEIVABLE ═══ -->
        <template v-else-if="activeFormFamily === 'RECEIVABLE'">
          <div class="fg3">
            <div class="fg">
              <label>债务人 <span class="req">*</span></label>
              <input v-model="form.debtorName" placeholder="欠债第三方名称" />
            </div>
            <div class="fg">
              <label>到期日</label>
              <input v-model="form.dueDate" type="date" />
            </div>
            <div class="fg">
              <label>债权金额 (¥)</label>
              <input v-model="form.amount" type="number" placeholder="0" />
            </div>
          </div>
        </template>

        <!-- ═══ OTHER ═══ -->
        <template v-else>
          <div class="fg3">
            <div class="fg">
              <label>线索标题 <span class="req">*</span></label>
              <input v-model="form.title" placeholder="线索描述" />
            </div>
            <div class="fg">
              <label>评估金额 (¥)</label>
              <input v-model="form.amount" type="number" placeholder="0" />
            </div>
            <div class="fg"></div>
          </div>
        </template>

        <!-- Common fields -->
        <div class="form-divider"></div>

        <!-- Subject association -->
        <div class="fg3">
          <div class="fg" style="grid-column: 1 / -1">
            <label>关联主体 (被执行人)</label>
            <div class="subject-picker">
              <div v-if="knownSubjects.length" class="subject-chips">
                <button v-for="s in knownSubjects" :key="s" class="subject-chip"
                        :class="{ active: form.linkedSubjectId === s }"
                        @click="form.linkedSubjectId = form.linkedSubjectId === s ? '' : s">
                  👤 {{ s }}
                </button>
              </div>
              <div class="subject-input-row">
                <input v-model="form.linkedSubjectId" placeholder="输入关联主体姓名/公司名" />
                <span class="subject-hint" v-if="!knownSubjects.length">首次录入请直接输入，后续线索可快速选择</span>
              </div>
            </div>
          </div>
        </div>

        <div class="fg3">
          <div class="fg">
            <label>来源</label>
            <select v-model="form.source">
              <option v-for="s in sources" :key="s.value" :value="s.value">{{ s.label }}</option>
            </select>
          </div>
          <div class="fg">
            <label>评分</label>
            <select v-model="form.scoreCode">
              <option value="A">A — 高价值/确定性强</option>
              <option value="B">B — 中等/需核实</option>
              <option value="C">C — 待定/风险高</option>
            </select>
          </div>
          <div class="fg">
            <label>币种</label>
            <select v-model="form.currency">
              <option value="CNY">人民币 ¥</option><option value="USD">美元 $</option>
            </select>
          </div>
        </div>
        <div class="fg-full">
          <label>备注说明</label>
          <textarea v-model="form.summary" rows="2" placeholder="补充说明..."></textarea>
        </div>

        <!-- Validation summary -->
        <div v-if="validationHints.length" class="validation-bar">
          <span v-for="h in validationHints" :key="h.field" class="v-hint" :class="h.type">
            ⚠ {{ h.message }}
          </span>
        </div>

        <div class="auto-title" v-if="!form.title">
          自动标题: <strong>{{ autoTitle() }}</strong>
        </div>
      </div>

      <div class="create-actions">
        <button class="btn-primary" :disabled="creating || !!clueCatalogError || !entryCategories.length" @click="handleCreate">{{ creating ? '提交中...' : '✓ 录入线索' }}</button>
        <button class="btn-ghost" @click="closeCreatePanel">取消</button>
      </div>
    </div>

    <div v-if="loading" class="loading-state">加载中...</div>

    <!-- ═══ Workbench Layout ═══ -->
    <div v-else class="clue-workbench">
      <section class="filter-bar">
        <div class="filter-main">
          <input v-model="clueFilter.keyword" class="filter-input filter-search" placeholder="搜索编号、标题、主体、摘要..." />
          <select v-model="clueFilter.type" class="filter-input">
            <option value="ALL">全部类型</option>
            <option v-for="type in filterTypeOptions" :key="type.code" :value="type.code">{{ type.label }}</option>
          </select>
          <select v-model="clueFilter.status" class="filter-input">
            <option value="ALL">全部状态</option>
            <option v-for="(meta, key) in statusMap" :key="key" :value="key">{{ meta.label }}</option>
          </select>
          <select v-model="clueFilter.source" class="filter-input">
            <option value="ALL">全部来源</option>
            <option v-for="item in sources" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
          <select v-model="clueFilter.score" class="filter-input">
            <option value="ALL">全部评分</option>
            <option value="A">A 高价值</option>
            <option value="B">B 中等</option>
            <option value="C">C 待定</option>
          </select>
          <select v-model="clueFilter.amountBand" class="filter-input">
            <option value="ALL">全部金额</option>
            <option value="HAS_AMOUNT">已估值</option>
            <option value="HIGH_VALUE">10万以上</option>
            <option value="UNVALUED">未估值</option>
          </select>
          <select v-model="clueFilter.sort" class="filter-input">
            <option value="created_desc">最新录入</option>
            <option value="created_asc">最早录入</option>
            <option value="amount_desc">金额从高到低</option>
            <option value="amount_asc">金额从低到高</option>
            <option value="status">按状态</option>
          </select>
        </div>
        <div class="filter-actions">
          <span class="filter-summary">{{ clueListMeta }}</span>
          <div class="filter-action-group">
            <button v-if="hasActiveFilters" class="btn-ghost btn-reset" @click="resetClueFilters">重置筛选</button>
            <button v-if="canRegister" class="btn-ghost btn-reset" @click="openCreatePanel">新增线索</button>
            <button v-if="filteredClues.length" class="btn-ghost btn-reset" @click="exportCluesToCsv">📥 导出</button>
          </div>
        </div>
        <div v-if="activeFilterChips.length" class="filter-chip-row">
          <button v-for="chip in activeFilterChips" :key="chip.label" class="filter-chip" @click="clearFilterChip(chip.key)">
            <span>{{ chip.label }}</span>
            <span>✕</span>
          </button>
        </div>
      </section>

      <div class="clue-stage" :class="{ 'clue-stage--previewing': !!previewUrl, 'clue-stage--list-collapsed': isClueListCollapsed }">
        <section v-if="!isClueListCollapsed" class="clue-list-panel">
          <div class="panel-head">
            <div>
              <h4>调查线索列表</h4>
              <p>{{ clueListMeta }}</p>
            </div>
            <div class="panel-head-actions">
              <div class="panel-kpis">
                <span class="mini-chip">案件内总线索 {{ clues.length }}</span>
                <span v-if="hasActiveFilters" class="mini-chip accent">当前命中 {{ filteredClues.length }}</span>
              </div>
              <button class="panel-collapse-btn" type="button" @click="isClueListCollapsed = true">⟨ 折叠列表</button>
            </div>
          </div>
          <div v-if="selectedClueIds.length" class="batch-bar">
            <div class="batch-summary">
              <strong>已选 {{ selectedClueIds.length }} 条</strong>
              <span>可直接批量推进同一步骤，避免逐条切换。</span>
            </div>
            <div class="batch-actions">
              <button v-for="action in batchActionOptions" :key="action.status" class="row-btn row-btn-primary" @click="applyBatchStatus(action.status)">{{ action.label }}</button>
              <span v-if="!batchActionOptions.length" class="batch-hint">当前所选线索暂无共同的批量推进动作</span>
              <button class="row-btn" @click="clearClueSelection">清空选择</button>
            </div>
          </div>
          <div v-if="typeDistribution.length" class="distribution-strip">
            <span v-for="item in typeDistribution" :key="item.meta.code" class="distribution-chip">
              <span>{{ item.meta.icon }}</span>
              <span>{{ item.meta.label }}</span>
              <strong>{{ item.count }}</strong>
            </span>
          </div>

          <div v-if="filteredClues.length" class="clue-table-wrap">
            <table class="clue-table">
              <thead>
                <tr>
                  <th class="select-col">
                    <input type="checkbox" :checked="allVisibleSelected" @change="toggleSelectAllVisible" />
                  </th>
                  <th>线索</th>
                  <th>主体</th>
                  <th>状态</th>
                  <th>评分</th>
                  <th>估值</th>
                  <th>来源</th>
                  <th>录入时间</th>
                  <th>轨迹</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="cl in paginatedClues" :key="cl.clueId" class="clue-row" :class="{ active: selectedClue?.clueId === cl.clueId }" @click="selectClue(cl)">
                  <td class="select-col" @click.stop>
                    <input type="checkbox" :checked="selectedClueIds.includes(cl.clueId)" @change="toggleClueSelection(cl.clueId)" />
                  </td>
                  <td @dblclick="startInlineEdit(cl, 'title', cl.title, $event)">
                    <div class="clue-title-cell">
                      <span class="clue-type-mark">{{ clueTypeIcon(cl.clueType) }}</span>
                      <div v-if="isEditing(cl.clueId, 'title')" class="inline-edit-wrap" @click.stop>
                        <input v-model="inlineEditValue" class="inline-edit-input" autofocus
                               @keyup.enter="saveInlineEdit(cl)" @keyup.escape="cancelInlineEdit()"
                               @blur="saveInlineEdit(cl)" />
                      </div>
                      <div v-else class="clue-title-copy" :class="{ editable: canEditClue(cl) }">
                        <strong>{{ cl.title }}</strong>
                        <span>{{ cl.clueNo || '未编号' }}<template v-if="latestTrackFor(cl.clueId)"> · 最近轨迹: {{ latestTrackFor(cl.clueId)?.title }}</template></span>
                      </div>
                    </div>
                  </td>
                  <td @dblclick="startInlineEdit(cl, 'linkedSubjectId', cl.linkedSubjectId, $event)">
                    <template v-if="isEditing(cl.clueId, 'linkedSubjectId')">
                      <div class="inline-combo" @click.stop>
                        <input v-model="inlineEditValue" class="inline-edit-input" autofocus
                               @keyup.enter="saveInlineEdit(cl)" @keyup.escape="cancelInlineEdit()"
                               @focus="subjectDropdownOpen = true"
                               @input="subjectDropdownOpen = true"
                               @blur="handleSubjectInlineBlur(cl)"
                               placeholder="输入或选择主体" />
                        <div v-if="subjectDropdownOpen && subjectFilteredOptions.length" class="inline-combo-dropdown">
                          <div v-for="opt in subjectFilteredOptions" :key="opt.name" class="inline-combo-option"
                               @mousedown.prevent="selectSubjectOption(opt.name, cl)">
                            <span>👤 {{ opt.name }}</span>
                            <span v-if="opt.hint" class="inline-combo-hint">{{ opt.hint }}</span>
                          </div>
                        </div>
                      </div>
                    </template>
                    <span v-else :class="{ editable: canEditClue(cl) }">{{ cl.linkedSubjectId || '未关联' }}</span>
                  </td>
                  <td>
                    <span class="table-badge status" :style="{ color: statusMap[cl.status]?.color }">{{ statusMap[cl.status]?.label || cl.status }}</span>
                  </td>
                  <td @dblclick="startInlineEdit(cl, 'scoreCode', cl.scoreCode, $event)">
                    <template v-if="isEditing(cl.clueId, 'scoreCode')">
                      <select v-model="inlineEditValue" class="inline-edit-select" autofocus @click.stop
                              @change="saveInlineEdit(cl)" @blur="saveInlineEdit(cl)">
                        <option value="A">A 高价值</option>
                        <option value="B">B 中等</option>
                        <option value="C">C 待定</option>
                      </select>
                    </template>
                    <span v-else class="table-badge score" :style="{ color: scoreLabels[cl.scoreCode]?.color }" :class="{ editable: canEditClue(cl) }">{{ scoreLabels[cl.scoreCode]?.label || cl.scoreCode || '未评分' }}</span>
                  </td>
                  <td class="amount-cell" @dblclick="startInlineEdit(cl, 'amount', cl.amount, $event)">
                    <template v-if="isEditing(cl.clueId, 'amount')">
                      <input v-model="inlineEditValue" class="inline-edit-input inline-edit-amount" type="number" autofocus @click.stop
                             @keyup.enter="saveInlineEdit(cl)" @keyup.escape="cancelInlineEdit()"
                             @blur="saveInlineEdit(cl)" placeholder="¥ 0" />
                    </template>
                    <span v-else :class="{ editable: canEditClue(cl) }">{{ fmtAmt(cl.amount) }}</span>
                  </td>
                  <td @dblclick="startInlineEdit(cl, 'source', cl.source, $event)">
                    <template v-if="isEditing(cl.clueId, 'source')">
                      <select v-model="inlineEditValue" class="inline-edit-select" autofocus @click.stop
                              @change="saveInlineEdit(cl)" @blur="saveInlineEdit(cl)">
                        <option v-for="s in sources" :key="s.value" :value="s.value">{{ s.label }}</option>
                      </select>
                    </template>
                    <span v-else :class="{ editable: canEditClue(cl) }">{{ sourceMap[cl.source]?.label || cl.source }}</span>
                  </td>
                  <td>{{ formatShortDate(cl.createdAt) }}</td>
                  <td>{{ clueTrackCount(cl.clueId) }}</td>
                  <td>
                    <div class="row-actions" @click.stop>
                      <button class="row-btn" @click="selectClue(cl)">详情</button>
                      <button v-if="canRegister" class="row-btn" @click="openTrackComposer(cl)">轨迹</button>
                      <button v-if="getPrimaryNextStatus(cl)" class="row-btn row-btn-primary" @click="handleClueAction(cl, getPrimaryNextStatus(cl)!)">{{ getPrimaryNextStatus(cl)?.label }}</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>

            <!-- Pagination -->
            <div v-if="totalPages > 1" class="clue-pagination">
              <span class="pag-info">共 {{ filteredClues.length }} 条</span>
              <button class="pag-btn" :disabled="currentPage <= 1" @click="currentPage--">‹</button>
              <template v-for="p in totalPages" :key="p">
                <button v-if="p === 1 || p === totalPages || (p >= currentPage - 2 && p <= currentPage + 2)" class="pag-btn" :class="{ active: p === currentPage }" @click="currentPage = p">{{ p }}</button>
                <span v-else-if="p === currentPage - 3 || p === currentPage + 3" class="pag-ellipsis">…</span>
              </template>
              <button class="pag-btn" :disabled="currentPage >= totalPages" @click="currentPage++">›</button>
              <select v-model.number="pageSize" class="pag-size" @change="currentPage = 1">
                <option :value="20">20/页</option>
                <option :value="30">30/页</option>
                <option :value="50">50/页</option>
                <option :value="100">100/页</option>
              </select>
            </div>
          </div>

          <div v-else class="workbench-empty">
            <div class="empty-icon">🔎</div>
            <p>{{ detailEmptyState.title }}</p>
            <p class="hint">{{ detailEmptyState.hint }}</p>
            <div class="empty-actions">
              <button v-if="!clues.length && canRegister" class="btn-primary" @click="openCreatePanel">录入首条线索</button>
              <button v-else-if="hasActiveFilters" class="btn-ghost" @click="resetClueFilters">清空筛选条件</button>
            </div>
          </div>
        </section>

        <button
          v-else
          type="button"
          class="clue-list-collapsed-rail"
          title="展开调查线索列表"
          @click="isClueListCollapsed = false"
        >
          <span class="collapsed-rail-arrow">⟩</span>
          <span class="collapsed-rail-text">展开列表</span>
        </button>

        <aside class="clue-detail-shell">
      <div class="clue-detail">
        <template v-if="selectedClue">
          <div class="detail-info">
            <div class="detail-title-row">
              <button v-if="isClueListCollapsed" type="button" class="detail-expand-btn" @click="isClueListCollapsed = false">⟨ 列表</button>
              <h4>{{ selectedClue.title }}</h4>
              <span class="type-tag">{{ clueTypeIcon(selectedClue.clueType) }} {{ clueTypeLabel(selectedClue.clueType) }}</span>
              <span v-if="selectedClue.scoreCode" class="score-badge"
                    :style="{ color: scoreLabels[selectedClue.scoreCode]?.color }">
                {{ scoreLabels[selectedClue.scoreCode]?.label }}
              </span>
            </div>
            <div class="detail-meta">
              <span :style="{ color: statusMap[selectedClue.status]?.color, fontWeight: 700 }">
                {{ statusMap[selectedClue.status]?.label }}
              </span>
              <span>📍 {{ sourceMap[selectedClue.source]?.label ?? selectedClue.source }}</span>
              <span v-if="selectedClue.amount" class="amt-big">{{ fmtAmt(selectedClue.amount) }}</span>
              <span v-if="selectedClue.clueNo">📋 {{ selectedClue.clueNo }}</span>
              <span>📅 {{ selectedClue.createdAt?.substring(0, 10) }}</span>
            </div>
            <div class="detail-highlights">
              <div class="detail-highlight">
                <span>调查轨迹</span>
                <strong>{{ selectedTracks.length }}</strong>
              </div>
              <div class="detail-highlight">
                <span>附件数量</span>
                <strong>{{ selectedClueAttachmentCount(selectedClue) }}</strong>
              </div>
              <div class="detail-highlight">
                <span>执行阶段</span>
                <strong>{{ getNextStatuses(selectedClue)[0]?.label || '待进一步处理' }}</strong>
              </div>
            </div>

            <!-- Detail JSON display -->
            <div v-if="detailFields(selectedClue).length" class="detail-grid">
              <div v-for="f in detailFields(selectedClue)" :key="f.label" class="detail-kv">
                <span class="kv-label">{{ f.label }}</span>
                <span class="kv-value">{{ f.value }}</span>
              </div>
              <button v-if="clueFormFamily(selectedClue.clueType) === 'BANK_ACCOUNT'" class="toggle-acc-btn" @click="showFullAccount = !showFullAccount">
                {{ showFullAccount ? '🙈 隐藏账号' : '👁 显示完整账号' }}
              </button>
            </div>

            <div v-if="selectedClue.linkedSubjectId" class="subject-row">
              👤 关联主体: <strong>{{ selectedClue.linkedSubjectId }}</strong>
            </div>

            <div v-if="selectedClue.verifiedBy" class="verified-row">
              ✅ 核验人: {{ selectedClue.verifiedBy }} · {{ selectedClue.verifiedAt?.substring(0, 10) }}
            </div>
            <div v-if="isEditing(selectedClue.clueId, 'summary')" class="detail-summary-edit" @click.stop>
              <textarea v-model="inlineEditValue" rows="3" class="inline-edit-input" autofocus
                        @keyup.escape="cancelInlineEdit()" @blur="saveInlineEdit(selectedClue!)"></textarea>
              <div class="inline-edit-hint">按 Esc 取消 · 失焦自动保存</div>
            </div>
            <div v-else-if="selectedClue.summary || canEditClue(selectedClue)" class="detail-summary"
                 :class="{ editable: canEditClue(selectedClue) }"
                 @dblclick="startInlineEdit(selectedClue!, 'summary', selectedClue!.summary)">
              {{ selectedClue.summary || '双击添加备注...' }}
            </div>

            <!-- Attachments -->
            <div class="attachments-section" :class="{ 'has-preview': !!previewUrl }">
              <div class="att-header">
                <span>📎 证据附件 ({{ getAttachments(selectedClue).length }})</span>
                <label class="btn-upload" :class="{ disabled: uploadingFile }">
                  {{ uploadingFile ? '上传中...' : '+ 上传' }}
                  <input type="file" hidden @change="handleFileUpload" :disabled="uploadingFile" />
                </label>
              </div>
              <div class="attachments-workspace" :class="{ 'is-previewing': !!previewUrl }">
                <div v-if="getAttachments(selectedClue).length" class="att-list">
                  <div v-for="att in getAttachments(selectedClue)" :key="att.fileId" class="att-item"
                       :class="{ active: previewingFileId === att.fileId }">
                    <span class="att-icon">{{ isPdf(att.fileName) ? '📄' : isImage(att.fileName) ? '🖼️' : '📄' }}</span>
                    <div class="att-main">
                      <span class="att-name">{{ att.fileName }}</span>
                      <span class="att-size">{{ fmtFileSize(att.size || 0) }}</span>
                    </div>
                    <div class="att-actions">
                      <button class="att-btn" @click="handleDownloadFile(att.fileId, att.fileName)" title="下载">⬇️</button>
                      <button v-if="isPdf(att.fileName) || isImage(att.fileName)" class="att-btn preview-btn"
                              :class="{ active: previewingFileId === att.fileId }"
                              @click="handlePreviewFile(att.fileId, att.fileName)" title="预览">
                        {{ previewingFileId === att.fileId ? '✖ 关闭' : '👁️ 预览' }}
                      </button>
                    </div>
                  </div>
                </div>
                <!-- Inline Preview Panel -->
                <div v-if="previewUrl" class="preview-panel" :class="{ 'preview-panel--image': previewKind === 'image' }">
                  <div class="preview-toolbar">
                    <span>
                      🔍 附件预览
                      <em v-if="previewAttachment">{{ previewAttachment.fileName }}</em>
                    </span>
                    <button class="att-btn" @click="previewUrl = ''; previewingFileId = ''">✖ 关闭预览</button>
                  </div>
                  <div v-if="previewLoading" class="preview-loading">加载中...</div>
                  <div v-else class="preview-stage" :class="{ 'preview-stage--image': previewKind === 'image' }">
                    <img
                      v-if="previewKind === 'image'"
                      :src="previewDisplayUrl"
                      class="preview-image"
                      :alt="previewAttachment?.fileName || '附件预览'"
                    />
                    <iframe v-else :src="previewDisplayUrl" class="preview-iframe" frameborder="0"></iframe>
                  </div>
                </div>
              </div>
            </div>

            <!-- Action buttons -->
            <div class="detail-actions">
              <button
                v-if="isAssetClue(selectedClue)"
                class="btn-action btn-action-ledger"
                @click="openSelectedClueInLedger"
              >
                {{ canImportClueToLedger(selectedClue) ? '📥 加入财产台账' : '🏦 查看财产台账' }}
              </button>
              <button v-for="act in getNextStatuses(selectedClue)" :key="act.status"
                      class="btn-action" :class="{ 'btn-exec': !!act.op, 'btn-action-status': !act.op }"
                      @click="act.op ? (showOpForm = showOpForm === act.op ? '' : act.op!, resetOpForm()) : updateClueStatus(act.status)">
                {{ act.label }}
              </button>
              <button class="btn-action ai-btn" disabled title="开发中">🤖 AI分析</button>
            </div>

            <!-- Inline operation forms -->
            <!-- Freeze form -->
            <div v-if="showOpForm === 'freeze'" class="op-form">
              <div class="op-title">🔒 执行冻结/查封</div>
              <div class="op-grid">
                <div class="op-field"><label>冻结/查封金额</label><input v-model="opForm.freezeAmount" type="number" placeholder="¥" /></div>
                <div class="op-field"><label>裁定书编号</label><input v-model="opForm.rulingNo" placeholder="(2024)京01执XXX号" /></div>
                <div class="op-field"><label>执行法院</label><input v-model="opForm.court" placeholder="XX人民法院" /></div>
                <div class="op-field"><label>冻结日期</label><input v-model="opForm.freezeDate" type="date" /></div>
                <div class="op-field"><label>冻结期限(月)</label><input v-model="opForm.freezeExpiry" type="number" placeholder="12" /></div>
                <div class="op-field full"><label>备注</label><input v-model="opForm.note" placeholder="补充说明..." /></div>
              </div>
              <div class="op-actions">
                <button class="btn-primary" :disabled="opSubmitting" @click="handleOpSubmit">{{ opSubmitting ? '提交中...' : '✓ 确认冻结' }}</button>
                <button class="btn-ghost" @click="showOpForm = ''">取消</button>
              </div>
            </div>

            <!-- Dispose form -->
            <div v-if="showOpForm === 'dispose'" class="op-form">
              <div class="op-title">📋 财产处置</div>
              <div class="op-grid">
                <div class="op-field"><label>处置方式</label>
                  <select v-model="opForm.disposeMethod"><option value="AUCTION">司法拍卖</option><option value="SALE">变卖</option><option value="OFFSET">以物抵债</option></select>
                </div>
                <div class="op-field"><label>成交金额</label><input v-model="opForm.disposeAmount" type="number" placeholder="¥" /></div>
                <div class="op-field"><label>买受人</label><input v-model="opForm.buyer" placeholder="姓名/公司" /></div>
                <div class="op-field"><label>处置日期</label><input v-model="opForm.disposeDate" type="date" /></div>
                <div class="op-field full"><label>备注</label><input v-model="opForm.note" placeholder="补充说明..." /></div>
              </div>
              <div class="op-actions">
                <button class="btn-primary" :disabled="opSubmitting" @click="handleOpSubmit">{{ opSubmitting ? '提交中...' : '✓ 确认处置' }}</button>
                <button class="btn-ghost" @click="showOpForm = ''">取消</button>
              </div>
            </div>

            <!-- Recover form -->
            <div v-if="showOpForm === 'recover'" class="op-form">
              <div class="op-title">💰 回款确认</div>
              <div class="op-grid">
                <div class="op-field"><label>回收金额</label><input v-model="opForm.recoverAmount" type="number" placeholder="¥" /></div>
                <div class="op-field"><label>到账日期</label><input v-model="opForm.recoverDate" type="date" /></div>
                <div class="op-field"><label>到账账户</label><input v-model="opForm.recoverAccount" placeholder="账户信息" /></div>
                <div class="op-field full"><label>备注</label><input v-model="opForm.note" placeholder="补充说明..." /></div>
              </div>
              <div class="op-actions">
                <button class="btn-primary" :disabled="opSubmitting" @click="handleOpSubmit">{{ opSubmitting ? '提交中...' : '✓ 确认回款' }}</button>
                <button class="btn-ghost" @click="showOpForm = ''">取消</button>
              </div>
            </div>
          </div>

          <!-- Tracks -->
          <div class="tracks-section">
            <div class="tracks-header">
              <h5>📍 调查轨迹 ({{ selectedTracks.length }})</h5>
              <button v-if="canRegister" class="btn-sm-primary btn-track-create" @click="showTrackForm = !showTrackForm">
                {{ showTrackForm ? '取消' : '+ 新增' }}
              </button>
            </div>
            <div v-if="showTrackForm" class="track-form">
              <div class="tf-grid">
                <div class="tf-field"><label>类型</label>
                  <select v-model="trackForm.type"><option v-for="t in trackTypes" :key="t.value" :value="t.value">{{ t.label }}</option></select>
                </div>
                <div class="tf-field"><label>结果</label>
                  <select v-model="trackForm.result"><option v-for="(v, k) in trackResults" :key="k" :value="k">{{ v.label }}</option></select>
                </div>
                <div class="tf-field"><label>涉及金额</label><input v-model="trackForm.resultAmount" type="number" placeholder="0" /></div>
                <div class="tf-field"><label>调查日期</label><input v-model="trackForm.occurredAt" type="date" /></div>
                <div class="tf-field full"><label>标题</label><input v-model="trackForm.title" placeholder="调查动作描述..." /></div>
                <div class="tf-field full"><label>备注</label><textarea v-model="trackForm.note" rows="2" placeholder="详细记录..."></textarea></div>
              </div>
              <button class="btn-sm-primary" :disabled="creatingTrack || !trackForm.title" @click="handleSaveTrack">
                {{ creatingTrack ? '提交中...' : editingTrackId ? '✓ 保存修改' : '✓ 记录轨迹' }}
              </button>
              <button v-if="editingTrackId" class="btn-ghost btn-sm" @click="editingTrackId = null; showTrackForm = false">取消编辑</button>
            </div>
            <div v-if="selectedTracks.length" class="track-timeline">
              <div v-for="t in selectedTracks" :key="t.trackId" class="track-item">
                <div class="track-dot" :style="{ background: trackResults[t.result]?.color || '#8e8e93' }"></div>
                <div class="track-content">
                  <div class="track-top">
                    <span class="track-type-tag">{{ trackTypeMap[t.type] ?? t.type }}</span>
                    <span class="track-result" :style="{ color: trackResults[t.result]?.color }">{{ trackResults[t.result]?.label }}</span>
                    <span v-if="t.resultAmount" class="track-amt">{{ fmtAmt(t.resultAmount) }}</span>
                    <span class="track-date">{{ (t.occurredAt || t.createdAt)?.substring(0, 10) }}</span>
                    <span class="track-ops" v-if="canRegister">
                      <button class="track-op-btn" @click="startEditTrack(t)" title="编辑">✏</button>
                      <button class="track-op-btn track-op-del" @click="confirmDeleteTrack(t)" title="删除">🗑</button>
                    </span>
                  </div>
                  <div class="track-title">{{ t.title }}</div>
                  <div v-if="t.note" class="track-note">{{ t.note }}</div>
                </div>
              </div>
            </div>
            <div v-else-if="!showTrackForm" class="tracks-empty">暂无调查轨迹</div>
          </div>
        </template>
        <template v-else>
          <div class="detail-empty"><div class="empty-icon">🔍</div><p>{{ detailEmptyState.title }}</p><p class="hint">{{ detailEmptyState.hint }}</p></div>
        </template>
      </div>
        </aside>
      </div>
    </div>
    </template>

    <!-- ── Sync toast ── -->
    <Transition name="toast-slide">
      <div v-if="toastVisible" class="clue-sync-toast">
        <span>{{ toastMsg }}</span>
        <button v-if="toastAction" class="toast-action" @click="toastAction.handler()">{{ toastAction.label }}</button>
        <button class="toast-close" @click="toastVisible = false">✕</button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.clue-center {
  --ops-surface: var(--ops-surface, #f5f8ff);
  --ops-surface-low: var(--ops-surface-container-low, #eaf1ff);
  --ops-surface-lowest: var(--ops-surface-container-lowest, #ffffff);
  --ops-surface-high: var(--ops-surface-container-high, #d6e6ff);
  --ops-text: var(--ops-on-surface, #111c2d);
  --ops-text-muted: rgba(17, 28, 45, 0.64);
  --ops-border: rgba(17, 28, 45, 0.12);
  --ops-primary: var(--ops-primary, #0a66ff);
  --ops-primary-strong: #0037d0;
  --ops-primary-gradient: var(--ops-primary-gradient, linear-gradient(135deg, #0a66ff 0%, #39a7ff 100%));
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: calc(100vh - 230px);
  overflow: hidden;
  padding: 0;
  color: var(--ops-text);
}

.clue-header {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 36px;
}

.header-tabs {
  display: flex;
  align-items: center;
  gap: 20px;
  flex: 1;
  min-height: 36px;
}

.header-tabs h3 {
  font-size: 15px;
  font-weight: 700;
  margin: 0;
  padding: 8px 0;
  cursor: pointer;
  color: var(--ops-text-muted);
  position: relative;
  transition: color 0.2s ease;
}

.header-tabs h3:hover,
.header-tabs h3.active {
  color: var(--ops-primary-strong);
}

.header-tabs h3.active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: var(--ops-primary-gradient);
}

.header-tabs h3.tab-link-secondary {
  font-size: 13px;
  font-weight: 500;
  color: #94a3b8;
}
.header-tabs h3.tab-link-secondary:hover {
  color: #0369a1;
}

.btn-primary,
.btn-sm-primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: linear-gradient(135deg, #0037d0 0%, #1b4dff 100%);
  color: #fff;
  border: 1px solid rgba(0, 55, 208, 0.18);
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08px;
  text-shadow: 0 1px 1px rgba(0, 0, 0, 0.12);
  box-shadow: 0 4px 10px rgba(10, 55, 240, 0.1), 0 1px 2px rgba(10, 55, 240, 0.08);
  transition: transform 0.18s ease, box-shadow 0.18s ease, filter 0.18s ease;
}

.btn-primary {
  min-height: 34px;
  padding: 8px 16px;
}

.btn-sm-primary {
  min-height: 32px;
  padding: 6px 12px;
}

.btn-header-cta {
  min-width: 112px;
}

.btn-track-create {
  min-width: 88px;
}

.btn-primary:hover,
.btn-sm-primary:hover {
  filter: brightness(1.02);
  transform: translateY(-1px);
  box-shadow: 0 6px 14px rgba(10, 55, 240, 0.12), 0 2px 4px rgba(10, 55, 240, 0.08);
}

.btn-primary:active,
.btn-sm-primary:active {
  transform: translateY(0);
  box-shadow: 0 2px 6px rgba(10, 55, 240, 0.1);
}

.btn-primary:disabled,
.btn-sm-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  transform: none;
  text-shadow: none;
  box-shadow: none;
}

.btn-ghost {
  background: var(--ops-surface-lowest);
  border: 1px solid rgba(0,0,0,0.16);
  border-radius: 4px;
  padding: 8px 14px;
  cursor: pointer;
  font-size: 12px;
  font-weight: 600;
  color: var(--ops-text);
}

.btn-ghost:hover {
  color: var(--ops-primary-strong);
  border-color: rgba(10, 102, 255, 0.36);
  background: rgba(10, 102, 255, 0.04);
}

.error-banner {
  background: rgba(197, 29, 19, 0.08);
  color: #c51d13;
  padding: 10px 12px;
  border-radius: 6px;
  font-size: 12px;
}

.loading-state {
  text-align: center;
  padding: 60px;
  color: var(--ops-text-muted);
}

/* Stats */
.stats-bar { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; margin-bottom: 0; }
.stat-card { background: var(--ops-surface-lowest); border-radius: 6px; padding: 12px; text-align: left; }
.stat-value { font-size: 18px; font-weight: 800; letter-spacing: 0.1px; color: var(--ops-text); }
.stat-label { font-size: 11px; color: var(--ops-text-muted); margin-top: 4px; }
.stat-card.confirmed .stat-value { color: #007aff; } .stat-card.verifying .stat-value { color: #ff9500; } .stat-card.count .stat-value { color: var(--color-primary, #5856d6); }

/* Type selector */
.create-panel { background: var(--ops-surface-lowest); border-radius: 6px; padding: 16px; max-height: 50vh; overflow-y: auto; }
.type-selector { margin-bottom: 4px; } .type-label { font-size: 12px; font-weight: 600; color: var(--ops-text-muted); margin-bottom: 8px; display: block; }
.type-label--secondary { margin-top: 12px; }
.type-grid { display: flex; flex-wrap: wrap; gap: 6px; }
.type-grid--secondary { margin-top: 2px; }
.type-btn { display: flex; align-items: center; gap: 5px; background: var(--ops-surface); border: 1px solid transparent; border-radius: 4px; padding: 6px 12px; cursor: pointer; font-size: 12px; color: var(--ops-text); transition: all 0.2s; }
.type-btn:hover { border-color: var(--ops-border); }
.type-btn.active { border-color: rgba(10, 102, 255, 0.24); background: rgba(10, 102, 255, 0.08); }
.type-icon { font-size: 16px; } .type-name { font-weight: 600; }
.entry-catalog-note { margin-top: 10px; padding: 8px 10px; border-radius: 6px; background: rgba(15, 23, 42, 0.04); color: var(--ops-text-muted); font-size: 12px; }

.form-divider { height: 1px; background: var(--ops-border); margin: 12px 0; }
.form-section-title { font-size: 14px; font-weight: 700; margin-bottom: 10px; }

.filter-bar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  background: var(--ops-surface-lowest);
  border-radius: 6px;
}

.filter-main {
  display: grid;
  grid-template-columns: minmax(220px, 1.3fr) repeat(6, minmax(112px, 1fr));
  gap: 8px;
}

.filter-input {
  height: 32px;
  border: 1px solid var(--ops-border);
  border-radius: 4px;
  background: var(--ops-surface);
  padding: 0 10px;
  color: var(--ops-text);
  font-size: 12px;
}

.filter-input:focus {
  outline: none;
  border-color: var(--ops-primary);
}

.filter-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.filter-action-group {
  display: flex;
  align-items: center;
  gap: 8px;
}

.filter-chip-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
  padding: 0 8px;
  border: 1px solid rgba(10, 102, 255, 0.18);
  border-radius: 999px;
  background: rgba(10, 102, 255, 0.06);
  color: var(--ops-primary-strong);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.filter-chip:hover {
  background: rgba(10, 102, 255, 0.1);
}

.filter-summary {
  font-size: 11px;
  color: var(--ops-text-muted);
}

.btn-reset {
  padding: 6px 10px;
}

.clue-workbench {
  display: flex;
  flex-direction: column;
  gap: 12px;
  flex: 1;
  min-height: 0;
}

.clue-stage {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(460px, 1.1fr);
  gap: 12px;
  flex: 1;
  min-height: 0;
}

.clue-stage.clue-stage--previewing {
  grid-template-columns: minmax(420px, 1.05fr) minmax(620px, 1.45fr);
}

.clue-stage.clue-stage--list-collapsed,
.clue-stage.clue-stage--previewing.clue-stage--list-collapsed {
  grid-template-columns: 52px minmax(0, 1fr);
}

.clue-list-panel,
.clue-detail-shell {
  min-height: 0;
}

.clue-list-panel {
  background: var(--ops-surface-lowest);
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.panel-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 14px 16px 10px;
  background: var(--ops-surface-lowest);
}

.panel-head h4 {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
}

.panel-head p {
  margin: 4px 0 0;
  font-size: 11px;
  color: var(--ops-text-muted);
}

.panel-head-actions {
  display: flex;
  align-items: flex-start;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.panel-kpis {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.panel-collapse-btn,
.detail-expand-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 4px;
  border: 1px solid rgba(196, 197, 217, 0.42);
  background: var(--ops-surface-lowest);
  color: var(--ops-text);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05px;
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease;
}

.panel-collapse-btn:hover,
.detail-expand-btn:hover {
  border-color: rgba(0, 55, 208, 0.28);
  background: rgba(0, 55, 208, 0.04);
  color: var(--ops-primary-strong);
}

.clue-list-collapsed-rail {
  min-height: 0;
  border: none;
  border-radius: 6px;
  background: var(--ops-surface-container-low);
  color: var(--ops-primary-strong);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 12px 6px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.clue-list-collapsed-rail:hover {
  background: var(--ops-surface-container-high);
}

.collapsed-rail-arrow {
  font-size: 16px;
  font-weight: 800;
  line-height: 1;
}

.collapsed-rail-text {
  writing-mode: vertical-rl;
  text-orientation: mixed;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1px;
}

.distribution-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 0 16px 12px;
}

.batch-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 0 16px 12px;
}

.batch-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 11px;
  color: var(--ops-text-muted);
}

.batch-summary strong {
  color: var(--ops-text);
  font-size: 12px;
}

.batch-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.batch-hint {
  font-size: 11px;
  color: var(--ops-text-muted);
}

.distribution-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  background: rgba(10, 102, 255, 0.06);
  color: var(--ops-text-muted);
  font-size: 11px;
}

.distribution-chip strong {
  color: var(--ops-primary-strong);
  font-weight: 800;
}

.mini-chip {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  background: var(--ops-surface-low);
  color: var(--ops-text-muted);
  font-size: 11px;
  font-weight: 600;
}

.mini-chip.accent {
  color: var(--ops-primary-strong);
}

.clue-table-wrap {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.clue-table {
  width: 100%;
  border-collapse: collapse;
}

.clue-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--ops-surface-low);
  color: var(--ops-text-muted);
  font-size: 11px;
  font-weight: 700;
  text-align: left;
  padding: 10px 12px;
}

.select-col {
  width: 42px;
  padding-right: 0;
}

.select-col input {
  width: 14px;
  height: 14px;
  accent-color: var(--ops-primary-strong);
  cursor: pointer;
}

.clue-table tbody td {
  padding: 10px 12px;
  font-size: 12px;
  color: var(--ops-text);
  vertical-align: middle;
}

.clue-row {
  cursor: pointer;
  transition: background 0.15s ease;
}

.clue-row:hover {
  background: rgba(10, 102, 255, 0.04);
}

.clue-row.active {
  background: rgba(10, 102, 255, 0.08);
}

/* ── Inline edit ── */
.editable { cursor: pointer; border-bottom: 1px dashed transparent; transition: border-color .15s; }
.editable:hover { border-bottom-color: var(--ops-primary, #007aff); }
.inline-edit-wrap { flex: 1; min-width: 0; }
.inline-edit-input, .inline-edit-select {
  width: 100%; padding: 2px 6px; font-size: 12px; border: 1px solid var(--ops-primary, #007aff);
  border-radius: 4px; outline: none; background: #fff; box-shadow: 0 0 0 2px rgba(0,122,255,.15);
}
.inline-edit-amount { text-align: right; }
.inline-edit-select { padding: 1px 4px; }

/* ── Inline combo (dropdown + input) ── */
.inline-combo { position: relative; }
.inline-combo-dropdown {
  position: absolute; top: 100%; left: 0; right: 0; z-index: 100;
  max-height: 180px; overflow-y: auto;
  background: #fff; border: 1px solid #ddd; border-radius: 6px;
  box-shadow: 0 4px 12px rgba(0,0,0,.12); margin-top: 2px;
}
.inline-combo-option {
  display: flex; align-items: center; justify-content: space-between;
  padding: 6px 10px; font-size: 12px; cursor: pointer; gap: 6px;
}
.inline-combo-option:hover { background: rgba(10,102,255,.08); }
.inline-combo-hint { font-size: 10px; color: #8e8e93; white-space: nowrap; }

.clue-title-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}

.clue-type-mark {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  background: var(--ops-surface-low);
}

.clue-title-copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.clue-title-copy strong {
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.clue-title-copy span {
  font-size: 10px;
  color: var(--ops-text-muted);
  margin-top: 2px;
}

.table-badge {
  font-size: 11px;
  font-weight: 700;
}

.amount-cell {
  font-family: Manrope, sans-serif;
  font-weight: 800;
}

.row-actions {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.row-btn {
  height: 28px;
  border: 1px solid rgba(0,0,0,0.16);
  border-radius: 4px;
  padding: 0 10px;
  background: var(--ops-surface-lowest);
  color: var(--ops-text);
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.row-btn:hover {
  color: var(--ops-primary-strong);
  border-color: rgba(10, 102, 255, 0.4);
  background: rgba(10, 102, 255, 0.04);
}

.row-btn-primary {
  background: var(--ops-primary-strong);
  color: #fff;
  border-color: var(--ops-primary-strong);
}

.row-btn-primary:hover {
  background: #0052cc;
  border-color: #0052cc;
  color: #fff;
}

.workbench-empty {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  padding: 36px 20px;
  color: var(--ops-text-muted);
}

.empty-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}

.clue-detail-shell {
  background: var(--ops-surface-lowest);
  border-radius: 6px;
  overflow: hidden;
  min-width: 0;
}

/* Dynamic form grid */
.fg3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; margin-bottom: 10px; }
.fg { display: flex; flex-direction: column; gap: 3px; }
.fg-full { display: flex; flex-direction: column; gap: 3px; margin-bottom: 10px; }
.fg label, .fg-full label { font-size: 11px; color: var(--ops-text-muted); font-weight: 600; }
.req { color: #ff3b30; }
.fg input, .fg select, .fg-full input, .fg-full textarea {
  padding: 7px 10px; border: 1px solid var(--ops-border); border-radius: 4px;
  background: var(--ops-surface); color: var(--ops-text); font-size: 13px;
}
.fg input:focus, .fg select:focus, .fg-full input:focus, .fg-full textarea:focus { border-color: var(--ops-primary); outline: none; }
.auto-title { font-size: 12px; color: var(--ops-text-muted); padding: 4px 0; }
.auto-title strong { color: var(--ops-primary-strong); }
.create-actions { display: flex; gap: 10px; margin-top: 8px; }

/* Detail */
.clue-detail { height: 100%; background: var(--ops-surface-lowest); display: flex; flex-direction: column; min-width: 0; overflow-y: auto; }
.detail-info { padding: 14px 18px 18px; border-bottom: 1px solid rgba(17,28,45,0.06); flex-shrink: 0; }
.detail-title-row { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; flex-wrap: wrap; }
.detail-title-row h4 { font-size: 15px; font-weight: 700; margin: 0; flex: 1; min-width: 0; }
.type-tag { font-size: 11px; background: var(--ops-surface-low); padding: 2px 8px; border-radius: 4px; border: 1px solid rgba(0,0,0,0.22); flex-shrink: 0; color: var(--ops-text); font-weight: 600; }
.score-badge { font-size: 11px; font-weight: 700; flex-shrink: 0; }
.detail-meta { display: flex; gap: 12px; font-size: 11px; color: var(--ops-text-muted); flex-wrap: wrap; align-items: center; }
.amt-big { color: #ff9500; font-weight: 700; font-size: 14px; font-family: monospace; }

.detail-highlights {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
}

.detail-highlight {
  background: var(--ops-surface);
  border-radius: 6px;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-highlight span {
  font-size: 10px;
  color: var(--ops-text-muted);
}

.detail-highlight strong {
  font-size: 12px;
  color: var(--ops-text);
  font-weight: 800;
}

/* Detail JSON grid */
.detail-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 6px; margin-top: 10px; background: var(--ops-surface); border-radius: 6px; padding: 10px 12px; }
.detail-kv { display: flex; flex-direction: column; gap: 1px; }
.kv-label { font-size: 10px; color: var(--ops-text-muted); text-transform: uppercase; letter-spacing: 0.5px; }
.kv-value { font-size: 13px; font-weight: 500; word-break: break-all; }

.verified-row { font-size: 12px; color: #34c759; margin-top: 6px; }
.detail-summary { font-size: 12px; color: var(--ops-text-muted); margin-top: 6px; line-height: 1.5; }
.detail-summary.editable { cursor: pointer; border-radius: 4px; padding: 4px 6px; transition: background .15s; }
.detail-summary.editable:hover { background: rgba(0,122,255,.06); }
.detail-summary-edit { margin-top: 6px; }
.detail-summary-edit textarea { width: 100%; resize: vertical; }
.inline-edit-hint { font-size: 10px; color: var(--ops-text-muted); margin-top: 2px; }
.detail-actions { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; }
.btn-action { background: #fff; border: 1.5px solid rgba(0,0,0,0.22); border-radius: 4px; padding: 5px 12px; cursor: pointer; font-size: 12px; font-weight: 600; color: #111c2d; transition: all 0.18s; box-shadow: 0 1px 2px rgba(0,0,0,0.06); }
.btn-action:hover { border-color: rgba(10, 102, 255, 0.5); color: var(--ops-primary-strong); background: rgba(10,102,255,0.04); }
.btn-action:disabled { opacity: 0.3; cursor: not-allowed; box-shadow: none; }
.btn-action-ledger { background: rgba(10,102,255,0.08); border-color: rgba(10,102,255,0.32); color: var(--ops-primary-strong); }
.btn-action-status { background: rgba(10,102,255,0.06); border-color: rgba(10,102,255,0.45); color: var(--ops-primary-strong); }
.btn-action-status:hover { background: rgba(10,102,255,0.12); border-color: var(--ops-primary-strong); }
.ai-btn { border-style: dashed; }

/* Tracks */
.tracks-section { flex: 1; padding: 14px 18px; min-height: 0; overflow-y: auto; }
.tracks-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.tracks-header h5 { font-size: 13px; font-weight: 700; margin: 0; }
.track-form { background: var(--ops-surface); border: 1px solid var(--ops-border); border-radius: 6px; padding: 12px; margin-bottom: 12px; }
.tf-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
.tf-field { display: flex; flex-direction: column; gap: 2px; }
.tf-field.full { grid-column: 1 / -1; }
.tf-field label { font-size: 10px; color: var(--ops-text-muted); }
.tf-field input, .tf-field select, .tf-field textarea { padding: 5px 8px; border: 1px solid var(--ops-border); border-radius: 4px; background: var(--ops-surface-lowest); color: var(--ops-text); font-size: 12px; }
.track-timeline { display: flex; flex-direction: column; }
.track-item { display: flex; gap: 10px; padding: 8px 0; border-bottom: 1px solid rgba(17, 28, 45, 0.06); position: relative; }
.track-item::before { content: ''; position: absolute; left: 5px; top: 22px; bottom: -2px; width: 2px; background: var(--ops-border); }
.track-item:last-child::before { display: none; }
.track-dot { width: 12px; height: 12px; border-radius: 50%; flex-shrink: 0; margin-top: 2px; }
.track-content { flex: 1; min-width: 0; }
.track-top { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin-bottom: 3px; }
.track-type-tag { font-size: 10px; font-weight: 600; background: var(--ops-surface); padding: 1px 6px; border-radius: 4px; border: 1px solid var(--ops-border); }
.track-result { font-size: 10px; font-weight: 600; } .track-amt { font-size: 11px; font-weight: 600; color: #ff9500; font-family: monospace; }
.track-date { font-size: 10px; color: var(--ops-text-muted); margin-left: auto; }
.track-ops { display: inline-flex; gap: 2px; margin-left: 6px; }
.track-op-btn { border: none; background: transparent; cursor: pointer; font-size: 12px; padding: 1px 4px; border-radius: 3px; opacity: 0.5; transition: opacity 0.15s; }
.track-op-btn:hover { opacity: 1; background: rgba(17,28,45,0.06); }
.track-op-del:hover { color: #d32f2f; }
.track-title { font-size: 12px; font-weight: 500; } .track-note { font-size: 11px; color: var(--ops-text-muted); margin-top: 2px; }
.tracks-empty { text-align: center; padding: 24px; color: var(--ops-text-muted); font-size: 12px; }
.detail-empty { text-align: center; color: var(--ops-text-muted); padding: 60px 20px; margin: auto; }
.empty-icon { font-size: 48px; margin-bottom: 8px; } .hint { font-size: 12px; opacity: 0.6; margin-top: 4px; }

/* Validation hints */
.field-hint { font-size: 10px; margin-top: 2px; display: block; }
.field-hint.warn { color: #ff9500; }
.field-hint.error { color: #ff3b30; }
.validation-bar { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 6px; padding: 6px 10px; background: rgba(255,149,0,0.08); border-radius: 4px; }
.v-hint { font-size: 11px; } .v-hint.warn { color: #ff9500; } .v-hint.error { color: #ff3b30; }

/* Subject picker */
.subject-picker { display: flex; flex-direction: column; gap: 6px; }
.subject-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.subject-chip { display: inline-flex; align-items: center; gap: 3px; padding: 4px 10px; border-radius: 4px; border: 1px solid var(--ops-border); background: var(--ops-surface); color: var(--ops-text); cursor: pointer; font-size: 12px; transition: all 0.15s; }
.subject-chip:hover { border-color: rgba(10, 102, 255, 0.24); }
.subject-chip.active { background: rgba(10, 102, 255, 0.12); border-color: rgba(10, 102, 255, 0.24); color: var(--ops-primary-strong); font-weight: 600; }
.subject-input-row { display: flex; gap: 8px; align-items: center; }
.subject-input-row input { flex: 1; padding: 7px 10px; border: 1px solid var(--ops-border); border-radius: 4px; background: var(--ops-surface-lowest); color: var(--ops-text); font-size: 13px; }
.subject-input-row input:focus { border-color: var(--ops-primary); outline: none; }
.subject-hint { font-size: 10px; color: var(--ops-text-muted); white-space: nowrap; }

/* Account toggle & Subject row */
.toggle-acc-btn { grid-column: 1 / -1; background: transparent; border: 1px dashed var(--ops-border); border-radius: 4px; padding: 3px 8px; cursor: pointer; font-size: 10px; color: var(--ops-text-muted); transition: all 0.15s; width: fit-content; }
.toggle-acc-btn:hover { color: var(--ops-primary-strong); border-color: rgba(10, 102, 255, 0.24); }
.subject-row { font-size: 12px; color: var(--ops-text-muted); margin-top: 6px; }
.subject-row strong { color: var(--ops-text); }

/* Recovery progress bar */
.recovery-bar { background: var(--ops-surface-lowest); border-radius: 6px; padding: 10px 14px; margin-bottom: 0; }
.recovery-label { display: flex; justify-content: space-between; align-items: center; font-size: 12px; margin-bottom: 6px; }
.recovery-label strong { font-size: 16px; color: #34c759; }
.recovery-track { height: 8px; background: rgba(17,28,45,0.08); border-radius: 4px; display: flex; overflow: hidden; }
.recovery-fill { height: 100%; transition: width 0.5s ease; }
.recovery-fill.recovered { background: linear-gradient(90deg, #34c759, #30d158); border-radius: 4px 0 0 4px; }
.recovery-fill.frozen { background: linear-gradient(90deg, #ff6b35, #ff9500); }
.recovery-legend { display: flex; gap: 12px; margin-top: 6px; font-size: 10px; color: var(--ops-text-muted); }
.legend-item { display: flex; align-items: center; gap: 4px; }
.dot { width: 6px; height: 6px; border-radius: 50%; display: inline-block; }

/* Stat card variants */
.stat-card.frozen .stat-value { color: #ff6b35; }
.stat-card.recovered .stat-value { color: #34c759; }

/* Operation forms */
.op-form { background: var(--ops-surface); border: 1px solid rgba(10, 102, 255, 0.24); border-radius: 6px; padding: 14px; margin-top: 10px; animation: fadeIn 0.2s ease; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: translateY(0); } }
.op-title { font-size: 14px; font-weight: 700; margin-bottom: 10px; }
.op-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
.op-field { display: flex; flex-direction: column; gap: 2px; }
.op-field.full { grid-column: 1 / -1; }
.op-field label { font-size: 10px; color: var(--ops-text-muted); font-weight: 600; }
.op-field input, .op-field select { padding: 6px 10px; border: 1px solid var(--ops-border); border-radius: 4px; background: var(--ops-surface-lowest); color: var(--ops-text); font-size: 13px; }
.op-field input:focus, .op-field select:focus { border-color: var(--ops-primary); outline: none; }
.op-actions { display: flex; gap: 8px; }

/* Action button variants */
.btn-exec { background: rgba(255,107,53,0.12) !important; border-color: rgba(255,107,53,0.3) !important; color: #ff6b35 !important; }
.btn-exec:hover { background: rgba(255,107,53,0.2) !important; border-color: #ff6b35 !important; }

/* Attachments */
.attachments-section { margin-top: 14px; }
.attachments-section.has-preview { margin-top: 16px; }
.att-header { display: flex; justify-content: space-between; align-items: center; font-size: 12px; font-weight: 600; margin-bottom: 6px; }
.btn-upload { display: inline-flex; align-items: center; justify-content: center; min-height: 28px; background: var(--ops-surface-lowest); border: 1px dashed rgba(196, 197, 217, 0.42); border-radius: 4px; padding: 4px 10px; cursor: pointer; font-size: 11px; color: var(--ops-text); font-weight: 600; letter-spacing: 0.08px; transition: border-color 0.15s ease, background 0.15s ease, color 0.15s ease; }
.btn-upload:hover { border-color: rgba(0, 55, 208, 0.28); background: rgba(0, 55, 208, 0.04); color: var(--ops-primary-strong); }
.btn-upload.disabled { opacity: 0.4; cursor: not-allowed; }
.attachments-workspace { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.attachments-workspace.is-previewing { --clue-preview-height: clamp(560px, calc(100vh - 132px), 980px); display: grid; grid-template-columns: minmax(210px, 0.78fr) minmax(0, 2.2fr); align-items: stretch; }
.att-list { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.attachments-workspace.is-previewing .att-list { max-height: var(--clue-preview-height); overflow: auto; padding-right: 4px; }
.att-item { display: flex; align-items: center; gap: 8px; padding: 8px 10px; background: var(--ops-surface); border: 1px solid rgba(17,28,45,0.08); border-radius: 6px; font-size: 12px; transition: border-color 0.15s, background 0.15s; min-width: 0; }
.att-item:hover { border-color: rgba(10, 102, 255, 0.24); }
.att-item.active { border-color: rgba(10,102,255,0.34); background: rgba(10,102,255,0.05); }
.att-icon { font-size: 14px; }
.att-main { display: flex; flex-direction: column; gap: 2px; flex: 1; min-width: 0; }
.att-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.att-size { font-size: 10px; color: var(--ops-text-muted); white-space: nowrap; }
.att-actions { display: flex; gap: 4px; margin-left: 4px; flex-shrink: 0; }
.att-btn { background: none; border: 1px solid var(--ops-border); border-radius: 4px; padding: 2px 8px; font-size: 11px; cursor: pointer; color: var(--ops-text-muted); transition: all 0.15s; white-space: nowrap; }
.att-btn:hover { border-color: rgba(10, 102, 255, 0.24); color: var(--ops-primary-strong); background: rgba(10,102,255,0.06); }
.preview-btn.active { border-color: #ff3b30; color: #ff3b30; background: rgba(255,59,48,0.06); }

/* Inline preview panel */
.preview-panel { min-width: 0; height: var(--clue-preview-height, clamp(560px, calc(100vh - 132px), 980px)); border-radius: 6px; overflow: hidden; background: var(--ops-surface-lowest); box-shadow: 0 0 8px rgba(10,85,255,0.02), 0 0 24px rgba(10,85,255,0.04), 0 4px 8px rgba(10,85,255,0.06); display: flex; flex-direction: column; }
.preview-panel--image { background: linear-gradient(180deg, rgba(234,241,255,0.92) 0%, rgba(255,255,255,1) 100%); }
.preview-toolbar { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 8px 12px; font-size: 12px; font-weight: 700; background: rgba(10,102,255,0.08); border-bottom: 1px solid rgba(17,28,45,0.08); }
.preview-toolbar span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.preview-toolbar em { font-style: normal; color: var(--ops-text-muted); margin-left: 6px; font-weight: 600; }
.preview-loading { padding: 40px; text-align: center; color: var(--ops-text-muted); font-size: 13px; }
.preview-stage { flex: 1; min-height: 0; background: rgba(234,241,255,0.7); }
.preview-stage--image { display: flex; align-items: center; justify-content: center; padding: 16px; }
.preview-image { max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; border-radius: 4px; background: #fff; box-shadow: 0 0 8px rgba(10,85,255,0.02), 0 0 24px rgba(10,85,255,0.04); }
.preview-iframe { width: 100%; height: 100%; border: none; background: #fff; display: block; }

@media (max-width: 1280px) {
  .stats-bar {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .filter-main {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .clue-stage {
    grid-template-columns: 1fr;
  }

  .clue-detail-shell {
    min-height: 480px;
  }

  .clue-stage.clue-stage--previewing {
    grid-template-columns: 1fr;
  }

  .attachments-workspace.is-previewing {
    grid-template-columns: 1fr;
  }

  .attachments-workspace.is-previewing .att-list {
    max-height: none;
    overflow: visible;
    padding-right: 0;
  }
}

@media (max-width: 768px) {
  .stats-bar {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .filter-main {
    grid-template-columns: 1fr;
  }

  .filter-actions,
  .panel-head,
  .stmt-toolbar,
  .batch-bar {
    flex-direction: column;
    align-items: stretch;
  }

  .panel-head-actions {
    justify-content: stretch;
  }

  .filter-action-group,
  .empty-actions {
    width: 100%;
    justify-content: stretch;
  }

  .filter-chip-row {
    gap: 6px;
  }

  .filter-action-group > *,
  .empty-actions > * {
    flex: 1;
  }

  .fg3,
  .tf-grid,
  .op-grid {
    grid-template-columns: 1fr;
  }

  .detail-highlights {
    grid-template-columns: 1fr;
  }

  .clue-stage.clue-stage--list-collapsed,
  .clue-stage.clue-stage--previewing.clue-stage--list-collapsed {
    grid-template-columns: 1fr;
  }

  .clue-list-collapsed-rail {
    min-height: 56px;
    flex-direction: row;
  }

  .collapsed-rail-text {
    writing-mode: horizontal-tb;
    text-orientation: mixed;
    letter-spacing: 0.05px;
  }

  .preview-iframe {
    height: 60vh;
  }
}

/* ── Pagination ── */
.clue-pagination {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 12px;
  border-top: 1px solid rgba(17, 28, 45, 0.06);
  font-size: 0.8rem;
}

.pag-info {
  color: var(--on-surface-variant, #586579);
  margin-right: 8px;
}

.pag-btn {
  min-width: 28px;
  height: 28px;
  border: 1px solid rgba(17, 28, 45, 0.1);
  border-radius: 4px;
  background: transparent;
  color: var(--on-surface, #172033);
  font-size: 0.8rem;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.pag-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.pag-btn.active {
  background: var(--primary, #0037d0);
  color: #fff;
  border-color: var(--primary, #0037d0);
}

.pag-ellipsis {
  color: var(--on-surface-variant, #586579);
  padding: 0 2px;
}

.pag-size {
  margin-left: 8px;
  height: 28px;
  border: 1px solid rgba(17, 28, 45, 0.1);
  border-radius: 4px;
  background: transparent;
  padding: 0 6px;
  font-size: 0.75rem;
  color: var(--on-surface, #172033);
}

/* ── Sync Toast ── */
.clue-sync-toast {
  position: fixed;
  bottom: 32px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 18px;
  background: var(--surface-container-lowest, #fff);
  color: var(--on-surface, #172033);
  border-radius: 6px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.12);
  font-size: 0.875rem;
  z-index: 2000;
}

.toast-action {
  border: none;
  background: var(--primary, #0037d0);
  color: #fff;
  padding: 4px 12px;
  border-radius: 4px;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}

.toast-close {
  border: none;
  background: transparent;
  color: var(--on-surface-variant, #586579);
  font-size: 0.85rem;
  cursor: pointer;
  padding: 2px 4px;
}

.toast-slide-enter-active,
.toast-slide-leave-active {
  transition: all 0.3s ease;
}

.toast-slide-enter-from {
  opacity: 0;
  transform: translateX(-50%) translateY(20px);
}

.toast-slide-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(20px);
}
</style>
