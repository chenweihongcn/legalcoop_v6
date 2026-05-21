-- Remove legacy identity case-role dictionary rows to avoid confusion with
-- the new procedure-role taxonomy (CASE_PROCEDURE_ROLE).
--
-- Legacy rows were stored in matter_dict with parent_code='__IDENTITY__:CASE_ROLE'.

DO $$
BEGIN
  IF to_regclass('tenant_app.matter_dict') IS NOT NULL THEN
    DELETE FROM tenant_app.matter_dict
    WHERE parent_code = '__IDENTITY__:CASE_ROLE';
  END IF;

  IF to_regclass('platform_app.matter_dict') IS NOT NULL THEN
    DELETE FROM platform_app.matter_dict
    WHERE parent_code = '__IDENTITY__:CASE_ROLE';
  END IF;
END $$;
