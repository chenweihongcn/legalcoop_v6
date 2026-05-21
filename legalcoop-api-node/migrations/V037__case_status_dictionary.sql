-- ═══════════════════════════════════════════════════════════════
-- V037: 案件状态字典域
-- 用于承载案件主状态、律师介入阶段及辅助状态字段字典
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS tenant_app.case_status_dict (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id VARCHAR(64) NOT NULL,
  dict_type VARCHAR(64) NOT NULL,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(128) NOT NULL,
  description TEXT,
  mapping_code VARCHAR(64),
  sort_order INT NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'uk_case_status_dict_tenant_type_code'
      AND conrelid = 'tenant_app.case_status_dict'::regclass
  ) THEN
    ALTER TABLE tenant_app.case_status_dict
      ADD CONSTRAINT uk_case_status_dict_tenant_type_code UNIQUE (tenant_id, dict_type, code);
  END IF;
END $$;

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_status_dict_tenant_type_sort  
    ON tenant_app.case_status_dict (tenant_id, dict_type, sort_order, status);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V037__case_status_dictionary.sql] CREATE INDEX IF NOT EXISTS idx_case_status_dict_tenant_type_: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION tenant_app.trg_set_case_status_dict_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_case_status_dict_updated_at ON tenant_app.case_status_dict;
CREATE TRIGGER set_case_status_dict_updated_at
BEFORE UPDATE ON tenant_app.case_status_dict
FOR EACH ROW EXECUTE FUNCTION tenant_app.trg_set_case_status_dict_updated_at();

WITH tenant_source AS (
  SELECT DISTINCT tenant_id FROM tenant_app.tenant_users WHERE tenant_id IS NOT NULL
  UNION
  SELECT DISTINCT tenant_id FROM tenant_app.cases WHERE tenant_id IS NOT NULL
), seed_items AS (
  SELECT * FROM (VALUES
    ('MAIN_STATUS','PRE_PROCEDURE_NOT_STARTED','前置程序启动前','已收案或已跟进，但尚未正式启动前置程序',NULL,10),
    ('MAIN_STATUS','PRE_PROCEDURE_ONGOING','前置程序进行中','已经进入诉讼、仲裁、支付令、司法确认等前置法律程序',NULL,20),
    ('MAIN_STATUS','PRE_EXECUTION','申请执行前','已具备或基本具备执行依据，尚未正式提交申请执行材料',NULL,30),
    ('MAIN_STATUS','EXECUTION_APPLICATION','申请执行中','已提交申请执行材料，处于审查、补正、受理、立案过程中',NULL,40),
    ('MAIN_STATUS','FIRST_ENFORCEMENT','首次执行中','案件第一次进入法院执行实施程序',NULL,50),
    ('MAIN_STATUS','POST_TERMINATION_THIS_TIME_MANAGING','终本续管中','案件已终结本次执行程序，进入终本后持续管理阶段',NULL,60),
    ('MAIN_STATUS','RESTORED_ENFORCEMENT','恢复执行中','案件在终本后或其他法定条件具备后再次进入执行实施程序',NULL,70),
    ('MAIN_STATUS','POST_TERMINATED_EXECUTION','终结执行后','案件已以终结执行方式退出执行主线，进入结案后阶段',NULL,80),

    ('LAWYER_ENTRY_STAGE','PRE_PROCEDURE_NOT_STARTED_ENTRY','前置程序启动前介入','律师在前置程序启动前介入','PRE_PROCEDURE_NOT_STARTED',10),
    ('LAWYER_ENTRY_STAGE','PRE_PROCEDURE_ONGOING_ENTRY','前置程序进行中介入','律师在前置程序进行中介入','PRE_PROCEDURE_ONGOING',20),
    ('LAWYER_ENTRY_STAGE','PRE_EXECUTION_ENTRY','申请执行前介入','律师在申请执行前介入','PRE_EXECUTION',30),
    ('LAWYER_ENTRY_STAGE','EXECUTION_APPLICATION_ENTRY','申请执行中介入','律师在申请执行中介入','EXECUTION_APPLICATION',40),
    ('LAWYER_ENTRY_STAGE','FIRST_ENFORCEMENT_ENTRY','首次执行中介入','律师在首次执行中介入','FIRST_ENFORCEMENT',50),
    ('LAWYER_ENTRY_STAGE','POST_TERMINATION_THIS_TIME_MANAGING_ENTRY','终本续管中介入','律师在终本续管阶段介入','POST_TERMINATION_THIS_TIME_MANAGING',60),
    ('LAWYER_ENTRY_STAGE','RESTORED_ENFORCEMENT_ENTRY','恢复执行中介入','律师在恢复执行阶段介入','RESTORED_ENFORCEMENT',70),
    ('LAWYER_ENTRY_STAGE','POST_TERMINATED_EXECUTION_ENTRY','终结执行后介入','律师在终结执行后阶段介入','POST_TERMINATED_EXECUTION',80),

    ('PRE_PROCEDURE_TYPE','CIVIL_LITIGATION','民事诉讼','前置程序类型：民事诉讼',NULL,10),
    ('PRE_PROCEDURE_TYPE','ADMIN_LITIGATION','行政诉讼','前置程序类型：行政诉讼',NULL,20),
    ('PRE_PROCEDURE_TYPE','CRIMINAL_LITIGATION','刑事诉讼','前置程序类型：刑事诉讼',NULL,30),
    ('PRE_PROCEDURE_TYPE','LABOR_ARBITRATION','劳动仲裁','前置程序类型：劳动仲裁',NULL,40),
    ('PRE_PROCEDURE_TYPE','COMMERCIAL_ARBITRATION','民商事仲裁','前置程序类型：民商事仲裁',NULL,50),
    ('PRE_PROCEDURE_TYPE','PAYMENT_ORDER','支付令','前置程序类型：支付令',NULL,60),
    ('PRE_PROCEDURE_TYPE','JUDICIAL_CONFIRMATION','司法确认','前置程序类型：司法确认',NULL,70),
    ('PRE_PROCEDURE_TYPE','SECURITY_REALIZATION','实现担保物权','前置程序类型：实现担保物权',NULL,80),
    ('PRE_PROCEDURE_TYPE','OTHER_PROCEDURE','其他程序','前置程序类型：其他程序',NULL,90),

    ('EXECUTION_PROGRESS_STATUS','NORMAL','正常','执行推进状态：正常',NULL,10),
    ('EXECUTION_PROGRESS_STATUS','SUSPENDED','中止执行','执行推进状态：中止执行',NULL,20),
    ('EXECUTION_PROGRESS_STATUS','STAYED','暂缓执行','执行推进状态：暂缓执行',NULL,30),

    ('EXECUTION_CLOSE_TYPE','TERMINATED_THIS_TIME','终本','执行结案类型：终结本次执行程序',NULL,10),
    ('EXECUTION_CLOSE_TYPE','TERMINATED_EXECUTION','终结执行','执行结案类型：终结执行',NULL,20),
    ('EXECUTION_CLOSE_TYPE','EXECUTED_COMPLETE','执行完毕','执行结案类型：执行完毕',NULL,30),
    ('EXECUTION_CLOSE_TYPE','ADMINISTRATIVE_CLOSED','销案','执行结案类型：销案',NULL,40),
    ('EXECUTION_CLOSE_TYPE','NON_ENFORCEMENT','不予执行','执行结案类型：不予执行',NULL,50),
    ('EXECUTION_CLOSE_TYPE','APPLICATION_REJECTED','驳回申请','执行结案类型：驳回申请',NULL,60),

    ('TERMINATION_REASON','SETTLEMENT_WITHDRAWAL','因执行和解撤回','终结执行原因：因执行和解撤回',NULL,10),
    ('TERMINATION_REASON','APPLICANT_WITHDRAWAL','申请人主动撤回','终结执行原因：申请人主动撤回',NULL,20),
    ('TERMINATION_REASON','LEGAL_BASIS_REVOKED','据以执行文书被撤销','终结执行原因：据以执行文书被撤销',NULL,30),
    ('TERMINATION_REASON','DEBTOR_DEAD_NO_ESTATE','被执行人死亡且无遗产无义务承担人','终结执行原因：被执行人死亡且无遗产无义务承担人',NULL,40),
    ('TERMINATION_REASON','OTHER_STATUTORY_REASON','其他法定原因','终结执行原因：其他法定原因',NULL,50)
  ) AS t(dict_type, code, name, description, mapping_code, sort_order)
)
INSERT INTO tenant_app.case_status_dict (tenant_id, dict_type, code, name, description, mapping_code, sort_order, status, built_in)
SELECT ts.tenant_id, si.dict_type, si.code, si.name, si.description, si.mapping_code, si.sort_order, 'ENABLED', TRUE
FROM tenant_source ts
CROSS JOIN seed_items si
ON CONFLICT (tenant_id, dict_type, code) DO NOTHING;

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.case_status_dict TO legalcoop;