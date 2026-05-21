<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { collaborationApi, type CollaborationNote, type CourtContact } from '../../../api/collaboration'
import { caseApi } from '../../../api/cases'
import type { CaseDetailDTO, TrackDTO } from '../../../types/cases'
import { getCourtLabel, inferCaseBusinessDomain, usesGenericCaseSemantics } from '../../../utils/case-display-semantics'
import WorkbenchDataTable, { type WorkbenchTableColumn } from './WorkbenchDataTable.vue'
import WorkbenchSectionHint from './WorkbenchSectionHint.vue'
import WorkbenchSection from './WorkbenchSection.vue'
import { dash, formatDate, pickText } from './workbenchShared'

const props = defineProps<{ caseId: string; detail: CaseDetailDTO | null }>()
const emit = defineEmits<{ (e: 'navigate', tab: string): void }>()

const loading = ref(false)
const notes = ref<CollaborationNote[]>([])
const courtContacts = ref<CourtContact[]>([])
const tracks = ref<TrackDTO[]>([])
const presentationContext = computed(() => ({
  stageData: props.detail?.stageData,
  caseCategory: props.detail?.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))
const useGenericCaseContext = computed(() => usesGenericCaseSemantics(presentationContext.value))
const businessDomain = computed(() => inferCaseBusinessDomain(presentationContext.value))
const institutionLabel = computed(() => useGenericCaseContext.value ? getCourtLabel(businessDomain.value) : '法院 / 法官')
const sectionTitle = computed(() => useGenericCaseContext.value ? '沟通与跟进记录' : '法官 / 委托人 / 协作方沟通记录')
const courtGroupTitle = computed(() => useGenericCaseContext.value ? `（一）${institutionLabel.value}对接记录` : '（一）法院 / 法官对接记录')
const followGroupTitle = computed(() => useGenericCaseContext.value ? '（二）委托人 / 协作方沟通与下一步安排' : '（二）委托人 / 协作方沟通与跟进')

const courtRows = computed(() => courtContacts.value.map((item) => ({
  id: item.contactId,
  contactedAt: formatDate(item.contactedAt),
  contactMethod: dash(item.contactMethod),
  contactName: pickText(item.judgeName, item.courtName),
  summary: dash(item.summary),
  followUp: dash(item.courtName),
})))

const followRows = computed(() => {
  const merged = [
    ...notes.value.map((item) => ({
      id: `note-${item.noteId}`,
      recordType: item.noteType || '协作记录',
      content: dash(item.content),
      nextAction: dash(item.nextAction),
      createdAt: formatDate(item.createdAt),
      source: '协作记录',
    })),
    ...tracks.value.map((item) => ({
      id: `track-${item.trackId}`,
      recordType: item.type || '办案记录',
      content: dash(item.title),
      nextAction: dash(item.note),
      createdAt: formatDate(item.createdAt),
      source: '办案记录',
    })),
  ]
  return merged.sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)))
})

const hasCourtRows = computed(() => courtRows.value.length > 0)
const hasFollowRows = computed(() => followRows.value.length > 0)
const hasActivityRows = computed(() => hasCourtRows.value || hasFollowRows.value)

const courtColumns = computed<WorkbenchTableColumn[]>(() => [
  { key: 'contactedAt', label: '沟通日期', width: '110px', align: 'center' },
  { key: 'contactMethod', label: '沟通方式', width: '96px', align: 'center' },
  { key: 'contactName', label: useGenericCaseContext.value ? `${institutionLabel.value} / 对接人` : '法院 / 对接人', width: '160px' },
  { key: 'summary', label: '沟通核心内容' },
  { key: 'followUp', label: '后续跟进事项', width: '220px' },
])

const followColumns: WorkbenchTableColumn[] = [
  { key: 'recordType', label: '记录类型', width: '96px', align: 'center' },
  { key: 'content', label: '沟通 / 跟进内容' },
  { key: 'nextAction', label: '后续动作', width: '220px' },
  { key: 'createdAt', label: '记录日期', width: '110px', align: 'center' },
  { key: 'source', label: '来源', width: '96px', align: 'center' },
]

async function fetchSection() {
  loading.value = true
  const [noteResult, courtResult, trackResult] = await Promise.allSettled([
    collaborationApi.listNotes(props.caseId),
    collaborationApi.listCourtContacts(props.caseId),
    caseApi.listTracks(props.caseId),
  ])
  notes.value = noteResult.status === 'fulfilled' ? noteResult.value : []
  courtContacts.value = courtResult.status === 'fulfilled' ? courtResult.value : []
  tracks.value = trackResult.status === 'fulfilled' ? trackResult.value : []
  loading.value = false
}

watch(() => props.caseId, fetchSection)
onMounted(fetchSection)
</script>

<template>
  <WorkbenchSection id="wb-activity" number-label="十二、" :title="sectionTitle" icon="☎" action-label="进入协作记录" @action="emit('navigate', 'collaboration')">
    <div v-if="loading || hasCourtRows" class="wba-group">
      <h3 class="wba-title">{{ courtGroupTitle }}</h3>
      <WorkbenchDataTable :columns="courtColumns" :rows="courtRows" :empty-text="loading ? '加载机构对接记录中…' : (useGenericCaseContext ? `暂无${institutionLabel}对接记录` : '暂无法院 / 法官对接记录')" />
    </div>
    <div v-if="loading || hasFollowRows" class="wba-group">
      <h3 class="wba-title">{{ followGroupTitle }}</h3>
      <WorkbenchDataTable :columns="followColumns" :rows="followRows" :empty-text="loading ? '加载协作跟进中…' : '暂无委托人 / 协作方沟通记录'" />
    </div>
    <WorkbenchSectionHint v-if="!loading && !hasActivityRows" :text="useGenericCaseContext ? '当前案件尚未沉淀机构或协作沟通记录。' : '当前案件尚未沉淀法院或协作沟通记录。'" />
  </WorkbenchSection>
</template>

<style scoped>
.wba-group + .wba-group {
  margin-top: 16px;
}

.wba-title {
  margin: 12px 0 8px;
  font-size: 14px;
  font-weight: 700;
  color: var(--wb-text-body, #344054);
}
</style>