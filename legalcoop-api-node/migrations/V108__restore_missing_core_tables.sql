-- V108: Restore missing core tables after legacy cleanup/reset
-- Goal: eliminate relation-not-exist 500s on core tenant/platform pages.

-- ---------------------------------------------------------------------
-- tenant_app.cases (central table; many APIs depend on it)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenant_app.cases (
  id                      VARCHAR(64) PRIMARY KEY,
  tenant_id               VARCHAR(64) NOT NULL,
  case_no                 VARCHAR(128),
  case_title              VARCHAR(256),
  case_name               VARCHAR(256),
  stage_code              VARCHAR(64),
  status                  VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  risk_level              VARCHAR(32),
  principal_amount        NUMERIC(18,2) NOT NULL DEFAULT 0,
  currency_code           VARCHAR(16) NOT NULL DEFAULT 'CNY',
  case_type               VARCHAR(64),
  case_category           VARCHAR(64),
  client_name             VARCHAR(256),
  client_visible          BOOLEAN NOT NULL DEFAULT FALSE,
  owner_user_id           VARCHAR(64),
  assigned_lawyer_id      VARCHAR(64),
  manager_lawyer_id       VARCHAR(64),
  client_user_id          VARCHAR(64),
  reject_reason           TEXT,
  filing_court            VARCHAR(255),
  process_stage           VARCHAR(64),
  process_entry_stage     VARCHAR(64),
  close_type              VARCHAR(64),
  lifecycle_status        VARCHAR(32) NOT NULL DEFAULT 'PROCESSING',
  cause_of_action         VARCHAR(255),
  procedure_category_l1   VARCHAR(64),
  procedure_category_l2   VARCHAR(64),
  principal_nature        VARCHAR(64),
  trigger_doc_type        VARCHAR(64),
  trigger_doc_no          VARCHAR(128),
  trigger_doc_date        DATE,
  intake_date             DATE,
  case_developer          VARCHAR(255),
  special_goals           TEXT,
  related_case_no         VARCHAR(255),
  execution_basis_no      VARCHAR(255),
  due_diligence_memo      TEXT,
  interest_amount         NUMERIC,
  penalty_amount          NUMERIC,
  creditor_doc_type       VARCHAR(64),
  applicant_same_as_client BOOLEAN,
  case_source_status      VARCHAR(64),
  current_stage           VARCHAR(64),
  track_investigation_open BOOLEAN NOT NULL DEFAULT TRUE,
  stage_data              JSONB NOT NULL DEFAULT '{}'::jsonb,
  archive_status          VARCHAR(32),
  archived_at             TIMESTAMPTZ,
  archived_by             VARCHAR(64),
  closed_at               TIMESTAMPTZ,
  agency_scope            VARCHAR(32),
  base_status             VARCHAR(64),
  agency_stage            VARCHAR(64),
  agency_matter           VARCHAR(64),
  auto_case_track         VARCHAR(64),
  deleted_at              TIMESTAMPTZ,
  created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_cases_tenant_id ON tenant_app.cases (tenant_id);
  CREATE INDEX IF NOT EXISTS idx_cases_tenant_updated ON tenant_app.cases (tenant_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_cases_tenant_status ON tenant_app.cases (tenant_id, status);
  CREATE INDEX IF NOT EXISTS idx_cases_tenant_stage ON tenant_app.cases (tenant_id, stage_code);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V108] create indexes for tenant_app.cases: %', SQLERRM;
END $$;

DO $$
BEGIN
  ALTER TABLE tenant_app.cases
    ADD CONSTRAINT uk_cases_tenant_case_no UNIQUE (tenant_id, case_no);
EXCEPTION WHEN duplicate_object THEN
  NULL;
WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V108] add uk_cases_tenant_case_no: %', SQLERRM;
END $$;

-- ---------------------------------------------------------------------
-- Tenant-side people tables used by case list/detail joins
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenant_app.subjects (
  id                  VARCHAR(64) PRIMARY KEY,
  tenant_id           VARCHAR(64) NOT NULL,
  name                VARCHAR(256) NOT NULL,
  display_name        VARCHAR(256),
  subject_kind        VARCHAR(32),
  subject_type        VARCHAR(32),
  normalized_name     VARCHAR(256),
  id_type             VARCHAR(32),
  id_no               VARCHAR(128),
  id_no_masked        VARCHAR(128),
  mobile              VARCHAR(64),
  mobile_masked       VARCHAR(64),
  risk_level          VARCHAR(16),
  source_type         VARCHAR(32) NOT NULL DEFAULT 'MANUAL',
  status              VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_subjects_tenant_name ON tenant_app.subjects (tenant_id, normalized_name);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V108] create idx_subjects_tenant_name: %', SQLERRM;
END $$;

CREATE TABLE IF NOT EXISTS tenant_app.subject_relations (
  id                  VARCHAR(64) PRIMARY KEY,
  tenant_id           VARCHAR(64) NOT NULL,
  case_id             VARCHAR(64) NOT NULL,
  source_subject_id   VARCHAR(64) NOT NULL,
  target_subject_id   VARCHAR(64) NOT NULL,
  relation_type       VARCHAR(64) NOT NULL,
  strength_code       VARCHAR(16),
  score_code          VARCHAR(16),
  source_type         VARCHAR(32),
  source_ref_id       VARCHAR(64),
  happened_at         TIMESTAMPTZ,
  created_by          VARCHAR(64),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_subject_rel_tenant_case ON tenant_app.subject_relations (tenant_id, case_id);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V108] create idx_subject_rel_tenant_case: %', SQLERRM;
END $$;

-- ---------------------------------------------------------------------
-- Case status model tables (used by /api/tenant/cases and status APIs)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenant_app.case_current_status (
  case_id                        VARCHAR(64) PRIMARY KEY,
  main_status_code               VARCHAR(64),
  pre_procedure_type_code        VARCHAR(64),
  execution_progress_status_code VARCHAR(64),
  execution_close_type_code      VARCHAR(64),
  termination_reason_code        VARCHAR(64),
  lawyer_entry_stage_code        VARCHAR(64),
  is_recoverable                 BOOLEAN,
  updated_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by                     VARCHAR(64)
);

CREATE TABLE IF NOT EXISTS tenant_app.case_status_history (
  id                             BIGSERIAL PRIMARY KEY,
  case_id                        VARCHAR(64) NOT NULL,
  main_status_code               VARCHAR(64),
  pre_procedure_type_code        VARCHAR(64),
  execution_progress_status_code VARCHAR(64),
  execution_close_type_code      VARCHAR(64),
  termination_reason_code        VARCHAR(64),
  lawyer_entry_stage_code        VARCHAR(64),
  is_recoverable                 BOOLEAN,
  changed_at                     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  changed_by                     VARCHAR(64),
  remark                         VARCHAR(500)
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_case_status_history_case_changed
    ON tenant_app.case_status_history (case_id, changed_at DESC);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V108] create idx_case_status_history_case_changed: %', SQLERRM;
END $$;

-- ---------------------------------------------------------------------
-- Frequently referenced compatibility tables (minimal columns)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenant_app.case_clue (
  id          VARCHAR(64) PRIMARY KEY,
  tenant_id   VARCHAR(64) NOT NULL,
  case_id     VARCHAR(64) NOT NULL,
  code        VARCHAR(64),
  name        VARCHAR(256),
  status      VARCHAR(32) DEFAULT 'ENABLED',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_app.users (
  user_id       VARCHAR(64) PRIMARY KEY,
  tenant_id     VARCHAR(64),
  login_name    VARCHAR(128),
  display_name  VARCHAR(256),
  status        VARCHAR(32) DEFAULT 'ACTIVE',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_app.user_notification_prefs (
  id                    BIGSERIAL PRIMARY KEY,
  tenant_id             VARCHAR(64) NOT NULL,
  user_id               VARCHAR(64) NOT NULL,
  channel_code          VARCHAR(32) NOT NULL,
  enabled               BOOLEAN NOT NULL DEFAULT TRUE,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_user_notify_pref UNIQUE (tenant_id, user_id, channel_code)
);

CREATE TABLE IF NOT EXISTS tenant_app.next_case_no (
  tenant_id     VARCHAR(64) PRIMARY KEY,
  next_no       BIGINT NOT NULL DEFAULT 1,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_app.next_entity_no (
  tenant_id     VARCHAR(64) PRIMARY KEY,
  next_no       BIGINT NOT NULL DEFAULT 1,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_app.case_number_seq (
  id            BIGSERIAL PRIMARY KEY,
  tenant_id     VARCHAR(64) NOT NULL,
  seq_date      DATE NOT NULL DEFAULT CURRENT_DATE,
  current_no    BIGINT NOT NULL DEFAULT 0,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_case_number_seq UNIQUE (tenant_id, seq_date)
);

-- ---------------------------------------------------------------------
-- Missing dict tables (platform + tenant), used by merged dict APIs
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS platform_app.matter_dict (
  code         VARCHAR(64) PRIMARY KEY,
  name         VARCHAR(256) NOT NULL,
  parent_code  VARCHAR(64),
  sort_order   INTEGER NOT NULL DEFAULT 0,
  status       VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  description  TEXT,
  built_in     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_app.matter_dict (
  id           BIGSERIAL PRIMARY KEY,
  tenant_id    VARCHAR(64) NOT NULL,
  code         VARCHAR(64) NOT NULL,
  name         VARCHAR(256) NOT NULL,
  parent_code  VARCHAR(64),
  sort_order   INTEGER NOT NULL DEFAULT 0,
  status       VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  description  TEXT,
  built_in     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_tenant_matter_dict UNIQUE (tenant_id, code, parent_code)
);

CREATE TABLE IF NOT EXISTS platform_app.property_dict (
  code         VARCHAR(64) PRIMARY KEY,
  name         VARCHAR(256) NOT NULL,
  parent_code  VARCHAR(64),
  sort_order   INTEGER NOT NULL DEFAULT 0,
  status       VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  description  TEXT,
  built_in     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_app.property_dict (
  id           BIGSERIAL PRIMARY KEY,
  tenant_id    VARCHAR(64) NOT NULL,
  code         VARCHAR(64) NOT NULL,
  name         VARCHAR(256) NOT NULL,
  parent_code  VARCHAR(64),
  sort_order   INTEGER NOT NULL DEFAULT 0,
  status       VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  description  TEXT,
  built_in     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_tenant_property_dict UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS platform_app.clue_dict (
  code               VARCHAR(64) PRIMARY KEY,
  name               VARCHAR(256) NOT NULL,
  sort_order         INTEGER NOT NULL DEFAULT 0,
  status             VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  description        TEXT,
  icon               TEXT,
  source_category    TEXT,
  convert_target     TEXT,
  is_common          BOOLEAN NOT NULL DEFAULT FALSE,
  clue_category      TEXT,
  property_code      VARCHAR(64),
  detail_schema_json JSONB,
  built_in           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_app.clue_dict (
  id                 BIGSERIAL PRIMARY KEY,
  tenant_id          VARCHAR(64) NOT NULL,
  code               VARCHAR(64) NOT NULL,
  name               VARCHAR(256) NOT NULL,
  sort_order         INTEGER NOT NULL DEFAULT 0,
  status             VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  description        TEXT,
  icon               TEXT,
  source_category    TEXT,
  convert_target     TEXT,
  is_common          BOOLEAN NOT NULL DEFAULT FALSE,
  clue_category      TEXT,
  property_code      VARCHAR(64),
  detail_schema_json JSONB,
  built_in           BOOLEAN NOT NULL DEFAULT FALSE,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_tenant_clue_dict UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS platform_app.stage_dict (
  code         VARCHAR(64) PRIMARY KEY,
  name         VARCHAR(256) NOT NULL,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  status       VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  description  TEXT,
  color        VARCHAR(32),
  built_in     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_app.stage_gate_dict (
  code         VARCHAR(64) PRIMARY KEY,
  name         VARCHAR(256),
  stage_code   VARCHAR(64),
  sort_order   INTEGER NOT NULL DEFAULT 0,
  status       VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  description  TEXT,
  built_in     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ---------------------------------------------------------------------
-- Platform support/ticket tables
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS platform_app.support_tickets (
  ticket_id       VARCHAR(64) PRIMARY KEY,
  tenant_id       VARCHAR(64) NOT NULL,
  title           VARCHAR(256) NOT NULL,
  category        VARCHAR(30) NOT NULL DEFAULT 'ISSUE',
  content         TEXT,
  status          VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  priority        VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
  assignee_id     VARCHAR(64),
  latest_note     TEXT,
  created_by      VARCHAR(64) NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_app.support_notes (
  id            VARCHAR(64) PRIMARY KEY,
  tenant_id     VARCHAR(64) NOT NULL,
  category      VARCHAR(32) NOT NULL DEFAULT 'GENERAL',
  content       TEXT NOT NULL,
  created_by    VARCHAR(64) NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_app.support_ticket_updates (
  update_id             VARCHAR(64) PRIMARY KEY,
  ticket_id             VARCHAR(64) NOT NULL,
  action_type           VARCHAR(30) NOT NULL,
  previous_status       VARCHAR(20),
  current_status        VARCHAR(20),
  previous_assignee_id  VARCHAR(64),
  current_assignee_id   VARCHAR(64),
  note                  TEXT,
  operator_id           VARCHAR(64) NOT NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS platform_app.tenant_plan_history (
  id                            VARCHAR(64) PRIMARY KEY,
  tenant_id                     VARCHAR(64) NOT NULL,
  changed_by                    VARCHAR(64) NOT NULL,
  changed_at                    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  previous_plan_code            VARCHAR(32),
  current_plan_code             VARCHAR(32),
  previous_seats_limit          INTEGER,
  current_seats_limit           INTEGER,
  previous_storage_quota_mb     INTEGER,
  current_storage_quota_mb      INTEGER,
  previous_case_quota           INTEGER,
  current_case_quota            INTEGER,
  reason                        VARCHAR(500)
);

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_support_tickets_tenant ON platform_app.support_tickets (tenant_id);
  CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON platform_app.support_tickets (status);
  CREATE INDEX IF NOT EXISTS idx_support_notes_tenant ON platform_app.support_notes (tenant_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_support_ticket_updates_ticket ON platform_app.support_ticket_updates (ticket_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_plan_history_tenant ON platform_app.tenant_plan_history (tenant_id, changed_at DESC);
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V108] create platform support indexes: %', SQLERRM;
END $$;

-- ---------------------------------------------------------------------
-- Grants
-- ---------------------------------------------------------------------
DO $$
BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA tenant_app TO legalcoop;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA platform_app TO legalcoop;
  GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA tenant_app TO legalcoop;
  GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA platform_app TO legalcoop;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V108] grant privileges: %', SQLERRM;
END $$;
