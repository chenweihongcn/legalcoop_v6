<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { documentApi, type DocumentListItem, type DocumentVersionItem } from '../api/documents'
import { extractApiError } from '../composables/useApiError'

const props = defineProps<{ caseId: string }>()

const documents = ref<DocumentListItem[]>([])
const loading = ref(false)
const error = ref('')
const selectedDoc = ref<DocumentListItem | null>(null)
const showCreate = ref(false)
const creating = ref(false)
const uploadFile = ref<File | null>(null)
const previewUrl = ref('')
const previewLoading = ref(false)
const previewError = ref('')
const imagePreviewFailed = ref(false)
const editMode = ref(false)
const savingEdit = ref(false)
const deletingDoc = ref(false)
const showVersionHistory = ref(false)
const versions = ref<DocumentVersionItem[]>([])
const versionLoading = ref(false)
const editForm = ref({ title: '', category: 'other', summary: '' })
const selectedVersion = ref<number | null>(null)
const searchQuery = ref('')
const statusFilter = ref<'ALL' | 'DRAFT' | 'REVIEWING' | 'FINALIZED' | 'FILED'>('ALL')
const sortMode = ref<'updated_desc' | 'updated_asc' | 'title_asc'>('updated_desc')
const compactMode = ref(true)
const sidebarCollapsed = ref(false)
const selectedTreeCategoryKey = ref<'ALL' | string>('ALL')
const selectedTreeSubtypeKey = ref<'ALL' | string>('ALL')
const DOC_CENTER_SIDEBAR_COLLAPSED_KEY = 'legalcoop.docCenter.sidebarCollapsed'

// ─── Document types (expanded for enforcement) ───
const documentTypes = [
  { value: 'EXEC_APPLICATION', label: '强制执行申请书', cat: 'applications' },
  { value: 'PRESERVATION_APP', label: '财产保全申请书', cat: 'applications' },
  { value: 'ADD_RESPONDENT_APP', label: '追加被执行人申请', cat: 'applications' },
  { value: 'OBJECTION_APP', label: '执行异议申请', cat: 'applications' },
  { value: 'RESUME_EXEC_APP', label: '恢复执行申请', cat: 'applications' },
  { value: 'COURT_ORDER', label: '裁定书', cat: 'court_docs' },
  { value: 'COURT_RULING', label: '判决书', cat: 'court_docs' },
  { value: 'ACCEPTANCE_NOTICE', label: '受理通知书', cat: 'court_docs' },
  { value: 'ENFORCEMENT_NOTICE', label: '执行通知书', cat: 'court_docs' },
  { value: 'INVESTIGATION_REPORT', label: '财产调查报告', cat: 'investigation' },
  { value: 'FIELD_RECORD', label: '现场调查笔录', cat: 'investigation' },
  { value: 'SETTLEMENT_AGREE', label: '执行和解协议', cat: 'agreements' },
  { value: 'PAYMENT_PLAN', label: '分期还款协议', cat: 'agreements' },
  { value: 'LAWYER_LETTER', label: '律师函', cat: 'correspondence' },
  { value: 'NOTICE_LETTER', label: '通知书/催告书', cat: 'correspondence' },
  { value: 'INTERNAL_MEMO', label: '内部工作底稿', cat: 'internal' },
  { value: 'OTHER', label: '其他文书', cat: 'other' },
]

const categories = [
  { key: 'applications', label: '申请文书' },
  { key: 'court_docs', label: '法院文书' },
  { key: 'investigation', label: '调查材料' },
  { key: 'agreements', label: '协议/和解' },
  { key: 'correspondence', label: '函件/通知' },
  { key: 'internal', label: '内部工作底稿' },
  { key: 'other', label: '其他' },
]

const sources = [
  { value: 'SELF_DRAFTED', label: '我方起草', color: '#0a55ff', background: 'rgba(10, 85, 255, 0.12)' },
  { value: 'COURT_RECEIVED', label: '法院送达', color: '#c51d13', background: 'rgba(197, 29, 19, 0.12)' },
  { value: 'PARTY_PROVIDED', label: '当事人提供', color: '#0f766e', background: 'rgba(15, 118, 110, 0.12)' },
]

const statusMap: Record<string, { label: string; color: string; background: string }> = {
  DRAFT: { label: '草稿', color: '#ffffff', background: '#6b7280' },
  REVIEWING: { label: '审核中', color: '#ffffff', background: '#ff9500' },
  FINALIZED: { label: '已定稿', color: '#ffffff', background: '#34c759' },
  FILED: { label: '已归卷', color: '#ffffff', background: '#007aff' },
}

const statusFilterOptions = [
  { value: 'ALL', label: '全部状态' },
  { value: 'DRAFT', label: '草稿' },
  { value: 'REVIEWING', label: '审核中' },
  { value: 'FINALIZED', label: '已定稿' },
  { value: 'FILED', label: '已归卷' },
] as const

const sortOptions = [
  { value: 'updated_desc', label: '最近更新' },
  { value: 'updated_asc', label: '最早更新' },
  { value: 'title_asc', label: '标题排序' },
] as const

const statusTransitions: Record<string, string[]> = {
  DRAFT: ['FINALIZED'],
  REVIEWING: ['DRAFT', 'FINALIZED'],
  FINALIZED: ['FILED'],
  FILED: [],
}

// ─── Create form ───
const form = ref({
  title: '', documentType: 'EXEC_APPLICATION', source: 'SELF_DRAFTED',
  category: 'applications', summary: '',
})

// ─── Tree state ───
const expandedCats = ref<Set<string>>(new Set())
const treeTouched = ref(false)

function toggleCat(catKey: string) {
  treeTouched.value = true
  if (expandedCats.value.has(catKey)) expandedCats.value.delete(catKey)
  else expandedCats.value.add(catKey)
}

function selectTreeCategory(catKey: string) {
  if (selectedTreeCategoryKey.value === catKey && selectedTreeSubtypeKey.value === 'ALL') {
    toggleCat(catKey)
    return
  }
  selectedTreeCategoryKey.value = catKey
  selectedTreeSubtypeKey.value = 'ALL'
  if (!expandedCats.value.has(catKey)) expandedCats.value.add(catKey)
}

function selectTreeSubtype(catKey: string, subtypeKey: string) {
  selectedTreeCategoryKey.value = catKey
  selectedTreeSubtypeKey.value = subtypeKey
  if (!expandedCats.value.has(catKey)) expandedCats.value.add(catKey)
}

function resetCreateForm() {
  form.value = {
    title: '',
    documentType: 'EXEC_APPLICATION',
    source: 'SELF_DRAFTED',
    category: 'applications',
    summary: '',
  }
  uploadFile.value = null
}

function closeCreateModal() {
  showCreate.value = false
  resetCreateForm()
}

function toggleCreateModal() {
  if (showCreate.value) {
    closeCreateModal()
    return
  }
  showCreate.value = true
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && showCreate.value) {
    closeCreateModal()
  }
}

function onTreeItemKeydown(event: KeyboardEvent, doc: DocumentListItem) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  selectDoc(doc)
}

function onTreeGroupKeydown(event: KeyboardEvent, catKey: string) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  selectTreeCategory(catKey)
}

function selectAllCategories() {
  selectedTreeCategoryKey.value = 'ALL'
  selectedTreeSubtypeKey.value = 'ALL'
}

function onAllCategoriesKeydown(event: KeyboardEvent) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  selectAllCategories()
}

function onTreeSubtypeKeydown(event: KeyboardEvent, catKey: string, subtypeKey: string) {
  if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  selectTreeSubtype(catKey, subtypeKey)
}

function clearSelectedState() {
  selectedDoc.value = null
  selectedVersion.value = null
  previewError.value = ''
  showVersionHistory.value = false
  versions.value = []
  if (previewUrl.value.startsWith('blob:')) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
}

// ─── Grouped documents ───
const filteredDocuments = computed(() => {
  const keyword = searchQuery.value.trim().toLowerCase()
  const searched = documents.value.filter((doc) => {
    if (statusFilter.value !== 'ALL' && doc.status !== statusFilter.value) return false
    if (!keyword) return true
    return [doc.title, doc.fileName, doc.summary, doc.createdBy]
    .filter((value): value is string => !!value)
    .some((value) => value.toLowerCase().includes(keyword))
  })
  return [...searched].sort((left, right) => {
    if (sortMode.value === 'title_asc') {
      return left.title.localeCompare(right.title, 'zh-CN')
    }
    const leftTime = left.updatedAt ? Date.parse(left.updatedAt) : 0
    const rightTime = right.updatedAt ? Date.parse(right.updatedAt) : 0
    return sortMode.value === 'updated_asc' ? leftTime - rightTime : rightTime - leftTime
  })
})

const groupedDocs = computed(() => {
  const map: Record<string, DocumentListItem[]> = {}
  for (const cat of categories) map[cat.key] = []
  for (const doc of filteredDocuments.value) {
    const cat = doc.category || 'other'
    if (!map[cat]) map[cat] = []
    map[cat].push(doc)
  }
  return map
})

const categoryTypeMap = computed(() => {
  const map: Record<string, { value: string; label: string }[]> = {}
  for (const cat of categories) map[cat.key] = []
  for (const type of documentTypes) {
    const bucket = map[type.cat] ?? (map[type.cat] = [])
    bucket.push({ value: type.value, label: type.label })
  }
  return map
})

const groupedDocsBySubtype = computed(() => {
  const map: Record<string, Record<string, DocumentListItem[]>> = {}
  for (const cat of categories) map[cat.key] = {}
  for (const type of documentTypes) {
    const categoryBucket = map[type.cat] ?? (map[type.cat] = {})
    categoryBucket[type.value] = []
  }
  for (const doc of filteredDocuments.value) {
    const catKey = doc.category || 'other'
    const categoryBucket = map[catKey] ?? (map[catKey] = {})
    const subtypeBucket = categoryBucket[doc.documentType] ?? (categoryBucket[doc.documentType] = [])
    subtypeBucket.push(doc)
  }
  return map
})

const scopedDocuments = computed(() => {
  if (selectedTreeCategoryKey.value === 'ALL') return filteredDocuments.value
  const inCategory = filteredDocuments.value.filter((doc) => (doc.category || 'other') === selectedTreeCategoryKey.value)
  if (selectedTreeSubtypeKey.value === 'ALL') return inCategory
  return inCategory.filter((doc) => doc.documentType === selectedTreeSubtypeKey.value)
})

const selectedTreeLabel = computed(() => {
  if (selectedTreeCategoryKey.value === 'ALL') return '全部文书'
  const category = categories.find((cat) => cat.key === selectedTreeCategoryKey.value)
  if (!category) return '全部文书'
  if (selectedTreeSubtypeKey.value === 'ALL') return category.label
  const subtype = documentTypes.find((type) => type.value === selectedTreeSubtypeKey.value)
  return subtype ? `${category.label} / ${subtype.label}` : category.label
})

const visibleCategories = computed(() => {
  return [...categories].sort((left, right) => {
    const leftHas = (groupedDocs.value[left.key] ?? []).length > 0 ? 1 : 0
    const rightHas = (groupedDocs.value[right.key] ?? []).length > 0 ? 1 : 0
    return rightHas - leftHas
  })
})

function applyDefaultTreeExpandState() {
  if (treeTouched.value) return
  const nextExpanded = new Set<string>()
  for (const cat of categories) {
    if ((groupedDocs.value[cat.key] ?? []).length > 0) nextExpanded.add(cat.key)
  }
  expandedCats.value = nextExpanded
}

const isSelectedFiled = computed(() => selectedDoc.value?.status === 'FILED')

// ─── API calls ───
async function fetchList() {
  loading.value = true; error.value = ''
  try {
    const nextDocuments = await documentApi.listDocuments(props.caseId)
    documents.value = nextDocuments
    if (selectedDoc.value) {
      const refreshedSelected = nextDocuments.find((doc) => doc.documentId === selectedDoc.value?.documentId) || null
      if (refreshedSelected) {
        selectedDoc.value = refreshedSelected
        if (!editMode.value) {
          editForm.value = {
            title: refreshedSelected.title,
            category: refreshedSelected.category || 'other',
            summary: refreshedSelected.summary || '',
          }
        }
      } else {
        clearSelectedState()
      }
    }
  }
  catch (e: unknown) { const info = extractApiError(e); error.value = info.message }
  finally { loading.value = false }
}

async function handleCreate() {
  creating.value = true; error.value = ''
  try {
    let fileId: string | undefined
    let fileName: string | undefined
    let fileContentType: string | undefined
    let fileSize: number | undefined
    if (uploadFile.value) {
      try {
        // Use evidence presign for upload
        const { evidenceApi } = await import('../api/evidence')
        const presign = await evidenceApi.presignUpload(
          uploadFile.value.name, uploadFile.value.type || 'application/octet-stream',
          uploadFile.value.size, 'DOCUMENT')
        const uploadRes = await fetch(presign.uploadUrl, {
          method: 'PUT', body: uploadFile.value,
          headers: { 'Content-Type': uploadFile.value.type || 'application/octet-stream' },
        })
        if (!uploadRes.ok) throw new Error(`upload failed: ${uploadRes.status}`)
        await evidenceApi.completeUpload(presign.fileId, '', uploadFile.value.size)
        fileId = presign.fileId
        fileName = uploadFile.value.name
        fileContentType = uploadFile.value.type
        fileSize = uploadFile.value.size
      } catch (uploadErr: unknown) {
        const uploadMessage = uploadErr instanceof Error ? uploadErr.message : '未知错误'
        throw new Error(`附件上传失败，未创建文书：${uploadMessage}`)
      }
    }
    await documentApi.createDocument(props.caseId, {
      title: form.value.title, documentType: form.value.documentType,
      source: form.value.source, category: form.value.category,
      summary: form.value.summary || undefined,
      fileId, fileName, fileContentType, fileSize,
      attachmentIntent: !!uploadFile.value,
      attachmentOriginalName: uploadFile.value?.name || undefined,
    })
    closeCreateModal()
    await fetchList()
  } catch (e: unknown) {
    const info = extractApiError(e)
    error.value = info.message || '创建失败'
  }
  finally { creating.value = false }
}

function selectDoc(doc: DocumentListItem) {
  selectedDoc.value = doc
  selectedVersion.value = null
  showVersionHistory.value = false
  editMode.value = false
  editForm.value = {
    title: doc.title,
    category: doc.category || 'other',
    summary: doc.summary || '',
  }
  previewUrl.value = ''
  previewError.value = ''
  previewLoading.value = false
  imagePreviewFailed.value = false
  if (isPreviewable(doc) !== 'none') loadPreview(doc)
  loadVersions(doc.documentId)
}

async function loadVersions(docId: string) {
  versionLoading.value = true
  try {
    versions.value = await documentApi.listDocumentVersions(props.caseId, docId)
  } catch {
    versions.value = []
  } finally {
    versionLoading.value = false
  }
}

async function openVersion(version: number) {
  if (!selectedDoc.value) return
  try {
    const detail = await documentApi.getDocumentVersionDetail(props.caseId, selectedDoc.value.documentId, version)
    selectedVersion.value = detail.version
    if (detail.fileId) {
      previewError.value = ''
      if (getPreviewMode(detail.fileId, detail.fileName, detail.fileContentType) !== 'none') {
        previewUrl.value = await getDownloadObjectUrl(detail.fileId)
      } else {
        previewUrl.value = ''
      }
    } else {
      previewUrl.value = ''
      previewError.value = ''
    }
  } catch (e: unknown) {
    previewUrl.value = ''
    previewError.value = e instanceof Error ? e.message : '加载版本失败'
  }
}

async function loadPreview(doc: DocumentListItem) {
  previewLoading.value = true
  previewError.value = ''
  try {
    previewUrl.value = await getDownloadObjectUrl(doc.fileId!)
  } catch (e: unknown) {
    previewUrl.value = ''
    previewError.value = e instanceof Error ? e.message : '附件不存在或尚未上传成功，请重新上传'
  } finally {
    previewLoading.value = false
  }
}

async function updateStatus(docId: string, newStatus: string) {
  try {
    await documentApi.updateStatus(props.caseId, docId, newStatus)
    await fetchList()
    if (selectedDoc.value?.documentId === docId) {
      selectedDoc.value = documents.value.find(d => d.documentId === docId) || null
      if (selectedDoc.value) {
        await loadVersions(selectedDoc.value.documentId)
      }
    }
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '更新失败' }
}

function startEdit() {
  if (!selectedDoc.value || selectedDoc.value.status === 'FILED') return
  editMode.value = true
  editForm.value = {
    title: selectedDoc.value.title,
    category: selectedDoc.value.category || 'other',
    summary: selectedDoc.value.summary || '',
  }
}

function cancelEdit() {
  if (!selectedDoc.value) return
  editMode.value = false
  editForm.value = {
    title: selectedDoc.value.title,
    category: selectedDoc.value.category || 'other',
    summary: selectedDoc.value.summary || '',
  }
}

async function saveEdit() {
  if (!selectedDoc.value) return
  savingEdit.value = true
  try {
    await documentApi.updateDocument(props.caseId, selectedDoc.value.documentId, {
      title: editForm.value.title.trim(),
      category: editForm.value.category,
      summary: editForm.value.summary.trim() || undefined,
    })
    await fetchList()
    selectedDoc.value = documents.value.find((d) => d.documentId === selectedDoc.value?.documentId) || null
    if (selectedDoc.value) {
      editForm.value = {
        title: selectedDoc.value.title,
        category: selectedDoc.value.category || 'other',
        summary: selectedDoc.value.summary || '',
      }
      await loadVersions(selectedDoc.value.documentId)
    }
    editMode.value = false
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : '编辑失败'
  } finally {
    savingEdit.value = false
  }
}

async function removeDocument() {
  if (!selectedDoc.value || deletingDoc.value || selectedDoc.value.status === 'FILED') return
  const confirmed = window.confirm('确认作废该文书？作废后不可在列表中继续使用。')
  if (!confirmed) return
  deletingDoc.value = true
  try {
    await documentApi.deleteDocument(props.caseId, selectedDoc.value.documentId, 'USER_VOIDED')
    clearSelectedState()
    await fetchList()
  } catch (e: unknown) {
    error.value = e instanceof Error ? e.message : '删除失败'
  } finally {
    deletingDoc.value = false
  }
}

async function downloadFile() {
  if (!selectedDoc.value?.fileId) return
  try {
    error.value = ''
    const blob = await fetchFileBlob(selectedDoc.value.fileId)
    const downloadUrl = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = downloadUrl
    anchor.download = selectedDoc.value.fileName || selectedDoc.value.title || 'document'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000)
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : '附件不存在或尚未上传成功，请重新上传'
    error.value = message
    previewError.value = message
  }
}

function onFileChange(e: Event) {
  const t = e.target as HTMLInputElement
  if (t.files?.length) uploadFile.value = t.files[0] as File
}

function onSourceChange() {
  // Auto-set category based on source
  if (form.value.source === 'COURT_RECEIVED') {
    form.value.category = 'court_docs'
    if (!form.value.documentType.startsWith('COURT')) form.value.documentType = 'COURT_ORDER'
  }
}

function getDocTypeLabel(code: string) {
  return documentTypes.find(t => t.value === code)?.label ?? code
}

function getSourceInfo(code: string) {
  return sources.find(s => s.value === code) || { value: 'UNKNOWN', label: '未知来源', color: '#6b7280', background: 'rgba(107, 114, 128, 0.12)' }
}

function getStatusInfo(code: string) {
  return statusMap[code] || { label: code, color: '#6b7280', background: 'rgba(107, 114, 128, 0.12)' }
}

function canIframePreview(fileName?: string | null, fileContentType?: string | null): boolean {
  const ct = (fileContentType || '').toLowerCase()
  const fn = (fileName || '').toLowerCase()
  if (ct.startsWith('text/') || /\.(txt|md|csv|json|xml|html?)$/.test(fn)) return true
  return false
}

function getPreviewMode(fileId?: string | null, fileName?: string | null, fileContentType?: string | null): 'pdf' | 'image' | 'iframe' | 'none' {
  if (!fileId) return 'none'
  const ct = (fileContentType || '').toLowerCase()
  const fn = (fileName || '').toLowerCase()
  if (ct.includes('pdf') || fn.endsWith('.pdf')) return 'pdf'
  if (ct.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp|bmp)$/.test(fn)) return 'image'
  if (canIframePreview(fileName, fileContentType)) return 'iframe'
  return 'none'
}

// Detect file type for preview
function isPreviewable(doc: DocumentListItem | null): 'pdf' | 'image' | 'iframe' | 'none' {
  return getPreviewMode(doc?.fileId, doc?.fileName, doc?.fileContentType)
}

function onImagePreviewError() {
  imagePreviewFailed.value = true
}

async function fetchFileBlob(fileId: string): Promise<Blob> {
  const { evidenceApi } = await import('../api/evidence')
  const presign = await evidenceApi.presignDownload(fileId)
  const res = await fetch(presign.downloadUrl)
  if (!res.ok) {
    let message = '附件不存在或尚未上传成功，请重新上传'
    try {
      const payload = await res.json()
      if (payload?.code === 'FILE_NOT_FOUND') message = '附件不存在或尚未上传成功，请重新上传'
      else if (payload?.message) message = String(payload.message)
    } catch {
    }
    throw new Error(message)
  }
  return await res.blob()
}

async function getDownloadObjectUrl(fileId: string): Promise<string> {
  if (previewUrl.value.startsWith('blob:')) URL.revokeObjectURL(previewUrl.value)
  const blob = await fetchFileBlob(fileId)
  return URL.createObjectURL(blob)
}

onBeforeUnmount(() => {
  if (previewUrl.value.startsWith('blob:')) URL.revokeObjectURL(previewUrl.value)
  document.removeEventListener('keydown', handleKeydown)
  document.body.style.overflow = ''
})

watch(showCreate, (value) => {
  document.body.style.overflow = value ? 'hidden' : ''
})

watch(sidebarCollapsed, (value) => {
  try {
    localStorage.setItem(DOC_CENTER_SIDEBAR_COLLAPSED_KEY, value ? '1' : '0')
  } catch {
  }
})

watch(filteredDocuments, (nextDocs) => {
  applyDefaultTreeExpandState()
  if (!selectedDoc.value) return
  if (nextDocs.some((doc) => doc.documentId === selectedDoc.value?.documentId)) return
  clearSelectedState()
})

watch(() => props.caseId, () => {
  treeTouched.value = false
  fetchList()
})
onMounted(() => {
  document.addEventListener('keydown', handleKeydown)
  try {
    sidebarCollapsed.value = localStorage.getItem(DOC_CENTER_SIDEBAR_COLLAPSED_KEY) === '1'
  } catch {
  }
  fetchList()
})
</script>

<template>
  <div class="doc-center" :class="{ 'is-compact': compactMode, 'is-sidebar-collapsed': sidebarCollapsed }">
    <div class="doc-header">
      <div class="doc-header-copy">
        <h3>文书中心</h3>
        <p>按卷宗分类整理材料，保持查看与流转分离。</p>
      </div>
      <div class="header-actions">
        <button class="btn-ghost" @click="sidebarCollapsed = !sidebarCollapsed" title="新功能：点击收起或展开左侧目录">
          {{ sidebarCollapsed ? '【新】展开目录' : '【新】收起目录' }}
        </button>
        <button class="btn-ghost" @click="compactMode = !compactMode">
          {{ compactMode ? '标准密度' : '高密度' }}
        </button>
        <button class="btn-primary" @click="toggleCreateModal">
          {{ showCreate ? '关闭新建' : '新建文书' }}
        </button>
      </div>
    </div>

    <div v-if="error" class="error-banner">{{ error }}</div>

    <div v-if="loading" class="loading-state">加载中...</div>
    <div v-else class="doc-split">
      <div class="doc-tree">
        <div class="tree-intro">
          <span class="tree-kicker">卷宗目录</span>
          <span class="tree-total">{{ filteredDocuments.length }} / {{ documents.length }} 份</span>
        </div>
        <div class="tree-search">
          <input v-model.trim="searchQuery" type="text" placeholder="检索标题、附件名、摘要" />
          <button v-if="searchQuery" class="tree-search-clear" type="button" @click="searchQuery = ''">清除</button>
        </div>
        <div class="tree-tools">
          <label class="tree-tool-field">
            <span>排序</span>
            <select v-model="sortMode">
              <option v-for="option in sortOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
            </select>
          </label>
          <label class="tree-tool-field">
            <span>状态</span>
            <select v-model="statusFilter">
              <option v-for="option in statusFilterOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
            </select>
          </label>
        </div>
        <div class="tree-group tree-group-all">
          <div
            class="tree-group-header"
            :class="{ active: selectedTreeCategoryKey === 'ALL' }"
            role="button"
            tabindex="0"
            @keydown="onAllCategoriesKeydown"
            @click="selectAllCategories"
          >
            <span class="tree-arrow"></span>
            <span class="tree-marker"></span>
            <span class="tree-label">全部分类</span>
            <span class="tree-count">{{ filteredDocuments.length }}</span>
          </div>
        </div>
        <div v-for="cat in visibleCategories" :key="cat.key" class="tree-group">
          <div class="tree-group-header" :class="{ active: selectedTreeCategoryKey === cat.key && selectedTreeSubtypeKey === 'ALL' }" @keydown="onTreeGroupKeydown($event, cat.key)" role="button" tabindex="0" @click="selectTreeCategory(cat.key)">
            <span class="tree-arrow">{{ expandedCats.has(cat.key) ? '▼' : '▶' }}</span>
            <span class="tree-marker"></span>
            <span class="tree-label">{{ cat.label }}</span>
            <span class="tree-count">{{ (groupedDocs[cat.key] ?? []).length }}</span>
          </div>
          <div v-if="expandedCats.has(cat.key)" class="tree-items">
            <div v-if="!(groupedDocs[cat.key] ?? []).length" class="tree-sub-empty">该分类暂无文书</div>
            <div
              v-for="type in (categoryTypeMap[cat.key] ?? [])"
              :key="type.value"
              class="tree-sub-item"
              :class="{ active: selectedTreeCategoryKey === cat.key && selectedTreeSubtypeKey === type.value }"
              role="button"
              tabindex="0"
              @keydown="onTreeSubtypeKeydown($event, cat.key, type.value)"
              @click="selectTreeSubtype(cat.key, type.value)"
            >
              <span class="tree-sub-label">{{ type.label }}</span>
              <span class="tree-sub-count">{{ (groupedDocsBySubtype[cat.key]?.[type.value] ?? []).length }}</span>
            </div>
          </div>
        </div>
        <div v-if="!filteredDocuments.length" class="tree-empty">
          {{ searchQuery ? '没有匹配的文书结果' : '当前案件暂无文书' }}
        </div>
      </div>

      <div class="doc-list-pane">
        <div class="list-intro">
          <span class="tree-kicker">文书列表</span>
          <span class="tree-total">{{ selectedTreeLabel }} · {{ scopedDocuments.length }} 份</span>
        </div>
        <div v-if="!scopedDocuments.length" class="list-empty">
          当前分类下暂无文书
        </div>
        <div v-else class="list-items">
          <div
            v-for="doc in scopedDocuments"
            :key="doc.documentId"
            class="tree-item"
            :class="{ active: selectedDoc?.documentId === doc.documentId }"
            @keydown="onTreeItemKeydown($event, doc)"
            role="button"
            tabindex="0"
            @click="selectDoc(doc)"
          >
            <span class="tree-item-icon"></span>
            <span class="tree-item-copy">
              <span class="tree-item-title" :title="doc.title">{{ doc.title }}</span>
              <span class="tree-item-meta">{{ doc.updatedAt?.substring(0, 10) || '未记录时间' }}</span>
            </span>
            <span class="tree-item-status" :style="{ color: getStatusInfo(doc.status).color, backgroundColor: getStatusInfo(doc.status).background }">
              {{ getStatusInfo(doc.status).label }}
            </span>
          </div>
        </div>
      </div>

      <div class="doc-preview">
        <template v-if="selectedDoc">
          <div class="preview-info">
            <div class="preview-head">
              <div class="preview-title-block">
                <span class="preview-kicker">卷宗文书</span>
                <div class="preview-title-row">
                  <h4 v-if="!editMode">{{ selectedDoc.title }}</h4>
                  <input
                    v-else
                    v-model="editForm.title"
                    class="title-input"
                    maxlength="200"
                    placeholder="输入文书标题"
                  />
                </div>
              </div>
              <div class="preview-badges">
                <span class="source-tag" :style="{ color: getSourceInfo(selectedDoc?.source ?? '').color, backgroundColor: getSourceInfo(selectedDoc?.source ?? '').background }">
                  {{ getSourceInfo(selectedDoc?.source ?? '').label }}
                </span>
                <span class="status-badge" :style="{ color: getStatusInfo(selectedDoc.status).color, backgroundColor: getStatusInfo(selectedDoc.status).background }">
                  {{ getStatusInfo(selectedDoc.status).label }}
                </span>
              </div>
            </div>
            <div class="preview-meta">
              <span><strong>类型</strong>{{ getDocTypeLabel(selectedDoc.documentType) }}</span>
              <span><strong>创建人</strong>{{ selectedDoc.createdBy }}</span>
              <span><strong>更新日</strong>{{ selectedDoc.updatedAt?.substring(0, 10) }}</span>
              <span v-if="selectedDoc.version > 1">v{{ selectedDoc.version }}</span>
            </div>
            <div v-if="!editMode && selectedDoc.summary" class="preview-summary">{{ selectedDoc.summary }}</div>
            <div v-if="editMode" class="edit-grid">
              <select v-model="editForm.category">
                <option v-for="cat in categories" :key="cat.key" :value="cat.key">{{ cat.label }}</option>
              </select>
              <textarea v-model="editForm.summary" rows="2" placeholder="填写文书摘要（可选）"></textarea>
            </div>
            <div class="preview-actions-primary">
              <button v-if="selectedDoc.fileId" class="btn-action is-primary is-download" @click="downloadFile">下载附件</button>
              <button v-for="s in (statusTransitions[selectedDoc.status] || [])" :key="s"
                      class="btn-action is-primary is-flow" @click="updateStatus(selectedDoc!.documentId, s)">
                转为{{ statusMap[s]?.label }}
              </button>
            </div>
            <div class="preview-actions-secondary">
              <button v-if="!editMode" class="btn-action is-secondary" @click="startEdit">编辑文书</button>
              <button v-if="editMode" class="btn-action is-secondary" :disabled="savingEdit || !editForm.title.trim()" @click="saveEdit">
                {{ savingEdit ? '保存中...' : '保存修改' }}
              </button>
              <button v-if="editMode" class="btn-action is-secondary" :disabled="savingEdit" @click="cancelEdit">取消编辑</button>
              <button class="btn-action is-secondary danger" :disabled="deletingDoc || isSelectedFiled" @click="removeDocument">
                {{ deletingDoc ? '处理中...' : '作废文书' }}
              </button>
              <button class="btn-action is-secondary" disabled title="AI功能开发中">AI辅助</button>
              <span v-if="isSelectedFiled" class="readonly-tip">已归卷文书为只读，禁止编辑和作废</span>
            </div>
            <div class="version-panel">
              <button class="version-toggle" type="button" @click="showVersionHistory = !showVersionHistory">
                <span>版本记录</span>
                <span>{{ showVersionHistory ? '收起' : '展开' }}</span>
              </button>
              <div v-if="showVersionHistory" class="version-body">
                <div v-if="versionLoading" class="version-loading">加载中...</div>
                <div v-else-if="!versions.length" class="version-empty">暂无版本记录</div>
                <div v-else class="version-list">
                <button
                  v-for="v in versions"
                  :key="`${v.documentId}-${v.version}`"
                  class="version-chip"
                  :class="{ active: selectedVersion === v.version }"
                  @click="openVersion(v.version)"
                  type="button"
                >
                  v{{ v.version }} · {{ statusMap[v.status]?.label || v.status }}
                </button>
                </div>
              </div>
            </div>
          </div>
          <div class="preview-content">
            <template v-if="previewError">
              <div class="preview-unsupported">
                <div class="state-mark">读取失败</div>
                <p class="state-title">{{ selectedDoc.fileName || '附件' }}</p>
                <p class="hint">{{ previewError }}</p>
                <button v-if="selectedDoc.fileId" class="btn-ghost state-action" @click="downloadFile">改为下载</button>
              </div>
            </template>
            <template v-else-if="isPreviewable(selectedDoc) === 'pdf' && previewUrl">
              <iframe :src="previewUrl" class="preview-iframe"></iframe>
            </template>
            <template v-else-if="isPreviewable(selectedDoc) === 'image' && previewUrl">
              <div class="preview-image-wrap">
                <img v-if="!imagePreviewFailed" :src="previewUrl" :alt="selectedDoc.title" @error="onImagePreviewError" />
                <iframe v-else :src="previewUrl" class="preview-iframe"></iframe>
              </div>
            </template>
            <template v-else-if="isPreviewable(selectedDoc) === 'iframe' && previewUrl">
              <iframe :src="previewUrl" class="preview-iframe"></iframe>
            </template>
            <template v-else-if="selectedDoc.fileId && isPreviewable(selectedDoc) === 'none'">
              <div class="preview-unsupported">
                <div class="state-mark">暂不支持</div>
                <p class="state-title">{{ selectedDoc.fileName || '附件' }}</p>
                <p class="hint">该文件格式暂不支持在线预览</p>
                <button class="btn-primary" @click="downloadFile">下载查看</button>
              </div>
            </template>
            <template v-else-if="selectedDoc.fileId && previewLoading">
              <div class="preview-loading">加载预览中...</div>
            </template>
            <template v-else>
              <div class="preview-no-file">
                <div class="state-mark">未上传</div>
                <p class="state-title">暂无附件</p>
                <p class="hint" v-if="selectedDoc.status === 'DRAFT'">可以上传文件作为文书附件</p>
                <button v-if="selectedDoc.status === 'DRAFT'" class="btn-ghost state-action" @click="startEdit">先完善文书信息</button>
              </div>
            </template>
          </div>
        </template>
        <template v-else>
          <div class="preview-empty">
            <div class="state-mark">待选择</div>
            <p class="state-title">选择左侧文书查看详情</p>
            <p class="hint">支持在线预览 PDF 和图片</p>
            <button v-if="!documents.length" class="btn-primary state-action" @click="toggleCreateModal">创建第一份文书</button>
          </div>
        </template>
      </div>
    </div>

    <div v-if="showCreate" class="create-modal" @click.self="closeCreateModal">
      <div class="create-panel">
        <div class="create-head">
          <div>
            <h4>新建文书</h4>
            <p>文书信息与附件上传分离录入，便于后续归卷。</p>
          </div>
          <button class="btn-ghost" @click="closeCreateModal">关闭</button>
        </div>
        <div class="create-grid">
          <div class="form-group">
            <label>文书标题 <span class="required">*</span></label>
            <input v-model="form.title" placeholder="输入文书标题" />
          </div>
          <div class="form-group">
            <label>文书来源</label>
            <div class="source-radio">
              <label v-for="s in sources" :key="s.value" class="radio-item"
                     :class="{ active: form.source === s.value }">
                <input type="radio" v-model="form.source" :value="s.value" @change="onSourceChange" />
                <span class="radio-dot" :style="{ borderColor: s.color }"></span>
                <span :style="{ color: s.color }">{{ s.label }}</span>
              </label>
            </div>
          </div>
          <div class="form-group">
            <label>文书类型</label>
            <select v-model="form.documentType"
                    @change="form.category = documentTypes.find(t => t.value === form.documentType)?.cat || 'other'">
              <option v-for="t in documentTypes" :key="t.value" :value="t.value">{{ t.label }}</option>
            </select>
          </div>
          <div class="form-group">
            <label>附件</label>
            <div class="file-upload">
              <input type="file" id="doc-file-input" @change="onFileChange" accept=".pdf,.doc,.docx,.jpg,.png,.jpeg" />
              <label for="doc-file-input" class="file-label">
                {{ uploadFile ? uploadFile.name : '选择文件（PDF / Word / 图片）' }}
              </label>
            </div>
          </div>
          <div class="form-group full-width">
            <label>摘要</label>
            <textarea v-model="form.summary" rows="3" placeholder="简要描述文书内容"></textarea>
          </div>
        </div>
        <div class="create-actions">
          <button class="btn-primary" :disabled="creating || !form.title" @click="handleCreate">
            {{ creating ? '创建中...' : '提交创建' }}
          </button>
          <button class="btn-ghost" @click="closeCreateModal">取消</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.doc-center {
  --doc-surface: var(--color-bg, #f9f9ff);
  --doc-rail: var(--color-surface-container-low, #f0f3ff);
  --doc-card: var(--color-surface-container-lowest, #ffffff);
  --doc-active: var(--color-surface-container-high, #dfe8ff);
  --doc-text: var(--color-text, #111c2d);
  --doc-muted: var(--color-text-secondary, #586579);
  --doc-primary: #0037d0;
  --doc-primary-strong: #1b4dff;
  --doc-danger: #c51d13;
  --doc-ghost: rgba(196, 197, 217, 0.28);
  --doc-input-bg: rgba(255, 255, 255, 0.88);
  --doc-hover-soft: rgba(255, 255, 255, 0.44);
  --doc-shadow-elevated: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
  display: flex;
  flex-direction: column;
  height: calc(100vh - 230px);
  overflow: hidden;
  color: var(--doc-text);
  background: var(--doc-surface);
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.doc-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  margin-bottom: 16px;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.doc-header-copy h3 {
  margin: 0;
  font-size: 18px;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-weight: 800;
  letter-spacing: 0.08px;
}

.doc-header-copy p {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--doc-muted);
}

.btn-primary,
.btn-ghost,
.btn-action,
.version-toggle {
  min-height: 34px;
  border-radius: 4px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.18s ease, color 0.18s ease, opacity 0.18s ease, transform 0.18s ease;
}

.btn-primary {
  border: none;
  color: #fff;
  padding: 8px 16px;
  background: linear-gradient(135deg, var(--doc-primary), var(--doc-primary-strong));
}

.btn-primary:hover,
.btn-action.is-primary:hover {
  opacity: 0.94;
}

.btn-primary:disabled,
.btn-action:disabled,
.btn-ghost:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

button:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible,
.tree-item:focus-visible,
.tree-group-header:focus-visible {
  outline: 2px solid var(--doc-primary);
  outline-offset: 2px;
}

.btn-ghost,
.btn-action,
.version-toggle {
  border: 1px solid var(--doc-ghost);
  background: var(--doc-card);
  color: var(--doc-text);
}

.btn-ghost:hover,
.btn-action:hover,
.version-toggle:hover {
  background: var(--doc-active);
}

.btn-action {
  padding: 0 12px;
  letter-spacing: 0.04px;
  white-space: nowrap;
}

.btn-action.is-primary {
  border: 1px solid transparent;
  background: linear-gradient(135deg, var(--doc-primary), var(--doc-primary-strong));
  color: #fff;
}

.btn-action.is-primary.is-download {
  min-width: 102px;
  font-weight: 700;
}

.btn-action.is-primary.is-flow {
  background: var(--doc-card);
  color: var(--doc-primary);
  border-color: rgba(10, 85, 255, 0.26);
}

.btn-action.is-primary.is-flow:hover {
  background: rgba(10, 85, 255, 0.1);
}

.btn-action.is-secondary {
  min-width: 86px;
  min-height: 32px;
  font-size: 12px;
  font-weight: 500;
}

.btn-action.danger:hover {
  color: var(--doc-danger);
  background: rgba(197, 29, 19, 0.08);
}

.error-banner {
  padding: 10px 12px;
  margin-bottom: 12px;
  border-radius: 4px;
  background: rgba(197, 29, 19, 0.08);
  color: var(--doc-danger);
  font-size: 13px;
}

.loading-state {
  padding: 64px;
  text-align: center;
  color: var(--doc-muted);
}

.doc-split {
  display: flex;
  flex: 1;
  gap: 16px;
  min-height: 0;
  overflow: hidden;
  transition: gap 0.2s ease;
}

.doc-tree {
  width: 272px;
  min-width: 250px;
  padding: 14px 0;
  background: var(--doc-rail);
  overflow-y: auto;
  transition: width 0.22s ease, min-width 0.22s ease, padding 0.22s ease, opacity 0.18s ease;
}

.doc-list-pane {
  width: 340px;
  min-width: 300px;
  display: flex;
  flex-direction: column;
  background: var(--doc-card);
  border-radius: 4px;
  overflow: hidden;
}

.list-intro {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 14px 14px 10px;
  background: var(--doc-rail);
}

.list-items {
  display: grid;
  gap: 4px;
  padding: 10px;
  overflow-y: auto;
}

.list-empty {
  padding: 40px 20px;
  text-align: center;
  color: var(--doc-muted);
  font-size: 13px;
}

.tree-intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 18px 14px;
}

.tree-search {
  display: flex;
  gap: 8px;
  padding: 0 18px 10px;
}

.tree-search input {
  width: 100%;
  min-height: 34px;
  padding: 8px 12px;
  border: 1px solid var(--doc-ghost);
  border-radius: 4px;
  background: var(--doc-input-bg);
  color: var(--doc-text);
  font-size: 13px;
  box-sizing: border-box;
}

.tree-search input:focus {
  outline: none;
  border-color: var(--doc-primary);
  box-shadow: 0 0 0 1px var(--doc-primary);
}

.tree-search-clear {
  min-width: 52px;
  min-height: 34px;
  padding: 0 10px;
  border: 1px solid var(--doc-ghost);
  border-radius: 4px;
  background: var(--doc-input-bg);
  color: var(--doc-muted);
  font-size: 12px;
  cursor: pointer;
}

.tree-search-clear:hover {
  background: var(--doc-active);
  color: var(--doc-text);
}

.tree-tools {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 0 18px 16px;
}

.tree-tool-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tree-tool-field span {
  font-size: 11px;
  font-weight: 700;
  color: var(--doc-muted);
}

.tree-tool-field select {
  min-height: 34px;
  padding: 7px 10px;
  border: 1px solid var(--doc-ghost);
  border-radius: 4px;
  background: var(--doc-input-bg);
  color: var(--doc-text);
  font-size: 12px;
}

.tree-tool-field select:focus {
  outline: none;
  border-color: var(--doc-primary);
  box-shadow: 0 0 0 1px var(--doc-primary);
}

.tree-kicker,
.preview-kicker {
  font-size: 11px;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-weight: 700;
  letter-spacing: 0.18px;
  color: var(--doc-muted);
  text-transform: uppercase;
}

.tree-total {
  font-size: 12px;
  color: var(--doc-muted);
}

.tree-group {
  margin-bottom: 8px;
}

.tree-group-header {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 34px;
  padding: 6px 18px;
  cursor: pointer;
  font-size: 13px;
  font-weight: 700;
  color: var(--doc-text);
  user-select: none;
}

.tree-group-header:hover {
  background: var(--doc-hover-soft);
}

.tree-group-header.active {
  background: var(--doc-active);
}

.tree-group-header:focus-visible {
  background: var(--doc-hover-soft);
}

.tree-arrow {
  width: 12px;
  font-size: 9px;
  color: var(--doc-muted);
  text-align: center;
}

.tree-marker {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgba(0, 55, 208, 0.5);
  flex-shrink: 0;
}

.tree-label {
  flex: 1;
}

.tree-count {
  min-width: 22px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(0, 55, 208, 0.14);
  color: var(--doc-primary);
  font-size: 11px;
  text-align: center;
}

.tree-items {
  display: grid;
  gap: 4px;
  padding: 4px 10px 0 38px;
}

.tree-sub-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 32px;
  padding: 6px 10px;
  border-radius: 4px;
  cursor: pointer;
}

.tree-sub-item:hover,
.tree-sub-item:focus-visible {
  background: var(--doc-hover-soft);
}

.tree-sub-item.active {
  background: var(--doc-active);
}

.tree-sub-label {
  font-size: 12px;
  color: var(--doc-text);
  line-height: 1.2;
}

.tree-sub-count {
  min-width: 20px;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(0, 55, 208, 0.12);
  color: var(--doc-primary);
  font-size: 10px;
  text-align: center;
}

.tree-sub-empty {
  padding: 6px 8px;
  font-size: 12px;
  color: var(--doc-muted);
}

.tree-item {
  display: grid;
  grid-template-columns: 12px minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  min-height: 46px;
  padding: 6px 12px;
  border-radius: 4px;
  cursor: pointer;
  background: transparent;
}

.tree-item:hover {
  background: var(--doc-hover-soft);
}

.tree-item:focus-visible {
  background: var(--doc-hover-soft);
}

.tree-item.active {
  background: var(--doc-active);
}

.tree-item-icon {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: rgba(17, 28, 45, 0.18);
}

.tree-item-title {
  display: block;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
  max-height: calc(1.3em * 2);
  overflow: hidden;
  text-overflow: ellipsis;
  word-break: break-all;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.tree-item-copy {
  min-width: 0;
}

.tree-item-meta {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  color: var(--doc-muted);
}

.tree-item-status {
  align-self: center;
  min-width: 56px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  text-align: center;
}

.tree-empty {
  padding: 40px 24px;
  text-align: center;
  color: var(--doc-muted);
  font-size: 13px;
}

.doc-preview {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--doc-card);
}

.preview-info {
  flex-shrink: 0;
  padding: 12px 16px 14px;
  background: var(--doc-surface);
}

.preview-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 10px 12px;
  background: var(--doc-rail);
  border-radius: 4px;
}

.doc-center.is-compact .doc-header {
  margin-bottom: 10px;
}

.doc-center.is-compact .tree-group-header {
  min-height: 30px;
  padding: 4px 16px;
}

.doc-center.is-compact .tree-item {
  min-height: 40px;
  padding: 5px 10px;
}

.doc-center.is-compact .tree-item-meta {
  margin-top: 1px;
  font-size: 10px;
}

.doc-center.is-compact .preview-info {
  padding: 8px 10px 10px;
}

.doc-center.is-compact .preview-head {
  padding: 8px 10px;
}

.doc-center.is-compact .preview-title-row h4 {
  font-size: 15px;
}

.doc-center.is-compact .preview-actions-primary,
.doc-center.is-compact .preview-actions-secondary {
  margin-top: 6px;
}

.doc-center.is-compact .btn-action {
  min-height: 30px;
}

.doc-center.is-sidebar-collapsed .doc-split {
  gap: 0;
}

.doc-center.is-sidebar-collapsed .doc-tree {
  width: 0;
  min-width: 0;
  padding: 0;
  opacity: 0;
  overflow: hidden;
}

.preview-title-block {
  min-width: 0;
  flex: 1;
}

.preview-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 4px;
}

.preview-title-row h4 {
  margin: 0;
  font-size: 17px;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-weight: 800;
  letter-spacing: 0.08px;
  line-height: 1.25;
}

.preview-badges {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.title-input,
.form-group input,
.form-group select,
.form-group textarea,
.edit-grid select,
.edit-grid textarea {
  width: 100%;
  padding: 9px 12px;
  border: 1px solid var(--doc-ghost);
  border-radius: 4px;
  background: var(--doc-card);
  color: var(--doc-text);
  font-size: 13px;
  box-sizing: border-box;
}

.title-input:focus,
.form-group input:focus,
.form-group select:focus,
.form-group textarea:focus,
.edit-grid select:focus,
.edit-grid textarea:focus {
  outline: none;
  border-color: var(--doc-primary);
  box-shadow: 0 0 0 1px var(--doc-primary);
}

.source-tag {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
}

.status-badge {
  display: inline-flex;
  align-items: center;
  min-height: 24px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
}

.preview-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 8px;
  font-size: 12px;
  color: var(--doc-muted);
}

.preview-meta strong {
  margin-right: 6px;
  color: var(--doc-text);
  font-weight: 700;
}

.preview-summary {
  margin-top: 8px;
  padding: 8px 10px;
  background: var(--doc-card);
  border-radius: 4px;
  color: var(--doc-muted);
  font-size: 12px;
  line-height: 1.5;
}

.edit-grid {
  display: grid;
  grid-template-columns: 220px 1fr;
  gap: 10px;
  margin-top: 12px;
}

.preview-actions-primary,
.preview-actions-secondary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
}

.preview-actions-primary {
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--doc-card);
}

.preview-actions-secondary {
  min-height: 34px;
  padding: 4px 0 0;
}

.readonly-tip {
  width: 100%;
  margin-top: 2px;
  font-size: 11px;
  color: var(--doc-muted);
}

.version-panel {
  margin-top: 10px;
  background: var(--doc-card);
  border-radius: 4px;
}

.version-toggle {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 12px;
}

.version-body {
  padding: 0 12px 12px;
}

.version-loading,
.version-empty {
  font-size: 12px;
  color: var(--doc-muted);
}

.version-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.version-chip {
  padding: 4px 10px;
  border: 1px solid var(--doc-ghost);
  border-radius: 999px;
  background: var(--doc-card);
  color: var(--doc-muted);
  font-size: 11px;
  cursor: pointer;
}

.version-chip.active {
  color: var(--doc-primary);
  border-color: rgba(0, 55, 208, 0.25);
  background: rgba(0, 55, 208, 0.06);
}

.preview-content {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  display: flex;
  justify-content: center;
  align-items: stretch;
  background: var(--doc-card);
}

.preview-iframe {
  width: 100%;
  height: 100%;
  border: none;
  display: block;
}

.preview-image-wrap {
  width: 100%;
  padding: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: auto;
  box-sizing: border-box;
}

.preview-image-wrap img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 4px;
  box-shadow: var(--doc-shadow-elevated);
}

.preview-unsupported,
.preview-no-file,
.preview-empty,
.preview-loading {
  width: 100%;
  padding: 56px 24px;
  text-align: center;
  color: var(--doc-muted);
  align-self: center;
}

.state-mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 88px;
  min-height: 28px;
  padding: 0 14px;
  margin-bottom: 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--doc-rail) 80%, var(--doc-card));
  color: var(--doc-primary);
  font-size: 12px;
  font-weight: 700;
}

.hint {
  margin-top: 4px;
  font-size: 12px;
  color: var(--doc-muted);
}

.state-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--doc-text);
}

.state-action {
  margin-top: 14px;
}

.create-modal {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: color-mix(in srgb, var(--doc-text) 16%, transparent);
  z-index: 40;
}

.create-panel {
  width: min(760px, calc(100vw - 48px));
  padding: 20px;
  border-radius: 6px;
  background: var(--doc-card);
  box-shadow: var(--doc-shadow-elevated);
}

.create-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  margin-bottom: 16px;
}

.create-head h4 {
  margin: 0;
  font-size: 16px;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-weight: 800;
}

.create-head p {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--doc-muted);
}

.create-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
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
  color: var(--doc-muted);
}

.required {
  color: var(--doc-danger);
}

.source-radio {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.radio-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border: 1px solid var(--doc-ghost);
  border-radius: 4px;
  background: var(--doc-card);
  cursor: pointer;
  font-size: 13px;
}

.radio-item.active {
  background: var(--doc-active);
}

.radio-item input[type='radio'] {
  display: none;
}

.radio-dot {
  width: 10px;
  height: 10px;
  border: 2px solid;
  border-radius: 50%;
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
  padding: 10px 12px;
  border: 1px dashed rgba(196, 197, 217, 0.45);
  border-radius: 4px;
  background: color-mix(in srgb, var(--doc-card) 88%, var(--doc-rail));
  color: var(--doc-muted);
  text-align: center;
}

.create-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 18px;
}

@media (max-width: 1200px) {
  .doc-tree {
    width: 272px;
    min-width: 240px;
  }

  .doc-list-pane {
    width: 300px;
    min-width: 260px;
  }

  .preview-head {
    flex-direction: column;
  }

  .preview-badges {
    justify-content: flex-start;
  }
}

@media (max-width: 1366px) {
  .preview-info {
    padding: 10px 12px 12px;
  }

  .preview-head {
    padding: 8px 10px;
    gap: 10px;
  }

  .preview-title-row h4 {
    font-size: 16px;
  }

  .preview-meta {
    margin-top: 6px;
    gap: 8px;
    font-size: 11px;
  }

  .preview-actions-primary {
    margin-top: 6px;
    padding: 6px 8px;
    gap: 5px;
  }

  .preview-actions-secondary {
    margin-top: 6px;
    gap: 5px;
  }

  .btn-action.is-primary.is-download {
    min-width: 94px;
  }

  .btn-action.is-secondary {
    min-width: 80px;
  }
}

@media (max-width: 900px) {
  .doc-center {
    height: auto;
    min-height: calc(100vh - 230px);
  }

  .doc-split {
    flex-direction: column;
  }

  .doc-tree {
    width: 100%;
    min-width: 0;
    max-height: 240px;
  }

  .doc-list-pane {
    width: 100%;
    min-width: 0;
    max-height: 280px;
  }

  .create-grid,
  .edit-grid,
  .tree-tools {
    grid-template-columns: 1fr;
  }
}
</style>
