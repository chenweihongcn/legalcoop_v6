<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import apiClient from '../api/client'
import type { ArchiveSnapshot } from '../api/archive'

const router = useRouter()
const snapshots = ref<(ArchiveSnapshot & { caseName?: string })[]>([])
const loading = ref(false)
const error = ref('')
const filterType = ref<string>('')
const filterStatus = ref<string>('')
const searchQuery = ref('')

async function fetchAll() {
  loading.value = true; error.value = ''
  try {
    const res = await apiClient.get('/api/tenant/archive-snapshots', {
      params: {
        type: filterType.value || undefined,
        status: filterStatus.value || undefined,
        q: searchQuery.value || undefined,
      },
    })
    snapshots.value = res.data.data?.items || res.data.data || []
  } catch (e: unknown) { error.value = e instanceof Error ? e.message : '加载失败' }
  finally { loading.value = false }
}

function goToCase(caseId: string) {
  router.push({ name: 'case-detail-tabs', params: { caseId }, query: { tab: 'archive', workspace: 'archive', from: 'archive-list' } })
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

const typeLabel: Record<string, string> = { STAGE: '阶段', FINAL: '终局' }
const statusLabel: Record<string, string> = { COMPLETED: '已完成', SEALED: '已封存', PENDING: '准备中', FAILED: '失败' }

onMounted(fetchAll)
</script>

<template>
  <div class="archive-list-page">
    <div class="page-header">
      <h2>📁 文档归档库</h2>
      <span class="total-badge">共 {{ snapshots.length }} 份归档</span>
    </div>

    <!-- Filters -->
    <div class="filters">
      <input v-model="searchQuery" placeholder="搜索归档名称..." class="search-input" @input="fetchAll" />
      <select v-model="filterType" @change="fetchAll">
        <option value="">全部类型</option>
        <option value="STAGE">阶段归档</option>
        <option value="FINAL">终局归档</option>
      </select>
      <select v-model="filterStatus" @change="fetchAll">
        <option value="">全部状态</option>
        <option value="COMPLETED">已完成</option>
        <option value="SEALED">已封存</option>
      </select>
    </div>

    <div v-if="error" class="error-banner">{{ error }}</div>
    <div v-if="loading" class="loading-state">加载中...</div>

    <div v-else-if="snapshots.length === 0" class="empty-state">
      <span class="empty-icon">📦</span>
      <p>暂无归档记录</p>
    </div>

    <div v-else class="archive-table">
      <div class="table-header">
        <span class="th-name">归档名称</span>
        <span class="th-type">类型</span>
        <span class="th-docs">文档数</span>
        <span class="th-size">大小</span>
        <span class="th-score">完整度</span>
        <span class="th-status">状态</span>
        <span class="th-date">创建时间</span>
      </div>
      <div v-for="snap in snapshots" :key="snap.id" class="table-row" @click="goToCase(snap.caseId)">
        <span class="td-name">
          <span class="snap-id">{{ snap.id }}</span>
          {{ snap.archiveName }}
        </span>
        <span class="td-type">
          <span class="type-badge" :class="snap.archiveType.toLowerCase()">{{ typeLabel[snap.archiveType] || snap.archiveType }}</span>
        </span>
        <span class="td-docs">{{ snap.completeness.included }}</span>
        <span class="td-size">{{ formatSize(snap.totalSizeBytes) }}</span>
        <span class="td-score" :class="snap.completeness.score >= 80 ? 'high' : snap.completeness.score >= 50 ? 'mid' : 'low'">
          {{ snap.completeness.score }}%
        </span>
        <span class="td-status">
          {{ snap.sealed ? '🔒 封存' : statusLabel[snap.status] || snap.status }}
        </span>
        <span class="td-date">{{ formatDate(snap.createdAt) }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.archive-list-page { padding: 0; }
.page-header { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.page-header h2 { font-size: 20px; font-weight: 800; margin: 0; }
.total-badge { font-size: 12px; color: var(--color-text-secondary, #aaa); background: rgba(255,255,255,0.05); padding: 2px 10px; border-radius: 10px; }

.filters { display: flex; gap: 8px; margin-bottom: 16px; }
.search-input { flex: 1; max-width: 300px; padding: 8px 12px; border: 1px solid var(--color-border, #333); border-radius: 6px; background: var(--color-bg, #121212); color: var(--color-text, #fff); font-size: 13px; }
.filters select { padding: 8px 10px; border: 1px solid var(--color-border, #333); border-radius: 6px; background: var(--color-bg, #121212); color: var(--color-text, #fff); font-size: 12px; }

.error-banner { background: rgba(255,59,48,0.1); color: #ff3b30; padding: 8px 12px; border-radius: 8px; font-size: 12px; margin-bottom: 12px; }
.loading-state { text-align: center; padding: 40px; color: var(--color-text-secondary, #aaa); }
.empty-state { text-align: center; padding: 60px; }
.empty-icon { font-size: 48px; }
.empty-state p { font-size: 14px; color: var(--color-text-secondary, #aaa); margin-top: 8px; }

.archive-table { border: 1px solid var(--color-border, #333); border-radius: 10px; overflow: hidden; }
.table-header { display: grid; grid-template-columns: 2fr 80px 70px 80px 70px 90px 140px; gap: 8px; padding: 10px 16px; background: rgba(255,255,255,0.03); font-size: 11px; font-weight: 700; color: var(--color-text-secondary, #aaa); text-transform: uppercase; letter-spacing: 0.5px; }
.table-row { display: grid; grid-template-columns: 2fr 80px 70px 80px 70px 90px 140px; gap: 8px; padding: 10px 16px; border-top: 1px solid var(--color-border, #222); font-size: 13px; cursor: pointer; align-items: center; }
.table-row:hover { background: rgba(255,255,255,0.02); }

.td-name { font-weight: 500; }
.snap-id { font-size: 9px; color: var(--color-text-secondary, #666); font-family: 'SF Mono', monospace; display: block; }
.type-badge { font-size: 10px; padding: 2px 6px; border-radius: 4px; font-weight: 600; }
.type-badge.final { background: rgba(0,122,255,0.12); color: #007aff; }
.type-badge.stage { background: rgba(255,149,0,0.12); color: #ff9500; }
.td-docs, .td-size { font-family: 'SF Mono', monospace; font-size: 12px; }
.td-score { font-weight: 700; font-family: 'SF Mono', monospace; }
.td-score.high { color: #34c759; }
.td-score.mid { color: #ff9500; }
.td-score.low { color: #ff3b30; }
.td-status { font-size: 12px; }
.td-date { font-size: 11px; color: var(--color-text-secondary, #aaa); }
</style>
