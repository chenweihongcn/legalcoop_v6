-- Hotfix: seed identity dictionaries (person-types only)
-- Stored in tenant_app.matter_dict using special parent_code markers.

DO $$
DECLARE
  tid TEXT;
BEGIN
  FOR tid IN (
    SELECT DISTINCT tenant_id::text FROM tenant_app.tenant_users WHERE tenant_id IS NOT NULL
    UNION
    SELECT 'T-GMGEKD'
  ) LOOP
    -- Person types
    INSERT INTO tenant_app.matter_dict
      (tenant_id, code, name, parent_code, sort_order, status, description, built_in)
    VALUES
      (tid, 'PERSON_NATURAL', '自然人', '__IDENTITY__:PERSON_TYPE', 10, 'ENABLED', '自然人主体', TRUE),
      (tid, 'PERSON_ENTERPRISE', '企业主体', '__IDENTITY__:PERSON_TYPE', 20, 'ENABLED', '公司/企业主体', TRUE),
      (tid, 'PERSON_ORGANIZATION', '其他组织', '__IDENTITY__:PERSON_TYPE', 30, 'ENABLED', '事业单位/社会组织等', TRUE),
      (tid, 'PERSON_GOVERNMENT', '机关单位', '__IDENTITY__:PERSON_TYPE', 40, 'ENABLED', '政府机关与行政单位', TRUE)
    ON CONFLICT (tenant_id, code) DO NOTHING;

  END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON tenant_app.matter_dict TO legalcoop;
