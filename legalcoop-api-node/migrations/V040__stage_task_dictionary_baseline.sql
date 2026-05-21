-- ═══════════════════════════════════════════════════════════════
-- V040: 阶段字段/事项模板/流转规则基线 + 阶段字典新口径同步
-- 注意：本文件中的旧阶段码仅用于历史数据映射迁移，不是运行时新口径来源。
-- 任何新增种子或脚本请直接使用新 8 主状态码，避免回灌旧体系。
-- ═══════════════════════════════════════════════════════════════

DO $$
BEGIN
  -- 扩展案件状态字典类型以承载事项相关枚举
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'tenant_app' AND table_name = 'case_status_dict' AND column_name = 'dict_type'
  ) THEN
    -- no-op: 由应用层校验 dict_type，表层不做枚举约束
    NULL;
  END IF;
END $$;

WITH stage_mapping AS (
  SELECT * FROM (VALUES
    ('CONSULTATION_ASSESSMENT', 'PRE_PROCEDURE_NOT_STARTED', '前置程序启动前', 10, '已接案或已开始跟进，但尚未正式启动诉讼、仲裁、支付令、司法确认等程序', '#64748b'),
    ('PRE_LITIGATION', 'PRE_PROCEDURE_ONGOING', '前置程序进行中', 20, '已进入诉讼、仲裁、支付令、司法确认、实现担保物权等前置程序', '#2563eb'),
    ('IN_LITIGATION_ARBITRATION', 'PRE_EXECUTION', '申请执行前', 30, '已具备或基本具备执行依据，尚未正式提交申请执行材料', '#0ea5e9'),
    ('EFFECTIVE_INSTRUMENT', 'EXECUTION_APPLICATION', '申请执行中', 40, '已提交申请执行材料，处于审查、补正、受理、立案过程中', '#14b8a6'),
    ('BEFORE_ENFORCEMENT_FILING', 'FIRST_ENFORCEMENT', '首次执行中', 50, '案件第一次进入法院执行实施程序', '#10b981'),
    ('IN_ENFORCEMENT', 'POST_TERMINATION_THIS_TIME_MANAGING', '终本续管中', 60, '案件已终结本次执行程序，进入终本后持续管理、线索复查、恢复执行准备阶段', '#f59e0b'),
    ('POST_TERMINATION', 'RESTORED_ENFORCEMENT', '恢复执行中', 70, '案件在终本后或其他法定条件具备后，再次进入执行实施程序', '#ef4444'),
    ('RESUME_ENFORCEMENT', 'POST_TERMINATED_EXECUTION', '终结执行后', 80, '案件已以终结执行方式退出执行主线，进入结案后复核、归档、救济评估阶段', '#7c3aed')
  ) AS t(old_code, new_code, new_name, sort_order, description, color)
)
-- 1) 回写旧阶段引用
UPDATE tenant_app.stage_experience_items sei
SET stage_code = sm.new_code
FROM stage_mapping sm
WHERE sei.stage_code = sm.old_code;

WITH stage_mapping AS (
  SELECT * FROM (VALUES
    ('CONSULTATION_ASSESSMENT', 'PRE_PROCEDURE_NOT_STARTED'),
    ('PRE_LITIGATION', 'PRE_PROCEDURE_ONGOING'),
    ('IN_LITIGATION_ARBITRATION', 'PRE_EXECUTION'),
    ('EFFECTIVE_INSTRUMENT', 'EXECUTION_APPLICATION'),
    ('BEFORE_ENFORCEMENT_FILING', 'FIRST_ENFORCEMENT'),
    ('IN_ENFORCEMENT', 'POST_TERMINATION_THIS_TIME_MANAGING'),
    ('POST_TERMINATION', 'RESTORED_ENFORCEMENT'),
    ('RESUME_ENFORCEMENT', 'POST_TERMINATED_EXECUTION')
  ) AS t(old_code, new_code)
)
UPDATE tenant_app.stage_gate_dict sg
SET from_stage_code = sm.new_code
FROM stage_mapping sm
WHERE sg.from_stage_code = sm.old_code;

WITH stage_mapping AS (
  SELECT * FROM (VALUES
    ('CONSULTATION_ASSESSMENT', 'PRE_PROCEDURE_NOT_STARTED'),
    ('PRE_LITIGATION', 'PRE_PROCEDURE_ONGOING'),
    ('IN_LITIGATION_ARBITRATION', 'PRE_EXECUTION'),
    ('EFFECTIVE_INSTRUMENT', 'EXECUTION_APPLICATION'),
    ('BEFORE_ENFORCEMENT_FILING', 'FIRST_ENFORCEMENT'),
    ('IN_ENFORCEMENT', 'POST_TERMINATION_THIS_TIME_MANAGING'),
    ('POST_TERMINATION', 'RESTORED_ENFORCEMENT'),
    ('RESUME_ENFORCEMENT', 'POST_TERMINATED_EXECUTION')
  ) AS t(old_code, new_code)
)
UPDATE tenant_app.stage_gate_dict sg
SET to_stage_code = sm.new_code
FROM stage_mapping sm
WHERE sg.to_stage_code = sm.old_code;

DO $$
DECLARE
  mappings RECORD;
BEGIN
  FOR mappings IN
    SELECT * FROM (VALUES
      ('CONSULTATION_ASSESSMENT', 'PRE_PROCEDURE_NOT_STARTED'),
      ('PRE_LITIGATION', 'PRE_PROCEDURE_ONGOING'),
      ('IN_LITIGATION_ARBITRATION', 'PRE_EXECUTION'),
      ('EFFECTIVE_INSTRUMENT', 'EXECUTION_APPLICATION'),
      ('BEFORE_ENFORCEMENT_FILING', 'FIRST_ENFORCEMENT'),
      ('IN_ENFORCEMENT', 'POST_TERMINATION_THIS_TIME_MANAGING'),
      ('POST_TERMINATION', 'RESTORED_ENFORCEMENT'),
      ('RESUME_ENFORCEMENT', 'POST_TERMINATED_EXECUTION')
    ) AS x(old_code, new_code)
  LOOP
    BEGIN
      EXECUTE 'UPDATE tenant_app.cases SET stage_code = $1 WHERE stage_code = $2' USING mappings.new_code, mappings.old_code;
      EXECUTE 'UPDATE tenant_app.cases SET process_entry_stage = $1 WHERE process_entry_stage = $2' USING mappings.new_code, mappings.old_code;
      EXECUTE 'UPDATE tenant_app.cases SET current_stage = $1 WHERE current_stage = $2' USING mappings.new_code, mappings.old_code;
    EXCEPTION WHEN undefined_column THEN
      NULL;
    END;
  END LOOP;
END $$;

-- 2) 同步 stage_dict 为新 8 主状态口径
WITH tenant_source AS (
  SELECT DISTINCT tenant_id FROM tenant_app.tenant_users WHERE tenant_id IS NOT NULL
  UNION
  SELECT DISTINCT tenant_id FROM tenant_app.cases WHERE tenant_id IS NOT NULL
  UNION
  SELECT 'T-GMGEKD'
), seed_items AS (
  SELECT * FROM (VALUES
    ('PRE_PROCEDURE_NOT_STARTED', '前置程序启动前', 10, '已接案或已开始跟进，但尚未正式启动诉讼、仲裁、支付令、司法确认等程序', '#64748b'),
    ('PRE_PROCEDURE_ONGOING', '前置程序进行中', 20, '已进入诉讼、仲裁、支付令、司法确认、实现担保物权等前置程序', '#2563eb'),
    ('PRE_EXECUTION', '申请执行前', 30, '已具备或基本具备执行依据，尚未正式提交申请执行材料', '#0ea5e9'),
    ('EXECUTION_APPLICATION', '申请执行中', 40, '已提交申请执行材料，处于审查、补正、受理、立案过程中', '#14b8a6'),
    ('FIRST_ENFORCEMENT', '首次执行中', 50, '案件第一次进入法院执行实施程序', '#10b981'),
    ('POST_TERMINATION_THIS_TIME_MANAGING', '终本续管中', 60, '案件已终结本次执行程序，进入终本后持续管理、线索复查、恢复执行准备阶段', '#f59e0b'),
    ('RESTORED_ENFORCEMENT', '恢复执行中', 70, '案件在终本后或其他法定条件具备后，再次进入执行实施程序', '#ef4444'),
    ('POST_TERMINATED_EXECUTION', '终结执行后', 80, '案件已以终结执行方式退出执行主线，进入结案后复核、归档、救济评估阶段', '#7c3aed')
  ) AS t(code, name, sort_order, description, color)
)
INSERT INTO tenant_app.stage_dict (tenant_id, code, name, sort_order, status, description, color, built_in)
SELECT ts.tenant_id, si.code, si.name, si.sort_order, 'ENABLED', si.description, si.color, TRUE
FROM tenant_source ts
CROSS JOIN seed_items si
ON CONFLICT (tenant_id, code) DO UPDATE
SET name = EXCLUDED.name,
    sort_order = EXCLUDED.sort_order,
    status = 'ENABLED',
    description = EXCLUDED.description,
    color = EXCLUDED.color,
    built_in = TRUE,
    updated_at = NOW();

-- 清理旧阶段码，确保 stage_dict 保持新口径唯一真源
DELETE FROM tenant_app.stage_dict
WHERE code IN (
  'CONSULTATION_ASSESSMENT','PRE_LITIGATION','IN_LITIGATION_ARBITRATION','EFFECTIVE_INSTRUMENT',
  'BEFORE_ENFORCEMENT_FILING','IN_ENFORCEMENT','POST_TERMINATION','RESUME_ENFORCEMENT'
);

-- 3) 8 主状态业务字段 schema 基线
WITH tenant_source AS (
  SELECT DISTINCT tenant_id FROM tenant_app.tenant_users WHERE tenant_id IS NOT NULL
  UNION
  SELECT DISTINCT tenant_id FROM tenant_app.cases WHERE tenant_id IS NOT NULL
), seed_items AS (
  SELECT * FROM (VALUES
    ('PRE_PROCEDURE_NOT_STARTED', 1, $$
      {"version":1,"mainStatusCode":"PRE_PROCEDURE_NOT_STARTED","fields":[
        {"fieldCode":"case_source_type","fieldName":"案源类型","dataType":"STRING","required":false,"sortNo":10},
        {"fieldCode":"entrust_signed_flag","fieldName":"是否已签委托","dataType":"BOOLEAN","required":false,"sortNo":20},
        {"fieldCode":"entrust_sign_date","fieldName":"委托签约日期","dataType":"DATE","required":false,"sortNo":30},
        {"fieldCode":"client_contact_status","fieldName":"客户沟通状态","dataType":"STRING","required":false,"sortNo":40},
        {"fieldCode":"debtor_basic_clear_flag","fieldName":"债务人基础信息是否清楚","dataType":"BOOLEAN","required":false,"sortNo":50},
        {"fieldCode":"claim_amount","fieldName":"债权金额","dataType":"DECIMAL","required":false,"sortNo":60},
        {"fieldCode":"interest_rule_text","fieldName":"利息约定","dataType":"TEXT","required":false,"sortNo":70},
        {"fieldCode":"guarantee_flag","fieldName":"是否有担保","dataType":"BOOLEAN","required":false,"sortNo":80},
        {"fieldCode":"guarantee_type","fieldName":"担保类型","dataType":"STRING","required":false,"sortNo":90},
        {"fieldCode":"limitation_risk_flag","fieldName":"是否存在时效风险","dataType":"BOOLEAN","required":false,"sortNo":100},
        {"fieldCode":"emergency_flag","fieldName":"是否紧急","dataType":"BOOLEAN","required":false,"sortNo":110},
        {"fieldCode":"pre_action_plan","fieldName":"前置程序启动方案","dataType":"TEXT","required":false,"sortNo":120},
        {"fieldCode":"expected_pre_procedure_type","fieldName":"预计前置程序类型","dataType":"ENUM","required":false,"dictType":"PRE_PROCEDURE_TYPE","sortNo":130},
        {"fieldCode":"expected_start_date","fieldName":"预计启动日期","dataType":"DATE","required":false,"sortNo":140}
      ],"rules":[],"ui":{}}
    $$::jsonb),
    ('PRE_PROCEDURE_ONGOING', 1, $$
      {"version":1,"mainStatusCode":"PRE_PROCEDURE_ONGOING","fields":[
        {"fieldCode":"pre_procedure_type_code","fieldName":"前置程序类型","dataType":"ENUM","required":true,"dictType":"PRE_PROCEDURE_TYPE","sortNo":10},
        {"fieldCode":"procedure_stage_code","fieldName":"程序子阶段","dataType":"STRING","required":false,"sortNo":20},
        {"fieldCode":"court_or_org_name","fieldName":"法院/仲裁机构","dataType":"STRING","required":false,"sortNo":30},
        {"fieldCode":"case_number","fieldName":"案号","dataType":"STRING","required":false,"sortNo":40},
        {"fieldCode":"filing_date","fieldName":"立案/受理日期","dataType":"DATE","required":false,"sortNo":50},
        {"fieldCode":"hearing_date","fieldName":"开庭/审理日期","dataType":"DATE","required":false,"sortNo":60},
        {"fieldCode":"preservation_flag","fieldName":"是否已保全","dataType":"BOOLEAN","required":false,"sortNo":70},
        {"fieldCode":"preservation_status","fieldName":"保全状态","dataType":"STRING","required":false,"sortNo":80},
        {"fieldCode":"service_status","fieldName":"送达状态","dataType":"STRING","required":false,"sortNo":90},
        {"fieldCode":"judgment_status","fieldName":"裁判状态","dataType":"STRING","required":false,"sortNo":100},
        {"fieldCode":"effective_expected_date","fieldName":"预计生效日期","dataType":"DATE","required":false,"sortNo":110},
        {"fieldCode":"current_procedure_note","fieldName":"当前程序说明","dataType":"TEXT","required":false,"sortNo":120}
      ],"rules":[],"ui":{}}
    $$::jsonb),
    ('PRE_EXECUTION', 1, $$
      {"version":1,"mainStatusCode":"PRE_EXECUTION","fields":[
        {"fieldCode":"execution_basis_type_code","fieldName":"执行依据类型","dataType":"STRING","required":false,"sortNo":10},
        {"fieldCode":"execution_basis_doc_no","fieldName":"执行依据文号","dataType":"STRING","required":false,"sortNo":20},
        {"fieldCode":"execution_basis_effective_date","fieldName":"执行依据生效日期","dataType":"DATE","required":false,"sortNo":30},
        {"fieldCode":"performance_deadline","fieldName":"履行期限","dataType":"DATE","required":false,"sortNo":40},
        {"fieldCode":"demand_sent_flag","fieldName":"是否已催告","dataType":"BOOLEAN","required":false,"sortNo":50},
        {"fieldCode":"demand_sent_date","fieldName":"催告日期","dataType":"DATE","required":false,"sortNo":60},
        {"fieldCode":"demand_response_status","fieldName":"对方回应状态","dataType":"STRING","required":false,"sortNo":70},
        {"fieldCode":"outstanding_principal","fieldName":"未履行本金","dataType":"DECIMAL","required":false,"sortNo":80},
        {"fieldCode":"outstanding_interest","fieldName":"未履行利息","dataType":"DECIMAL","required":false,"sortNo":90},
        {"fieldCode":"outstanding_cost","fieldName":"未履行费用","dataType":"DECIMAL","required":false,"sortNo":100},
        {"fieldCode":"target_execution_court","fieldName":"拟申请执行法院","dataType":"STRING","required":false,"sortNo":110},
        {"fieldCode":"jurisdiction_basis_text","fieldName":"管辖依据","dataType":"TEXT","required":false,"sortNo":120},
        {"fieldCode":"asset_clue_summary","fieldName":"财产线索摘要","dataType":"TEXT","required":false,"sortNo":130},
        {"fieldCode":"application_readiness_status","fieldName":"申请材料准备状态","dataType":"STRING","required":false,"sortNo":140}
      ],"rules":[],"ui":{}}
    $$::jsonb),
    ('EXECUTION_APPLICATION', 1, $$
      {"version":1,"mainStatusCode":"EXECUTION_APPLICATION","fields":[
        {"fieldCode":"execution_apply_date","fieldName":"申请执行提交日期","dataType":"DATE","required":false,"sortNo":10},
        {"fieldCode":"target_execution_court","fieldName":"申请法院","dataType":"STRING","required":false,"sortNo":20},
        {"fieldCode":"execution_filing_window","fieldName":"立案窗口/渠道","dataType":"STRING","required":false,"sortNo":30},
        {"fieldCode":"execution_material_check_status","fieldName":"材料审查状态","dataType":"STRING","required":false,"sortNo":40},
        {"fieldCode":"supplement_required_flag","fieldName":"是否要求补正","dataType":"BOOLEAN","required":false,"sortNo":50},
        {"fieldCode":"supplement_notice_date","fieldName":"补正通知日期","dataType":"DATE","required":false,"sortNo":60},
        {"fieldCode":"supplement_due_date","fieldName":"补正截止日期","dataType":"DATE","required":false,"sortNo":70},
        {"fieldCode":"supplement_finish_date","fieldName":"补正完成日期","dataType":"DATE","required":false,"sortNo":80},
        {"fieldCode":"acceptance_status","fieldName":"受理状态","dataType":"STRING","required":false,"sortNo":90},
        {"fieldCode":"acceptance_date","fieldName":"受理日期","dataType":"DATE","required":false,"sortNo":100},
        {"fieldCode":"execution_case_no","fieldName":"执行案号","dataType":"STRING","required":false,"sortNo":110},
        {"fieldCode":"filing_result_note","fieldName":"立案结果说明","dataType":"TEXT","required":false,"sortNo":120}
      ],"rules":[],"ui":{}}
    $$::jsonb),
    ('FIRST_ENFORCEMENT', 1, $$
      {"version":1,"mainStatusCode":"FIRST_ENFORCEMENT","fields":[
        {"fieldCode":"execution_case_no","fieldName":"首执案号","dataType":"STRING","required":false,"sortNo":10},
        {"fieldCode":"execution_court_name","fieldName":"执行法院","dataType":"STRING","required":false,"sortNo":20},
        {"fieldCode":"execution_filing_date","fieldName":"立案日期","dataType":"DATE","required":false,"sortNo":30},
        {"fieldCode":"executor_judge_name","fieldName":"承办法官","dataType":"STRING","required":false,"sortNo":40},
        {"fieldCode":"executor_clerk_name","fieldName":"书记员","dataType":"STRING","required":false,"sortNo":50},
        {"fieldCode":"execution_progress_status_code","fieldName":"执行推进状态","dataType":"ENUM","required":false,"dictType":"EXECUTION_PROGRESS_STATUS","sortNo":60},
        {"fieldCode":"control_measures_summary","fieldName":"查控措施摘要","dataType":"TEXT","required":false,"sortNo":70},
        {"fieldCode":"restriction_measures_summary","fieldName":"限高/失信措施摘要","dataType":"TEXT","required":false,"sortNo":80},
        {"fieldCode":"asset_disposal_status_summary","fieldName":"财产处置摘要","dataType":"TEXT","required":false,"sortNo":90},
        {"fieldCode":"distribution_status_summary","fieldName":"分配状态摘要","dataType":"TEXT","required":false,"sortNo":100},
        {"fieldCode":"unrecovered_amount","fieldName":"未实现债权金额","dataType":"DECIMAL","required":false,"sortNo":110},
        {"fieldCode":"last_followup_date","fieldName":"最近跟进日期","dataType":"DATE","required":false,"sortNo":120}
      ],"rules":[],"ui":{}}
    $$::jsonb),
    ('POST_TERMINATION_THIS_TIME_MANAGING', 1, $$
      {"version":1,"mainStatusCode":"POST_TERMINATION_THIS_TIME_MANAGING","fields":[
        {"fieldCode":"termination_this_time_date","fieldName":"终本日期","dataType":"DATE","required":false,"sortNo":10},
        {"fieldCode":"termination_this_time_doc_no","fieldName":"终本裁定文号","dataType":"STRING","required":false,"sortNo":20},
        {"fieldCode":"termination_this_time_reason","fieldName":"终本原因摘要","dataType":"TEXT","required":false,"sortNo":30},
        {"fieldCode":"unrecovered_amount","fieldName":"未执行到位金额","dataType":"DECIMAL","required":false,"sortNo":40},
        {"fieldCode":"last_property_review_date","fieldName":"最近财产复查日期","dataType":"DATE","required":false,"sortNo":50},
        {"fieldCode":"next_property_review_date","fieldName":"下次财产复查日期","dataType":"DATE","required":false,"sortNo":60},
        {"fieldCode":"new_clue_received_flag","fieldName":"是否收到新线索","dataType":"BOOLEAN","required":false,"sortNo":70},
        {"fieldCode":"restore_ready_flag","fieldName":"是否具备恢复条件","dataType":"BOOLEAN","required":false,"sortNo":80},
        {"fieldCode":"restore_barrier_note","fieldName":"恢复障碍说明","dataType":"TEXT","required":false,"sortNo":90},
        {"fieldCode":"termination_this_time_manage_note","fieldName":"终本续管说明","dataType":"TEXT","required":false,"sortNo":100}
      ],"rules":[],"ui":{}}
    $$::jsonb),
    ('RESTORED_ENFORCEMENT', 1, $$
      {"version":1,"mainStatusCode":"RESTORED_ENFORCEMENT","fields":[
        {"fieldCode":"restore_apply_date","fieldName":"恢复执行申请日期","dataType":"DATE","required":false,"sortNo":10},
        {"fieldCode":"restore_accept_date","fieldName":"恢复执行受理日期","dataType":"DATE","required":false,"sortNo":20},
        {"fieldCode":"restore_case_no","fieldName":"恢复执行案号","dataType":"STRING","required":false,"sortNo":30},
        {"fieldCode":"restore_basis_text","fieldName":"恢复依据","dataType":"TEXT","required":false,"sortNo":40},
        {"fieldCode":"restore_reason_text","fieldName":"恢复原因","dataType":"TEXT","required":false,"sortNo":50},
        {"fieldCode":"execution_progress_status_code","fieldName":"执行推进状态","dataType":"ENUM","required":false,"dictType":"EXECUTION_PROGRESS_STATUS","sortNo":60},
        {"fieldCode":"current_control_summary","fieldName":"当前查控摘要","dataType":"TEXT","required":false,"sortNo":70},
        {"fieldCode":"current_disposal_summary","fieldName":"当前处置摘要","dataType":"TEXT","required":false,"sortNo":80},
        {"fieldCode":"unrecovered_amount","fieldName":"剩余未执行金额","dataType":"DECIMAL","required":false,"sortNo":90},
        {"fieldCode":"last_followup_date","fieldName":"最近跟进日期","dataType":"DATE","required":false,"sortNo":100}
      ],"rules":[],"ui":{}}
    $$::jsonb),
    ('POST_TERMINATED_EXECUTION', 1, $$
      {"version":1,"mainStatusCode":"POST_TERMINATED_EXECUTION","fields":[
        {"fieldCode":"terminated_execution_date","fieldName":"终结执行日期","dataType":"DATE","required":false,"sortNo":10},
        {"fieldCode":"terminated_execution_doc_no","fieldName":"终结执行裁定文号","dataType":"STRING","required":false,"sortNo":20},
        {"fieldCode":"termination_reason_code","fieldName":"终结执行原因","dataType":"ENUM","required":true,"dictType":"TERMINATION_REASON","sortNo":30},
        {"fieldCode":"termination_reason_text","fieldName":"终结执行原因说明","dataType":"TEXT","required":false,"sortNo":40},
        {"fieldCode":"unrecovered_amount","fieldName":"未实现债权金额","dataType":"DECIMAL","required":false,"sortNo":50},
        {"fieldCode":"post_termination_strategy","fieldName":"后续策略","dataType":"TEXT","required":false,"sortNo":60},
        {"fieldCode":"archive_status","fieldName":"归档状态","dataType":"STRING","required":false,"sortNo":70},
        {"fieldCode":"client_notice_flag","fieldName":"是否已告知客户","dataType":"BOOLEAN","required":false,"sortNo":80},
        {"fieldCode":"post_termination_note","fieldName":"终结执行后备注","dataType":"TEXT","required":false,"sortNo":90}
      ],"rules":[],"ui":{}}
    $$::jsonb)
  ) AS t(main_status_code, schema_version, field_schema_json)
)
INSERT INTO tenant_app.stage_field_schema_dict (tenant_id, main_status_code, schema_version, field_schema_json, enabled, built_in)
SELECT ts.tenant_id, si.main_status_code, si.schema_version, si.field_schema_json, TRUE, TRUE
FROM tenant_source ts
CROSS JOIN seed_items si
ON CONFLICT (tenant_id, main_status_code, schema_version) DO UPDATE
SET field_schema_json = EXCLUDED.field_schema_json,
    enabled = TRUE,
    built_in = TRUE,
    updated_at = NOW();

-- 4) 事项模板基线（按 8 主状态）
WITH tenant_source AS (
  SELECT DISTINCT tenant_id FROM tenant_app.tenant_users WHERE tenant_id IS NOT NULL
  UNION
  SELECT DISTINCT tenant_id FROM tenant_app.cases WHERE tenant_id IS NOT NULL
), seed_items AS (
  SELECT * FROM (VALUES
    ('PRE_PROCEDURE_NOT_STARTED','PRE_START_REVIEW','初步接案审查','REVIEW','案件评估',TRUE,10,'LEAD_LAWYER',2),
    ('PRE_PROCEDURE_NOT_STARTED','PRE_EVIDENCE_CHECK','核验基础证据材料','REVIEW','证据审查',TRUE,20,'ASSISTANT',3),
    ('PRE_PROCEDURE_NOT_STARTED','PRE_CLAIM_RELATION_CHECK','核验债权债务关系','REVIEW','法律关系审查',TRUE,30,'LEAD_LAWYER',3),
    ('PRE_PROCEDURE_NOT_STARTED','PRE_LIMITATION_RISK_CHECK','评估时效与程序风险','RISK_CONTROL','风险评估',TRUE,40,'LEAD_LAWYER',2),
    ('PRE_PROCEDURE_NOT_STARTED','PRE_PROCEDURE_PATH_DECISION','确定前置程序路径','STRATEGY','路径决策',TRUE,50,'PARTNER',2),
    ('PRE_PROCEDURE_NOT_STARTED','PRE_ENGAGEMENT_PLAN','确定收费与委托方案','COMMUNICATION','商务方案',TRUE,60,'PARTNER',3),
    ('PRE_PROCEDURE_NOT_STARTED','PRE_START_DECISION','决定是否正式启动程序','STRATEGY','立项决策',TRUE,70,'PARTNER',1),

    ('PRE_PROCEDURE_ONGOING','PROC_FILING_FOLLOW','立案/受理跟进','FOLLOW_UP','程序推进',TRUE,10,'ASSISTANT',5),
    ('PRE_PROCEDURE_ONGOING','PROC_PRESERVATION_EVAL','保全方案评估','STRATEGY','保全策略',TRUE,20,'LEAD_LAWYER',2),
    ('PRE_PROCEDURE_ONGOING','PROC_PRESERVATION_APPLY','保全申请执行','SUBMISSION','保全动作',FALSE,30,'EXECUTION_LAWYER',2),
    ('PRE_PROCEDURE_ONGOING','PROC_SERVICE_FOLLOW','送达/公告跟进','FOLLOW_UP','程序推进',TRUE,40,'ASSISTANT',5),
    ('PRE_PROCEDURE_ONGOING','PROC_EVIDENCE_PREPARE','证据补充与质证准备','PREPARE','证据处理',TRUE,50,'LEAD_LAWYER',5),
    ('PRE_PROCEDURE_ONGOING','PROC_HEARING_FOLLOW','出庭/开庭跟进','COURT_ACTION','庭审推进',TRUE,60,'LEAD_LAWYER',1),
    ('PRE_PROCEDURE_ONGOING','PROC_JUDGMENT_FOLLOW','裁判结果跟进','FOLLOW_UP','裁判跟进',TRUE,70,'ASSISTANT',3),
    ('PRE_PROCEDURE_ONGOING','PROC_EFFECTIVE_FOLLOW','生效跟进','FOLLOW_UP','生效管理',TRUE,80,'ASSISTANT',5),
    ('PRE_PROCEDURE_ONGOING','PROC_EXECUTION_HANDOVER_PREP','执行衔接准备','PREPARE','执行衔接',TRUE,90,'EXECUTION_LAWYER',3),

    ('PRE_EXECUTION','PRE_EXEC_BASIS_CHECK','核验执行依据','REVIEW','执行依据审查',TRUE,10,'LEAD_LAWYER',2),
    ('PRE_EXECUTION','PRE_EXEC_PERFORMANCE_TERM_CHECK','核验履行期限','REVIEW','履行审查',TRUE,20,'ASSISTANT',1),
    ('PRE_EXECUTION','PRE_EXEC_DEMAND_SEND','发送催告/履行通知','COMMUNICATION','履行催告',FALSE,30,'ASSISTANT',1),
    ('PRE_EXECUTION','PRE_EXEC_OUTSTANDING_CONFIRM','核定未履行金额','REVIEW','债务核算',TRUE,40,'LEAD_LAWYER',2),
    ('PRE_EXECUTION','PRE_EXEC_JURISDICTION_CONFIRM','确定执行管辖法院','REVIEW','管辖确认',TRUE,50,'EXECUTION_LAWYER',2),
    ('PRE_EXECUTION','PRE_EXEC_ASSET_CLUE_SORT','梳理财产线索','INVESTIGATION','财产调查',TRUE,60,'EXECUTION_LAWYER',5),
    ('PRE_EXECUTION','PRE_EXEC_MATERIAL_PREPARE','准备申请执行材料','PREPARE','材料准备',TRUE,70,'ASSISTANT',3),
    ('PRE_EXECUTION','PRE_EXEC_STRATEGY_FORM','形成申请执行方案','STRATEGY','执行策略',TRUE,80,'EXECUTION_LAWYER',2),

    ('EXECUTION_APPLICATION','EXEC_APPLY_SUBMIT','提交申请执行','SUBMISSION','立案提交',TRUE,10,'EXECUTION_LAWYER',1),
    ('EXECUTION_APPLICATION','EXEC_APPLY_REVIEW_FOLLOW','跟踪立案审查','FOLLOW_UP','立案推进',TRUE,20,'ASSISTANT',5),
    ('EXECUTION_APPLICATION','EXEC_APPLY_SUPPLEMENT','处理补正要求','PREPARE','补正处理',FALSE,30,'ASSISTANT',3),
    ('EXECUTION_APPLICATION','EXEC_APPLY_ACCEPTANCE_FOLLOW','跟踪受理/分案结果','FOLLOW_UP','立案推进',TRUE,40,'ASSISTANT',3),
    ('EXECUTION_APPLICATION','EXEC_APPLY_RESULT_NOTICE','反馈申请执行结果','COMMUNICATION','客户反馈',TRUE,50,'LEAD_LAWYER',1),

    ('FIRST_ENFORCEMENT','FIRST_EXEC_COURT_CONNECT','承办法官对接','COURT_ACTION','执行推进',TRUE,10,'EXECUTION_LAWYER',2),
    ('FIRST_ENFORCEMENT','FIRST_EXEC_ONLINE_CONTROL','网络查控跟进','INVESTIGATION','财产调查',TRUE,20,'EXECUTION_LAWYER',3),
    ('FIRST_ENFORCEMENT','FIRST_EXEC_CONTROL_MEASURE','查封冻结扣押推动','COURT_ACTION','财产控制',TRUE,30,'EXECUTION_LAWYER',5),
    ('FIRST_ENFORCEMENT','FIRST_EXEC_PUNISH_MEASURE','限高失信推动','COURT_ACTION','惩戒措施',FALSE,40,'EXECUTION_LAWYER',3),
    ('FIRST_ENFORCEMENT','FIRST_EXEC_DISPOSAL_PUSH','评估拍卖变卖推进','COURT_ACTION','财产处置',FALSE,50,'EXECUTION_LAWYER',10),
    ('FIRST_ENFORCEMENT','FIRST_EXEC_SUBJECT_CHANGE_EVAL','追加/变更主体研判','STRATEGY','主体扩张',FALSE,60,'LEAD_LAWYER',5),
    ('FIRST_ENFORCEMENT','FIRST_EXEC_SETTLEMENT_FOLLOW','执行和解跟进','COMMUNICATION','执行和解',FALSE,70,'LEAD_LAWYER',5),
    ('FIRST_ENFORCEMENT','FIRST_EXEC_BLOCK_STATUS_TRACK','中止/暂缓原因跟踪','FOLLOW_UP','阻断管理',FALSE,80,'EXECUTION_LAWYER',3),
    ('FIRST_ENFORCEMENT','FIRST_EXEC_TERMINATION_RISK_EVAL','终本风险评估','RISK_CONTROL','终本评估',TRUE,90,'LEAD_LAWYER',3),

    ('POST_TERMINATION_THIS_TIME_MANAGING','POST_TERM_THIS_RECORD','录入终本裁定','REVIEW','终本管理',TRUE,10,'ASSISTANT',1),
    ('POST_TERMINATION_THIS_TIME_MANAGING','POST_TERM_THIS_PLAN','建立终本续管计划','STRATEGY','续管计划',TRUE,20,'EXECUTION_LAWYER',2),
    ('POST_TERMINATION_THIS_TIME_MANAGING','POST_TERM_THIS_ASSET_REVIEW','定期复查财产线索','INVESTIGATION','财产复查',TRUE,30,'EXECUTION_LAWYER',180),
    ('POST_TERMINATION_THIS_TIME_MANAGING','POST_TERM_THIS_NEW_CLUE_FOLLOW','跟踪申请人补充线索','FOLLOW_UP','线索跟进',FALSE,40,'ASSISTANT',30),
    ('POST_TERMINATION_THIS_TIME_MANAGING','POST_TERM_THIS_RESTORE_EVAL','评估恢复执行条件','STRATEGY','恢复评估',TRUE,50,'LEAD_LAWYER',30),
    ('POST_TERMINATION_THIS_TIME_MANAGING','POST_TERM_THIS_RESTORE_PREP','准备恢复执行申请','PREPARE','恢复准备',FALSE,60,'EXECUTION_LAWYER',5),

    ('RESTORED_ENFORCEMENT','RESTORE_EXEC_SUBMIT','提交恢复执行申请','SUBMISSION','恢复立案',TRUE,10,'EXECUTION_LAWYER',1),
    ('RESTORED_ENFORCEMENT','RESTORE_EXEC_FILING_FOLLOW','跟踪恢复立案','FOLLOW_UP','恢复立案',TRUE,20,'ASSISTANT',5),
    ('RESTORED_ENFORCEMENT','RESTORE_EXEC_CLUE_UPDATE','更新财产线索','INVESTIGATION','线索更新',TRUE,30,'EXECUTION_LAWYER',5),
    ('RESTORED_ENFORCEMENT','RESTORE_EXEC_CONTROL_RESTART','重新发起查控','COURT_ACTION','查控推进',TRUE,40,'EXECUTION_LAWYER',3),
    ('RESTORED_ENFORCEMENT','RESTORE_EXEC_DISPOSAL_PUSH','推动恢复后处置','COURT_ACTION','财产处置',FALSE,50,'EXECUTION_LAWYER',10),
    ('RESTORED_ENFORCEMENT','RESTORE_EXEC_BLOCK_TRACK','跟踪恢复后中止/暂缓','FOLLOW_UP','阻断管理',FALSE,60,'EXECUTION_LAWYER',3),
    ('RESTORED_ENFORCEMENT','RESTORE_EXEC_TERM_RISK_EVAL','评估再次终本风险','RISK_CONTROL','风险评估',TRUE,70,'LEAD_LAWYER',3),

    ('POST_TERMINATED_EXECUTION','POST_TERM_EXEC_RECORD','录入终结执行裁定','REVIEW','结案录入',TRUE,10,'ASSISTANT',1),
    ('POST_TERMINATED_EXECUTION','POST_TERM_EXEC_REASON','填写终结执行原因','REVIEW','原因归档',TRUE,20,'LEAD_LAWYER',1),
    ('POST_TERMINATED_EXECUTION','POST_TERM_EXEC_CLIENT_NOTICE','向客户说明结果','COMMUNICATION','客户反馈',TRUE,30,'LEAD_LAWYER',2),
    ('POST_TERMINATED_EXECUTION','POST_TERM_EXEC_REMEDY_EVAL','评估后续救济可能','STRATEGY','救济评估',FALSE,40,'LEAD_LAWYER',3),
    ('POST_TERMINATED_EXECUTION','POST_TERM_EXEC_ARCHIVE','完成归档','ARCHIVE','归档管理',TRUE,50,'CASE_MANAGER',3),
    ('POST_TERMINATED_EXECUTION','POST_TERM_EXEC_REVIEW','完成结案复盘','STRATEGY','项目复盘',FALSE,60,'PARTNER',5)
  ) AS t(main_status_code, task_code, task_name, task_type, task_category, required_flag, sort_no, owner_role_code, default_due_days)
)
INSERT INTO tenant_app.case_stage_task_template (
  tenant_id, main_status_code, task_code, task_name, task_type, task_category,
  required_flag, sort_no, owner_role_code, default_due_days, field_schema_json,
  enabled, built_in
)
SELECT ts.tenant_id, si.main_status_code, si.task_code, si.task_name, si.task_type, si.task_category,
       si.required_flag, si.sort_no, si.owner_role_code, si.default_due_days, '{}'::jsonb,
       TRUE, TRUE
FROM tenant_source ts
CROSS JOIN seed_items si
ON CONFLICT (tenant_id, main_status_code, task_code) DO UPDATE
SET task_name = EXCLUDED.task_name,
    task_type = EXCLUDED.task_type,
    task_category = EXCLUDED.task_category,
    required_flag = EXCLUDED.required_flag,
    sort_no = EXCLUDED.sort_no,
    owner_role_code = EXCLUDED.owner_role_code,
    default_due_days = EXCLUDED.default_due_days,
    enabled = TRUE,
    built_in = TRUE,
    updated_at = NOW();

-- 5) 主状态流转规则基线
WITH tenant_source AS (
  SELECT DISTINCT tenant_id FROM tenant_app.tenant_users WHERE tenant_id IS NOT NULL
  UNION
  SELECT DISTINCT tenant_id FROM tenant_app.cases WHERE tenant_id IS NOT NULL
), seed_items AS (
  SELECT * FROM (VALUES
    ('PRE_PROCEDURE_NOT_STARTED','PRE_PROCEDURE_ONGOING','SOFT','["PRE_START_REVIEW","PRE_PROCEDURE_PATH_DECISION"]'::jsonb,'[]'::jsonb,'请先完成接案审查与前置程序路径决策'),
    ('PRE_PROCEDURE_ONGOING','PRE_EXECUTION','HARD','["PROC_EXECUTION_HANDOVER_PREP"]'::jsonb,'[]'::jsonb,'请先完成执行衔接准备'),
    ('PRE_EXECUTION','EXECUTION_APPLICATION','HARD','["PRE_EXEC_BASIS_CHECK","PRE_EXEC_MATERIAL_PREPARE"]'::jsonb,'[]'::jsonb,'请先完成执行依据核验和申请执行材料准备'),
    ('EXECUTION_APPLICATION','FIRST_ENFORCEMENT','HARD','["EXEC_APPLY_SUBMIT","EXEC_APPLY_ACCEPTANCE_FOLLOW"]'::jsonb,'[]'::jsonb,'请先完成申请执行提交与受理结果跟踪'),
    ('FIRST_ENFORCEMENT','POST_TERMINATION_THIS_TIME_MANAGING','SOFT','["FIRST_EXEC_TERMINATION_RISK_EVAL"]'::jsonb,'[]'::jsonb,'建议先完成终本风险评估'),
    ('POST_TERMINATION_THIS_TIME_MANAGING','RESTORED_ENFORCEMENT','HARD','["POST_TERM_THIS_RESTORE_EVAL"]'::jsonb,'[]'::jsonb,'请先完成恢复执行条件评估'),
    ('RESTORED_ENFORCEMENT','POST_TERMINATION_THIS_TIME_MANAGING','SOFT','["RESTORE_EXEC_TERM_RISK_EVAL"]'::jsonb,'[]'::jsonb,'建议先完成再次终本风险评估'),
    ('FIRST_ENFORCEMENT','POST_TERMINATED_EXECUTION','HARD','[]'::jsonb,'[{"field":"terminationReasonCode","required":true}]'::jsonb,'终结执行前必须填写终结执行原因'),
    ('RESTORED_ENFORCEMENT','POST_TERMINATED_EXECUTION','HARD','[]'::jsonb,'[{"field":"terminationReasonCode","required":true}]'::jsonb,'终结执行前必须填写终结执行原因')
  ) AS t(from_code, to_code, block_mode, required_task_codes, required_field_rules, message_template)
)
INSERT INTO tenant_app.case_stage_transition_rule (
  tenant_id, from_main_status_code, to_main_status_code, block_mode,
  required_task_codes, required_field_rules, message_template, enabled, built_in
)
SELECT ts.tenant_id, si.from_code, si.to_code, si.block_mode,
       si.required_task_codes, si.required_field_rules, si.message_template, TRUE, TRUE
FROM tenant_source ts
CROSS JOIN seed_items si
ON CONFLICT (tenant_id, from_main_status_code, to_main_status_code) DO UPDATE
SET block_mode = EXCLUDED.block_mode,
    required_task_codes = EXCLUDED.required_task_codes,
    required_field_rules = EXCLUDED.required_field_rules,
    message_template = EXCLUDED.message_template,
    enabled = TRUE,
    built_in = TRUE,
    updated_at = NOW();

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.stage_dict TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.stage_experience_items TO legalcoop;
GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.stage_gate_dict TO legalcoop;
