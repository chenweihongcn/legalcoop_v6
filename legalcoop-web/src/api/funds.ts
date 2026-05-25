import apiClient from './client'

export interface FundSummary {
  caseId: string; totalReceived: number; totalAllocated: number
  totalPending: number; totalReturned: number; currency: string
  lastTransactionAt: string | null; lastAllocationAt: string | null
  principalAmount?: number
  executionTotalAmount?: number
  totalExpenses?: number
  recoveryRate?: number
  interestReceivable?: number
}
export interface FundTransaction {
  transactionId: string; caseId: string; type: string; status: string
  amount: number; currency: string; payerName: string | null; referenceNo: string | null
  occurredAt: string; note: string | null; createdBy: string; createdAt: string
}
export interface FundTransactionCreate {
  type: string; amount: number; currency?: string; payerName?: string
  referenceNo?: string; occurredAt?: string; note?: string; status?: string
  linkedStatementEntryId?: string
}
export interface FundAllocation {
  allocationId: string; caseId: string; sourceTransactionId: string
  allocationType: string; amount: number; currency: string
  receiverType: string | null; receiverName: string; note: string | null
  createdBy: string; createdAt: string
}
export interface FundAllocationCreate {
  sourceTransactionId: string; allocationType: string; amount: number
  currency?: string; receiverType?: string; receiverName: string; note?: string
}

export interface FeeAgreement {
  id: string; caseId: string; feeType: 'FIXED' | 'RISK' | 'HYBRID' | 'HOURLY'
  fixedAmount: number; riskRatio: number
  baseFee: number; minimumFee: number; hasMinimumFee: boolean
  paymentSchedule: any | null; formulaTemplate: string | null
  expensesAssumption: string | null
  remark: string | null; createdAt: string; updatedAt: string
}
export interface FeeAgreementCreate {
  feeType: string; fixedAmount?: number; riskRatio?: number
  baseFee?: number; minimumFee?: number; hasMinimumFee?: boolean
  paymentSchedule?: any; formulaTemplate?: string
  expensesAssumption?: string; remark?: string
}

// ── Interest module types ──
export interface ClaimItem {
  id: string; caseId: string; category: string; label: string
  amount: number; currency: string; rateBasis: string | null; rateValue: number | null
  startDate: string | null; endDate: string | null; legalRef: string | null
  note: string | null; sortOrder: number; enabled: boolean
  inDelayBase?: boolean
  sourceMode?: 'MANUAL' | 'ENGINE'
  titleSourceType?: string | null; titleSourceNo?: string | null
  sourceReference?: Record<string, unknown>
  createdBy: string; createdAt: string; updatedAt: string
}
export interface InterestRuleSet {
  id: string; caseId: string; name: string; isDefault: boolean; enabled: boolean
  paymentOrderJson: any[]; generalInterestPolicyJson: any
  overdueInterestPolicyJson: any; roundingPolicyJson: any
  pausePolicyJson: any; displayLegalRefsJson: any[]
  note: string | null; createdBy: string; createdAt: string; updatedAt: string
}
export interface InterestEvent {
  id: string; caseId: string; eventType: string; eventDate: string
  amount: number | null; description: string | null; enabled: boolean
  sortOrder: number; createdBy: string; createdAt: string
}
export interface PaymentApplication {
  id: string; caseId: string; sourceTxnId: string | null; effectiveDate: string
  totalAmount: number; appliedJson: any[]; status: string
  note: string | null; enabled: boolean; createdBy: string; createdAt: string
}
export interface CalcRun {
  id: string; caseId: string; ruleSetId: string | null; calcDate: string
  status: string; totalPrincipal: number; totalInterest: number
  totalOverdue: number; totalFees: number; totalOtherMoney?: number; totalPaid: number; grandTotal: number
  confirmedBy: string | null; confirmedAt: string | null
  note: string | null; createdBy: string; createdAt: string
}
export interface CalcRunLine {
  id: string; runId: string; claimItemId: string | null; category: string
  label: string | null; baseAmount: number; rateApplied: number | null
  days: number | null; startDate: string | null; endDate: string | null
  interestAmount: number; paidAmount: number; outstanding: number; sortOrder: number
}
export interface RateIndexEntry {
  id: string; indexCode: string; effectiveDate: string
  rateValue: number; sourceLabel: string | null
  source?: string | null
  sourceDate?: string | null
  createdAt?: string | null
  updatedAt?: string | null
}

export type LprIndexCode = 'LPR_1Y' | 'LPR_5Y'

export interface DelayInterestRule {
  id?: string
  rule_version: string
  daily_rate: number
  payment_allocation_mode: string
  calc_rounding_mode: string
  lock_after_confirm: boolean
  legal_relation_type?: string
  rate_cap_mode?: string
  rate_cap_value?: number | null
  extra_json?: Record<string, unknown>
}

export interface DelayDebtItem {
  id?: string
  debt_code: string
  debt_type: string
  debt_name: string
  principal_amount: number
  fee_amount: number
  penalty_amount: number
  other_amount: number
  general_interest_mode: 'FIXED' | 'RATE'
  general_interest_amount: number
  general_interest_rate?: number | null
  title_effective_date?: string | null
  due_date?: string | null
  start_calc_date?: string | null
  sort_order?: number
  claim_item_id?: string | null
  rate_ref_type?: string | null
  rate_expression?: string | null
  term_bucket?: string | null
  reset_mode?: string | null
  transition_policy?: string | null
  currency?: string | null
}

export interface DelayDueNode {
  id?: string
  debt_id: string
  installment_no: number
  due_date: string
  amount: number
}

export interface DelayPaymentEvent {
  id?: string
  event_date: string
  source_type: string
  amount: number
  reference_no?: string | null
  note?: string | null
}

export interface DelayPaymentEventUpdate {
  event_date: string
  source_type: string
  amount: number
  reference_no?: string | null
  note?: string | null
}

export interface DelayCalcRun {
  id: string
  as_of_date: string
  status: string
  principal_total: number
  general_interest_total: number
  doubled_interest_total: number
  total_payable: number
  total_paid: number
  outstanding_total: number
  line_count: number
  locked_at?: string | null
  created_at: string
}

export interface DelayCalcLine {
  id: string
  debt_id?: string
  period_start: string
  period_end: string
  days: number
  unpaid_base: number
  daily_rate: number
  doubled_interest_amount: number
  general_interest_amount: number
  trigger_event_type: string | null
  explanation: string | null
  sort_order: number
  original_currency?: string | null
  original_amount?: number | null
  fx_rate_applied?: number | null
}

export interface DelayExplanationExport {
  runId?: string
  asOfDate?: string
  status?: string
  generatedAt?: string
  explanation?: string
  summary?: Record<string, unknown>
  details?: Record<string, unknown>[]
}

export const fundApi = {
  async summary(caseId: string): Promise<FundSummary> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/funds/summary`); return r.data.data
  },
  async listTransactions(caseId: string): Promise<FundTransaction[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/fund-transactions`); return r.data.data
  },
  async createTransaction(caseId: string, d: FundTransactionCreate): Promise<FundTransaction> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/fund-transactions`, d); return r.data.data
  },
  async listAllocations(caseId: string): Promise<FundAllocation[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/fund-allocations`); return r.data.data
  },
  async createAllocation(caseId: string, d: FundAllocationCreate): Promise<FundAllocation> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/fund-allocations`, d); return r.data.data
  },

  // ── Claim Items ──
  async listClaimItems(caseId: string): Promise<ClaimItem[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/claim-items`); return r.data.data
  },
  async createClaimItem(caseId: string, d: Partial<ClaimItem>): Promise<ClaimItem> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/claim-items`, d); return r.data.data
  },
  async updateClaimItem(caseId: string, id: string, d: Partial<ClaimItem>): Promise<ClaimItem> {
    const r = await apiClient.put(`/api/tenant/cases/${caseId}/claim-items/${id}`, d); return r.data.data
  },
  async deleteClaimItem(caseId: string, id: string): Promise<void> {
    await apiClient.delete(`/api/tenant/cases/${caseId}/claim-items/${id}`)
  },

  // ── Interest Rule Sets ──
  async listRuleSets(caseId: string): Promise<InterestRuleSet[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/interest-rule-sets`); return r.data.data
  },
  async createRuleSet(caseId: string, d: Partial<InterestRuleSet>): Promise<InterestRuleSet> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/interest-rule-sets`, d); return r.data.data
  },
  async updateRuleSet(caseId: string, id: string, d: Partial<InterestRuleSet>): Promise<InterestRuleSet> {
    const r = await apiClient.put(`/api/tenant/cases/${caseId}/interest-rule-sets/${id}`, d); return r.data.data
  },

  // ── Interest Events ──
  async listInterestEvents(caseId: string): Promise<InterestEvent[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/interest-events`); return r.data.data
  },
  async createInterestEvent(caseId: string, d: Partial<InterestEvent>): Promise<InterestEvent> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/interest-events`, d); return r.data.data
  },
  async updateInterestEvent(caseId: string, id: string, d: Partial<InterestEvent>): Promise<InterestEvent> {
    const r = await apiClient.put(`/api/tenant/cases/${caseId}/interest-events/${id}`, d); return r.data.data
  },
  async deleteInterestEvent(caseId: string, id: string): Promise<void> {
    await apiClient.delete(`/api/tenant/cases/${caseId}/interest-events/${id}`)
  },

  // ── Payment Applications ──
  async listPaymentApplications(caseId: string): Promise<PaymentApplication[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/payment-applications`); return r.data.data
  },
  async createPaymentApplication(caseId: string, d: Partial<PaymentApplication>): Promise<PaymentApplication> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/payment-applications`, d); return r.data.data
  },
  async revokePaymentApplication(caseId: string, id: string): Promise<void> {
    await apiClient.patch(`/api/tenant/cases/${caseId}/payment-applications/${id}/revoke`)
  },

  // ── Calc Runs ──
  async listCalcRuns(caseId: string, proceedingId?: string): Promise<CalcRun[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/interest-calc-runs`, { params: proceedingId ? { proceedingId } : undefined }); return r.data.data
  },
  async createCalcRun(caseId: string, d: { calcDate: string; ruleSetId?: string }): Promise<CalcRun> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/interest-calc-runs`, d); return r.data.data
  },
  async confirmCalcRun(caseId: string, id: string): Promise<CalcRun> {
    const r = await apiClient.patch(`/api/tenant/cases/${caseId}/interest-calc-runs/${id}/confirm`); return r.data.data
  },
  async lockCalcRun(caseId: string, id: string): Promise<{ id: string; status: string }> {
    const r = await apiClient.patch(`/api/tenant/cases/${caseId}/interest-calc-runs/${id}/lock`); return r.data.data
  },
  async voidCalcRun(caseId: string, id: string): Promise<{ id: string; status: string }> {
    const r = await apiClient.patch(`/api/tenant/cases/${caseId}/interest-calc-runs/${id}/void`); return r.data.data
  },
  async diffCalcRuns(caseId: string, idA: string, idB: string): Promise<any> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/interest-calc-runs/${idA}/diff/${idB}`); return r.data.data
  },
  async getCalcRunLines(caseId: string, runId: string): Promise<CalcRunLine[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/interest-calc-runs/${runId}/lines`); return r.data.data
  },

  // ── Unified Interest Calc ──
  async calcUnified(caseId: string, payload: {
    asOfDate: string
    mode?: string
    amountLines: any[]
    delayStartConfig: any
    delayRateConfig: any
    generalInterestConfig?: any
    doubleBaseTotal?: number
    repayments?: any[]
    timelineEvents?: any[]
    hasEstimates?: boolean
    persist?: boolean
    proceedingId?: string
  }): Promise<any> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/interest-calc-unified`, payload); return r.data.data
  },

  // ── Rate Index (platform-level) ──
  async listRateIndex(indexCode?: string): Promise<RateIndexEntry[]> {
    const r = await apiClient.get('/api/platform/interest-rate-index', { params: { indexCode } }); return r.data.data
  },
  async listLprRates(indexCode: LprIndexCode): Promise<RateIndexEntry[]> {
    const product = indexCode === 'LPR_5Y' ? '5Y' : '1Y'
    const r = await apiClient.get('/api/platform/rates/lpr', { params: { product } })
    return (r.data.data || []).map((item: any) => ({
      id: item.id,
      indexCode: item.indexCode || indexCode,
      effectiveDate: item.effectiveDate,
      rateValue: Number(item.rateValue || 0),
      sourceLabel: item.sourceLabel || item.source || 'Tushare',
      source: item.source || null,
      sourceDate: item.sourceDate || null,
      createdAt: item.createdAt || null,
      updatedAt: item.updatedAt || null,
    })) as RateIndexEntry[]
  },

  // ── V1.1: Judgment Rate Patterns ──
  async listJudgmentPatterns(): Promise<any[]> {
    const r = await apiClient.get('/api/tenant/judgment-rate-patterns'); return r.data.data
  },
  async getRatePreview(config: Record<string, unknown>): Promise<{ preview: string }> {
    const r = await apiClient.post('/api/tenant/rate-preview', config); return r.data.data
  },

  // ── Fee Agreements ──
  async listFeeAgreements(caseId: string): Promise<FeeAgreement[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/fee-agreements`); return r.data.data
  },
  async createFeeAgreement(caseId: string, d: FeeAgreementCreate): Promise<FeeAgreement> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/fee-agreements`, d); return r.data.data
  },

  // ── Delay Interest Module ──
  async getDelayRule(caseId: string): Promise<DelayInterestRule | null> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/delay-interest/rule`); return r.data.data
  },
  async saveDelayRule(caseId: string, d: Partial<DelayInterestRule>): Promise<{ id: string }> {
    const r = await apiClient.put(`/api/tenant/cases/${caseId}/delay-interest/rule`, d); return r.data.data
  },
  async listDelayDebts(caseId: string): Promise<DelayDebtItem[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/delay-interest/debts`); return r.data.data
  },
  async createDelayDebt(caseId: string, d: Partial<DelayDebtItem>): Promise<{ id: string }> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/delay-interest/debts`, d); return r.data.data
  },
  async listDelayDueNodes(caseId: string, debtId: string): Promise<DelayDueNode[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/delay-interest/debts/${debtId}/due-nodes`); return r.data.data
  },
  async createDelayDueNode(caseId: string, debtId: string, d: Partial<DelayDueNode>): Promise<{ id: string }> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/delay-interest/debts/${debtId}/due-nodes`, d); return r.data.data
  },
  async listDelayPayments(caseId: string): Promise<DelayPaymentEvent[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/delay-interest/payments`); return r.data.data
  },
  async createDelayPayment(caseId: string, d: Partial<DelayPaymentEvent>): Promise<{ id: string }> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/delay-interest/payments`, d); return r.data.data
  },
  async updateDelayPayment(caseId: string, eventId: string, d: Partial<DelayPaymentEventUpdate>): Promise<{ id: string }> {
    const r = await apiClient.put(`/api/tenant/cases/${caseId}/delay-interest/recovery-events/${eventId}`, d); return r.data.data
  },
  async deleteDelayPayment(caseId: string, eventId: string): Promise<{ id?: string; runId?: string }> {
    const r = await apiClient.delete(`/api/tenant/cases/${caseId}/delay-interest/recovery-events/${eventId}`); return r.data.data
  },
  async listDelayCalcRuns(caseId: string): Promise<DelayCalcRun[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/delay-interest/calc-runs`); return r.data.data
  },
  async createDelayCalcRun(caseId: string, d: { asOfDate: string; isTrial?: boolean }): Promise<{ id: string }> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/delay-interest/calc-runs`, d); return r.data.data
  },
  async listDelayCalcLines(caseId: string, runId: string): Promise<DelayCalcLine[]> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/delay-interest/calc-runs/${runId}/lines`); return r.data.data
  },
  async lockDelayCalcRun(caseId: string, runId: string): Promise<{ id: string; status: string }> {
    const r = await apiClient.patch(`/api/tenant/cases/${caseId}/delay-interest/calc-runs/${runId}/lock`); return r.data.data
  },
  async getDelayExplanation(caseId: string, runId: string): Promise<{ runId: string; asOfDate: string; status: string; generatedAt: string; explanation: string }> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/delay-interest/calc-runs/${runId}/explanation`); return r.data.data
  },
  async exportDelayExplanation(caseId: string, runId: string): Promise<DelayExplanationExport> {
    const r = await apiClient.get(`/api/tenant/cases/${caseId}/delay-interest/calc/${runId}/export`); return r.data.data
  },

  // ── Asset → Fund linkage ──
  async createFromAsset(caseId: string, d: { assetId: string; amount: number; type?: string; payerName?: string; referenceNo?: string; occurredAt?: string; note?: string; assetName?: string }): Promise<{ transactionId: string; status: string; amount: number; sourceAssetId: string }> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/fund-transactions/from-asset`, d); return r.data.data
  },
  async confirmTransaction(caseId: string, txnId: string): Promise<{ transactionId: string; status: string }> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/fund-transactions/${txnId}/confirm`); return r.data.data
  },
  async rejectTransaction(caseId: string, txnId: string): Promise<{ transactionId: string; status: string }> {
    const r = await apiClient.post(`/api/tenant/cases/${caseId}/fund-transactions/${txnId}/reject`); return r.data.data
  },
}
