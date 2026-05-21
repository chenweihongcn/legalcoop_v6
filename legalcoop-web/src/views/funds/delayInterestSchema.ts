export type DelayFieldMeta = {
  section: string
  cnName: string
  enName: string
  component: string
  required: boolean
  readonly: boolean
  linkage: string
  description: string
}

export const delayInterestFieldCatalog: DelayFieldMeta[] = [
  { section: '案件基础信息区', cnName: '案件编号', enName: 'case_id', component: 'Input', required: true, readonly: true, linkage: '随路由切换自动刷新', description: '当前执行案件唯一标识' },
  { section: '案件基础信息区', cnName: '币种', enName: 'currency', component: 'Input', required: true, readonly: true, linkage: '来自资金汇总', description: '金额展示与导出单位' },
  { section: '债务项区', cnName: '债务编码', enName: 'debt_code', component: 'Input', required: true, readonly: false, linkage: '新增/编辑后影响计算基数', description: '债务业务编号' },
  { section: '债务项区', cnName: '债务名称', enName: 'debt_name', component: 'Input', required: true, readonly: false, linkage: '用于明细与说明展示', description: '债务显示名称' },
  { section: '债务项区', cnName: '本金', enName: 'principal_amount', component: 'InputNumber', required: true, readonly: false, linkage: '参与一般利息及加倍利息计算', description: '本金金额' },
  { section: '债务项区', cnName: '一般债务利息', enName: 'general_interest_amount', component: 'InputNumber', required: false, readonly: false, linkage: '与加倍利息分开汇总', description: '一般债务利息固定额' },
  { section: '履行期限/分期节点区', cnName: '所属债务', enName: 'debt_id', component: 'Select', required: true, readonly: false, linkage: '节点绑定到债务后按期分段', description: '分期节点归属债务' },
  { section: '履行期限/分期节点区', cnName: '分期序号', enName: 'installment_no', component: 'InputNumber', required: true, readonly: false, linkage: '同债务下唯一排序', description: '分期履行顺序' },
  { section: '履行期限/分期节点区', cnName: '到期日', enName: 'due_date', component: 'DatePicker', required: true, readonly: false, linkage: '按到期次日起算', description: '分期履行到期日' },
  { section: '履行期限/分期节点区', cnName: '分期金额', enName: 'amount', component: 'InputNumber', required: true, readonly: false, linkage: '形成该分期未清偿基数', description: '分期金额' },
  { section: '回款记录区', cnName: '回款日期', enName: 'event_date', component: 'DatePicker', required: true, readonly: false, linkage: '触发计息区间切段', description: '回款发生日期' },
  { section: '回款记录区', cnName: '回款来源', enName: 'source_type', component: 'Select', required: true, readonly: false, linkage: '用于分段触发事件标签', description: '回款来源类型' },
  { section: '回款记录区', cnName: '回款金额', enName: 'amount', component: 'InputNumber', required: true, readonly: false, linkage: '驱动回款分配', description: '回款金额' },
  { section: '回款记录区', cnName: '凭证号', enName: 'reference_no', component: 'Input', required: false, readonly: false, linkage: '导出说明可追溯', description: '回款凭证号' },
  { section: '计算结果汇总区', cnName: '截止日期', enName: 'as_of_date', component: 'DatePicker', required: true, readonly: false, linkage: '试算/重算截止点', description: '计算截点日期' },
  { section: '计算结果汇总区', cnName: '加倍部分债务利息总额', enName: 'doubled_interest_total', component: 'AmountText', required: true, readonly: true, linkage: '由计算器生成', description: '加倍利息汇总' },
  { section: '逐段计算明细区', cnName: '未清偿基数', enName: 'unpaid_base', component: 'AmountText', required: true, readonly: true, linkage: '由回款分配后余额决定', description: '分段计息基数' },
  { section: '逐段计算明细区', cnName: '本段一般债务利息', enName: 'general_interest_amount', component: 'AmountText', required: true, readonly: true, linkage: '与加倍利息分开呈现', description: '本段一般利息' },
  { section: '逐段计算明细区', cnName: '本段加倍部分债务利息', enName: 'doubled_interest_amount', component: 'AmountText', required: true, readonly: true, linkage: '按日利率和天数计算', description: '本段加倍利息' },
  { section: '计算说明预览/导出区', cnName: '计算说明', enName: 'explanation', component: 'Textarea', required: true, readonly: false, linkage: '可导出为文本', description: '用于对外沟通与留档' }
]

export const delayRuleFormSchema = [
  { field: 'rule_version', label: '规则版本', component: 'Input', required: true },
  { field: 'daily_rate', label: '固定日利率', component: 'InputNumber', required: true },
  { field: 'payment_allocation_mode', label: '回款分配模式', component: 'Select', required: true },
  { field: 'calc_rounding_mode', label: '取整规则', component: 'Select', required: true },
  { field: 'lock_after_confirm', label: '锁定后禁止自动重算', component: 'Switch', required: true },
  { field: 'legal_relation_type', label: '法律关系类型', component: 'Select', required: false },
  { field: 'rate_cap_mode', label: '利率上限模式', component: 'Select', required: false },
  { field: 'rate_cap_value', label: '利率上限值', component: 'InputNumber', required: false }
]
