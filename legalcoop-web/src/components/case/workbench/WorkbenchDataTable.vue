<script setup lang="ts">
import WorkbenchEmptyState from './WorkbenchEmptyState.vue'

export interface WorkbenchTableColumn {
  key: string
  label: string
  width?: string
  align?: 'left' | 'center' | 'right'
  ellipsis?: boolean
}

const props = withDefaults(defineProps<{
  columns: WorkbenchTableColumn[]
  rows: Array<Record<string, any>>
  emptyText?: string
  emptyMode?: 'state' | 'blank'
}>(), {
  emptyText: '暂无数据',
  emptyMode: 'state',
})

function alignClass(align?: WorkbenchTableColumn['align']) {
  return align ? `wb-cell--${align}` : ''
}
</script>

<template>
  <div class="wb-table-wrap wb-print-surface">
    <table class="wb-table">
      <colgroup>
        <col v-for="column in props.columns" :key="column.key" :style="column.width ? { width: column.width } : undefined">
      </colgroup>
      <thead>
        <tr>
          <th v-for="column in props.columns" :key="column.key" :class="alignClass(column.align)">{{ column.label }}</th>
        </tr>
      </thead>
      <tbody v-if="props.rows.length > 0">
        <tr v-for="(row, rowIndex) in props.rows" :key="row.id || row.key || rowIndex">
          <td v-for="column in props.columns" :key="column.key" :class="[alignClass(column.align), column.ellipsis ? 'wb-cell--ellipsis' : '']">
            <slot :name="`cell-${column.key}`" :row="row" :value="row[column.key]">
              {{ row[column.key] ?? '' }}
            </slot>
          </td>
        </tr>
      </tbody>
      <tbody v-else-if="props.emptyMode === 'blank'">
        <tr>
          <td class="wb-empty wb-empty--blank" :colspan="props.columns.length">&#160;</td>
        </tr>
      </tbody>
      <tbody v-else>
        <tr>
          <td class="wb-empty" :colspan="props.columns.length">
            <WorkbenchEmptyState :title="props.emptyText" compact />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.wb-table-wrap {
  overflow: auto;
  border: 1px solid var(--wb-border, #e4e7ec);
  border-radius: 8px;
  background: var(--wb-content-surface, #ffffff);
}

.wb-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}

.wb-table th,
.wb-table td {
  padding: 9px 12px;
  border-bottom: 1px solid var(--wb-border, #e4e7ec);
  font-size: 13px;
  line-height: 1.5;
  color: var(--wb-text-body, #344054);
  vertical-align: top;
}

.wb-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--wb-head-bg, #f2f4f7);
  color: var(--wb-text-muted, #667085);
  font-size: 12px;
  font-weight: 600;
  text-align: left;
}

.wb-table tbody tr:hover td {
  background: var(--wb-row-hover, #f9fafb);
}

.wb-table tbody tr:last-child td {
  border-bottom: none;
}

.wb-cell--center {
  text-align: center;
}

.wb-cell--right {
  text-align: right;
}

.wb-cell--ellipsis {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wb-empty {
  padding: 0;
}

.wb-empty--blank {
  padding: 18px 12px;
  background: var(--wb-content-surface, #ffffff);
}
</style>