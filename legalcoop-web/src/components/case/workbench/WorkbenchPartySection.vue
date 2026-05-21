<script setup lang="ts">
import { computed } from 'vue'
import type { CaseDetailDTO } from '../../../types/cases'
import type { CaseSubjectRelation } from '../../../types/subjects'
import { resolveCasePartyLabels, usesGenericCaseSemantics } from '../../../utils/case-display-semantics'
import { formatSubjectRole } from '../../../utils/subject-role-display'
import WorkbenchDataTable, { type WorkbenchTableColumn } from './WorkbenchDataTable.vue'
import WorkbenchSection from './WorkbenchSection.vue'
import {
  dash,
  parseObjectLike,
  subjectName,
  subjectRoleCode,
  subjectTypeLabel,
} from './workbenchShared'

const props = defineProps<{
  detail: CaseDetailDTO | null
  subjects: CaseSubjectRelation[]
}>()

const emit = defineEmits<{
  (e: 'navigate', tab: string): void
}>()

const columns: WorkbenchTableColumn[] = [
  { key: 'index', label: '序号', width: '56px', align: 'center' },
  { key: 'subjectType', label: '主体类型', width: '96px' },
  { key: 'name', label: '主体名称 / 姓名', width: '180px' },
  { key: 'anchor', label: '统一代码 / 身份证号', width: '180px' },
  { key: 'roleLabel', label: '案件角色', width: '140px' },
  { key: 'contact', label: '联系电话', width: '110px' },
  { key: 'address', label: '住所地 / 住址' },
  { key: 'actions', label: '操作', width: '72px', align: 'center' },
]

const stageData = computed(() => parseObjectLike(props.detail?.stageData))
const presentationContext = computed(() => ({
  stageData: props.detail?.stageData,
  caseCategory: props.detail?.caseCategory || stageData.value.caseCategory,
  caseType: props.detail?.caseType,
  mainStatusCode: props.detail?.mainStatusCode,
  stageCode: props.detail?.stageCode,
}))
const useGenericPartySemantics = computed(() => usesGenericCaseSemantics(presentationContext.value))
const partyLabels = computed(() => resolveCasePartyLabels(presentationContext.value))

function contextualRoleLabel(subject: CaseSubjectRelation): string {
  const normalizedCode = subjectRoleCode(subject)
  if (useGenericPartySemantics.value) {
    if (['CLIENT', 'APPLICANT_EXECUTION'].includes(normalizedCode)) return partyLabels.value.primary
    if (['RESPONDENT', 'PERSON_SUBJECT_TO_EXECUTION'].includes(normalizedCode)) return partyLabels.value.opposite
  }

  const rawLabel = String((subject as any).caseRoleNameOverride || (subject as any).caseRoleName || (subject as any).roleLabel || '').trim()
  if (rawLabel && !/^[A-Z0-9_]+$/.test(rawLabel)) return rawLabel
  return formatSubjectRole((subject as any).procedureRoleCode || (subject as any).caseRoleCode || (subject as any).roleCode || (subject as any).roleInCase || (subject as any).role, { fallback: '' })
}

function buildRows(list: CaseSubjectRelation[]) {
  return list.map((subject, index) => ({
    safeRoleLabel: contextualRoleLabel(subject),
    id: (subject as any).relationId || (subject as any).subjectId || `${index}`,
    index: index + 1,
    subjectType: subjectTypeLabel((subject as any).subjectType || (subject as any).subjectTypeLv1),
    name: subjectName(subject),
    anchor: dash((subject as any).anchorId || (subject as any).idNumberMasked || (subject as any).idNumber || (subject as any).unifiedSocialCreditCode),
    roleLabel: dash(contextualRoleLabel(subject)),
    contact: dash((subject as any).contactMobile || (subject as any).contactPhone || subject.localContacts?.[0]?.value),
    address: dash((subject as any).caseSpecificAddress || (subject as any).address || subject.localAddresses?.[0]?.value),
  }))
}

const applicants = computed(() => props.subjects.filter((subject) => ['CLIENT', 'APPLICANT_EXECUTION'].includes(subjectRoleCode(subject))))
const respondents = computed(() => props.subjects.filter((subject) => ['RESPONDENT', 'PERSON_SUBJECT_TO_EXECUTION'].includes(subjectRoleCode(subject))))
const relatedParties = computed(() => props.subjects.filter((subject) => !['CLIENT', 'APPLICANT_EXECUTION', 'RESPONDENT', 'PERSON_SUBJECT_TO_EXECUTION'].includes(subjectRoleCode(subject))))

const applicantRows = computed(() => buildRows(applicants.value))
const respondentRows = computed(() => buildRows(respondents.value))
const relatedRows = computed(() => buildRows(relatedParties.value))
const applicantTitle = computed(() => `（一）${partyLabels.value.primary}`)
const respondentTitle = computed(() => `（二）${partyLabels.value.opposite}`)
</script>

<template>
  <WorkbenchSection id="wb-party-info" number-label="二、" title="当事人与关联主体信息" icon="👥" action-label="进入主体图谱" @action="emit('navigate', 'graph')">
    <div class="wbp-group">
      <h3 class="wbp-title">{{ applicantTitle }}</h3>
      <WorkbenchDataTable :columns="columns" :rows="applicantRows" empty-mode="blank">
        <template #cell-actions>
          <button class="wbp-action" type="button" @click="emit('navigate', 'graph')">查看</button>
        </template>
      </WorkbenchDataTable>
    </div>

    <div class="wbp-group">
      <h3 class="wbp-title">{{ respondentTitle }}</h3>
      <WorkbenchDataTable :columns="columns" :rows="respondentRows" empty-mode="blank">
        <template #cell-actions>
          <button class="wbp-action" type="button" @click="emit('navigate', 'graph')">查看</button>
        </template>
      </WorkbenchDataTable>
    </div>

    <div class="wbp-group">
      <h3 class="wbp-title">（三）关联主体</h3>
      <WorkbenchDataTable :columns="columns" :rows="relatedRows" empty-mode="blank">
        <template #cell-actions>
          <button class="wbp-action" type="button" @click="emit('navigate', 'graph')">查看</button>
        </template>
      </WorkbenchDataTable>
    </div>
  </WorkbenchSection>
</template>

<style scoped>
.wbp-group + .wbp-group {
  margin-top: 16px;
}

.wbp-title {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 700;
  color: var(--wb-text-body, #344054);
}

.wbp-action {
  min-height: 24px;
  padding: 0 8px;
  border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 6px;
  background: #fff;
  color: var(--wb-text-body, #344054);
  font-size: 12px;
  cursor: pointer;
}
</style>