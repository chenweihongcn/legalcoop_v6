-- Emergency hotfix for CASE-DEMO-003 tabs returning 500
-- Safe to run repeatedly.

-- Ensure base tables exist (minimal shape)
CREATE TABLE IF NOT EXISTS tenant_app.documents (
  id VARCHAR(40) PRIMARY KEY,
  tenant_id VARCHAR(40) NOT NULL,
  case_id VARCHAR(40) NOT NULL,
  title VARCHAR(256) NOT NULL,
  document_type VARCHAR(64) NOT NULL DEFAULT 'OTHER',
  status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
  related_subject_id VARCHAR(40),
  related_clue_id VARCHAR(40),
  file_id VARCHAR(40),
  summary TEXT,
  sensitivity_level VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
  created_by VARCHAR(40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant_app.evidences (
  id VARCHAR(40) PRIMARY KEY,
  tenant_id VARCHAR(40) NOT NULL,
  case_id VARCHAR(40) NOT NULL,
  title VARCHAR(256) NOT NULL,
  evidence_type VARCHAR(64) NOT NULL DEFAULT 'OTHER',
  subject_id VARCHAR(40),
  clue_id VARCHAR(40),
  file_id VARCHAR(40),
  summary TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'REGISTERED',
  sensitivity_level VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
  created_by VARCHAR(40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS tenant_app.investigation_tracks (
  id VARCHAR(40) PRIMARY KEY,
  tenant_id VARCHAR(40) NOT NULL,
  case_id VARCHAR(40) NOT NULL,
  related_clue_id VARCHAR(40),
  type VARCHAR(64) NOT NULL,
  title VARCHAR(256) NOT NULL,
  note TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'OPEN',
  operator VARCHAR(40),
  created_by VARCHAR(40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- documents columns used by current web/node handlers
ALTER TABLE IF EXISTS tenant_app.documents
  ADD COLUMN IF NOT EXISTS source VARCHAR(64) DEFAULT 'SELF_DRAFTED',
  ADD COLUMN IF NOT EXISTS category VARCHAR(64) DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS file_content_type TEXT,
  ADD COLUMN IF NOT EXISTS file_size BIGINT,
  ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;

-- evidences columns used by current web/node handlers
ALTER TABLE IF EXISTS tenant_app.evidences
  ADD COLUMN IF NOT EXISTS source VARCHAR(64) DEFAULT 'LAWYER_COLLECTED',
  ADD COLUMN IF NOT EXISTS category VARCHAR(64) DEFAULT 'written',
  ADD COLUMN IF NOT EXISTS evidence_no TEXT,
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS file_content_type TEXT,
  ADD COLUMN IF NOT EXISTS file_size BIGINT,
  ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1,
  ADD COLUMN IF NOT EXISTS verified_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

-- asset_clues columns used by current web/node handlers
ALTER TABLE IF EXISTS tenant_app.asset_clues
  ADD COLUMN IF NOT EXISTS clue_no TEXT,
  ADD COLUMN IF NOT EXISTS verified_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

-- investigation_tracks columns used by current web/node handlers
ALTER TABLE IF EXISTS tenant_app.investigation_tracks
  ADD COLUMN IF NOT EXISTS result VARCHAR(32) DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS result_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS file_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS occurred_at TIMESTAMPTZ;

-- backfill defaults
UPDATE tenant_app.documents
SET source = COALESCE(source, 'SELF_DRAFTED'),
    category = COALESCE(category, 'other'),
    version = COALESCE(version, 1)
WHERE source IS NULL OR category IS NULL OR version IS NULL;

UPDATE tenant_app.evidences
SET source = COALESCE(source, 'LAWYER_COLLECTED'),
    category = COALESCE(category, 'written'),
    version = COALESCE(version, 1)
WHERE source IS NULL OR category IS NULL OR version IS NULL;

UPDATE tenant_app.investigation_tracks
SET result = COALESCE(result, 'PENDING')
WHERE result IS NULL;

-- quick diagnostics
SELECT 'documents' AS table_name, COUNT(*) AS row_count FROM tenant_app.documents
UNION ALL
SELECT 'evidences' AS table_name, COUNT(*) AS row_count FROM tenant_app.evidences
UNION ALL
SELECT 'asset_clues' AS table_name, COUNT(*) AS row_count FROM tenant_app.asset_clues
UNION ALL
SELECT 'investigation_tracks' AS table_name, COUNT(*) AS row_count FROM tenant_app.investigation_tracks;
