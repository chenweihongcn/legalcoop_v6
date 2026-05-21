-- V099: Add happened_at column to subject_relations for genesis graph timeline feature
ALTER TABLE tenant_app.subject_relations
  ADD COLUMN IF NOT EXISTS happened_at TIMESTAMPTZ;

COMMENT ON COLUMN tenant_app.subject_relations.happened_at IS '关系发生日期（用于时间轴筛选）';
