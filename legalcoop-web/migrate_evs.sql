-- Evidence table columns migration
DO $$ BEGIN
  BEGIN ALTER TABLE tenant_app.evidences ADD COLUMN source TEXT DEFAULT 'LAWYER_COLLECTED'; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.evidences ADD COLUMN category TEXT DEFAULT 'written'; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.evidences ADD COLUMN evidence_no TEXT; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.evidences ADD COLUMN file_name TEXT; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.evidences ADD COLUMN file_content_type TEXT; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.evidences ADD COLUMN file_size BIGINT; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.evidences ADD COLUMN version INTEGER DEFAULT 1; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.evidences ADD COLUMN verified_by TEXT; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.evidences ADD COLUMN verified_at TIMESTAMPTZ; EXCEPTION WHEN duplicate_column THEN NULL; END;
END $$;
