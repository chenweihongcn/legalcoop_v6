<script setup lang="ts">
import { computed } from 'vue'

export interface WorkbenchInfoMatrixCell {
  label: string
  value: string
  span?: number
  tone?: 'default' | 'primary' | 'danger' | 'success'
}

interface NormalizedWorkbenchInfoMatrixCell extends WorkbenchInfoMatrixCell {
  span: number
}

interface WorkbenchInfoMatrixRow {
  columns: number
  cells: NormalizedWorkbenchInfoMatrixCell[]
}

const props = withDefaults(defineProps<{
  rows: WorkbenchInfoMatrixCell[][]
}>(), {})

function normalizeSpan(span?: number): number {
  const normalized = Number(span ?? 1)
  if (!Number.isFinite(normalized) || normalized < 1) return 1
  return Math.max(1, Math.min(4, Math.round(normalized)))
}

function isBlankValue(value: string): boolean {
  return !String(value || '').trim()
}

const normalizedRows = computed<WorkbenchInfoMatrixRow[]>(() => props.rows.map((row) => {
  const cells = row.map((cell) => {
    const span = normalizeSpan(cell.span)
    return {
      ...cell,
      span: span > 1 && isBlankValue(cell.value) ? 1 : span,
    }
  })
  return {
    cells,
    columns: Math.max(1, cells.reduce((sum, cell) => sum + cell.span, 0)),
  }
}))
</script>

<template>
  <div class="wb-matrix-wrap">
    <div
      v-for="(row, rowIndex) in normalizedRows"
      :key="rowIndex"
      class="wb-matrix-row"
      :style="{ gridTemplateColumns: `repeat(${row.columns}, minmax(0, 1fr))` }"
    >
      <div
        v-for="(cell, cellIndex) in row.cells"
        :key="`${rowIndex}-${cellIndex}`"
        class="wb-matrix-group"
        :style="{ gridColumn: `span ${cell.span}` }"
      >
        <div class="wb-matrix-label">{{ cell.label }}</div>
        <div class="wb-matrix-value" :class="cell.tone ? `wb-matrix-value--${cell.tone}` : ''">{{ cell.value }}</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.wb-matrix-wrap {
  border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 8px;
  overflow: hidden;
  background: var(--wb-content-surface, #ffffff);
  min-width: 0;
}

.wb-matrix-row {
  display: grid;
  min-width: 0;
}

.wb-matrix-row + .wb-matrix-row {
  border-top: 1px solid var(--wb-border, #e4e7ec);
}

.wb-matrix-group {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(88px, 96px) minmax(0, 1fr);
  background: var(--wb-content-surface, #ffffff);
}

.wb-matrix-group + .wb-matrix-group {
  border-left: 1px solid var(--wb-border, #e4e7ec);
}

.wb-matrix-label,
.wb-matrix-value {
  min-width: 0;
  padding: 10px 12px;
  font-size: 13px;
  line-height: 1.5;
}

.wb-matrix-label {
  background: var(--wb-head-bg, #f2f4f7);
  color: var(--wb-text-body, #344054);
  font-weight: 600;
  border-right: 1px solid var(--wb-border, #e4e7ec);
}

.wb-matrix-value {
  color: var(--wb-text-body, #344054);
  word-break: break-word;
}

.wb-matrix-value:empty::after {
  content: '\00a0';
}

.wb-matrix-value--primary {
  color: var(--wb-primary, #0f4c81);
  font-weight: 700;
}

.wb-matrix-value--danger {
  color: var(--wb-danger, #de350b);
  font-weight: 700;
}

.wb-matrix-value--success {
  color: var(--wb-success, #00875a);
  font-weight: 700;
}

@media (max-width: 900px) {
  .wb-matrix-row {
    display: block;
  }

  .wb-matrix-group {
    display: block;
  }

  .wb-matrix-group + .wb-matrix-group {
    border-left: none;
    border-top: 1px solid var(--wb-border, #e4e7ec);
  }

  .wb-matrix-label {
    border-right: none;
    border-bottom: 1px solid var(--wb-border, #e4e7ec);
  }
}
</style>