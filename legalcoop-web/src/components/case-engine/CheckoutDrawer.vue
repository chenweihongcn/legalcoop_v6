<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { EngineConfigState, SubmitIntent, ValidationItem } from '../../types/case-engine'
import { getStageLabel } from '../../config/caseTypeLabels'

const props = defineProps<{
  visible: boolean
  summary: {
    config: EngineConfigState
    basic: Record<string, unknown>
    parties: Record<string, unknown>
    business: Record<string, unknown>
  }
  validationItems: ValidationItem[]
  riskHints: string[]
  taskPreview: { total: number; templates: string[] }
  quota: { currentUsed: number; total: number; willConsume: number }
  defaultIntent: SubmitIntent
}>()

const emit = defineEmits<{
  submit: [intent: SubmitIntent]
  back: []
}>()

const selectedIntent = ref<SubmitIntent>(props.defaultIntent)

/* Validation grouping */
const validationErrors = computed(() => props.validationItems.filter(v => v.severity === 'error'))
const validationWarnings = computed(() => props.validationItems.filter(v => v.severity === 'warning'))
const hasBlockingErrors = computed(() => validationErrors.value.length > 0)
const isMatterProcess = computed(() => props.summary.config.caseType === 'MATTER_PROCESS')

const intentOptions = computed(() => {
  if (!isMatterProcess.value) {
    return [
      { code: 'GO_BATTLE_CENTER' as SubmitIntent, label: '建档并进入作战中心', primary: true, icon: '🏠' },
      { code: 'CONTINUE_APPEND' as SubmitIntent, label: '建档并继续补录', primary: false, icon: '✏️' },
      { code: 'RETURN_LIST' as SubmitIntent, label: '建档并返回列表', primary: false, icon: '📄' },
    ]
  }
  return [
    { code: 'GO_MATTER_PANEL' as SubmitIntent, label: '建档并进入专项面板', primary: true, icon: '📋' },
    { code: 'CONTINUE_APPEND' as SubmitIntent, label: '建档并继续补录', primary: false, icon: '✏️' },
    { code: 'RETURN_LIST' as SubmitIntent, label: '建档并返回列表', primary: false, icon: '📄' },
  ]
})

watch(
  [() => props.defaultIntent, intentOptions],
  ([nextDefault, nextOptions]) => {
    const fallback = nextOptions[0]?.code || nextDefault
    selectedIntent.value = nextOptions.some((opt) => opt.code === nextDefault) ? nextDefault : fallback
  },
  { immediate: true }
)

const configLabel = computed(() => {
  const c = props.summary.config
  const type = ({
    FULL_PROCESS: '全流程代理',
    STAGE_PROCESS: '阶段代理',
    MATTER_PROCESS: '单一事项',
  } as Record<string, string>)[c.caseType || ''] || '标准建档'
  const mode = ({ QUICK: '极速', STANDARD: '标准', PROFESSIONAL: '专业' } as Record<string, string>)[c.intakeMode || ''] || ''
  const parts = [type]
  const stageOrItem = c.processEntryStage ? getStageLabel(c.processEntryStage) : (c.mainItemCode || '')
  if (stageOrItem) parts.push(stageOrItem)
  if (mode) parts.push(`${mode}模式`)
  return parts.join(' · ')
})

function handleSubmit() {
  if (hasBlockingErrors.value) return
  emit('submit', selectedIntent.value)
}
</script>

<template>
  <Transition name="drawer">
    <div v-if="visible" class="checkout-overlay" @click.self="emit('back')">
      <aside class="checkout-drawer" role="dialog" aria-label="终审确认">
        <header class="checkout-drawer__header">
          <h2>终审确认</h2>
          <button class="checkout-drawer__close" @click="emit('back')">✕</button>
        </header>

        <div class="checkout-drawer__body">
          <!-- Validation errors (blocking) -->
          <section v-if="validationErrors.length" class="checkout-section checkout-section--error">
            <h3 class="checkout-section__title">🚫 必须修正</h3>
            <ul class="validation-list validation-list--error">
              <li v-for="(item, i) in validationErrors" :key="'e' + i">
                <span class="validation-section-tag">{{ item.section }}</span>
                {{ item.message }}
              </li>
            </ul>
          </section>

          <!-- Validation warnings -->
          <section v-if="validationWarnings.length" class="checkout-section checkout-section--warn">
            <h3 class="checkout-section__title">⚠️ 建议补充</h3>
            <ul class="validation-list validation-list--warn">
              <li v-for="(item, i) in validationWarnings" :key="'w' + i">
                <span class="validation-section-tag">{{ item.section }}</span>
                {{ item.message }}
              </li>
            </ul>
          </section>

          <!-- Config summary -->
          <section class="checkout-section">
            <h3 class="checkout-section__title">建档模式</h3>
            <div class="checkout-config-badge">{{ configLabel }}</div>
          </section>

          <!-- Risk hints -->
          <section v-if="riskHints.length" class="checkout-section checkout-section--risk">
            <h3 class="checkout-section__title">⚠️ 风险提示</h3>
            <ul class="risk-list">
              <li v-for="(hint, i) in riskHints" :key="i">{{ hint }}</li>
            </ul>
          </section>

          <!-- Task preview -->
          <section class="checkout-section">
            <h3 class="checkout-section__title">建档后动作</h3>
            <div class="task-preview">
              <div v-if="taskPreview.total > 0" class="task-preview__count">
                📋 将预置 <strong>{{ taskPreview.total }}</strong> 项标准子任务
              </div>
              <div v-else class="task-preview__count">
                📋 建档后将按建档模式初始化工作台，任务数量以建档结果为准
              </div>
              <div v-if="taskPreview.templates.length" class="task-preview__list">
                <span v-for="t in taskPreview.templates" :key="t" class="task-preview__tag">{{ t }}</span>
              </div>
            </div>
          </section>

          <!-- Quota -->
          <section class="checkout-section">
            <h3 class="checkout-section__title">额度消耗</h3>
            <div class="quota-info">
              将消耗 <strong>{{ quota.willConsume }}</strong> 个案件额度，当前额度
              <strong>{{ quota.currentUsed }}/{{ quota.total }}</strong>
            </div>
          </section>

          <!-- Submit intent -->
          <section class="checkout-section">
            <h3 class="checkout-section__title">提交后去向</h3>
            <div class="intent-options">
              <label
                v-for="opt in intentOptions"
                :key="opt.code"
                class="intent-option"
                :class="{ 'intent-option--selected': selectedIntent === opt.code, 'intent-option--primary': opt.primary }"
              >
                <input
                  type="radio"
                  :value="opt.code"
                  v-model="selectedIntent"
                  class="intent-option__radio"
                />
                <span class="intent-option__icon">{{ opt.icon }}</span>
                <span class="intent-option__label">{{ opt.label }}</span>
              </label>
            </div>
          </section>
        </div>

        <footer class="checkout-drawer__footer">
          <button class="checkout-btn checkout-btn--ghost" @click="emit('back')">
            返回修改
          </button>
          <button
            class="checkout-btn checkout-btn--submit"
            :class="{ 'checkout-btn--disabled': hasBlockingErrors }"
            :disabled="hasBlockingErrors"
            @click="handleSubmit"
          >
            {{ hasBlockingErrors ? '请先修正错误' : '创建案件' }}
          </button>
        </footer>
      </aside>
    </div>
  </Transition>
</template>

<style scoped>
.checkout-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(15, 23, 42, 0.4);
  display: flex;
  justify-content: flex-end;
}

.checkout-drawer {
  width: 520px;
  max-width: 90vw;
  height: 100vh;
  background: var(--bg-panel, #ffffff);
  display: flex;
  flex-direction: column;
  box-shadow: -8px 0 32px rgba(15, 23, 42, 0.12);
}

.checkout-drawer__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 20px 24px;
  border-bottom: 1px solid var(--border-default, #e2e8f0);
}

.checkout-drawer__header h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: var(--text-primary, #0f172a);
}

.checkout-drawer__close {
  background: none;
  border: none;
  font-size: 18px;
  cursor: pointer;
  color: var(--text-secondary, #475569);
  padding: 4px 8px;
  border-radius: 6px;
}

.checkout-drawer__close:hover {
  background: rgba(15, 23, 42, 0.06);
}

.checkout-drawer__body {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
}

.checkout-section {
  margin-bottom: 24px;
}

.checkout-section__title {
  margin: 0 0 10px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-secondary, #475569);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.checkout-config-badge {
  font-size: 14px;
  font-weight: 600;
  color: var(--brand-primary, #6d28d9);
  padding: 10px 16px;
  background: var(--brand-primary-weak, #ede9fe);
  border-radius: 10px;
}

.checkout-section--risk {
  background: rgba(239, 68, 68, 0.04);
  border: 1px solid rgba(239, 68, 68, 0.15);
  border-radius: 10px;
  padding: 14px 16px;
}

.checkout-section--error {
  background: rgba(239, 68, 68, 0.06);
  border: 1px solid rgba(239, 68, 68, 0.2);
  border-radius: 10px;
  padding: 14px 16px;
}

.checkout-section--warn {
  background: rgba(245, 158, 11, 0.06);
  border: 1px solid rgba(245, 158, 11, 0.2);
  border-radius: 10px;
  padding: 14px 16px;
}

.validation-list {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  line-height: 2;
}

.validation-list--error {
  color: #b91c1c;
}

.validation-list--warn {
  color: #92400e;
}

.validation-section-tag {
  display: inline-block;
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(0, 0, 0, 0.06);
  color: inherit;
  margin-right: 4px;
  vertical-align: middle;
}

.risk-list {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  color: #b91c1c;
  line-height: 1.8;
}

.task-preview__count {
  font-size: 14px;
  color: var(--text-primary, #0f172a);
}

.task-preview__count strong {
  color: var(--brand-primary, #6d28d9);
}

.task-preview__list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.task-preview__tag {
  font-size: 11px;
  padding: 3px 10px;
  border-radius: 6px;
  background: rgba(109, 40, 217, 0.08);
  color: var(--brand-primary, #6d28d9);
  font-weight: 600;
}

.quota-info {
  font-size: 14px;
  color: var(--text-primary, #0f172a);
}

.quota-info strong {
  color: var(--brand-primary, #6d28d9);
}

.intent-options {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.intent-option {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border: 2px solid var(--border-default, #e2e8f0);
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.15s;
}

.intent-option:hover {
  border-color: rgba(109, 40, 217, 0.3);
}

.intent-option--selected {
  border-color: var(--brand-primary, #6d28d9);
  background: var(--brand-primary-weak, #ede9fe);
}

.intent-option__radio {
  accent-color: var(--brand-primary, #6d28d9);
}

.intent-option__icon {
  font-size: 16px;
}

.intent-option__label {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary, #0f172a);
}

.checkout-drawer__footer {
  display: flex;
  gap: 10px;
  padding: 16px 24px;
  border-top: 1px solid var(--border-default, #e2e8f0);
}

.checkout-btn {
  flex: 1;
  padding: 12px 20px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.15s;
}

.checkout-btn--ghost {
  background: transparent;
  border: 1px solid var(--border-default, #e2e8f0);
  color: var(--text-primary, #0f172a);
}

.checkout-btn--ghost:hover {
  border-color: var(--brand-primary, #6d28d9);
}

.checkout-btn--submit {
  background: var(--brand-primary, #6d28d9);
  border: none;
  color: #fff;
  box-shadow: 0 4px 16px rgba(109, 40, 217, 0.3);
}

.checkout-btn--submit:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 24px rgba(109, 40, 217, 0.4);
}

.checkout-btn--disabled {
  background: #94a3b8;
  box-shadow: none;
  cursor: not-allowed;
}

.checkout-btn--disabled:hover {
  transform: none;
  box-shadow: none;
}

/* Drawer transition */
.drawer-enter-active {
  transition: all 0.32s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.drawer-leave-active {
  transition: all 0.22s ease-in;
}

.drawer-enter-from .checkout-drawer,
.drawer-leave-to .checkout-drawer {
  transform: translateX(100%);
}

.drawer-enter-from,
.drawer-leave-to {
  opacity: 0;
}
</style>
