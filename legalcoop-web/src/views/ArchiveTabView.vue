<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getTemplateByCode } from '../config/caseTypeLabels'
import { extractApiError } from '../composables/useApiError'
import { useToast } from '../composables/useToast'
import '../styles/workbench-ledger.css'
import ArchiveSnapshotPanel from './ArchiveSnapshotPanel.vue'
import ArchiveWizard from './ArchiveWizard.vue'
import ArchiveSuggestionCard from './ArchiveSuggestionCard.vue'
import WorkbenchActionButton from '../components/case/workbench/WorkbenchActionButton.vue'
import WorkbenchDashboardStrip from '../components/case/workbench/WorkbenchDashboardStrip.vue'
import type { ArchiveSuggestion } from '../api/archive'

const props = defineProps<{ caseId: string; caseDetail?: any }>()

// ── Snapshot wizard state ──
const showWizard = ref(false)
const snapshotPanelKey = ref(0) // force re-render after wizard done

function openWizard() { showWizard.value = true }
function onWizardDone() { showWizard.value = false; snapshotPanelKey.value++ }
function onSuggestionCreate(_suggestion: ArchiveSuggestion) { openWizard() }

// ── State ──
const loading = ref(false)
const error = ref('')
const saving = ref(false)
const archiving = ref(false)
const extracting = ref(false)
const router = useRouter()
const toast = useToast()

interface CheckItem { code: string; title: string; passed: boolean; message: string; required: boolean }
interface RetroData {
  id: string | null; rating: number; outcome: string
  successTags: string[]; improvementTags: string[]; followupItems: { text: string; done: boolean }[]
  typicalIssues: string; archiveType: string; archiveSummary: string
  archiveNo: string | null; retentionYears: number
  archivedAt: string | null; archivedBy: string | null
}
interface CaseStats { clueCount: number; trackCount: number; collabCount: number; totalAmount: number; recoveredAmount: number; daysSinceCreated: number }

const checklist = ref<CheckItem[]>([])
const retro = ref<RetroData>({
  id: null, rating: 0, outcome: '',
  successTags: [], improvementTags: [], followupItems: [],
  typicalIssues: '', archiveType: 'NORMAL', archiveSummary: '',
  archiveNo: null, retentionYears: 10,
  archivedAt: null, archivedBy: null,
})
const caseStats = ref<CaseStats>({ clueCount: 0, trackCount: 0, collabCount: 0, totalAmount: 0, recoveredAmount: 0, daysSinceCreated: 0 })
const newSuccessTag = ref('')
const newImprovementTag = ref('')
const newFollowup = ref('')
const showArchiveConfirm = ref(false)

const isArchived = computed(() => !!retro.value.archivedAt)
const canArchive = computed(() => checklist.value.filter(c => c.required).every(c => c.passed))
const templateName = computed(() => {
  const tpl = props.caseDetail?.templateCode
  return tpl ? getTemplateByCode(tpl)?.name || tpl : '—'
})
const recoveryRate = computed(() => {
  if (!caseStats.value.totalAmount) return 0
  return Math.round(caseStats.value.recoveredAmount / caseStats.value.totalAmount * 100)
})

function formatArchiveMetricMoney(value: number | null | undefined) {
  return `¥${Number(value || 0).toLocaleString('zh-CN')}`
}

const archiveTypes = [
  { value: 'NORMAL', label: '正常归档', desc: '案件执行完毕，全部流程完成' },
  { value: 'PARTIAL', label: '部分回收归档', desc: '被执行人确无财产，部分回收' },
  { value: 'TERMINATED', label: '终本归档', desc: '法院裁定终结本次执行' },
  { value: 'EARLY', label: '提前归档', desc: '特殊原因提前结案（需说明）' },
]
const typicalIssueOptions = ['送达困难', '财产转移', '配合不力', '文书延迟', '地址不准', '查控超时', '和解违约', '评估拖延', '其他']
const retentionOptions = [{ value: 5, label: '5年' }, { value: 10, label: '10年' }, { value: 20, label: '20年' }, { value: 99, label: '永久' }]

const archiveDashboardMetrics = computed(() => {
  const passedCount = checklist.value.filter((item) => item.passed).length
  const hasChecklist = checklist.value.length > 0
  return [
    {
      key: 'template',
      label: '案件类型',
      value: templateName.value,
      note: isArchived.value ? '当前处于归档只读状态' : '归档前执行概要',
    },
    {
      key: 'amount',
      label: '标的金额',
      value: formatArchiveMetricMoney(caseStats.value.totalAmount),
      note: '执行标的总额',
    },
    {
      key: 'recovered',
      label: '已回收',
      value: formatArchiveMetricMoney(caseStats.value.recoveredAmount),
      note: caseStats.value.recoveredAmount ? `回收率 ${recoveryRate.value}%` : '暂未形成回收',
      tone: caseStats.value.recoveredAmount ? 'success' : undefined,
    },
    {
      key: 'clue',
      label: '线索',
      value: String(caseStats.value.clueCount),
      note: '已沉淀线索记录',
    },
    {
      key: 'track',
      label: '调查轨迹',
      value: String(caseStats.value.trackCount),
      note: '已登记调查动作',
    },
    {
      key: 'collab',
      label: '协作与对接',
      value: String(caseStats.value.collabCount),
      note: '外部协作与沟通记录',
    },
    {
      key: 'days',
      label: '用时',
      value: `${caseStats.value.daysSinceCreated} 天`,
      note: '自建案以来累计耗时',
    },
    {
      key: 'readiness',
      label: '归档就绪',
      value: hasChecklist ? `${passedCount}/${checklist.value.length}` : '未生成',
      note: hasChecklist ? (canArchive.value ? '已满足归档条件' : '仍有必选项待完成') : '尚未生成检查项',
      tone: hasChecklist ? (canArchive.value ? 'success' : 'warning') : undefined,
    },
  ]
})

// ── Stars ──
function setRating(n: number) { if (!isArchived.value) retro.value.rating = n }

// ── Tags ──
function addSuccessTag() {
  const t = newSuccessTag.value.trim()
  if (t && !retro.value.successTags.includes(t)) retro.value.successTags.push(t)
  newSuccessTag.value = ''
}
function removeSuccessTag(i: number) { retro.value.successTags.splice(i, 1) }
function addImprovementTag() {
  const t = newImprovementTag.value.trim()
  if (t && !retro.value.improvementTags.includes(t)) retro.value.improvementTags.push(t)
  newImprovementTag.value = ''
}
function removeImprovementTag(i: number) { retro.value.improvementTags.splice(i, 1) }
function addFollowup() {
  const t = newFollowup.value.trim()
  if (t) retro.value.followupItems.push({ text: t, done: false })
  newFollowup.value = ''
}
function removeFollowup(i: number) { retro.value.followupItems.splice(i, 1) }
function toggleFollowup(i: number) { retro.value.followupItems[i]!.done = !retro.value.followupItems[i]!.done }

// ── API ──
async function fetchAll() {
  loading.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/cases/${props.caseId}/archive-readiness`)
    const d = res.data.data
    checklist.value = d.checklist || []
    caseStats.value = d.stats || caseStats.value
    if (d.retro) {
      retro.value = { ...retro.value, ...d.retro,
        successTags: d.retro.successTags || [], improvementTags: d.retro.improvementTags || [],
        followupItems: d.retro.followupItems || [],
      }
    }
  } catch (e: unknown) { const info = extractApiError(e); error.value = info.message }
  finally { loading.value = false }
}

async function saveRetro() {
  saving.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.post(`/api/tenant/cases/${props.caseId}/retrospective`, {
      rating: retro.value.rating, outcome: retro.value.outcome,
      successTags: retro.value.successTags, improvementTags: retro.value.improvementTags,
      followupItems: retro.value.followupItems, typicalIssues: retro.value.typicalIssues,
    })
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '保存失败' }
  finally { saving.value = false }
}

async function doArchive() {
  archiving.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    await apiClient.post(`/api/tenant/cases/${props.caseId}/archive/finalize`, {
      archiveType: retro.value.archiveType, summary: retro.value.archiveSummary,
      retentionYears: retro.value.retentionYears,
    })
    showArchiveConfirm.value = false
    await fetchAll()
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '归档失败' }
  finally { archiving.value = false }
}

async function createCaseMethodDraft() {
  extracting.value = true; error.value = ''
  try {
    const apiClient = (await import('../api/client')).default
    const res = await apiClient.get(`/api/tenant/cases/${props.caseId}/extract-playbook`)
    const draftData = res.data.data
    const saveRes = await apiClient.post('/api/tenant/case-methods', draftData)
    const methodId = saveRes.data?.data?.id || saveRes.data?.id
    if (!methodId) throw new Error('未获取到办案方法草稿编号')
    toast.success('已生成办案方法草稿')
    router.push(`/app/playbooks/${methodId}/edit`)
  } catch (e: unknown) {
    const info = extractApiError(e)
    error.value = info.message || '生成办案方法草稿失败'
    toast.error(error.value)
  }
  finally { extracting.value = false }
}

watch(() => props.caseId, fetchAll)
onMounted(fetchAll)
</script>

<template>
  <div class="archive-center theme-ops-density theme-workbench-ledger">
    <div v-if="error" class="error-banner">{{ error }}</div>
    <div v-if="loading" class="loading-state">加载中...</div>

    <template v-else>
      <!-- ═══ 沉淀区 · 文档归档 ═══ -->
      <div class="sedimentation-zone">
        <ArchiveSuggestionCard :caseId="caseId" @create="onSuggestionCreate" />
        <ArchiveSnapshotPanel :key="snapshotPanelKey" :caseId="caseId" @create="openWizard" />
      </div>
      <ArchiveWizard v-if="showWizard" :caseId="caseId" @done="onWizardDone" @cancel="showWizard = false" />

      <WorkbenchDashboardStrip :metrics="archiveDashboardMetrics" />

      <!-- ═══ ARCHIVED STATE ═══ -->
      <template v-if="isArchived">
        <div class="archived-banner">
          <span class="archived-icon">📦</span>
          <div class="archived-info">
            <h3>案件已归档</h3>
            <span>{{ archiveTypes.find(t => t.value === retro.archiveType)?.label || '归档' }} · {{ retro.archivedAt?.substring(0, 16).replace('T',' ') }}</span>
          </div>
          <div class="archive-no" v-if="retro.archiveNo">{{ retro.archiveNo }}</div>
        </div>

        <!-- Summary Card -->
        <div class="summary-card">
          <h4>📊 案件总结</h4>
          <div class="summary-grid">
            <div class="sg-item"><span class="sg-label">案件类型</span><span class="sg-value">{{ templateName }}</span></div>
            <div class="sg-item"><span class="sg-label">标的金额</span><span class="sg-value">¥{{ caseStats.totalAmount?.toLocaleString() }}</span></div>
            <div class="sg-item"><span class="sg-label">回收金额</span><span class="sg-value green">¥{{ caseStats.recoveredAmount?.toLocaleString() }}</span></div>
            <div class="sg-item"><span class="sg-label">回收率</span><span class="sg-value" :class="recoveryRate >= 70 ? 'green' : recoveryRate >= 30 ? 'orange' : 'red'">{{ recoveryRate }}%</span></div>
            <div class="sg-item"><span class="sg-label">线索</span><span class="sg-value">{{ caseStats.clueCount }} 条</span></div>
            <div class="sg-item"><span class="sg-label">调查</span><span class="sg-value">{{ caseStats.trackCount }} 次</span></div>
            <div class="sg-item"><span class="sg-label">协作</span><span class="sg-value">{{ caseStats.collabCount }} 次</span></div>
            <div class="sg-item"><span class="sg-label">耗时</span><span class="sg-value">{{ caseStats.daysSinceCreated }} 天</span></div>
          </div>
          <div class="recovery-bar">
            <div class="rb-fill" :style="{ width: recoveryRate + '%' }"></div>
          </div>
        </div>

        <!-- Archived Retro (readonly) -->
        <div class="retro-readonly">
          <div class="retro-header">
            <h4>📝 复盘记录</h4>
            <div class="stars readonly">
              <span v-for="n in 5" :key="n" class="star" :class="{ filled: n <= retro.rating }">★</span>
            </div>
          </div>
          <p v-if="retro.outcome" class="retro-text">{{ retro.outcome }}</p>
          <div class="tag-row" v-if="retro.successTags.length">
            <span class="tag-label">✅ 成功经验:</span>
            <span v-for="t in retro.successTags" :key="t" class="tag success">{{ t }}</span>
          </div>
          <div class="tag-row" v-if="retro.improvementTags.length">
            <span class="tag-label">📌 改进事项:</span>
            <span v-for="t in retro.improvementTags" :key="t" class="tag improvement">{{ t }}</span>
          </div>
        </div>

        <div class="archive-meta">
          <span>归档人: {{ retro.archivedBy }}</span>
          <span>保管期: {{ retro.retentionYears >= 99 ? '永久' : retro.retentionYears + '年' }}</span>
          <span v-if="retro.archiveSummary">摘要: {{ retro.archiveSummary }}</span>
        </div>
      </template>

      <!-- ═══ NOT ARCHIVED ═══ -->
      <template v-else>
        <!-- Checklist -->
        <div class="checklist-section">
          <h4>📋 归档检查清单</h4>
          <div v-for="item in checklist" :key="item.code" class="check-item" :class="{ passed: item.passed, required: item.required }">
            <span class="check-icon">{{ item.passed ? '✅' : (item.required ? '❌' : '⚠️') }}</span>
            <span class="check-title">{{ item.title }}</span>
            <span class="check-msg">{{ item.message }}</span>
            <span v-if="!item.required && !item.passed" class="check-optional">可跳过</span>
          </div>
        </div>

        <!-- Retrospective -->
        <div class="retro-section">
          <h4>📝 案件复盘</h4>

          <div class="retro-form">
            <!-- Rating -->
            <div class="form-block">
              <label>🎯 执行效果评分</label>
              <div class="stars">
                <span v-for="n in 5" :key="n" class="star" :class="{ filled: n <= retro.rating }" @click="setRating(n)">★</span>
                <span class="rating-text" v-if="retro.rating">{{ ['','差','一般','尚可','良好','优秀'][retro.rating] }}</span>
              </div>
            </div>

            <!-- Outcome -->
            <div class="form-block">
              <label>📋 结论摘要</label>
              <textarea v-model="retro.outcome" rows="3" placeholder="案件处理结果总结..."></textarea>
            </div>

            <!-- Success tags -->
            <div class="form-block">
              <label>✅ 成功经验</label>
              <div class="tag-input-row">
                <div class="tags-wrap">
                  <span v-for="(t, i) in retro.successTags" :key="t" class="tag success">{{ t }} <button @click="removeSuccessTag(i)">×</button></span>
                </div>
                <div class="tag-add">
                  <input v-model="newSuccessTag" placeholder="输入经验标签" @keyup.enter="addSuccessTag" />
                  <button class="btn-sm" @click="addSuccessTag">+</button>
                </div>
              </div>
            </div>

            <!-- Improvement tags -->
            <div class="form-block">
              <label>📌 改进事项</label>
              <div class="tag-input-row">
                <div class="tags-wrap">
                  <span v-for="(t, i) in retro.improvementTags" :key="t" class="tag improvement">{{ t }} <button @click="removeImprovementTag(i)">×</button></span>
                </div>
                <div class="tag-add">
                  <input v-model="newImprovementTag" placeholder="输入改进标签" @keyup.enter="addImprovementTag" />
                  <button class="btn-sm" @click="addImprovementTag">+</button>
                </div>
              </div>
            </div>

            <!-- Typical issues -->
            <div class="form-block">
              <label>❓ 典型问题</label>
              <select v-model="retro.typicalIssues">
                <option value="">无</option>
                <option v-for="o in typicalIssueOptions" :key="o" :value="o">{{ o }}</option>
              </select>
            </div>

            <!-- Follow-up items -->
            <div class="form-block">
              <label>📌 后续跟进事项</label>
              <div class="followup-list">
                <div v-for="(f, i) in retro.followupItems" :key="i" class="followup-item">
                  <input type="checkbox" :checked="f.done" @change="toggleFollowup(i)" />
                  <span :class="{ done: f.done }">{{ f.text }}</span>
                  <button class="btn-x" @click="removeFollowup(i)">×</button>
                </div>
              </div>
              <div class="tag-add">
                <input v-model="newFollowup" placeholder="添加跟进事项" @keyup.enter="addFollowup" />
                <button class="btn-sm" @click="addFollowup">+</button>
              </div>
            </div>

            <div class="retro-actions">
              <WorkbenchActionButton variant="primary" :disabled="saving" @click="saveRetro">
                {{ saving ? '保存中...' : (retro.id ? '✓ 更新复盘' : '✓ 保存复盘') }}
              </WorkbenchActionButton>
              <button class="btn-playbook" :disabled="extracting" @click="createCaseMethodDraft">
                {{ extracting ? '生成中...' : '📚 生成办案方法草稿' }}
              </button>
            </div>
          </div>
        </div>

        <!-- Archive Section -->
        <div v-if="canArchive" class="archive-section">
          <h4>⚡ 执行归档</h4>
          <div class="archive-warn">⚠ 归档后案件将进入<strong>只读状态</strong>，不可再修改</div>

          <div class="archive-form">
            <div class="form-block">
              <label>归档类型</label>
              <div class="archive-types">
                <div v-for="at in archiveTypes" :key="at.value" class="at-option"
                     :class="{ active: retro.archiveType === at.value }"
                     @click="retro.archiveType = at.value">
                  <strong>{{ at.label }}</strong>
                  <span>{{ at.desc }}</span>
                </div>
              </div>
            </div>

            <div class="form-block">
              <label>归档摘要</label>
              <textarea v-model="retro.archiveSummary" rows="2" placeholder="归档说明..."></textarea>
            </div>

            <div class="form-row2">
              <div class="form-block">
                <label>保管期限</label>
                <select v-model.number="retro.retentionYears">
                  <option v-for="r in retentionOptions" :key="r.value" :value="r.value">{{ r.label }}</option>
                </select>
              </div>
            </div>

            <WorkbenchActionButton variant="danger" @click="showArchiveConfirm = true">
              🔒 确认归档
            </WorkbenchActionButton>
          </div>
        </div>
        <div v-else class="archive-blocked">
          <span>🔴 尚有必须条件未通过，无法归档</span>
        </div>

        <!-- Confirm modal -->
        <div v-if="showArchiveConfirm" class="confirm-overlay" @click.self="showArchiveConfirm = false">
          <div class="confirm-dialog">
            <h4>⚠️ 确认归档</h4>
            <p>归档后案件进入<strong>只读状态</strong>，此操作<strong>不可撤销</strong>。</p>
            <p>归档类型: <strong>{{ archiveTypes.find(t => t.value === retro.archiveType)?.label }}</strong></p>
            <p>保管期限: <strong>{{ retro.retentionYears >= 99 ? '永久' : retro.retentionYears + '年' }}</strong></p>
            <div class="confirm-actions">
              <WorkbenchActionButton variant="danger" :disabled="archiving" @click="doArchive">
                {{ archiving ? '归档中...' : '🔒 确认归档（不可撤销）' }}
              </WorkbenchActionButton>
              <WorkbenchActionButton variant="secondary" @click="showArchiveConfirm = false">取消</WorkbenchActionButton>
            </div>
          </div>
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped>
.archive-center { display: flex; flex-direction: column; gap: 16px; color: var(--wb-text-body, #344054); }
.sedimentation-zone { display: flex; flex-direction: column; gap: 12px; padding-bottom: 16px; border-bottom: 1px solid var(--wb-border, #e4e7ec); margin-bottom: 4px; }
.error-banner { background: rgba(255,59,48,0.1); color: #ff3b30; padding: 8px 12px; border-radius: 8px; font-size: 12px; }
.loading-state { text-align: center; padding: 40px; color: var(--wb-text-muted, #667085); }

/* Archived banner */
.archived-banner { display: flex; align-items: center; gap: 14px; padding: 18px 24px; background: linear-gradient(135deg, rgba(15,76,129,0.08), rgba(41,128,185,0.08)); border: 1px solid rgba(15,76,129,0.2); border-radius: 14px; }
.archived-icon { font-size: 36px; }
.archived-info h3 { font-size: 18px; font-weight: 800; margin: 0; }
.archived-info span { font-size: 12px; color: var(--wb-text-muted, #667085); }
.archive-no { margin-left: auto; font-family: 'SF Mono', monospace; font-size: 14px; font-weight: 700; color: var(--wb-primary, #0f4c81); background: rgba(15,76,129,0.08); padding: 6px 14px; border-radius: 8px; }

/* Summary */
.summary-card { background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 12px; padding: 16px; }
.summary-card h4 { font-size: 14px; font-weight: 700; margin: 0 0 12px; }
.summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
.sg-item { text-align: center; }
.sg-label { display: block; font-size: 10px; color: var(--wb-text-muted, #667085); }
.sg-value { display: block; font-size: 16px; font-weight: 800; font-family: 'SF Mono', monospace; margin-top: 2px; }
.sg-value.green { color: #34c759; }
.sg-value.orange { color: #ff9500; }
.sg-value.red { color: #ff3b30; }
.recovery-bar { height: 6px; background: rgba(15,76,129,0.08); border-radius: 3px; margin-top: 12px; overflow: hidden; }
.rb-fill { height: 100%; background: linear-gradient(90deg, #34c759, #22c55e); border-radius: 3px; transition: width 0.5s ease; }

/* Retro readonly */
.retro-readonly { background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 12px; padding: 16px; }
.retro-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.retro-header h4 { margin: 0; font-size: 14px; }
.retro-text { font-size: 13px; line-height: 1.7; white-space: pre-wrap; margin-bottom: 10px; }
.tag-row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
.tag-label { font-size: 11px; color: var(--wb-text-muted, #667085); font-weight: 600; }

.archive-meta { display: flex; gap: 16px; font-size: 11px; color: var(--wb-text-muted, #667085); padding: 8px 0; }

/* Checklist */
.checklist-section h4 { font-size: 14px; font-weight: 700; margin: 0 0 10px; }
.check-item { display: flex; align-items: center; gap: 10px; padding: 8px 12px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; margin-bottom: 4px; font-size: 13px; background: var(--wb-content-surface, #fff); }
.check-item.passed { border-color: rgba(52,199,89,0.3); }
.check-item.required:not(.passed) { border-color: rgba(255,59,48,0.3); background: rgba(255,59,48,0.03); }
.check-icon { font-size: 16px; flex-shrink: 0; }
.check-title { font-weight: 600; min-width: 120px; }
.check-msg { color: var(--wb-text-muted, #667085); flex: 1; }
.check-optional { font-size: 10px; color: #ff9500; background: rgba(255,149,0,0.1); padding: 2px 6px; border-radius: 4px; }

/* Stats */
.stats-summary { background: var(--color-surface, #1e1e1e); border: 1px solid var(--color-border, #333); border-radius: 12px; padding: 16px; }
.stats-summary h4 { font-size: 14px; margin: 0 0 12px; }
.stats-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; }
.st-item { text-align: center; }
.st-val { display: block; font-size: 16px; font-weight: 800; font-family: 'SF Mono', monospace; }
.st-val.green { color: #34c759; }
.st-label { display: block; font-size: 10px; color: var(--color-text-secondary, #aaa); margin-top: 2px; }

/* Retro form */
.retro-section h4 { font-size: 14px; font-weight: 700; margin: 0 0 10px; }
.retro-form { background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 12px; padding: 16px; }
.form-block { margin-bottom: 14px; }
.form-block label { display: block; font-size: 12px; color: var(--wb-text-muted, #667085); font-weight: 600; margin-bottom: 6px; }
.form-block textarea, .form-block input, .form-block select {
  width: 100%; padding: 8px 10px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 6px;
  background: var(--wb-content-surface, #fff); color: var(--wb-text-body, #344054); font-size: 13px; font-family: inherit;
}
.form-block textarea { resize: vertical; }
.form-block select { max-width: 300px; }
.form-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }

/* Stars */
.stars { display: flex; gap: 4px; align-items: center; }
.star { font-size: 24px; cursor: pointer; color: rgba(255,255,255,0.15); transition: color 0.15s; }
.star.filled { color: #f59e0b; }
.star:hover { color: #fbbf24; }
.stars.readonly .star { cursor: default; font-size: 18px; }
.rating-text { font-size: 12px; color: #f59e0b; margin-left: 8px; font-weight: 600; }

/* Tags */
.tags-wrap { display: flex; gap: 4px; flex-wrap: wrap; margin-bottom: 6px; }
.tag { font-size: 11px; padding: 3px 8px; border-radius: 12px; display: inline-flex; align-items: center; gap: 4px; }
.tag.success { background: rgba(52,199,89,0.12); color: #34c759; }
.tag.improvement { background: rgba(255,149,0,0.12); color: #ff9500; }
.tag button { background: none; border: none; color: inherit; cursor: pointer; font-size: 12px; padding: 0; opacity: 0.6; }
.tag button:hover { opacity: 1; }
.tag-add { display: flex; gap: 4px; }
.tag-add input { flex: 1; padding: 4px 8px; border: 1px solid var(--color-border, #333); border-radius: 6px; background: var(--color-bg, #121212); color: var(--color-text, #fff); font-size: 12px; }
.btn-sm { padding: 4px 10px; border: 1px solid var(--color-border, #333); border-radius: 6px; background: var(--color-surface, #1e1e1e); color: var(--color-text, #fff); cursor: pointer; font-size: 12px; }

/* Followup */
.followup-list { margin-bottom: 6px; }
.followup-item { display: flex; align-items: center; gap: 8px; padding: 4px 0; font-size: 13px; }
.followup-item input[type="checkbox"] { accent-color: #34c759; }
.followup-item .done { text-decoration: line-through; color: var(--wb-text-muted, #667085); }
.btn-x { background: none; border: none; color: var(--wb-text-muted, #667085); cursor: pointer; font-size: 14px; }

/* Archive */
.archive-section { border-top: 1px solid var(--wb-border, #e4e7ec); padding-top: 16px; }
.archive-section h4 { font-size: 14px; font-weight: 700; margin: 0 0 8px; }
.archive-warn { font-size: 12px; color: #ff9500; background: rgba(255,149,0,0.06); padding: 8px 12px; border-radius: 6px; margin-bottom: 12px; }
.archive-warn strong { font-weight: 700; }
.archive-form { background: var(--wb-content-surface, #fff); border: 1px solid var(--wb-border, #e4e7ec); border-radius: 12px; padding: 16px; }
.archive-types { display: flex; flex-direction: column; gap: 6px; }
.at-option { padding: 8px 12px; border: 1px solid var(--wb-border, #e4e7ec); border-radius: 8px; cursor: pointer; transition: all 0.15s; }
.at-option:hover { border-color: rgba(15,76,129,0.24); }
.at-option.active { border-color: var(--wb-primary, #0f4c81); background: rgba(15,76,129,0.08); }
.at-option strong { font-size: 13px; display: block; }
.at-option span { font-size: 11px; color: var(--wb-text-muted, #667085); }

.archive-blocked { text-align: center; padding: 14px; color: #ff3b30; font-size: 13px; background: rgba(255,59,48,0.05); border-radius: 8px; }

/* Buttons */
.btn-primary { padding: 8px 18px; border: none; border-radius: 6px; background: var(--color-primary, #5856d6); color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
.btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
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

.retro-actions { display: flex; gap: 10px; align-items: center; }
.btn-playbook { padding: 8px 18px; border: 2px solid var(--color-primary, #5856d6); border-radius: 6px; background: rgba(88,86,214,0.08); color: var(--color-primary, #5856d6); font-size: 13px; font-weight: 600; cursor: pointer; transition: all 0.15s; }
.btn-playbook:hover { background: rgba(88,86,214,0.15); }
.btn-playbook:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
