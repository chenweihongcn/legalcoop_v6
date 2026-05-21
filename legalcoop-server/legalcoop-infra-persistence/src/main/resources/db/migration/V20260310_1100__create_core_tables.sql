-- =====================================================================
-- V20260310_1100__create_core_tables.sql
-- Core tables per docs/12-database-design-specification.md §5
-- Only the M1 minimal set: 8 tables
-- =====================================================================

-- 1. platform_app.tenants
CREATE TABLE platform_app.tenants (
    id              VARCHAR(40) PRIMARY KEY,
    slug            VARCHAR(64) NOT NULL UNIQUE,
    name            VARCHAR(256) NOT NULL,
    status          VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    plan_code       VARCHAR(64) NOT NULL DEFAULT 'STANDARD',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. tenant_app.cases (per doc 12 §5.1)
CREATE TABLE tenant_app.cases (
    id                      VARCHAR(40) PRIMARY KEY,
    tenant_id               VARCHAR(40) NOT NULL,
    case_no                 VARCHAR(128) NOT NULL,
    case_title              VARCHAR(256) NOT NULL,
    stage_code              VARCHAR(64) NOT NULL,
    track_investigation_open BOOLEAN NOT NULL DEFAULT true,
    case_type               VARCHAR(64) NOT NULL,
    principal_amount        NUMERIC(18,2) NOT NULL DEFAULT 0,
    currency_code           VARCHAR(16) NOT NULL DEFAULT 'CNY',
    client_visible          BOOLEAN NOT NULL DEFAULT false,
    owner_user_id           VARCHAR(40),
    created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at              TIMESTAMPTZ,
    CONSTRAINT uk_cases_tenant_case_no UNIQUE (tenant_id, case_no)
);
CREATE INDEX idx_cases_tenant_stage ON tenant_app.cases(tenant_id, stage_code);
CREATE INDEX idx_cases_tenant_owner ON tenant_app.cases(tenant_id, owner_user_id);

-- 3. tenant_app.subjects (per doc 12 §5.2)
CREATE TABLE tenant_app.subjects (
    id                  VARCHAR(40) PRIMARY KEY,
    tenant_id           VARCHAR(40) NOT NULL,
    subject_kind        VARCHAR(32) NOT NULL,
    name                VARCHAR(256) NOT NULL,
    normalized_name     VARCHAR(256),
    id_type             VARCHAR(32),
    id_no_masked        VARCHAR(128),
    mobile_masked       VARCHAR(64),
    risk_level          VARCHAR(16),
    source_type         VARCHAR(32) NOT NULL DEFAULT 'MANUAL',
    status              VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_subjects_tenant_name ON tenant_app.subjects(tenant_id, normalized_name);

-- 4. tenant_app.subject_relations (per doc 12 §5.3)
CREATE TABLE tenant_app.subject_relations (
    id                  VARCHAR(40) PRIMARY KEY,
    tenant_id           VARCHAR(40) NOT NULL,
    case_id             VARCHAR(40) NOT NULL,
    source_subject_id   VARCHAR(40) NOT NULL,
    target_subject_id   VARCHAR(40) NOT NULL,
    relation_type       VARCHAR(64) NOT NULL,
    strength_code       VARCHAR(8) NOT NULL DEFAULT 'E1',
    score_code          VARCHAR(8) NOT NULL DEFAULT 'A',
    source_type         VARCHAR(32) NOT NULL,
    source_ref_id       VARCHAR(40),
    happened_at         TIMESTAMPTZ,
    created_by          VARCHAR(40),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_subrel_tenant_case ON tenant_app.subject_relations(tenant_id, case_id);
CREATE INDEX idx_subrel_tenant_source ON tenant_app.subject_relations(tenant_id, source_subject_id);

-- 5. tenant_app.asset_clues (per doc 12 §5.4)
CREATE TABLE tenant_app.asset_clues (
    id                  VARCHAR(40) PRIMARY KEY,
    tenant_id           VARCHAR(40) NOT NULL,
    case_id             VARCHAR(40) NOT NULL,
    linked_subject_id   VARCHAR(40),
    clue_type           VARCHAR(64) NOT NULL,
    title               VARCHAR(256) NOT NULL,
    detail_json         JSONB NOT NULL DEFAULT '{}'::jsonb,
    verification_status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    evidence_level      VARCHAR(8) NOT NULL DEFAULT 'E2',
    score_code          VARCHAR(8) NOT NULL DEFAULT 'B',
    source_type         VARCHAR(32) NOT NULL,
    source_ref_id       VARCHAR(40),
    next_action_code    VARCHAR(64),
    created_by          VARCHAR(40),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_asset_clues_tenant_case ON tenant_app.asset_clues(tenant_id, case_id);
CREATE INDEX idx_asset_clues_tenant_status ON tenant_app.asset_clues(tenant_id, verification_status);

-- 6. tenant_app.files (per doc 12 §5.7)
CREATE TABLE tenant_app.files (
    id                  VARCHAR(40) PRIMARY KEY,
    tenant_id           VARCHAR(40) NOT NULL,
    case_id             VARCHAR(40),
    object_key          VARCHAR(512) NOT NULL,
    original_name       VARCHAR(256) NOT NULL,
    content_type        VARCHAR(128),
    file_size           BIGINT NOT NULL,
    sha256              VARCHAR(64),
    storage_provider    VARCHAR(32) NOT NULL DEFAULT 'S3',
    linked_entity_type  VARCHAR(32),
    linked_entity_id    VARCHAR(40),
    sensitivity_level   VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
    uploaded_by         VARCHAR(40),
    uploaded_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uk_files_tenant_object_key ON tenant_app.files(tenant_id, object_key);

-- 7. tenant_app.audit_events (per doc 12 §5.8)
CREATE TABLE tenant_app.audit_events (
    id                  VARCHAR(40) PRIMARY KEY,
    tenant_id           VARCHAR(40) NOT NULL,
    actor_user_id       VARCHAR(40),
    actor_role_code     VARCHAR(64),
    action_code         VARCHAR(64) NOT NULL,
    target_type         VARCHAR(32),
    target_id           VARCHAR(40),
    result_code         VARCHAR(32) NOT NULL,
    reason              VARCHAR(512),
    request_id          VARCHAR(64),
    extra_json          JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_audit_events_tenant_time ON tenant_app.audit_events(tenant_id, created_at DESC);
CREATE INDEX idx_audit_events_tenant_action ON tenant_app.audit_events(tenant_id, action_code, created_at DESC);

-- 8. ops_app.outbox_events
CREATE TABLE ops_app.outbox_events (
    id              VARCHAR(40) PRIMARY KEY,
    event_type      VARCHAR(64) NOT NULL,
    aggregate_type  VARCHAR(64) NOT NULL,
    aggregate_id    VARCHAR(40) NOT NULL,
    tenant_id       VARCHAR(40),
    payload_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
    status          VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    retry_count     INT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at    TIMESTAMPTZ
);
CREATE INDEX idx_outbox_status ON ops_app.outbox_events(status, created_at);
