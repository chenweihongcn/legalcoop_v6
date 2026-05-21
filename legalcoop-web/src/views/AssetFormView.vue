<script setup lang="ts">
import { ref, computed, onMounted, watch, nextTick } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { assetApi } from '../api/assets'
import type { AssetDictNode, AssetCreateReq, AssetUpdateReq } from '../api/assets'
import { caseApi } from '../api/cases'
import { graphApi } from '../api/graph'
import BusinessBackButton from '../components/common/BusinessBackButton.vue'
import type { CaseListItemDTO } from '../types/cases'
import type { NodeDTO } from '../types/graph'

const router = useRouter()
const route = useRoute()
const editId = computed(() => route.params.assetId as string | undefined)
const isEdit = computed(() => !!editId.value)

// ── Dict tree ──
const dictTree = ref<AssetDictNode[]>([])
const level2Options = computed(() => dictTree.value.find(d => d.code === form.value.level1Code)?.children || [])
const level3Options = computed(() => level2Options.value.find(d => d.code === form.value.level2Code)?.children || [])

// ── PAC manual review required ext fields ──
const requiresManualReviewExtFields = computed(() => form.value.level2Code === 'PAC_OP_MANUAL_REVIEW')

// ── Case selector ──
const caseList = ref<CaseListItemDTO[]>([])
const caseModeAll = ref(false)
const caseKeyword = ref('')
const caseDropdownOpen = ref(false)
const selectedCaseLabel = computed(() => {
  const c = caseList.value.find(c => c.id === form.value.caseId)
  return c ? `[${c.caseNo}] ${c.caseName}` : ''
})
const filteredCases = computed(() => {
  const kw = caseKeyword.value.toLowerCase()
  if (!kw) return caseList.value
  return caseList.value.filter(c =>
    c.caseNo?.toLowerCase().includes(kw) ||
    c.caseName?.toLowerCase().includes(kw) ||
    c.clientName?.toLowerCase().includes(kw)
  )
})
async function loadCases() {
  try {
    const res = caseModeAll.value
      ? await caseApi.listCases({ pageSize: 200 })
      : await caseApi.listMyCases({ pageSize: 200 })
    caseList.value = res.items || []
  } catch { /* silent */ }
}
function selectCase(c: CaseListItemDTO) {
  form.value.caseId = c.id
  caseKeyword.value = ''
  caseDropdownOpen.value = false
  loadSubjects()
}
function clearCase() {
  form.value.caseId = ''
  form.value.subjectId = ''
  subjectNodes.value = []
}
function closeCaseDropdown(e: FocusEvent) {
  const el = e.currentTarget as HTMLElement
  if (!el?.contains(e.relatedTarget as Node)) caseDropdownOpen.value = false
}

// ── Subject selector ──
const subjectNodes = ref<NodeDTO[]>([])
async function loadSubjects() {
  if (!form.value.caseId) { subjectNodes.value = []; return }
  try {
    const data = await graphApi.getGraph(form.value.caseId)
    subjectNodes.value = (data.nodes ?? []).filter(n => ['PERSON', 'COMPANY'].includes(n.type))
  } catch { subjectNodes.value = [] }
}
function selectSubject(nodeId: string) {
  form.value.subjectId = nodeId
  // Auto-fill holder info
  const node = subjectNodes.value.find(n => n.id === nodeId)
  if (node) {
    form.value.holderName = node.label || ''
    // Extract ID number from summary (format: "...XXXX" masked)
    if (node.summary) form.value.holderIdNo = node.summary
  }
}

// ── Source channel preset ──
const SOURCE_CHANNEL_OPTIONS = [
  '银行查控反馈', '法院执行信息', '当事人申报',
  '工商登记查询', '房产登记查询', '车辆登记查询', '其他',
]
const sourceChannelCustom = ref(false)

// ── Platform name preset ──
const PLATFORM_OPTIONS = [
  '工商银行', '建设银行', '农业银行', '中国银行', '招商银行',
  '交通银行', '邮储银行', '中信证券', '国泰君安', '其他',
]
const platformCustom = ref(false)

// ── Form state ──
const form = ref({
  caseId: (route.query.caseId as string) || '',
  subjectId: '',
  assetName: '',
  level1Code: '', level2Code: '', level3Code: '',
  ownershipStatus: 'OWNED',
  controlStatus: 'DISCOVERED',
  clueReliability: 'INITIAL',
  liquidityLevel: 'UNKNOWN',
  disposalPriority: 'NORMAL',
  estimatedValue: '',
  currency: 'CNY',
  sourceChannel: '', sourceNote: '',
  propertyDescription: '', rightsBasis: '',
  holderName: '', holderIdNo: '',
  relatedPlatformName: '', relatedAccountIdentifier: '',
  // OTHER_PROPERTY ext fields
  classify_reason: '',
  suggested_target_category: '',
  clue_maturity: '',
  next_verify_date: '',
  // Generic ext data
  extDataRaw: '',
})

const submitting = ref(false)
const error = ref('')
const loadingSeed = ref(false)

// Level cascade reset (skip during edit load)
watch(() => form.value.level1Code, () => { if (!loadingSeed.value) { form.value.level2Code = ''; form.value.level3Code = '' } })
watch(() => form.value.level2Code, () => { if (!loadingSeed.value) { form.value.level3Code = '' } })

// ── Label maps ──
const controlOptions = [
  { code: 'DISCOVERED', label: '已发现' }, { code: 'FROZEN', label: '已冻结' },
  { code: 'SEIZED', label: '已查封' }, { code: 'DEDUCTED', label: '已扣划' },
  { code: 'UNFROZEN', label: '已解冻' }, { code: 'RELEASED', label: '已解封' },
  { code: 'UNKNOWN', label: '未知' },
]
const reliabilityOptions = [
  { code: 'INITIAL', label: '初步线索' }, { code: 'VERIFIED', label: '已核实' },
  { code: 'EVIDENCE_CHAIN', label: '已形成证据链' }, { code: 'INVALID', label: '无效' },
]
const liquidityOptions = [
  { code: 'HIGH', label: '高' }, { code: 'MEDIUM', label: '中' },
  { code: 'LOW', label: '低' }, { code: 'UNKNOWN', label: '未知' },
]
const priorityOptions = [
  { code: 'URGENT', label: '紧急' }, { code: 'HIGH', label: '高' },
  { code: 'NORMAL', label: '常规' }, { code: 'LOW', label: '低' },
]
const ownershipOptions = [
  { code: 'OWNED', label: '被执行人所有' }, { code: 'SHARED', label: '共有' },
  { code: 'DISPUTED', label: '权属争议' }, { code: 'UNKNOWN', label: '待查' },
]

// ── Load dict tree ──
async function loadDicts() {
  try {
    dictTree.value = await assetApi.getDictTree()
  } catch (e: unknown) {
    dictTree.value = []
    error.value = (e as any)?.response?.data?.message || (e as Error)?.message || 'PAC 财产目录加载失败'
  }
}

// ── Load existing asset for edit ──
async function loadExisting() {
  if (!editId.value) return
  try {
    const d = await assetApi.getDetail(editId.value)
    form.value.caseId = d.caseId
    await loadSubjects() // Load subjects for the case
    form.value.subjectId = d.subjectId || ''
    form.value.assetName = d.assetName
    form.value.level1Code = d.level1Code
    // Set level2/3 after level1 without triggering cascade watchers
    loadingSeed.value = true
    await nextTick()
    form.value.level2Code = d.level2Code
    await nextTick()
    form.value.level3Code = d.level3Code || ''
    await nextTick()
    loadingSeed.value = false
    form.value.ownershipStatus = d.ownershipStatus
    form.value.controlStatus = d.controlStatus
    form.value.clueReliability = d.clueReliability
    form.value.liquidityLevel = d.liquidityLevel
    form.value.disposalPriority = d.disposalPriority
    form.value.estimatedValue = d.estimatedValue || ''
    form.value.currency = d.currency || 'CNY'
    form.value.sourceChannel = d.sourceChannel || ''
    form.value.sourceNote = d.sourceNote || ''
    form.value.propertyDescription = d.propertyDescription || ''
    form.value.rightsBasis = d.rightsBasis || ''
    form.value.holderName = d.holderName || ''
    form.value.holderIdNo = d.holderIdNo || ''
    form.value.relatedPlatformName = d.relatedPlatformName || ''
    form.value.relatedAccountIdentifier = d.relatedAccountIdentifier || ''
    if (d.extData) {
      form.value.classify_reason = d.extData.classify_reason || ''
      form.value.suggested_target_category = d.extData.suggested_target_category || ''
      form.value.clue_maturity = d.extData.clue_maturity || ''
      form.value.next_verify_date = d.extData.next_verify_date || ''
    }
  } catch (e: unknown) { error.value = '加载失败' }
}

// ── Build ext data ──
function buildExtData(): Record<string, any> {
  const ext: Record<string, any> = {}
  if (requiresManualReviewExtFields.value) {
    ext.classify_reason = form.value.classify_reason
    ext.suggested_target_category = form.value.suggested_target_category
    ext.clue_maturity = form.value.clue_maturity
    ext.next_verify_date = form.value.next_verify_date
  }
  return ext
}

// ── Validate ──
function validate(): string | null {
  if (!dictTree.value.length) return 'PAC 财产目录加载失败，请稍后重试'
  if (!form.value.assetName.trim()) return '请输入财产名称'
  if (!form.value.caseId.trim()) return '请输入所属案件 ID'
  if (!form.value.level1Code) return '请选择一级分类'
  if (!form.value.level2Code) return '请选择二级分类'
  if (requiresManualReviewExtFields.value) {
    if (!form.value.classify_reason.trim()) return '待人工审计类必须填写：归类说明'
    if (!form.value.suggested_target_category.trim()) return '待人工审计类必须填写：建议转入目标类别'
    if (!form.value.clue_maturity.trim()) return '待人工审计类必须填写：线索成熟度'
    if (!form.value.next_verify_date.trim()) return '待人工审计类必须填写：下次核验时间'
  }
  return null
}

// ── Submit ──
async function handleSubmit() {
  const msg = validate()
  if (msg) { error.value = msg; return }

  submitting.value = true; error.value = ''
  try {
    const ext = buildExtData()
    if (isEdit.value) {
      // UPDATE — 不能修分类，只能更新基础字段
      const req: AssetUpdateReq = {
        assetName: form.value.assetName,
        subjectId: form.value.subjectId || undefined,
        ownershipStatus: form.value.ownershipStatus,
        controlStatus: form.value.controlStatus,
        clueReliability: form.value.clueReliability,
        liquidityLevel: form.value.liquidityLevel,
        disposalPriority: form.value.disposalPriority,
        estimatedValue: form.value.estimatedValue ? parseFloat(form.value.estimatedValue) : undefined,
        currency: form.value.currency,
        sourceChannel: form.value.sourceChannel || undefined,
        sourceNote: form.value.sourceNote || undefined,
        propertyDescription: form.value.propertyDescription || undefined,
        rightsBasis: form.value.rightsBasis || undefined,
        holderName: form.value.holderName || undefined,
        holderIdNo: form.value.holderIdNo || undefined,
        relatedPlatformName: form.value.relatedPlatformName || undefined,
        relatedAccountIdentifier: form.value.relatedAccountIdentifier || undefined,
        extData: Object.keys(ext).length > 0 ? ext : undefined,
      }
      await assetApi.update(editId.value!, req)
    } else {
      // CREATE
      const req: AssetCreateReq = {
        caseId: form.value.caseId,
        subjectId: form.value.subjectId || undefined,
        assetName: form.value.assetName,
        level1Code: form.value.level1Code,
        level2Code: form.value.level2Code,
        level3Code: form.value.level3Code || undefined,
        ownershipStatus: form.value.ownershipStatus,
        controlStatus: form.value.controlStatus,
        clueReliability: form.value.clueReliability,
        liquidityLevel: form.value.liquidityLevel,
        disposalPriority: form.value.disposalPriority,
        estimatedValue: form.value.estimatedValue ? parseFloat(form.value.estimatedValue) : undefined,
        currency: form.value.currency,
        sourceChannel: form.value.sourceChannel || undefined,
        sourceNote: form.value.sourceNote || undefined,
        propertyDescription: form.value.propertyDescription || undefined,
        rightsBasis: form.value.rightsBasis || undefined,
        holderName: form.value.holderName || undefined,
        holderIdNo: form.value.holderIdNo || undefined,
        relatedPlatformName: form.value.relatedPlatformName || undefined,
        relatedAccountIdentifier: form.value.relatedAccountIdentifier || undefined,
        extData: Object.keys(ext).length > 0 ? ext : undefined,
      }
      await assetApi.create(req)
    }
    router.push({ name: 'assets' })
  } catch (e: any) {
    error.value = e.response?.data?.message || e.message || '提交失败'
  } finally { submitting.value = false }
}

onMounted(async () => {
  await Promise.all([loadDicts(), loadCases()])
  if (isEdit.value) {
    await loadExisting()
    // Detect custom source channel / platform
    if (form.value.sourceChannel && !SOURCE_CHANNEL_OPTIONS.includes(form.value.sourceChannel)) sourceChannelCustom.value = true
    if (form.value.relatedPlatformName && !PLATFORM_OPTIONS.includes(form.value.relatedPlatformName)) platformCustom.value = true
  }
})
</script>

<template>
  <div class="asset-form-page">
    <header class="form-header">
      <BusinessBackButton class="btn-back" />
      <h1>{{ isEdit ? '编辑财产' : '录入财产' }}</h1>
    </header>

    <div v-if="error" class="err-banner">{{ error }}</div>

    <form @submit.prevent="handleSubmit" class="asset-form">
      <!-- Section: 基本信息 -->
      <section class="form-section">
        <h2>基本信息</h2>
        <div class="field-grid">
          <div class="field">
            <label>财产名称 <span class="req">*</span></label>
            <input v-model="form.assetName" placeholder="如：张三名下工行尾号1234存款" />
          </div>
          <div class="field">
            <label>所属案件 <span class="req">*</span></label>
            <div v-if="isEdit" class="readonly-value">{{ selectedCaseLabel || form.caseId }}</div>
            <div v-else class="case-selector" @focusout="closeCaseDropdown">
              <div class="case-selector-header">
                <div class="case-input-wrap" @click="caseDropdownOpen = true">
                  <input
                    v-if="!form.caseId || caseDropdownOpen"
                    v-model="caseKeyword"
                    placeholder="搜索案号、案件名或委托人"
                    @focus="caseDropdownOpen = true"
                  />
                  <div v-else class="selected-case" @click.stop="caseDropdownOpen = true">
                    {{ selectedCaseLabel }}
                    <button type="button" class="clear-btn" @click.stop="clearCase">✕</button>
                  </div>
                </div>
                <label class="mode-toggle">
                  <input type="checkbox" v-model="caseModeAll" @change="loadCases" />
                  <span>全部案件</span>
                </label>
              </div>
              <ul v-if="caseDropdownOpen && filteredCases.length" class="case-dropdown">
                <li v-for="c in filteredCases" :key="c.id" @mousedown.prevent="selectCase(c)">
                  <strong>[{{ c.caseNo }}]</strong> {{ c.caseName }}
                  <span v-if="c.clientName" class="case-client">- {{ c.clientName }}</span>
                </li>
              </ul>
              <div v-if="caseDropdownOpen && !filteredCases.length" class="case-dropdown empty">无匹配案件</div>
            </div>
          </div>
          <div class="field">
            <label>被执行主体</label>
            <select v-model="form.subjectId" @change="selectSubject(form.subjectId)" :disabled="!form.caseId">
              <option value="">{{ form.caseId ? '请选择主体' : '请先选择案件' }}</option>
              <option v-for="node in subjectNodes" :key="node.id" :value="node.id">{{ node.label }}</option>
            </select>
          </div>
        </div>
      </section>

      <!-- Section: 分类 -->
      <section class="form-section">
        <h2>分类 <span v-if="isEdit" class="hint">（编辑模式不能修改分类，请用「分类调整」功能）</span></h2>
        <div class="field-grid">
          <div class="field">
            <label>一级分类 <span class="req">*</span></label>
            <select v-model="form.level1Code" :disabled="isEdit || !dictTree.length">
              <option value="">请选择</option>
              <option v-for="d in dictTree" :key="d.code" :value="d.code">{{ d.name }}</option>
            </select>
          </div>
          <div class="field">
            <label>二级分类 <span class="req">*</span></label>
            <select v-model="form.level2Code" :disabled="isEdit || !level2Options.length">
              <option value="">请选择</option>
              <option v-for="d in level2Options" :key="d.code" :value="d.code">{{ d.name }}</option>
            </select>
          </div>
          <div class="field" v-if="level3Options.length">
            <label>三级分类</label>
            <select v-model="form.level3Code" :disabled="isEdit">
              <option value="">全部</option>
              <option v-for="d in level3Options" :key="d.code" :value="d.code">{{ d.name }}</option>
            </select>
          </div>
        </div>
      </section>

      <!-- Section: PAC_OP_MANUAL_REVIEW 必填扩展字段 -->
      <section class="form-section other-section" v-if="requiresManualReviewExtFields">
        <h2>⚠️ 待人工审计财产必填信息</h2>
        <p class="other-hint">当分类为「待人工审计财产权益」时，以下字段为强制必填。</p>
        <div class="field-grid">
          <div class="field">
            <label>归类说明 <span class="req">*</span></label>
            <textarea v-model="form.classify_reason" rows="2" placeholder="说明为什么进入待人工审计"></textarea>
          </div>
          <div class="field">
            <label>建议转入目标类别 <span class="req">*</span></label>
            <select v-model="form.suggested_target_category">
              <option value="">请选择</option>
              <option v-for="d in dictTree" :key="d.code" :value="d.code">{{ d.name }}</option>
            </select>
          </div>
          <div class="field">
            <label>线索成熟度 <span class="req">*</span></label>
            <select v-model="form.clue_maturity">
              <option value="">请选择</option>
              <option value="RAW">原始线索</option>
              <option value="PRELIMINARY">初步核实</option>
              <option value="MATURE">成熟可用</option>
            </select>
          </div>
          <div class="field">
            <label>下次核验时间 <span class="req">*</span></label>
            <input type="date" v-model="form.next_verify_date" />
          </div>
        </div>
      </section>

      <!-- Section: 属性标签 -->
      <section class="form-section">
        <h2>属性标签</h2>
        <div class="field-grid">
          <div class="field">
            <label>权属状态</label>
            <select v-model="form.ownershipStatus">
              <option v-for="o in ownershipOptions" :key="o.code" :value="o.code">{{ o.label }}</option>
            </select>
          </div>
          <div class="field">
            <label>控制状态</label>
            <select v-model="form.controlStatus">
              <option v-for="o in controlOptions" :key="o.code" :value="o.code">{{ o.label }}</option>
            </select>
          </div>
          <div class="field">
            <label>线索可信度</label>
            <select v-model="form.clueReliability">
              <option v-for="o in reliabilityOptions" :key="o.code" :value="o.code">{{ o.label }}</option>
            </select>
          </div>
          <div class="field">
            <label>变现能力</label>
            <select v-model="form.liquidityLevel">
              <option v-for="o in liquidityOptions" :key="o.code" :value="o.code">{{ o.label }}</option>
            </select>
          </div>
          <div class="field">
            <label>处置优先级</label>
            <select v-model="form.disposalPriority">
              <option v-for="o in priorityOptions" :key="o.code" :value="o.code">{{ o.label }}</option>
            </select>
          </div>
        </div>
      </section>

      <!-- Section: 估值与线索 -->
      <section class="form-section">
        <h2>估值与线索</h2>
        <div class="field-grid">
          <div class="field">
            <label>估值金额</label>
            <input v-model="form.estimatedValue" type="number" step="0.01" placeholder="元" />
          </div>
          <div class="field">
            <label>币种</label>
            <select v-model="form.currency">
              <option value="CNY">人民币</option>
              <option value="USD">美元</option>
              <option value="EUR">欧元</option>
            </select>
          </div>
          <div class="field">
            <label>来源渠道</label>
            <select v-if="!sourceChannelCustom" :value="form.sourceChannel" @change="(e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v === '__OTHER__') { sourceChannelCustom = true; form.sourceChannel = '' } else { form.sourceChannel = v } }">
              <option value="">请选择</option>
              <option v-for="s in SOURCE_CHANNEL_OPTIONS.filter(s => s !== '其他')" :key="s" :value="s">{{ s }}</option>
              <option value="__OTHER__">其他（自定义）</option>
            </select>
            <div v-else class="custom-input-wrap">
              <input v-model="form.sourceChannel" placeholder="自定义来源渠道" />
              <button type="button" class="switch-btn" @click="sourceChannelCustom = false; form.sourceChannel = ''">返回选择</button>
            </div>
          </div>
          <div class="field full-width">
            <label>来源说明</label>
            <textarea v-model="form.sourceNote" rows="2" placeholder="详细线索说明"></textarea>
          </div>
        </div>
      </section>

      <!-- Section: 权属信息 -->
      <section class="form-section">
        <h2>权属信息</h2>
        <div class="field-grid">
          <div class="field full-width">
            <label>财产描述</label>
            <textarea v-model="form.propertyDescription" rows="2" placeholder="详细的财产描述信息"></textarea>
          </div>
          <div class="field full-width">
            <label>权属依据</label>
            <textarea v-model="form.rightsBasis" rows="2" placeholder="权属依据说明"></textarea>
          </div>
          <div class="field">
            <label>持有人姓名</label>
            <input v-model="form.holderName" />
          </div>
          <div class="field">
            <label>持有人证件号</label>
            <input v-model="form.holderIdNo" />
          </div>
          <div class="field">
            <label>关联平台名称</label>
            <select v-if="!platformCustom" :value="form.relatedPlatformName" @change="(e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v === '__OTHER__') { platformCustom = true; form.relatedPlatformName = '' } else { form.relatedPlatformName = v } }">
              <option value="">请选择</option>
              <option v-for="p in PLATFORM_OPTIONS.filter(p => p !== '其他')" :key="p" :value="p">{{ p }}</option>
              <option value="__OTHER__">其他（自定义）</option>
            </select>
            <div v-else class="custom-input-wrap">
              <input v-model="form.relatedPlatformName" placeholder="自定义平台名称" />
              <button type="button" class="switch-btn" @click="platformCustom = false; form.relatedPlatformName = ''">返回选择</button>
            </div>
          </div>
          <div class="field">
            <label>关联账号标识</label>
            <input v-model="form.relatedAccountIdentifier" placeholder="如：卡号尾号、账户号" />
          </div>
        </div>
      </section>

      <!-- Submit -->
      <div class="form-actions">
        <button type="button" class="btn-cancel" @click="router.back()">取消</button>
        <button type="submit" class="btn-submit" :disabled="submitting">
          {{ submitting ? '提交中...' : (isEdit ? '保存修改' : '录入财产') }}
        </button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.asset-form-page { font-family: 'Inter', 'PingFang SC', sans-serif; }
.form-header { display: flex; align-items: center; gap: 16px; margin-bottom: 24px; }
.form-header h1 { font-size: 22px; font-weight: 700; margin: 0; }
.btn-back { background: none; border: none; color: var(--color-primary); font-size: 14px; cursor: pointer; padding: 4px 0; }
.btn-back:hover { text-decoration: underline; }

.err-banner { background: rgba(239,68,68,0.1); color: #ef4444; padding: 10px 16px; border-radius: 8px; margin-bottom: 16px; font-size: 13px; }

.form-section { margin-bottom: 28px; }
.form-section h2 { font-size: 15px; font-weight: 700; margin: 0 0 12px; padding-bottom: 6px; border-bottom: 1px solid var(--color-border); }
.hint { font-size: 11px; font-weight: 400; color: var(--color-text-secondary); margin-left: 8px; }
.other-section { background: rgba(245,158,11,0.05); border: 1px solid rgba(245,158,11,0.2); border-radius: 10px; padding: 16px; }
.other-hint { font-size: 12px; color: #d97706; margin: 0 0 12px; }

.field-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; }
.field { display: flex; flex-direction: column; gap: 4px; }
.field.full-width { grid-column: 1 / -1; }
.field label { font-size: 12px; font-weight: 600; color: var(--color-text-secondary); }
.req { color: #ef4444; }
.field input, .field select, .field textarea {
  background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-border);
  border-radius: 6px; padding: 8px 10px; font-size: 13px; outline: none; transition: border-color 0.15s;
}
.field input:focus, .field select:focus, .field textarea:focus { border-color: var(--color-primary); }
.field input:disabled, .field select:disabled { opacity: 0.5; cursor: not-allowed; }
.field textarea { resize: vertical; min-height: 40px; }

/* Case selector */
.case-selector { position: relative; }
.case-selector-header { display: flex; align-items: center; gap: 8px; }
.case-input-wrap { flex: 1; position: relative; }
.case-input-wrap input { width: 100%; background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-border); border-radius: 6px; padding: 8px 10px; font-size: 13px; outline: none; }
.case-input-wrap input:focus { border-color: var(--color-primary); }
.selected-case { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 6px; padding: 8px 10px; font-size: 13px; display: flex; justify-content: space-between; align-items: center; cursor: pointer; }
.clear-btn { background: none; border: none; cursor: pointer; color: var(--color-text-secondary); font-size: 14px; padding: 0 2px; }
.mode-toggle { display: flex; align-items: center; gap: 4px; font-size: 11px; color: var(--color-text-secondary); white-space: nowrap; cursor: pointer; }
.mode-toggle input { margin: 0; }
.case-dropdown { position: absolute; z-index: 20; top: 100%; left: 0; right: 0; max-height: 220px; overflow-y: auto; background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 8px; margin-top: 4px; box-shadow: 0 4px 16px rgba(0,0,0,0.12); list-style: none; padding: 4px 0; }
.case-dropdown li { padding: 8px 12px; font-size: 13px; cursor: pointer; }
.case-dropdown li:hover { background: rgba(99,102,241,0.08); }
.case-dropdown li strong { color: var(--color-primary); }
.case-client { color: var(--color-text-secondary); font-size: 12px; }
.case-dropdown.empty { padding: 12px; font-size: 12px; color: var(--color-text-secondary); text-align: center; }
.readonly-value { background: var(--color-surface); border: 1px solid var(--color-border); border-radius: 6px; padding: 8px 10px; font-size: 13px; opacity: 0.6; }

/* Custom input with switch-back button */
.custom-input-wrap { display: flex; gap: 6px; align-items: center; }
.custom-input-wrap input { flex: 1; background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-border); border-radius: 6px; padding: 8px 10px; font-size: 13px; outline: none; }
.custom-input-wrap input:focus { border-color: var(--color-primary); }
.switch-btn { background: none; border: 1px solid var(--color-border); border-radius: 6px; padding: 6px 10px; font-size: 11px; color: var(--color-text-secondary); cursor: pointer; white-space: nowrap; }
.switch-btn:hover { border-color: var(--color-primary); color: var(--color-primary); }

.form-actions { display: flex; justify-content: flex-end; gap: 10px; padding-top: 16px; border-top: 1px solid var(--color-border); }
.btn-cancel { background: transparent; color: var(--color-text-secondary); border: 1px solid var(--color-border); border-radius: 8px; padding: 9px 20px; font-size: 13px; cursor: pointer; }
.btn-submit {
  background: linear-gradient(135deg, #6366f1, #818cf8); color: white; border: none;
  padding: 9px 24px; border-radius: 8px; font-size: 13px; font-weight: 600; cursor: pointer;
  transition: all 0.2s; box-shadow: 0 2px 8px rgba(99,102,241,0.2);
}
.btn-submit:hover { transform: translateY(-1px); box-shadow: 0 4px 16px rgba(99,102,241,0.35); }
.btn-submit:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }

@media (max-width: 700px) { .field-grid { grid-template-columns: 1fr; } }
</style>
