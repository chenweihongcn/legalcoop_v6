export type DelayTableColumn = {
  title: string
  dataIndex: string
  width?: number
  align?: 'left' | 'center' | 'right'
}

export const delayDebtColumns: DelayTableColumn[] = [
  { title: '债务编码', dataIndex: 'debt_code', width: 120 },
  { title: '债务名称', dataIndex: 'debt_name', width: 220 },
  { title: '本金', dataIndex: 'principal_amount', width: 120, align: 'right' },
  { title: '一般利息', dataIndex: 'general_interest_amount', width: 120, align: 'right' },
  { title: '履行届满', dataIndex: 'due_date', width: 120 },
  { title: '排序', dataIndex: 'sort_order', width: 90, align: 'center' }
]

export const delayPaymentColumns: DelayTableColumn[] = [
  { title: '回款日期', dataIndex: 'event_date', width: 120 },
  { title: '来源', dataIndex: 'source_type', width: 150 },
  { title: '金额', dataIndex: 'amount', width: 120, align: 'right' },
  { title: '备注', dataIndex: 'note', width: 240 },
  { title: '操作', dataIndex: 'actions', width: 180, align: 'center' }
]

export const delayDetailColumns: DelayTableColumn[] = [
  { title: '期间序号', dataIndex: 'period_no', width: 70, align: 'center' },
  { title: '起始日', dataIndex: 'period_start', width: 95 },
  { title: '截止日', dataIndex: 'period_end', width: 95 },
  { title: '天数', dataIndex: 'days', width: 60, align: 'center' },
  { title: '未清偿基数', dataIndex: 'unpaid_base', width: 120, align: 'right' },
  { title: '日利率', dataIndex: 'daily_rate', width: 80, align: 'right' },
  { title: '本段一般债务利息', dataIndex: 'general_interest_amount', width: 130, align: 'right' },
  { title: '本段加倍部分债务利息', dataIndex: 'doubled_interest_amount', width: 130, align: 'right' },
  { title: '触发事件', dataIndex: 'trigger_event_type', width: 120 },
  { title: '备注', dataIndex: 'explanation', width: 200 }
]
