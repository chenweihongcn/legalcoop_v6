<script setup lang="ts">
import { computed } from 'vue'
import type { CaseBattleCenterMemberDTO, CaseDetailDTO } from '../../../types/cases'
import type { FundSummary } from '../../../api/funds'
import type { CaseSubjectRelation } from '../../../types/subjects'
import { resolveCaseAmountSummary } from '../../../utils/case-amount-summary'
import { getCourtLabel, inferCaseBusinessDomain, resolveCaseAmountLabel, resolveCaseCategoryDisplay, sanitizeCaseDisplayName, usesGenericCaseSemantics } from '../../../utils/case-display-semantics'
import WorkbenchSection from './WorkbenchSection.vue'
import {
  dash,
  formatDate,
  formatMoney,
  joinNames,
  parseObjectLike,
  pickText,
  riskLabel,
  subjectName,
  subjectRoleCode,
  summarizeCaseTeam,
} from './workbenchShared'

type BaseInfoCellTone = 'default' | 'primary' | 'danger' | 'success'
type BaseInfoCellVariant = 'default' | 'code' | 'amount'

interface BaseInfoCell {
  label: string
  value: string
  span?: number
  tone?: BaseInfoCellTone
  variant?: BaseInfoCellVariant
}

const props = defineProps<{
  detail: CaseDetailDTO | null
  fundSummary: FundSummary | null
  subjects: CaseSubjectRelation[]
  teamMembers?: CaseBattleCenterMemberDTO[]
}>()

const emit = defineEmits<{
  (e: 'navigate', tab: string): void
}>()

const applicants = computed(() => props.subjects.filter((subject) => ['CLIENT', 'APPLICANT_EXECUTION'].includes(subjectRoleCode(subject))))

function uniqueText(...values: unknown[]): string[] {
  return Array.from(new Set(values
    .map((value) => String(value || '').trim())
    .filter(Boolean)))
}

function executionDocTypeLabel(value?: unknown): string {
  const code = String(value || '').trim().toUpperCase()
  const labels: Record<string, string> = {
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
  }
  return labels[code] || ''
}

function joinSummary(...values: unknown[]): string {
  return uniqueText(...values).join(' ')
}

const stageData = computed(() => parseObjectLike(props.detail?.stageData))
const clientInfo = computed(() => parseObjectLike(stageData.value.clientInfo))
const stageConfig = computed(() => parseObjectLike(stageData.value.config))
const agencyModel = computed(() => parseObjectLike(stageData.value.agencyModel))
const intakeSnapshot = computed(() => parseObjectLike(stageData.value.intakeSnapshot))
const intakeFallback = computed(() => parseObjectLike(stageData.value.intakeFallback))
const intakeConfig = computed(() => parseObjectLike(intakeSnapshot.value.config))
const importData = computed(() => parseObjectLike(intakeSnapshot.value.importData))
const executionBasisStageData = computed(() => parseObjectLike(stageData.value.executionBasis))
const detailLegalBasis = computed(() => parseObjectLike(props.detail?.legalBasis))
const stageLegalBasis = computed(() => parseObjectLike(stageData.value.legalBasis))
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
const institutionLabel = computed(() => useGenericDocumentSemantics.value ? getCourtLabel(businessDomain.value) : '执行机构')
const basisLabel = computed(() => useGenericDocumentSemantics.value ? '关联文书' : '执行依据')
const summaryAmountLabel = computed(() => useGenericDocumentSemantics.value ? resolveCaseAmountLabel(presentationContext.value) : '标的总额')

const categoryLabel = computed(() => {
  const detail = props.detail
  if (!detail) return ''
  const stageData = parseObjectLike(detail.stageData)
  return resolveCaseCategoryDisplay({
    caseCategory: detail.caseCategory,
    caseType: detail.caseType,
    workflowType: stageData.caseCategory,
    procedureType: stageData.procedureType,
    legacyType: stageData.legacyType,
  }) || ''
})

const title = computed(() => sanitizeCaseDisplayName(props.detail?.caseName) || '')
const teamDisplay = computed(() => summarizeCaseTeam(props.detail?.managerLawyer, props.teamMembers || []))
const importedLawyerDisplay = computed(() => ({
  source: pickText(importData.value.sourceLawyerName),
  manager: pickText(importData.value.managerLawyerName, importData.value.supervisingLawyerName),
  lead: pickText(importData.value.leadLawyerName),
}))

const clientDisplay = computed(() => pickText(
  clientInfo.value.clientName,
  props.detail?.clientName,
  joinNames(applicants.value.map(subjectName)),
))

const managerLawyerDisplay = computed(() => pickText(
  teamDisplay.value.managerLawyer,
  importedLawyerDisplay.value.manager,
  props.detail?.managerLawyer,
))

const leadLawyerDisplay = computed(() => pickText(
  teamDisplay.value.primaryLawyer,
  importedLawyerDisplay.value.lead,
  props.detail?.managerLawyer,
))

const sourceLawyerDisplay = computed(() => pickText(
  props.detail?.caseDeveloper,
  importedLawyerDisplay.value.source,
))

const executionInstitutionDisplay = computed(() => pickText(
  detailLegalBasis.value.makingCourt,
  detailLegalBasis.value.issuingOrg,
  stageLegalBasis.value.makingCourt,
  stageLegalBasis.value.issuingOrg,
  executionBasisStageData.value.makingCourt,
  executionBasisStageData.value.issuingOrg,
  importData.value.executionBasisOrg,
  stageData.value.executionInstitution,
  stageData.value.executionOrg,
  props.detail?.filingCourt,
))

const executionBasisDisplay = computed(() => {
  const rawDocType = pickText(
    detailLegalBasis.value.docType,
    detailLegalBasis.value.documentType,
    props.detail?.executionBasisType,
    props.detail?.executionBasisDocType,
    props.detail?.creditorDocType,
    stageLegalBasis.value.docType,
    stageLegalBasis.value.documentType,
    executionBasisStageData.value.docType,
    executionBasisStageData.value.documentType,
    executionBasisStageData.value.creditorDocType,
    stageData.value.creditorDocType,
    props.detail?.triggerDocType,
  )
  const docTypeText = pickText(
    detailLegalBasis.value.docTypeLabel,
    props.detail?.executionBasisTypeLabel,
    props.detail?.executionBasisDocTypeLabel,
    stageLegalBasis.value.docTypeLabel,
    importData.value.executionBasisTypeLabel,
    executionDocTypeLabel(rawDocType),
  )
  const docName = pickText(
    detailLegalBasis.value.docName,
    props.detail?.executionBasisName,
    stageLegalBasis.value.docName,
    executionBasisStageData.value.docName,
  )
  const docNo = pickText(
    detailLegalBasis.value.docNo,
    props.detail?.executionBasisNo,
    props.detail?.triggerDocNo,
    stageLegalBasis.value.docNo,
    executionBasisStageData.value.docNo,
    importData.value.executionBasisNo,
  )
  return joinSummary(docTypeText, docName, docNo)
})

const amountSummary = computed(() => resolveCaseAmountSummary(props.detail))
const principalAmount = computed(() => amountSummary.value.principalAmount)
const interestAmount = computed(() => amountSummary.value.interestAmount)
const penaltyAmount = computed(() => amountSummary.value.penaltyAmount)
const delayInterestAmount = computed(() => amountSummary.value.delayInterestAmount)
const otherFeeAmount = computed(() => amountSummary.value.otherFeeAmount)
const totalAmount = computed(() => amountSummary.value.executionTotalAmount)

const rows = computed<BaseInfoCell[][]>(() => [
  [
    { label: '案件编号', value: dash(props.detail?.caseNo), variant: 'code' },
    { label: '案件名称', value: title.value, span: 3 },
    { label: '案件类型', value: categoryLabel.value },
  ],
  [
    { label: '委托人', value: clientDisplay.value, span: 2 },
    { label: '主管律师', value: managerLawyerDisplay.value },
    { label: '主办律师', value: leadLawyerDisplay.value },
    { label: '案源律师', value: sourceLawyerDisplay.value },
  ],
  [
    { label: institutionLabel.value, value: executionInstitutionDisplay.value, span: 2 },
    { label: basisLabel.value, value: executionBasisDisplay.value, span: 3 },
  ],
  [
    { label: '收案时间', value: formatDate(props.detail?.intakeDate || props.detail?.createdAt) },
    { label: '金额基准日', value: formatDate(amountSummary.value.calculationBaseDate) },
    { label: '风险等级', value: riskLabel(props.detail?.riskLevel) },
    { label: summaryAmountLabel.value, value: formatMoney(totalAmount.value), span: 2, tone: 'primary', variant: 'amount' },
  ],
  [
    { label: '本金', value: formatMoney(principalAmount.value), variant: 'amount' },
    { label: '利息', value: formatMoney(interestAmount.value), variant: 'amount' },
    { label: '违约金', value: formatMoney(penaltyAmount.value), variant: 'amount' },
    { label: '迟延履行利息', value: formatMoney(delayInterestAmount.value), variant: 'amount' },
    { label: '其他费用', value: formatMoney(otherFeeAmount.value), variant: 'amount' },
  ],
])

function pairClasses(cell: BaseInfoCell): string[] {
  const classes = ['wbb-pair']
  if (cell.variant === 'amount') classes.push('wbb-pair--amount')
  if (cell.variant === 'code') classes.push('wbb-pair--code')
  return classes
}

function pairStyle(cell: BaseInfoCell): Record<string, string> {
  return {
    gridColumn: `span ${cell.span ?? 1}`,
  }
}

function valueClasses(cell: BaseInfoCell): string[] {
  return cell.tone && cell.tone !== 'default'
    ? ['wbb-value', `wbb-value--${cell.tone}`]
    : ['wbb-value']
}
</script>

<template>
  <WorkbenchSection id="wb-base-info" number-label="一、" title="案件基础信息" icon="ℹ" action-label="查看案件图谱" @action="emit('navigate', 'graph')">
    <div class="wbb-wrap">
      <div v-for="(row, rowIndex) in rows" :key="rowIndex" class="wbb-row">
        <div v-for="(cell, cellIndex) in row" :key="`${rowIndex}-${cellIndex}`" :class="pairClasses(cell)" :style="pairStyle(cell)">
          <div class="wbb-label">{{ cell.label }}</div>
          <div :class="valueClasses(cell)">{{ cell.value }}</div>
        </div>
      </div>
    </div>
  </WorkbenchSection>
</template>

<style scoped>
.wbb-wrap {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 8px;
  overflow: hidden;
  background: var(--wb-content-surface, #ffffff);
}

.wbb-row {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  min-width: 0;
}

.wbb-row + .wbb-row {
  border-top: 1px solid var(--wb-border, #e4e7ec);
}

.wbb-pair {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(98px, 108px) minmax(0, 1fr);
  background: var(--wb-content-surface, #ffffff);
}

.wbb-pair + .wbb-pair {
  border-left: 1px solid var(--wb-border, #e4e7ec);
}

.wbb-label,
.wbb-value {
  min-width: 0;
  min-height: 56px;
  padding: 11px 14px;
  font-size: 13px;
  line-height: 1.5;
}

.wbb-label {
  display: flex;
  align-items: center;
  background: var(--wb-head-bg, #f2f4f7);
  color: var(--wb-text-body, #344054);
  font-weight: 600;
  font-size: 12px;
  letter-spacing: var(--letter-spacing-label, 0.05px);
  border-right: 1px solid var(--wb-border, #e4e7ec);
  overflow-wrap: anywhere;
}

.wbb-value {
  display: flex;
  align-items: center;
  color: var(--wb-text-body, #344054);
  overflow-wrap: anywhere;
  word-break: break-word;
}

.wbb-value:empty::after {
  content: '\00a0';
}

.wbb-pair--code .wbb-value {
  font-family: 'Manrope', 'Consolas', monospace;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
}

.wbb-pair--amount .wbb-value {
  justify-content: flex-end;
  text-align: right;
  font-family: 'Manrope', 'Consolas', monospace;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.wbb-value--primary {
  color: var(--wb-primary, #0f4c81);
  font-weight: 700;
}

.wbb-value--danger {
  color: var(--wb-danger, #de350b);
  font-weight: 700;
}

.wbb-value--success {
  color: var(--wb-success, #00875a);
  font-weight: 700;
}

@media (max-width: 900px) {
  .wbb-row {
    grid-template-columns: 1fr;
  }

  .wbb-row + .wbb-row {
    border-top: none;
  }

  .wbb-pair {
    grid-column: 1 / -1 !important;
  }

  .wbb-pair + .wbb-pair {
    border-left: none;
    border-top: 1px solid var(--wb-border, #e4e7ec);
  }

  .wbb-row + .wbb-row .wbb-pair:first-child {
    border-top: 1px solid var(--wb-border, #e4e7ec);
  }
}

@media (max-width: 640px) {
  .wbb-pair {
    grid-template-columns: 1fr;
  }

  .wbb-label {
    border-right: none;
    border-bottom: 1px solid var(--wb-border, #e4e7ec);
  }

  .wbb-label,
  .wbb-value {
    min-height: 0;
  }

  .wbb-pair--amount .wbb-value {
    justify-content: flex-start;
    text-align: left;
    white-space: normal;
  }
}
</style>