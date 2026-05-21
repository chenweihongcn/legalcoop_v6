BEGIN;

CREATE TABLE IF NOT EXISTS tenant_app.entity_number_seq (
  tenant_id   varchar(64) NOT NULL,
  entity_scope varchar(16) NOT NULL,
  year_month  char(6) NOT NULL,
  next_val    integer NOT NULL DEFAULT 1,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, entity_scope, year_month),
  CONSTRAINT chk_entity_number_seq_scope CHECK (entity_scope IN ('SUBJECT', 'ASSET', 'CLUE')),
  CONSTRAINT chk_entity_number_seq_next_val CHECK (next_val >= 1)
);

ALTER TABLE tenant_app.entity_number_seq ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON tenant_app.entity_number_seq;
DROP POLICY IF EXISTS p_entity_number_seq_tenant_isolation ON tenant_app.entity_number_seq;
CREATE POLICY tenant_isolation
  ON tenant_app.entity_number_seq
  AS PERMISSIVE
  FOR ALL
  TO public
  USING (
    (tenant_id::text = current_setting('app.current_tenant', true))
    OR (current_setting('app.platform_bypass', true) = 'true')
  )
  WITH CHECK (
    (tenant_id::text = current_setting('app.current_tenant', true))
    OR (current_setting('app.platform_bypass', true) = 'true')
  );

CREATE OR REPLACE FUNCTION tenant_app.next_entity_no(
  p_tenant_id varchar,
  p_scope varchar,
  p_now timestamptz DEFAULT now()
)
RETURNS varchar AS $$
DECLARE
  v_scope varchar(16);
  v_prefix varchar(2);
  v_ym char(6);
  v_next integer;
BEGIN
  v_scope := upper(trim(coalesce(p_scope, '')));
  IF v_scope NOT IN ('SUBJECT', 'ASSET', 'CLUE') THEN
    RAISE EXCEPTION 'Unsupported entity scope: %', p_scope USING ERRCODE = '22023';
  END IF;

  v_prefix := CASE v_scope
    WHEN 'SUBJECT' THEN 'S'
    WHEN 'ASSET' THEN 'P'
    WHEN 'CLUE' THEN 'C'
    ELSE 'N'
  END;

  v_ym := to_char(coalesce(p_now, now()), 'YYYYMM');

  INSERT INTO tenant_app.entity_number_seq (tenant_id, entity_scope, year_month, next_val, created_at, updated_at)
  VALUES (p_tenant_id, v_scope, v_ym, 1, coalesce(p_now, now()), coalesce(p_now, now()))
  ON CONFLICT (tenant_id, entity_scope, year_month)
  DO UPDATE SET
    next_val = tenant_app.entity_number_seq.next_val + 1,
    updated_at = coalesce(p_now, now())
  RETURNING next_val INTO v_next;

  RETURN v_prefix || v_ym || lpad(v_next::varchar, 4, '0');
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION tenant_app.next_subject_no(p_tenant_id varchar, p_now timestamptz DEFAULT now())
RETURNS varchar AS $$
BEGIN
  RETURN tenant_app.next_entity_no(p_tenant_id, 'SUBJECT', p_now);
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION tenant_app.next_asset_no(p_tenant_id varchar, p_now timestamptz DEFAULT now())
RETURNS varchar AS $$
BEGIN
  RETURN tenant_app.next_entity_no(p_tenant_id, 'ASSET', p_now);
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION tenant_app.next_clue_no(p_tenant_id varchar, p_now timestamptz DEFAULT now())
RETURNS varchar AS $$
BEGIN
  RETURN tenant_app.next_entity_no(p_tenant_id, 'CLUE', p_now);
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF to_regclass('tenant_app.subjects') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE tenant_app.subjects ADD COLUMN IF NOT EXISTS subject_no varchar(32)';
  END IF;

  IF to_regclass('tenant_app.case_assets') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE tenant_app.case_assets ADD COLUMN IF NOT EXISTS asset_no varchar(32)';
  END IF;

  IF to_regclass('tenant_app.case_clue') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE tenant_app.case_clue ADD COLUMN IF NOT EXISTS clue_no varchar(32)';
  END IF;

  IF to_regclass('tenant_app.asset_clues') IS NOT NULL THEN
    EXECUTE 'ALTER TABLE tenant_app.asset_clues ADD COLUMN IF NOT EXISTS clue_no varchar(32)';
  END IF;
END $$;

DO $$
BEGIN
  IF to_regclass('tenant_app.subjects') IS NOT NULL THEN
    EXECUTE $sql$
      WITH dup AS (
        SELECT id FROM (
          SELECT id, row_number() OVER (PARTITION BY tenant_id, subject_no ORDER BY id) AS rn
          FROM tenant_app.subjects
          WHERE subject_no IS NOT NULL AND btrim(subject_no) <> ''
        ) t
        WHERE t.rn > 1
      )
      UPDATE tenant_app.subjects s
         SET subject_no = NULL
        FROM dup
       WHERE s.id = dup.id
    $sql$;

    EXECUTE $sql$
      UPDATE tenant_app.subjects
         SET subject_no = tenant_app.next_entity_no(tenant_id, 'SUBJECT', now())
       WHERE tenant_id IS NOT NULL
         AND (subject_no IS NULL OR btrim(subject_no) = '')
    $sql$;

    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_subjects_tenant_subject_no ON tenant_app.subjects (tenant_id, subject_no) WHERE subject_no IS NOT NULL';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_subjects_tenant_subject_no ON tenant_app.subjects (tenant_id, subject_no)';
  END IF;

  IF to_regclass('tenant_app.case_assets') IS NOT NULL THEN
    EXECUTE $sql$
      WITH dup AS (
        SELECT id FROM (
          SELECT id, row_number() OVER (PARTITION BY tenant_id, asset_no ORDER BY id) AS rn
          FROM tenant_app.case_assets
          WHERE asset_no IS NOT NULL AND btrim(asset_no) <> ''
        ) t
        WHERE t.rn > 1
      )
      UPDATE tenant_app.case_assets a
         SET asset_no = NULL
        FROM dup
       WHERE a.id = dup.id
    $sql$;

    EXECUTE $sql$
      UPDATE tenant_app.case_assets
         SET asset_no = tenant_app.next_entity_no(tenant_id, 'ASSET', now())
       WHERE tenant_id IS NOT NULL
         AND (asset_no IS NULL OR btrim(asset_no) = '')
    $sql$;

    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_case_assets_tenant_asset_no ON tenant_app.case_assets (tenant_id, asset_no) WHERE asset_no IS NOT NULL';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_case_assets_tenant_asset_no ON tenant_app.case_assets (tenant_id, asset_no)';
  END IF;

  IF to_regclass('tenant_app.case_clue') IS NOT NULL THEN
    EXECUTE $sql$
      WITH dup AS (
        SELECT id FROM (
          SELECT id, row_number() OVER (PARTITION BY tenant_id, clue_no ORDER BY id) AS rn
          FROM tenant_app.case_clue
          WHERE clue_no IS NOT NULL AND btrim(clue_no) <> ''
        ) t
        WHERE t.rn > 1
      )
      UPDATE tenant_app.case_clue c
         SET clue_no = NULL
        FROM dup
       WHERE c.id = dup.id
    $sql$;

    EXECUTE $sql$
      UPDATE tenant_app.case_clue
         SET clue_no = tenant_app.next_entity_no(tenant_id, 'CLUE', now())
       WHERE tenant_id IS NOT NULL
         AND (clue_no IS NULL OR btrim(clue_no) = '')
    $sql$;

    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_case_clue_tenant_clue_no ON tenant_app.case_clue (tenant_id, clue_no) WHERE clue_no IS NOT NULL';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_case_clue_tenant_clue_no ON tenant_app.case_clue (tenant_id, clue_no)';
  END IF;

  IF to_regclass('tenant_app.asset_clues') IS NOT NULL THEN
    EXECUTE $sql$
      WITH dup AS (
        SELECT id FROM (
          SELECT id, row_number() OVER (PARTITION BY tenant_id, clue_no ORDER BY id) AS rn
          FROM tenant_app.asset_clues
          WHERE clue_no IS NOT NULL AND btrim(clue_no) <> ''
        ) t
        WHERE t.rn > 1
      )
      UPDATE tenant_app.asset_clues c
         SET clue_no = NULL
        FROM dup
       WHERE c.id = dup.id
    $sql$;

    EXECUTE $sql$
      UPDATE tenant_app.asset_clues
         SET clue_no = tenant_app.next_entity_no(tenant_id, 'CLUE', now())
       WHERE tenant_id IS NOT NULL
         AND (clue_no IS NULL OR btrim(clue_no) = '')
    $sql$;

    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_asset_clues_tenant_clue_no ON tenant_app.asset_clues (tenant_id, clue_no) WHERE clue_no IS NOT NULL';
    EXECUTE 'CREATE INDEX IF NOT EXISTS idx_asset_clues_tenant_clue_no ON tenant_app.asset_clues (tenant_id, clue_no)';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION tenant_app.tg_fill_entity_no()
RETURNS trigger AS $$
BEGIN
  IF TG_TABLE_NAME = 'subjects' THEN
    IF NEW.subject_no IS NULL OR btrim(NEW.subject_no) = '' THEN
      NEW.subject_no := tenant_app.next_entity_no(NEW.tenant_id, 'SUBJECT', now());
    END IF;
  ELSIF TG_TABLE_NAME = 'case_assets' THEN
    IF NEW.asset_no IS NULL OR btrim(NEW.asset_no) = '' THEN
      NEW.asset_no := tenant_app.next_entity_no(NEW.tenant_id, 'ASSET', now());
    END IF;
  ELSIF TG_TABLE_NAME = 'case_clue' OR TG_TABLE_NAME = 'asset_clues' THEN
    IF NEW.clue_no IS NULL OR btrim(NEW.clue_no) = '' THEN
      NEW.clue_no := tenant_app.next_entity_no(NEW.tenant_id, 'CLUE', now());
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF to_regclass('tenant_app.subjects') IS NOT NULL AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='subjects' AND column_name='subject_no'
  ) THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_subjects_fill_no ON tenant_app.subjects';
    EXECUTE 'CREATE TRIGGER trg_subjects_fill_no BEFORE INSERT ON tenant_app.subjects FOR EACH ROW EXECUTE FUNCTION tenant_app.tg_fill_entity_no()';
  END IF;

  IF to_regclass('tenant_app.case_assets') IS NOT NULL AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_assets' AND column_name='asset_no'
  ) THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_case_assets_fill_no ON tenant_app.case_assets';
    EXECUTE 'CREATE TRIGGER trg_case_assets_fill_no BEFORE INSERT ON tenant_app.case_assets FOR EACH ROW EXECUTE FUNCTION tenant_app.tg_fill_entity_no()';
  END IF;

  IF to_regclass('tenant_app.case_clue') IS NOT NULL AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='case_clue' AND column_name='clue_no'
  ) THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_case_clue_fill_no ON tenant_app.case_clue';
    EXECUTE 'CREATE TRIGGER trg_case_clue_fill_no BEFORE INSERT ON tenant_app.case_clue FOR EACH ROW EXECUTE FUNCTION tenant_app.tg_fill_entity_no()';
  END IF;

  IF to_regclass('tenant_app.asset_clues') IS NOT NULL AND EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='asset_clues' AND column_name='clue_no'
  ) THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_asset_clues_fill_no ON tenant_app.asset_clues';
    EXECUTE 'CREATE TRIGGER trg_asset_clues_fill_no BEFORE INSERT ON tenant_app.asset_clues FOR EACH ROW EXECUTE FUNCTION tenant_app.tg_fill_entity_no()';
  END IF;
END $$;

COMMIT;
