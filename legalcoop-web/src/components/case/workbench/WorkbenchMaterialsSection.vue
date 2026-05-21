<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { archiveApi, type ArchiveReadiness, type ArchiveSnapshot } from '../../../api/archive'
import { documentApi } from '../../../api/documents'
import type { CaseDetailDTO } from '../../../types/cases'
import { usesGenericCaseSemantics } from '../../../utils/case-display-semantics'
import WorkbenchInfoMatrix from './WorkbenchInfoMatrix.vue'
import WorkbenchSectionHint from './WorkbenchSectionHint.vue'
import WorkbenchSection from './WorkbenchSection.vue'
import { formatDate } from './workbenchShared'

interface ArchiveEntryAction {
  key: string
  label: string
  countText: string
  hint: string
  tab: string
}

const props = defineProps<{
  caseId: string
  detail: CaseDetailDTO | null
  evidenceCount?: number | null
}>()

const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()

const loading = ref(false)
const readiness = ref<ArchiveReadiness | null>(null)
const snapshots = ref<ArchiveSnapshot[]>([])
const archiveStats = ref<Record<string, unknown> | null>(null)
const documentCountFallback = ref<number | null>(null)
const presentationContext = computed(() => ({
  stageData: props.detail?.stageData,
  caseCategory: props.detail?.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))
const useGenericCaseContext = computed(() => usesGenericCaseSemantics(presentationContext.value))
const sectionTitle = computed(() => useGenericCaseContext.value ? '文书材料与归档准备' : '文书与卷宗归档')
const actionLabel = computed(() => useGenericCaseContext.value ? '进入材料 / 归档' : '进入归档模块')

function resolveNumber(value: unknown): number | null {
  const num = Number(value)
  return Number.isFinite(num) && num >= 0 ? num : null
}

function statNumber(source: Record<string, unknown> | null, keys: string[]): number | null {
  if (!source) return null
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(source, key)) continue
    const num = resolveNumber(source[key])
    if (num !== null) return num
  }
  return null
}

function archiveStatusLabel(): string {
  const raw = String(readiness.value?.archiveStatus || '').trim().toUpperCase()
  if (raw === 'ARCHIVED') return '已归档'
  if (raw === 'READY') return '可归档'
  if (raw === 'SEALED') return '已封存'
  if (raw === 'NOT_READY') return '暂不可归档'
  if (readiness.value?.canArchive) return '可归档'
  return '未归档'
}

function snapshotTimestamp(item: ArchiveSnapshot): number {
  const raw = item.sealedAt || item.createdAt || ''
  const ts = Date.parse(raw)
  return Number.isFinite(ts) ? ts : 0
}

const latestSnapshot = computed(() => {
  const sorted = [...snapshots.value].sort((left, right) => snapshotTimestamp(right) - snapshotTimestamp(left))
  return sorted[0] || null
})

const latestArchiveAtText = computed(() => formatDate(latestSnapshot.value?.sealedAt || latestSnapshot.value?.createdAt || ''))
const snapshotCount = computed(() => {
  const fromStats = statNumber(archiveStats.value, ['snapshotCount', 'totalSnapshots', 'snapshotsCount'])
  return fromStats ?? snapshots.value.length
})
const documentCount = computed(() => {
  const fromStats = statNumber(archiveStats.value, ['documentsCount', 'documentCount', 'docCount'])
  return fromStats ?? documentCountFallback.value ?? 0
})
const evidenceCount = computed(() => {
  const fromStats = statNumber(archiveStats.value, ['evidencesCount', 'evidenceCount'])
  return fromStats ?? resolveNumber(props.evidenceCount) ?? 0
})
const otherAttachmentCount = computed(() => statNumber(archiveStats.value, [
  'otherAttachmentsCount',
  'otherAttachmentCount',
  'attachmentsCount',
  'attachmentCount',
  'otherFilesCount',
]))

const summaryRows = computed(() => {
  const firstRow = [
    { label: '归档状态', value: archiveStatusLabel() },
  ]
  if (latestArchiveAtText.value) firstRow.push({ label: '最近归档', value: latestArchiveAtText.value })
  const batchText = snapshotCount.value > 0 ? `${snapshotCount.value} 次` : ''
  if (batchText) firstRow.push({ label: '归档批次', value: batchText })
  return [firstRow]
})

const overviewActions = computed<ArchiveEntryAction[]>(() => {
  const actions: ArchiveEntryAction[] = []
  if (documentCount.value > 0) {
    actions.push({
      key: 'documents',
      label: useGenericCaseContext.value ? '文书材料' : '归档文书',
      countText: `${documentCount.value} 份`,
      hint: useGenericCaseContext.value ? '进入文书中心' : '进入文书中心',
      tab: 'files',
    })
  }
  if (evidenceCount.value > 0) {
    actions.push({
      key: 'evidences',
      label: '证据材料',
      countText: `${evidenceCount.value} 份`,
      hint: '进入证据中心',
      tab: 'evidence',
    })
  }
  if ((otherAttachmentCount.value ?? 0) > 0) {
    actions.push({
      key: 'attachments',
      label: '其他附件',
      countText: `${otherAttachmentCount.value} 份`,
      hint: '进入归档模块',
      tab: 'archive',
    })
  }
  if (snapshotCount.value > 0) {
    actions.push({
      key: 'snapshots',
      label: '归档批次',
      countText: `${snapshotCount.value} 次`,
      hint: '进入归档模块',
      tab: 'archive',
    })
  }
  return actions
})

const hintText = computed(() => {
  if (loading.value) return ''
  if (overviewActions.value.length > 0) {
    if (!latestArchiveAtText.value && readiness.value?.canArchive) {
      return useGenericCaseContext.value
        ? '当前材料已具备归档准备条件，可进入归档模块创建首个归档批次。'
        : '当前材料已具备归档条件，可进入归档模块创建归档批次。'
    }
    return ''
  }
  if (readiness.value?.canArchive) {
    return useGenericCaseContext.value
      ? '当前材料已具备归档准备条件，可进入归档模块创建首个归档批次。'
      : '当前材料已具备归档条件，可进入归档模块创建首个归档批次。'
  }
  const blockers = (readiness.value?.blockers || []).slice(0, 2).join('；')
  if (blockers) return `归档提醒：${blockers}`
  return useGenericCaseContext.value
    ? '当前尚未形成可归档材料或归档批次，可先在文书、证据与协作模块继续沉淀材料。'
    : '当前尚未形成归档文书、证据材料或归档批次，可进入相关模块继续沉淀材料。'
})

function navigateTo(tab: string) {
  emit('navigate', tab)
}

async function fetchSection() {
  loading.value = true
  const [readinessResult, snapshotResult, statsResult] = await Promise.allSettled([
    archiveApi.readiness(props.caseId),
    archiveApi.listSnapshots(props.caseId),
    archiveApi.getStatistics(props.caseId),
  ])

  readiness.value = readinessResult.status === 'fulfilled' ? readinessResult.value : null
  snapshots.value = snapshotResult.status === 'fulfilled' ? snapshotResult.value.items || [] : []
  archiveStats.value = statsResult.status === 'fulfilled' ? statsResult.value : null

  if (statNumber(archiveStats.value, ['documentsCount', 'documentCount', 'docCount']) === null) {
    const docsResult = await Promise.allSettled([documentApi.listDocuments(props.caseId)])
    documentCountFallback.value = docsResult[0]?.status === 'fulfilled' ? docsResult[0].value.length : null
  } else {
    documentCountFallback.value = null
  }

  loading.value = false
}

watch(() => props.caseId, fetchSection)
onMounted(fetchSection)
</script>

<template>
  <WorkbenchSection id="wb-materials" number-label="十一、" :title="sectionTitle" icon="🗂" :action-label="actionLabel" @action="navigateTo('archive')">
    <WorkbenchInfoMatrix :rows="summaryRows" />

    <div v-if="overviewActions.length" class="wbm-entry-grid">
      <button v-for="item in overviewActions" :key="item.key" type="button" class="wbm-entry" @click="navigateTo(item.tab)">
        <span class="wbm-entry-label">{{ item.label }}</span>
        <strong class="wbm-entry-count">{{ item.countText }}</strong>
        <span class="wbm-entry-hint">{{ item.hint }}</span>
      </button>
    </div>

    <WorkbenchSectionHint v-if="hintText" :text="hintText" />
  </WorkbenchSection>
</template>

<style scoped>
.wbm-entry-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  margin-top: 12px;
}

.wbm-entry {
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  padding: 14px 14px 12px;
  border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 10px;
  background: var(--wb-content-surface, #ffffff);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}

.wbm-entry:hover {
  border-color: var(--wb-primary, #0f4c81);
  transform: translateY(-1px);
  box-shadow: 0 10px 24px rgba(16, 24, 40, 0.06);
}

.wbm-entry-label {
  font-size: 12px;
  line-height: 1.5;
  color: var(--wb-text-muted, #667085);
}

.wbm-entry-count {
  font-size: 18px;
  line-height: 1.3;
  color: var(--wb-text-strong, #101828);
}

.wbm-entry-hint {
  font-size: 12px;
  line-height: 1.5;
  color: var(--wb-primary, #0f4c81);
  font-weight: 600;
}

@media (max-width: 900px) {
  .wbm-entry-grid {
    grid-template-columns: 1fr;
  }
}
</style>