<script setup lang="ts">
import { ref, onMounted, watch } from 'vue'
import { caseApi, type CaseFieldChangeLogItem } from '../api/cases'

const props = defineProps<{ caseId: string }>()

const items = ref<CaseFieldChangeLogItem[]>([])
const loading = ref(false)
const error = ref('')

async function fetchLogs() {
  loading.value = true
  error.value = ''
  try {
    const response = await caseApi.listChangeLog(props.caseId)
    items.value = response.items
  } catch (e: unknown) {
    error.value = (e as any)?.response?.data?.message || '加载变更记录失败'
    items.value = []
  } finally {
    loading.value = false
  }
}

onMounted(fetchLogs)
watch(() => props.caseId, fetchLogs)

function formatTime(iso: string) {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
</script>

<template>
  <div class="changelog-tab">
    <div class="changelog-header">
      <h3 class="changelog-title">字段变更记录</h3>
      <button class="changelog-refresh" @click="fetchLogs" :disabled="loading">
        {{ loading ? '加载中…' : '刷新' }}
      </button>
    </div>

    <div v-if="error" class="changelog-error">{{ error }}</div>

    <div v-if="!loading && items.length === 0 && !error" class="changelog-empty">
      暂无变更记录
    </div>

    <div v-if="items.length > 0" class="changelog-timeline">
      <div
        v-for="(item, idx) in items"
        :key="idx"
        class="changelog-entry"
      >
        <div class="timeline-dot" />
        <div class="timeline-content">
          <div class="timeline-meta">
            <span class="timeline-time">{{ formatTime(item.changedAt) }}</span>
            <span class="timeline-user" v-if="item.changedBy">{{ item.changedBy }}</span>
          </div>
          <div class="timeline-field">
            <span class="field-label">{{ item.fieldLabel || item.fieldName }}</span>
          </div>
          <div class="timeline-diff">
            <span class="diff-old" v-if="item.oldValue">{{ item.oldValue }}</span>
            <span class="diff-arrow" v-if="item.oldValue && item.newValue">→</span>
            <span class="diff-new">{{ item.newValue || '（清空）' }}</span>
          </div>
          <div class="timeline-reason" v-if="item.changeReason">
            原因：{{ item.changeReason }}
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.changelog-tab {
  padding: 20px 24px;
  max-width: 800px;
}

.changelog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
}

.changelog-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--on-surface, #1a1a2e);
  margin: 0;
}

.changelog-refresh {
  padding: 6px 14px;
  font-size: 13px;
  border: 1px solid var(--border-default, #ddd);
  border-radius: 4px;
  background: #fff;
  cursor: pointer;
  color: var(--on-surface-variant, #666);
}

.changelog-refresh:hover:not(:disabled) {
  border-color: var(--color-primary, #0a66ff);
  color: var(--color-primary, #0a66ff);
}

.changelog-error {
  padding: 10px 14px;
  background: #fff0f0;
  border: 1px solid #fcc;
  border-radius: 4px;
  color: #c00;
  font-size: 13px;
  margin-bottom: 16px;
}

.changelog-empty {
  text-align: center;
  padding: 48px 0;
  color: var(--on-surface-variant, #999);
  font-size: 14px;
}

.changelog-timeline {
  position: relative;
  padding-left: 24px;
}

.changelog-timeline::before {
  content: '';
  position: absolute;
  left: 7px;
  top: 4px;
  bottom: 4px;
  width: 2px;
  background: var(--border-default, #e0e0e0);
}

.changelog-entry {
  position: relative;
  padding-bottom: 20px;
}

.changelog-entry:last-child {
  padding-bottom: 0;
}

.timeline-dot {
  position: absolute;
  left: -20px;
  top: 4px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--color-primary, #0a66ff);
  border: 2px solid #fff;
  box-shadow: 0 0 0 2px var(--color-primary, #0a66ff);
}

.timeline-content {
  background: var(--surface-container-lowest, #fff);
  border: 1px solid var(--border-default, #eee);
  border-radius: 6px;
  padding: 12px 16px;
}

.timeline-meta {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 6px;
}

.timeline-time {
  font-size: 12px;
  color: var(--on-surface-variant, #999);
}

.timeline-user {
  font-size: 12px;
  color: var(--color-primary, #0a66ff);
  font-weight: 500;
}

.timeline-field {
  margin-bottom: 4px;
}

.field-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--on-surface, #333);
}

.timeline-diff {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.diff-old {
  color: #c00;
  text-decoration: line-through;
  opacity: 0.7;
}

.diff-arrow {
  color: var(--on-surface-variant, #999);
}

.diff-new {
  color: #080;
  font-weight: 500;
}

.timeline-reason {
  margin-top: 6px;
  font-size: 12px;
  color: var(--on-surface-variant, #888);
  font-style: italic;
}
</style>
