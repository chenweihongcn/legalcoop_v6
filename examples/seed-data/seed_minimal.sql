-- Placeholder seed SQL for LegalCoop demo environment
INSERT INTO tenants (tenant_id, tenant_name, status) VALUES
  ('TENANT_DEMO_001', '演示律所', 'ACTIVE'),
  ('TENANT_TRIAL_001', '试用团队', 'TRIAL');

INSERT INTO cases (case_id, tenant_id, case_title, stage_code) VALUES
  ('CASE_STD_001', 'TENANT_DEMO_001', '标准执行案件-房产+账户', 'S04_CONTROL_MEASURES'),
  ('CASE_REACT_001', 'TENANT_DEMO_001', '终本后盘活案件', 'S13_REACTIVATION');
