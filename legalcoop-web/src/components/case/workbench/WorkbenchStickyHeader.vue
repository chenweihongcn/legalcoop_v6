<script setup lang="ts">
import { computed } from 'vue'
import WorkbenchStatusBadge from './WorkbenchStatusBadge.vue'
import type { WorkbenchBadgeTone } from './workbenchShared'

const props = withDefaults(defineProps<{
  kicker?: string
  title: string
  subtitle?: string
  metaItems?: string[]
  badges: Array<{ label: string; tone?: WorkbenchBadgeTone }>
  metrics?: Array<{ label: string; value: string; tone?: WorkbenchBadgeTone }>
}>(), {
  kicker: '',
  subtitle: '',
  metaItems: () => [],
  metrics: () => [],
})

const metaItems = computed(() => {
  if (props.metaItems.length > 0) {
    return props.metaItems.map((item) => String(item || '').trim()).filter(Boolean)
  }
  return String(props.subtitle || '')
    .split('·')
    .map((item) => item.trim())
    .filter(Boolean)
})
</script>

<template>
  <header class="wb-sticky-header wb-print-surface">
    <div class="wb-sticky-top">
      <div class="wb-sticky-main">
        <div class="wb-sticky-title-group">
          <div v-if="props.kicker" class="wb-sticky-kicker">{{ props.kicker }}</div>
          <h1 class="wb-sticky-title">{{ props.title }}</h1>
        </div>
      </div>
      <div class="wb-sticky-actions wb-no-print">
        <slot name="actions" />
      </div>
    </div>

    <div v-if="metaItems.length || props.badges.length || props.metrics.length" class="wb-sticky-info">
      <div v-if="metaItems.length" class="wb-sticky-meta">
        <template v-for="(item, index) in metaItems" :key="`${item}-${index}`">
          <span class="wb-sticky-meta-item">{{ item }}</span>
          <span v-if="index < metaItems.length - 1" class="wb-sticky-meta-sep">·</span>
        </template>
      </div>

      <div v-if="props.badges.length" class="wb-sticky-badges">
        <WorkbenchStatusBadge v-for="(badge, index) in props.badges" :key="`${badge.label}-${index}`" :label="badge.label" :tone="badge.tone || 'gray'" />
      </div>

      <div v-if="props.metrics.length" class="wb-sticky-metrics">
        <div v-for="(metric, index) in props.metrics" :key="`${metric.label}-${index}`" class="wb-sticky-metric" :class="metric.tone ? `wb-sticky-metric--${metric.tone}` : ''">
          <span class="wb-sticky-metric-label">{{ metric.label }}</span>
          <span class="wb-sticky-metric-value">{{ metric.value }}</span>
        </div>
      </div>
    </div>
  </header>
</template>

<style scoped>
.wb-sticky-header {
  position: static;
  z-index: 20;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--wb-border, #e4e7ec);
  background: rgba(255, 255, 255, 0.98);
  backdrop-filter: blur(10px);
  box-shadow: 0 8px 20px rgba(16, 24, 40, 0.04);
}

.wb-sticky-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.wb-sticky-main {
  min-width: 0;
  flex: 1;
}

.wb-sticky-kicker {
  font-size: 11px;
  font-weight: 700;
  color: var(--wb-primary, #0f4c81);
  letter-spacing: 0.04em;
}

.wb-sticky-title {
  margin: 0;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-size: 17px;
  line-height: 1.25;
  color: var(--wb-text-strong, #101828);
}

.wb-sticky-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
}

.wb-sticky-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
  color: var(--wb-text-muted, #667085);
  font-size: 12px;
  line-height: 1.5;
}

.wb-sticky-meta-item,
.wb-sticky-meta-sep {
  white-space: nowrap;
}

.wb-sticky-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.wb-sticky-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-left: auto;
}

.wb-sticky-metric {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 26px;
  padding: 3px 8px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  background: #f8fafc;
}

.wb-sticky-metric-label {
  font-size: 11px;
  color: var(--wb-text-muted, #667085);
  white-space: nowrap;
}

.wb-sticky-metric-value {
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  font-size: 12px;
  font-weight: 700;
  color: var(--wb-text-strong, #101828);
  white-space: nowrap;
}

.wb-sticky-metric--primary {
  background: rgba(15, 76, 129, 0.08);
  border-color: rgba(15, 76, 129, 0.12);
}

.wb-sticky-metric--success {
  background: rgba(0, 135, 90, 0.08);
  border-color: rgba(0, 135, 90, 0.12);
}

.wb-sticky-metric--warning {
  background: rgba(255, 140, 0, 0.1);
  border-color: rgba(255, 140, 0, 0.14);
}

.wb-sticky-metric--info {
  background: rgba(0, 101, 255, 0.08);
  border-color: rgba(0, 101, 255, 0.12);
}

.wb-sticky-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

@media (max-width: 1200px) {
  .wb-sticky-metrics {
    margin-left: 0;
  }
}

@media (max-width: 900px) {
  .wb-sticky-header {
    position: static;
  }

  .wb-sticky-top {
    flex-direction: column;
    align-items: flex-start;
  }

  .wb-sticky-actions {
    width: 100%;
  }

  .wb-sticky-metrics {
    margin-left: 0;
    width: 100%;
  }
}
</style>