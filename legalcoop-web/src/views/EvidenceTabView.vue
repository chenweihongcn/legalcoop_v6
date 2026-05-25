<script setup lang="ts">
import { ref, computed, onMounted, watch, reactive } from 'vue'
import { evidenceApi } from '../api/evidence'
import { extractApiError } from '../composables/useApiError'
import { useAuthStore } from '../stores/auth'

const props = defineProps<{ caseId: string }>()
const auth = useAuthStore()
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const userRole = computed<string>(() => (auth as any).user?.roleCode || (auth.permissions?.size ? 'senior_lawyer' : 'senior_lawyer'))

// Permission helpers
const canRegister = computed(() => ['paralegal','assistant_lawyer','senior_lawyer','team_lead'].includes(userRole.value))
const canVerify = computed(() => ['senior_lawyer','team_lead'].includes(userRole.value))
const canSubmitCourt = computed(() => ['senior_lawyer','team_lead'].includes(userRole.value))

// ── Evidence categories (民诉法第66条) ──
const categories = [
  { key: 'written', label: '书证', icon: '📄' },
  { key: 'physical', label: '物证', icon: '📷' },
  { key: 'av', label: '视听资料', icon: '📹' },
  { key: 'digital', label: '电子数据', icon: '💻' },
  { key: 'witness', label: '证人证言', icon: '🗣' },
  { key: 'expert', label: '鉴定意见', icon: '📊' },
  { key: 'inspection', label: '勘验笔录', icon: '🔍' },
  { key: 'other', label: '其他', icon: '📁' },
]

// ── Evidence types (sub-types per category) ──
const evidenceTypes: Record<string, { value: string; label: string; cat: string }[]> = {
  written: [
    { value: 'WRITTEN_CONTRACT', label: '合同/协议', cat: 'written' },
    { value: 'WRITTEN_BANK_RECORD', label: '银行流水/凭证', cat: 'written' },
    { value: 'WRITTEN_PROPERTY_CERT', label: '产权/权属证明', cat: 'written' },
    { value: 'WRITTEN_JUDGMENT', label: '判决书/裁定书', cat: 'written' },
    { value: 'WRITTEN_NOTARIAL', label: '公证文书', cat: 'written' },
    { value: 'WRITTEN_RECEIPT', label: '收据/欠条/借条', cat: 'written' },
    { value: 'WRITTEN_OTHER', label: '其他书证', cat: 'written' },
  ],
  physical: [
    { value: 'PHYSICAL_PHOTO', label: '财产照片', cat: 'physical' },
    { value: 'PHYSICAL_SEAL_RECORD', label: '查封/扣押记录', cat: 'physical' },
    { value: 'PHYSICAL_OTHER', label: '其他物证', cat: 'physical' },
  ],
  av: [
    { value: 'AV_RECORDING', label: '录音录像', cat: 'av' },
    { value: 'AV_SURVEILLANCE', label: '监控视频', cat: 'av' },
  ],
  digital: [
    { value: 'DIGITAL_CHAT', label: '聊天记录', cat: 'digital' },
    { value: 'DIGITAL_EMAIL', label: '电子邮件', cat: 'digital' },
    { value: 'DIGITAL_TRANSFER', label: '电子转账记录', cat: 'digital' },
    { value: 'DIGITAL_WEBPAGE', label: '网页截图', cat: 'digital' },
    { value: 'DIGITAL_OTHER', label: '其他电子数据', cat: 'digital' },
  ],
  witness: [
    { value: 'WITNESS_STATEMENT', label: '证人证言', cat: 'witness' },
    { value: 'PARTY_STATEMENT', label: '当事人陈述', cat: 'witness' },
  ],
  expert: [
    { value: 'EXPERT_APPRAISAL', label: '资产评估报告', cat: 'expert' },
    { value: 'EXPERT_AUDIT', label: '审计报告', cat: 'expert' },
    { value: 'EXPERT_FORENSIC', label: '司法鉴定', cat: 'expert' },
  ],
  inspection: [
    { value: 'INSPECTION_RECORD', label: '勘验/检查笔录', cat: 'inspection' },
  ],
  other: [
    { value: 'OTHER', label: '其他证据', cat: 'other' },
  ],
}
const allTypes = Object.values(evidenceTypes).flat()

const sources = [
  { value: 'PARTY_PROVIDED', label: '当事人提供', color: '#34c759' },
  { value: 'LAWYER_COLLECTED', label: '律师收集', color: '#007aff' },
  { value: 'COURT_OBTAINED', label: '法院调取', color: '#ff3b30' },
  { value: 'THIRD_PARTY', label: '第三方提供', color: '#ff9500' },
  { value: 'PUBLIC_INFO', label: '公开信息', color: '#8e8e93' },
]

const statusMap: Record<string, { label: string; color: string }> = {
  COLLECTED: { label: '已收集', color: '#8e8e93' },
  VERIFIED: { label: '已核实', color: '#007aff' },
  SUBMITTED: { label: '已提交', color: '#ff9500' },
  ADMITTED: { label: '已采纳', color: '#34c759' },
  EXCLUDED: { label: '被排除', color: '#ff3b30' },
  REGISTERED: { label: '已登记', color: '#8e8e93' },
}

// ── State ──
interface EvidenceItem {
  evidenceId: string; title: string; evidenceType: string; category: string;
  source: string; status: string; summary: string | null;
  fileId: string | null; fileName: string | null; fileContentType: string | null; fileSize: number | null;
  subjectId: string | null; clueId: string | null; evidenceNo: string | null;
  sensitivityLevel: string; createdBy: string; createdAt: string;
  verifiedBy: string | null; verifiedAt: string | null;
}

const evidences = ref<EvidenceItem[]>([])
const loading = ref(false)
const error = ref('')
const showCreate = ref(false)
const creating = ref(false)
const selectedEvidence = ref<EvidenceItem | null>(null)
const previewUrl = ref('')
const previewLoading = ref(false)
const uploadFile = ref<File | null>(null)
const expandedCats = reactive(new Set<string>())
const treeTouched = ref(false)
const selectedCategoryKey = ref<string>('all')
const selectedTypeKey = ref<string>('all')
const treeCollapsed = ref(false)
const listKeyword = ref('')
const listStatus = ref('ALL')

const form = ref({
  title: '', evidenceType: 'WRITTEN_CONTRACT', source: 'LAWYER_COLLECTED',
  category: 'written', summary: '', subjectId: '', clueId: '',
  // Bank statement batch fields
  createBatch: false, accountId: '', newAccountName: '', newBankName: '', newAccountSuffix: '', batchDateFrom: '', batchDateTo: ''
})

const statementAccounts = ref<any[]>([])
const statementAccountsLoading = ref(false)
const statementAccountsLoadedCaseId = ref('')
const statementAccountsError = ref('')

function resetStatementAccountsState() {
  statementAccounts.value = []
  statementAccountsLoading.value = false
  statementAccountsLoadedCaseId.value = ''
  statementAccountsError.value = ''
}

function mapStatementAccountsError(error: unknown): string {
  const info = extractApiError(error)
  if (info.status === 500 && /case_statement_accounts/i.test(info.message)) {
    return '当前环境未启用银行流水账户能力，暂无法读取关联银行账户'
  }
  return info.message || '暂无法读取关联银行账户'
}

async function ensureStatementAccounts(force = false) {
  if (statementAccountsLoading.value) return
  if (!force && statementAccountsLoadedCaseId.value === props.caseId && !statementAccountsError.value) return

  statementAccountsLoading.value = true
  statementAccountsError.value = ''
  try {
    const res = await (await import('../api/client')).default.get(`/api/tenant/cases/${props.caseId}/statement-accounts`)
    statementAccounts.value = res.data.data?.items || []
    statementAccountsLoadedCaseId.value = props.caseId
  } catch (e) {
    statementAccounts.value = []
    statementAccountsLoadedCaseId.value = ''
    statementAccountsError.value = mapStatementAccountsError(e)
  } finally {
    statementAccountsLoading.value = false
  }
}

const shouldLoadStatementAccounts = computed(() => {
  return showCreate.value && form.value.evidenceType === 'WRITTEN_BANK_RECORD' && form.value.createBatch
})

// ── Grouped data ──
const filteredEvidences = computed(() => {
  return evidences.value.filter((ev) => {
    if (selectedCategoryKey.value !== 'all' && ev.category !== selectedCategoryKey.value) return false
    if (selectedTypeKey.value !== 'all' && ev.evidenceType !== selectedTypeKey.value) return false
    return true
  })
})

const categoryCountMap = computed(() => {
  const map: Record<string, number> = {}
  for (const cat of categories) map[cat.key] = 0
  for (const ev of evidences.value) {
    const cat = ev.category || 'other'
    map[cat] = (map[cat] || 0) + 1
  }
  return map
})

const sortedCategories = computed(() => {
  return [...categories].sort((left, right) => {
    const leftHas = (categoryCountMap.value[left.key] ?? 0) > 0 ? 1 : 0
    const rightHas = (categoryCountMap.value[right.key] ?? 0) > 0 ? 1 : 0
    return rightHas - leftHas
  })
})

const typeCountMap = computed(() => {
  const map: Record<string, number> = {}
  for (const type of allTypes) map[type.value] = 0
  for (const ev of evidences.value) {
    const type = ev.evidenceType || 'OTHER'
    map[type] = (map[type] || 0) + 1
  }
  return map
})

const groupedEvs = computed(() => {
  const groups: Record<string, EvidenceItem[]> = {}
  for (const cat of categories) groups[cat.key] = []
  for (const ev of filteredEvidences.value) {
    const cat = ev.category || 'other'
    if (!groups[cat]) groups[cat] = []
    groups[cat].push(ev)
  }
  return groups
})

const statusFilterOptions = computed(() => {
  const seen = new Set<string>()
  const options = [{ value: 'ALL', label: '全部状态' }]
  for (const ev of evidences.value) {
    if (!ev.status || seen.has(ev.status)) continue
    seen.add(ev.status)
    options.push({ value: ev.status, label: statusMap[ev.status]?.label || ev.status })
  }
  return options
})

const selectedCategoryLabel = computed(() => {
  if (selectedCategoryKey.value === 'all') return '全部分类'
  return categories.find((c) => c.key === selectedCategoryKey.value)?.label || '全部分类'
})

const selectedTypeLabel = computed(() => {
  if (selectedTypeKey.value === 'all') return '全部类型'
  return allTypes.find((t) => t.value === selectedTypeKey.value)?.label || '全部类型'
})

const displayEvidences = computed(() => {
  const keyword = listKeyword.value.trim().toLowerCase()
  const list = filteredEvidences.value
    .filter((ev) => {
      if (listStatus.value !== 'ALL' && ev.status !== listStatus.value) return false
      if (!keyword) return true
      return [ev.title, ev.summary, ev.fileName, ev.createdBy, ev.evidenceNo]
        .filter((v): v is string => !!v)
        .some((v) => v.toLowerCase().includes(keyword))
    })
    .sort((a, b) => {
      const ta = a.createdAt ? Date.parse(a.createdAt) : 0
      const tb = b.createdAt ? Date.parse(b.createdAt) : 0
      return tb - ta
    })
  return list
})

function applyCategoryFilter(catKey: string) {
  selectedCategoryKey.value = catKey
  selectedTypeKey.value = 'all'
}

function applyTypeFilter(catKey: string, typeKey: string) {
  selectedCategoryKey.value = catKey
  selectedTypeKey.value = typeKey
}

function toggleCategory(catKey: string) {
  treeTouched.value = true
  if (expandedCats.has(catKey)) expandedCats.delete(catKey)
  else expandedCats.add(catKey)
}

function applyDefaultTreeExpandState() {
  if (treeTouched.value) return
  expandedCats.clear()
  for (const cat of categories) {
    if ((categoryCountMap.value[cat.key] ?? 0) > 0) expandedCats.add(cat.key)
  }
}

// ── API calls ──
async function fetchList() {
  loading.value = true; error.value = ''
  try {
    const res = await (await import('../api/client')).default.get(`/api/tenant/cases/${props.caseId}/evidences`)
    evidences.value = res.data.data || []
    applyDefaultTreeExpandState()
  } catch (e: unknown) { const info = extractApiError(e); error.value = info.message }
  finally { loading.value = false }
}

async function handleCreate() {
  creating.value = true; error.value = ''
  try {
    if (form.value.evidenceType === 'WRITTEN_BANK_RECORD' && form.value.createBatch) {
      await ensureStatementAccounts()
      if (statementAccountsError.value) {
        throw new Error(`${statementAccountsError.value}。可取消勾选后先仅登记证据`) 
      }
      if (!form.value.accountId) {
        throw new Error('请选择关联银行账户')
      }
      if (form.value.accountId === 'NEW' && !form.value.newAccountName.trim()) {
        throw new Error('请先填写户名')
      }
    }

    let fileId: string | undefined
    let fileName: string | undefined
    let fileContentType: string | undefined
    let fileSize: number | undefined
    if (uploadFile.value) {
      const presign = await evidenceApi.presignUpload(
        uploadFile.value.name, uploadFile.value.type || 'application/octet-stream',
        uploadFile.value.size, 'EVIDENCE')
      await fetch(presign.uploadUrl, {
        method: 'PUT', body: uploadFile.value,
        headers: { 'Content-Type': uploadFile.value.type || 'application/octet-stream' },
      })
      await evidenceApi.completeUpload(presign.fileId, '', uploadFile.value.size)
      fileId = presign.fileId; fileName = uploadFile.value.name
      fileContentType = uploadFile.value.type; fileSize = uploadFile.value.size
    }
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.post(`/api/tenant/cases/${props.caseId}/evidences`, {
      title: form.value.title, evidenceType: form.value.evidenceType,
      source: form.value.source, category: form.value.category,
      summary: form.value.summary || undefined,
      subjectId: form.value.subjectId || undefined,
      clueId: form.value.clueId || undefined,
      fileId, fileName, fileContentType, fileSize,
    })
    
    // Create Bank Statement Batch if requested
    if (form.value.evidenceType === 'WRITTEN_BANK_RECORD' && form.value.createBatch) {
      let finalAccountId = form.value.accountId
      if (finalAccountId === 'NEW' && form.value.newAccountName) {
        // Create new account first
        const accRes = await apiClient.post(`/api/tenant/cases/${props.caseId}/statement-accounts`, {
          accountName: form.value.newAccountName,
          bankName: form.value.newBankName,
          accountNoSuffix: form.value.newAccountSuffix,
          source: form.value.source === 'PARTY_PROVIDED' ? 'APPLICANT_PROVIDED' : 'OTHER'
        })
        finalAccountId = accRes.data?.data?.id
        await ensureStatementAccounts(true)
      }
      
      if (finalAccountId && finalAccountId !== 'NEW') {
        const evId = res.data?.data?.evidenceId || res.data?.data?.id
        await apiClient.post(`/api/tenant/cases/${props.caseId}/statement-batches`, {
          accountId: finalAccountId,
          batchName: form.value.title,
          dateFrom: form.value.batchDateFrom || null,
          dateTo: form.value.batchDateTo || null,
          sourceType: form.value.source,
          sourceFileId: fileId || evId,
        })
      }
    }

    showCreate.value = false
    form.value = { 
      title: '', evidenceType: 'WRITTEN_CONTRACT', source: 'LAWYER_COLLECTED', category: 'written', summary: '', subjectId: '', clueId: '',
      createBatch: false, accountId: '', newAccountName: '', newBankName: '', newAccountSuffix: '', batchDateFrom: '', batchDateTo: ''
    }
    uploadFile.value = null
    await fetchList()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '创建失败' }
  finally { creating.value = false }
}

function selectEvidence(ev: EvidenceItem) {
  selectedEvidence.value = ev
  previewUrl.value = ''
  if (ev.fileId) {
    previewLoading.value = true
    evidenceApi.presignDownload(ev.fileId)
      .then(r => { previewUrl.value = r.downloadUrl })
      .catch(() => {})
      .finally(() => { previewLoading.value = false })
  }
}

async function updateStatus(status: string) {
  if (!selectedEvidence.value) return
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.patch(`/api/tenant/cases/${props.caseId}/evidences/${selectedEvidence.value.evidenceId}/status`, { status })
    await fetchList()
    if (selectedEvidence.value) {
      selectedEvidence.value = evidences.value.find(e => e.evidenceId === selectedEvidence.value?.evidenceId) || null
    }
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '更新失败' }
}

function downloadFile() {
  if (previewUrl.value) window.open(previewUrl.value, '_blank')
}

function onFileChange(e: Event) {
  const t = e.target as HTMLInputElement
  if (t.files?.length) uploadFile.value = t.files[0] as File
}

function onCategoryChange() {
  const types = evidenceTypes[form.value.category]
  if (types?.length && types[0]) form.value.evidenceType = types[0].value
}

function getTypeLabel(code: string) {
  return allTypes.find(t => t.value === code)?.label ?? code
}
function getSourceInfo(code: string) {
  return sources.find(s => s.value === code) || { value: 'UNKNOWN', label: '未知来源', color: '#8e8e93' }
}

function isPreviewable(ev: EvidenceItem | null): 'pdf' | 'image' | 'none' {
  if (!ev?.fileId) return 'none'
  const ct = (ev.fileContentType || '').toLowerCase()
  const fn = (ev.fileName || '').toLowerCase()
  if (ct.includes('pdf') || fn.endsWith('.pdf')) return 'pdf'
  if (ct.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp|bmp)$/.test(fn)) return 'image'
  return 'none'
}

// Next status transitions based on current status + role
function getNextStatuses(ev: EvidenceItem): { status: string; label: string }[] {
  const s = ev.status
  const actions: { status: string; label: string }[] = []
  if ((s === 'COLLECTED' || s === 'REGISTERED') && canVerify.value) {
    actions.push({ status: 'VERIFIED', label: '✓ 核实通过' })
  }
  if (s === 'VERIFIED' && canSubmitCourt.value) {
    actions.push({ status: 'SUBMITTED', label: '→ 提交法院' })
  }
  if (s === 'SUBMITTED' && canVerify.value) {
    actions.push({ status: 'ADMITTED', label: '✓ 已采纳' })
    actions.push({ status: 'EXCLUDED', label: '✕ 被排除' })
  }
  return actions
}

watch(() => props.caseId, () => {
  treeTouched.value = false
  fetchList()
  resetStatementAccountsState()
})

watch(shouldLoadStatementAccounts, (shouldLoad) => {
  if (shouldLoad) {
    void ensureStatementAccounts()
  }
})

watch(() => form.value.evidenceType, (nextType) => {
  if (nextType === 'WRITTEN_BANK_RECORD') return
  form.value.createBatch = false
  form.value.accountId = ''
  statementAccountsError.value = ''
})

watch(filteredEvidences, (nextList) => {
  if (!selectedEvidence.value) return
  if (nextList.some((e) => e.evidenceId === selectedEvidence.value?.evidenceId)) return
  selectedEvidence.value = null
  previewUrl.value = ''
})

onMounted(() => {
  fetchList()
})
</script>

<template>
  <div class="ev-center">
    <!-- Header -->
    <div class="ev-header">
      <div class="ev-header-copy">
        <h3>证据中心</h3>
        <p>按证据法定分类沉淀材料，保持目录、列表与详情分离。</p>
      </div>
      <div class="header-actions">
        <button class="btn-ghost" @click="treeCollapsed = !treeCollapsed">
          {{ treeCollapsed ? '展开目录' : '收起目录' }}
        </button>
        <button v-if="canRegister" class="btn-primary" @click="showCreate = !showCreate">
          {{ showCreate ? '取消登记' : '登记证据' }}
        </button>
      </div>
    </div>

    <!-- Error -->
    <div v-if="error" class="error-banner">{{ error }}</div>

    <!-- Create Form -->
    <div v-if="showCreate" class="create-panel">
      <div class="create-grid">
        <div class="form-group">
          <label>证据标题 <span class="required">*</span></label>
          <input v-model="form.title" placeholder="描述证据内容" />
        </div>
        <div class="form-group">
          <label>证据来源</label>
          <div class="source-radio">
            <label v-for="s in sources" :key="s.value" class="radio-item"
                   :class="{ active: form.source === s.value }">
              <input type="radio" v-model="form.source" :value="s.value" />
              <span class="radio-dot" :style="{ borderColor: s.color }"></span>
              <span :style="{ color: s.color }">{{ s.label }}</span>
            </label>
          </div>
        </div>
        <div class="form-group">
          <label>证据大类</label>
          <select v-model="form.category" @change="onCategoryChange">
            <option v-for="c in categories" :key="c.key" :value="c.key">{{ c.icon }} {{ c.label }}</option>
          </select>
        </div>
        <div class="form-group">
          <label>具体类型</label>
          <select v-model="form.evidenceType">
            <option v-for="t in (evidenceTypes[form.category] || [])" :key="t.value" :value="t.value">{{ t.label }}</option>
          </select>
        </div>
        <div class="form-group">
          <label>附件</label>
          <div class="file-upload">
            <input type="file" id="ev-file-input" @change="onFileChange" accept=".pdf,.doc,.docx,.jpg,.png,.jpeg,.mp4,.mp3,.xls,.xlsx,.csv" />
            <label for="ev-file-input" class="file-label" :class="{ 'has-file': !!uploadFile }">
              {{ uploadFile ? uploadFile.name : '选择文件（支持 PDF / 图片 / Excel 等）' }}
            </label>
          </div>
        </div>

        <!-- Bank Statement Batch extra fields -->
        <div v-if="form.evidenceType === 'WRITTEN_BANK_RECORD'" class="form-group full-width batch-section">
          <label class="cb-label">
            <input type="checkbox" v-model="form.createBatch" />
            为此证据同步创建“银行流水批次”（用于结构化调查）
          </label>
          <div v-if="form.createBatch" class="batch-fields">
            <div v-if="statementAccountsLoading" class="batch-state-tip">正在加载关联银行账户...</div>
            <div v-else-if="statementAccountsError" class="batch-state-tip batch-state-tip--warning">
              {{ statementAccountsError }}。当前仍可取消勾选后先登记证据。
            </div>
            <template v-else>
              <div class="form-group">
                <label>关联银行账户 <span class="required">*</span></label>
                <select v-model="form.accountId">
                  <option value="">-- 请选择账户 --</option>
                  <option v-for="a in statementAccounts" :key="a.id" :value="a.id">
                    {{ a.accountName }} ({{ a.bankName || '未知行' }} {{ a.accountNoSuffix ? '*'+a.accountNoSuffix : '' }})
                  </option>
                  <option value="NEW">+ 新增账户记录</option>
                </select>
              </div>
              
              <template v-if="form.accountId === 'NEW'">
                <div class="form-group"><label>户名 <span class="required">*</span></label><input v-model="form.newAccountName" placeholder="如：张三" /></div>
                <div class="form-group"><label>开户行</label><input v-model="form.newBankName" placeholder="如：招商银行高新支行" /></div>
                <div class="form-group"><label>账号尾号</label><input v-model="form.newAccountSuffix" placeholder="如：8888 (后4位)" /></div>
              </template>

              <div class="form-group"><label>流水起始日期</label><input type="date" v-model="form.batchDateFrom" /></div>
              <div class="form-group"><label>流水截止日期</label><input type="date" v-model="form.batchDateTo" /></div>
            </template>
          </div>
        </div>
        <div class="form-group full-width">
          <label>摘要</label>
          <textarea v-model="form.summary" rows="2" placeholder="简要描述证据内容及证明目的"></textarea>
        </div>
      </div>
      <div class="create-actions">
        <button class="btn-primary" :disabled="creating || !form.title" @click="handleCreate">
          {{ creating ? '提交中...' : '提交登记' }}
        </button>
        <button class="btn-ghost" @click="showCreate = false">取消</button>
      </div>
    </div>

    <!-- Loading -->
    <div v-if="loading" class="loading-state">加载中...</div>

    <!-- Split Layout -->
    <div v-else class="ev-split" :class="{ 'tree-collapsed': treeCollapsed }">
      <!-- LEFT: Tree -->
      <div class="ev-tree">
        <div class="tree-filter-head" :class="{ active: selectedCategoryKey === 'all' }" @click="applyCategoryFilter('all')">
          <span class="tree-label">全部分类</span>
          <span class="tree-count">{{ evidences.length }}</span>
        </div>
        <div v-for="cat in sortedCategories" :key="cat.key" class="tree-group">
          <div class="tree-group-header" @click="toggleCategory(cat.key)"
               :class="{ empty: !(categoryCountMap[cat.key] ?? 0), active: selectedCategoryKey === cat.key && selectedTypeKey === 'all' }">
            <span class="tree-arrow">{{ expandedCats.has(cat.key) ? '▼' : '▶' }}</span>
            <span class="tree-icon">{{ cat.icon }}</span>
            <span class="tree-label" @click.stop="applyCategoryFilter(cat.key)">{{ cat.label }}</span>
            <span class="tree-count">{{ categoryCountMap[cat.key] ?? 0 }}</span>
          </div>
          <div v-if="expandedCats.has(cat.key)" class="tree-subtypes">
            <div
              v-for="tp in (evidenceTypes[cat.key] || [])"
              :key="tp.value"
              class="tree-subtype-item"
              :class="{ active: selectedTypeKey === tp.value }"
              @click="applyTypeFilter(cat.key, tp.value)"
            >
              <span class="tree-subtype-label">{{ tp.label }}</span>
              <span class="tree-subtype-count">{{ typeCountMap[tp.value] ?? 0 }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- MIDDLE: List -->
      <div class="ev-list-pane">
        <div class="list-toolbar">
          <div class="list-path">{{ selectedCategoryLabel }} / {{ selectedTypeLabel }}</div>
          <div class="list-summary">当前结果 {{ displayEvidences.length }} 条（总计 {{ evidences.length }} 条）</div>
        </div>
        <div class="list-filters">
          <input v-model.trim="listKeyword" type="text" placeholder="检索标题、摘要、附件名、登记人" />
          <select v-model="listStatus">
            <option v-for="op in statusFilterOptions" :key="op.value" :value="op.value">{{ op.label }}</option>
          </select>
        </div>
        <div class="list-body">
          <div v-if="!displayEvidences.length" class="tree-empty">当前筛选下暂无证据</div>
          <div v-else class="list-table-head">
            <span>证据标题</span>
            <span>类型</span>
            <span>登记人</span>
            <span>登记时间</span>
            <span>状态</span>
          </div>
          <div
            v-for="ev in displayEvidences"
            :key="ev.evidenceId"
            class="list-row"
            :class="{ active: selectedEvidence?.evidenceId === ev.evidenceId }"
            @click="selectEvidence(ev)"
          >
            <span class="cell-title" :title="ev.title">{{ ev.title }}</span>
            <span class="cell-type">{{ getTypeLabel(ev.evidenceType) }}</span>
            <span class="cell-creator">{{ ev.createdBy }}</span>
            <span class="cell-date">{{ ev.createdAt?.substring(0, 10) || '-' }}</span>
            <span class="cell-status" :style="{ color: statusMap[ev.status]?.color }">{{ statusMap[ev.status]?.label || ev.status }}</span>
          </div>
        </div>
      </div>

      <!-- RIGHT: Preview -->
      <div class="ev-preview">
        <template v-if="selectedEvidence">
          <div class="preview-info">
            <div class="preview-title-row">
              <h4>{{ selectedEvidence.title }}</h4>
              <span class="source-tag" :style="{ background: getSourceInfo(selectedEvidence?.source ?? '').color }">
                {{ getSourceInfo(selectedEvidence?.source ?? '').label }}
              </span>
              <span class="status-badge" :style="{ color: statusMap[selectedEvidence?.status ?? '']?.color }">
                {{ statusMap[selectedEvidence?.status ?? '']?.label }}
              </span>
            </div>
            <div class="preview-meta">
              <span>📂 {{ getTypeLabel(selectedEvidence.evidenceType) }}</span>
              <span>👤 {{ selectedEvidence.createdBy }}</span>
              <span>📅 {{ selectedEvidence.createdAt?.substring(0, 10) }}</span>
              <span v-if="selectedEvidence.evidenceNo">📋 {{ selectedEvidence.evidenceNo }}</span>
            </div>
            <div v-if="selectedEvidence.verifiedBy" class="preview-meta verified-info">
              <span>✅ 核实人: {{ selectedEvidence.verifiedBy }}</span>
              <span v-if="selectedEvidence.verifiedAt">📅 {{ selectedEvidence.verifiedAt?.substring(0, 10) }}</span>
            </div>
            <div v-if="selectedEvidence.summary" class="preview-summary">{{ selectedEvidence.summary }}</div>
            <div class="preview-actions">
              <button v-if="selectedEvidence.fileId" class="btn-action" @click="downloadFile">📥 下载</button>
              <button v-for="act in getNextStatuses(selectedEvidence)" :key="act.status"
                      class="btn-action status-btn" @click="updateStatus(act.status)">
                {{ act.label }}
              </button>
              <button class="btn-action ai-btn" disabled title="AI证据分析功能开发中">🤖 AI分析</button>
            </div>
          </div>
          <!-- Preview content -->
          <div class="preview-content">
            <template v-if="previewLoading">
              <div class="preview-loading">加载预览...</div>
            </template>
            <template v-else-if="previewUrl && isPreviewable(selectedEvidence) === 'pdf'">
              <iframe :src="previewUrl" class="preview-iframe"></iframe>
            </template>
            <template v-else-if="previewUrl && isPreviewable(selectedEvidence) === 'image'">
              <div class="preview-image-wrap">
                <img :src="previewUrl" :alt="selectedEvidence.title" />
              </div>
            </template>
            <template v-else-if="selectedEvidence.fileId">
              <div class="preview-unsupported">
                <div class="file-icon">📎</div>
                <p>{{ selectedEvidence.fileName || '文件' }}</p>
                <p class="hint">该格式不支持在线预览，请下载查看</p>
              </div>
            </template>
            <template v-else>
              <div class="preview-no-file">
                <div class="no-file-icon">📋</div>
                <p>未附加文件</p>
                <p class="hint">本条证据没有附件文件</p>
              </div>
            </template>
          </div>
        </template>
        <template v-else>
          <div class="preview-empty">
            <div class="empty-icon">📋</div>
            <p>选择左侧证据查看详情</p>
            <p class="hint">支持在线预览 PDF 和图片</p>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.ev-center {
  --ev-surface: var(--color-bg, #f9f9ff);
  --ev-rail: var(--color-surface-container-low, #f0f3ff);
  --ev-card: var(--color-surface-container-lowest, #ffffff);
  --ev-active: var(--color-surface-container-high, #dfe8ff);
  --ev-text: var(--color-text, #111c2d);
  --ev-muted: var(--color-text-secondary, #586579);
  --ev-primary: #0037d0;
  --ev-primary-strong: #1b4dff;
  --ev-ghost: rgba(196, 197, 217, 0.28);
  --ev-danger: #c51d13;
  --ev-shadow-elevated: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
  display: flex;
  flex-direction: column;
  height: calc(100vh - 230px);
  overflow: hidden;
  color: var(--ev-text);
  background: var(--ev-surface);
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.ev-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 14px;
  margin-bottom: 12px;
}

.ev-header-copy h3 {
  margin: 0;
  font-size: 18px;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-weight: 800;
  letter-spacing: 0.1px;
}

.ev-header-copy p {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--ev-muted);
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.btn-primary,
.btn-ghost,
.btn-action {
  min-height: 34px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.18s ease, color 0.18s ease, opacity 0.18s ease;
}

.btn-primary {
  border: none;
  color: #fff;
  padding: 8px 14px;
  background: linear-gradient(135deg, var(--ev-primary), var(--ev-primary-strong));
}

.btn-primary:hover {
  opacity: 0.94;
}

.btn-primary:disabled,
.btn-ghost:disabled,
.btn-action:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.btn-ghost,
.btn-action {
  border: 1px solid var(--ev-ghost);
  background: var(--ev-card);
  color: var(--ev-text);
  padding: 0 12px;
}

.btn-ghost:hover,
.btn-action:hover {
  background: var(--ev-active);
}

.btn-action.status-btn {
  color: var(--ev-primary);
  border-color: rgba(0, 55, 208, 0.22);
}

.btn-action.ai-btn {
  border-style: dashed;
}

.error-banner {
  padding: 10px 12px;
  margin-bottom: 12px;
  border-radius: 4px;
  background: rgba(197, 29, 19, 0.08);
  color: var(--ev-danger);
  font-size: 13px;
}

.loading-state {
  text-align: center;
  padding: 60px;
  color: var(--ev-muted);
}

.create-panel {
  background: var(--ev-card);
  border-radius: 6px;
  box-shadow: var(--ev-shadow-elevated);
  padding: 18px;
  margin-bottom: 14px;
}

.create-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.form-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-group.full-width {
  grid-column: 1 / -1;
}

.form-group label {
  font-size: 12px;
  font-weight: 700;
  color: var(--ev-muted);
}

.required {
  color: var(--ev-danger);
}

.form-group input,
.form-group select,
.form-group textarea,
.list-filters input,
.list-filters select {
  width: 100%;
  min-height: 34px;
  box-sizing: border-box;
  padding: 8px 10px;
  border: 1px solid var(--ev-ghost);
  border-radius: 4px;
  background: var(--ev-card);
  color: var(--ev-text);
  font-size: 12px;
}

.form-group textarea {
  min-height: 68px;
  resize: vertical;
}

.source-radio {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.radio-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border: 1px solid var(--ev-ghost);
  border-radius: 4px;
  background: var(--ev-card);
  cursor: pointer;
  font-size: 12px;
}

.radio-item.active {
  background: var(--ev-active);
}

.radio-item input[type='radio'] {
  display: none;
}

.radio-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  border: 2px solid;
  display: inline-block;
}

.radio-item.active .radio-dot {
  background: currentColor;
}

.file-upload {
  position: relative;
}

.file-upload input[type='file'] {
  position: absolute;
  inset: 0;
  opacity: 0;
  cursor: pointer;
}

.file-label {
  display: block;
  min-height: 34px;
  padding: 8px 10px;
  border: 1px dashed rgba(196, 197, 217, 0.45);
  border-radius: 4px;
  text-align: center;
  font-size: 12px;
  color: var(--ev-muted);
  background: color-mix(in srgb, var(--ev-card) 88%, var(--ev-rail));
}

.file-label.has-file {
  border-style: solid;
  color: var(--ev-primary);
  border-color: rgba(0, 55, 208, 0.22);
  background: rgba(0, 55, 208, 0.06);
}

.create-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 14px;
}

.batch-section {
  background: var(--ev-rail);
  border-radius: 4px;
  padding: 10px;
}

.cb-label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--ev-text);
  margin-bottom: 0;
}

.cb-label input {
  margin: 0;
  width: 15px;
  height: 15px;
  accent-color: var(--ev-primary);
}

.batch-fields {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 10px;
  margin-top: 10px;
  padding-top: 10px;
}

.batch-state-tip {
  grid-column: 1 / -1;
  padding: 10px 12px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--ev-card) 84%, var(--ev-rail));
  color: var(--ev-muted);
  font-size: 12px;
  line-height: 1.6;
}

.batch-state-tip--warning {
  background: rgba(197, 29, 19, 0.08);
  color: var(--ev-danger);
}

.ev-split {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  gap: 12px;
}

.ev-split.tree-collapsed .ev-tree {
  width: 0;
  min-width: 0;
  opacity: 0;
  overflow: hidden;
}

.ev-tree {
  width: 272px;
  min-width: 250px;
  background: var(--ev-rail);
  overflow-y: auto;
  padding: 10px 0;
}

.tree-filter-head,
.tree-group-header {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 34px;
  padding: 6px 14px;
  cursor: pointer;
  user-select: none;
}

.tree-filter-head {
  font-size: 13px;
  font-weight: 700;
}

.tree-filter-head.active,
.tree-group-header.active {
  background: var(--ev-active);
}

.tree-group-header.empty {
  opacity: 0.5;
}

.tree-arrow {
  width: 12px;
  font-size: 9px;
  text-align: center;
  color: var(--ev-muted);
}

.tree-icon {
  font-size: 13px;
}

.tree-label {
  flex: 1;
  font-size: 13px;
  font-weight: 700;
}

.tree-count {
  min-width: 20px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(0, 55, 208, 0.14);
  color: var(--ev-primary);
  font-size: 10px;
  font-weight: 700;
  text-align: center;
}

.tree-subtypes {
  padding: 2px 0 8px 30px;
}

.tree-subtype-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 30px;
  padding: 4px 10px 4px 8px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  color: var(--ev-muted);
}

.tree-subtype-item:hover,
.tree-group-header:hover,
.tree-filter-head:hover {
  background: rgba(255, 255, 255, 0.4);
}

.tree-subtype-item.active {
  color: var(--ev-primary);
  background: var(--ev-active);
}

.tree-subtype-count {
  font-size: 11px;
  min-width: 18px;
  text-align: right;
}

.tree-empty {
  text-align: center;
  padding: 40px 18px;
  color: var(--ev-muted);
  font-size: 12px;
}

.ev-list-pane {
  width: 360px;
  min-width: 320px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--ev-card);
}

.list-toolbar {
  padding: 12px 12px 8px;
  background: var(--ev-rail);
}

.list-path {
  font-size: 12px;
  font-weight: 700;
  color: var(--ev-text);
}

.list-summary {
  margin-top: 4px;
  font-size: 12px;
  color: var(--ev-muted);
}

.list-filters {
  display: grid;
  grid-template-columns: 1fr 110px;
  gap: 8px;
  padding: 8px 12px;
}

.list-body {
  flex: 1;
  overflow-y: auto;
  padding: 6px 10px 10px;
}

.list-table-head,
.list-row {
  display: grid;
  grid-template-columns: 2fr 1.2fr 1fr 1fr 0.8fr;
  gap: 8px;
  align-items: center;
}

.list-table-head {
  padding: 8px 10px;
  font-size: 11px;
  font-weight: 700;
  color: var(--ev-muted);
}

.list-row {
  min-height: 36px;
  margin-bottom: 4px;
  padding: 8px 10px;
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
}

.list-row:hover {
  background: var(--ev-rail);
}

.list-row.active {
  background: var(--ev-active);
}

.cell-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--ev-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cell-type,
.cell-creator,
.cell-date {
  font-size: 12px;
  color: var(--ev-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cell-status {
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}

.ev-preview {
  flex: 1;
  min-width: 0;
  background: var(--ev-card);
  display: flex;
  flex-direction: column;
}

.preview-info {
  padding: 12px 14px;
  background: var(--ev-surface);
  flex-shrink: 0;
}

.preview-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.preview-title-row h4 {
  margin: 0;
  font-size: 16px;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-weight: 800;
  letter-spacing: 0.08px;
  flex: 1;
  min-width: 0;
}

.source-tag {
  display: inline-flex;
  align-items: center;
  min-height: 22px;
  padding: 0 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
}

.status-badge {
  font-size: 11px;
  font-weight: 700;
}

.preview-meta {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 12px;
  color: var(--ev-muted);
}

.verified-info {
  color: #0f766e;
}

.preview-summary {
  margin-top: 8px;
  padding: 8px 10px;
  background: var(--ev-card);
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ev-muted);
}

.preview-actions {
  display: flex;
  gap: 6px;
  margin-top: 10px;
  flex-wrap: wrap;
}

.preview-content {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  align-items: stretch;
  justify-content: center;
}

.preview-iframe {
  width: 100%;
  height: 100%;
  border: none;
  display: block;
}

.preview-image-wrap {
  width: 100%;
  padding: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: auto;
}

.preview-image-wrap img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 4px;
  box-shadow: var(--ev-shadow-elevated);
}

.preview-unsupported,
.preview-no-file,
.preview-empty,
.preview-loading {
  width: 100%;
  text-align: center;
  color: var(--ev-muted);
  padding: 40px 20px;
  align-self: center;
}

.file-icon,
.no-file-icon,
.empty-icon {
  font-size: 34px;
  margin-bottom: 6px;
}

.hint {
  margin-top: 4px;
  font-size: 12px;
  color: var(--ev-muted);
}

@media (max-width: 1320px) {
  .ev-list-pane {
    width: 320px;
    min-width: 286px;
  }
}

@media (max-width: 1080px) {
  .ev-center {
    height: auto;
    min-height: calc(100vh - 230px);
  }

  .create-grid,
  .batch-fields {
    grid-template-columns: 1fr;
  }

  .ev-split {
    flex-direction: column;
  }

  .ev-tree,
  .ev-list-pane,
  .ev-preview {
    width: 100%;
    min-width: 0;
  }

  .ev-tree {
    max-height: 34vh;
  }

  .ev-list-pane {
    max-height: 42vh;
  }

  .ev-preview {
    min-height: 38vh;
  }
}
</style>
