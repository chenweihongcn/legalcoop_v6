<script setup lang="ts">
/**
 * RespondentList — 单个相对方卡片
 * 支持个人/公司自动识别
 */
import { computed } from 'vue'
import { identifySubjectType, getSubjectTagColor, SUBJECT_TAG_STYLES } from '../../utils/subject-identify'

export interface RespondentData {
  name: string
  idNumber: string
  address: string
}

const props = defineProps<{
  modelValue: RespondentData
  title?: string
  canRemove?: boolean
  errors?: { name?: string; idNumber?: string }
}>()

const emit = defineEmits<{
  'update:modelValue': [v: RespondentData]
  'remove': []
}>()

function updateItem(field: keyof RespondentData, val: string) {
  emit('update:modelValue', { ...props.modelValue, [field]: val })
}

const identifyResult = computed(() => identifySubjectType(props.modelValue.idNumber))
const isCompany = computed(() => !!identifyResult.value && identifyResult.value.lv1 !== 'NATURAL_PERSON')

const titleWithName = computed(() => {
  const title = String(props.title || '对方当事人')
  const name = String(props.modelValue.name || '').trim()
  return name ? `${title}：${name}` : title
})

const subjectTypeLabel = computed(() => identifyResult.value?.label || '待识别主体')
const respondentAddressLabel = computed(() => (isCompany.value ? '注册登记地址' : '户籍登记地址'))
const respondentAddressPlaceholder = computed(() => (isCompany.value ? '请输入注册登记地址' : '请输入户籍登记地址'))

function triggerRemove() {
  emit('remove')
}
</script>

<template>
  <div class="rl-root">
    <div class="rl-card">
      <div class="rl-card-header">
        <span class="rl-label">{{ titleWithName }}</span>
        <div class="rl-header-tools">
          <span
            v-if="identifyResult"
            class="rl-badge"
            :style="{
              background: SUBJECT_TAG_STYLES[getSubjectTagColor(identifyResult!.lv1, identifyResult!.lv2)].bg,
              color: SUBJECT_TAG_STYLES[getSubjectTagColor(identifyResult!.lv1, identifyResult!.lv2)].color,
            }"
          >{{ identifyResult!.label }}</span>
          <button v-if="canRemove" type="button" class="rl-remove-link" @click="triggerRemove">可删除</button>
        </div>
      </div>

      <div class="rl-meta-row">
        <span class="rl-meta-pill">{{ subjectTypeLabel }}</span>
      </div>

      <div v-if="identifyResult?.execAddHint" class="rl-exec-hint">
        ℹ {{ identifyResult!.execAddHint }}
      </div>

      <div class="rl-grid">
        <div class="rl-field">
          <label class="rl-field-label">{{ isCompany ? '公司全称' : '姓名' }}<span class="req">*</span></label>
          <input
            :class="['rl-input', { 'rl-input--error': errors?.name }]"
            :value="modelValue.name"
            :placeholder="isCompany ? '公司全称' : '对方当事人姓名'"
            @input="updateItem('name', ($event.target as HTMLInputElement).value)"
          />
          <p v-if="errors?.name" class="rl-error-msg">{{ errors.name }}</p>
        </div>

        <div class="rl-field">
          <label class="rl-field-label">证件号码<span class="req">*</span></label>
          <input
            :class="['rl-input', { 'rl-input--error': errors?.idNumber }]"
            :value="modelValue.idNumber"
            placeholder="身份证号 / 社会信用代码"
            @input="updateItem('idNumber', ($event.target as HTMLInputElement).value)"
          />
          <p v-if="errors?.idNumber" class="rl-error-msg">{{ errors.idNumber }}</p>
        </div>

        <div class="rl-field rl-field--full">
          <label class="rl-field-label">{{ respondentAddressLabel }} <span class="rl-optional">（建议填写）</span></label>
          <input
            class="rl-input"
            :value="modelValue.address"
            :placeholder="respondentAddressPlaceholder"
            @input="updateItem('address', ($event.target as HTMLInputElement).value)"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.rl-root {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rl-card {
  background: var(--surface-container-lowest, #fff);
  border-radius: 10px;
  padding: 18px 22px 22px;
  box-shadow: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
}

.rl-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.rl-label {
  font-size: 15px;
  font-weight: 700;
  color: var(--on-surface, #111c2d);
  letter-spacing: 0.05px;
}

.rl-header-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}

.rl-badge {
  font-size: 11px;
  padding: 4px 10px;
  border-radius: 4px;
  font-weight: 600;
  white-space: nowrap;
  letter-spacing: 0.05px;
}

.rl-remove-link {
  border: none;
  background: transparent;
  color: #b42318;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 0;
}

.rl-remove-link:hover {
  text-decoration: underline;
}

.rl-meta-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.rl-meta-pill {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 10px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--on-surface-variant, #5f6e86);
  background: var(--surface-container-low, #f0f3ff);
}

.rl-exec-hint {
  font-size: 11px;
  color: #b45309;
  padding: 0 0 10px;
}

.rl-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px 20px;
}

.rl-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.rl-field--full {
  grid-column: 1 / -1;
}

.rl-field-label {
  font-size: 12px;
  color: var(--on-surface-variant, #5f6e86);
  font-weight: 500;
}

.req {
  color: #d32f2f;
  margin-left: 2px;
}

.rl-optional {
  color: var(--on-surface-variant, #999);
  font-weight: 400;
}

.rl-input {
  height: 40px;
  padding: 0 12px;
  border: 1px solid rgba(196, 197, 217, 0.35);
  border-radius: 4px;
  font-size: 13px;
  color: var(--on-surface, #111c2d);
  background: var(--surface-container-lowest, #fff);
  outline: none;
  transition: border-color 0.15s, background-color 0.15s;
}

.rl-input:focus {
  border-color: var(--primary, #0037d0);
  border-width: 2px;
}

.rl-input--error {
  border-color: #d32f2f !important;
  background-color: #fff5f5;
}

.rl-error-msg {
  margin: 2px 0 0;
  font-size: 11px;
  color: #d32f2f;
  line-height: 1.4;
}

@media (max-width: 768px) {
  .rl-card-header {
    flex-direction: column;
    align-items: flex-start;
  }

  .rl-grid {
    grid-template-columns: 1fr;
  }
}

</style>
