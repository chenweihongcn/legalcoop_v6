<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import { materialApi } from '../api/material'
import type { MaterialReadiness } from '../api/material'

const props = defineProps<{ caseId: string }>()

const loading = ref(false)
const data = ref<MaterialReadiness | null>(null)

const stageMap: Record<string, string> = {
  PRE_PROCEDURE_NOT_STARTED: '前置程序启动前',
  PRE_PROCEDURE_ONGOING: '前置程序进行中',
  PRE_EXECUTION: '执前准备',
  EXECUTION_APPLICATION: '执行立案中',
  FIRST_ENFORCEMENT: '首次执行中',
  POST_TERMINATION_THIS_TIME_MANAGING: '终本续管中',
  RESTORED_ENFORCEMENT: '恢复执行中',
  POST_TERMINATED_EXECUTION: '执行终结',
}

const progressColor = computed(() => {
  const s = data.value?.readinessScore || 0
  if (s >= 80) return '#16a34a'
  if (s >= 50) return '#f59e0b'
  return '#dc2626'
})

async function loadData() {
  loading.value = true
  try {
    data.value = await materialApi.getReadiness(props.caseId)
  } catch (e) {
    console.error('load material readiness error', e)
  } finally {
    loading.value = false
  }
}

onMounted(loadData)
</script>

<template>
  <div class="material-checklist">
    <div v-if="loading" class="loading-state">加载中…</div>
    <template v-else-if="data">
      <!-- Stage + Score -->
      <div class="score-section">
        <div class="stage-badge">{{ stageMap[data.stage] || data.stage }}</div>
        <div class="score-ring">
          <svg viewBox="0 0 36 36" class="ring-svg">
            <path class="ring-bg" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
            <path class="ring-fg" :stroke="progressColor" :stroke-dasharray="`${data.readinessScore}, 100`" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
          </svg>
          <span class="ring-text">{{ data.readinessScore }}%</span>
        </div>
        <div class="score-detail">{{ data.readyCount }}/{{ data.totalRequired }} 项已备齐</div>
      </div>

      <!-- Current stage checklist -->
      <div class="checklist-section">
        <h4>当前阶段材料清单</h4>
        <ul class="checklist">
          <li v-for="item in data.checklist" :key="item.code" :class="{ present: item.present }">
            <span class="check-icon">{{ item.present ? '✅' : '❌' }}</span>
            <span class="check-label">{{ item.label }}</span>
            <span class="check-type">{{ item.type === 'document' ? '文书' : '证据' }}</span>
          </li>
        </ul>
      </div>

      <!-- Next stage preview -->
      <div v-if="data.nextStage && data.nextStageChecklist.length" class="next-stage-section">
        <h4>
          下一阶段预览 — {{ stageMap[data.nextStage] || data.nextStage }}
          <span class="preview-hint">提前准备可加速推进</span>
        </h4>
        <ul class="checklist preview">
          <li v-for="item in data.nextStageChecklist" :key="item.code" :class="{ present: item.present }">
            <span class="check-icon">{{ item.present ? '✅' : '⬜' }}</span>
            <span class="check-label">{{ item.label }}</span>
            <span class="check-type">{{ item.type === 'document' ? '文书' : '证据' }}</span>
          </li>
        </ul>
      </div>
    </template>
    <div v-else class="empty-state">无法获取材料清单</div>
  </div>
</template>

<style scoped>
.material-checklist { font-size: 13px; }

/* Score section */
.score-section { display: flex; align-items: center; gap: 16px; margin-bottom: 18px; padding: 14px; border: 1px solid var(--color-border, #e2e8f0); border-radius: 12px; background: var(--color-surface, #fff); }
.stage-badge { background: rgba(88,86,214,.1); color: #5856d6; font-size: 13px; padding: 4px 14px; border-radius: 999px; font-weight: 600; }
.score-ring { position: relative; width: 56px; height: 56px; }
.ring-svg { width: 56px; height: 56px; transform: rotate(-90deg); }
.ring-bg { fill: none; stroke: #e2e8f0; stroke-width: 3; }
.ring-fg { fill: none; stroke-width: 3; stroke-linecap: round; transition: stroke-dasharray .4s ease; }
.ring-text { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; }
.score-detail { font-size: 13px; color: var(--color-text-secondary, #64748b); }

/* Checklist */
.checklist-section, .next-stage-section { margin-bottom: 16px; }
.checklist-section h4, .next-stage-section h4 { margin: 0 0 10px; font-size: 14px; display: flex; align-items: center; gap: 8px; }
.preview-hint { font-size: 11px; color: var(--color-text-secondary, #94a3b8); font-weight: 400; }
.checklist { list-style: none; padding: 0; margin: 0; }
.checklist li { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-bottom: 1px solid var(--color-border, #e2e8f0); }
.checklist li:last-child { border-bottom: none; }
.checklist li.present { background: rgba(22,163,74,.04); }
.check-icon { font-size: 14px; flex-shrink: 0; }
.check-label { flex: 1; }
.check-type { font-size: 11px; color: var(--color-text-secondary, #94a3b8); background: rgba(0,0,0,.04); padding: 1px 6px; border-radius: 4px; }

/* Preview style */
.checklist.preview li { opacity: .8; }
.checklist.preview li.present { opacity: 1; background: rgba(22,163,74,.06); }

.loading-state, .empty-state { text-align: center; padding: 32px 0; color: var(--color-text-secondary, #94a3b8); }
</style>
