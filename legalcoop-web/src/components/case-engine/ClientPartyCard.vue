<script setup lang="ts">
/**
 * ClientPartyCard — 委托人卡片
 * 主体信息与指定联系人信息分离（法律业务口径）
 */
import { computed, ref, watch } from 'vue'
import { identifySubjectType, getSubjectTagColor, SUBJECT_TAG_STYLES } from '../../utils/subject-identify'

export type DesignatedContactIdentity = 'SELF' | 'AUTHORIZED_AGENT' | 'LEGAL_REPRESENTATIVE' | 'LEGAL_AGENT' | 'OTHER'

export interface ClientPartyData {
  name: string
  idNumber: string
  principalPhone: string
  domicileAddress: string
  partyKind?: 'person' | 'company'

  // 公司主体补充
  legalRepName: string
  legalRepIdNumber: string

  // 指定联系人（公司/个人均可维护）
  designatedContactName: string
  designatedContactIdentity: DesignatedContactIdentity | ''
  designatedContactPhone: string
  designatedContactAddress: string
  emergencyContactName: string
  emergencyContactMobile: string

  // 兼容旧字段
  address?: string
  phone?: string
  contactName?: string
  contactPhone?: string
  contactTitle?: string
}

const props = withDefaults(defineProps<{
  modelValue: ClientPartyData
  title: string
  required?: boolean
  scenarioLabel?: string
  canRemove?: boolean
  lockDesignatedContact?: boolean
  compactContactByDefault?: boolean
  lockHint?: string
  errors?: {
    name?: string
    idNumber?: string
    principalPhone?: string
    domicileAddress?: string
    legalRepIdNumber?: string
    designatedContactName?: string
    designatedContactIdentity?: string
    designatedContactPhone?: string
    designatedContactAddress?: string
    emergencyContactName?: string
    emergencyContactMobile?: string
  }
}>(), {
  required: false,
  scenarioLabel: '',
  canRemove: false,
  lockDesignatedContact: false,
  compactContactByDefault: false,
  lockHint: '',
  errors: () => ({}),
})

const emit = defineEmits<{
  'update:modelValue': [v: ClientPartyData]
  'remove': []
}>()

const CONTACT_IDENTITY_OPTIONS_PERSON: Array<{ value: DesignatedContactIdentity; label: string }> = [
  { value: 'SELF', label: '委托人本人' },
  { value: 'AUTHORIZED_AGENT', label: '委托代理人' },
  { value: 'OTHER', label: '其他关系人' },
]

const CONTACT_IDENTITY_OPTIONS_COMPANY: Array<{ value: DesignatedContactIdentity; label: string }> = [
  { value: 'LEGAL_REPRESENTATIVE', label: '法定代表人（单位）' },
  { value: 'AUTHORIZED_AGENT', label: '委托代理人' },
  { value: 'OTHER', label: '其他关系人' },
]

function normalizeContactIdentityByPartyKind(identity: string, company: boolean): DesignatedContactIdentity | '' {
  const raw = String(identity || '').trim().toUpperCase()
  if (!raw) return ''
  const normalized = raw === 'LEGAL_AGENT' ? 'LEGAL_REPRESENTATIVE' : raw
  const options = company ? CONTACT_IDENTITY_OPTIONS_COMPANY : CONTACT_IDENTITY_OPTIONS_PERSON
  return options.some((opt) => opt.value === normalized)
    ? (normalized as DesignatedContactIdentity)
    : ''
}

const displayModel = computed(() => {
  const m = props.modelValue || ({} as ClientPartyData)
  return {
    ...m,
    principalPhone: m.principalPhone || m.phone || '',
    domicileAddress: m.domicileAddress || m.address || '',
    legalRepIdNumber: m.legalRepIdNumber || '',
    designatedContactName: m.designatedContactName || m.contactName || '',
    designatedContactIdentity: (m.designatedContactIdentity || m.contactTitle || '') as DesignatedContactIdentity | '',
    designatedContactPhone: m.designatedContactPhone || m.contactPhone || m.phone || '',
    designatedContactAddress: m.designatedContactAddress || '',
    emergencyContactName: m.emergencyContactName || '',
    emergencyContactMobile: m.emergencyContactMobile || '',
  }
})

function update(field: keyof ClientPartyData, val: string) {
  if (props.lockDesignatedContact && (
    field === 'designatedContactName'
    || field === 'designatedContactIdentity'
    || field === 'designatedContactPhone'
    || field === 'designatedContactAddress'
  )) {
    return
  }
  const next: ClientPartyData = { ...displayModel.value, [field]: val }

  // 兼容旧字段写回，避免旧链路断裂。
  if (field === 'domicileAddress') {
    next.address = val
  }
  if (field === 'principalPhone') {
    next.phone = val
  }
  if (field === 'designatedContactName') {
    next.contactName = val
  }
  if (field === 'designatedContactIdentity') {
    next.contactTitle = val
  }
  if (field === 'designatedContactPhone') {
    next.contactPhone = val
  }

  emit('update:modelValue', next)
}

function setPartyKind(kind: 'person' | 'company') {
  const company = kind === 'company'
  const nextIdentity = normalizeContactIdentityByPartyKind(displayModel.value.designatedContactIdentity, company)
  emit('update:modelValue', {
    ...displayModel.value,
    partyKind: kind,
    designatedContactIdentity: nextIdentity,
    contactTitle: nextIdentity,
  })
}

function clearIdResult() {
  emit('update:modelValue', { ...displayModel.value, idNumber: '', partyKind: undefined })
}

const hasExplicitKind = computed(() => !!displayModel.value.partyKind)
const idResult = computed(() => identifySubjectType(displayModel.value.idNumber))

const isCompany = computed(() => {
  if (displayModel.value.partyKind === 'company') return true
  if (displayModel.value.partyKind === 'person') return false
  return idResult.value ? idResult.value.lv1 !== 'NATURAL_PERSON' : false
})

const contactIdentityOptions = computed(() => {
  return isCompany.value ? CONTACT_IDENTITY_OPTIONS_COMPANY : CONTACT_IDENTITY_OPTIONS_PERSON
})

const domicileAddressLabel = computed(() => (isCompany.value ? '注册登记地址' : '户籍登记地址'))
const domicileAddressPlaceholder = computed(() => (isCompany.value ? '请输入注册登记地址' : '请输入户籍登记地址'))

watch(() => displayModel.value.idNumber, (id) => {
  const clean = id.replace(/\s/g, '')
  if (!displayModel.value.partyKind && (clean.length === 15 || clean.length === 18)) {
    const result = identifySubjectType(id)
    if (result) {
      const detected = result.lv1 === 'NATURAL_PERSON' ? 'person' : 'company'
      const nextIdentity = normalizeContactIdentityByPartyKind(displayModel.value.designatedContactIdentity, detected === 'company')
      emit('update:modelValue', {
        ...displayModel.value,
        partyKind: detected,
        designatedContactIdentity: nextIdentity,
        contactTitle: nextIdentity,
      })
    }
  }
})

watch([isCompany, () => displayModel.value.designatedContactIdentity], ([company, identity]) => {
  const nextIdentity = normalizeContactIdentityByPartyKind(String(identity || ''), company)
  if (String(identity || '') && nextIdentity !== identity) {
    update('designatedContactIdentity', nextIdentity)
  }
})

const idLabel = computed(() => isCompany.value ? '统一社会信用代码' : '公民身份号码')
const idPlaceholder = computed(() => isCompany.value
  ? '18位统一社会信用代码'
  : '请输入公民身份号码'
)
const namePlaceholder = computed(() => isCompany.value ? '请输入委托人名称' : '请输入委托人姓名')

const titleWithName = computed(() => {
  const name = String(displayModel.value.name || '').trim()
  return name ? `${props.title}：${name}` : props.title
})

const subjectTypeLabel = computed(() => {
  if (idResult.value?.label) return idResult.value.label
  return isCompany.value ? '单位主体' : '自然人'
})

const hasAnyDesignatedContact = computed(() => {
  return [
    displayModel.value.designatedContactName,
    displayModel.value.designatedContactIdentity,
    displayModel.value.designatedContactPhone,
    displayModel.value.designatedContactAddress,
  ].some(v => String(v || '').trim())
})

const contactExpanded = ref(false)

const shouldCollapseContact = computed(() => {
  return props.compactContactByDefault && !isCompany.value && !props.lockDesignatedContact
})

const contactPanelExpanded = computed(() => {
  if (!shouldCollapseContact.value) return true
  return hasAnyDesignatedContact.value || contactExpanded.value
})

watch(hasAnyDesignatedContact, (next) => {
  if (next) contactExpanded.value = true
})

function expandContactPanel() {
  contactExpanded.value = true
}

function triggerRemove() {
  emit('remove')
}
</script>

<template>
  <div class="cpc-card">
    <div class="cpc-header">
      <div class="cpc-header-top">
        <span class="cpc-title">{{ titleWithName }}</span>
        <div class="cpc-header-tools">
          <div v-if="idResult" class="cpc-identified">
            <span
              class="cpc-header-tag"
              :style="{
                background: SUBJECT_TAG_STYLES[getSubjectTagColor(idResult.lv1, idResult.lv2)].bg,
                color: SUBJECT_TAG_STYLES[getSubjectTagColor(idResult.lv1, idResult.lv2)].color,
              }"
            >{{ idResult.label }}</span>
            <button type="button" class="cpc-clear-btn" title="清除证件号，手动选择类型" @click="clearIdResult">✕</button>
          </div>
          <div v-else-if="hasExplicitKind" class="cpc-kind-toggle">
            <button
              type="button"
              class="cpc-kind-btn"
              :class="{ 'cpc-kind-btn--active': !isCompany }"
              @click="setPartyKind('person')"
            >个人</button>
            <button
              type="button"
              class="cpc-kind-btn"
              :class="{ 'cpc-kind-btn--active': isCompany }"
              @click="setPartyKind('company')"
            >单位</button>
          </div>
          <button v-else type="button" class="cpc-switch-link" @click="setPartyKind('company')">
            切换为单位
          </button>
          <button v-if="canRemove" type="button" class="cpc-remove-link" @click="triggerRemove">可删除</button>
        </div>
      </div>
      <div class="cpc-meta-row">
        <span class="cpc-meta-pill">{{ subjectTypeLabel }}</span>
        <span v-if="scenarioLabel" class="cpc-meta-pill cpc-meta-pill--scenario">{{ scenarioLabel }}</span>
      </div>
    </div>

    <div class="cpc-grid">
      <div class="cpc-divider cpc-field--full">
        <span>委托人基本信息</span>
      </div>

      <div class="cpc-field">
        <label class="cpc-label">{{ isCompany ? '委托人名称' : '委托人姓名' }}<span class="req" v-if="required">*</span></label>
        <input
          :class="['cpc-input', { 'cpc-input--error': errors?.name }]"
          :value="displayModel.name"
          :placeholder="namePlaceholder"
          @input="update('name', ($event.target as HTMLInputElement).value)"
        />
        <p v-if="errors?.name" class="cpc-error-msg">{{ errors.name }}</p>
      </div>

      <div class="cpc-field">
        <label class="cpc-label">{{ idLabel }}<span class="req" v-if="required">*</span></label>
        <input
          :class="['cpc-input', { 'cpc-input--error': errors?.idNumber }]"
          :value="displayModel.idNumber"
          :placeholder="idPlaceholder"
          @input="(e) => { const v = (e.target as HTMLInputElement).value.toUpperCase(); (e.target as HTMLInputElement).value = v; update('idNumber', v) }"
        />
        <p v-if="errors?.idNumber" class="cpc-error-msg">{{ errors.idNumber }}</p>
        <div v-else-if="idResult?.execAddHint" class="cpc-id-result">
          <span class="cpc-exec-hint">ℹ {{ idResult.execAddHint }}</span>
        </div>
        <span class="cpc-hint" v-else-if="!idResult && isCompany">填写后自动识别主体类型</span>
      </div>

      <div v-if="!isCompany" class="cpc-field">
        <label class="cpc-label">手机号码</label>
        <input
          :class="['cpc-input', { 'cpc-input--error': errors?.principalPhone }]"
          :value="displayModel.principalPhone"
          placeholder="请输入手机号码"
          type="tel"
          @input="update('principalPhone', ($event.target as HTMLInputElement).value)"
        />
        <p v-if="errors?.principalPhone" class="cpc-error-msg">{{ errors.principalPhone }}</p>
      </div>

      <div class="cpc-field cpc-field--full">
        <label class="cpc-label">{{ domicileAddressLabel }} <span class="cpc-optional">（建议填写）</span></label>
        <input
          :class="['cpc-input', { 'cpc-input--error': errors?.domicileAddress }]"
          :value="displayModel.domicileAddress"
          :placeholder="domicileAddressPlaceholder"
          @input="update('domicileAddress', ($event.target as HTMLInputElement).value)"
        />
        <p v-if="errors?.domicileAddress" class="cpc-error-msg">{{ errors.domicileAddress }}</p>
      </div>

      <template v-if="isCompany">
        <div class="cpc-divider cpc-field--full">
          <span>法定代表人</span>
        </div>

        <div class="cpc-field">
          <label class="cpc-label">法定代表人姓名 <span class="cpc-optional">（建议填写）</span></label>
          <input
            class="cpc-input"
            :value="displayModel.legalRepName"
            placeholder="法定代表人姓名"
            @input="update('legalRepName', ($event.target as HTMLInputElement).value)"
          />
        </div>

        <div class="cpc-field">
          <label class="cpc-label">法定代表人公民身份号码</label>
          <input
            :class="['cpc-input', { 'cpc-input--error': errors?.legalRepIdNumber }]"
            :value="displayModel.legalRepIdNumber"
            placeholder="请输入法定代表人公民身份号码"
            @input="update('legalRepIdNumber', ($event.target as HTMLInputElement).value.toUpperCase())"
          />
          <p v-if="errors?.legalRepIdNumber" class="cpc-error-msg">{{ errors.legalRepIdNumber }}</p>
        </div>
      </template>

      <div class="cpc-divider cpc-field--full">
        <span>联系人信息</span>
      </div>

      <div v-if="shouldCollapseContact && !contactPanelExpanded" class="cpc-field cpc-field--full">
        <div class="cpc-contact-collapsed">
          <p class="cpc-contact-collapsed__hint">当前委托人默认作为联系人。需要另设联系人时，可展开填写。</p>
          <button type="button" class="cpc-contact-collapsed__btn" @click="expandContactPanel">+ 指定其他联系人</button>
        </div>
      </div>

      <div v-if="lockDesignatedContact && lockHint" class="cpc-field cpc-field--full">
        <p class="cpc-lock-hint">{{ lockHint }}</p>
      </div>

      <template v-if="contactPanelExpanded || !shouldCollapseContact">
        <div class="cpc-contact-grid cpc-field--full">
          <div class="cpc-field">
            <label class="cpc-label">联系人姓名</label>
            <input
              :class="['cpc-input', { 'cpc-input--error': errors?.designatedContactName }]"
              :value="displayModel.designatedContactName"
              :disabled="lockDesignatedContact"
              placeholder="请输入联系人姓名"
              @input="update('designatedContactName', ($event.target as HTMLInputElement).value)"
            />
            <p v-if="errors?.designatedContactName" class="cpc-error-msg">{{ errors.designatedContactName }}</p>
          </div>

          <div class="cpc-field">
            <label class="cpc-label">联系人身份</label>
            <select
              :class="['cpc-input cpc-select', { 'cpc-input--error': errors?.designatedContactIdentity }]"
              :value="displayModel.designatedContactIdentity"
              :disabled="lockDesignatedContact"
              @change="update('designatedContactIdentity', ($event.target as HTMLSelectElement).value)"
            >
              <option value="">请选择联系人身份</option>
              <option v-for="opt in contactIdentityOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
            <p v-if="errors?.designatedContactIdentity" class="cpc-error-msg">{{ errors.designatedContactIdentity }}</p>
          </div>

          <div class="cpc-field">
            <label class="cpc-label">联系人手机号</label>
            <input
              :class="['cpc-input', { 'cpc-input--error': errors?.designatedContactPhone }]"
              :value="displayModel.designatedContactPhone"
              :disabled="lockDesignatedContact"
              placeholder="请输入联系人手机号"
              type="tel"
              @input="update('designatedContactPhone', ($event.target as HTMLInputElement).value)"
            />
            <p v-if="errors?.designatedContactPhone" class="cpc-error-msg">{{ errors.designatedContactPhone }}</p>
          </div>

          <div class="cpc-field cpc-field--full">
            <label class="cpc-label">联系地址</label>
            <input
              :class="['cpc-input', { 'cpc-input--error': errors?.designatedContactAddress }]"
              :value="displayModel.designatedContactAddress"
              :disabled="lockDesignatedContact"
              placeholder="请输入联系地址"
              @input="update('designatedContactAddress', ($event.target as HTMLInputElement).value)"
            />
            <p v-if="errors?.designatedContactAddress" class="cpc-error-msg">{{ errors.designatedContactAddress }}</p>
          </div>

          <div class="cpc-field">
            <label class="cpc-label">紧急联系人姓名</label>
            <input
              :class="['cpc-input', { 'cpc-input--error': errors?.emergencyContactName }]"
              :value="displayModel.emergencyContactName"
              :disabled="lockDesignatedContact"
              placeholder="请输入紧急联系人姓名"
              @input="update('emergencyContactName', ($event.target as HTMLInputElement).value)"
            />
            <p v-if="errors?.emergencyContactName" class="cpc-error-msg">{{ errors.emergencyContactName }}</p>
          </div>

          <div class="cpc-field">
            <label class="cpc-label">紧急联系人电话</label>
            <input
              :class="['cpc-input', { 'cpc-input--error': errors?.emergencyContactMobile }]"
              :value="displayModel.emergencyContactMobile"
              :disabled="lockDesignatedContact"
              placeholder="请输入紧急联系人电话"
              type="tel"
              @input="update('emergencyContactMobile', ($event.target as HTMLInputElement).value)"
            />
            <p v-if="errors?.emergencyContactMobile" class="cpc-error-msg">{{ errors.emergencyContactMobile }}</p>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.cpc-card {
  background: var(--surface-container-lowest, #fff);
  border-radius: 10px;
  padding: 18px 22px 22px;
  box-shadow: 0 0 8px rgba(10, 85, 255, 0.02), 0 0 24px rgba(10, 85, 255, 0.04), 0 4px 8px rgba(10, 85, 255, 0.06);
}

.cpc-header {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 18px;
}

.cpc-header-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.cpc-header-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cpc-title {
  font-size: 15px;
  font-weight: 700;
  color: var(--on-surface, #111c2d);
  letter-spacing: 0.05px;
}

.cpc-identified {
  display: flex;
  align-items: center;
  gap: 6px;
}

.cpc-header-tag {
  font-size: 11px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: 4px;
  white-space: nowrap;
  letter-spacing: 0.05px;
}

.cpc-clear-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border: none;
  background: var(--surface-container, #f0f0f0);
  border-radius: 50%;
  font-size: 11px;
  color: var(--on-surface-variant, #888);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.cpc-clear-btn:hover {
  background: #e0e0e0;
  color: #d32f2f;
}

.cpc-switch-link {
  background: var(--surface-container-low, #f0f3ff);
  border: 1px solid var(--border-default, rgba(196, 197, 217, 0.35));
  font-size: 12px;
  color: var(--primary, #0037d0);
  cursor: pointer;
  padding: 4px 10px;
  border-radius: 4px;
  transition: background 0.15s, border-color 0.15s;
}

.cpc-switch-link:hover {
  background: var(--surface-container-high, #dfe8ff);
  border-color: rgba(27, 77, 255, 0.28);
}

.cpc-kind-toggle {
  display: flex;
  border: 1px solid rgba(196, 197, 217, 0.35);
  border-radius: 4px;
  overflow: hidden;
}

.cpc-kind-btn {
  padding: 4px 12px;
  font-size: 12px;
  font-weight: 500;
  background: var(--surface-container-lowest, #fff);
  border: none;
  cursor: pointer;
  color: var(--on-surface-variant, #5f6e86);
  transition: background 0.15s, color 0.15s;
  white-space: nowrap;
}

.cpc-kind-btn + .cpc-kind-btn {
  border-left: 1px solid var(--border-default, #ddd);
}

.cpc-kind-btn--active {
  background: linear-gradient(135deg, var(--primary, #0037d0) 0%, var(--primary-container, #1b4dff) 100%);
  color: #fff;
}

.cpc-remove-link {
  border: none;
  background: transparent;
  color: #b42318;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 0;
}

.cpc-remove-link:hover {
  text-decoration: underline;
}

.cpc-meta-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cpc-meta-pill {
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

.cpc-meta-pill--scenario {
  color: var(--primary, #0037d0);
  background: var(--surface-container-high, #dfe8ff);
}

.cpc-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px 20px;
}

.cpc-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cpc-field--full {
  grid-column: 1 / -1;
}

.cpc-label {
  font-size: 12px;
  color: var(--on-surface-variant, #5f6e86);
  font-weight: 500;
}

.req {
  color: #d32f2f;
  margin-left: 2px;
}

.cpc-optional {
  color: var(--on-surface-variant, #999);
  font-weight: 400;
}

.cpc-input {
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

.cpc-input:focus {
  border-color: var(--primary, #0037d0);
  border-width: 2px;
}

.cpc-input:disabled {
  background: var(--surface-container-low, #f0f3ff);
  color: var(--on-surface-variant, #778299);
  cursor: not-allowed;
}

.cpc-select {
  appearance: none;
  background-image: linear-gradient(45deg, transparent 50%, #8894a8 50%), linear-gradient(135deg, #8894a8 50%, transparent 50%);
  background-position: calc(100% - 14px) calc(50% - 2px), calc(100% - 9px) calc(50% - 2px);
  background-size: 5px 5px, 5px 5px;
  background-repeat: no-repeat;
  padding-right: 28px;
}

.cpc-input--error {
  border-color: #d32f2f !important;
  background-color: #fff5f5;
}

.cpc-error-msg {
  margin: 2px 0 0;
  font-size: 11px;
  color: #d32f2f;
  line-height: 1.4;
}

.cpc-hint {
  font-size: 11px;
  color: var(--color-primary, #0a66ff);
}

.cpc-divider {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--on-surface-variant, #5f6e86);
  font-weight: 600;
  padding: 4px 0 0;
}

.cpc-divider::before,
.cpc-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: rgba(196, 197, 217, 0.24);
}

.cpc-id-result {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
  flex-wrap: wrap;
}

.cpc-exec-hint {
  font-size: 11px;
  color: #b45309;
  white-space: nowrap;
}

.cpc-lock-hint {
  margin: 0;
  font-size: 12px;
  color: #5f6e86;
  background: var(--surface-container-low, #f0f3ff);
  border-radius: 6px;
  padding: 8px 10px;
}

.cpc-contact-collapsed {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px;
  border-radius: 6px;
  background: var(--surface-container-low, #f0f3ff);
}

.cpc-contact-collapsed__hint {
  margin: 0;
  font-size: 12px;
  color: var(--on-surface-variant, #5f6e86);
  line-height: 1.5;
}

.cpc-contact-collapsed__btn {
  flex-shrink: 0;
  height: 32px;
  padding: 0 12px;
  border-radius: 4px;
  border: 1px solid rgba(196, 197, 217, 0.35);
  background: var(--surface-container-lowest, #fff);
  color: var(--primary, #0037d0);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.cpc-contact-collapsed__btn:hover {
  background: var(--surface-container-high, #dfe8ff);
}

.cpc-contact-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px 20px;
}

@media (max-width: 768px) {
  .cpc-header-top,
  .cpc-contact-collapsed {
    flex-direction: column;
    align-items: flex-start;
  }

  .cpc-grid {
    grid-template-columns: 1fr;
  }

  .cpc-contact-grid {
    grid-template-columns: 1fr;
  }
}
</style>
