-- Platform workflow config center (versioned drafts + release jobs)

CREATE TABLE IF NOT EXISTS platform_app.workflow_template_versions (
  id                VARCHAR(40)  PRIMARY KEY,
  object_key        VARCHAR(64)  NOT NULL,
  template_id       VARCHAR(40),
  version_no        INT          NOT NULL,
  procedure_type    VARCHAR(64)  NOT NULL,
  template_name     VARCHAR(256) NOT NULL,
  description       TEXT,
  is_default        BOOLEAN      NOT NULL DEFAULT false,
  status            VARCHAR(32)  NOT NULL DEFAULT 'DRAFT', -- DRAFT/PENDING_REVIEW/ACTIVE/ARCHIVED
  nodes_json        JSONB        NOT NULL DEFAULT '[]'::jsonb,
  change_note       TEXT,
  created_by        VARCHAR(64),
  approved_by       VARCHAR(64),
  published_by      VARCHAR(64),
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  approved_at       TIMESTAMPTZ,
  published_at      TIMESTAMPTZ,
  scheduled_at      TIMESTAMPTZ,
  rollback_from_id  VARCHAR(40)
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_wf_tpl_versions_object_ver
  ON platform_app.workflow_template_versions(object_key, version_no);

CREATE INDEX IF NOT EXISTS idx_wf_tpl_versions_status
  ON platform_app.workflow_template_versions(status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_wf_tpl_versions_template
  ON platform_app.workflow_template_versions(template_id);

CREATE TABLE IF NOT EXISTS platform_app.workflow_template_release_jobs (
  id                VARCHAR(40)  PRIMARY KEY,
  object_key        VARCHAR(64)  NOT NULL,
  version_id        VARCHAR(40)  NOT NULL,
  status            VARCHAR(32)  NOT NULL DEFAULT 'SCHEDULED', -- SCHEDULED/DONE/FAILED/CANCELLED
  run_at            TIMESTAMPTZ  NOT NULL,
  executed_at       TIMESTAMPTZ,
  error_message     TEXT,
  created_by        VARCHAR(64),
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wf_tpl_release_jobs_run
  ON platform_app.workflow_template_release_jobs(status, run_at);
