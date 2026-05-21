-- V116__platform_identity_role_dict_baseline.sql
-- Goal:
-- 1) Make identity/procedure core dictionaries available from one platform-owned source.
-- 2) Replace frontend preview-only fallbacks with platform_app baseline data.

BEGIN;

SELECT set_config('app.platform_bypass', 'true', true);

CREATE SCHEMA IF NOT EXISTS platform_app;

CREATE TABLE IF NOT EXISTS platform_app.case_status_dict (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dict_type VARCHAR(64) NOT NULL,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(128) NOT NULL,
  description TEXT,
  mapping_code VARCHAR(64),
  sort_order INT NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_platform_case_status_dict_type_code UNIQUE (dict_type, code)
);

CREATE TABLE IF NOT EXISTS platform_app.matter_dict (
  code VARCHAR(64) PRIMARY KEY,
  name VARCHAR(256) NOT NULL,
  parent_code VARCHAR(64),
  sort_order INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  description TEXT,
  built_in BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO platform_app.matter_dict (
  code, name, parent_code, sort_order, status, description, built_in
)
VALUES
  ('PERSON_NATURAL', '自然人', '__IDENTITY__:PERSON_TYPE', 10, 'ENABLED', '自然人主体', TRUE),
  ('PERSON_ENTERPRISE', '企业主体', '__IDENTITY__:PERSON_TYPE', 20, 'ENABLED', '公司/企业主体', TRUE),
  ('PERSON_ORGANIZATION', '其他组织', '__IDENTITY__:PERSON_TYPE', 30, 'ENABLED', '事业单位、社会组织等', TRUE),
  ('PERSON_GOVERNMENT', '机关单位', '__IDENTITY__:PERSON_TYPE', 40, 'ENABLED', '政府机关与行政单位', TRUE)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    parent_code = EXCLUDED.parent_code,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    description = EXCLUDED.description,
    built_in = TRUE,
    updated_at = NOW();

INSERT INTO platform_app.case_status_dict (
  dict_type, code, name, description, mapping_code, sort_order, status, built_in
)
VALUES
  ('SUBJECT_BASE_CATEGORY', 'CREDITOR_SIDE', '债权人侧', '主体归属：债权主张方', NULL, 10, 'ENABLED', TRUE),
  ('SUBJECT_BASE_CATEGORY', 'DEBTOR_SIDE', '债务人侧', '主体归属：债务承担方', NULL, 20, 'ENABLED', TRUE),
  ('SUBJECT_BASE_CATEGORY', 'RELATED_PARTY', '关联人', '主体归属：关联主体', NULL, 30, 'ENABLED', TRUE),
  ('SUBJECT_BASE_CATEGORY', 'OTHER_PARTICIPANT', '其他参与人', '主体归属：其他参与角色', NULL, 40, 'ENABLED', TRUE),

  ('MAIN_PROCEDURE_TYPE', 'EXECUTION', '执行程序', '执行主链路', NULL, 10, 'ENABLED', TRUE),
  ('MAIN_PROCEDURE_TYPE', 'LITIGATION', '诉讼程序', '诉讼主链路', NULL, 20, 'ENABLED', TRUE),
  ('MAIN_PROCEDURE_TYPE', 'ARBITRATION_NON_LIT', '仲裁/非诉程序', '仲裁与非诉主链路', NULL, 30, 'ENABLED', TRUE),
  ('MAIN_PROCEDURE_TYPE', 'EXECUTION_DERIVED', '执行衍生程序', '异议、复议、参与分配等衍生链路', NULL, 40, 'ENABLED', TRUE),

  ('SUB_PROCEDURE_TYPE', 'EXECUTION_MAIN', '执行主程序', '执行主链路对应的子程序', 'EXECUTION', 10, 'ENABLED', TRUE),
  ('SUB_PROCEDURE_TYPE', 'LITIGATION_MAIN', '诉讼程序', '诉讼主链路对应的子程序', 'LITIGATION', 20, 'ENABLED', TRUE),
  ('SUB_PROCEDURE_TYPE', 'ARBITRATION_NON_LIT_MAIN', '仲裁/非诉程序', '仲裁与非诉主链路对应的子程序', 'ARBITRATION_NON_LIT', 30, 'ENABLED', TRUE),
  ('SUB_PROCEDURE_TYPE', 'EXECUTION_DERIVED_MAIN', '执行衍生程序', '执行衍生链路对应的子程序', 'EXECUTION_DERIVED', 40, 'ENABLED', TRUE),

  ('CASE_PROCEDURE_ROLE', 'APPLICANT_EXECUTION', '申请执行人', '执行主程序角色', 'EXECUTION_MAIN', 10, 'ENABLED', TRUE),
  ('CASE_PROCEDURE_ROLE', 'PERSON_SUBJECT_TO_EXECUTION', '被执行人', '执行主程序角色', 'EXECUTION_MAIN', 20, 'ENABLED', TRUE),
  ('CASE_PROCEDURE_ROLE', 'ASSIST_EXECUTION_OBLIGOR', '协助执行义务人', '执行主程序角色', 'EXECUTION_MAIN', 30, 'ENABLED', TRUE),
  ('CASE_PROCEDURE_ROLE', 'OUTSIDER', '案外人', '执行主程序角色', 'EXECUTION_MAIN', 40, 'ENABLED', TRUE),
  ('CASE_PROCEDURE_ROLE', 'INTERESTED_PARTY', '利害关系人', '执行主程序角色', 'EXECUTION_MAIN', 50, 'ENABLED', TRUE),
  ('CASE_PROCEDURE_ROLE', 'THIRD_PARTY', '第三人', '执行主程序角色', 'EXECUTION_MAIN', 60, 'ENABLED', TRUE),
  ('CASE_PROCEDURE_ROLE', 'PLAINTIFF', '原告', '诉讼程序角色', 'LITIGATION_MAIN', 110, 'ENABLED', TRUE),
  ('CASE_PROCEDURE_ROLE', 'DEFENDANT', '被告', '诉讼程序角色', 'LITIGATION_MAIN', 120, 'ENABLED', TRUE),
  ('CASE_PROCEDURE_ROLE', 'ARBITRATION_APPLICANT', '仲裁申请人', '仲裁/非诉程序角色', 'ARBITRATION_NON_LIT_MAIN', 210, 'ENABLED', TRUE),
  ('CASE_PROCEDURE_ROLE', 'ARBITRATION_RESPONDENT', '仲裁被申请人', '仲裁/非诉程序角色', 'ARBITRATION_NON_LIT_MAIN', 220, 'ENABLED', TRUE),
  ('CASE_PROCEDURE_ROLE', 'EXECUTION_OBJECTION_APPLICANT', '执行异议申请人', '执行衍生程序角色', 'EXECUTION_DERIVED_MAIN', 310, 'ENABLED', TRUE),
  ('CASE_PROCEDURE_ROLE', 'REVIEW_APPLICANT', '复议申请人', '执行衍生程序角色', 'EXECUTION_DERIVED_MAIN', 320, 'ENABLED', TRUE),

  ('SUBJECT_RELATION_TAG', 'SPOUSE', '配偶', '自然人关系标签', 'NATURAL_PERSON', 10, 'ENABLED', TRUE),
  ('SUBJECT_RELATION_TAG', 'PARENT', '父母', '自然人关系标签', 'NATURAL_PERSON', 20, 'ENABLED', TRUE),
  ('SUBJECT_RELATION_TAG', 'CHILD', '子女', '自然人关系标签', 'NATURAL_PERSON', 30, 'ENABLED', TRUE),
  ('SUBJECT_RELATION_TAG', 'SHAREHOLDER', '股东', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 110, 'ENABLED', TRUE),
  ('SUBJECT_RELATION_TAG', 'CONTROLLING_SHAREHOLDER', '控股股东', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 120, 'ENABLED', TRUE),
  ('SUBJECT_RELATION_TAG', 'ACTUAL_CONTROLLER', '实际控制人', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 130, 'ENABLED', TRUE),
  ('SUBJECT_RELATION_TAG', 'LEGAL_REPRESENTATIVE', '法定代表人', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 140, 'ENABLED', TRUE),
  ('SUBJECT_RELATION_TAG', 'AFFILIATED_ENTERPRISE', '关联企业', '组织关系标签', 'LEGAL_PERSON,UNINCORPORATED_ORG', 150, 'ENABLED', TRUE),
  ('SUBJECT_RELATION_TAG', 'NOMINAL_HOLDER', '名义持有人', '执行穿透标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 210, 'ENABLED', TRUE),
  ('SUBJECT_RELATION_TAG', 'BENEFICIAL_OWNER', '实际受益人', '执行穿透标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 220, 'ENABLED', TRUE),
  ('SUBJECT_RELATION_TAG', 'LIQUIDATION_OBLIGOR', '清算义务人', '执行穿透标签', 'NATURAL_PERSON,LEGAL_PERSON,UNINCORPORATED_ORG', 230, 'ENABLED', TRUE)
ON CONFLICT (dict_type, code) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    mapping_code = EXCLUDED.mapping_code,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    built_in = TRUE,
    updated_at = NOW();

COMMIT;