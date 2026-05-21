export const TENANT_STAGE_WORKFLOW_BASELINE = {
  stageFieldSchemas: [
    {
      main_status_code: 'PRE_PROCEDURE_NOT_STARTED',
      schema_version: 1,
      field_schema_json: {
        version: 1,
        mainStatusCode: 'PRE_PROCEDURE_NOT_STARTED',
        fields: [
          { fieldCode: 'case_source_type', fieldName: '案源类型', dataType: 'STRING', required: false, sortNo: 10 },
          { fieldCode: 'entrust_signed_flag', fieldName: '是否已签委托', dataType: 'BOOLEAN', required: false, sortNo: 20 },
          { fieldCode: 'entrust_sign_date', fieldName: '委托签约日期', dataType: 'DATE', required: false, sortNo: 30 },
          { fieldCode: 'client_contact_status', fieldName: '客户沟通状态', dataType: 'STRING', required: false, sortNo: 40 },
          { fieldCode: 'debtor_basic_clear_flag', fieldName: '债务人基础信息是否清楚', dataType: 'BOOLEAN', required: false, sortNo: 50 },
          { fieldCode: 'claim_amount', fieldName: '债权金额', dataType: 'DECIMAL', required: false, sortNo: 60 },
          { fieldCode: 'interest_rule_text', fieldName: '利息约定', dataType: 'TEXT', required: false, sortNo: 70 },
          { fieldCode: 'guarantee_flag', fieldName: '是否有担保', dataType: 'BOOLEAN', required: false, sortNo: 80 },
          { fieldCode: 'guarantee_type', fieldName: '担保类型', dataType: 'STRING', required: false, sortNo: 90 },
          { fieldCode: 'limitation_risk_flag', fieldName: '是否存在时效风险', dataType: 'BOOLEAN', required: false, sortNo: 100 },
          { fieldCode: 'emergency_flag', fieldName: '是否紧急', dataType: 'BOOLEAN', required: false, sortNo: 110 },
          { fieldCode: 'pre_action_plan', fieldName: '前置程序启动方案', dataType: 'TEXT', required: false, sortNo: 120 },
          { fieldCode: 'expected_pre_procedure_type', fieldName: '预计前置程序类型', dataType: 'ENUM', required: false, dictType: 'PRE_PROCEDURE_TYPE', sortNo: 130 },
          { fieldCode: 'expected_start_date', fieldName: '预计启动日期', dataType: 'DATE', required: false, sortNo: 140 }
        ],
        rules: [],
        ui: {}
      }
    },
    {
      main_status_code: 'PRE_PROCEDURE_ONGOING',
      schema_version: 1,
      field_schema_json: {
        version: 1,
        mainStatusCode: 'PRE_PROCEDURE_ONGOING',
        fields: [
          { fieldCode: 'pre_procedure_type_code', fieldName: '前置程序类型', dataType: 'ENUM', required: true, dictType: 'PRE_PROCEDURE_TYPE', sortNo: 10 },
          { fieldCode: 'procedure_stage_code', fieldName: '程序子阶段', dataType: 'STRING', required: false, sortNo: 20 },
          { fieldCode: 'court_or_org_name', fieldName: '法院/仲裁机构', dataType: 'STRING', required: false, sortNo: 30 },
          { fieldCode: 'case_number', fieldName: '案号', dataType: 'STRING', required: false, sortNo: 40 },
          { fieldCode: 'filing_date', fieldName: '立案/受理日期', dataType: 'DATE', required: false, sortNo: 50 },
          { fieldCode: 'hearing_date', fieldName: '开庭/审理日期', dataType: 'DATE', required: false, sortNo: 60 },
          { fieldCode: 'preservation_flag', fieldName: '是否已保全', dataType: 'BOOLEAN', required: false, sortNo: 70 },
          { fieldCode: 'preservation_status', fieldName: '保全状态', dataType: 'STRING', required: false, sortNo: 80 },
          { fieldCode: 'service_status', fieldName: '送达状态', dataType: 'STRING', required: false, sortNo: 90 },
          { fieldCode: 'judgment_status', fieldName: '裁判状态', dataType: 'STRING', required: false, sortNo: 100 },
          { fieldCode: 'effective_expected_date', fieldName: '预计生效日期', dataType: 'DATE', required: false, sortNo: 110 },
          { fieldCode: 'current_procedure_note', fieldName: '当前程序说明', dataType: 'TEXT', required: false, sortNo: 120 }
        ],
        rules: [],
        ui: {}
      }
    },
    {
      main_status_code: 'PRE_EXECUTION',
      schema_version: 1,
      field_schema_json: {
        version: 1,
        mainStatusCode: 'PRE_EXECUTION',
        fields: [
          { fieldCode: 'execution_basis_type_code', fieldName: '执行依据类型', dataType: 'STRING', required: false, sortNo: 10 },
          { fieldCode: 'execution_basis_doc_no', fieldName: '执行依据文号', dataType: 'STRING', required: false, sortNo: 20 },
          { fieldCode: 'execution_basis_effective_date', fieldName: '执行依据生效日期', dataType: 'DATE', required: false, sortNo: 30 },
          { fieldCode: 'performance_deadline', fieldName: '履行期限', dataType: 'DATE', required: false, sortNo: 40 },
          { fieldCode: 'demand_sent_flag', fieldName: '是否已催告', dataType: 'BOOLEAN', required: false, sortNo: 50 },
          { fieldCode: 'demand_sent_date', fieldName: '催告日期', dataType: 'DATE', required: false, sortNo: 60 },
          { fieldCode: 'demand_response_status', fieldName: '对方回应状态', dataType: 'STRING', required: false, sortNo: 70 },
          { fieldCode: 'outstanding_principal', fieldName: '未履行本金', dataType: 'DECIMAL', required: false, sortNo: 80 },
          { fieldCode: 'outstanding_interest', fieldName: '未履行利息', dataType: 'DECIMAL', required: false, sortNo: 90 },
          { fieldCode: 'outstanding_cost', fieldName: '未履行费用', dataType: 'DECIMAL', required: false, sortNo: 100 },
          { fieldCode: 'target_execution_court', fieldName: '拟申请执行法院', dataType: 'STRING', required: false, sortNo: 110 },
          { fieldCode: 'jurisdiction_basis_text', fieldName: '管辖依据', dataType: 'TEXT', required: false, sortNo: 120 },
          { fieldCode: 'asset_clue_summary', fieldName: '财产线索摘要', dataType: 'TEXT', required: false, sortNo: 130 },
          { fieldCode: 'application_readiness_status', fieldName: '申请材料准备状态', dataType: 'STRING', required: false, sortNo: 140 }
        ],
        rules: [],
        ui: {}
      }
    },
    {
      main_status_code: 'EXECUTION_APPLICATION',
      schema_version: 1,
      field_schema_json: {
        version: 1,
        mainStatusCode: 'EXECUTION_APPLICATION',
        fields: [
          { fieldCode: 'execution_apply_date', fieldName: '申请执行提交日期', dataType: 'DATE', required: false, sortNo: 10 },
          { fieldCode: 'target_execution_court', fieldName: '申请法院', dataType: 'STRING', required: false, sortNo: 20 },
          { fieldCode: 'execution_filing_window', fieldName: '立案窗口/渠道', dataType: 'STRING', required: false, sortNo: 30 },
          { fieldCode: 'execution_material_check_status', fieldName: '材料审查状态', dataType: 'STRING', required: false, sortNo: 40 },
          { fieldCode: 'supplement_required_flag', fieldName: '是否要求补正', dataType: 'BOOLEAN', required: false, sortNo: 50 },
          { fieldCode: 'supplement_notice_date', fieldName: '补正通知日期', dataType: 'DATE', required: false, sortNo: 60 },
          { fieldCode: 'supplement_due_date', fieldName: '补正截止日期', dataType: 'DATE', required: false, sortNo: 70 },
          { fieldCode: 'supplement_finish_date', fieldName: '补正完成日期', dataType: 'DATE', required: false, sortNo: 80 },
          { fieldCode: 'acceptance_status', fieldName: '受理状态', dataType: 'STRING', required: false, sortNo: 90 },
          { fieldCode: 'acceptance_date', fieldName: '受理日期', dataType: 'DATE', required: false, sortNo: 100 },
          { fieldCode: 'execution_case_no', fieldName: '执行案号', dataType: 'STRING', required: false, sortNo: 110 },
          { fieldCode: 'filing_result_note', fieldName: '立案结果说明', dataType: 'TEXT', required: false, sortNo: 120 }
        ],
        rules: [],
        ui: {}
      }
    },
    {
      main_status_code: 'FIRST_ENFORCEMENT',
      schema_version: 1,
      field_schema_json: {
        version: 1,
        mainStatusCode: 'FIRST_ENFORCEMENT',
        fields: [
          { fieldCode: 'execution_case_no', fieldName: '首执案号', dataType: 'STRING', required: false, sortNo: 10 },
          { fieldCode: 'execution_court_name', fieldName: '执行法院', dataType: 'STRING', required: false, sortNo: 20 },
          { fieldCode: 'execution_filing_date', fieldName: '立案日期', dataType: 'DATE', required: false, sortNo: 30 },
          { fieldCode: 'executor_judge_name', fieldName: '承办法官', dataType: 'STRING', required: false, sortNo: 40 },
          { fieldCode: 'executor_clerk_name', fieldName: '书记员', dataType: 'STRING', required: false, sortNo: 50 },
          { fieldCode: 'execution_progress_status_code', fieldName: '执行推进状态', dataType: 'ENUM', required: false, dictType: 'EXECUTION_PROGRESS_STATUS', sortNo: 60 },
          { fieldCode: 'control_measures_summary', fieldName: '查控措施摘要', dataType: 'TEXT', required: false, sortNo: 70 },
          { fieldCode: 'restriction_measures_summary', fieldName: '限高/失信措施摘要', dataType: 'TEXT', required: false, sortNo: 80 },
          { fieldCode: 'asset_disposal_status_summary', fieldName: '财产处置摘要', dataType: 'TEXT', required: false, sortNo: 90 },
          { fieldCode: 'distribution_status_summary', fieldName: '分配状态摘要', dataType: 'TEXT', required: false, sortNo: 100 },
          { fieldCode: 'unrecovered_amount', fieldName: '未实现债权金额', dataType: 'DECIMAL', required: false, sortNo: 110 },
          { fieldCode: 'last_followup_date', fieldName: '最近跟进日期', dataType: 'DATE', required: false, sortNo: 120 }
        ],
        rules: [],
        ui: {}
      }
    },
    {
      main_status_code: 'POST_TERMINATION_THIS_TIME_MANAGING',
      schema_version: 1,
      field_schema_json: {
        version: 1,
        mainStatusCode: 'POST_TERMINATION_THIS_TIME_MANAGING',
        fields: [
          { fieldCode: 'termination_this_time_date', fieldName: '终本日期', dataType: 'DATE', required: false, sortNo: 10 },
          { fieldCode: 'termination_this_time_doc_no', fieldName: '终本裁定文号', dataType: 'STRING', required: false, sortNo: 20 },
          { fieldCode: 'termination_this_time_reason', fieldName: '终本原因摘要', dataType: 'TEXT', required: false, sortNo: 30 },
          { fieldCode: 'unrecovered_amount', fieldName: '未执行到位金额', dataType: 'DECIMAL', required: false, sortNo: 40 },
          { fieldCode: 'last_property_review_date', fieldName: '最近财产复查日期', dataType: 'DATE', required: false, sortNo: 50 },
          { fieldCode: 'next_property_review_date', fieldName: '下次财产复查日期', dataType: 'DATE', required: false, sortNo: 60 },
          { fieldCode: 'new_clue_received_flag', fieldName: '是否收到新线索', dataType: 'BOOLEAN', required: false, sortNo: 70 },
          { fieldCode: 'restore_ready_flag', fieldName: '是否具备恢复条件', dataType: 'BOOLEAN', required: false, sortNo: 80 },
          { fieldCode: 'restore_barrier_note', fieldName: '恢复障碍说明', dataType: 'TEXT', required: false, sortNo: 90 },
          { fieldCode: 'termination_this_time_manage_note', fieldName: '终本续管说明', dataType: 'TEXT', required: false, sortNo: 100 }
        ],
        rules: [],
        ui: {}
      }
    },
    {
      main_status_code: 'RESTORED_ENFORCEMENT',
      schema_version: 1,
      field_schema_json: {
        version: 1,
        mainStatusCode: 'RESTORED_ENFORCEMENT',
        fields: [
          { fieldCode: 'restore_apply_date', fieldName: '恢复执行申请日期', dataType: 'DATE', required: false, sortNo: 10 },
          { fieldCode: 'restore_accept_date', fieldName: '恢复执行受理日期', dataType: 'DATE', required: false, sortNo: 20 },
          { fieldCode: 'restore_case_no', fieldName: '恢复执行案号', dataType: 'STRING', required: false, sortNo: 30 },
          { fieldCode: 'restore_basis_text', fieldName: '恢复依据', dataType: 'TEXT', required: false, sortNo: 40 },
          { fieldCode: 'restore_reason_text', fieldName: '恢复原因', dataType: 'TEXT', required: false, sortNo: 50 },
          { fieldCode: 'execution_progress_status_code', fieldName: '执行推进状态', dataType: 'ENUM', required: false, dictType: 'EXECUTION_PROGRESS_STATUS', sortNo: 60 },
          { fieldCode: 'current_control_summary', fieldName: '当前查控摘要', dataType: 'TEXT', required: false, sortNo: 70 },
          { fieldCode: 'current_disposal_summary', fieldName: '当前处置摘要', dataType: 'TEXT', required: false, sortNo: 80 },
          { fieldCode: 'unrecovered_amount', fieldName: '剩余未执行金额', dataType: 'DECIMAL', required: false, sortNo: 90 },
          { fieldCode: 'last_followup_date', fieldName: '最近跟进日期', dataType: 'DATE', required: false, sortNo: 100 }
        ],
        rules: [],
        ui: {}
      }
    },
    {
      main_status_code: 'POST_TERMINATED_EXECUTION',
      schema_version: 1,
      field_schema_json: {
        version: 1,
        mainStatusCode: 'POST_TERMINATED_EXECUTION',
        fields: [
          { fieldCode: 'terminated_execution_date', fieldName: '终结执行日期', dataType: 'DATE', required: false, sortNo: 10 },
          { fieldCode: 'terminated_execution_doc_no', fieldName: '终结执行裁定文号', dataType: 'STRING', required: false, sortNo: 20 },
          { fieldCode: 'termination_reason_code', fieldName: '终结执行原因', dataType: 'ENUM', required: true, dictType: 'TERMINATION_REASON', sortNo: 30 },
          { fieldCode: 'termination_reason_text', fieldName: '终结执行原因说明', dataType: 'TEXT', required: false, sortNo: 40 },
          { fieldCode: 'unrecovered_amount', fieldName: '未实现债权金额', dataType: 'DECIMAL', required: false, sortNo: 50 },
          { fieldCode: 'post_termination_strategy', fieldName: '后续策略', dataType: 'TEXT', required: false, sortNo: 60 },
          { fieldCode: 'archive_status', fieldName: '归档状态', dataType: 'STRING', required: false, sortNo: 70 },
          { fieldCode: 'client_notice_flag', fieldName: '是否已告知客户', dataType: 'BOOLEAN', required: false, sortNo: 80 },
          { fieldCode: 'post_termination_note', fieldName: '终结执行后备注', dataType: 'TEXT', required: false, sortNo: 90 }
        ],
        rules: [],
        ui: {}
      }
    }
  ],
  stageTaskTemplates: [
    { main_status_code: 'PRE_PROCEDURE_NOT_STARTED', task_code: 'PRE_START_REVIEW', task_name: '初步接案审查', task_type: 'REVIEW', task_category: '案件评估', required_flag: true, sort_no: 10, owner_role_code: 'LEAD_LAWYER', default_due_days: 2 },
    { main_status_code: 'PRE_PROCEDURE_NOT_STARTED', task_code: 'PRE_EVIDENCE_CHECK', task_name: '核验基础证据材料', task_type: 'REVIEW', task_category: '证据审查', required_flag: true, sort_no: 20, owner_role_code: 'ASSISTANT', default_due_days: 3 },
    { main_status_code: 'PRE_PROCEDURE_NOT_STARTED', task_code: 'PRE_CLAIM_RELATION_CHECK', task_name: '核验债权债务关系', task_type: 'REVIEW', task_category: '法律关系审查', required_flag: true, sort_no: 30, owner_role_code: 'LEAD_LAWYER', default_due_days: 3 },
    { main_status_code: 'PRE_PROCEDURE_NOT_STARTED', task_code: 'PRE_LIMITATION_RISK_CHECK', task_name: '评估时效与程序风险', task_type: 'RISK_CONTROL', task_category: '风险评估', required_flag: true, sort_no: 40, owner_role_code: 'LEAD_LAWYER', default_due_days: 2 },
    { main_status_code: 'PRE_PROCEDURE_NOT_STARTED', task_code: 'PRE_PROCEDURE_PATH_DECISION', task_name: '确定前置程序路径', task_type: 'STRATEGY', task_category: '路径决策', required_flag: true, sort_no: 50, owner_role_code: 'PARTNER', default_due_days: 2 },
    { main_status_code: 'PRE_PROCEDURE_NOT_STARTED', task_code: 'PRE_ENGAGEMENT_PLAN', task_name: '确定收费与委托方案', task_type: 'COMMUNICATION', task_category: '商务方案', required_flag: true, sort_no: 60, owner_role_code: 'PARTNER', default_due_days: 3 },
    { main_status_code: 'PRE_PROCEDURE_NOT_STARTED', task_code: 'PRE_START_DECISION', task_name: '决定是否正式启动程序', task_type: 'STRATEGY', task_category: '立项决策', required_flag: true, sort_no: 70, owner_role_code: 'PARTNER', default_due_days: 1 },
    { main_status_code: 'PRE_PROCEDURE_ONGOING', task_code: 'PROC_FILING_FOLLOW', task_name: '立案/受理跟进', task_type: 'FOLLOW_UP', task_category: '程序推进', required_flag: true, sort_no: 10, owner_role_code: 'ASSISTANT', default_due_days: 5 },
    { main_status_code: 'PRE_PROCEDURE_ONGOING', task_code: 'PROC_PRESERVATION_EVAL', task_name: '保全方案评估', task_type: 'STRATEGY', task_category: '保全策略', required_flag: true, sort_no: 20, owner_role_code: 'LEAD_LAWYER', default_due_days: 2 },
    { main_status_code: 'PRE_PROCEDURE_ONGOING', task_code: 'PROC_PRESERVATION_APPLY', task_name: '保全申请执行', task_type: 'SUBMISSION', task_category: '保全动作', required_flag: false, sort_no: 30, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 2 },
    { main_status_code: 'PRE_PROCEDURE_ONGOING', task_code: 'PROC_SERVICE_FOLLOW', task_name: '送达/公告跟进', task_type: 'FOLLOW_UP', task_category: '程序推进', required_flag: true, sort_no: 40, owner_role_code: 'ASSISTANT', default_due_days: 5 },
    { main_status_code: 'PRE_PROCEDURE_ONGOING', task_code: 'PROC_EVIDENCE_PREPARE', task_name: '证据补充与质证准备', task_type: 'PREPARE', task_category: '证据处理', required_flag: true, sort_no: 50, owner_role_code: 'LEAD_LAWYER', default_due_days: 5 },
    { main_status_code: 'PRE_PROCEDURE_ONGOING', task_code: 'PROC_HEARING_FOLLOW', task_name: '出庭/开庭跟进', task_type: 'COURT_ACTION', task_category: '庭审推进', required_flag: true, sort_no: 60, owner_role_code: 'LEAD_LAWYER', default_due_days: 1 },
    { main_status_code: 'PRE_PROCEDURE_ONGOING', task_code: 'PROC_JUDGMENT_FOLLOW', task_name: '裁判结果跟进', task_type: 'FOLLOW_UP', task_category: '裁判跟进', required_flag: true, sort_no: 70, owner_role_code: 'ASSISTANT', default_due_days: 3 },
    { main_status_code: 'PRE_PROCEDURE_ONGOING', task_code: 'PROC_EFFECTIVE_FOLLOW', task_name: '生效跟进', task_type: 'FOLLOW_UP', task_category: '生效管理', required_flag: true, sort_no: 80, owner_role_code: 'ASSISTANT', default_due_days: 5 },
    { main_status_code: 'PRE_PROCEDURE_ONGOING', task_code: 'PROC_EXECUTION_HANDOVER_PREP', task_name: '执行衔接准备', task_type: 'PREPARE', task_category: '执行衔接', required_flag: true, sort_no: 90, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 3 },
    { main_status_code: 'PRE_EXECUTION', task_code: 'PRE_EXEC_BASIS_CHECK', task_name: '核验执行依据', task_type: 'REVIEW', task_category: '执行依据审查', required_flag: true, sort_no: 10, owner_role_code: 'LEAD_LAWYER', default_due_days: 2 },
    { main_status_code: 'PRE_EXECUTION', task_code: 'PRE_EXEC_PERFORMANCE_TERM_CHECK', task_name: '核验履行期限', task_type: 'REVIEW', task_category: '履行审查', required_flag: true, sort_no: 20, owner_role_code: 'ASSISTANT', default_due_days: 1 },
    { main_status_code: 'PRE_EXECUTION', task_code: 'PRE_EXEC_DEMAND_SEND', task_name: '发送催告/履行通知', task_type: 'COMMUNICATION', task_category: '履行催告', required_flag: false, sort_no: 30, owner_role_code: 'ASSISTANT', default_due_days: 1 },
    { main_status_code: 'PRE_EXECUTION', task_code: 'PRE_EXEC_OUTSTANDING_CONFIRM', task_name: '核定未履行金额', task_type: 'REVIEW', task_category: '债务核算', required_flag: true, sort_no: 40, owner_role_code: 'LEAD_LAWYER', default_due_days: 2 },
    { main_status_code: 'PRE_EXECUTION', task_code: 'PRE_EXEC_JURISDICTION_CONFIRM', task_name: '确定执行管辖法院', task_type: 'REVIEW', task_category: '管辖确认', required_flag: true, sort_no: 50, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 2 },
    { main_status_code: 'PRE_EXECUTION', task_code: 'PRE_EXEC_ASSET_CLUE_SORT', task_name: '梳理财产线索', task_type: 'INVESTIGATION', task_category: '财产调查', required_flag: true, sort_no: 60, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 5 },
    { main_status_code: 'PRE_EXECUTION', task_code: 'PRE_EXEC_MATERIAL_PREPARE', task_name: '准备申请执行材料', task_type: 'PREPARE', task_category: '材料准备', required_flag: true, sort_no: 70, owner_role_code: 'ASSISTANT', default_due_days: 3 },
    { main_status_code: 'PRE_EXECUTION', task_code: 'PRE_EXEC_STRATEGY_FORM', task_name: '形成申请执行方案', task_type: 'STRATEGY', task_category: '执行策略', required_flag: true, sort_no: 80, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 2 },
    { main_status_code: 'EXECUTION_APPLICATION', task_code: 'EXEC_APPLY_SUBMIT', task_name: '提交申请执行', task_type: 'SUBMISSION', task_category: '立案提交', required_flag: true, sort_no: 10, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 1 },
    { main_status_code: 'EXECUTION_APPLICATION', task_code: 'EXEC_APPLY_REVIEW_FOLLOW', task_name: '跟踪立案审查', task_type: 'FOLLOW_UP', task_category: '立案推进', required_flag: true, sort_no: 20, owner_role_code: 'ASSISTANT', default_due_days: 5 },
    { main_status_code: 'EXECUTION_APPLICATION', task_code: 'EXEC_APPLY_SUPPLEMENT', task_name: '处理补正要求', task_type: 'PREPARE', task_category: '补正处理', required_flag: false, sort_no: 30, owner_role_code: 'ASSISTANT', default_due_days: 3 },
    { main_status_code: 'EXECUTION_APPLICATION', task_code: 'EXEC_APPLY_ACCEPTANCE_FOLLOW', task_name: '跟踪受理/分案结果', task_type: 'FOLLOW_UP', task_category: '立案推进', required_flag: true, sort_no: 40, owner_role_code: 'ASSISTANT', default_due_days: 3 },
    { main_status_code: 'EXECUTION_APPLICATION', task_code: 'EXEC_APPLY_RESULT_NOTICE', task_name: '反馈申请执行结果', task_type: 'COMMUNICATION', task_category: '客户反馈', required_flag: true, sort_no: 50, owner_role_code: 'LEAD_LAWYER', default_due_days: 1 },
    { main_status_code: 'FIRST_ENFORCEMENT', task_code: 'FIRST_EXEC_COURT_CONNECT', task_name: '承办法官对接', task_type: 'COURT_ACTION', task_category: '执行推进', required_flag: true, sort_no: 10, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 2 },
    { main_status_code: 'FIRST_ENFORCEMENT', task_code: 'FIRST_EXEC_ONLINE_CONTROL', task_name: '网络查控跟进', task_type: 'INVESTIGATION', task_category: '财产调查', required_flag: true, sort_no: 20, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 3 },
    { main_status_code: 'FIRST_ENFORCEMENT', task_code: 'FIRST_EXEC_CONTROL_MEASURE', task_name: '查封冻结扣押推动', task_type: 'COURT_ACTION', task_category: '财产控制', required_flag: true, sort_no: 30, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 5 },
    { main_status_code: 'FIRST_ENFORCEMENT', task_code: 'FIRST_EXEC_PUNISH_MEASURE', task_name: '限高失信推动', task_type: 'COURT_ACTION', task_category: '惩戒措施', required_flag: false, sort_no: 40, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 3 },
    { main_status_code: 'FIRST_ENFORCEMENT', task_code: 'FIRST_EXEC_DISPOSAL_PUSH', task_name: '评估拍卖变卖推进', task_type: 'COURT_ACTION', task_category: '财产处置', required_flag: false, sort_no: 50, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 10 },
    { main_status_code: 'FIRST_ENFORCEMENT', task_code: 'FIRST_EXEC_SUBJECT_CHANGE_EVAL', task_name: '追加/变更主体研判', task_type: 'STRATEGY', task_category: '主体扩张', required_flag: false, sort_no: 60, owner_role_code: 'LEAD_LAWYER', default_due_days: 5 },
    { main_status_code: 'FIRST_ENFORCEMENT', task_code: 'FIRST_EXEC_SETTLEMENT_FOLLOW', task_name: '执行和解跟进', task_type: 'COMMUNICATION', task_category: '执行和解', required_flag: false, sort_no: 70, owner_role_code: 'LEAD_LAWYER', default_due_days: 5 },
    { main_status_code: 'FIRST_ENFORCEMENT', task_code: 'FIRST_EXEC_BLOCK_STATUS_TRACK', task_name: '中止/暂缓原因跟踪', task_type: 'FOLLOW_UP', task_category: '阻断管理', required_flag: false, sort_no: 80, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 3 },
    { main_status_code: 'FIRST_ENFORCEMENT', task_code: 'FIRST_EXEC_TERMINATION_RISK_EVAL', task_name: '终本风险评估', task_type: 'RISK_CONTROL', task_category: '终本评估', required_flag: true, sort_no: 90, owner_role_code: 'LEAD_LAWYER', default_due_days: 3 },
    { main_status_code: 'POST_TERMINATION_THIS_TIME_MANAGING', task_code: 'POST_TERM_THIS_RECORD', task_name: '录入终本裁定', task_type: 'REVIEW', task_category: '终本管理', required_flag: true, sort_no: 10, owner_role_code: 'ASSISTANT', default_due_days: 1 },
    { main_status_code: 'POST_TERMINATION_THIS_TIME_MANAGING', task_code: 'POST_TERM_THIS_PLAN', task_name: '建立终本续管计划', task_type: 'STRATEGY', task_category: '续管计划', required_flag: true, sort_no: 20, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 2 },
    { main_status_code: 'POST_TERMINATION_THIS_TIME_MANAGING', task_code: 'POST_TERM_THIS_ASSET_REVIEW', task_name: '定期复查财产线索', task_type: 'INVESTIGATION', task_category: '财产复查', required_flag: true, sort_no: 30, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 180 },
    { main_status_code: 'POST_TERMINATION_THIS_TIME_MANAGING', task_code: 'POST_TERM_THIS_NEW_CLUE_FOLLOW', task_name: '跟踪申请人补充线索', task_type: 'FOLLOW_UP', task_category: '线索跟进', required_flag: false, sort_no: 40, owner_role_code: 'ASSISTANT', default_due_days: 30 },
    { main_status_code: 'POST_TERMINATION_THIS_TIME_MANAGING', task_code: 'POST_TERM_THIS_RESTORE_EVAL', task_name: '评估恢复执行条件', task_type: 'STRATEGY', task_category: '恢复评估', required_flag: true, sort_no: 50, owner_role_code: 'LEAD_LAWYER', default_due_days: 30 },
    { main_status_code: 'POST_TERMINATION_THIS_TIME_MANAGING', task_code: 'POST_TERM_THIS_RESTORE_PREP', task_name: '准备恢复执行申请', task_type: 'PREPARE', task_category: '恢复准备', required_flag: false, sort_no: 60, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 5 },
    { main_status_code: 'RESTORED_ENFORCEMENT', task_code: 'RESTORE_EXEC_SUBMIT', task_name: '提交恢复执行申请', task_type: 'SUBMISSION', task_category: '恢复立案', required_flag: true, sort_no: 10, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 1 },
    { main_status_code: 'RESTORED_ENFORCEMENT', task_code: 'RESTORE_EXEC_FILING_FOLLOW', task_name: '跟踪恢复立案', task_type: 'FOLLOW_UP', task_category: '恢复立案', required_flag: true, sort_no: 20, owner_role_code: 'ASSISTANT', default_due_days: 5 },
    { main_status_code: 'RESTORED_ENFORCEMENT', task_code: 'RESTORE_EXEC_CLUE_UPDATE', task_name: '更新财产线索', task_type: 'INVESTIGATION', task_category: '线索更新', required_flag: true, sort_no: 30, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 5 },
    { main_status_code: 'RESTORED_ENFORCEMENT', task_code: 'RESTORE_EXEC_CONTROL_RESTART', task_name: '重新发起查控', task_type: 'COURT_ACTION', task_category: '查控推进', required_flag: true, sort_no: 40, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 3 },
    { main_status_code: 'RESTORED_ENFORCEMENT', task_code: 'RESTORE_EXEC_DISPOSAL_PUSH', task_name: '推动恢复后处置', task_type: 'COURT_ACTION', task_category: '财产处置', required_flag: false, sort_no: 50, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 10 },
    { main_status_code: 'RESTORED_ENFORCEMENT', task_code: 'RESTORE_EXEC_BLOCK_TRACK', task_name: '跟踪恢复后中止/暂缓', task_type: 'FOLLOW_UP', task_category: '阻断管理', required_flag: false, sort_no: 60, owner_role_code: 'EXECUTION_LAWYER', default_due_days: 3 },
    { main_status_code: 'RESTORED_ENFORCEMENT', task_code: 'RESTORE_EXEC_TERM_RISK_EVAL', task_name: '评估再次终本风险', task_type: 'RISK_CONTROL', task_category: '风险评估', required_flag: true, sort_no: 70, owner_role_code: 'LEAD_LAWYER', default_due_days: 3 },
    { main_status_code: 'POST_TERMINATED_EXECUTION', task_code: 'POST_TERM_EXEC_RECORD', task_name: '录入终结执行裁定', task_type: 'REVIEW', task_category: '结案录入', required_flag: true, sort_no: 10, owner_role_code: 'ASSISTANT', default_due_days: 1 },
    { main_status_code: 'POST_TERMINATED_EXECUTION', task_code: 'POST_TERM_EXEC_REASON', task_name: '填写终结执行原因', task_type: 'REVIEW', task_category: '原因归档', required_flag: true, sort_no: 20, owner_role_code: 'LEAD_LAWYER', default_due_days: 1 },
    { main_status_code: 'POST_TERMINATED_EXECUTION', task_code: 'POST_TERM_EXEC_CLIENT_NOTICE', task_name: '向客户说明结果', task_type: 'COMMUNICATION', task_category: '客户反馈', required_flag: true, sort_no: 30, owner_role_code: 'LEAD_LAWYER', default_due_days: 2 },
    { main_status_code: 'POST_TERMINATED_EXECUTION', task_code: 'POST_TERM_EXEC_REMEDY_EVAL', task_name: '评估后续救济可能', task_type: 'STRATEGY', task_category: '救济评估', required_flag: false, sort_no: 40, owner_role_code: 'LEAD_LAWYER', default_due_days: 3 },
    { main_status_code: 'POST_TERMINATED_EXECUTION', task_code: 'POST_TERM_EXEC_ARCHIVE', task_name: '完成归档', task_type: 'ARCHIVE', task_category: '归档管理', required_flag: true, sort_no: 50, owner_role_code: 'CASE_MANAGER', default_due_days: 3 },
    { main_status_code: 'POST_TERMINATED_EXECUTION', task_code: 'POST_TERM_EXEC_REVIEW', task_name: '完成结案复盘', task_type: 'STRATEGY', task_category: '项目复盘', required_flag: false, sort_no: 60, owner_role_code: 'PARTNER', default_due_days: 5 }
  ],
  transitionRules: [
    { from_main_status_code: 'PRE_PROCEDURE_NOT_STARTED', to_main_status_code: 'PRE_PROCEDURE_ONGOING', block_mode: 'SOFT', required_task_codes: ['PRE_START_REVIEW', 'PRE_PROCEDURE_PATH_DECISION'], required_field_rules: [], message_template: '请先完成接案审查与前置程序路径决策' },
    { from_main_status_code: 'PRE_PROCEDURE_ONGOING', to_main_status_code: 'PRE_EXECUTION', block_mode: 'HARD', required_task_codes: ['PROC_EXECUTION_HANDOVER_PREP'], required_field_rules: [], message_template: '请先完成执行衔接准备' },
    { from_main_status_code: 'PRE_EXECUTION', to_main_status_code: 'EXECUTION_APPLICATION', block_mode: 'HARD', required_task_codes: ['PRE_EXEC_BASIS_CHECK', 'PRE_EXEC_MATERIAL_PREPARE'], required_field_rules: [], message_template: '请先完成执行依据核验和申请执行材料准备' },
    { from_main_status_code: 'EXECUTION_APPLICATION', to_main_status_code: 'FIRST_ENFORCEMENT', block_mode: 'HARD', required_task_codes: ['EXEC_APPLY_SUBMIT', 'EXEC_APPLY_ACCEPTANCE_FOLLOW'], required_field_rules: [], message_template: '请先完成申请执行提交与受理结果跟踪' },
    { from_main_status_code: 'FIRST_ENFORCEMENT', to_main_status_code: 'POST_TERMINATION_THIS_TIME_MANAGING', block_mode: 'SOFT', required_task_codes: ['FIRST_EXEC_TERMINATION_RISK_EVAL'], required_field_rules: [], message_template: '建议先完成终本风险评估' },
    { from_main_status_code: 'POST_TERMINATION_THIS_TIME_MANAGING', to_main_status_code: 'RESTORED_ENFORCEMENT', block_mode: 'HARD', required_task_codes: ['POST_TERM_THIS_RESTORE_EVAL'], required_field_rules: [], message_template: '请先完成恢复执行条件评估' },
    { from_main_status_code: 'RESTORED_ENFORCEMENT', to_main_status_code: 'POST_TERMINATION_THIS_TIME_MANAGING', block_mode: 'SOFT', required_task_codes: ['RESTORE_EXEC_TERM_RISK_EVAL'], required_field_rules: [], message_template: '建议先完成再次终本风险评估' },
    { from_main_status_code: 'FIRST_ENFORCEMENT', to_main_status_code: 'POST_TERMINATED_EXECUTION', block_mode: 'HARD', required_task_codes: [], required_field_rules: [{ field: 'terminationReasonCode', required: true }], message_template: '终结执行前必须填写终结执行原因' },
    { from_main_status_code: 'RESTORED_ENFORCEMENT', to_main_status_code: 'POST_TERMINATED_EXECUTION', block_mode: 'HARD', required_task_codes: [], required_field_rules: [{ field: 'terminationReasonCode', required: true }], message_template: '终结执行前必须填写终结执行原因' }
  ]
};