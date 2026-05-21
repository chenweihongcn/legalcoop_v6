DO $$ BEGIN
  BEGIN ALTER TABLE tenant_app.asset_clues ADD COLUMN clue_no TEXT; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.asset_clues ADD COLUMN verified_by TEXT; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.asset_clues ADD COLUMN verified_at TIMESTAMPTZ; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.investigation_tracks ADD COLUMN result TEXT DEFAULT 'PENDING'; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.investigation_tracks ADD COLUMN result_amount NUMERIC; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.investigation_tracks ADD COLUMN occurred_at TIMESTAMPTZ; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.investigation_tracks ADD COLUMN file_id TEXT; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.investigation_tracks ADD COLUMN file_name TEXT; EXCEPTION WHEN duplicate_column THEN NULL; END;
END $$;
