<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import EngineConfigCard from './EngineConfigCard.vue'
import {
  getEngineAgencyMatter,
  getEngineAgencyStage,
  mapCurrentProcedureNodeToLegacyCompat,
  normalizeEngineCaseType,
  resolveEngineAgencyScope,
} from '../../types/case-engine'
import type {
  CaseType,
  CurrentProcedureNode,
  EngineConfigState,
  StageOption,
  ItemOption,
  ComboRule,
} from '../../types/case-engine'

const props = withDefaults(defineProps<{
  value: EngineConfigState
  stageOptions?: StageOption[]
  mainItemOptions?: ItemOption[]
  subItemOptions?: ItemOption[]
  comboRules?: ComboRule[]
  loading?: boolean
  readonly?: boolean
}>(), {
  stageOptions: () => [],
  mainItemOptions: () => [],
  subItemOptions: () => [],
  comboRules: () => [],
  loading: false,
  readonly: false,
})

const emit = defineEmits<{
  change: [next: EngineConfigState]
  continue: []
}>()

type ConfigUiStep = 'STEP1' | 'STEP2' | 'STEP3'

// ── Computed ──
const caseTypeCards = [
  { code: 'FULL_PROCESS' as CaseType, title: '全流程代理', description: '覆盖前端处置、程序推进到执行回款的全链路代理场景', icon: '⟳', tags: ['全链路', '连续推进'] },
  { code: 'STAGE_PROCESS' as CaseType, title: '阶段代理', description: '按当前办理阶段启动，适用于从某一阶段切入的代理场景', icon: '◫', tags: ['阶段切入', '标准建档'] },
  { code: 'MATTER_PROCESS' as CaseType, title: '单一事项', description: '仅选择 1 个可建档主事项作为案件唯一分类，完成即结案', icon: '◎', tags: ['可建档主事项', '唯一归类'] },
]

// intakeModeCards removed — 统一字段集，不再区分建档深度

const selectedCaseType = computed(() => normalizeEngineCaseType(props.value.caseType))
const resolvedAgencyScope = computed(() => resolveEngineAgencyScope(props.value))
const showItems = computed(() => selectedCaseType.value === 'MATTER_PROCESS' && !!props.value.currentProcedureNode)

const currentProcedureNodeCards = computed(() => {
  const isFullProcess = selectedCaseType.value === 'FULL_PROCESS'
  const isMatterProcess = selectedCaseType.value === 'MATTER_PROCESS'
  return [
    {
      code: 'FRONTEND_ACTIVE' as CurrentProcedureNode,
      title: '前端处置 / 尚未立案',
      description: '案件已收案，正在发函、谈判、材料整理、证据补强或立案准备，尚未进入正式程序。',
      icon: '◌',
      tags: ['前端处置', '不强制执行依据'],
      disabled: false,
      disabledReason: undefined,
    },
    {
      code: 'NONLITIGATION_ACTIVE' as CurrentProcedureNode,
      title: '非诉程序中',
      description: '案件已经进入支付令、司法确认、实现担保物权或公证赋强等正式非诉程序，但尚未形成可申请执行的执行依据。',
      icon: '◇',
      tags: ['正式非诉程序', '不强制执行依据'],
      disabled: isMatterProcess,
      disabledReason: isMatterProcess
        ? '事项代理本轮仍走“专项服务中 / 无独立程序节点”，暂不开放“非诉程序中”。'
        : undefined,
    },
    {
      code: 'LITIGATION_ACTIVE' as CurrentProcedureNode,
      title: '诉讼中',
      description: '案件已经进入正式诉讼程序；后续形成执行依据后，可在案件详情中继续管理执前准备与执行推进。',
      icon: '△',
      tags: ['正式诉讼程序', '不强制执行依据'],
      disabled: isMatterProcess,
      disabledReason: isMatterProcess
        ? '事项代理本轮仍走“专项服务中 / 无独立程序节点”，暂不开放“诉讼中”。'
        : undefined,
    },
    {
      code: 'ARBITRATION_ACTIVE' as CurrentProcedureNode,
      title: '仲裁中',
      description: '案件已经被仲裁机构正式受理，并正在推进正式仲裁程序；仲裁裁决或仲裁调解生效前，不等于已具备执行依据。',
      icon: '⬠',
      tags: ['正式仲裁程序', '不强制执行依据'],
      disabled: isMatterProcess,
      disabledReason: isMatterProcess
        ? '事项代理本轮仍走“专项服务中 / 无独立程序节点”，暂不开放“仲裁中”。'
        : undefined,
    },
    {
      code: 'PRE_EXECUTION_READY' as CurrentProcedureNode,
      title: '已具执行条件，待申请执行',
      description: '已有可申请执行的生效法律文书或具有强制执行效力的文书，尚未执行立案。',
      icon: '⇢',
      tags: ['执行依据', '待申请执行'],
      disabled: false,
      disabledReason: undefined,
    },
    {
      code: 'EXECUTION_ACTIVE' as CurrentProcedureNode,
      title: '已进入执行程序',
      description: '已经申请执行、执行立案或正在推进执行，需要记录执行法院、执行案号和执行进展。',
      icon: '⚑',
      tags: ['执行程序', '执行法院 / 执行案号'],
      disabled: false,
      disabledReason: undefined,
    },
    {
      code: 'SPECIAL_SERVICE_ACTIVE' as CurrentProcedureNode,
      title: '专项服务中 / 无独立程序节点',
      description: '仅办理律师函、文书起草、谈判、财产调查、专项调查等具体事项，不对应独立司法程序节点。',
      icon: '⋄',
      tags: isMatterProcess ? ['事项代理推荐', '不强制 proceeding'] : ['事项代理推荐'],
      disabled: isFullProcess,
      disabledReason: isFullProcess
        ? '专项服务通常属于事项代理，请改选“事项代理”，或选择“前端处置 / 尚未立案”。'
        : undefined,
    },
  ]
})

const showExecutionStagePreset = computed(() => resolvedAgencyScope.value === 'STAGE_PROCESS' && props.value.currentProcedureNode === 'EXECUTION_ACTIVE')
const selectedExecutionStagePreset = computed(() => {
  const currentStage = String(getEngineAgencyStage(props.value) || '').trim().toUpperCase()
  return currentStage === 'POST_TERMINATION_THIS_TIME_MANAGING'
    ? 'POST_TERMINATION_THIS_TIME_MANAGING'
    : 'FIRST_ENFORCEMENT'
})
const executionStagePresetCards = [
  {
    code: 'FIRST_ENFORCEMENT',
    title: '首次执行案件',
    description: '默认执行入口，适用于已经进入法院执行程序并处于首次执行推进中的案件。',
    icon: '⚑',
    tags: ['默认执行入口', '继续执行依据摘要'],
  },
  {
    code: 'POST_TERMINATION_THIS_TIME_MANAGING',
    title: '终本续管案件',
    description: '外部新收的终本续管案件。底层仍是 EXECUTION_ACTIVE，只把执行内部主状态切到终本续管。',
    icon: '↺',
    tags: ['执行内预设', '同时进入 execution / terminated'],
  },
]

const selectedProcedureNodeDescription = computed(() => {
  if (props.value.currentProcedureNode === 'NONLITIGATION_ACTIVE') {
    return '当前以正式非诉程序推进为主，不强制执行依据、执行法院或执行案号。'
  }
  if (props.value.currentProcedureNode === 'LITIGATION_ACTIVE') {
    return '当前以正式诉讼程序推进为主，不强制执行依据、执行法院或执行案号；后续形成执行依据后，可在案件详情中继续管理执前准备与执行推进。'
  }
  if (props.value.currentProcedureNode === 'ARBITRATION_ACTIVE') {
    return '当前以正式仲裁程序推进为主，不强制执行依据、执行法院或执行案号；仲裁裁决或仲裁调解生效且工作目标转为申请法院执行准备时，再进入“已具执行条件，待申请执行”。'
  }
  if (props.value.currentProcedureNode === 'PRE_EXECUTION_READY') {
    return '下一步会展示执行依据摘要字段，但不会要求执行法院和执行案号。'
  }
  if (props.value.currentProcedureNode === 'EXECUTION_ACTIVE') {
    if (selectedExecutionStagePreset.value === 'POST_TERMINATION_THIS_TIME_MANAGING') {
      return '终本续管仍按执行案件建档，不会新增 currentProcedureNode；提交时会保持 EXECUTION_ACTIVE，并将执行法院和执行案号作为当前轻量预设的硬锚点。'
    }
    return '下一步会展示执行依据摘要，并允许录入执行法院和执行案号。'
  }
  if (props.value.currentProcedureNode === 'SPECIAL_SERVICE_ACTIVE' && selectedCaseType.value === 'MATTER_PROCESS') {
    return '事项代理下推荐先选择专项服务节点，再确定唯一主事项。'
  }
  return ''
})

const mainItemSelectionCap = 1
const selectedMainItems = computed(() => {
  const agencyMatter = getEngineAgencyMatter(props.value)
  const items = agencyMatter
    ? [agencyMatter]
    : Array.isArray(props.value.mainItemCodes) && props.value.mainItemCodes.length > 0
      ? props.value.mainItemCodes
      : [props.value.mainItemCode, ...(props.value.subItemCodes || [])]
        .filter((code): code is string => !!code)
  return Array.from(new Set(items))
})
const mainItemSelectionFull = computed(() => selectedMainItems.value.length >= mainItemSelectionCap)
const isMainItemSelected = (code: string) => selectedMainItems.value.includes(code)

function resolveCurrentUiStep(): ConfigUiStep {
  if (!selectedCaseType.value) return 'STEP1'
  if (showItems.value) return 'STEP3'
  return 'STEP2'
}

const activeUiStep = ref<ConfigUiStep>(resolveCurrentUiStep())

watch([selectedCaseType, showItems], ([caseType, itemsVisible]) => {
  if (!caseType) {
    activeUiStep.value = 'STEP1'
    return
  }
  if (activeUiStep.value === 'STEP1') return
  activeUiStep.value = itemsVisible ? 'STEP3' : 'STEP2'
}, { immediate: true })

const showStep1 = computed(() => activeUiStep.value === 'STEP1')
const showStep2 = computed(() => !!selectedCaseType.value && (activeUiStep.value === 'STEP2' || activeUiStep.value === 'STEP3'))
const showStep3 = computed(() => showItems.value && activeUiStep.value === 'STEP3')

const isComplete = computed(() => {
  if (!resolvedAgencyScope.value) return false
  if (!props.value.currentProcedureNode) return false
  if (resolvedAgencyScope.value === 'MATTER_PROCESS' && !getEngineAgencyMatter(props.value)) return false
  return true
})

function isStateComplete(state: EngineConfigState) {
  const agencyScope = resolveEngineAgencyScope(state)
  if (!agencyScope) return false
  if (!state.currentProcedureNode) return false
  if (agencyScope === 'MATTER_PROCESS') return !!getEngineAgencyMatter(state)
  return true
}

// ── Handlers ──
function patch(partial: Partial<EngineConfigState>) {
  emit('change', { ...props.value, ...partial })
}

function returnToCaseTypeStep() {
  if (props.readonly || !selectedCaseType.value) return
  activeUiStep.value = 'STEP1'
}

function resolveResumeStep(caseType: CaseType | ''): ConfigUiStep {
  if (!caseType) return 'STEP1'
  if (caseType === 'MATTER_PROCESS' && !!props.value.currentProcedureNode) return 'STEP3'
  return 'STEP2'
}

function selectCaseType(code: string) {
  if (props.readonly) return
  const nextCaseType = normalizeEngineCaseType(code)
  const prevCaseType = selectedCaseType.value
  if (!nextCaseType) return
  if (prevCaseType === nextCaseType) {
    activeUiStep.value = resolveResumeStep(nextCaseType)
    return
  }
  const shouldResetMatterSelection = prevCaseType === 'MATTER_PROCESS' || nextCaseType === 'MATTER_PROCESS'
  activeUiStep.value = 'STEP2'
  patch({
    caseType: nextCaseType,
    currentProcedureNode: undefined,
    currentTrackCode: undefined,
    executionProcedureStatus: undefined,
    baseStatus: undefined,
    agencyStage: undefined,
    processEntryStage: undefined,
    agencyMatter: shouldResetMatterSelection ? undefined : props.value.agencyMatter,
    mainItemCodes: shouldResetMatterSelection ? [] : props.value.mainItemCodes,
    mainItemCode: shouldResetMatterSelection ? undefined : props.value.mainItemCode,
    subItemCodes: shouldResetMatterSelection ? [] : props.value.subItemCodes,
    intakeMode: undefined,
  })
}

function selectCurrentProcedureNode(code: string) {
  if (props.readonly) return
  const agencyScope = selectedCaseType.value || resolvedAgencyScope.value
  const blockedByScope = (agencyScope === 'FULL_PROCESS' && code === 'SPECIAL_SERVICE_ACTIVE')
    || (agencyScope === 'MATTER_PROCESS' && (code === 'NONLITIGATION_ACTIVE' || code === 'LITIGATION_ACTIVE' || code === 'ARBITRATION_ACTIVE'))
  if (blockedByScope) return
  const compat = mapCurrentProcedureNodeToLegacyCompat({
    agencyScope,
    currentProcedureNode: code as CurrentProcedureNode,
    currentTrackCode: props.value.currentTrackCode,
    executionProcedureStatus: props.value.executionProcedureStatus,
    agencyStage: props.value.agencyStage,
    processEntryStage: props.value.processEntryStage,
    agencyMatter: getEngineAgencyMatter(props.value),
  })
  const nextState: EngineConfigState = {
    ...props.value,
    currentProcedureNode: code as CurrentProcedureNode,
    currentTrackCode: compat.currentTrackCode,
    executionProcedureStatus: compat.executionProcedureStatus,
    baseStatus: compat.baseStatus,
    agencyStage: compat.agencyStage,
    processEntryStage: compat.agencyStage,
    intakeMode: 'STANDARD',
  }
  activeUiStep.value = agencyScope === 'MATTER_PROCESS' ? 'STEP3' : 'STEP2'
  emit('change', nextState)
  if (isStateComplete(nextState) && !props.loading) {
    emit('continue')
  }
}

function selectMainItem(code: string) {
  if (props.readonly) return
  const next = selectedMainItems.value.includes(code) ? [] : [code]
  const nextState: EngineConfigState = {
    ...props.value,
    agencyMatter: next[0],
    mainItemCodes: next,
    mainItemCode: next[0],
    subItemCodes: [],
    intakeMode: next.length > 0 ? 'STANDARD' : undefined,
  }
  emit('change', nextState)
  if (next.length > 0 && isStateComplete(nextState) && !props.loading) {
    emit('continue')
  }
}

function selectExecutionStagePreset(code: string) {
  if (props.readonly || !showExecutionStagePreset.value) return
  const compat = mapCurrentProcedureNodeToLegacyCompat({
    agencyScope: 'STAGE_PROCESS',
    currentProcedureNode: 'EXECUTION_ACTIVE',
    currentTrackCode: props.value.currentTrackCode,
    executionProcedureStatus: props.value.executionProcedureStatus,
    agencyStage: code,
    processEntryStage: code,
    agencyMatter: getEngineAgencyMatter(props.value),
  })
  const nextState: EngineConfigState = {
    ...props.value,
    currentProcedureNode: 'EXECUTION_ACTIVE',
    currentTrackCode: compat.currentTrackCode,
    executionProcedureStatus: compat.executionProcedureStatus,
    baseStatus: compat.baseStatus,
    agencyStage: compat.agencyStage,
    processEntryStage: compat.agencyStage,
    intakeMode: 'STANDARD',
  }
  emit('change', nextState)
  if (isStateComplete(nextState) && !props.loading) {
    emit('continue')
  }
}

// selectIntakeMode removed — intakeMode auto-set to STANDARD
</script>

<template>
  <div class="engine-config-panel" :class="{ readonly }">
    <!-- Step 1: Case Type -->
    <section v-if="showStep1" class="config-section">
      <h2 class="config-section__title">
        <span class="config-section__step">1</span>
        确定建档通道
      </h2>
      <p class="config-section__desc">选择当前案件的唯一代理模型：全流程、阶段代理，或单一事项。</p>
      <div class="config-section__grid config-section__grid--2col">
        <EngineConfigCard
          v-for="card in caseTypeCards"
          :key="card.code"
          :code="card.code"
          :title="card.title"
          :description="card.description"
          :icon="card.icon"
          :tags="card.tags"
          :selected="value.caseType === card.code"
          @select="selectCaseType"
        />
      </div>
    </section>

    <Transition name="waterfall">
      <section v-if="showStep2" class="config-section">
        <div class="config-section__heading">
          <h2 class="config-section__title">
            <span class="config-section__step">2</span>
            选择当前程序节点
          </h2>
          <button v-if="!readonly" type="button" class="config-section__back-link" @click="returnToCaseTypeStep">
            修改建档通道
          </button>
        </div>
        <p class="config-section__desc">先用当前程序节点表达案件此刻所处位置，旧字段会由前端兼容派生，避免再把“执行依据状态”挂在代理范围下面。</p>
        <div class="config-section__grid config-section__grid--2col">
          <EngineConfigCard
            v-for="item in currentProcedureNodeCards"
            :key="item.code"
            :code="item.code"
            :title="item.title"
            :description="item.description"
            :icon="item.icon"
            :tags="item.tags"
            :selected="value.currentProcedureNode === item.code"
            :disabled="item.disabled"
            :disabled-reason="item.disabledReason"
            @select="selectCurrentProcedureNode"
          />
        </div>
        <p v-if="selectedProcedureNodeDescription" class="config-section__hint">{{ selectedProcedureNodeDescription }}</p>
        <div v-if="showExecutionStagePreset" class="config-section__preset config-section--sub">
          <div class="config-section__preset-heading">
            <div class="config-section__preset-title">执行阶段预设</div>
            <p class="config-section__preset-desc">终本续管属于执行链内部状态，不会新增程序节点；这里只切换执行内部主状态。</p>
          </div>
          <div class="config-section__grid config-section__grid--2col">
            <EngineConfigCard
              v-for="preset in executionStagePresetCards"
              :key="preset.code"
              :code="preset.code"
              :title="preset.title"
              :description="preset.description"
              :icon="preset.icon"
              :tags="preset.tags"
              :selected="selectedExecutionStagePreset === preset.code"
              @select="selectExecutionStagePreset"
            />
          </div>
          <p class="config-section__hint">终本续管案件提交后仍会保持 EXECUTION_ACTIVE，并继续同时进入 execution 与 terminated 视图。</p>
        </div>
      </section>
    </Transition>

    <!-- Step 2b: Single matter → intake main matter -->
    <Transition name="waterfall">
      <section v-if="showStep3" class="config-section">
        <h2 class="config-section__title">
          <span class="config-section__step">3</span>
          选取可建档主事项
        </h2>
        <p class="config-section__desc">只能选择 1 项平台标准事项中的可建档主事项作为案件唯一分类（已选 {{ selectedMainItems.length }}/{{ mainItemSelectionCap }}）。</p>
        <div v-if="mainItemOptions.length === 0" class="config-section__empty-hint">
          当前未读取到可用可建档主事项，请先检查「字典体系 -> 事项字典」中的平台标准目录是否已初始化。
        </div>
        <div v-else class="config-section__grid config-section__grid--2col">
          <EngineConfigCard
            v-for="item in mainItemOptions"
            :key="item.code"
            :code="item.code"
            :title="item.name"
            :description="item.desc"
            :icon="item.icon"
            :tags="item.tags"
            :selected="isMainItemSelected(item.code)"
            :disabled="item.disabled || (!isMainItemSelected(item.code) && mainItemSelectionFull)"
            :disabled-reason="item.disabled ? item.reason : (mainItemSelectionFull ? '只能选择 1 项事项' : undefined)"
            @select="selectMainItem"
          />
        </div>
      </section>
    </Transition>

    <!-- Step 3 (intakeMode) removed — 统一字段集不再需要建档深度选择 -->
  </div>
</template>

<style scoped>
.engine-config-panel {
  max-width: 1360px;
  width: 100%;
  margin: 0 auto;
  background: var(--surface-container-low, #f0f3ff);
  padding: 12px;
  border-radius: 6px;
}

.engine-config-panel.readonly {
  pointer-events: none;
  opacity: 0.65;
}

.config-section {
  margin-bottom: 10px;
  background: var(--surface-container-lowest, #ffffff);
  padding: 12px;
  border-radius: 6px;
}

.config-section--sub {
  margin-left: 28px;
  padding-left: 16px;
  border-left: 3px solid var(--brand-primary-weak, #ede9fe);
}

.config-section__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.config-section__title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary, #0f172a);
  margin: 0 0 4px;
}

.config-section__desc {
  font-size: 12px;
  color: var(--text-secondary, #94a3b8);
  margin: 0 0 16px;
  padding-left: 0;
}

.config-section__back-link {
  border: none;
  background: transparent;
  padding: 0;
  color: var(--primary, #0037d0);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.config-section__back-link:hover {
  color: var(--primary, #0037d0);
  text-decoration: underline;
}

.config-section__back-link:focus-visible {
  outline: 2px solid rgba(0, 55, 208, 0.18);
  outline-offset: 2px;
  border-radius: 4px;
}

.config-section__hint {
  margin: 12px 0 0;
  font-size: 12px;
  color: var(--text-secondary, #64748b);
}

.config-section__preset {
  margin-top: 14px;
}

.config-section__preset-heading {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-bottom: 12px;
}

.config-section__preset-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary, #0f172a);
}

.config-section__preset-desc {
  margin: 0;
  font-size: 12px;
  color: var(--text-secondary, #64748b);
}

.config-section__empty-hint {
  margin-left: 0;
  padding: 12px 14px;
  border: 1px dashed rgba(196, 197, 217, 0.35);
  border-radius: 6px;
  color: var(--text-secondary, #64748b);
  font-size: 12px;
  background: var(--surface, #f9f9ff);
}

.config-section__step {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--primary, #0037d0);
  color: #fff;
  font-size: 14px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.config-section__step.sub-step {
  background: var(--surface-container-high, #dfe8ff);
  color: var(--primary, #0037d0);
  font-size: 12px;
}

.config-section__grid {
  display: grid;
  gap: 10px;
}

.config-section__grid--2col {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.config-section__grid--3col {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

/* Sub-item checkbox cards */
.sub-item-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 16px;
  border: 2px solid var(--border-default, #e2e8f0);
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.18s;
  background: var(--bg-panel, #ffffff);
}

.sub-item-card:hover {
  border-color: rgba(109, 40, 217, 0.3);
}

.sub-item-card--selected {
  border-color: var(--brand-primary, #6d28d9);
  background: var(--brand-primary-weak, #ede9fe);
}

.sub-item-card--disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.sub-item-card__check {
  margin-top: 2px;
  flex-shrink: 0;
}

.check-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 4px;
  background: var(--brand-primary, #6d28d9);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
}

.check-empty {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 4px;
  border: 2px solid var(--border-default, #e2e8f0);
  color: transparent;
  font-size: 12px;
}

.sub-item-card__body {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sub-item-card__name {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary, #0f172a);
}

.sub-item-card__desc {
  font-size: 12px;
  color: var(--text-secondary, #94a3b8);
}

/* Waterfall transition */
.waterfall-enter-active {
  transition: all 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.waterfall-leave-active {
  transition: all 0.12s ease-in;
}

.waterfall-enter-from {
  opacity: 0;
  transform: translateY(16px);
}

.waterfall-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

@media (max-width: 640px) {
  .config-section__heading {
    flex-direction: column;
    align-items: flex-start;
  }

  .config-section__grid--2col,
  .config-section__grid--3col {
    grid-template-columns: 1fr;
  }

  .config-section--sub {
    margin-left: 0;
    padding-left: 12px;
  }
}
</style>
