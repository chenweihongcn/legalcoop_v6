<script setup lang="ts">
import { onMounted, ref, computed } from 'vue'
import apiClient from '../api/client'

interface EvidenceItem {
  evidenceId: string; title: string; evidenceType: string; status: string
  summary: string | null; fileName: string | null; evidenceNo: string | null
  createdAt: string; verifiedBy: string | null; verifiedAt: string | null
}
interface EvidenceGroup { category: string; label: string; items: EvidenceItem[] }
interface StatusSummary { COLLECTED: number; VERIFIED: number; SUBMITTED: number; ADMITTED: number; EXCLUDED: number }
interface EvidenceOrgData {
  caseId: string; caseTitle: string; stage: string; filingCourt: string | null; causeOfAction: string | null
  groups: EvidenceGroup[]; totalCount: number; statusSummary: StatusSummary
  verifiedPercent: number; submittedCount: number; courtReadiness: string
}

const props = defineProps<{ caseId: string }>()
const loading = ref(false)
const data = ref<EvidenceOrgData | null>(null)
const expandedCats = ref<Set<string>>(new Set())

const statusLabels: Record<string, string> = { COLLECTED: '已收集', VERIFIED: '已核验', SUBMITTED: '已提交', ADMITTED: '已采纳', EXCLUDED: '已排除' }
const statusColors: Record<string, string> = { COLLECTED: '#94a3b8', VERIFIED: '#3b82f6', SUBMITTED: '#f59e0b', ADMITTED: '#16a34a', EXCLUDED: '#dc2626' }

function toggleCat(cat: string) {
  if (expandedCats.value.has(cat)) expandedCats.value.delete(cat)
  else expandedCats.value.add(cat)
}

const readinessLabel = computed(() => {
  if (!data.value) return '—'
  return data.value.courtReadiness === 'READY' ? '✅ 可提交法庭' : '⏳ 准备中'
})

async function loadData() {
  loading.value = true
  try {
    const r = await apiClient.get(`/api/tenant/cases/${props.caseId}/evidence-org`)
    data.value = r.data.data
    // auto-expand first group
    const firstGroup = data.value?.groups[0]
    if (firstGroup) expandedCats.value.add(firstGroup.category)
  } catch (e) { console.error(e) } finally { loading.value = false }
}

function fmtDate(s: string | null) { return s ? new Date(s).toLocaleDateString('zh-CN') : '-' }

onMounted(loadData)
</script>

<template>
  <div class="ev-org">
    <div v-if="loading" class="loading-state">加载中…</div>
    <template v-else-if="data">
      <!-- Header stats -->
      <div class="org-header">
        <div class="stat-bar">
          <div class="stat-item">
            <b>{{ data.totalCount }}</b><span>份证据</span>
          </div>
          <div class="stat-item">
            <b class="blue">{{ data.verifiedPercent }}%</b><span>核验率</span>
          </div>
          <div class="stat-item">
            <b class="green">{{ data.submittedCount }}</b><span>已提交法庭</span>
          </div>
          <div class="stat-item">
            <span class="readiness-badge" :class="data.courtReadiness.toLowerCase()">{{ readinessLabel }}</span>
          </div>
        </div>
        <!-- Status breakdown mini bar -->
        <div class="status-breakdown" v-if="data.totalCount > 0">
          <div v-for="(count, st) in data.statusSummary" :key="st" class="sbar-seg"
            :style="{ width: (count / data.totalCount * 100) + '%', background: statusColors[st] || '#e2e8f0' }"
            :title="`${statusLabels[st] || st}: ${count}`" />
        </div>
        <div class="status-legend">
          <span v-for="(count, st) in data.statusSummary" :key="st" class="legend-item">
            <i :style="{ background: statusColors[st] }" /><span>{{ statusLabels[st] }} {{ count }}</span>
          </span>
        </div>
      </div>

      <!-- Category groups -->
      <div class="groups">
        <div v-for="g in data.groups" :key="g.category" class="group-card">
          <button class="group-header" @click="toggleCat(g.category)">
            <span class="group-toggle">{{ expandedCats.has(g.category) ? '▾' : '▸' }}</span>
            <span class="group-label">{{ g.label }}</span>
            <span class="group-count">{{ g.items.length }} 项</span>
          </button>
          <div v-if="expandedCats.has(g.category)" class="group-body">
            <table class="ev-table">
              <thead><tr><th>编号</th><th>名称</th><th>状态</th><th>核验</th><th>日期</th></tr></thead>
              <tbody>
                <tr v-for="e in g.items" :key="e.evidenceId">
                  <td class="ev-no">{{ e.evidenceNo || '-' }}</td>
                  <td>
                    <div class="ev-title">{{ e.title }}</div>
                    <div v-if="e.summary" class="ev-summary">{{ e.summary }}</div>
                  </td>
                  <td>
                    <span class="status-dot" :style="{ background: statusColors[e.status] || '#94a3b8' }" />
                    {{ statusLabels[e.status] || e.status }}
                  </td>
                  <td>
                    <span v-if="e.verifiedBy" class="verified-mark">✓ {{ fmtDate(e.verifiedAt) }}</span>
                    <span v-else class="unverified">未核验</span>
                  </td>
                  <td>{{ fmtDate(e.createdAt) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div v-if="!data.groups.length" class="empty-state">暂无证据记录，请在「证据管理」Tab 中添加</div>
    </template>
    <div v-else class="empty-state">无法加载证据组织数据</div>
  </div>
</template>

<style scoped>
.ev-org { font-size: 13px; }
.loading-state, .empty-state { text-align: center; padding: 32px 0; color: var(--color-text-secondary, #94a3b8); }

/* Header */
.org-header { margin-bottom: 16px; padding: 14px; border: 1px solid var(--color-border, #e2e8f0); border-radius: 12px; background: var(--color-surface, #fff); }
.stat-bar { display: flex; gap: 20px; align-items: center; margin-bottom: 10px; }
.stat-item { display: flex; align-items: baseline; gap: 4px; }
.stat-item b { font-size: 20px; }
.stat-item b.blue { color: #3b82f6; }
.stat-item b.green { color: #16a34a; }
.stat-item span { font-size: 12px; color: var(--color-text-secondary, #64748b); }
.readiness-badge { font-size: 12px; padding: 3px 10px; border-radius: 999px; font-weight: 600; }
.readiness-badge.ready { background: rgba(22,163,74,.1); color: #16a34a; }
.readiness-badge.preparing { background: rgba(245,158,11,.1); color: #b45309; }

/* Status breakdown bar */
.status-breakdown { display: flex; height: 6px; border-radius: 3px; overflow: hidden; margin-bottom: 6px; }
.sbar-seg { min-width: 2px; transition: width .3s; }

.status-legend { display: flex; gap: 12px; flex-wrap: wrap; }
.legend-item { display: flex; align-items: center; gap: 4px; font-size: 11px; color: var(--color-text-secondary, #64748b); }
.legend-item i { display: inline-block; width: 8px; height: 8px; border-radius: 2px; }

/* Groups */
.groups { display: flex; flex-direction: column; gap: 8px; }
.group-card { border: 1px solid var(--color-border, #e2e8f0); border-radius: 10px; overflow: hidden; }
.group-header { display: flex; align-items: center; gap: 8px; width: 100%; border: none; background: rgba(0,0,0,.02); padding: 10px 14px; cursor: pointer; font-size: 13px; text-align: left; }
.group-header:hover { background: rgba(0,0,0,.04); }
.group-toggle { font-size: 12px; color: var(--color-text-secondary, #94a3b8); width: 12px; }
.group-label { font-weight: 600; flex: 1; }
.group-count { font-size: 11px; color: var(--color-text-secondary, #94a3b8); background: rgba(0,0,0,.05); padding: 1px 8px; border-radius: 999px; }

.group-body { padding: 0 8px 8px; }

/* Table */
.ev-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.ev-table th { text-align: left; padding: 6px 8px; font-weight: 600; color: var(--color-text-secondary, #64748b); border-bottom: 1px solid var(--color-border, #e2e8f0); }
.ev-table td { padding: 6px 8px; border-bottom: 1px solid var(--color-border, #e2e8f0); vertical-align: top; }
.ev-table tr:last-child td { border-bottom: none; }
.ev-no { color: var(--color-text-secondary, #94a3b8); font-family: monospace; font-size: 11px; }
.ev-title { font-weight: 500; }
.ev-summary { font-size: 11px; color: var(--color-text-secondary, #94a3b8); margin-top: 2px; max-width: 280px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.status-dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-right: 4px; vertical-align: middle; }
.verified-mark { color: #16a34a; font-size: 11px; }
.unverified { color: var(--color-text-secondary, #94a3b8); font-size: 11px; }
</style>
