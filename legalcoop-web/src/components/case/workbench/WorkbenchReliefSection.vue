<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { caseApi } from '../../../api/cases'
import { documentApi, type DocumentListItem } from '../../../api/documents'
import { timelineApi, type TimelineEvent } from '../../../api/timeline'
import type { CaseDetailDTO, TrackDTO } from '../../../types/cases'
import { usesGenericCaseSemantics } from '../../../utils/case-display-semantics'
import WorkbenchDataTable, { type WorkbenchTableColumn } from './WorkbenchDataTable.vue'
import WorkbenchSectionHint from './WorkbenchSectionHint.vue'
import WorkbenchSection from './WorkbenchSection.vue'
import { dash, formatDate } from './workbenchShared'

const props = defineProps<{ caseId: string; detail: CaseDetailDTO | null }>()
const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()

const loading = ref(false)
const tracks = ref<TrackDTO[]>([])
const events = ref<TimelineEvent[]>([])
const documents = ref<DocumentListItem[]>([])
const presentationContext = computed(() => ({
  stageData: props.detail?.stageData,
  caseCategory: props.detail?.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))
const useGenericCaseContext = computed(() => usesGenericCaseSemantics(presentationContext.value))
const sectionTitle = computed(() => useGenericCaseContext.value ? '程序异议与权利救济' : '执行异议与权利救济程序')
const trackFallbackTitle = computed(() => useGenericCaseContext.value ? '程序异议记录' : '执行异议记录')
const eventFallbackTitle = computed(() => useGenericCaseContext.value ? '程序救济事项' : '救济流程事件')
const documentFallbackTitle = computed(() => useGenericCaseContext.value ? '相关程序材料' : '救济相关文书')

function isReliefRecord(...values: Array<unknown>) {
  const text = values.map((value) => String(value || '')).join(' ').toUpperCase()
  return /(异议|复议|听证|救济|执行异议|审查|OBJECTION|REMEDY|REVIEW|HEARING)/.test(text)
}

const rows = computed(() => {
  const merged: Array<Record<string, string>> = []
  for (const item of tracks.value) {
    if (!isReliefRecord(item.title, item.note, item.type)) continue
    merged.push({
      id: `track-${item.trackId}`,
      recordType: '办案跟进',
      title: item.title || trackFallbackTitle.value,
      summary: item.note || '',
      occurredAt: formatDate(item.createdAt),
      source: '办案记录',
    })
  }
  for (const item of events.value) {
    if (!isReliefRecord(item.title, item.summary, item.type)) continue
    merged.push({
      id: `event-${item.eventId}`,
      recordType: '流程事件',
      title: item.title || eventFallbackTitle.value,
      summary: item.summary || '',
      occurredAt: formatDate(item.occurredAt),
      source: '时间线',
    })
  }
  for (const item of documents.value) {
    if (!isReliefRecord(item.title, item.summary, item.documentType)) continue
    merged.push({
      id: `doc-${item.documentId}`,
      recordType: '文书材料',
      title: item.title || documentFallbackTitle.value,
      summary: item.summary || '',
      occurredAt: formatDate(item.updatedAt),
      source: '文书中心',
    })
  }
  return merged.sort((left, right) => String(right.occurredAt).localeCompare(String(left.occurredAt)))
})

const hasRows = computed(() => rows.value.length > 0)

const columns: WorkbenchTableColumn[] = [
  { key: 'recordType', label: '记录类型', width: '96px' },
  { key: 'title', label: '标题 / 事项', width: '180px' },
  { key: 'summary', label: '核心内容' },
  { key: 'occurredAt', label: '日期', width: '110px', align: 'center' },
  { key: 'source', label: '来源', width: '96px', align: 'center' },
]

async function fetchSection() {
  loading.value = true
  const [trackResult, eventResult, documentResult] = await Promise.allSettled([
    caseApi.listTracks(props.caseId),
    timelineApi.listTimeline(props.caseId),
    documentApi.listDocuments(props.caseId),
  ])
  tracks.value = trackResult.status === 'fulfilled' ? trackResult.value : []
  events.value = eventResult.status === 'fulfilled' ? eventResult.value.events : []
  documents.value = documentResult.status === 'fulfilled' ? documentResult.value : []
  loading.value = false
}

watch(() => props.caseId, fetchSection)
onMounted(fetchSection)
</script>

<template>
  <WorkbenchSection id="wb-relief" number-label="八、" :title="sectionTitle" icon="⚖" action-label="查看时间线" @action="emit('navigate', 'timeline')">
    <WorkbenchDataTable v-if="loading || hasRows" :columns="columns" :rows="rows" :empty-text="loading ? '加载救济程序中…' : (useGenericCaseContext ? '暂无程序异议 / 复核 / 救济记录' : '暂无执行异议 / 复议 / 救济记录')">
      <template #cell-summary="{ value }">
        {{ dash(value) }}
      </template>
    </WorkbenchDataTable>
    <WorkbenchSectionHint v-if="!loading && !hasRows" :text="useGenericCaseContext ? '当前阶段尚未形成异议、复核或其他程序救济记录。' : '当前阶段尚未形成异议、复议或其他救济记录。'" />
  </WorkbenchSection>
</template>