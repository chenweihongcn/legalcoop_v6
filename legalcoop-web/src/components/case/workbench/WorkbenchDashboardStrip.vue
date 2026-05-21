<script setup lang="ts">
import { computed } from 'vue'
import type { PropType } from 'vue'
import WorkbenchProgressBar from './WorkbenchProgressBar.vue'
import WorkbenchStatusBadge from './WorkbenchStatusBadge.vue'
import type { WorkbenchBadgeTone } from './workbenchShared'

type DashboardMetric = {
  key: string
  label: string
  value: string
  note: string
  tone?: string | null
  clickable?: boolean
  active?: boolean
}

type DashboardProgress = {
  value: number
  stageLabel: string
  note: string
  milestones: string[]
}

const emit = defineEmits<{
  (e: 'metricClick', key: string): void
}>()

const props = defineProps({
  metrics: {
    type: Array as PropType<DashboardMetric[]>,
    required: true,
  },
  progress: {
    type: Object as PropType<DashboardProgress | null>,
    required: false,
    default: null,
  },
  progressTitle: {
    type: String,
    required: false,
    default: '',
  },
})

function normalizeMetricTone(raw?: string | null): WorkbenchBadgeTone | undefined {
  const tone = String(raw || '').trim()
  if (tone === 'primary' || tone === 'success' || tone === 'warning' || tone === 'danger' || tone === 'info' || tone === 'gray') {
    return tone
  }
  return undefined
}

function metricToneLabel(tone?: WorkbenchBadgeTone): string {
  if (tone === 'danger') return '预警'
  if (tone === 'success') return '已形成'
  if (tone === 'warning') return '待推进'
  return '关注'
}

const displayMetrics = computed(() => props.metrics.map((metric) => {
  const tone = normalizeMetricTone(metric.tone)
  return {
    ...metric,
    tone,
    toneLabel: metricToneLabel(tone),
  }
}))

const progressModel = computed(() => {
  if (!props.progress) return null
  return {
    title: props.progressTitle || '案件全流程进度',
    value: props.progress.value,
    label: props.progress.stageLabel,
    note: props.progress.note,
    milestones: props.progress.milestones,
  }
})

function handleMetricClick(key: string, clickable?: boolean) {
  if (!clickable) return
  emit('metricClick', key)
}
</script>

<template>
  <section class="wb-dashboard wb-print-surface">
    <div class="wb-dashboard-grid">
      <component
        :is="metric.clickable ? 'button' : 'article'"
        v-for="metric in displayMetrics"
        :key="metric.key"
        class="wb-dashboard-card"
        :class="[
          metric.clickable ? 'wb-dashboard-card--interactive' : '',
          metric.active ? 'wb-dashboard-card--active' : '',
        ]"
        :type="metric.clickable ? 'button' : undefined"
        @click="handleMetricClick(metric.key, metric.clickable)"
      >
        <div class="wb-dashboard-head">
          <p class="wb-dashboard-label">{{ metric.label }}</p>
          <WorkbenchStatusBadge v-if="metric.tone" :label="metric.toneLabel" :tone="metric.tone" />
        </div>
        <p class="wb-dashboard-value">{{ metric.value }}</p>
        <p class="wb-dashboard-note">{{ metric.note }}</p>
      </component>
    </div>

    <WorkbenchProgressBar
      v-if="progressModel"
      :title="progressModel.title"
      :value="progressModel.value"
      :label="progressModel.label"
      :note="progressModel.note"
      :milestones="progressModel.milestones"
    />
  </section>
</template>

<style scoped>
.wb-dashboard {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--wb-content-surface, #ffffff);
  border: 1px solid var(--wb-border, #e4e7ec);
  box-shadow: 0 8px 20px rgba(16, 24, 40, 0.03);
}

.wb-dashboard-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 10px;
}

.wb-dashboard-card {
  padding: 12px 12px 10px;
  border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 6px;
  background: var(--wb-content-surface, #ffffff);
  text-align: left;
}

.wb-dashboard-card--interactive {
  width: 100%;
  cursor: pointer;
  appearance: none;
  font: inherit;
  transition: background-color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}

.wb-dashboard-card--interactive:hover {
  background: var(--wb-row-hover, #f9fafb);
  border-color: rgba(15, 76, 129, 0.18);
}

.wb-dashboard-card--interactive:focus-visible {
  outline: 2px solid rgba(15, 76, 129, 0.18);
  outline-offset: 2px;
}

.wb-dashboard-card--active {
  background: rgba(15, 76, 129, 0.06);
  border-color: rgba(15, 76, 129, 0.34);
  box-shadow: inset 0 0 0 1px rgba(15, 76, 129, 0.12);
}

.wb-dashboard-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.wb-dashboard-label,
.wb-dashboard-value,
.wb-dashboard-note {
  margin: 0;
}

.wb-dashboard-label {
  margin: 0;
  font-size: 12px;
  color: var(--wb-text-muted, #667085);
}

.wb-dashboard-value {
  margin-top: 8px;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-size: 20px;
  line-height: 1.1;
  font-weight: 800;
  color: var(--wb-text-strong, #101828);
}

.wb-dashboard-note {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--wb-text-muted, #667085);
}

@media (max-width: 1400px) {
  .wb-dashboard-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .wb-dashboard-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .wb-dashboard-grid {
    grid-template-columns: 1fr;
  }
}
</style>