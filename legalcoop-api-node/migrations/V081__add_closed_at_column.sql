-- V081: Add closed_at column to cases table (referenced by close endpoint but never migrated)
ALTER TABLE tenant_app.cases ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
