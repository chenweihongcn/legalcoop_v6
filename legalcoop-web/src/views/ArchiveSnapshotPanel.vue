<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { archiveApi, type ArchiveSnapshot, type IntegrityResult } from '../api/archive'

const props = defineProps<{ caseId: string }>()
const emit = defineEmits<{ (e: 'create'): void }>()

const snapshots = ref<ArchiveSnapshot[]>([])
const loading = ref(false)
const error = ref('')
const expandedId = ref<string | null>(null)
const verifyingId = ref<string | null>(null)
const verifyResult = ref<IntegrityResult | null>(null)
const sealingId = ref<string | null>(null)
const showSealConfirm = ref(false)
const sealTargetId = ref('')

const stageSnapshots = computed(() => snapshots.value.filter(s => s.archiveType === 'STAGE'))
const finalSnapshots = computed(() => snapshots.value.filter(s => s.archiveType === 'FINAL'))

async function fetchSnapshots() {
  loading.value = true; error.value = ''
  try {
    const res = await archiveApi.listSnapshots(props.caseId)
    snapshots.value = res.items
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '加载失败' }
  finally { loading.value = false }
}

function toggleExpand(id: string) {
  expandedId.value = expandedId.value === id ? null : id
  verifyResult.value = null
}

async function verifySnapshot(id: string) {
  verifyingId.value = id; verifyResult.value = null
  try {
    verifyResult.value = await archiveApi.verifyIntegrity(props.caseId, id)
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '校验失败' }
  finally { verifyingId.value = null }
}

function confirmSeal(id: string) {
  sealTargetId.value = id; showSealConfirm.value = true
}

async function doSeal() {
  sealingId.value = sealTargetId.value
  try {
    await archiveApi.sealSnapshot(props.caseId, sealTargetId.value)
    showSealConfirm.value = false
    await fetchSnapshots()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '封存失败' }
  finally { sealingId.value = null }
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
}

function formatDate(d: string | null): string {
  if (!d) return '-'
  return d.substring(0, 16).replace('T', ' ')
}

const statusLabel: Record<string, string> = { PENDING: '准备中', BUILDING: '构建中', COMPLETED: '已完成', SEALED: '已封存', FAILED: '失败' }
const statusClass: Record<string, string> = { COMPLETED: 'success', SEALED: 'sealed', FAILED: 'danger', PENDING: 'warn', BUILDING: 'warn' }

watch(() => props.caseId, fetchSnapshots)
onMounted(fetchSnapshots)
</script>

<template>
  <div class="snapshot-panel">
    <div class="panel-header">
      <h4>📁 文档归档</h4>
      <button class="btn-primary" @click="emit('create')">+ 新建归档</button>
    </div>

    <div v-if="error" class="error-banner">{{ error }}</div>
    <div v-if="loading" class="loading-state">加载归档记录...</div>

    <template v-else-if="snapshots.length === 0">
      <div class="empty-state">
        <span class="empty-icon">📦</span>
        <p>暂无归档记录</p>
        <p class="empty-hint">创建阶段归档或终局归档以保存案件文档快照</p>
      </div>
    </template>

    <template v-else>
      <!-- Final archives -->
      <template v-if="finalSnapshots.length">
        <div class="section-label">🏛 终局归档</div>
        <div v-for="snap in finalSnapshots" :key="snap.id" class="snapshot-card final"
             :class="{ expanded: expandedId === snap.id, sealed: snap.sealed }">
          <div class="snap-header" @click="toggleExpand(snap.id)">
            <div class="snap-main">
              <span class="snap-type-badge final">终局</span>
              <span class="snap-name">{{ snap.archiveName }}</span>
              <span class="snap-status" :class="statusClass[snap.status]">
                {{ snap.sealed ? '🔒 已封存' : statusLabel[snap.status] || snap.status }}
              </span>
            </div>
            <div class="snap-meta">
              <span>{{ snap.completeness.included }} 份文档</span>
              <span>{{ formatSize(snap.totalSizeBytes) }}</span>
              <span>{{ formatDate(snap.createdAt) }}</span>
              <span class="expand-icon">{{ expandedId === snap.id ? '▼' : '▶' }}</span>
            </div>
          </div>

          <div v-if="expandedId === snap.id" class="snap-detail">
            <div class="detail-grid">
              <div class="dg-item"><span class="dg-label">完整度</span><span class="dg-value">{{ snap.completeness.score }}%</span></div>
              <div class="dg-item"><span class="dg-label">保管期</span><span class="dg-value">{{ snap.retentionYears >= 99 ? '永久' : snap.retentionYears + '年' }}</span></div>
              <div class="dg-item"><span class="dg-label">流程阶段</span><span class="dg-value">{{ snap.processStage || '-' }}</span></div>
              <div class="dg-item"><span class="dg-label">清单SHA</span><span class="dg-value mono">{{ snap.manifestSha256?.substring(0, 12) }}...</span></div>
            </div>

            <!-- File manifest -->
            <div class="manifest-section">
              <h5>📄 文档清单 ({{ snap.fileManifest.length }})</h5>
              <div class="manifest-list">
                <div v-for="f in snap.fileManifest" :key="f.docId" class="manifest-item">
                  <span class="mi-title">{{ f.title }}</span>
                  <span class="mi-type">{{ f.docType }}</span>
                  <span class="mi-section" v-if="f.section">{{ f.section }}</span>
                  <span class="mi-size">{{ formatSize(f.size) }}</span>
                </div>
              </div>
            </div>

            <!-- Missing docs -->
            <div v-if="snap.completeness.missing.length" class="missing-section">
              <h5>⚠️ 未包含文档 ({{ snap.completeness.missing.length }})</h5>
              <div class="missing-list">
                <span v-for="m in snap.completeness.missing" :key="m" class="missing-tag">{{ m }}</span>
              </div>
            </div>

            <!-- Actions -->
            <div class="snap-actions">
              <button class="btn-outline" :disabled="verifyingId === snap.id" @click.stop="verifySnapshot(snap.id)">
                {{ verifyingId === snap.id ? '校验中...' : '🔍 完整性校验' }}
              </button>
              <button v-if="!snap.sealed && snap.status === 'COMPLETED'" class="btn-seal" @click.stop="confirmSeal(snap.id)">
                🔒 封存
              </button>
            </div>

            <!-- Verify result -->
            <div v-if="verifyResult && verifyResult.snapshotId === snap.id" class="verify-result"
                 :class="verifyResult.intact ? 'intact' : 'broken'">
              <span class="vr-icon">{{ verifyResult.intact ? '✅' : '❌' }}</span>
              <div class="vr-info">
                <strong>{{ verifyResult.intact ? '完整性检验通过' : '完整性异常' }}</strong>
                <span>已验证 {{ verifyResult.verifiedFiles }}/{{ verifyResult.totalFiles }} 文件 · 
                  不匹配 {{ verifyResult.mismatchFiles }}</span>
              </div>
            </div>

            <div v-if="snap.remark" class="snap-remark">💬 {{ snap.remark }}</div>
          </div>
        </div>
      </template>

      <!-- Stage archives -->
      <template v-if="stageSnapshots.length">
        <div class="section-label">📋 阶段归档</div>
        <div v-for="snap in stageSnapshots" :key="snap.id" class="snapshot-card stage"
             :class="{ expanded: expandedId === snap.id, sealed: snap.sealed }">
          <div class="snap-header" @click="toggleExpand(snap.id)">
            <div class="snap-main">
              <span class="snap-type-badge stage">阶段</span>
              <span class="snap-name">{{ snap.archiveName }}</span>
              <span class="snap-status" :class="statusClass[snap.status]">
                {{ snap.sealed ? '🔒 已封存' : statusLabel[snap.status] || snap.status }}
              </span>
            </div>
            <div class="snap-meta">
              <span>{{ snap.completeness.included }} 份</span>
              <span>{{ formatSize(snap.totalSizeBytes) }}</span>
              <span>{{ formatDate(snap.createdAt) }}</span>
              <span class="expand-icon">{{ expandedId === snap.id ? '▼' : '▶' }}</span>
            </div>
          </div>

          <div v-if="expandedId === snap.id" class="snap-detail">
            <div class="detail-grid">
              <div class="dg-item"><span class="dg-label">完整度</span><span class="dg-value">{{ snap.completeness.score }}%</span></div>
              <div class="dg-item"><span class="dg-label">保管期</span><span class="dg-value">{{ snap.retentionYears >= 99 ? '永久' : snap.retentionYears + '年' }}</span></div>
              <div class="dg-item"><span class="dg-label">流程阶段</span><span class="dg-value">{{ snap.processStage || '-' }}</span></div>
              <div class="dg-item"><span class="dg-label">SHA</span><span class="dg-value mono">{{ snap.manifestSha256?.substring(0, 12) }}...</span></div>
            </div>
            <div class="manifest-section">
              <h5>📄 文档清单 ({{ snap.fileManifest.length }})</h5>
              <div class="manifest-list">
                <div v-for="f in snap.fileManifest" :key="f.docId" class="manifest-item">
                  <span class="mi-title">{{ f.title }}</span>
                  <span class="mi-type">{{ f.docType }}</span>
                  <span class="mi-size">{{ formatSize(f.size) }}</span>
                </div>
              </div>
            </div>
            <div class="snap-actions">
              <button class="btn-outline" :disabled="verifyingId === snap.id" @click.stop="verifySnapshot(snap.id)">
                {{ verifyingId === snap.id ? '校验中...' : '🔍 完整性校验' }}
              </button>
              <button v-if="!snap.sealed && snap.status === 'COMPLETED'" class="btn-seal" @click.stop="confirmSeal(snap.id)">
                🔒 封存
              </button>
            </div>
            <div v-if="verifyResult && verifyResult.snapshotId === snap.id" class="verify-result"
                 :class="verifyResult.intact ? 'intact' : 'broken'">
              <span class="vr-icon">{{ verifyResult.intact ? '✅' : '❌' }}</span>
              <div class="vr-info">
                <strong>{{ verifyResult.intact ? '完整性检验通过' : '完整性异常' }}</strong>
                <span>已验证 {{ verifyResult.verifiedFiles }}/{{ verifyResult.totalFiles }} 文件</span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </template>

    <!-- Seal confirm -->
    <div v-if="showSealConfirm" class="confirm-overlay" @click.self="showSealConfirm = false">
      <div class="confirm-dialog">
        <h4>⚠️ 确认封存</h4>
        <p>封存后归档包将<strong>不可修改</strong>，文档清单与完整性摘要将被永久锁定。</p>
        <div class="confirm-actions">
          <button class="btn-danger" :disabled="!!sealingId" @click="doSeal">
            {{ sealingId ? '封存中...' : '🔒 确认封存（不可撤销）' }}
          </button>
          <button class="btn-ghost" @click="showSealConfirm = false">取消</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.snapshot-panel { display: flex; flex-direction: column; gap: 12px; }
.panel-header { display: flex; justify-content: space-between; align-items: center; }
.panel-header h4 { font-size: 15px; font-weight: 800; margin: 0; }

.error-banner { background: rgba(255,59,48,0.1); color: #ff3b30; padding: 8px 12px; border-radius: 8px; font-size: 12px; }
.loading-state { text-align: center; padding: 32px; color: var(--color-text-secondary, #aaa); }

.empty-state { text-align: center; padding: 48px 16px; }
.empty-icon { font-size: 48px; }
.empty-state p { margin: 8px 0 0; font-size: 14px; color: var(--color-text-secondary, #aaa); }
.empty-hint { font-size: 12px !important; }

.section-label { font-size: 12px; font-weight: 700; color: var(--color-text-secondary, #aaa); text-transform: uppercase; letter-spacing: 0.5px; margin-top: 4px; }

.snapshot-card { border: 1px solid var(--color-border, #333); border-radius: 10px; overflow: hidden; transition: all 0.2s; }
.snapshot-card:hover { border-color: var(--color-primary, #5856d6); }
.snapshot-card.sealed { border-color: rgba(0,122,255,0.3); }
.snapshot-card.final { border-left: 3px solid #007aff; }
.snapshot-card.stage { border-left: 3px solid #ff9500; }

.snap-header { display: flex; justify-content: space-between; align-items: center; padding: 12px 16px; cursor: pointer; }
.snap-header:hover { background: rgba(255,255,255,0.02); }
.snap-main { display: flex; align-items: center; gap: 10px; }
.snap-type-badge { font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 4px; }
.snap-type-badge.final { background: rgba(0,122,255,0.12); color: #007aff; }
.snap-type-badge.stage { background: rgba(255,149,0,0.12); color: #ff9500; }
.snap-name { font-size: 14px; font-weight: 600; }
.snap-status { font-size: 11px; padding: 2px 6px; border-radius: 4px; }
.snap-status.success { color: #34c759; background: rgba(52,199,89,0.1); }
.snap-status.sealed { color: #007aff; background: rgba(0,122,255,0.1); }
.snap-status.danger { color: #ff3b30; background: rgba(255,59,48,0.1); }
.snap-status.warn { color: #ff9500; background: rgba(255,149,0,0.1); }

.snap-meta { display: flex; align-items: center; gap: 14px; font-size: 11px; color: var(--color-text-secondary, #aaa); }
.expand-icon { font-size: 10px; }

.snap-detail { padding: 0 16px 16px; border-top: 1px solid var(--color-border, #333); }
.detail-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; padding: 12px 0; }
.dg-item { text-align: center; }
.dg-label { display: block; font-size: 10px; color: var(--color-text-secondary, #aaa); }
.dg-value { display: block; font-size: 14px; font-weight: 700; margin-top: 2px; }
.dg-value.mono { font-family: 'SF Mono', monospace; font-size: 11px; }

.manifest-section { margin-top: 8px; }
.manifest-section h5 { font-size: 12px; font-weight: 700; margin: 0 0 6px; }
.manifest-list { display: flex; flex-direction: column; gap: 2px; max-height: 200px; overflow-y: auto; }
.manifest-item { display: flex; align-items: center; gap: 8px; padding: 4px 8px; border-radius: 4px; font-size: 12px; background: rgba(255,255,255,0.02); }
.mi-title { flex: 1; font-weight: 500; }
.mi-type { font-size: 10px; color: var(--color-text-secondary, #aaa); padding: 1px 6px; background: rgba(255,255,255,0.05); border-radius: 3px; }
.mi-section { font-size: 10px; color: #007aff; }
.mi-size { font-size: 10px; color: var(--color-text-secondary, #aaa); font-family: 'SF Mono', monospace; }

.missing-section { margin-top: 8px; }
.missing-section h5 { font-size: 12px; font-weight: 700; margin: 0 0 6px; color: #ff9500; }
.missing-list { display: flex; flex-wrap: wrap; gap: 4px; }
.missing-tag { font-size: 11px; padding: 2px 8px; background: rgba(255,149,0,0.08); color: #ff9500; border-radius: 10px; }

.snap-actions { display: flex; gap: 8px; margin-top: 12px; }
.snap-remark { font-size: 12px; color: var(--color-text-secondary, #aaa); margin-top: 8px; padding: 8px; background: rgba(255,255,255,0.02); border-radius: 6px; }

.verify-result { display: flex; align-items: center; gap: 10px; margin-top: 10px; padding: 10px 12px; border-radius: 8px; }
.verify-result.intact { background: rgba(52,199,89,0.08); border: 1px solid rgba(52,199,89,0.2); }
.verify-result.broken { background: rgba(255,59,48,0.08); border: 1px solid rgba(255,59,48,0.2); }
.vr-icon { font-size: 20px; }
.vr-info strong { display: block; font-size: 13px; }
.vr-info span { font-size: 11px; color: var(--color-text-secondary, #aaa); }

/* Buttons */
.btn-primary { padding: 6px 14px; border: none; border-radius: 6px; background: var(--color-primary, #5856d6); color: #fff; font-size: 12px; font-weight: 600; cursor: pointer; }
.btn-outline { padding: 6px 14px; border: 1px solid var(--color-border, #333); border-radius: 6px; background: transparent; color: var(--color-text, #fff); font-size: 12px; cursor: pointer; }
.btn-outline:disabled { opacity: 0.5; }
.btn-seal { padding: 6px 14px; border: 1px solid rgba(0,122,255,0.3); border-radius: 6px; background: rgba(0,122,255,0.08); color: #007aff; font-size: 12px; font-weight: 600; cursor: pointer; }
.btn-danger { padding: 8px 18px; border: none; border-radius: 6px; background: #ff3b30; color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
.btn-danger:disabled { opacity: 0.5; }
.btn-ghost { padding: 8px 18px; border: 1px solid var(--color-border, #333); border-radius: 6px; background: transparent; color: var(--color-text, #fff); font-size: 13px; cursor: pointer; }

/* Confirm modal */
.confirm-overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.6); z-index: 1000; display: flex; align-items: center; justify-content: center; }
.confirm-dialog { background: var(--color-bg, #121212); border: 1px solid var(--color-border, #333); border-radius: 14px; padding: 24px; max-width: 420px; width: 90%; }
.confirm-dialog h4 { font-size: 18px; margin: 0 0 12px; }
.confirm-dialog p { font-size: 13px; line-height: 1.6; margin: 6px 0; }
.confirm-dialog strong { color: #ff3b30; }
.confirm-actions { display: flex; gap: 10px; margin-top: 16px; }
</style>
