-- V091: 关联案件结构化关系表
-- 替代 cases.related_case_no 单值字段，支持多对多 + 关联类型

CREATE TABLE IF NOT EXISTS tenant_app.case_relations (
    id              VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
    tenant_id       VARCHAR(64) NOT NULL,
    case_id         VARCHAR(40) NOT NULL,
    related_case_id VARCHAR(40) NOT NULL,
    relation_type   VARCHAR(32) NOT NULL,
    description     TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by      VARCHAR(64),
    CONSTRAINT case_relations_no_self CHECK (case_id <> related_case_id)
);

CREATE INDEX IF NOT EXISTS idx_case_relations_tenant_case
    ON tenant_app.case_relations(tenant_id, case_id);

CREATE INDEX IF NOT EXISTS idx_case_relations_related
    ON tenant_app.case_relations(tenant_id, related_case_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_case_relations_pair_type
    ON tenant_app.case_relations(tenant_id, case_id, related_case_id, relation_type);

-- RLS
DO $$ BEGIN
    ALTER TABLE tenant_app.case_relations ENABLE ROW LEVEL SECURITY;
    ALTER TABLE tenant_app.case_relations FORCE ROW LEVEL SECURITY;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'case_relations_tenant_isolation'
                   AND tablename = 'case_relations' AND schemaname = 'tenant_app') THEN
        CREATE POLICY case_relations_tenant_isolation ON tenant_app.case_relations
            AS PERMISSIVE FOR ALL TO public
            USING ((tenant_id::text = current_setting('app.current_tenant', true))
                OR (current_setting('app.platform_bypass', true) = 'true'));
    END IF;
END $$;
