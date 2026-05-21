<script setup lang="ts">
import { computed } from 'vue'
import type { PartyFormState } from '../types/caseCreate'
import { identifySubjectType, getSubjectTagColor, SUBJECT_TAG_STYLES } from '../../../../utils/subject-identify'

const props = defineProps<{
  modelValue: PartyFormState[]
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: PartyFormState[]): void
}>()

const roleOptions = [
  { value: 'RIGHT_OWNER', label: '权利方/委托人' },
  { value: 'OPPOSITE', label: '相对方' },
  { value: 'GUARANTOR', label: '担保人' },
  { value: 'RELATED', label: '其他关联主体' },
]

const typeOptions = [
  { value: 'NATURAL_PERSON', label: '自然人' },
  { value: 'LEGAL_PERSON', label: '法人' },
  { value: 'UNINCORPORATED_ORG', label: '非法人组织' },
]

// 证件号自动识别结果
const identifyResults = computed(() =>
  props.modelValue.map((p) => identifySubjectType(p.idNumberOrUscc))
)

function updateParty(index: number, field: keyof PartyFormState, value: string) {
  const next = [...props.modelValue]
  const current = next[index]
  if (!current) return
  // 用户手动编辑同步条目时，断开同步
  const breakSync = current.syncedFromClient && (field === 'name' || field === 'phone' || field === 'idNumberOrUscc')
  const patch: Partial<PartyFormState> = {
    [field]: value,
    ...(breakSync ? { syncedFromClient: false } : {}),
  }
  // 证件号变更时自动更新主体类型
  if (field === 'idNumberOrUscc') {
    const result = identifySubjectType(value)
    if (result) {
      patch.type = result.lv1
    }
  }
  next[index] = { ...current, ...patch } as PartyFormState
  emit('update:modelValue', next)
}

function addParty() {
  emit('update:modelValue', [
    ...props.modelValue,
    {
      role: 'RIGHT_OWNER',
      type: 'NATURAL_PERSON',
      name: '',
      idNumberOrUscc: '',
      phone: '',
      address: '',
      sourceType: 'MANUAL',
    },
  ])
}

function removeParty(index: number) {
  emit('update:modelValue', props.modelValue.filter((_, i) => i !== index))
}
</script>

<template>
  <div class="party-editor">
    <div v-if="props.modelValue.length === 0" class="empty-hint">
      <svg viewBox="0 0 24 24" width="40" height="40" stroke="#cbd5e1" stroke-width="1.5" fill="none">
        <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/>
        <line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>
      </svg>
      <p>尚未添加主体，请点击下方按钮添加权利方、相对方等主体信息。</p>
    </div>

    <div v-for="(party, index) in props.modelValue" :key="index" class="party-card">
      <div class="card-header">
        <div class="badge" :class="party.role === 'RIGHT_OWNER' ? 'badge-primary' : party.role === 'OPPOSITE' ? 'badge-danger' : 'badge-neutral'">
          {{ roleOptions.find(r => r.value === party.role)?.label || '主体' }} #{{ index + 1 }}
        </div>
        <span v-if="party.syncedFromClient" class="sync-badge">已从委托人同步</span>
        <button class="remove-btn" @click="removeParty(index)" title="移除主体">
          <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none">
            <polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
          </svg>
        </button>
      </div>

      <div class="card-body">
        <div class="form-row-grid">
          <div class="form-row">
            <label class="form-label">主体角色</label>
            <select class="form-input" :value="party.role" @change="updateParty(index, 'role', ($event.target as HTMLSelectElement).value)">
              <option v-for="r in roleOptions" :key="r.value" :value="r.value">{{ r.label }}</option>
            </select>
          </div>
          <div class="form-row">
            <label class="form-label">主体类型</label>
            <div v-if="identifyResults[index]" class="subject-tag-row">
              <span
                class="subject-tag"
                :style="{
                  background: SUBJECT_TAG_STYLES[getSubjectTagColor(identifyResults[index]!.lv1, identifyResults[index]!.lv2)].bg,
                  color: SUBJECT_TAG_STYLES[getSubjectTagColor(identifyResults[index]!.lv1, identifyResults[index]!.lv2)].color,
                }"
              >{{ identifyResults[index]!.label }}</span>
              <span v-if="identifyResults[index]!.execAddHint" class="exec-add-hint">
                ℹ {{ identifyResults[index]!.execAddHint }}
              </span>
            </div>
            <select v-else class="form-input" :value="party.type" @change="updateParty(index, 'type', ($event.target as HTMLSelectElement).value)">
              <option v-for="t in typeOptions" :key="t.value" :value="t.value">{{ t.label }}</option>
            </select>
          </div>
        </div>

        <div class="form-row">
          <label class="form-label">{{ (party.type === 'LEGAL_PERSON' || party.type === 'UNINCORPORATED_ORG') ? '单位名称' : '姓名' }}</label>
          <input
            class="form-input"
            :value="party.name"
            :placeholder="(party.type === 'LEGAL_PERSON' || party.type === 'UNINCORPORATED_ORG') ? '请输入单位全称' : '请输入姓名'"
            @input="updateParty(index, 'name', ($event.target as HTMLInputElement).value)"
          />
        </div>

        <div class="form-row-grid">
          <div class="form-row">
            <label class="form-label">{{ (party.type === 'LEGAL_PERSON' || party.type === 'UNINCORPORATED_ORG') ? '统一社会信用代码' : '身份证号' }}</label>
            <input
              class="form-input"
              :value="party.idNumberOrUscc"
              :placeholder="(party.type === 'LEGAL_PERSON' || party.type === 'UNINCORPORATED_ORG') ? '91XXXXXXXXXXXXXXXXX' : '证件号码'"
              @input="updateParty(index, 'idNumberOrUscc', ($event.target as HTMLInputElement).value)"
            />
          </div>
          <div class="form-row">
            <label class="form-label">联系电话</label>
            <input class="form-input" :value="party.phone" placeholder="联系电话" @input="updateParty(index, 'phone', ($event.target as HTMLInputElement).value)" />
          </div>
        </div>

        <div class="form-row">
          <label class="form-label">地址</label>
          <input class="form-input" :value="party.address" placeholder="联系地址" @input="updateParty(index, 'address', ($event.target as HTMLInputElement).value)" />
        </div>
      </div>
    </div>

    <button class="add-party-btn" @click="addParty">
      <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none">
        <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
      </svg>
      添加主体
    </button>
  </div>
</template>

<style scoped>
.party-editor { display: flex; flex-direction: column; gap: 16px; }
.empty-hint {
  text-align: center; padding: 40px 20px; color: #94a3b8; border: 2px dashed #e2e8f0;
  border-radius: 12px; display: flex; flex-direction: column; align-items: center; gap: 12px;
}
.empty-hint p { font-size: 14px; max-width: 360px; line-height: 1.6; }
.party-card {
  border: 1.5px solid #e2e8f0; border-radius: 12px; overflow: hidden;
  transition: all 0.2s; background: #fff;
}
.party-card:hover { border-color: #cbd5e1; box-shadow: 0 2px 8px rgba(0,0,0,0.04); }
.card-header {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #f8fafc; border-bottom: 1px solid #f1f5f9;
}
.badge {
  font-size: 12px; font-weight: 600; padding: 4px 12px; border-radius: 20px;
}
.badge-primary { background: #ede9fe; color: #4f46e5; }
.badge-danger { background: #fef2f2; color: #dc2626; }
.badge-neutral { background: #f1f5f9; color: #475569; }
.sync-badge {
  font-size: 11px; font-weight: 500; padding: 2px 8px; border-radius: 10px;
  background: #dbeafe; color: #2563eb; white-space: nowrap;
}
.remove-btn {
  border: none; background: transparent; color: #94a3b8; cursor: pointer;
  padding: 6px; border-radius: 6px; transition: all 0.2s;
}
.remove-btn:hover { color: #ef4444; background: #fef2f2; }
.card-body { padding: 20px; display: flex; flex-direction: column; gap: 16px; }
.form-row-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.form-row { display: flex; flex-direction: column; gap: 6px; }
.form-label { font-size: 13px; font-weight: 600; color: #334155; letter-spacing: 0.3px; }
.form-input {
  width: 100%; height: 42px; padding: 0 14px; font-size: 14px; color: #0f172a;
  background: #f8fafc; border: 1.5px solid #e2e8f0; border-radius: 8px;
  outline: none; transition: all 0.2s ease; box-sizing: border-box;
}
.form-input:focus { border-color: #4f46e5; background: #fff; box-shadow: 0 0 0 3px rgba(79,70,229,0.08); }
.form-input::placeholder { color: #94a3b8; }
select.form-input {
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%2364748b' d='M6 8L1 3h10z'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 14px center; padding-right: 36px;
}
.add-party-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  border: 2px dashed #cbd5e1; background: transparent; color: #64748b;
  padding: 14px; border-radius: 12px; font-size: 14px; font-weight: 500;
  cursor: pointer; transition: all 0.2s;
}
.add-party-btn:hover { border-color: #4f46e5; color: #4f46e5; background: #f5f3ff; }
.subject-tag-row {
  display: flex; align-items: center; gap: 8px; min-height: 42px; flex-wrap: wrap;
}
.subject-tag {
  font-size: 12px; font-weight: 600; padding: 4px 12px; border-radius: 20px;
  white-space: nowrap; letter-spacing: 0.05px;
}
.exec-add-hint {
  font-size: 11px; color: #b45309; white-space: nowrap;
}
</style>
