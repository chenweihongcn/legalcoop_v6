<script setup lang="ts">
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { stageGuidanceApi } from '../../api/stageGuidance'
import type {
  StageGuidanceResult,
  ExperienceItem,
  ExperiencePriority,
  StageTaskProgressItem,
} from '../../types/stageGuidance'
import { SOURCE_TYPE_LABELS, PRIORITY_META, STAGE_LABELS } from '../../types/stageGuidance'
import { useToast } from '../../composables/useToast'

const router = useRouter()
const { showToast } = useToast()

// ─── taskCode → 案件详情 tab 映射 ───
const TASK_TAB_MAP: Record<string, string> = {
  FIRST_EXEC_COURT_CONNECT: 'collaboration',
  FIRST_EXEC_ONLINE_CONTROL: 'property',
  FIRST_EXEC_CONTROL_MEASURE: 'property',
  FIRST_EXEC_TERMINATION_RISK_EVAL: 'tasks',
  PROC_FILING_FOLLOW: 'timeline',
  PROC_PRESERVATION_EVAL: 'property',
  PROC_SERVICE_FOLLOW: 'timeline',
  PROC_EVIDENCE_PREPARE: 'evidence',
  PROC_HEARING_FOLLOW: 'schedule',
  PROC_JUDGMENT_FOLLOW: 'timeline',
  PROC_EFFECTIVE_FOLLOW: 'timeline',
  PROC_EXECUTION_HANDOVER_PREP: 'files',
  PRE_START_REVIEW: 'workbench',
  PRE_PROCEDURE_PATH_DECISION: 'workbench',
  PRE_EXEC_BASIS_CHECK: 'evidence',
  PRE_EXEC_MATERIAL_PREPARE: 'files',
  EXEC_APPLY_SUBMIT: 'files',
  EXEC_APPLY_ACCEPTANCE_FOLLOW: 'timeline',
  POST_TERM_THIS_PLAN: 'tasks',
  POST_TERM_THIS_RESTORE_EVAL: 'tasks',
  RESTORE_EXEC_SUBMIT: 'files',
  RESTORE_EXEC_TERM_RISK_EVAL: 'tasks',
  POST_TERM_EXEC_REASON: 'archive',
  POST_TERM_EXEC_ARCHIVE: 'archive',
}

const props = withDefaults(defineProps<{ caseId: string; defaultCollapsed?: boolean }>(), {
  defaultCollapsed: true,
})
const emit = defineEmits<{
  (e: 'advance', toStage: string): void
  (e: 'navigate', tab: string): void
}>()

const loading = ref(false)
const error = ref('')
const guidance = ref<StageGuidanceResult | null>(null)

const showAddForm = ref(false)
const addForm = ref({ title: '', description: '', priority: 'MEDIUM' as ExperiencePriority })
const addLoading = ref(false)
const expandRecommendations = ref(false)
const collapsed = ref(props.defaultCollapsed)
const adoptingId = ref('')
const adoptedMap = reactive<Record<string, string>>({})

const taskProgress = computed(() => guidance.value?.taskProgress || null)
const matterProgress = computed(() => guidance.value?.matterProgress || null)
const recommendations = computed(() => guidance.value?.recommendations || [])
const visibleRecommendations = computed(() =>
  expandRecommendations.value ? recommendations.value : recommendations.value.slice(0, 5),
)
const hasMoreRecommendations = computed(() => recommendations.value.length > 5)
const matterRecalcHint = computed(() => guidance.value?.matterRecalc || null)
const currentMainItemCodes = computed(() =>
  matterProgress.value?.currentMainItemCodes || [],
)
const matterRecalcPreviousCode = computed(() =>
  matterRecalcHint.value?.previousMatterCode || matterRecalcHint.value?.previousMainItemCode || '-',
)

// P1-C: Collaboration gate progress
const collabGateProgress = computed(() => guidance.value?.collabGateProgress || null)

const requiredTasks = computed(() =>
  (taskProgress.value?.items || []).filter((item) => item.required),
)
const optionalTasks = computed(() =>
  (taskProgress.value?.items || []).filter((item) => !item.required),
)

const completedRatio = computed(() => {
  if (!taskProgress.value) return ''
  return `${taskProgress.value.completedRequiredTasks}/${taskProgress.value.totalRequiredTasks}`
})

const canAdvance = computed(() => {
  const taskGate = taskProgress.value?.canAdvance ?? false
  const matterGate = matterProgress.value?.hasRules ? !!matterProgress.value?.canAdvance : true
  const collabGate = collabGateProgress.value?.hasRules ? !!collabGateProgress.value?.canAdvance : true
  return taskGate && matterGate && collabGate
})
const missingTaskNames = computed(() => taskProgress.value?.missingRequiredTaskNames || [])
const matterBlockingMessages = computed(() => {
  const mp = matterProgress.value
  if (!mp?.hasRules) return []
  return (mp.items || [])
    .filter((item) => !item.satisfied && item.blockMode !== 'NONE')
    .map((item) => {
      const missingMainItemCodes = item.missingMainItemCodes || []
      const requiredAnyOfMainItemCodes = item.requiredAnyOfMainItemCodes || []
      const missingAll = missingMainItemCodes.length ? `缺少：${missingMainItemCodes.join('、')}` : ''
      const anyOf = !item.anyOfSatisfied && requiredAnyOfMainItemCodes.length
        ? `至少选择其一：${requiredAnyOfMainItemCodes.join(' / ')}`
        : ''
      const detail = [missingAll, anyOf].filter(Boolean).join('；')
      return detail ? `${item.ruleName}（${detail}）` : item.ruleName
    })
})

const TASK_SOURCE_LABELS: Record<StageTaskProgressItem['source'], string> = {
  TEMPLATE: '阶段模板',
  TRANSITION_RULE: '流转规则',
  TEMPLATE_AND_RULE: '模板+规则',
}

function stageLabel(code?: string) {
  if (!code) return '-'
  return STAGE_LABELS[code] || code
}

function taskStatusLabel(status?: string) {
  const s = String(status || '').toUpperCase()
  if (s === 'COMPLETED' || s === 'DONE') return '已完成'
  if (s === 'IN_PROGRESS' || s === 'DOING') return '进行中'
  if (s === 'CANCELLED') return '已取消'
  if (s === 'BLOCKED') return '受阻'
  return '未开始'
}

function taskStatusClass(item: StageTaskProgressItem) {
  if (item.completed) return 'done'
  const s = String(item.status || '').toUpperCase()
  if (s === 'IN_PROGRESS' || s === 'DOING') return 'doing'
  if (s === 'BLOCKED') return 'blocked'
  return 'todo'
}

async function fetchGuidance() {
  loading.value = true
  error.value = ''
  expandRecommendations.value = false
  try {
    guidance.value = await stageGuidanceApi.getStageGuidance(props.caseId)
  } catch (e: any) {
    error.value = e?.response?.data?.message || e?.message || '加载阶段指导失败'
  } finally {
    loading.value = false
  }
}

async function adoptItem(item: ExperienceItem) {
  if (adoptingId.value || adoptedMap[item.id]) return
  adoptingId.value = item.id
  try {
    const res = await stageGuidanceApi.adoptExperienceItem(item.id, props.caseId)
    adoptedMap[item.id] = res.taskId
    item.usageCount++
    showToast('已创建任务', 'success', {
      action: { label: '查看任务', handler: () => router.push({ name: 'personal-dashboard', query: { tab: 'tasks' } }) },
    })
    await fetchGuidance()
  } catch (e: any) {
    showToast(`采纳失败：${e?.response?.data?.message || e?.message || '未知错误'}`, 'error')
  } finally {
    adoptingId.value = ''
  }
}

async function submitNewItem() {
  if (!addForm.value.title.trim()) return
  addLoading.value = true
  try {
    await stageGuidanceApi.createExperienceItem({
      stageCode: guidance.value?.currentStage || '',
      title: addForm.value.title.trim(),
      description: addForm.value.description.trim(),
      priority: addForm.value.priority,
    })
    showAddForm.value = false
    addForm.value = { title: '', description: '', priority: 'MEDIUM' }
    await fetchGuidance()
  } catch (e: any) {
    showToast(e?.response?.data?.message || e?.message || '新增经验项失败', 'error')
  } finally {
    addLoading.value = false
  }
}

function openRecommendationSource(item: ExperienceItem) {
  if (item.sourceType === 'PLAYBOOK' && item.sourceId) {
    router.push(`/app/playbooks/${item.sourceId}`)
  }
}

function handleAdvance() {
  if (canAdvance.value && guidance.value?.nextStage) {
    emit('advance', guidance.value.nextStage)
  }
}

// ─── Task popover (点击"未开始"等任务项弹出操作面板) ───
const activePopoverTask = ref<StageTaskProgressItem | null>(null)
const popoverStatus = ref('')
const popoverNote = ref('')
const popoverSaving = ref(false)

function openTaskPopover(task: StageTaskProgressItem) {
  if (activePopoverTask.value?.taskCode === task.taskCode) {
    activePopoverTask.value = null
    return
  }
  activePopoverTask.value = task
  popoverStatus.value = task.status || 'NOT_STARTED'
  popoverNote.value = task.completionNote || ''
}

function closeTaskPopover() {
  activePopoverTask.value = null
}

function navigateToTask(task: StageTaskProgressItem) {
  const tab = TASK_TAB_MAP[task.taskCode]
  if (tab) {
    activePopoverTask.value = null
    emit('navigate', tab)
  }
}

async function saveTaskPopover() {
  const task = activePopoverTask.value
  if (!task?.taskId) {
    showToast('该任务尚未创建实例，无法更新', 'error')
    return
  }
  popoverSaving.value = true
  try {
    await stageGuidanceApi.updateStageTask(props.caseId, task.taskId, {
      status: popoverStatus.value,
      completionNote: popoverNote.value || undefined,
    })
    showToast('任务状态已更新', 'success')
    activePopoverTask.value = null
    await fetchGuidance()
  } catch (e: any) {
    showToast(`更新失败：${e?.response?.data?.message || e?.message || '未知错误'}`, 'error')
  } finally {
    popoverSaving.value = false
  }
}

// ─── Gate click (硬控/软控点击提示→跳转协作标签) ───
const gateConfirmItem = ref<any>(null)

function handleGateClick(item: any) {
  gateConfirmItem.value = item
}

function confirmGateNavigate() {
  gateConfirmItem.value = null
  emit('navigate', 'collaboration')
}

onMounted(fetchGuidance)
watch(() => props.defaultCollapsed, (value) => {
  collapsed.value = value
})
</script>

<template>
  <article class="sg-panel" :class="{ collapsed }">
    <header class="sg-bar" @click="collapsed = !collapsed">
      <span class="sg-bar-icon">任务推进</span>
      <span class="sg-bar-stage" v-if="taskProgress">
        {{ stageLabel(taskProgress.fromStageCode) }} → {{ stageLabel(taskProgress.toStageCode) }}
      </span>
      <span class="sg-bar-sep" v-if="completedRatio">|</span>
      <span class="sg-bar-tasks" :class="{ warn: !canAdvance }" v-if="completedRatio">
        必做任务 {{ completedRatio }}
      </span>
      <span class="sg-bar-sep" v-if="recommendations.length">|</span>
      <span class="sg-bar-recs" v-if="recommendations.length">推荐 {{ recommendations.length }} 条</span>
      <span v-if="loading" class="sg-bar-loading">加载中...</span>
      <span v-if="error" class="sg-bar-error">{{ error }}</span>
      <span class="sg-bar-toggle">{{ collapsed ? '展开' : '收起' }}</span>
    </header>

    <template v-if="!collapsed">
      <div v-if="loading" class="sg-loading">加载中...</div>
      <div v-else-if="error" class="sg-error">{{ error }}</div>

      <template v-else-if="guidance">
        <div v-if="!guidance.nextStage" class="sg-empty">当前为最终阶段，无需推进</div>

        <template v-else>
          <div v-if="matterRecalcHint" class="sg-matter-recalc">
            <strong>事项已按当前案型重算：</strong>
            <span v-if="matterRecalcHint.reason === 'AGENCY_MATTER_OUT_OF_STAGE_SCOPE' || matterRecalcHint.reason === 'MAIN_ITEM_NOT_APPLICABLE_AFTER_STAGE_SWITCH'">
              原事项 {{ matterRecalcPreviousCode }} 与当前阶段事项范围不一致，请确认后续门控规则。
            </span>
            <span v-else-if="matterRecalcHint.reason === 'SUB_ITEMS_TRIMMED_AFTER_STAGE_SWITCH'">
              当前事项配置已按规则自动收敛。
            </span>
            <span v-else>
              阶段切换后事项配置发生变化，请确认当前事项组合。
            </span>
          </div>

          <div class="sg-layout">
            <section class="sg-section">
              <div class="section-head">
                <h4 class="section-title">阶段任务进度</h4>
                <span class="summary-pill" :class="{ ok: canAdvance, warn: !canAdvance }">
                  {{ canAdvance ? '可推进' : '未满足推进条件' }}
                </span>
              </div>

              <div v-if="taskProgress" class="task-summary">
                <span>必做任务：{{ taskProgress.completedRequiredTasks }}/{{ taskProgress.totalRequiredTasks }}</span>
                <span v-if="taskProgress.blockMode !== 'NONE'">阻断模式：{{ taskProgress.blockMode }}</span>
              </div>

              <div v-if="matterProgress?.hasRules" class="matter-rule-box">
                <p class="matter-rule-title">主事项约束</p>
                <p class="matter-rule-summary">
                  已选主事项：{{ currentMainItemCodes.length ? currentMainItemCodes.join('、') : '未选择' }}
                </p>
                <p class="matter-rule-summary">
                  规则命中：{{ matterProgress.totalRules }} 条，未通过：{{ matterProgress.failedRules }} 条
                  <span v-if="matterProgress.blockMode !== 'NONE'">（阻断模式：{{ matterProgress.blockMode }}）</span>
                </p>
              </div>

              <div v-if="missingTaskNames.length" class="missing-list">
                <p class="missing-title">待完成：</p>
                <p class="missing-content">{{ missingTaskNames.join('、') }}</p>
              </div>

              <div v-if="matterBlockingMessages.length" class="missing-list">
                <p class="missing-title">主事项未满足：</p>
                <p class="missing-content">{{ matterBlockingMessages.join('；') }}</p>
              </div>

              <!-- P1-C: 协作门禁进度 -->
              <div v-if="collabGateProgress?.hasRules" class="collab-gate-box">
                <p class="collab-gate-title">协作前置条件</p>
                <div v-for="item in collabGateProgress.items" :key="item.ruleId"
                  class="collab-gate-item clickable"
                  :class="{ passed: item.passed, hard: item.gateLevel === 'HARD' }"
                  @click="handleGateClick(item)"
                >
                  <span class="collab-gate-icon">{{ item.passed ? '✓' : item.gateLevel === 'HARD' ? '✕' : '⚠' }}</span>
                  <span class="collab-gate-cat">{{ item.category }}</span>
                  <span class="collab-gate-count">{{ item.currentCount }}/{{ item.minCount }}</span>
                  <span class="collab-gate-desc">{{ item.description }}</span>
                  <span class="collab-gate-level" :class="item.gateLevel.toLowerCase()">{{ item.gateLevel === 'HARD' ? '硬控' : '软控' }}</span>
                </div>
              </div>

              <div v-if="requiredTasks.length" class="task-list">
                <div v-for="task in requiredTasks" :key="task.taskCode"
                  class="task-item clickable"
                  :class="taskStatusClass(task)"
                  @click="openTaskPopover(task)"
                >
                  <div class="task-main">
                    <span class="task-name">{{ task.taskName }}</span>
                    <span class="task-source">{{ TASK_SOURCE_LABELS[task.source] }}</span>
                  </div>
                  <span class="task-status" :class="taskStatusClass(task)">{{ taskStatusLabel(task.status) }}</span>
                  <!-- Inline popover -->
                  <div v-if="activePopoverTask?.taskCode === task.taskCode" class="task-popover" @click.stop>
                    <div class="popover-row">
                      <label class="popover-label">状态</label>
                      <select v-model="popoverStatus" class="popover-select">
                        <option value="NOT_STARTED">未开始</option>
                        <option value="IN_PROGRESS">进行中</option>
                        <option value="COMPLETED">已完成</option>
                        <option value="CANCELLED">已取消</option>
                        <option value="SKIPPED">已跳过</option>
                      </select>
                    </div>
                    <div class="popover-row">
                      <label class="popover-label">备注</label>
                      <textarea v-model="popoverNote" rows="2" class="popover-textarea" placeholder="完成备注（可选）"></textarea>
                    </div>
                    <div class="popover-actions">
                      <button class="popover-btn cancel" @click.stop="closeTaskPopover">取消</button>
                      <button v-if="TASK_TAB_MAP[task.taskCode]" class="popover-btn goto" @click.stop="navigateToTask(task)">前往 →</button>
                      <button class="popover-btn save" :disabled="popoverSaving" @click.stop="saveTaskPopover">
                        {{ popoverSaving ? '保存中...' : '保存' }}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
              <div v-else class="section-empty">当前阶段未配置必做任务</div>

              <div v-if="optionalTasks.length" class="optional-box">
                <p class="optional-title">可选任务 {{ optionalTasks.length }} 项</p>
                <p class="optional-content">
                  {{ optionalTasks.slice(0, 5).map((item) => item.taskName).join('、') }}
                  <template v-if="optionalTasks.length > 5"> 等 {{ optionalTasks.length }} 项</template>
                </p>
              </div>

              <div v-if="taskProgress?.nextStageTemplates?.length" class="next-stage-box">
                <p class="next-stage-title">下一阶段任务预览</p>
                <div class="next-stage-list">
                  <span
                    v-for="tpl in taskProgress.nextStageTemplates.slice(0, 8)"
                    :key="tpl.taskCode"
                    class="next-stage-item"
                    :class="{ required: tpl.required }"
                  >
                    {{ tpl.taskName }}
                  </span>
                </div>
              </div>
            </section>

            <section class="sg-section">
              <div class="section-head">
                <h4 class="section-title">经验推荐</h4>
                <span class="rec-count" v-if="recommendations.length">{{ recommendations.length }} 条</span>
              </div>

              <div v-if="!recommendations.length" class="section-empty">当前阶段暂无可用推荐</div>

              <template v-else>
                <div v-for="item in visibleRecommendations" :key="item.id" class="exp-item">
                  <div class="exp-main-row">
                    <span class="exp-title">{{ item.title }}</span>
                    <span class="exp-priority" :style="{ color: PRIORITY_META[item.priority].color }">{{ PRIORITY_META[item.priority].label }}</span>
                    <button
                      v-if="item.sourceType === 'PLAYBOOK' && item.sourceId"
                      class="exp-link-btn"
                      type="button"
                      @click="openRecommendationSource(item)"
                    >
                      查看方法
                    </button>
                    <button
                      class="exp-adopt-btn"
                      :class="{ adopted: adoptedMap[item.id], adopting: adoptingId === item.id }"
                      :disabled="!!adoptingId || !!adoptedMap[item.id]"
                      @click="adoptItem(item)"
                    >
                      <template v-if="adoptedMap[item.id]">已采纳</template>
                      <template v-else-if="adoptingId === item.id">采纳中...</template>
                      <template v-else>采纳</template>
                    </button>
                  </div>

                  <div class="exp-meta-row">
                    <span class="exp-source" :class="item.sourceType.toLowerCase()">{{ SOURCE_TYPE_LABELS[item.sourceType] }}</span>
                    <span class="exp-stats">{{ item.usageCount }} 次采纳</span>
                    <span class="exp-stats" v-if="item.successRate > 0">成功率 {{ item.successRate }}%</span>
                  </div>

                  <p class="exp-desc" v-if="item.description">{{ item.description }}</p>
                </div>

                <button
                  v-if="hasMoreRecommendations"
                  class="btn-expand"
                  @click="expandRecommendations = !expandRecommendations"
                >
                  {{ expandRecommendations ? '收起推荐' : `查看全部 (${recommendations.length}条)` }}
                </button>
              </template>
            </section>
          </div>

          <footer class="sg-footer">
            <button class="btn-add-exp" @click="showAddForm = true">+ 新增经验事项</button>
            <button
              class="btn-advance"
              :class="{ enabled: canAdvance }"
              :disabled="!canAdvance"
              @click="handleAdvance"
            >
              {{ canAdvance ? '推进到下一阶段' : '请先完成任务与事项门控' }}
            </button>
          </footer>

          <div v-if="showAddForm" class="add-overlay" @click.self="showAddForm = false">
            <div class="add-form">
              <h4>新增经验事项</h4>
              <label>标题 <input v-model="addForm.title" placeholder="输入经验事项标题" /></label>
              <label>说明 <textarea v-model="addForm.description" rows="3" placeholder="可选：详细描述"></textarea></label>
              <label>优先级
                <select v-model="addForm.priority">
                  <option value="HIGH">高</option>
                  <option value="MEDIUM">中</option>
                  <option value="LOW">低</option>
                </select>
              </label>
              <div class="add-actions">
                <button @click="showAddForm = false">取消</button>
                <button class="btn-submit" :disabled="addLoading || !addForm.title.trim()" @click="submitNewItem">
                  {{ addLoading ? '提交中...' : '提交' }}
                </button>
              </div>
            </div>
          </div>

          <!-- Gate confirm dialog -->
          <div v-if="gateConfirmItem" class="add-overlay" @click.self="gateConfirmItem = null">
            <div class="gate-confirm-dialog">
              <h4>{{ gateConfirmItem.passed ? '协作前置条件已满足' : '协作前置条件未满足' }}</h4>
              <p class="gate-confirm-body">
                <strong>{{ gateConfirmItem.category }}</strong>：当前 {{ gateConfirmItem.currentCount }}/{{ gateConfirmItem.minCount }}，
                {{ gateConfirmItem.gateLevel === 'HARD' ? '硬控' : '软控' }} — {{ gateConfirmItem.description }}
              </p>
              <p class="gate-confirm-hint">是否前往「协作」标签页{{ gateConfirmItem.passed ? '查看' : '补充' }}相关记录？</p>
              <div class="add-actions">
                <button @click="gateConfirmItem = null">取消</button>
                <button class="btn-submit" @click="confirmGateNavigate">前往协作</button>
              </div>
            </div>
          </div>
        </template>
      </template>
    </template>
  </article>
</template>

<style scoped>
.sg-panel {
  border: 1px solid var(--color-border, #e2e8f0);
  border-radius: 10px;
  background: var(--color-surface, #fff);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.sg-panel.collapsed {
  padding: 0;
  gap: 0;
}

.sg-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 36px;
  padding: 0 12px;
  cursor: pointer;
  font-size: 13px;
  color: var(--color-text-secondary, #64748b);
  user-select: none;
  border-radius: 10px;
  transition: background 0.15s;
}

.sg-bar:hover {
  background: var(--color-primary-soft);
}

.sg-bar-icon { font-weight: 600; }
.sg-bar-stage { color: var(--color-text, #1e293b); font-weight: 500; }
.sg-bar-sep { color: var(--color-border); }
.sg-bar-tasks.warn { color: var(--color-risk-high); font-weight: 600; }
.sg-bar-loading { font-size: 12px; color: #94a3b8; }
.sg-bar-error { font-size: 12px; color: var(--color-risk-high); }
.sg-bar-toggle { margin-left: auto; font-size: 12px; color: var(--color-primary-functional); }

.sg-loading,
.sg-error,
.sg-empty {
  font-size: 13px;
  color: var(--color-text-secondary, #64748b);
  text-align: center;
  padding: 12px;
}

.sg-error { color: var(--color-risk-high); }

.sg-matter-recalc {
  margin: 0 0 10px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid #f5d0a8;
  background: #fff7ed;
  color: #9a3412;
  font-size: 12px;
  line-height: 1.5;
}

.sg-layout {
  display: grid;
  grid-template-columns: minmax(320px, 1fr) minmax(320px, 1fr);
  gap: 10px;
}

.sg-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  border: 1px solid var(--color-border, #f1f5f9);
  border-radius: 8px;
  padding: 10px;
}

.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.section-title {
  margin: 0;
  font-size: 12px;
  color: var(--color-text-secondary, #64748b);
}

.section-empty {
  font-size: 12px;
  color: var(--color-text-secondary, #94a3b8);
  padding: 8px 0;
}

.summary-pill {
  font-size: 11px;
  border-radius: 999px;
  padding: 2px 8px;
  border: 1px solid transparent;
}

.summary-pill.ok {
  background: rgba(34, 197, 94, 0.12);
  color: #166534;
  border-color: rgba(34, 197, 94, 0.3);
}

.summary-pill.warn {
  background: rgba(239, 68, 68, 0.12);
  color: #991b1b;
  border-color: rgba(239, 68, 68, 0.3);
}

.task-summary {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--color-text-secondary, #475569);
}

.matter-rule-box {
  border: 1px solid var(--color-border, #e2e8f0);
  border-radius: 8px;
  padding: 8px;
  background: rgba(37, 99, 235, 0.04);
}

.matter-rule-title {
  margin: 0;
  font-size: 12px;
  color: #1e3a8a;
  font-weight: 600;
}

.matter-rule-summary {
  margin: 4px 0 0;
  font-size: 12px;
  color: #1e293b;
}

.missing-list {
  border: 1px dashed rgba(239, 68, 68, 0.4);
  background: rgba(254, 226, 226, 0.45);
  border-radius: 8px;
  padding: 8px 10px;
}

.missing-title {
  margin: 0;
  font-size: 12px;
  color: #991b1b;
  font-weight: 600;
}

.missing-content {
  margin: 4px 0 0;
  font-size: 12px;
  color: #7f1d1d;
}

.task-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.task-item {
  border: 1px solid var(--color-border, #e2e8f0);
  border-radius: 8px;
  padding: 8px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.task-item.done {
  background: rgba(34, 197, 94, 0.08);
  border-color: rgba(34, 197, 94, 0.28);
}

.task-item.doing {
  background: rgba(59, 130, 246, 0.08);
  border-color: rgba(59, 130, 246, 0.24);
}

.task-item.blocked {
  background: rgba(239, 68, 68, 0.08);
  border-color: rgba(239, 68, 68, 0.28);
}

.task-main {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.task-name {
  font-size: 13px;
  color: var(--color-text, #0f172a);
  font-weight: 500;
}

.task-code {
  font-size: 11px;
  color: var(--color-text-secondary, #64748b);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace;
}

.task-source {
  font-size: 10px;
  border-radius: 999px;
  padding: 1px 6px;
  background: rgba(37, 99, 235, 0.1);
  color: #1d4ed8;
}

.task-status {
  flex-shrink: 0;
  font-size: 11px;
  border-radius: 999px;
  padding: 2px 8px;
  border: 1px solid transparent;
}

.task-status.done {
  background: rgba(34, 197, 94, 0.12);
  color: #166534;
  border-color: rgba(34, 197, 94, 0.3);
}

.task-status.doing {
  background: rgba(59, 130, 246, 0.12);
  color: #1e40af;
  border-color: rgba(59, 130, 246, 0.3);
}

.task-status.todo,
.task-status.blocked {
  background: rgba(239, 68, 68, 0.12);
  color: #991b1b;
  border-color: rgba(239, 68, 68, 0.3);
}

.optional-box,
.next-stage-box {
  border: 1px solid var(--color-border, #e2e8f0);
  border-radius: 8px;
  padding: 8px;
}

.optional-title,
.next-stage-title {
  margin: 0;
  font-size: 12px;
  color: var(--color-text-secondary, #64748b);
}

.optional-content {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--color-text, #334155);
}

.next-stage-list {
  margin-top: 6px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.next-stage-item {
  font-size: 11px;
  border: 1px solid var(--color-border, #cbd5e1);
  border-radius: 999px;
  padding: 2px 8px;
  color: #334155;
}

.next-stage-item.required {
  background: rgba(245, 158, 11, 0.12);
  border-color: rgba(245, 158, 11, 0.3);
  color: #92400e;
}

.rec-count {
  font-size: 11px;
  color: var(--color-text-secondary, #64748b);
}

.exp-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  border-radius: 8px;
  border: 1px solid var(--color-border, #f1f5f9);
}

.exp-item:hover { border-color: var(--color-primary-functional); }

.exp-main-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.exp-title {
  font-size: 13px;
  font-weight: 500;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.exp-priority {
  font-size: 11px;
  font-weight: 600;
}

.exp-meta-row {
  display: flex;
  gap: 8px;
  font-size: 11px;
  color: var(--color-text-secondary, #64748b);
  flex-wrap: wrap;
}

.exp-source {
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 500;
}

.exp-source.system { background: var(--domain-clues-soft); color: var(--domain-clues); }
.exp-source.playbook { background: var(--domain-docs-soft); color: var(--domain-docs); }

.exp-link-btn {
  border: 0;
  background: none;
  color: var(--color-primary-functional, #0a66ff);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  padding: 0;
}

.exp-link-btn:hover {
  text-decoration: underline;
}
.exp-source.manual { background: var(--color-risk-resolved-soft); color: var(--color-risk-resolved); }
.exp-source.retrospective { background: var(--color-risk-medium-soft); color: var(--color-risk-medium); }

.exp-desc {
  margin: 0;
  font-size: 12px;
  color: var(--color-text-secondary, #94a3b8);
  line-height: 1.35;
}

.exp-adopt-btn {
  margin-left: auto;
  border: 1px solid var(--btn-primary-bg);
  background: var(--btn-primary-bg);
  color: var(--btn-primary-fg);
  font-size: 11px;
  padding: 4px 12px;
  border-radius: 4px;
  cursor: pointer;
}

.exp-adopt-btn:hover { background: var(--btn-primary-bg-hover); border-color: var(--btn-primary-bg-hover); }
.exp-adopt-btn:disabled { cursor: not-allowed; opacity: 0.6; }
.exp-adopt-btn.adopting { background: #94a3b8; border-color: #94a3b8; }
.exp-adopt-btn.adopted { background: var(--color-risk-resolved); border-color: var(--color-risk-resolved); }

.btn-expand {
  margin-top: 2px;
  border: 1px dashed var(--color-border, #cbd5e1);
  background: transparent;
  color: var(--color-text-secondary, #475569);
  border-radius: 6px;
  padding: 4px 8px;
  font-size: 12px;
  cursor: pointer;
}

.btn-expand:hover {
  border-color: var(--color-primary-functional);
  color: var(--color-primary-functional);
}

.sg-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--color-border, #f1f5f9);
}

.btn-add-exp {
  border: 1px dashed var(--color-border, #cbd5e1);
  background: transparent;
  color: var(--color-text-secondary, #64748b);
  font-size: 12px;
  padding: 6px 14px;
  border-radius: 6px;
  cursor: pointer;
}

.btn-add-exp:hover { border-color: var(--color-primary-functional); color: var(--color-primary-functional); }

.btn-advance {
  border: none;
  background: #b8c9df;
  color: #fff;
  font-size: 13px;
  padding: 8px 20px;
  border-radius: 6px;
  cursor: not-allowed;
  font-weight: 600;
}

.btn-advance.enabled {
  background: var(--btn-primary-bg);
  cursor: pointer;
}

.btn-advance.enabled:hover { background: var(--btn-primary-bg-hover); }

.add-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.add-form {
  background: var(--color-surface, #fff);
  border-radius: 12px;
  padding: 20px;
  width: 400px;
  max-width: 90vw;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.add-form h4 { margin: 0; font-size: 16px; }

.add-form label {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  color: var(--color-text-secondary, #64748b);
}

.add-form input,
.add-form textarea,
.add-form select {
  border: 1px solid var(--color-border, #e2e8f0);
  border-radius: 6px;
  padding: 8px 10px;
  font-size: 13px;
}

.add-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.add-actions button {
  padding: 6px 16px;
  border-radius: 6px;
  border: 1px solid var(--color-border, #e2e8f0);
  background: var(--color-surface, #fff);
  font-size: 13px;
  cursor: pointer;
}

.btn-submit {
  background: var(--btn-primary-bg) !important;
  color: #fff !important;
  border-color: var(--btn-primary-bg) !important;
}

.btn-submit:disabled { opacity: 0.5; cursor: not-allowed; }

@media (max-width: 1100px) {
  .sg-layout {
    grid-template-columns: 1fr;
  }
}

/* P1-C: Collab gate styles */
.collab-gate-box {
  background: var(--color-surface-alt, #f8fafc);
  border: 1px solid var(--color-border, #e2e8f0);
  border-radius: 8px;
  padding: 10px 12px;
  margin-top: 6px;
}
.collab-gate-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary, #64748b);
  margin: 0 0 6px;
}
.collab-gate-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 0;
  font-size: 13px;
  border-bottom: 1px solid var(--color-border-light, #f1f5f9);
}
.collab-gate-item:last-child { border-bottom: none; }
.collab-gate-item.passed .collab-gate-icon { color: var(--color-success, #22c55e); }
.collab-gate-item:not(.passed).hard .collab-gate-icon { color: var(--color-error, #ef4444); }
.collab-gate-item:not(.passed):not(.hard) .collab-gate-icon { color: var(--color-warning, #f59e0b); }
.collab-gate-cat {
  font-weight: 500;
  min-width: 56px;
}
.collab-gate-count {
  font-variant-numeric: tabular-nums;
  color: var(--color-text-secondary, #64748b);
}
.collab-gate-desc {
  flex: 1;
  color: var(--color-text-secondary, #64748b);
}
.collab-gate-level {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  font-weight: 500;
}
.collab-gate-level.hard { background: #fef2f2; color: #dc2626; }
.collab-gate-level.soft { background: #fffbeb; color: #d97706; }

/* Clickable task items & gate items */
.task-item.clickable { cursor: pointer; position: relative; }
.task-item.clickable:hover { border-color: var(--color-primary-functional, #0a66ff); box-shadow: 0 0 0 1px var(--color-primary-functional, #0a66ff); }
.collab-gate-item.clickable { cursor: pointer; }
.collab-gate-item.clickable:hover { background: rgba(10, 102, 255, 0.04); }

/* Task popover */
.task-popover {
  position: absolute;
  top: calc(100% + 4px);
  right: 0;
  z-index: 100;
  background: var(--color-surface, #fff);
  border: 1px solid var(--color-border, #e2e8f0);
  border-radius: 10px;
  padding: 12px;
  width: 280px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.popover-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.popover-label {
  font-size: 11px;
  color: var(--color-text-secondary, #64748b);
  font-weight: 500;
}
.popover-select {
  border: 1px solid var(--color-border, #e2e8f0);
  border-radius: 6px;
  padding: 6px 8px;
  font-size: 13px;
  background: var(--color-surface, #fff);
}
.popover-textarea {
  border: 1px solid var(--color-border, #e2e8f0);
  border-radius: 6px;
  padding: 6px 8px;
  font-size: 13px;
  resize: vertical;
}
.popover-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}
.popover-btn {
  padding: 4px 14px;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  border: 1px solid var(--color-border, #e2e8f0);
  background: var(--color-surface, #fff);
}
.popover-btn.save {
  background: var(--btn-primary-bg, #0a66ff);
  color: #fff;
  border-color: var(--btn-primary-bg, #0a66ff);
}
.popover-btn.save:disabled { opacity: 0.5; cursor: not-allowed; }
.popover-btn.save:not(:disabled):hover { background: var(--btn-primary-bg-hover, #0052cc); }
.popover-btn.cancel:hover { border-color: var(--color-text-secondary); }
.popover-btn.goto {
  background: var(--color-surface, #fff);
  color: var(--btn-primary-bg, #0a66ff);
  border-color: var(--btn-primary-bg, #0a66ff);
  font-weight: 600;
}
.popover-btn.goto:hover { background: rgba(10, 102, 255, 0.06); }

/* Gate confirm dialog */
.gate-confirm-dialog {
  background: var(--color-surface, #fff);
  border-radius: 12px;
  padding: 20px;
  width: 400px;
  max-width: 90vw;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.gate-confirm-dialog h4 { margin: 0; font-size: 16px; }
.gate-confirm-body { margin: 0; font-size: 13px; color: var(--color-text, #1e293b); line-height: 1.5; }
.gate-confirm-hint { margin: 0; font-size: 13px; color: var(--color-text-secondary, #64748b); }
</style>
