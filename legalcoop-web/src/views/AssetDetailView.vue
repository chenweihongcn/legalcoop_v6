<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { assetApi } from '../api/assets'
import '../styles/workbench-ledger.css'
import BusinessBackButton from '../components/common/BusinessBackButton.vue'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import type { AssetDetail, AssetAuditLog, AssetDictNode, AssetReclassifyReq } from '../api/assets'

const router = useRouter()
const route = useRoute()
const assetId = computed(() => route.params.assetId as string)

const asset = ref<AssetDetail | null>(null)
const auditLogs = ref<AssetAuditLog[]>([])
const dictTree = ref<AssetDictNode[]>([])
const loading = ref(true)
const error = ref('')

// ── Reclassify Dialog ──
const showReclass = ref(false)
const reclassForm = ref({ level1Code: '', level2Code: '', level3Code: '', reason: '',
  classify_reason: '', suggested_target_category: '', clue_maturity: '', next_verify_date: '' })
const reclassError = ref('')
const reclassSubmitting = ref(false)

const rcLevel2 = computed(() => dictTree.value.find(d => d.code === reclassForm.value.level1Code)?.children || [])
const rcLevel3 = computed(() => rcLevel2.value.find(d => d.code === reclassForm.value.level2Code)?.children || [])
const rcRequiresManualReviewExtFields = computed(() => reclassForm.value.level2Code === 'PAC_OP_MANUAL_REVIEW')

// ── Labels ──
const controlLabels: Record<string, string> = {
  FROZEN_BY_COURT: '法院冻结', THIRD_PARTY: '第三方持有', DEBTOR_POSSESS: '被执行人占有',
  DISCOVERED: '已发现', LOCATED: '已定位', CONTROLLED: '已控制',
  FROZEN: '已冻结', SEALED: '已查封', SEIZED: '已查封', DEDUCTED: '已扣划',
  CONFIRMED: '已确认', LOST: '已灭失', UNFROZEN: '已解冻', RELEASED: '已解封', UNKNOWN: '未知',
}
const reliabilityLabels: Record<string, string> = { INITIAL: '初步线索', VERIFIED: '已核实', EVIDENCE_CHAIN: '已形成证据链', INVALID: '无效' }
const liquidityLabels: Record<string, string> = { HIGH: '高', MEDIUM: '中', LOW: '低', ILLIQUID: '不可变现', UNKNOWN: '未知' }
const priorityLabels: Record<string, string> = { URGENT: '紧急', HIGH: '高', NORMAL: '常规', LOW: '低' }
const ownershipLabels: Record<string, string> = { OWNED: '被执行人所有', SHARED: '共有', DISPUTED: '权属争议', UNKNOWN: '待查' }
const execStatusLabels: Record<string, string> = {
  PENDING: '待处理', FROZEN: '已冻结', AUCTION: '拍卖中', DISPOSED: '已处置', RETURNED: '已回收',
}
const actionLabels: Record<string, string> = { CREATE: '创建', UPDATE: '更新', DELETE: '删除', CLASSIFY_CHANGE: '分类调整', STATUS_CHANGE: '状态变更' }

function lb(map: Record<string, string>, code: string | null): string {
  if (!code) return '—'
  return map[code] || '未标注'
}

function fmtAmount(val: string | null): string {
  if (!val) return '—'
  const n = parseFloat(val)
  if (isNaN(n)) return '—'
  if (n >= 1e8) return '¥' + (n / 1e8).toFixed(1) + '亿'
  return '¥' + n.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}

function fmtTime(dt: string | null): string {
  if (!dt) return '—'
  return dt.replace('T', ' ').substring(0, 19)
}

const detailDashboardMetrics = computed(() => {
  if (!asset.value) return []
  const controlStatus = lb(controlLabels, asset.value.controlStatus)
  const reliability = lb(reliabilityLabels, asset.value.clueReliability)
  const liquidity = lb(liquidityLabels, asset.value.liquidityLevel)
  const priority = lb(priorityLabels, asset.value.disposalPriority)
  const sourceClue = asset.value.sourceClue?.title || asset.value.sourceClue?.id || '未关联来源线索'
  return [
    {
      key: 'category',
      label: '分类归属',
      value: asset.value.level2Name || asset.value.level1Name || '未分类',
      note: [asset.value.level1Name, asset.value.level2Name, asset.value.level3Name].filter(Boolean).join(' / ') || '当前未标注分类路径',
    },
    {
      key: 'value',
      label: '估值金额',
      value: fmtAmount(asset.value.estimatedValue),
      note: `币种：${asset.value.currency || 'CNY'}`,
    },
    {
      key: 'control',
      label: '控制状态',
      value: controlStatus,
      note: asset.value.execStatus ? `执行状态：${execStatusLabels[asset.value.execStatus] || asset.value.execStatus}` : '当前未填写执行状态',
      tone: ['已控制', '已冻结', '已查封', '已扣划', '法院冻结'].includes(controlStatus) ? 'success' as const : undefined,
    },
    {
      key: 'reliability',
      label: '线索可信度',
      value: reliability,
      note: `变现能力：${liquidity}`,
      tone: reliability === '已形成证据链' ? 'success' as const : reliability === '初步线索' ? 'warning' as const : undefined,
    },
    {
      key: 'priority',
      label: '处置优先级',
      value: priority,
      note: `操作留痕 ${auditLogs.value.length} 条`,
      tone: ['紧急', '高'].includes(priority) ? 'warning' as const : undefined,
    },
    {
      key: 'source',
      label: '来源线索',
      value: sourceClue,
      note: asset.value.sourceChannel || '当前未记录来源渠道',
    },
  ]
})

// ── Load ──
async function loadAll() {
  loading.value = true; error.value = ''
  try {
    const [detail, logs, tree] = await Promise.all([
      assetApi.getDetail(assetId.value),
      assetApi.getAuditLogs(assetId.value),
      assetApi.getDictTree(),
    ])
    asset.value = detail
    auditLogs.value = logs
    dictTree.value = tree
  } catch (e: any) { error.value = e.response?.data?.message || e.message || '加载失败' }
  finally { loading.value = false }
}

// ── Reclassify ──
function openReclass() {
  reclassForm.value = { level1Code: '', level2Code: '', level3Code: '', reason: '',
    classify_reason: '', suggested_target_category: '', clue_maturity: '', next_verify_date: '' }
  reclassError.value = ''
  showReclass.value = true
}

async function submitReclass() {
  if (!reclassForm.value.level1Code || !reclassForm.value.level2Code) { reclassError.value = '请选择分类'; return }
  if (!reclassForm.value.reason.trim()) { reclassError.value = '请填写调整原因'; return }
  if (rcRequiresManualReviewExtFields.value) {
    if (!reclassForm.value.classify_reason.trim() || !reclassForm.value.suggested_target_category.trim()
        || !reclassForm.value.clue_maturity.trim() || !reclassForm.value.next_verify_date.trim()) {
      reclassError.value = '转入待人工审计类时，4 个扩展字段均为必填'; return
    }
  }

  reclassSubmitting.value = true; reclassError.value = ''
  try {
    const req: AssetReclassifyReq = {
      level1Code: reclassForm.value.level1Code,
      level2Code: reclassForm.value.level2Code,
      level3Code: reclassForm.value.level3Code || undefined,
      reason: reclassForm.value.reason,
    }
    if (rcRequiresManualReviewExtFields.value) {
      req.extData = {
        classify_reason: reclassForm.value.classify_reason,
        suggested_target_category: reclassForm.value.suggested_target_category,
        clue_maturity: reclassForm.value.clue_maturity,
        next_verify_date: reclassForm.value.next_verify_date,
      }
    }
    await assetApi.reclassify(assetId.value, req)
    showReclass.value = false
    await loadAll()
  } catch (e: any) { reclassError.value = e.response?.data?.message || e.message || '调整失败' }
  finally { reclassSubmitting.value = false }
}

// ── Delete ──
async function handleDelete() {
  if (!confirm('确认删除此财产记录？（逻辑删除）')) return
  try {
    await assetApi.remove(assetId.value)
    router.push({ name: 'assets' })
  } catch (e: any) { error.value = e.message || '删除失败' }
}

onMounted(loadAll)
</script>

<template>
  <div class="detail-page theme-ops-density theme-workbench-ledger">
    <!-- Header -->
    <header class="detail-header wb-print-surface">
      <BusinessBackButton />
      <div class="header-actions" v-if="asset">
        <WorkbenchActionButton variant="secondary" size="sm" @click="router.push({ name: 'asset-edit', params: { assetId: asset.id } })">编辑</WorkbenchActionButton>
        <WorkbenchActionButton variant="secondary" size="sm" @click="openReclass">分类调整</WorkbenchActionButton>
        <WorkbenchActionButton variant="danger" size="sm" @click="handleDelete">删除</WorkbenchActionButton>
      </div>
    </header>

    <div v-if="error" class="err-banner">{{ error }}</div>
    <div v-if="loading" class="loading-box"><div class="spinner"></div><span>加载中...</span></div>

    <template v-if="asset">
      <!-- 分类全路径 -->
      <div class="class-path">
        <span class="path-seg lv1">{{ asset.level1Name }}</span>
        <span class="path-arrow">›</span>
        <span class="path-seg lv2">{{ asset.level2Name }}</span>
        <template v-if="asset.level3Name">
          <span class="path-arrow">›</span>
          <span class="path-seg lv3">{{ asset.level3Name }}</span>
        </template>
      </div>

      <h1 class="asset-title">{{ asset.assetName }}</h1>

      <WorkbenchDashboardStrip class="detail-dashboard" :metrics="detailDashboardMetrics" />

      <!-- 信息区块 Grid -->
      <div class="info-grid">
        <!-- 属性标签 -->
        <div class="info-card wb-print-surface">
          <h3>属性标签</h3>
          <div class="tag-row">
            <div class="tag-item"><span class="tag-label">权属</span><span class="tag-val">{{ lb(ownershipLabels, asset.ownershipStatus) }}</span></div>
            <div class="tag-item"><span class="tag-label">控制</span><span :class="['tag-val', `cs-${asset.controlStatus}`]">{{ lb(controlLabels, asset.controlStatus) }}</span></div>
            <div class="tag-item"><span class="tag-label">可信度</span><span :class="['tag-val', `cr-${asset.clueReliability}`]">{{ lb(reliabilityLabels, asset.clueReliability) }}</span></div>
            <div class="tag-item"><span class="tag-label">变现</span><span :class="['tag-val', `ll-${asset.liquidityLevel}`]">{{ lb(liquidityLabels, asset.liquidityLevel) }}</span></div>
            <div class="tag-item"><span class="tag-label">优先级</span><span :class="['tag-val', `dp-${asset.disposalPriority}`]">{{ lb(priorityLabels, asset.disposalPriority) }}</span></div>
            <div class="tag-item"><span class="tag-label">执行状态</span><span :class="['tag-val', `es-${asset.execStatus || 'PENDING'}`]">{{ execStatusLabels[asset.execStatus || 'PENDING'] || asset.execStatus || '—' }}</span></div>
          </div>
        </div>

        <!-- 估值 -->
        <div class="info-card wb-print-surface">
          <h3>估值信息</h3>
          <div class="kv-list">
            <div class="kv"><span class="k">估值</span><span class="v amount">{{ fmtAmount(asset.estimatedValue) }}</span></div>
            <div class="kv"><span class="k">币种</span><span class="v">{{ asset.currency || 'CNY' }}</span></div>
          </div>
        </div>

        <!-- 线索来源 -->
        <div class="info-card wb-print-surface">
          <h3>线索来源</h3>
          <div class="kv-list">
            <div class="kv"><span class="k">来源渠道</span><span class="v">{{ asset.sourceChannel || '—' }}</span></div>
            <div class="kv"><span class="k">来源说明</span><span class="v">{{ asset.sourceNote || '—' }}</span></div>
          </div>
          <div v-if="asset.sourceClue" class="source-clue-link">
            <span class="scl-icon">🔗</span>
            <span class="scl-label">来源线索：</span>
            <span class="scl-title">{{ asset.sourceClue.title || asset.sourceClue.id }}</span>
            <span class="scl-status">{{ asset.sourceClue.verificationStatus || '' }}</span>
          </div>
        </div>

        <!-- 权属 -->
        <div class="info-card wb-print-surface">
          <h3>权属信息</h3>
          <div class="kv-list">
            <div class="kv"><span class="k">财产描述</span><span class="v">{{ asset.propertyDescription || '—' }}</span></div>
            <div class="kv"><span class="k">权属依据</span><span class="v">{{ asset.rightsBasis || '—' }}</span></div>
            <div class="kv"><span class="k">持有人</span><span class="v">{{ asset.holderName || '—' }}</span></div>
            <div class="kv"><span class="k">证件号</span><span class="v">{{ asset.holderIdNo || '—' }}</span></div>
            <div class="kv"><span class="k">关联平台</span><span class="v">{{ asset.relatedPlatformName || '—' }}</span></div>
            <div class="kv"><span class="k">关联账号</span><span class="v">{{ asset.relatedAccountIdentifier || '—' }}</span></div>
          </div>
        </div>

        <!-- 扩展字段 -->
        <div class="info-card wb-print-surface" v-if="asset.extData && Object.keys(asset.extData).length">
          <h3>扩展信息</h3>
          <div class="kv-list">
            <div class="kv" v-for="(val, key) in asset.extData" :key="key">
              <span class="k">{{ key }}</span><span class="v">{{ val }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 审计日志时间线 -->
      <section class="audit-section wb-print-surface">
        <h2>操作日志</h2>
        <div class="timeline" v-if="auditLogs.length">
          <div class="tl-item" v-for="log in auditLogs" :key="log.id">
            <div class="tl-marker" :class="'tl-' + log.actionType"></div>
            <div class="tl-content">
              <div class="tl-header">
                <span class="tl-action">{{ actionLabels[log.actionType] || log.actionType }}</span>
                <span class="tl-time">{{ fmtTime(log.createdAt) }}</span>
              </div>
              <div class="tl-reason" v-if="log.reason">原因：{{ log.reason }}</div>
              <div class="tl-values" v-if="log.oldValues || log.newValues">
                <div v-if="log.oldValues" class="tl-old">
                  <span class="tl-vl">旧值：</span>
                  <span v-for="(v, k) in log.oldValues" :key="k" class="tl-kv">{{ k }}={{ v }}</span>
                </div>
                <div v-if="log.newValues" class="tl-new">
                  <span class="tl-vl">新值：</span>
                  <span v-for="(v, k) in log.newValues" :key="k" class="tl-kv">{{ k }}={{ v }}</span>
                </div>
              </div>
              <div class="tl-operator">操作人：{{ log.operatorId || '—' }}</div>
            </div>
          </div>
        </div>
        <p v-else class="no-logs">暂无操作日志</p>
      </section>

      <!-- 创建/更新时间 -->
      <div class="meta-footer wb-print-surface">
        <span>创建于 {{ fmtTime(asset.createdAt) }} · 创建人 {{ asset.createdBy || '—' }}</span>
        <span>更新于 {{ fmtTime(asset.updatedAt) }} · 更新人 {{ asset.updatedBy || '—' }}</span>
      </div>
    </template>

    <!-- Reclassify Dialog -->
    <div class="modal-overlay" v-if="showReclass" @click.self="showReclass = false">
      <div class="modal-box">
        <h2>分类调整</h2>
        <div v-if="reclassError" class="err-banner">{{ reclassError }}</div>
        <div class="field-grid-sm">
          <div class="field">
            <label>新一级分类 *</label>
            <select v-model="reclassForm.level1Code">
              <option value="">请选择</option>
              <option v-for="d in dictTree" :key="d.code" :value="d.code">{{ d.name }}</option>
            </select>
          </div>
          <div class="field">
            <label>新二级分类 *</label>
            <select v-model="reclassForm.level2Code" :disabled="!rcLevel2.length">
              <option value="">请选择</option>
              <option v-for="d in rcLevel2" :key="d.code" :value="d.code">{{ d.name }}</option>
            </select>
          </div>
          <div class="field" v-if="rcLevel3.length">
            <label>新三级分类</label>
            <select v-model="reclassForm.level3Code">
              <option value="">无</option>
              <option v-for="d in rcLevel3" :key="d.code" :value="d.code">{{ d.name }}</option>
            </select>
          </div>
          <div class="field full-width">
            <label>调整原因 *</label>
            <textarea v-model="reclassForm.reason" rows="2" placeholder="说明调整原因"></textarea>
          </div>
        </div>
        <!-- PAC_OP_MANUAL_REVIEW ext fields in reclassify -->
        <div v-if="rcRequiresManualReviewExtFields" class="other-box">
          <h3>⚠️ 转入待人工审计类必填</h3>
          <div class="field-grid-sm">
            <div class="field"><label>归类说明 *</label><textarea v-model="reclassForm.classify_reason" rows="2"></textarea></div>
            <div class="field"><label>建议转入目标类别 *</label><input v-model="reclassForm.suggested_target_category" /></div>
            <div class="field">
              <label>线索成熟度 *</label>
              <select v-model="reclassForm.clue_maturity">
                <option value="">请选择</option>
                <option value="RAW">原始线索 (RAW)</option>
                <option value="PRELIMINARY">初步核实 (PRELIMINARY)</option>
                <option value="MATURE">成熟可用 (MATURE)</option>
              </select>
            </div>
            <div class="field"><label>下次核验时间 *</label><input type="date" v-model="reclassForm.next_verify_date" /></div>
          </div>
        </div>
        <div class="modal-actions">
          <WorkbenchActionButton variant="secondary" size="sm" @click="showReclass = false">取消</WorkbenchActionButton>
          <WorkbenchActionButton size="sm" @click="submitReclass" :disabled="reclassSubmitting">
            {{ reclassSubmitting ? '提交中...' : '确认调整' }}
          </WorkbenchActionButton>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.detail-page { font-family: 'PingFang SC', 'Manrope', sans-serif; color: var(--wb-text-body, #344054); }
.detail-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 16px; padding: 18px 20px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; background: linear-gradient(180deg, rgba(255,255,255,.98), rgba(249,250,251,.98)); box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.header-actions { display: flex; gap: 8px; }

.err-banner { background: var(--wb-danger-soft, rgba(222, 53, 11, 0.1)); color: var(--wb-danger, #de350b); padding: 10px 16px; border-radius: 8px; margin-bottom: 12px; font-size: 13px; border: 1px solid rgba(222, 53, 11, 0.12); }
.loading-box { text-align: center; padding: 50px; color: var(--wb-text-muted, #667085); display: flex; flex-direction: column; align-items: center; gap: 10px; }
.spinner { width: 28px; height: 28px; border: 3px solid var(--wb-border, #e4e7ec); border-top-color: var(--wb-primary, #0f4c81); border-radius: 50%; animation: spin 0.7s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

/* Classification path */
.class-path { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; }
.path-seg { font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 999px; }
.lv1 { background: var(--wb-primary-soft, rgba(15, 76, 129, 0.08)); color: var(--wb-primary, #0f4c81); }
.lv2 { background: rgba(15, 76, 129, 0.05); color: var(--wb-primary, #0f4c81); }
.lv3 { background: var(--wb-head-bg, #f2f4f7); color: var(--wb-text-muted, #667085); }
.path-arrow { color: var(--wb-text-muted, #667085); font-size: 14px; }
.asset-title { font-size: 28px; font-weight: 700; color: var(--wb-text-strong, #101828); margin: 0 0 16px; }
.detail-dashboard { margin-bottom: 16px; }

/* Info grid */
.info-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 14px; margin-bottom: 24px; }
.info-card { background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; padding: 16px; box-shadow: var(--wb-shadow, 0 10px 30px rgba(16, 24, 40, 0.04)); }
.info-card h3 { font-size: 13px; font-weight: 700; margin: 0 0 10px; color: var(--wb-text-muted, #667085); }
.tag-row { display: flex; flex-wrap: wrap; gap: 8px; }
.tag-item { display: flex; flex-direction: column; gap: 2px; min-width: 70px; }
.tag-label { font-size: 10px; color: var(--wb-text-muted, #667085); }
.tag-val { font-size: 12px; font-weight: 600; padding: 2px 8px; border-radius: 999px; display: inline-block; background: var(--wb-head-bg, #f2f4f7); color: var(--wb-text-body, #344054); }
.cs-FROZEN, .cs-SEALED, .cs-SEIZED, .cs-DEDUCTED, .cs-CONTROLLED, .cs-FROZEN_BY_COURT { background: var(--wb-primary-soft, rgba(15, 76, 129, 0.08)); color: var(--wb-primary, #0f4c81); }
.cs-DISCOVERED, .cs-LOCATED, .cs-CONFIRMED { background: rgba(15, 76, 129, 0.05); color: var(--wb-primary, #0f4c81); }
.cr-EVIDENCE_CHAIN { background: var(--wb-success-soft, rgba(0, 135, 90, 0.12)); color: var(--wb-success, #00875a); }
.cr-VERIFIED { background: rgba(15, 76, 129, 0.08); color: var(--wb-primary, #0f4c81); }
.cr-INITIAL { background: var(--wb-warning-soft, rgba(255, 140, 0, 0.12)); color: var(--wb-warning, #ff8c00); }
.cr-INVALID { background: var(--wb-danger-soft, rgba(222, 53, 11, 0.1)); color: var(--wb-danger, #de350b); }
.ll-HIGH { background: var(--wb-success-soft, rgba(0, 135, 90, 0.12)); color: var(--wb-success, #00875a); }
.ll-MEDIUM { background: rgba(15, 76, 129, 0.08); color: var(--wb-primary, #0f4c81); }
.ll-LOW, .ll-ILLIQUID { background: var(--wb-warning-soft, rgba(255, 140, 0, 0.12)); color: var(--wb-warning, #ff8c00); }
.dp-URGENT { background: var(--wb-danger-soft, rgba(222, 53, 11, 0.1)); color: var(--wb-danger, #de350b); }
.dp-HIGH { background: var(--wb-warning-soft, rgba(255, 140, 0, 0.12)); color: var(--wb-warning, #ff8c00); }
.dp-NORMAL, .dp-LOW { background: var(--wb-head-bg, #f2f4f7); color: var(--wb-text-muted, #667085); }
/* Exec status */
.es-PENDING { background: var(--wb-head-bg, #f2f4f7); color: var(--wb-text-muted, #667085); }
.es-FROZEN { background: rgba(15, 76, 129, 0.08); color: var(--wb-primary, #0f4c81); }
.es-AUCTION { background: #fef3c7; color: #d97706; }
.es-DISPOSED { background: #d1fae5; color: #059669; }
.es-RETURNED { background: #cffafe; color: #0e7490; }
/* Source clue link */
.source-clue-link { margin-top: 10px; display: flex; align-items: center; gap: 6px; padding: 8px 12px; background: var(--wb-primary-soft, rgba(15, 76, 129, 0.08)); border-radius: 8px; font-size: 12px; }
.scl-icon { font-size: 14px; }
.scl-label { color: var(--wb-text-muted, #667085); }
.scl-title { font-weight: 600; color: var(--wb-primary, #0f4c81); }
.scl-status { font-size: 11px; color: var(--wb-text-muted, #667085); margin-left: 4px; }
.kv-list { display: flex; flex-direction: column; gap: 6px; }
.kv { display: flex; gap: 8px; font-size: 13px; }
.k { color: var(--wb-text-muted, #667085); min-width: 70px; flex-shrink: 0; }
.v { word-break: break-all; }
.amount { font-family: 'JetBrains Mono', monospace; font-weight: 700; font-size: 16px; color: var(--wb-primary, #0f4c81); }

/* Audit timeline */
.audit-section { margin-bottom: 24px; padding: 16px 18px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; background: var(--wb-content-surface, #fff); }
.audit-section h2 { font-size: 16px; font-weight: 700; color: var(--wb-text-strong, #101828); margin: 0 0 14px; }
.timeline { position: relative; padding-left: 24px; }
.timeline::before { content: ''; position: absolute; left: 7px; top: 0; bottom: 0; width: 2px; background: var(--wb-border, #e4e7ec); }
.tl-item { position: relative; margin-bottom: 16px; }
.tl-marker { position: absolute; left: -24px; top: 2px; width: 16px; height: 16px; border-radius: 50%; border: 2px solid var(--wb-border, #e4e7ec); background: var(--wb-content-surface, #fff); z-index: 1; }
.tl-CREATE { border-color: #22c55e; background: #d1fae5; }
.tl-UPDATE { border-color: #3b82f6; background: #dbeafe; }
.tl-DELETE { border-color: #ef4444; background: #fee2e2; }
.tl-CLASSIFY_CHANGE { border-color: #8b5cf6; background: #ede9fe; }
.tl-STATUS_CHANGE { border-color: #f59e0b; background: #fef3c7; }
.tl-content { background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; padding: 10px 14px; }
.tl-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
.tl-action { font-weight: 700; font-size: 13px; }
.tl-time { font-size: 11px; color: var(--wb-text-muted, #667085); }
.tl-reason { font-size: 12px; color: var(--wb-text-muted, #667085); margin-bottom: 4px; }
.tl-values { font-size: 11px; background: rgba(255,255,255,0.02); border-radius: 4px; padding: 6px 8px; margin-bottom: 4px; }
.tl-old { color: #ef4444; margin-bottom: 2px; }
.tl-new { color: #22c55e; }
.tl-vl { font-weight: 600; margin-right: 4px; }
.tl-kv { margin-right: 10px; font-family: 'JetBrains Mono', monospace; }
.tl-operator { font-size: 11px; color: var(--wb-text-muted, #667085); }
.no-logs { color: var(--wb-text-muted, #667085); font-size: 13px; }

.meta-footer { display: flex; gap: 20px; font-size: 11px; color: var(--wb-text-muted, #667085); padding: 14px 16px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; background: var(--wb-content-surface, #fff); }

/* Modal */
.modal-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.5); display: flex; align-items: center; justify-content: center; z-index: 1000; }
.modal-box { background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 12px; padding: 24px; width: 520px; max-width: 90vw; max-height: 80vh; overflow-y: auto; }
.modal-box h2 { font-size: 18px; font-weight: 700; color: var(--wb-text-strong, #101828); margin: 0 0 16px; }
.field-grid-sm { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; }
.field { display: flex; flex-direction: column; gap: 3px; }
.field.full-width { grid-column: 1 / -1; }
.field label { font-size: 11px; font-weight: 600; color: var(--wb-text-muted, #667085); }
.field input, .field select, .field textarea { background: var(--wb-content-surface, #fff); color: var(--wb-text-body, #344054); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; padding: 7px 10px; font-size: 13px; outline: none; }
.field input:focus, .field select:focus, .field textarea:focus { border-color: rgba(15, 76, 129, 0.36); box-shadow: 0 0 0 2px rgba(15, 76, 129, 0.08); }
.other-box { margin-top: 14px; background: rgba(245,158,11,0.05); border: 1px solid rgba(245,158,11,0.2); border-radius: 8px; padding: 12px; }
.other-box h3 { font-size: 13px; font-weight: 700; margin: 0 0 8px; color: #d97706; }
.modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }

@media (max-width: 700px) {
  .detail-header { flex-direction: column; align-items: flex-start; }
  .header-actions { flex-wrap: wrap; }
  .info-grid { grid-template-columns: 1fr; }
  .field-grid-sm { grid-template-columns: 1fr; }
  .meta-footer { flex-direction: column; gap: 8px; }
}
</style>
