-- V112__platform_clue_property_asset_landing_rules.sql
-- Goal:
-- 1) Keep clue-to-asset conversion allowed/denied semantics in platform-owned rules.
-- 2) Add platform-owned asset landing codes for PROPERTY/CREATE rules via target_ref_code.
-- 3) Do not touch tenant business data or remove any legacy compatibility structure.

BEGIN;

SELECT set_config('app.platform_bypass', 'true', true);

DO $$
BEGIN
  IF to_regclass('platform_app.clue_standard_conversion_rule_dict') IS NULL THEN
    RAISE NOTICE 'Skip V112: platform_app.clue_standard_conversion_rule_dict not found';
    RETURN;
  END IF;

  WITH landing_map(clue_type_code, asset_level2_code) AS (
    VALUES
      ('ASSET_REAL_ESTATE', 'RE_HOUSE'),
      ('ASSET_VEHICLE', 'MV_VEHICLE'),
      ('ASSET_BANK_ACCOUNT', 'FUND_BANK'),
      ('ASSET_EQUITY', 'PR_EQUITY'),
      ('ASSET_RECEIVABLE', 'PR_AR'),
      ('ASSET_EQUIPMENT', 'MV_EQUIPMENT'),
      ('ASSET_INVENTORY', 'MV_INVENTORY'),
      ('ASSET_INTELLECTUAL_PROPERTY', 'PR_IP'),
      ('ASSET_INSURANCE_BENEFIT', 'FUND_INSURANCE'),
      ('ASSET_HOUSING_FUND_SOCIAL_SECURITY_SALARY', 'FUND_OTHER'),
      ('ASSET_OTHER', 'OP_UNCLASSIFIED')
  )
  UPDATE platform_app.clue_standard_conversion_rule_dict r
     SET target_ref_code = m.asset_level2_code,
         rule_code = UPPER(r.clue_type_code || '__' || r.target_object_type || '__' || m.asset_level2_code || '__' || r.relation_kind),
         updated_at = NOW()
    FROM landing_map m
   WHERE r.clue_type_code = m.clue_type_code
     AND r.target_object_type = 'PROPERTY'
     AND r.relation_kind = 'CREATE'
     AND r.status = 'ENABLED'
     AND (r.target_ref_code IS DISTINCT FROM m.asset_level2_code OR r.rule_code IS DISTINCT FROM UPPER(r.clue_type_code || '__' || r.target_object_type || '__' || m.asset_level2_code || '__' || r.relation_kind));
END
$$;

COMMIT;