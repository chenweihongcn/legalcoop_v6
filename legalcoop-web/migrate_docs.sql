CREATE TABLE IF NOT EXISTS tenant_app.documents (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  case_id VARCHAR(64) NOT NULL,
  title VARCHAR(500) NOT NULL,
  document_type VARCHAR(100) DEFAULT 'OTHER',
  status VARCHAR(50) DEFAULT 'DRAFT',
  related_subject_id VARCHAR(64),
  related_clue_id VARCHAR(64),
  file_id VARCHAR(128),
  summary TEXT,
  sensitivity_level VARCHAR(50) DEFAULT 'NORMAL',
  created_by VARCHAR(64),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DO $$ BEGIN
  BEGIN ALTER TABLE tenant_app.documents ADD COLUMN source TEXT DEFAULT 'SELF_DRAFTED'; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.documents ADD COLUMN category TEXT DEFAULT 'other'; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.documents ADD COLUMN file_name TEXT; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.documents ADD COLUMN file_content_type TEXT; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.documents ADD COLUMN file_size BIGINT; EXCEPTION WHEN duplicate_column THEN NULL; END;
  BEGIN ALTER TABLE tenant_app.documents ADD COLUMN version INTEGER DEFAULT 1; EXCEPTION WHEN duplicate_column THEN NULL; END;
END $$;
