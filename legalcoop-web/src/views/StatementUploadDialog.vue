<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import apiClient from '../api/client'

interface StmtAccount {
  id: string; accountName: string; bankName: string | null; accountNoSuffix: string | null
}

const props = defineProps<{ caseId: string; accounts: StmtAccount[] }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'complete'): void }>()

/* ── State ── */
const step = ref<'select' | 'mapping' | 'preview' | 'importing'>('select')
const selectedAccountId = ref(props.accounts[0]?.id || '')
const batchName = ref('')
const dateFrom = ref('')
const dateTo = ref('')
const file = ref<File | null>(null)
const rawData = ref<string[][]>([])
const headerRow = ref<string[]>([])
const importError = ref('')
const importProgress = ref(0)

/* Column mapping */
const REQUIRED_FIELDS = [
  { key: 'txnDate', label: '交易日期', hint: '如：2024-01-15' },
  { key: 'amount', label: '金额', hint: '数字' },
  { key: 'direction', label: '收支方向', hint: '收入/支出 或 IN/OUT' },
] as const
const OPTIONAL_FIELDS = [
  { key: 'txnTime', label: '交易时间' },
  { key: 'balance', label: '余额' },
  { key: 'counterpartName', label: '交易对手' },
  { key: 'counterpartAccount', label: '对手账号' },
  { key: 'counterpartBank', label: '对手银行' },
  { key: 'summary', label: '摘要' },
  { key: 'remark', label: '备注' },
] as const

type FieldKey = typeof REQUIRED_FIELDS[number]['key'] | typeof OPTIONAL_FIELDS[number]['key']
const mapping = reactive<Record<FieldKey, number | null>>({
  txnDate: null, amount: null, direction: null,
  txnTime: null, balance: null, counterpartName: null,
  counterpartAccount: null, counterpartBank: null, summary: null, remark: null,
})

/* ── File handling ── */
function onFileSelect(e: Event) {
  const input = e.target as HTMLInputElement
  if (!input.files?.length) return
  file.value = input.files[0]!
  parseFile(file.value!)
}

async function parseFile(f: File) {
  const ext = f.name.split('.').pop()?.toLowerCase()
  if (ext === 'csv' || ext === 'txt') {
    const text = await f.text()
    parseCsv(text)
  } else if (ext === 'xlsx' || ext === 'xls') {
    try {
      const XLSX = await import('xlsx')
      const buf = await f.arrayBuffer()
      const wb = XLSX.read(buf, { type: 'array' })
      const firstSheetName = wb.SheetNames[0]
      if (!firstSheetName) {
        importError.value = 'Excel 文件缺少工作表'
        return
      }
      const ws = wb.Sheets[firstSheetName]
      if (!ws) {
        importError.value = 'Excel 工作表读取失败'
        return
      }
      const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as string[][]
      const firstRow = data[0]
      if (firstRow) {
        headerRow.value = firstRow.map(String)
        rawData.value = data.slice(1).filter(r => r.some(c => c != null && String(c).trim() !== ''))
      }
      autoMapColumns()
      step.value = 'mapping'
    } catch (err: any) {
      importError.value = '无法解析 Excel 文件：' + err.message
    }
  } else {
    importError.value = '不支持的文件格式，请使用 CSV 或 Excel'
  }
}

function parseCsv(text: string) {
  const lines = text.split(/\r?\n/).filter(l => l.trim())
  if (!lines.length) { importError.value = '文件为空'; return }
  const firstLine = lines[0]
  if (!firstLine) { importError.value = '文件为空'; return }
  const sep = firstLine.includes('\t') ? '\t' : ','
  const rows = lines.map(l => l.split(sep).map(c => c.replace(/^"|"$/g, '').trim()))
  headerRow.value = rows[0] ?? []
  rawData.value = rows.slice(1).filter(r => r.some(c => c))
  autoMapColumns()
  step.value = 'mapping'
}

function autoMapColumns() {
  const headers = headerRow.value.map(h => h.toLowerCase())
  const findCol = (keywords: string[]) => {
    const idx = headers.findIndex(h => keywords.some(k => h.includes(k)))
    return idx >= 0 ? idx : null
  }
  mapping.txnDate = findCol(['交易日期', '日期', 'date', '记账日期', '入账日期'])
  mapping.amount = findCol(['金额', 'amount', '发生额', '交易金额'])
  mapping.direction = findCol(['收支', '方向', 'direction', '借贷', '收付'])
  mapping.txnTime = findCol(['交易时间', '时间', 'time'])
  mapping.balance = findCol(['余额', 'balance', '账户余额'])
  mapping.counterpartName = findCol(['对手', '对方', 'counterpart', '收款人', '付款人', '对方户名'])
  mapping.counterpartAccount = findCol(['对手账号', '对方账号', '账号'])
  mapping.counterpartBank = findCol(['对手银行', '对方银行', '开户行'])
  mapping.summary = findCol(['摘要', '用途', 'summary', '备注', '附言'])
  mapping.remark = findCol(['备注', 'remark', '附加'])
}

/* ── Preview data ── */
const canProceed = computed(() => mapping.txnDate != null && mapping.amount != null)
const previewEntries = computed(() => {
  return rawData.value.slice(0, 20).map(row => parseRow(row))
})

const totalEntries = computed(() => rawData.value.length)

function parseRow(row: string[]): Record<string, any> {
  const get = (idx: number | null) => idx != null && idx < row.length ? row[idx] : null
  const dir = get(mapping.direction)
  let direction: 'IN' | 'OUT' = 'IN'
  if (dir) {
    const d = String(dir).toLowerCase()
    if (d.includes('支') || d.includes('out') || d.includes('借') || d.includes('付') || d === '-') direction = 'OUT'
  }
  const amt = get(mapping.amount)
  let amount = parseFloat(String(amt).replace(/[,，¥￥\s]/g, '')) || 0
  if (amount < 0) { amount = Math.abs(amount); direction = 'OUT' }

  return {
    txnDate: normalizeDate(get(mapping.txnDate)),
    txnTime: get(mapping.txnTime) || null,
    direction,
    amount,
    balance: mapping.balance != null ? parseFloat(String(get(mapping.balance)).replace(/[,，¥￥\s]/g, '')) || null : null,
    counterpartName: get(mapping.counterpartName) || null,
    counterpartAccount: get(mapping.counterpartAccount) || null,
    counterpartBank: get(mapping.counterpartBank) || null,
    summary: get(mapping.summary) || null,
    remark: get(mapping.remark) || null,
  }
}

function normalizeDate(v: any): string {
  if (!v) return ''
  const s = String(v).trim()
  // Handle Excel serial dates
  if (/^\d{5}$/.test(s)) {
    const d = new Date((parseInt(s) - 25569) * 86400000)
    return d.toISOString().substring(0, 10)
  }
  // Handle various date formats
  const m = s.match(/(\d{4})[/-](\d{1,2})[/-](\d{1,2})/)
  if (m) return `${m[1]}-${m[2]!.padStart(2, '0')}-${m[3]!.padStart(2, '0')}`
  const m2 = s.match(/(\d{4})年(\d{1,2})月(\d{1,2})/)
  if (m2) return `${m2[1]}-${m2[2]!.padStart(2, '0')}-${m2[3]!.padStart(2, '0')}`
  return s.substring(0, 10)
}

/* ── Import ── */
async function startImport() {
  if (!selectedAccountId.value || !batchName.value) {
    importError.value = '请选择账户并填写批次名称'
    return
  }
  step.value = 'importing'
  importError.value = ''
  importProgress.value = 0

  try {
    // 1. Create batch
    const batchRes = await apiClient.post(`/api/tenant/cases/${props.caseId}/statement-batches`, {
      accountId: selectedAccountId.value,
      batchName: batchName.value,
      dateFrom: dateFrom.value || null,
      dateTo: dateTo.value || null,
      sourceType: 'UPLOAD',
    })
    const batchId = batchRes.data?.data?.id
    if (!batchId) throw new Error('创建批次失败')

    // 2. Parse all entries
    const allEntries = rawData.value.map(row => parseRow(row))

    // 3. Batch import (chunks of 200)
    const chunkSize = 200
    for (let i = 0; i < allEntries.length; i += chunkSize) {
      const chunk = allEntries.slice(i, i + chunkSize)
      await apiClient.post(`/api/tenant/cases/${props.caseId}/statement-entries`, {
        batchId,
        accountId: selectedAccountId.value,
        entries: chunk,
      })
      importProgress.value = Math.min(100, Math.round((i + chunkSize) / allEntries.length * 100))
    }

    importProgress.value = 100
    emit('complete')
  } catch (e: any) {
    importError.value = e.response?.data?.message || e.message || '导入失败'
    step.value = 'preview'
  }
}

function goMapping() { step.value = 'mapping' }
function goPreview() { step.value = 'preview' }
</script>

<template>
  <div class="upload-dialog">
    <div class="ud-header">
      <h3>📤 上传银行流水</h3>
      <button class="ud-close" @click="emit('close')">✕</button>
    </div>

    <!-- Step indicator -->
    <div class="ud-steps">
      <span :class="['st', { active: step === 'select', done: step !== 'select' }]">① 选择文件</span>
      <span class="st-arrow">→</span>
      <span :class="['st', { active: step === 'mapping' }]">② 列映射</span>
      <span class="st-arrow">→</span>
      <span :class="['st', { active: step === 'preview' }]">③ 预览</span>
      <span class="st-arrow">→</span>
      <span :class="['st', { active: step === 'importing' }]">④ 导入</span>
    </div>

    <div class="ud-body">
      <!-- Step 1: File select + metadata -->
      <div v-if="step === 'select'" class="ud-step-content">
        <div class="form-group">
          <label>关联账户 <span class="req">*</span></label>
          <select v-model="selectedAccountId" class="ud-input">
            <option v-for="a in accounts" :key="a.id" :value="a.id">
              {{ a.accountName }} {{ a.bankName ? '(' + a.bankName + ')' : '' }} {{ a.accountNoSuffix ? '*' + a.accountNoSuffix : '' }}
            </option>
          </select>
          <p v-if="!accounts.length" class="form-hint text-warn">请先在工作台添加银行账户</p>
        </div>
        <div class="form-group">
          <label>批次名称 <span class="req">*</span></label>
          <input v-model="batchName" placeholder="如：工商银行2024年1-6月流水" class="ud-input" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>起始日期</label>
            <input type="date" v-model="dateFrom" class="ud-input" />
          </div>
          <div class="form-group">
            <label>截止日期</label>
            <input type="date" v-model="dateTo" class="ud-input" />
          </div>
        </div>
        <div class="form-group">
          <label>流水文件 <span class="req">*</span></label>
          <div class="drop-zone" @dragover.prevent @drop.prevent="file = ($event.dataTransfer?.files?.[0] || null); file && parseFile(file)">
            <input type="file" accept=".csv,.xlsx,.xls,.txt" @change="onFileSelect" class="file-input" />
            <div class="drop-content">
              <span class="drop-icon">📁</span>
              <p>拖拽文件到此处，或 <strong>点击选择文件</strong></p>
              <p class="hint">支持 CSV、Excel (.xlsx/.xls)、Tab分隔文本</p>
            </div>
          </div>
          <p v-if="file" class="form-hint">已选择: {{ file.name }} ({{ (file.size / 1024).toFixed(1) }} KB)</p>
        </div>
        <p v-if="importError" class="err-msg">{{ importError }}</p>
      </div>

      <!-- Step 2: Column mapping -->
      <div v-if="step === 'mapping'" class="ud-step-content">
        <p class="map-desc">将文件列与系统字段对应。已自动匹配的可直接确认。</p>
        <div class="map-grid">
          <div v-for="f in [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS]" :key="f.key" class="map-item">
            <label :class="{ required: REQUIRED_FIELDS.some(rf => rf.key === f.key) }">
              {{ f.label }}
              <span v-if="'hint' in f" class="map-hint">{{ (f as any).hint }}</span>
            </label>
            <select v-model="mapping[f.key]" class="ud-input">
              <option :value="null">-- 不映射 --</option>
              <option v-for="(h, i) in headerRow" :key="i" :value="i">{{ h }}</option>
            </select>
          </div>
        </div>
        <div class="map-preview">
          <h5>表头预览</h5>
          <div class="header-chips">
            <span v-for="(h, i) in headerRow" :key="i" class="h-chip">{{ i }}: {{ h }}</span>
          </div>
        </div>
        <div class="ud-actions">
          <button class="btn-ghost" @click="step = 'select'">上一步</button>
          <button class="btn-primary" :disabled="!canProceed" @click="goPreview">下一步：预览</button>
        </div>
      </div>

      <!-- Step 3: Preview -->
      <div v-if="step === 'preview'" class="ud-step-content">
        <p class="preview-info">共解析 <strong>{{ totalEntries }}</strong> 条记录，预览前 20 条：</p>
        <div class="preview-table-wrap">
          <table class="preview-table">
            <thead>
              <tr>
                <th>#</th><th>日期</th><th>时间</th><th>收支</th><th>金额</th><th>余额</th>
                <th>交易对手</th><th>摘要</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(pe, i) in previewEntries" :key="i">
                <td>{{ i + 1 }}</td>
                <td>{{ pe.txnDate }}</td>
                <td>{{ pe.txnTime || '-' }}</td>
                <td :class="pe.direction === 'IN' ? 'text-in' : 'text-out'">{{ pe.direction === 'IN' ? '收入' : '支出' }}</td>
                <td class="td-amt">¥{{ pe.amount?.toLocaleString() }}</td>
                <td>{{ pe.balance != null ? '¥' + pe.balance.toLocaleString() : '-' }}</td>
                <td>{{ pe.counterpartName || '-' }}</td>
                <td>{{ pe.summary || '-' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="importError" class="err-msg">{{ importError }}</p>
        <div class="ud-actions">
          <button class="btn-ghost" @click="goMapping">重新映射</button>
          <button class="btn-primary" :disabled="!selectedAccountId || !batchName" @click="startImport">
            确认导入 {{ totalEntries }} 条
          </button>
        </div>
      </div>

      <!-- Step 4: Importing -->
      <div v-if="step === 'importing'" class="ud-step-content step-center">
        <div v-if="importProgress < 100" class="import-progress">
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: importProgress + '%' }"></div>
          </div>
          <p>正在导入... {{ importProgress }}%</p>
        </div>
        <div v-else class="import-done">
          <div class="done-icon">✅</div>
          <p>成功导入 <strong>{{ totalEntries }}</strong> 条流水记录</p>
          <button class="btn-primary" @click="emit('complete')">完成</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.upload-dialog {
  background: var(--ops-surface-container-lowest, #fff);
  border-radius: 10px; width: 680px; max-width: 95vw;
  max-height: 85vh; display: flex; flex-direction: column;
  box-shadow: 0 16px 48px rgba(17,28,45,0.2);
}
.ud-header {
  display: flex; justify-content: space-between; align-items: center;
  padding: 16px 20px; border-bottom: 1px solid rgba(17,28,45,0.06);
}
.ud-header h3 { margin: 0; font-size: 16px; font-weight: 800; }
.ud-close {
  width: 28px; height: 28px; background: transparent; border: none;
  font-size: 16px; cursor: pointer; border-radius: 4px; transition: background 0.12s;
  display: flex; align-items: center; justify-content: center;
}
.ud-close:hover { background: rgba(17,28,45,0.06); }
.ud-steps {
  display: flex; align-items: center; gap: 6px; padding: 10px 20px;
  border-bottom: 1px solid rgba(17,28,45,0.04); font-size: 12px;
}
.st { color: var(--ops-on-secondary-container, #4f6382); font-weight: 600; padding: 4px 8px; border-radius: 4px; }
.st.active { background: rgba(10,102,255,0.1); color: var(--ops-primary, #0a66ff); }
.st.done { color: #34c759; }
.st-arrow { color: rgba(17,28,45,0.2); }
.ud-body { flex: 1; overflow-y: auto; padding: 16px 20px; }
.ud-step-content { display: flex; flex-direction: column; gap: 14px; }

/* Forms */
.form-group { display: flex; flex-direction: column; gap: 4px; }
.form-group label { font-size: 12px; font-weight: 600; color: var(--ops-on-surface, #111c2d); }
.req { color: #ff3b30; }
.form-hint { font-size: 11px; color: var(--ops-on-secondary-container, #4f6382); margin: 2px 0 0; }
.form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.ud-input {
  height: 34px; padding: 0 10px; border: 1px solid rgba(196,197,217,0.42);
  border-radius: 4px; font-size: 13px; color: var(--ops-on-surface, #111c2d);
  background: var(--ops-surface, #f5f8ff);
}
.ud-input:focus { border-color: var(--ops-primary, #0a66ff); outline: none; }

/* Drop zone */
.drop-zone {
  position: relative; border: 2px dashed rgba(10,102,255,0.3); border-radius: 8px;
  padding: 24px; text-align: center; transition: border-color 0.15s; cursor: pointer;
}
.drop-zone:hover { border-color: rgba(10,102,255,0.6); }
.file-input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
.drop-content .drop-icon { font-size: 32px; display: block; margin-bottom: 6px; }
.drop-content p { margin: 4px 0; font-size: 13px; }

/* Mapping */
.map-desc { font-size: 12px; color: var(--ops-on-secondary-container, #4f6382); margin: 0; }
.map-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.map-item { display: flex; flex-direction: column; gap: 3px; }
.map-item label { font-size: 11px; font-weight: 600; }
.map-item label.required { color: var(--ops-primary, #0a66ff); }
.map-hint { font-weight: 400; opacity: 0.6; }
.map-preview { margin-top: 8px; }
.map-preview h5 { font-size: 12px; font-weight: 700; margin: 0 0 6px; }
.header-chips { display: flex; gap: 4px; flex-wrap: wrap; }
.h-chip { padding: 2px 8px; background: rgba(17,28,45,0.04); border-radius: 3px; font-size: 11px; font-family: monospace; }

/* Preview */
.preview-info { font-size: 13px; margin: 0; }
.preview-table-wrap { max-height: 320px; overflow: auto; border-radius: 6px; border: 1px solid rgba(17,28,45,0.06); }
.preview-table { width: 100%; border-collapse: collapse; }
.preview-table th { background: var(--ops-surface-container-low, #eaf1ff); padding: 8px 10px; font-size: 11px; font-weight: 700; text-align: left; position: sticky; top: 0; }
.preview-table td { padding: 6px 10px; font-size: 12px; border-bottom: 1px solid rgba(17,28,45,0.03); }
.td-amt { font-family: monospace; font-weight: 600; }

/* Actions */
.ud-actions { display: flex; gap: 8px; justify-content: flex-end; padding-top: 8px; border-top: 1px solid rgba(17,28,45,0.06); }

/* Import progress */
.step-center { align-items: center; justify-content: center; min-height: 200px; }
.import-progress { width: 100%; text-align: center; }
.progress-bar { height: 8px; background: rgba(17,28,45,0.06); border-radius: 4px; overflow: hidden; margin-bottom: 12px; }
.progress-fill { height: 100%; background: linear-gradient(90deg, #0a66ff, #39a7ff); border-radius: 4px; transition: width 0.3s ease; }
.import-done { text-align: center; }
.done-icon { font-size: 48px; margin-bottom: 8px; }
.import-done .btn-primary { margin-top: 12px; }

.text-in { color: #34c759; }
.text-out { color: #ff9500; }
.text-warn { color: #ff3b30; }
.err-msg { color: #ff3b30; font-size: 12px; padding: 6px 10px; background: rgba(255,59,48,0.06); border-radius: 4px; margin: 0; }
.hint { font-size: 11px; opacity: 0.6; }

/* Common btns */
.btn-primary {
  background: var(--ops-primary-gradient, linear-gradient(135deg,#0a66ff,#39a7ff));
  color: #fff; border: none; border-radius: 4px; padding: 8px 18px; font-size: 13px;
  font-weight: 600; cursor: pointer;
}
.btn-primary:hover { filter: brightness(1.08); }
.btn-primary:disabled { opacity: 0.4; cursor: not-allowed; }
.btn-ghost {
  background: transparent; border: 1px solid rgba(196,197,217,0.42); border-radius: 4px;
  padding: 8px 18px; font-size: 13px; font-weight: 600; cursor: pointer;
  color: var(--ops-on-surface, #111c2d);
}
.btn-ghost:hover { border-color: rgba(10,102,255,0.3); color: var(--ops-primary, #0a66ff); }
</style>
