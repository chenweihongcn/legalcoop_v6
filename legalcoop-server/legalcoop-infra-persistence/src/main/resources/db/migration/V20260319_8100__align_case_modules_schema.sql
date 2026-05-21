-- V20260319_8100: Align schema for clue/track/evidence/document module APIs
-- Reason: production compatibility for API handlers that read/write extended columns.

-- 1) asset_clues: extra display/audit columns used by clue tabs
ALTER TABLE IF EXISTS tenant_app.asset_clues
  ADD COLUMN IF NOT EXISTS clue_no TEXT,
  ADD COLUMN IF NOT EXISTS verified_by VARCHAR(64),
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

-- 2) investigation_tracks: extended fields for result/file/timeline
ALTER TABLE IF EXISTS tenant_app.investigation_tracks
  ADD COLUMN IF NOT EXISTS result VARCHAR(32) DEFAULT 'PENDING',
  ADD COLUMN IF NOT EXISTS result_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS file_id VARCHAR(64),
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS occurred_at TIMESTAMPTZ;

-- 3) evidences: UI metadata + verification columns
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

-- 4) documents: UI metadata columns
ALTER TABLE IF EXISTS tenant_app.documents
  ADD COLUMN IF NOT EXISTS source VARCHAR(64) DEFAULT 'SELF_DRAFTED',
  ADD COLUMN IF NOT EXISTS category VARCHAR(64) DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS file_content_type TEXT,
  ADD COLUMN IF NOT EXISTS file_size BIGINT,
  ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1;

-- Backfill nulls to avoid frontend null checks breaking older rows
UPDATE tenant_app.evidences
SET source = COALESCE(source, 'LAWYER_COLLECTED'),
    category = COALESCE(category, 'written'),
    version = COALESCE(version, 1)
WHERE source IS NULL OR category IS NULL OR version IS NULL;

UPDATE tenant_app.documents
SET source = COALESCE(source, 'SELF_DRAFTED'),
    category = COALESCE(category, 'other'),
    version = COALESCE(version, 1)
WHERE source IS NULL OR category IS NULL OR version IS NULL;

UPDATE tenant_app.investigation_tracks
SET result = COALESCE(result, 'PENDING')
WHERE result IS NULL;
