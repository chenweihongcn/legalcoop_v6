<script setup lang="ts">
/**
 * LprManageView — LPR利率参数维护
 * 计息引擎的时间序列参数维护页面
 * 按时间保留历史值，区分一年期/五年期
 */
import { ref, computed, onMounted } from 'vue'
import { fundApi, type RateIndexEntry } from '../api/funds'
import { LPR_INDEX_LABELS } from '../types/interest-calc'

const loading = ref(false)
const entries = ref<RateIndexEntry[]>([])
const activeIndex = ref<'LPR_1Y' | 'LPR_5Y'>('LPR_1Y')

function displayRate(rateValue?: number | null) {
  return typeof rateValue === 'number' ? `${(rateValue * 100).toFixed(2)}%` : '-'
}

const filtered = computed(() =>
  entries.value
    .filter(e => e.indexCode === activeIndex.value)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))
)

const latestRate = computed(() => (filtered.value.length > 0 ? filtered.value[0] : null))

const statCards = computed(() => [
  { label: '当前值', value: displayRate(latestRate.value?.rateValue), cls: 'primary' },
  { label: '最新生效日', value: latestRate.value?.effectiveDate || '-', cls: 'info' },
  { label: '历史记录数', value: String(filtered.value.length), cls: 'neutral' },
  { label: '维护口径', value: LPR_INDEX_LABELS[activeIndex.value], cls: 'neutral' },
])

onMounted(async () => {
  loading.value = true
  try {
    const [r1, r5] = await Promise.all([
      fundApi.listLprRates('LPR_1Y').catch(() => []),
      fundApi.listLprRates('LPR_5Y').catch(() => []),
    ])
    entries.value = [...r1, ...r5]
  } catch (e) {
    console.error('Load LPR error', e)
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="lpr-root">
    <header class="lpr-header">
      <div class="lpr-head-main">
        <p class="lpr-kicker">Rate Codex</p>
        <h1 class="lpr-title">LPR 利率参数台账</h1>
        <p class="lpr-subtitle">计息引擎的时间序列基础参数。采用追加式维护，保留全量历史，不允许覆盖既有生效记录。</p>
      </div>

      <div class="lpr-stats" v-if="!loading">
        <div v-for="(card, idx) in statCards" :key="idx" class="lpr-stat-card" :class="card.cls">
          <span class="stat-label">{{ card.label }}</span>
          <span class="stat-value">{{ card.value }}</span>
        </div>
      </div>
    </header>

    <div class="lpr-shell">
      <aside class="lpr-rail">
        <div class="rail-head">
          <span class="rail-title">口径目录</span>
          <span class="rail-subtitle">LPR</span>
        </div>

        <nav class="lpr-tabs">
          <button
            v-for="(label, code) in LPR_INDEX_LABELS" :key="code"
            class="lpr-tab" :class="{ active: activeIndex === code }"
            @click="activeIndex = code as 'LPR_1Y' | 'LPR_5Y'"
          >
            <span class="tab-code">{{ code === 'LPR_1Y' ? '01' : '02' }}</span>
            <span class="tab-copy">
              <span class="tab-label">{{ label }}</span>
              <span class="tab-desc">{{ code === 'LPR_1Y' ? '短周期参考利率' : '中长周期参考利率' }}</span>
            </span>
          </button>
        </nav>

        <div class="rail-note">
          <span class="note-label">当前维护口径</span>
          <strong>{{ LPR_INDEX_LABELS[activeIndex] }}</strong>
          <p>本口径下新增记录将按生效日期参与计息引用。</p>
        </div>
      </aside>

      <main class="lpr-content">
        <section class="lpr-add-form">
          <div class="form-head">
            <h3>只读查看</h3>
            <span class="form-hint">本页面仅展示 LPR 历史记录，不提供新增/删除操作</span>
          </div>
        </section>

        <section class="lpr-ledger">
          <div class="ledger-head">
            <h3>历史利率台账</h3>
            <span class="ledger-count">{{ filtered.length }} 条</span>
          </div>

          <div class="lpr-table-wrap">
            <div v-if="loading" class="lpr-loading">载入中…</div>
            <div v-else-if="filtered.length === 0" class="lpr-empty">暂无{{ LPR_INDEX_LABELS[activeIndex] }}历史记录</div>
            <table v-else class="lpr-table">
              <thead>
                <tr>
                  <th>生效日期</th>
                  <th>利率</th>
                  <th>来源</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="entry in filtered" :key="entry.id" :class="{ latest: entry === latestRate }">
                  <td>{{ entry.effectiveDate }}</td>
                  <td class="rate-cell">{{ displayRate(entry.rateValue) }}</td>
                  <td>{{ entry.sourceLabel || '-' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section class="lpr-note">
          <p>规则 1：LPR 按时间保留所有历史值，计息计算在不同时间段自动引用对应值。</p>
          <p>规则 2：历史值不得覆盖；如需修正，请新增生效日期更晚的新记录。</p>
        </section>
      </main>
    </div>
  </div>
</template>

<style scoped>
:global(body) {
  background:
    radial-gradient(circle at top left, rgba(0, 55, 208, 0.06), transparent 24%),
    linear-gradient(180deg, #f0f3ff 0%, #f9f9ff 24%, #f7f8fc 100%);
}

.lpr-root {
  --lpr-primary: #0037d0;
  --lpr-primary-2: #1b4dff;
  --lpr-surface: #f9f9ff;
  --lpr-structure: #f0f3ff;
  --lpr-paper: #ffffff;
  --lpr-outline: rgba(196, 197, 217, 0.15);
  --lpr-text: #111c2d;
  --lpr-muted: #586579;
  --lpr-dim: #7f8aa3;
  padding: 30px 0 52px;
  color: var(--lpr-text);
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

.lpr-header {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(460px, 1fr);
  gap: 18px;
  margin-bottom: 22px;
}

.lpr-head-main,
.lpr-stats,
.lpr-rail,
.lpr-add-form,
.lpr-ledger,
.lpr-note {
  background: var(--lpr-paper);
  box-shadow: 0 16px 32px rgba(17, 28, 45, 0.04);
  border-radius: 12px;
}

.lpr-head-main { padding: 26px 28px; }

.lpr-kicker {
  margin: 0 0 10px;
  font-size: 11px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: var(--lpr-primary);
  font-family: 'Manrope', 'Segoe UI', sans-serif;
  font-weight: 700;
}

.lpr-title {
  margin: 0 0 10px;
  font-size: 2rem;
  line-height: 1.14;
  font-weight: 800;
  color: var(--lpr-text);
}

.lpr-subtitle {
  margin: 0;
  font-size: 14px;
  line-height: 1.78;
  color: var(--lpr-muted);
}

.lpr-stats {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  padding: 18px;
}

.lpr-stat-card {
  min-height: 88px;
  padding: 12px;
  border-radius: 8px;
  background: linear-gradient(180deg, var(--lpr-surface) 0%, var(--lpr-structure) 100%);
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.stat-label {
  display: block;
  margin-bottom: 6px;
  font-size: 11px;
  letter-spacing: 0.06em;
  color: var(--lpr-dim);
}

.stat-value {
  display: block;
  font-size: 1.55rem;
  line-height: 1;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  font-family: 'Manrope', 'Segoe UI', sans-serif;
  color: var(--lpr-text);
}

.lpr-stat-card.primary .stat-value { color: var(--lpr-primary); }
.lpr-stat-card.info .stat-value { color: #33435a; }
.lpr-stat-card.neutral .stat-value { color: #51617a; }

.lpr-shell {
  display: grid;
  grid-template-columns: 290px minmax(0, 1fr);
  gap: 22px;
  align-items: start;
}

.lpr-rail {
  position: sticky;
  top: 20px;
  padding: 18px;
  background: var(--lpr-structure);
}

.rail-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 14px;
}

.rail-title { font-size: 13px; font-weight: 700; color: var(--lpr-text); }
.rail-subtitle { font-size: 11px; color: var(--lpr-dim); letter-spacing: 0.08em; }

.lpr-tabs {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.lpr-tab {
  width: 100%;
  display: grid;
  grid-template-columns: 28px minmax(0, 1fr);
  gap: 10px;
  align-items: start;
  text-align: left;
  padding: 12px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--lpr-muted);
  cursor: pointer;
  transition: background-color .16s ease, transform .16s ease;
}

.lpr-tab:hover {
  background: rgba(223, 232, 255, 0.72);
  transform: translateX(2px);
}

.lpr-tab.active {
  background: linear-gradient(135deg, var(--lpr-primary) 0%, var(--lpr-primary-2) 100%);
  color: #fff;
}

.tab-code {
  font-family: 'Manrope', 'Segoe UI', sans-serif;
  font-size: 11px;
  font-weight: 700;
  opacity: 0.76;
}

.tab-copy {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.tab-label { font-size: 14px; font-weight: 700; color: inherit; }
.tab-desc { font-size: 11px; line-height: 1.45; color: inherit; opacity: 0.84; }

.rail-note {
  margin-top: 16px;
  padding: 14px 12px;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.82);
}

.note-label {
  display: block;
  margin-bottom: 6px;
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--lpr-dim);
}

.rail-note strong { display: block; font-size: 15px; color: var(--lpr-text); }
.rail-note p { margin: 6px 0 0; font-size: 12px; line-height: 1.62; color: var(--lpr-muted); }

.lpr-content {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.lpr-add-form { padding: 18px 22px; }

.form-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.lpr-add-form h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--lpr-text);
}

.form-hint {
  font-size: 11px;
  letter-spacing: 0.06em;
  color: var(--lpr-primary);
  background: rgba(223, 232, 255, 0.78);
  border-radius: 999px;
  padding: 3px 8px;
  font-weight: 700;
}

.lpr-form-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
  gap: 10px;
  align-items: end;
}

.lpr-form-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.lpr-form-field label {
  font-size: 12px;
  color: var(--lpr-dim);
}

.lpr-input {
  height: 36px;
  padding: 0 12px;
  border: 1px solid rgba(196, 197, 217, 0.3);
  border-radius: 6px;
  font-size: 13px;
  color: var(--lpr-text);
  background: var(--lpr-paper);
  transition: border-color .15s ease, box-shadow .15s ease;
}

.lpr-input:focus {
  outline: none;
  border-color: var(--lpr-primary);
  box-shadow: 0 0 0 2px rgba(0, 55, 208, 0.12);
}

.btn-add-lpr {
  height: 36px;
  padding: 0 18px;
  border: 0;
  border-radius: 6px;
  color: #fff;
  background: linear-gradient(135deg, var(--lpr-primary) 0%, var(--lpr-primary-2) 100%);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}

.btn-add-lpr:disabled { opacity: 0.55; cursor: not-allowed; }

.lpr-ledger { padding: 16px; }

.ledger-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 4px 6px 12px;
}

.ledger-head h3 {
  margin: 0;
  font-size: 15px;
  color: var(--lpr-text);
}

.ledger-count {
  font-family: 'Manrope', 'Segoe UI', sans-serif;
  font-size: 12px;
  color: var(--lpr-dim);
}

.lpr-table-wrap {
  border-radius: 8px;
  overflow: auto;
  background: var(--lpr-paper);
}

.lpr-loading,
.lpr-empty {
  text-align: center;
  padding: 36px;
  color: var(--lpr-dim);
  font-size: 13px;
}

.lpr-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  font-size: 13px;
}

.lpr-table th,
.lpr-table td {
  padding: 9px 10px;
  text-align: left;
}

.lpr-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--lpr-surface);
  color: var(--lpr-dim);
  font-weight: 700;
  font-size: 12px;
}

.lpr-table tbody tr:nth-child(even) {
  background: rgba(240, 243, 255, 0.56);
}

.lpr-table tbody tr:hover {
  background: rgba(223, 232, 255, 0.52);
}

.lpr-table tr.latest td {
  background: rgba(0, 55, 208, 0.06);
}

.rate-cell {
  font-variant-numeric: tabular-nums;
  font-family: 'Manrope', 'Segoe UI', sans-serif;
  font-weight: 800;
  color: var(--lpr-primary);
}

.btn-del-entry {
  border: 1px solid rgba(165, 50, 44, 0.28);
  color: #a9322c;
  background: #fff;
  padding: 3px 10px;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
}

.btn-del-entry:hover {
  background: rgba(165, 50, 44, 0.06);
}

.lpr-note { padding: 12px 16px; }

.lpr-note p {
  margin: 3px 0;
  font-size: 12px;
  line-height: 1.66;
  color: var(--lpr-muted);
}

@media (max-width: 1180px) {
  .lpr-header,
  .lpr-shell {
    grid-template-columns: 1fr;
  }

  .lpr-rail { position: static; }

  .lpr-form-row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .btn-add-lpr { grid-column: 1 / -1; }
}

@media (max-width: 768px) {
  .lpr-root { padding: 18px 12px 40px; }

  .lpr-head-main,
  .lpr-stats,
  .lpr-rail,
  .lpr-add-form,
  .lpr-ledger,
  .lpr-note {
    border-radius: 10px;
  }

  .lpr-head-main,
  .lpr-stats,
  .lpr-add-form,
  .lpr-ledger,
  .lpr-note,
  .lpr-rail {
    padding-left: 14px;
    padding-right: 14px;
  }

  .lpr-stats { grid-template-columns: 1fr; }
  .lpr-form-row { grid-template-columns: 1fr; }
}
</style>
