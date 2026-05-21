-- V101: 为已有的 case_assets (source_clue_id IS NULL) 补建影子线索
-- 使财产台账与线索调查数据管道关联

DO $$
DECLARE
  _rec RECORD;
  _clue_id TEXT;
  _clue_type TEXT;
  _type_map JSONB := '{
    "BANK":"BANK_ACCOUNT","REAL_ESTATE":"REAL_ESTATE","VEHICLE":"VEHICLE",
    "STOCK":"STOCK","FUND":"FUND","INSURANCE":"INSURANCE",
    "PROPERTY":"PROPERTY","MOVABLE":"MOVABLE","PROPERTY_RIGHTS":"PROPERTY_RIGHTS",
    "OTHER_PROPERTY":"OTHER","OTHER":"OTHER"
  }'::jsonb;
BEGIN
  -- Only proceed if case_clue table exists
  IF to_regclass('tenant_app.case_clue') IS NULL THEN
    RAISE NOTICE 'tenant_app.case_clue does not exist, skipping';
    RETURN;
  END IF;

  FOR _rec IN
    SELECT a.id, a.tenant_id, a.case_id, a.asset_name, a.level1_code,
           a.subject_id, a.estimated_value, a.currency
    FROM tenant_app.case_assets a
    WHERE COALESCE(a.is_deleted, false) = false
      AND (a.source_clue_id IS NULL OR a.source_clue_id = '')
      AND COALESCE(a.source_type, 'MANUAL') != 'FROM_CLUE'
    ORDER BY a.created_at
  LOOP
    _clue_id := 'CLU-BF-' || LEFT(MD5(_rec.id::text), 12);
    _clue_type := COALESCE(
      _type_map ->> UPPER(COALESCE(_rec.level1_code, 'OTHER')),
      'OTHER'
    );

    -- Skip if shadow clue already exists (idempotent)
    IF EXISTS (SELECT 1 FROM tenant_app.case_clue WHERE id = _clue_id) THEN
      CONTINUE;
    END IF;

    INSERT INTO tenant_app.case_clue (
      id, tenant_id, case_id, clue_type, title,
      source_type, verification_status, linked_subject_id
    ) VALUES (
      _clue_id,
      _rec.tenant_id,
      _rec.case_id,
      _clue_type,
      COALESCE(_rec.asset_name, '台账补建线索'),
      'FROM_LEDGER',
      'CONFIRMED',
      _rec.subject_id
    );

    UPDATE tenant_app.case_assets
    SET source_clue_id = _clue_id
    WHERE id = _rec.id AND tenant_id = _rec.tenant_id;
  END LOOP;

  RAISE NOTICE 'Shadow clue backfill completed';
END $$;
