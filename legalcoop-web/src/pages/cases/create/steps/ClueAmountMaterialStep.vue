<script setup lang="ts">
import AttachmentUploader from '../components/AttachmentUploader.vue'
import type { AssetFormState, AttachmentFormState, ClaimItemFormState, ClueFormState, IntakeMode } from '../types/caseCreate'

const props = defineProps<{
  intakeMode: IntakeMode | ''
  clues: ClueFormState[]
  assets: AssetFormState[]
  claimItems: ClaimItemFormState[]
  attachments: AttachmentFormState[]
}>()

const emit = defineEmits<{
  (e: 'update:clues', value: ClueFormState[]): void
  (e: 'update:assets', value: AssetFormState[]): void
  (e: 'update:claimItems', value: ClaimItemFormState[]): void
  (e: 'update:attachments', value: AttachmentFormState[]): void
}>()

function addClue() {
  emit('update:clues', [...props.clues, { clueType: '', sourceType: '', summary: '' }])
}

function updateClue(index: number, field: keyof ClueFormState, value: string) {
  const next = [...props.clues]
  next[index] = { ...next[index], [field]: value }
  emit('update:clues', next)
}

function removeClue(index: number) {
  emit('update:clues', props.clues.filter((_, i) => i !== index))
}

function addAsset() {
  emit('update:assets', [...props.assets, { level1Type: '', level2Type: '', valuation: undefined, sourceType: '' }])
}

function updateAsset(index: number, field: keyof AssetFormState, value: string) {
  const next = [...props.assets]
  next[index] = { ...next[index], [field]: value }
  emit('update:assets', next)
}

function removeAsset(index: number) {
  emit('update:assets', props.assets.filter((_, i) => i !== index))
}

function addClaim(itemCode: string) {
  if (props.claimItems.find((item) => item.itemCode === itemCode)) {
    return
  }
  emit('update:claimItems', [...props.claimItems, { itemCode, amount: undefined }])
}

function removeClaim(itemCode: string) {
  emit('update:claimItems', props.claimItems.filter((item) => item.itemCode !== itemCode))
}

function getClaimLabel(code: string): string {
  const map: Record<string, string> = {
    BASE_AMOUNT: '基础标的额',
    SIMPLE_INTEREST: '简化利息',
    PRINCIPAL: '本金',
    GENERAL_INTEREST: '一般利息',
    PENALTY: '违约金',
    LITIGATION_FEE: '诉讼费',
    PRESERVATION_FEE: '保全费',
    APPRAISAL_FEE: '评估费'
  }
  return map[code] || code
}
</script>

<template>
  <div class="engine-form">
    <!-- 标的额区 (Visible in all modes but behavior differs) -->
    <div v-if="props.intakeMode" class="form-section-card">
      <h4 class="section-subtitle">诉求与标的额 <span class="badge">{{ props.intakeMode }} 模式</span></h4>
      
      <div class="quick-add-bar">
        <template v-if="props.intakeMode === 'QUICK'">
          <span class="muted-text">极速建档：仅支持一键录入基础标的额</span>
          <button class="btn-tag" @click="addClaim('BASE_AMOUNT')" :disabled="props.claimItems.some(c => c.itemCode === 'BASE_AMOUNT')">+ 添加基础标的额</button>
        </template>
        <template v-else-if="props.intakeMode === 'STANDARD'">
          <span class="muted-text">标准建档：支持标的额与简化利息</span>
          <button class="btn-tag" @click="addClaim('BASE_AMOUNT')" :disabled="props.claimItems.some(c => c.itemCode === 'BASE_AMOUNT')">+ 添加标的额</button>
          <button class="btn-tag" @click="addClaim('SIMPLE_INTEREST')" :disabled="props.claimItems.some(c => c.itemCode === 'SIMPLE_INTEREST')">+ 添加简化利息</button>
        </template>
        <template v-else>
          <span class="muted-text">专业建档：支持精细化诉求拆解</span>
          <div class="tag-group">
            <button class="btn-tag" @click="addClaim('PRINCIPAL')">+ 本金</button>
            <button class="btn-tag" @click="addClaim('GENERAL_INTEREST')">+ 一般利息</button>
            <button class="btn-tag" @click="addClaim('PENALTY')">+ 违约金</button>
            <button class="btn-tag" @click="addClaim('LITIGATION_FEE')">+ 诉讼费</button>
            <button class="btn-tag" @click="addClaim('PRESERVATION_FEE')">+ 保全费</button>
            <button class="btn-tag" @click="addClaim('APPRAISAL_FEE')">+ 评估费</button>
          </div>
        </template>
      </div>

      <div v-if="props.claimItems.length > 0" class="items-list">
        <div v-for="item in props.claimItems" :key="item.itemCode" class="item-row">
          <div class="item-badge">{{ getClaimLabel(item.itemCode) }}</div>
          <div class="item-input">
            <span class="currency-symbol">¥</span>
            <input 
              type="number"
              class="form-input clean"
              placeholder="请输入金额"
              :value="item.amount"
              @input="emit('update:claimItems', props.claimItems.map(c => c.itemCode === item.itemCode ? { ...c, amount: parseFloat(($event.target as HTMLInputElement).value) } : c))"
            />
          </div>
          <button class="btn-icon" @click="removeClaim(item.itemCode)" title="移除">
            <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none"><path d="M18 6L6 18M6 6l12 12"></path></svg>
          </button>
        </div>
      </div>
      <div v-else class="empty-state mini">
        未添加任何金额诉求
      </div>
    </div>

    <!-- 线索区 -->
    <div class="form-section-card">
      <div class="section-header">
        <h4 class="section-subtitle">财产与执行线索</h4>
        <button v-if="props.intakeMode !== 'QUICK' || props.clues.length === 0" class="btn-add-mini" @click="addClue">+ 新增线索</button>
      </div>
      
      <div v-if="props.clues.length > 0" class="items-list">
        <div v-for="(clue, index) in props.clues" :key="index" class="list-card">
          <div class="card-header">
            <span class="card-title">线索 #{{ index + 1 }}</span>
            <button class="btn-icon danger" @click="removeClue(index)">
               <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
          </div>
          <div class="form-grid">
            <div class="form-row">
              <label class="form-label">线索类型</label>
              <select class="form-input" :value="clue.clueType" @change="updateClue(index, 'clueType', ($event.target as HTMLSelectElement).value)">
                <option value="">请选择类型</option>
                <option value="BANK_ACCOUNT">银行账户</option>
                <option value="REAL_ESTATE">房产不动产</option>
                <option value="VEHICLE">车辆机动车</option>
                <option value="DIGITAL_ASSET">网络资金账户</option>
                <option value="EQUITY">股权投资</option>
                <option value="OTHER">其他线索</option>
              </select>
            </div>
            <div class="form-row">
              <label class="form-label">线索来源</label>
              <select class="form-input" :value="clue.sourceType" @change="updateClue(index, 'sourceType', ($event.target as HTMLSelectElement).value)">
                <option value="">请选择来源</option>
                <option value="PARTY_REPORT">当事人提供</option>
                <option value="LAWYER_INVESTIGATION">律师调查</option>
                <option value="COURT_FEEDBACK">法院反馈</option>
              </select>
            </div>
            <div class="form-row full-width">
              <label class="form-label">线索详情/描述</label>
              <input class="form-input" :value="clue.summary" placeholder="如：招行尾号8888账户、上海市浦东新区某房产" @input="updateClue(index, 'summary', ($event.target as HTMLInputElement).value)" />
            </div>
          </div>
        </div>
        <p v-if="props.intakeMode === 'QUICK' && props.clues.length >= 1" class="muted-text small-margin" style="color: #ea580c">⚠️ 极速建档模式下，最多仅可添加 1 条核心线索。</p>
      </div>
      <div v-else class="empty-state">
        <svg viewBox="0 0 24 24" width="32" height="32" stroke="#cbd5e1" stroke-width="1.5" fill="none"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
        <p>暂无财产线索，可补充银行账户、房产等信息以供执行</p>
      </div>
    </div>

    <!-- 财产控制区 (Not visible in Quick mode) -->
    <div class="form-section-card" v-if="props.intakeMode !== 'QUICK'">
      <div class="section-header">
        <h4 class="section-subtitle">已控财产 / 查封扣押物</h4>
        <button class="btn-add-mini" @click="addAsset">+ 新增财产</button>
      </div>
      
      <div v-if="props.assets.length > 0" class="items-list">
        <div v-for="(asset, index) in props.assets" :key="index" class="list-card">
          <div class="card-header">
            <span class="card-title">财产 #{{ index + 1 }}</span>
            <button class="btn-icon danger" @click="removeAsset(index)">
               <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2" fill="none"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
            </button>
          </div>
          <div class="form-grid">
             <div class="form-row">
              <label class="form-label">财产主分类</label>
              <select class="form-input" :value="asset.level1Type" @change="updateAsset(index, 'level1Type', ($event.target as HTMLSelectElement).value)">
                <option value="">请选择</option>
                <option value="REAL_ESTATE">不动产</option>
                <option value="MOVABLE_PROPERTY">动产</option>
                <option value="RIGHTS">财产性权利</option>
              </select>
            </div>
            <div class="form-row">
              <label class="form-label">控制状态来源</label>
              <select class="form-input" :value="asset.sourceType" @change="updateAsset(index, 'sourceType', ($event.target as HTMLSelectElement).value)">
                <option value="">请选择</option>
                <option value="PRE_LITIGATION_PRESERVATION">诉前保全</option>
                <option value="LITIGATION_PRESERVATION">诉讼保全</option>
                <option value="ENFORCEMENT_SEIZURE">执行查封</option>
              </select>
            </div>
          </div>
        </div>
      </div>
      <div v-else class="empty-state">
        <svg viewBox="0 0 24 24" width="32" height="32" stroke="#cbd5e1" stroke-width="1.5" fill="none"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
        <p>暂无已控财产录入</p>
      </div>
    </div>

    <!-- 材料附件区 -->
    <div class="form-section-card">
      <h4 class="section-subtitle">支撑材料与附件上传</h4>
      <AttachmentUploader :model-value="props.attachments" @update:model-value="emit('update:attachments', $event)" />
    </div>
  </div>
</template>

<style scoped>
.engine-form {
  --lc-surface: var(--surface, #f9f9ff);
  --lc-surface-low: var(--surface-container-low, #f0f3ff);
  --lc-surface-lowest: var(--surface-container-lowest, #ffffff);
  --lc-surface-high: var(--surface-container-high, #dfe8ff);
  --lc-primary: var(--primary, #0037d0);
  --lc-primary-container: var(--primary_container, #1b4dff);
  --lc-on-surface: var(--on_surface, #111c2d);
  --lc-on-secondary: var(--on_secondary_container, #586579);
  --lc-link: var(--on_primary_fixed_variant, #0032c3);
  --lc-danger: var(--tertiary_container, #c51d13);
  --lc-ghost-border: var(--border-default, rgba(196, 197, 217, 0.15));

  display: flex;
  flex-direction: column;
  gap: 24px;
}

.form-section-card {
  background: var(--lc-surface-lowest);
  border: 1px solid var(--lc-ghost-border);
  border-radius: 6px;
  padding: 24px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: var(--lc-surface-low);
  border-radius: 4px;
  padding: 10px 12px;
  margin-bottom: 20px;
}

.section-subtitle {
  font-size: 1rem;
  font-weight: 700;
  color: var(--lc-on-surface);
  margin: 0;
}

.section-header .section-subtitle {
  border: none;
  padding: 0;
  margin: 0;
}

.badge {
  display: inline-block;
  padding: 2px 6px;
  background: var(--lc-surface-high);
  color: var(--lc-on-secondary);
  border-radius: 4px;
  font-size: 0.6875rem;
  font-weight: 500;
  margin-left: 8px;
  vertical-align: middle;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 20px;
}

.form-row {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.form-row.full-width {
  grid-column: 1 / -1;
}

.form-label {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--lc-on-surface);
}

.form-input {
  width: 100%;
  border: 1px solid var(--lc-ghost-border);
  border-radius: 4px;
  padding: 10px 14px;
  font-size: 0.875rem;
  color: var(--lc-on-surface);
  background: var(--lc-surface-lowest);
  transition: all 0.2s ease;
  box-sizing: border-box;
}

.form-input:focus {
  border: 2px solid var(--lc-primary);
  box-shadow: none;
  outline: none;
}

/* Custom layout elements */
.quick-add-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}

.muted-text {
  font-size: 0.875rem;
  color: var(--lc-on-secondary);
  margin-right: 8px;
}

.btn-tag {
  background: var(--lc-surface-low);
  border: 1px solid var(--lc-ghost-border);
  color: var(--lc-on-surface);
  padding: 6px 12px;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-tag:hover {
  background: var(--lc-surface-high);
  border-color: var(--lc-primary);
  color: var(--lc-primary);
}

.btn-tag:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  pointer-events: none;
}

.tag-group {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.btn-add-mini {
  background: none;
  border: none;
  color: var(--lc-link);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
}

.btn-add-mini:hover {
  text-decoration: underline;
}

.items-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.item-row {
  display: flex;
  align-items: center;
  gap: 12px;
  background: var(--lc-surface-low);
  padding: 12px 16px;
  border-radius: 4px;
  border: 1px solid var(--lc-ghost-border);
}

.item-badge {
  background: var(--lc-surface-high);
  color: var(--lc-primary);
  font-size: 0.6875rem;
  font-weight: 700;
  padding: 4px 10px;
  border-radius: 4px;
  min-width: 80px;
  text-align: center;
}

.item-input {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
}

.currency-symbol {
  color: var(--lc-on-secondary);
  font-weight: 600;
}

.form-input.clean {
  border: none;
  border-bottom: 1px solid var(--lc-ghost-border);
  border-radius: 0;
  padding: 6px 0;
  background: transparent;
  font-size: 16px;
  font-weight: 600;
  max-width: 200px;
}

.form-input.clean:focus {
  box-shadow: none;
  border-bottom: 2px solid var(--lc-primary);
}

.list-card {
  border: 1px solid var(--lc-ghost-border);
  border-radius: 4px;
  padding: 16px;
  background: var(--lc-surface-lowest);
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.card-title {
  font-size: 0.6875rem;
  font-weight: 700;
  color: var(--lc-on-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.btn-icon {
  background: transparent;
  border: none;
  color: var(--lc-on-secondary);
  cursor: pointer;
  padding: 4px;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.btn-icon:hover {
  background: var(--lc-surface-high);
  color: var(--lc-on-surface);
}

.btn-icon.danger:hover {
  background: var(--lc-danger);
  color: var(--lc-surface-lowest);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 0;
  color: var(--lc-on-secondary);
  gap: 12px;
  font-size: 0.875rem;
  background: var(--lc-surface-low);
  border-radius: 4px;
  border: 1px dashed var(--lc-ghost-border);
}

.empty-state.mini {
  padding: 20px 0;
  flex-direction: row;
}

.small-margin { margin-top: 8px; }
</style>
