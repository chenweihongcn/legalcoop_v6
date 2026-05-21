<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { fundApi } from '../api/funds'
import type { FundTransaction, FundAllocation, FundSummary, FeeAgreement } from '../api/funds'

const props = defineProps<{ caseId: string }>()

const loading = ref(false)
const activeTab = ref<'income' | 'expense' | 'fee'>('income')

/* ─── data ─── */
const summary = ref<FundSummary | null>(null)
const transactions = ref<FundTransaction[]>([])
const allocations = ref<FundAllocation[]>([])
const feeAgreements = ref<FeeAgreement[]>([])

/* ─── computed ─── */
const incomeList = computed(() => transactions.value.filter(t => t.type === 'RECEIVED'))
const expenseList = computed(() => transactions.value.filter(t => t.type !== 'RECEIVED'))
const totalExpense = computed(() => allocations.value.reduce((s, a) => s + a.amount, 0))
const netProfit = computed(() => (summary.value?.totalReceived || 0) - totalExpense.value)

/* ─── dialog ─── */
const showDialog = ref(false)
const dialogType = ref<'income' | 'expense'>('income')
const form = ref({
  type: 'RECEIVED' as string,
  subType: '' as string,
  amount: 0,
  payerName: '',
  referenceNo: '',
  occurredAt: new Date().toISOString().slice(0, 10),
  note: '',
})
const incomeSubTypes = ['执行回款', '和解款', '保证金退回', '其他收入']
const expenseSubTypes = ['律师费', '诉讼费', '保全费', '鉴定费', '公告费', '其他支出']

function openRegister(type: 'income' | 'expense') {
  dialogType.value = type
  form.value = {
    type: type === 'income' ? 'RECEIVED' : 'EXPENSE',
    subType: '',
    amount: 0,
    payerName: '',
    referenceNo: '',
    occurredAt: new Date().toISOString().slice(0, 10),
    note: '',
  }
  showDialog.value = true
}

async function submitRegister() {
  if (!form.value.amount || form.value.amount <= 0) return
  loading.value = true
  try {
    await fundApi.createTransaction(props.caseId, {
      type: form.value.type,
      amount: form.value.amount,
      payerName: form.value.payerName || undefined,
      referenceNo: form.value.referenceNo || undefined,
      occurredAt: form.value.occurredAt,
      note: [form.value.subType, form.value.note].filter(Boolean).join(' — '),
    })
    showDialog.value = false
    await loadData()
  } catch (e) {
    console.error('submit error', e)
  } finally {
    loading.value = false
  }
}

/* ─── fee agreement dialog ─── */
const showFeeDialog = ref(false)
const feeForm = ref({
  feeType: 'FIXED' as string, fixedAmount: 0, riskRatio: 0,
  baseFee: 0, minimumFee: 0, hasMinimumFee: false,
  expensesAssumption: '', remark: ''
})
function openFeeForm() {
  feeForm.value = {
    feeType: 'FIXED', fixedAmount: 0, riskRatio: 0,
    baseFee: 0, minimumFee: 0, hasMinimumFee: false,
    expensesAssumption: '', remark: ''
  }
  showFeeDialog.value = true
}
async function submitFee() {
  loading.value = true
  try {
    await fundApi.createFeeAgreement(props.caseId, feeForm.value)
    showFeeDialog.value = false
    await loadData()
  } catch (e) { console.error(e) } finally { loading.value = false }
}

/* ─── load ─── */
async function loadData() {
  loading.value = true
  try {
    const [s, tx, al, fa] = await Promise.all([
      fundApi.summary(props.caseId),
      fundApi.listTransactions(props.caseId),
      fundApi.listAllocations(props.caseId),
      fundApi.listFeeAgreements(props.caseId),
    ])
    summary.value = s
    transactions.value = tx
    allocations.value = al
    feeAgreements.value = fa
  } catch (e) {
    console.error('load error', e)
  } finally {
    loading.value = false
  }
}

function money(n: number) {
  return n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function fmtDate(s: string | null) {
  if (!s) return '-'
  return new Date(s).toLocaleDateString('zh-CN')
}
const feeTypeMap: Record<string, string> = { FIXED: '固定收费', RISK: '风险代理', HYBRID: '混合收费', HOURLY: '计时收费' }

onMounted(loadData)
</script>

<template>
  <div class="cost-tracking">
    <!-- Summary cards -->
    <div class="summary-row">
      <div class="sum-card">
        <span class="sum-label">执行标的</span>
        <b class="sum-value primary">¥{{ money(summary?.totalReceived || 0) }}</b>
      </div>
      <div class="sum-card">
        <span class="sum-label">已回款</span>
        <b class="sum-value green">¥{{ money(summary?.totalReceived || 0) }}</b>
      </div>
      <div class="sum-card">
        <span class="sum-label">已支出</span>
        <b class="sum-value orange">¥{{ money(totalExpense) }}</b>
      </div>
      <div class="sum-card">
        <span class="sum-label">净收益</span>
        <b class="sum-value" :class="netProfit >= 0 ? 'green' : 'red'">¥{{ money(netProfit) }}</b>
      </div>
    </div>

    <!-- Sub-tabs -->
    <div class="sub-tab-bar">
      <button :class="['sub-tab', { active: activeTab === 'income' }]" @click="activeTab = 'income'">💰 回款记录</button>
      <button :class="['sub-tab', { active: activeTab === 'expense' }]" @click="activeTab = 'expense'">📤 支出记录</button>
      <button :class="['sub-tab', { active: activeTab === 'fee' }]" @click="activeTab = 'fee'">📝 律师费约定</button>
    </div>

    <!-- Income tab -->
    <div v-if="activeTab === 'income'" class="tab-body">
      <div class="tab-actions">
        <button class="btn-add" @click="openRegister('income')">+ 登记回款</button>
      </div>
      <div v-if="!incomeList.length" class="empty-state">暂无回款记录</div>
      <table v-else class="data-table">
        <thead><tr><th>日期</th><th>金额</th><th>付款方</th><th>备注</th><th>状态</th></tr></thead>
        <tbody>
          <tr v-for="t in incomeList" :key="t.transactionId">
            <td>{{ fmtDate(t.occurredAt) }}</td>
            <td class="amount green">¥{{ money(t.amount) }}</td>
            <td>{{ t.payerName || '-' }}</td>
            <td>{{ t.note || '-' }}</td>
            <td><span class="status-pill" :class="t.status.toLowerCase()">{{ t.status === 'COMPLETED' ? '已到账' : t.status === 'PENDING' ? '待确认' : t.status }}</span></td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Expense tab -->
    <div v-if="activeTab === 'expense'" class="tab-body">
      <div class="tab-actions">
        <button class="btn-add" @click="openRegister('expense')">+ 登记支出</button>
      </div>
      <div v-if="!expenseList.length && !allocations.length" class="empty-state">暂无支出记录</div>
      <table v-if="allocations.length" class="data-table">
        <thead><tr><th>日期</th><th>金额</th><th>类型</th><th>收款方</th><th>备注</th></tr></thead>
        <tbody>
          <tr v-for="a in allocations" :key="a.allocationId">
            <td>{{ fmtDate(a.createdAt) }}</td>
            <td class="amount orange">¥{{ money(a.amount) }}</td>
            <td>{{ a.allocationType }}</td>
            <td>{{ a.receiverName || '-' }}</td>
            <td>{{ a.note || '-' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Fee agreement tab -->
    <div v-if="activeTab === 'fee'" class="tab-body">
      <div class="tab-actions">
        <button class="btn-add" @click="openFeeForm()">+ 新增律师费约定</button>
      </div>
      <div v-if="!feeAgreements.length" class="empty-state">暂无律师费约定</div>
      <div v-else class="fee-list">
        <div v-for="f in feeAgreements" :key="f.id" class="fee-card">
          <div class="fee-head">
            <span class="fee-type-pill">{{ feeTypeMap[f.feeType] || f.feeType }}</span>
            <span class="fee-date">{{ fmtDate(f.createdAt) }}</span>
          </div>
          <div class="fee-body">
            <div v-if="f.feeType === 'FIXED'" class="fee-row">
              <span>固定金额</span><b>¥{{ money(f.fixedAmount) }}</b>
            </div>
            <div v-if="f.feeType === 'HYBRID'" class="fee-row">
              <span>基础费</span><b>¥{{ money(f.baseFee || 0) }}</b>
            </div>
            <div v-if="f.feeType === 'RISK' || f.feeType === 'HYBRID'" class="fee-row">
              <span>回款提成比例</span><b>{{ ((f.riskRatio || 0) * 100).toFixed(1) }}%</b>
            </div>
            <div v-if="f.feeType === 'RISK' && f.hasMinimumFee" class="fee-row">
              <span>保底费用</span><b>¥{{ money(f.minimumFee || 0) }}</b>
            </div>
            <div v-if="f.expensesAssumption" class="fee-row">
              <span>费用承担</span><span>{{ f.expensesAssumption }}</span>
            </div>
            <div v-if="f.remark" class="fee-remark">{{ f.remark }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Register dialog -->
    <Teleport to="body">
      <div v-if="showDialog" class="dialog-overlay" @click.self="showDialog = false">
        <div class="dialog-box">
          <h3>{{ dialogType === 'income' ? '登记回款' : '登记支出' }}</h3>
          <label>
            类型
            <select v-model="form.subType">
              <option value="">请选择</option>
              <option v-for="s in (dialogType === 'income' ? incomeSubTypes : expenseSubTypes)" :key="s" :value="s">{{ s }}</option>
            </select>
          </label>
          <label>金额 (元)<input v-model.number="form.amount" type="number" min="0" step="0.01" /></label>
          <label v-if="dialogType === 'income'">付款方<input v-model="form.payerName" /></label>
          <label>日期<input v-model="form.occurredAt" type="date" /></label>
          <label>参考号<input v-model="form.referenceNo" /></label>
          <label>备注<input v-model="form.note" /></label>
          <div class="dialog-actions">
            <button class="btn-cancel" @click="showDialog = false">取消</button>
            <button class="btn-submit" :disabled="loading" @click="submitRegister">确认</button>
          </div>
        </div>
      </div>
    </Teleport>

    <!-- Fee agreement dialog -->
    <Teleport to="body">
      <div v-if="showFeeDialog" class="dialog-overlay" @click.self="showFeeDialog = false">
        <div class="dialog-box">
          <h3>新增律师费约定</h3>
          <label>
            收费模式
            <select v-model="feeForm.feeType">
              <option value="FIXED">固定收费</option>
              <option value="RISK">风险代理</option>
              <option value="HYBRID">混合收费</option>
              <option value="HOURLY">计时收费</option>
            </select>
          </label>
          <label v-if="feeForm.feeType === 'FIXED'">
            固定金额 (元)<input v-model.number="feeForm.fixedAmount" type="number" min="0" step="0.01" />
          </label>
          <label v-if="feeForm.feeType === 'HYBRID'">
            基础费 (元)<input v-model.number="feeForm.baseFee" type="number" min="0" step="0.01" />
          </label>
          <label v-if="feeForm.feeType === 'RISK' || feeForm.feeType === 'HYBRID'">
            回款提成比例 (0~1)<input v-model.number="feeForm.riskRatio" type="number" min="0" max="1" step="0.01" />
          </label>
          <template v-if="feeForm.feeType === 'RISK'">
            <label class="checkbox-label">
              <input type="checkbox" v-model="feeForm.hasMinimumFee" /> 设置保底费用
            </label>
            <label v-if="feeForm.hasMinimumFee">
              保底费用 (元)<input v-model.number="feeForm.minimumFee" type="number" min="0" step="0.01" />
            </label>
          </template>
          <label>费用承担方式<input v-model="feeForm.expensesAssumption" placeholder="如: 诉讼费由委托人承担" /></label>
          <label>备注<input v-model="feeForm.remark" /></label>
          <div class="dialog-actions">
            <button class="btn-cancel" @click="showFeeDialog = false">取消</button>
            <button class="btn-submit" :disabled="loading" @click="submitFee">确认</button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.cost-tracking { font-size: 13px; }

/* Summary */
.summary-row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 14px; }
.sum-card { border: 1px solid var(--color-border, #e2e8f0); border-radius: 10px; padding: 12px; text-align: center; background: var(--color-surface, #fff); }
.sum-label { display: block; font-size: 11px; color: var(--color-text-secondary, #64748b); margin-bottom: 4px; }
.sum-value { display: block; font-size: 20px; }
.sum-value.primary { color: var(--color-primary, #5856d6); }
.sum-value.green { color: #16a34a; }
.sum-value.orange { color: #ea580c; }
.sum-value.red { color: #dc2626; }

/* Sub tabs */
.sub-tab-bar { display: flex; gap: 4px; margin-bottom: 12px; border-bottom: 1px solid var(--color-border, #e2e8f0); padding-bottom: 0; }
.sub-tab { border: none; background: transparent; padding: 8px 16px; font-size: 13px; cursor: pointer; color: var(--color-text-secondary, #64748b); border-bottom: 2px solid transparent; transition: all .15s; }
.sub-tab.active { color: var(--color-primary, #5856d6); border-bottom-color: var(--color-primary, #5856d6); font-weight: 600; }
.sub-tab:hover { color: var(--color-text, #1e293b); }

/* Tab body */
.tab-body { min-height: 120px; }
.tab-actions { display: flex; justify-content: flex-end; margin-bottom: 10px; }
.btn-add { border: 1px solid var(--color-primary, #5856d6); background: transparent; color: var(--color-primary, #5856d6); padding: 6px 14px; border-radius: 6px; cursor: pointer; font-size: 12px; }
.btn-add:hover { background: var(--color-primary, #5856d6); color: #fff; }

.empty-state { text-align: center; padding: 32px 0; color: var(--color-text-secondary, #94a3b8); }

/* Table */
.data-table { width: 100%; border-collapse: collapse; font-size: 12px; }
.data-table th { text-align: left; padding: 8px 10px; background: rgba(0,0,0,.03); border-bottom: 1px solid var(--color-border, #e2e8f0); font-weight: 600; color: var(--color-text-secondary, #64748b); }
.data-table td { padding: 8px 10px; border-bottom: 1px solid var(--color-border, #e2e8f0); }
.amount.green { color: #16a34a; font-weight: 600; }
.amount.orange { color: #ea580c; font-weight: 600; }
.status-pill { font-size: 11px; padding: 2px 8px; border-radius: 999px; }
.status-pill.completed { background: rgba(22,163,74,.1); color: #16a34a; }
.status-pill.pending { background: rgba(245,158,11,.12); color: #b45309; }

/* Fee cards */
.fee-list { display: flex; flex-direction: column; gap: 10px; }
.fee-card { border: 1px solid var(--color-border, #e2e8f0); border-radius: 10px; padding: 12px; background: var(--color-surface, #fff); }
.fee-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.fee-type-pill { background: rgba(88,86,214,.1); color: #5856d6; font-size: 11px; padding: 2px 10px; border-radius: 999px; font-weight: 600; }
.fee-date { font-size: 11px; color: var(--color-text-secondary, #94a3b8); }
.fee-body { display: flex; flex-direction: column; gap: 4px; }
.fee-row { display: flex; justify-content: space-between; font-size: 12px; }
.fee-remark { font-size: 11px; color: var(--color-text-secondary, #64748b); margin-top: 4px; }

/* Dialog */
.dialog-overlay { position: fixed; inset: 0; background: rgba(0,0,0,.4); display: flex; align-items: center; justify-content: center; z-index: 2000; }
.dialog-box { background: #fff; border-radius: 12px; padding: 24px; width: 400px; max-width: 90vw; }
.dialog-box h3 { margin: 0 0 16px; font-size: 16px; }
.dialog-box label { display: flex; flex-direction: column; gap: 4px; margin-bottom: 12px; font-size: 12px; color: var(--color-text-secondary, #64748b); }
.dialog-box input, .dialog-box select { padding: 8px 10px; border: 1px solid var(--color-border, #e2e8f0); border-radius: 6px; font-size: 13px; }
.dialog-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
.btn-cancel { border: 1px solid var(--color-border, #e2e8f0); background: transparent; padding: 6px 16px; border-radius: 6px; cursor: pointer; }
.btn-submit { border: none; background: var(--color-primary, #5856d6); color: #fff; padding: 6px 16px; border-radius: 6px; cursor: pointer; }
.btn-submit:disabled { opacity: .5; }
.checkbox-label { display: flex; align-items: center; gap: 6px; font-size: 13px; cursor: pointer; }
.checkbox-label input[type="checkbox"] { width: 16px; height: 16px; cursor: pointer; }
</style>
