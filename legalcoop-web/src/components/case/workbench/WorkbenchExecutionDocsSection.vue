<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import apiClient from '../../../api/client'
import { documentApi, type DocumentListItem } from '../../../api/documents'
import type { CaseDetailDTO } from '../../../types/cases'
import { resolveCaseAmountSummary } from '../../../utils/case-amount-summary'
import { getDocFieldLabels, inferCaseBusinessDomain, resolveCaseAmountLabel, usesGenericCaseSemantics } from '../../../utils/case-display-semantics'
import WorkbenchInfoMatrix from './WorkbenchInfoMatrix.vue'
import WorkbenchSection from './WorkbenchSection.vue'
import WorkbenchStatusBadge from './WorkbenchStatusBadge.vue'
import { dash, documentStatusTone, formatDate, formatMoney, parseObjectLike, pickText } from './workbenchShared'

const props = defineProps<{
  caseId: string
  detail: CaseDetailDTO | null
}>()

const emit = defineEmits<{
  (e: 'navigate', tab: string): void
}>()

const loading = ref(false)
const documents = ref<DocumentListItem[]>([])
const showRelatedDocuments = ref(false)
const previewDocument = ref<DocumentListItem | null>(null)
const previewUrl = ref('')
const previewLoading = ref(false)
const previewError = ref('')
const imagePreviewFailed = ref(false)

const EXECUTION_BASIS_DOCUMENT_TYPES = new Set([
  'EXECUTION_BASIS',
  'JUDGMENT',
  'RULING',
  'MEDIATION',
  'ARBITRATION',
  'ARBITRATION_AWARD',
  'AWARD',
  'NOTARIAL_DEBT_DOC',
  'NOTARIZED_DEBT',
  'PAYMENT_ORDER',
  'JUDICIAL_CONFIRMATION',
  'SECURITY_RIGHTS_RULING',
  'ADMIN_DECISION',
])

const EXECUTION_BASIS_KEYWORDS = [
  '执行依据',
  '生效法律文书',
  '判决书',
  '裁定书',
  '调解书',
  '裁决书',
  '支付令',
  '司法确认',
  '公证债权文书',
]

function documentTypeLabel(value?: string | null): string {
  const code = String(value || '').trim().toUpperCase()
  const labels: Record<string, string> = {
    EXEC_APPLICATION: '强制执行申请书',
    COURT_ORDER: '裁定书',
    COURT_RULING: '判决书',
    JUDGMENT: '民事判决书',
    RULING: '民事裁定书',
    MEDIATION: '民事调解书',
    ARBITRATION: '仲裁裁决书',
    ARBITRATION_AWARD: '仲裁裁决书',
    AWARD: '仲裁裁决书',
    NOTARIAL_DEBT_DOC: '公证债权文书',
    NOTARIZED_DEBT: '公证债权文书',
    PAYMENT_ORDER: '支付令',
    JUDICIAL_CONFIRMATION: '司法确认',
    SECURITY_RIGHTS_RULING: '实现担保物权裁定',
    ADMIN_DECISION: '行政决定书',
    EXECUTION_BASIS: '执行依据',
    APPLICATION: '申请材料',
    POWER_OF_ATTORNEY: '授权委托书',
    NOTICE: '通知文书',
    MATERIAL: '案件材料',
  }
  return labels[code] || dash(value)
}

function documentStatusLabel(value?: string | null): string {
  const code = String(value || '').trim().toUpperCase()
  const labels: Record<string, string> = {
    DRAFT: '草稿',
    REVIEWING: '审核中',
    FINALIZED: '已定稿',
    ARCHIVED: '已归档',
    FILED: '已归卷',
    VERIFIED: '已核验',
    ACTIVE: '启用中',
    VALID: '有效',
  }
  return labels[code] || dash(value, '未设置')
}

function normalizeMatchText(value?: string | null): string {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[\s()（）\[\]【】《》<>「」『』'"“”‘’`\-—_/:：,，.。;；]/g, '')
}

function matchesExecutionBasisReference(item: DocumentListItem): boolean {
  const basisName = normalizeMatchText(legalBasis.value.docName)
  const basisNo = normalizeMatchText(legalBasis.value.docNo)
  const title = normalizeMatchText(item.title)
  const summary = normalizeMatchText(item.summary)
  const fileName = normalizeMatchText(item.fileName)

  if (basisName && (title.includes(basisName) || summary.includes(basisName) || fileName.includes(basisName) || basisName.includes(title))) {
    return true
  }
  if (basisNo && (title.includes(basisNo) || summary.includes(basisNo) || fileName.includes(basisNo))) {
    return true
  }
  return false
}

function hasExecutionBasisKeyword(item: DocumentListItem): boolean {
  const text = [item.title, item.summary, item.fileName]
    .map((value) => normalizeMatchText(value))
    .join('')
  return EXECUTION_BASIS_KEYWORDS.some((keyword) => text.includes(normalizeMatchText(keyword)))
}

function getPreviewMode(fileId?: string | null, fileName?: string | null, fileContentType?: string | null): 'pdf' | 'image' | 'iframe' | 'none' {
  if (!fileId) return 'none'
  const contentType = String(fileContentType || '').toLowerCase()
  const normalizedFileName = String(fileName || '').toLowerCase()
  if (contentType.includes('pdf') || normalizedFileName.endsWith('.pdf')) return 'pdf'
  if (contentType.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(normalizedFileName)) return 'image'
  if (contentType.startsWith('text/') || /\.(txt|md|csv|json|xml|html?)$/i.test(normalizedFileName)) return 'iframe'
  return 'none'
}

const stageData = computed(() => parseObjectLike(props.detail?.stageData))
const executionBasisStageData = computed(() => parseObjectLike(stageData.value.executionBasis))
const intakeSnapshot = computed(() => parseObjectLike(stageData.value.intakeSnapshot))
const stageConfig = computed(() => parseObjectLike(stageData.value.config))
const agencyModel = computed(() => parseObjectLike(stageData.value.agencyModel))
const intakeConfig = computed(() => parseObjectLike(intakeSnapshot.value.config))
const importData = computed(() => parseObjectLike(intakeSnapshot.value.importData))
const presentationContext = computed(() => ({
  stageData: props.detail?.stageData,
  caseCategory: props.detail?.caseCategory || stageData.value.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))
const useGenericDocumentSemantics = computed(() => usesGenericCaseSemantics(presentationContext.value))
const businessDomain = computed(() => inferCaseBusinessDomain({
  caseCategory: props.detail?.caseCategory || stageData.value.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))
const amountLabel = computed(() => useGenericDocumentSemantics.value ? resolveCaseAmountLabel(presentationContext.value) : '执行金额口径')
const docFieldLabels = computed(() => useGenericDocumentSemantics.value ? getDocFieldLabels(businessDomain.value) : {
  docType: '执行依据类型',
  docNo: '执行依据文号',
  docDate: '作出日期',
})
const sectionTitle = computed(() => useGenericDocumentSemantics.value ? '关联文书与程序材料' : '执行依据文书')
const documentNameLabel = computed(() => useGenericDocumentSemantics.value ? '关联文书名称' : '依据文书名称')
const issuingOrgLabel = computed(() => useGenericDocumentSemantics.value ? '作出机关 / 办理机构' : '作出法院 / 机关')
const legalBasis = computed(() => {
  const detailBasis = parseObjectLike(props.detail?.legalBasis)
  const stageBasis = parseObjectLike(stageData.value.legalBasis)
  return {
    docType: pickText(
      detailBasis.docType,
      detailBasis.documentType,
      props.detail?.executionBasisType,
      props.detail?.executionBasisDocType,
      props.detail?.creditorDocType,
      stageBasis.docType,
      stageBasis.documentType,
      executionBasisStageData.value.docType,
      executionBasisStageData.value.documentType,
      executionBasisStageData.value.creditorDocType,
      stageData.value.creditorDocType,
      props.detail?.triggerDocType,
    ),
    docTypeLabel: pickText(
      detailBasis.docTypeLabel,
      props.detail?.executionBasisTypeLabel,
      props.detail?.executionBasisDocTypeLabel,
      importData.value.executionBasisTypeLabel,
    ),
    docName: pickText(
      detailBasis.docName,
      props.detail?.executionBasisName,
      stageBasis.docName,
      executionBasisStageData.value.docName,
      importData.value.executionBasisTypeLabel,
    ),
    docNo: pickText(detailBasis.docNo, stageBasis.docNo, props.detail?.executionBasisNo, props.detail?.triggerDocNo),
    makingCourt: pickText(detailBasis.makingCourt, detailBasis.issuingOrg, stageBasis.makingCourt, stageBasis.issuingOrg, props.detail?.filingCourt),
    makingDate: pickText(detailBasis.makingDate, stageBasis.makingDate),
    effectiveDate: pickText(detailBasis.effectiveDate, detailBasis.effectiveAt, stageBasis.effectiveDate, stageBasis.effectiveAt),
    summary: pickText(detailBasis.judgmentContent, detailBasis.judgmentText, stageBasis.judgmentContent, stageBasis.judgmentText, props.detail?.dueDiligenceMemo),
  }
})

const executionBasisTypeText = computed(() => pickText(
  legalBasis.value.docTypeLabel,
  documentTypeLabel(legalBasis.value.docType),
  legalBasis.value.docName,
))
const hasBasisData = computed(() => Boolean(
  executionBasisTypeText.value
  || legalBasis.value.docName
  || legalBasis.value.docNo
  || legalBasis.value.makingCourt
  || legalBasis.value.makingDate
  || legalBasis.value.effectiveDate
  || legalBasis.value.summary
))

const caseAmountSummary = computed(() => resolveCaseAmountSummary(props.detail))

const relatedDocuments = computed(() => {
  const results = new Map<string, DocumentListItem>()
  for (const item of documents.value) {
    const typeCode = String(item.documentType || '').trim().toUpperCase()
    const isExplicitExecutionBasisDoc = EXECUTION_BASIS_DOCUMENT_TYPES.has(typeCode)
    const matchesBasisReference = matchesExecutionBasisReference(item)
    const matchesKeywordFallback = !useGenericDocumentSemantics.value && !legalBasis.value.docName && !legalBasis.value.docNo && hasExecutionBasisKeyword(item)
    if (!isExplicitExecutionBasisDoc && !matchesBasisReference && !matchesKeywordFallback) continue
    results.set(item.documentId, item)
  }
  return Array.from(results.values()).sort((left, right) => {
    const leftTime = Date.parse(left.updatedAt || left.createdAt || '')
    const rightTime = Date.parse(right.updatedAt || right.createdAt || '')
    return (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0)
  })
})

const hasRelatedDocuments = computed(() => relatedDocuments.value.length > 0)
const previewMode = computed(() => getPreviewMode(previewDocument.value?.fileId, previewDocument.value?.fileName, previewDocument.value?.fileContentType))
const previewFrameSrc = computed(() => {
  if (!previewUrl.value) return ''
  if (previewMode.value === 'pdf') return `${previewUrl.value}#toolbar=1&navpanes=0&view=FitH`
  return previewUrl.value
})

const summaryRows = computed(() => [[
  { label: docFieldLabels.value.docType, value: dash(executionBasisTypeText.value) },
  { label: documentNameLabel.value, value: dash(legalBasis.value.docName) },
  { label: docFieldLabels.value.docNo, value: dash(legalBasis.value.docNo) },
  { label: issuingOrgLabel.value, value: dash(legalBasis.value.makingCourt) },
], [
  { label: docFieldLabels.value.docDate, value: formatDate(legalBasis.value.makingDate) },
  { label: '生效日期', value: formatDate(legalBasis.value.effectiveDate) },
  { label: amountLabel.value, value: formatMoney(caseAmountSummary.value.executionTotalAmount ?? caseAmountSummary.value.principalAmount) },
]])
const relatedDocumentsNote = computed(() => useGenericDocumentSemantics.value
  ? '仅展示文书中心中与本案文书信息匹配的材料。'
  : '仅展示文书中心中与本案执行依据匹配的法律文书。')
const emptyHintText = computed(() => useGenericDocumentSemantics.value
  ? '当前案件尚未形成可展示的关联文书信息。'
  : '当前案件尚未形成执行依据文书信息。')

function revokePreviewUrl() {
  if (previewUrl.value.startsWith('blob:')) URL.revokeObjectURL(previewUrl.value)
  previewUrl.value = ''
}

async function fetchFileBlob(fileId: string): Promise<Blob> {
  const presignResponse = await apiClient.get(`/api/tenant/files/${fileId}/presign-download`)
  const downloadUrl = String(presignResponse.data?.data?.downloadUrl || '').trim()
  if (!downloadUrl) {
    throw new Error('附件不存在或暂无权限预览，请进入文书中心查看。')
  }
  const response = await fetch(downloadUrl)
  if (!response.ok) {
    throw new Error('附件不存在或暂无权限预览，请进入文书中心查看。')
  }
  return await response.blob()
}

async function getDownloadObjectUrl(fileId: string): Promise<string> {
  revokePreviewUrl()
  const blob = await fetchFileBlob(fileId)
  return URL.createObjectURL(blob)
}

function openRelatedDocumentList() {
  if (!hasRelatedDocuments.value) return
  showRelatedDocuments.value = true
}

function closeRelatedDocumentList() {
  showRelatedDocuments.value = false
}

function closePreview() {
  previewDocument.value = null
  previewLoading.value = false
  previewError.value = ''
  imagePreviewFailed.value = false
  revokePreviewUrl()
}

function openDocumentCenter() {
  closePreview()
  closeRelatedDocumentList()
  emit('navigate', 'files')
}

async function openPreview(item: DocumentListItem) {
  previewDocument.value = item
  previewLoading.value = false
  previewError.value = ''
  imagePreviewFailed.value = false
  revokePreviewUrl()

  if (!item.fileId) {
    previewError.value = '当前文书暂无可预览附件，请进入文书中心查看。'
    return
  }
  if (getPreviewMode(item.fileId, item.fileName, item.fileContentType) === 'none') {
    previewError.value = '当前文书附件暂不支持工作台内预览，请进入文书中心查看。'
    return
  }

  previewLoading.value = true
  try {
    previewUrl.value = await getDownloadObjectUrl(item.fileId)
  } catch (error) {
    previewError.value = error instanceof Error ? error.message : '文书预览加载失败，请进入文书中心查看。'
  } finally {
    previewLoading.value = false
  }
}

function onImagePreviewError() {
  imagePreviewFailed.value = true
}

async function fetchSection() {
  loading.value = true
  closePreview()
  closeRelatedDocumentList()
  const docResult = await Promise.allSettled([
    documentApi.listDocuments(props.caseId),
  ])
  documents.value = docResult[0]?.status === 'fulfilled' ? docResult[0].value : []
  loading.value = false
}

watch(() => props.caseId, fetchSection)
onMounted(fetchSection)
onBeforeUnmount(() => {
  closePreview()
})
</script>

<template>
  <WorkbenchSection id="wb-execution-docs" number-label="三、" :title="sectionTitle" icon="📄" action-label="进入文书中心" @action="openDocumentCenter">
    <WorkbenchInfoMatrix :rows="summaryRows" />
    <div v-if="!loading && hasRelatedDocuments" class="wbe-related-entry">
      <span class="wbe-related-label">关联文书：</span>
      <button type="button" class="wbe-related-link" @click="openRelatedDocumentList">{{ relatedDocuments.length }} 份</button>
    </div>
    <p v-else-if="!loading && !hasBasisData" class="wbe-summary">{{ emptyHintText }}</p>
    <p v-if="legalBasis.summary" class="wbe-summary">{{ legalBasis.summary }}</p>

    <div v-if="showRelatedDocuments" class="wbe-modal" @click.self="closeRelatedDocumentList">
      <div class="wbe-modal-card" @click.stop>
        <header class="wbe-modal-head">
          <div>
            <h3 class="wbe-modal-title">关联文书</h3>
            <p class="wbe-modal-note">{{ relatedDocumentsNote }}</p>
          </div>
          <button type="button" class="wbe-modal-close" @click="closeRelatedDocumentList">关闭</button>
        </header>

        <div class="wbe-doc-list">
          <article v-for="item in relatedDocuments" :key="item.documentId" class="wbe-doc-item">
            <div class="wbe-doc-main">
              <button type="button" class="wbe-doc-name" @click="openPreview(item)">{{ dash(item.title, '未命名文书') }}</button>
              <div class="wbe-doc-meta">
                <span>{{ documentTypeLabel(item.documentType) }}</span>
                <span>{{ formatDate(item.updatedAt || item.createdAt) }}</span>
                <WorkbenchStatusBadge :label="documentStatusLabel(item.status)" :tone="documentStatusTone(item.status)" />
              </div>
              <p v-if="item.summary" class="wbe-doc-summary">{{ item.summary }}</p>
            </div>
            <button type="button" class="wbe-doc-jump" @click="openDocumentCenter">进入文书中心</button>
          </article>
        </div>
      </div>
    </div>

    <div v-if="previewDocument" class="wbe-modal" @click.self="closePreview">
      <div class="wbe-modal-card wbe-modal-card--preview" @click.stop>
        <header class="wbe-modal-head">
          <div>
            <h3 class="wbe-modal-title">{{ dash(previewDocument.title, '文书预览') }}</h3>
            <div class="wbe-doc-meta">
              <span>{{ documentTypeLabel(previewDocument.documentType) }}</span>
              <span>{{ formatDate(previewDocument.updatedAt || previewDocument.createdAt) }}</span>
              <WorkbenchStatusBadge :label="documentStatusLabel(previewDocument.status)" :tone="documentStatusTone(previewDocument.status)" />
            </div>
          </div>
          <button type="button" class="wbe-modal-close" @click="closePreview">关闭</button>
        </header>

        <div class="wbe-preview-panel">
          <div v-if="previewLoading" class="wbe-preview-state">加载文书预览中…</div>
          <div v-else-if="previewError" class="wbe-preview-state wbe-preview-state--error">
            <p>{{ previewError }}</p>
            <button type="button" class="wbe-primary-btn" @click="openDocumentCenter">进入文书中心</button>
          </div>
          <template v-else-if="previewMode === 'pdf' && previewFrameSrc">
            <iframe :src="previewFrameSrc" class="wbe-preview-frame" title="文书预览"></iframe>
          </template>
          <template v-else-if="previewMode === 'image' && previewFrameSrc">
            <div class="wbe-preview-image-wrap">
              <img v-if="!imagePreviewFailed" :src="previewFrameSrc" :alt="previewDocument.title" class="wbe-preview-image" @error="onImagePreviewError" />
              <iframe v-else :src="previewFrameSrc" class="wbe-preview-frame" title="文书预览"></iframe>
            </div>
          </template>
          <template v-else-if="previewMode === 'iframe' && previewFrameSrc">
            <iframe :src="previewFrameSrc" class="wbe-preview-frame" title="文书预览"></iframe>
          </template>
          <div v-else class="wbe-preview-state">
            <p>当前文书附件暂不支持工作台内预览，请进入文书中心查看。</p>
            <button type="button" class="wbe-primary-btn" @click="openDocumentCenter">进入文书中心</button>
          </div>
        </div>
      </div>
    </div>
  </WorkbenchSection>
</template>

<style scoped>
.wbe-related-entry {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 12px 0 0;
  padding: 10px 12px;
  border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 8px;
  background: var(--wb-primary-soft, rgba(15, 76, 129, 0.08));
}

.wbe-related-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--wb-text-body, #344054);
}

.wbe-related-link,
.wbe-doc-name,
.wbe-doc-jump,
.wbe-modal-close,
.wbe-primary-btn {
  border: none;
  background: none;
  cursor: pointer;
  font: inherit;
}

.wbe-related-link,
.wbe-doc-name {
  padding: 0;
  color: var(--wb-primary, #0f4c81);
  font-size: 13px;
  font-weight: 700;
}

.wbe-summary {
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--wb-text-body, #344054);
  white-space: pre-wrap;
}

.wbe-modal {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(16, 24, 40, 0.4);
}

.wbe-modal-card {
  width: min(760px, 100%);
  max-height: min(80vh, 720px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 12px;
  background: var(--wb-content-surface, #ffffff);
  box-shadow: 0 24px 64px rgba(16, 24, 40, 0.18);
}

.wbe-modal-card--preview {
  width: min(980px, 100%);
}

.wbe-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 18px 14px;
  border-bottom: 1px solid var(--wb-border, #e4e7ec);
}

.wbe-modal-title {
  margin: 0;
  font-size: 16px;
  line-height: 1.4;
  color: var(--wb-text-strong, #101828);
}

.wbe-modal-note {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--wb-text-muted, #667085);
}

.wbe-modal-close {
  padding: 6px 10px;
  border-radius: 8px;
  color: var(--wb-text-body, #344054);
  background: var(--wb-head-bg, #f2f4f7);
}

.wbe-doc-list {
  overflow: auto;
  padding: 8px 18px 18px;
}

.wbe-doc-item {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
}

.wbe-doc-item + .wbe-doc-item {
  border-top: 1px solid var(--wb-border-soft, rgba(228, 231, 236, 0.72));
}

.wbe-doc-main {
  min-width: 0;
  flex: 1;
}

.wbe-doc-name {
  text-align: left;
}

.wbe-doc-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  margin-top: 6px;
  font-size: 12px;
  color: var(--wb-text-muted, #667085);
}

.wbe-doc-summary {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--wb-text-body, #344054);
  white-space: pre-wrap;
}

.wbe-doc-jump,
.wbe-primary-btn {
  align-self: center;
  padding: 8px 12px;
  border-radius: 8px;
  color: #ffffff;
  background: var(--wb-primary, #0f4c81);
  white-space: nowrap;
}

.wbe-preview-panel {
  min-height: 320px;
  padding: 18px;
  overflow: auto;
  background: var(--wb-surface, #f9fafb);
}

.wbe-preview-state {
  min-height: 320px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 32px;
  text-align: center;
  color: var(--wb-text-body, #344054);
  background: var(--wb-content-surface, #ffffff);
  border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 10px;
}

.wbe-preview-state--error {
  color: var(--wb-danger, #de350b);
}

.wbe-preview-frame,
.wbe-preview-image {
  width: 100%;
  min-height: 62vh;
  border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 10px;
  background: #ffffff;
}

.wbe-preview-frame {
  display: block;
}

.wbe-preview-image-wrap {
  display: flex;
}

.wbe-preview-image {
  object-fit: contain;
}

@media (max-width: 900px) {
  .wbe-modal {
    padding: 12px;
  }

  .wbe-related-entry,
  .wbe-doc-item,
  .wbe-modal-head {
    flex-direction: column;
    align-items: flex-start;
  }

  .wbe-modal-close,
  .wbe-doc-jump,
  .wbe-primary-btn {
    align-self: stretch;
    text-align: center;
  }

  .wbe-preview-frame,
  .wbe-preview-image {
    min-height: 48vh;
  }
}
</style>