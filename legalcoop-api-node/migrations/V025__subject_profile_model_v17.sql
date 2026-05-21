-- V025: 主体模型最终版（字段级） — 《民法典》三分法重构
-- 五层结构：主档 + 关系 + 锚点 + 扩展 + 审计
-- Idempotent SQL — safe to re-run

-- ══════════════════════════════════════
-- 1. subject_profile — 团队级主体主档
-- ══════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.subject_profile (
  id                      VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
  tenant_id               VARCHAR(40) NOT NULL,
  subject_no              VARCHAR(40),

  -- A. 一级/二级主体类型（民法典三分法）
  subject_type_lv1        VARCHAR(40) NOT NULL DEFAULT 'NATURAL_PERSON',
    -- NATURAL_PERSON / LEGAL_PERSON / UNINCORPORATED_ORG
  subject_type_lv2        VARCHAR(80),

  -- B. 名称
  subject_name            VARCHAR(256) NOT NULL,
  subject_name_normalized VARCHAR(256),
  short_name              VARCHAR(128),
  former_names_json       JSONB DEFAULT '[]'::jsonb,

  -- C. 强识别锚点
  id_number               VARCHAR(128),           -- 自然人身份证号
  id_number_masked        VARCHAR(128),
  unified_social_credit_code VARCHAR(40),          -- 法人/非法人组织
  org_register_no         VARCHAR(64),
  subject_identity_hash   VARCHAR(128),
  identity_anchor_level   VARCHAR(16) DEFAULT 'WEAK',
    -- STRONG / MEDIUM / WEAK

  -- D. 自然人专属
  gender                  VARCHAR(10),
  birthday                DATE,
  nationality             VARCHAR(40),
  domicile_address        VARCHAR(512),
  residence_address       VARCHAR(512),
  natural_person_status   VARCHAR(20) DEFAULT 'NORMAL',
    -- NORMAL / DECEASED / UNKNOWN

  -- E. 法人/非法人组织专属
  establishment_date      DATE,
  registered_address      VARCHAR(512),
  business_address        VARCHAR(512),
  registration_authority  VARCHAR(128),
  business_scope          TEXT,
  business_status         VARCHAR(20) DEFAULT 'UNKNOWN',
    -- ACTIVE / REVOKED / CANCELLED / LIQUIDATING / UNKNOWN
  industry_category       VARCHAR(128),
  registered_capital      VARCHAR(64),

  -- F. 联系方式
  contact_mobile          VARCHAR(64),
  contact_phone           VARCHAR(64),
  contact_email           VARCHAR(128),
  contact_wechat          VARCHAR(128),
  contact_address         VARCHAR(512),

  -- G. 代表人/负责人
  representative_role_type VARCHAR(40),
    -- LEGAL_REPRESENTATIVE / RESPONSIBLE_PERSON / EXECUTIVE_PARTNER / INVESTOR / OTHER_REPRESENTATIVE
  representative_name     VARCHAR(128),
  representative_cert_type VARCHAR(40),
  representative_cert_no  VARCHAR(128),
  representative_contact  VARCHAR(128),

  -- H. 共享与审计
  source_case_id          VARCHAR(40),
  source_type             VARCHAR(40),
    -- PARTY_PROVIDED / COURT_INVESTIGATION / LAWYER_INVESTIGATION / FROM_OTHER_CASE / MANUAL_CREATE / IMPORTED
  source_operator_id      VARCHAR(40),
  source_time             TIMESTAMPTZ,
  latest_verified_at      TIMESTAMPTZ,
  latest_verified_by      VARCHAR(40),
  data_confidence_level   VARCHAR(10) DEFAULT 'MEDIUM',
    -- HIGH / MEDIUM / LOW
  merge_status            VARCHAR(20) DEFAULT 'NORMAL',
    -- NORMAL / MERGED_FROM / MERGED_TO
  active_flag             BOOLEAN NOT NULL DEFAULT TRUE,

  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by              VARCHAR(40),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by              VARCHAR(40),
  deleted_flag            BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_sp_tenant       ON tenant_app.subject_profile(tenant_id);
CREATE INDEX IF NOT EXISTS idx_sp_type_lv1     ON tenant_app.subject_profile(subject_type_lv1);
CREATE INDEX IF NOT EXISTS idx_sp_name_norm    ON tenant_app.subject_profile(subject_name_normalized);
CREATE INDEX IF NOT EXISTS idx_sp_id_number    ON tenant_app.subject_profile(tenant_id, id_number) WHERE id_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sp_uscc         ON tenant_app.subject_profile(tenant_id, unified_social_credit_code) WHERE unified_social_credit_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sp_hash         ON tenant_app.subject_profile(subject_identity_hash) WHERE subject_identity_hash IS NOT NULL;

ALTER TABLE tenant_app.subject_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.subject_profile FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='tenant_app' AND tablename='subject_profile'
      AND policyname='p_subject_profile_tenant_isolation'
  ) THEN
    CREATE POLICY p_subject_profile_tenant_isolation
      ON tenant_app.subject_profile
      USING (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
      );
  END IF;
END $$;


-- ══════════════════════════════════════
-- 2. case_subject_relation — 案件级主体关系
-- ══════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.case_subject_relation (
  id                      VARCHAR(40) PRIMARY KEY DEFAULT gen_random_uuid()::varchar,
  tenant_id               VARCHAR(40) NOT NULL,
  case_id                 VARCHAR(40) NOT NULL,
  subject_id              VARCHAR(40) NOT NULL,

  -- B. 本案角色
  case_role_code          VARCHAR(64) NOT NULL DEFAULT 'RELATED_PERSON',
  case_role_name_override VARCHAR(128),
  role_order              INT DEFAULT 0,
  is_primary_role         BOOLEAN DEFAULT FALSE,

  -- C. 案件特有表达
  case_specific_contact   VARCHAR(256),
  case_specific_address   VARCHAR(512),
  case_specific_remark    TEXT,
  litigation_status_in_case VARCHAR(40),
  execution_status_in_case  VARCHAR(40),

  -- D. 风险与责任
  liability_type          VARCHAR(20),
    -- DIRECT / JOINT / SUPPLEMENTARY / UNKNOWN
  obligation_amount       NUMERIC(18,2),
  is_core_target          BOOLEAN DEFAULT FALSE,
  is_control_target       BOOLEAN DEFAULT FALSE,

  -- E. 来源与审计
  source_type             VARCHAR(40),
  source_case_id          VARCHAR(40),
  source_record_id        VARCHAR(40),

  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by              VARCHAR(40),
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by              VARCHAR(40),
  deleted_flag            BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_csr_tenant    ON tenant_app.case_subject_relation(tenant_id);
CREATE INDEX IF NOT EXISTS idx_csr_case      ON tenant_app.case_subject_relation(case_id);
CREATE INDEX IF NOT EXISTS idx_csr_subject   ON tenant_app.case_subject_relation(subject_id);
CREATE INDEX IF NOT EXISTS idx_csr_role      ON tenant_app.case_subject_relation(case_role_code);

ALTER TABLE tenant_app.case_subject_relation ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_app.case_subject_relation FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname='tenant_app' AND tablename='case_subject_relation'
      AND policyname='p_case_subject_relation_tenant_isolation'
  ) THEN
    CREATE POLICY p_case_subject_relation_tenant_isolation
      ON tenant_app.case_subject_relation
      USING (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
      );
  END IF;
END $$;


-- ══════════════════════════════════════
-- 3. 从旧表迁入数据（if old subjects/case_subjects exist）
-- ══════════════════════════════════════
DO $$
BEGIN
  -- Migrate subjects → subject_profile
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='tenant_app' AND table_name='subjects') THEN
    INSERT INTO tenant_app.subject_profile (
      id, tenant_id, subject_type_lv1, subject_name, subject_name_normalized,
      id_number, id_number_masked, unified_social_credit_code,
      identity_anchor_level,
      contact_mobile, contact_email, contact_address,
      domicile_address, residence_address, business_scope,
      source_type, created_at, updated_at
    )
    SELECT
      s.id, s.tenant_id,
      CASE
        WHEN s.subject_kind IN ('NATURAL_PERSON','PERSON','INDIVIDUAL') THEN 'NATURAL_PERSON'
        WHEN s.subject_kind IN ('UNINCORPORATED_ORG','NON_LEGAL_ENTITY') THEN 'UNINCORPORATED_ORG'
        ELSE 'LEGAL_PERSON'
      END,
      s.name,
      LOWER(TRIM(s.name)),
      s.id_number,
      s.id_no_masked,
      CASE WHEN s.subject_kind NOT IN ('NATURAL_PERSON','PERSON','INDIVIDUAL') THEN s.id_number ELSE NULL END,
      CASE
        WHEN s.id_number IS NOT NULL AND s.id_number != '' THEN 'STRONG'
        ELSE 'WEAK'
      END,
      s.mobile_masked,
      s.email,
      s.address,
      s.address,
      s.service_address,
      NULL,
      s.source_type,
      COALESCE(s.created_at, now()),
      COALESCE(s.updated_at, s.created_at, now())
    FROM tenant_app.subjects s
    WHERE NOT EXISTS (SELECT 1 FROM tenant_app.subject_profile sp WHERE sp.id = s.id)
    ON CONFLICT (id) DO NOTHING;
  END IF;

  -- Migrate case_subjects → case_subject_relation
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='tenant_app' AND table_name='case_subjects') THEN
    INSERT INTO tenant_app.case_subject_relation (
      id, tenant_id, case_id, subject_id, case_role_code, created_at, created_by
    )
    SELECT
      cs.id, cs.tenant_id, cs.case_id, cs.subject_id,
      CASE cs.role_in_case
        WHEN 'CLIENT' THEN 'CLIENT'
        WHEN 'APPLICANT' THEN 'APPLICANT_EXECUTION'
        WHEN 'RESPONDENT' THEN 'RESPONDENT'
        WHEN 'DEBTOR' THEN 'PERSON_SUBJECT_TO_EXECUTION'
        WHEN 'GUARANTOR' THEN 'GUARANTOR'
        WHEN 'THIRD_PARTY' THEN 'THIRD_PARTY'
        WHEN 'LEGAL_REP' THEN 'LEGAL_REPRESENTATIVE_IN_CASE'
        WHEN 'ACTUAL_CONTROLLER' THEN 'ACTUAL_CONTROLLER'
        WHEN 'INVESTIGATED' THEN 'CLUE_RELATED_PERSON'
        ELSE 'RELATED_PERSON'
      END,
      COALESCE(cs.created_at, now()),
      cs.added_by
    FROM tenant_app.case_subjects cs
    WHERE NOT EXISTS (SELECT 1 FROM tenant_app.case_subject_relation csr WHERE csr.id = cs.id)
    ON CONFLICT (id) DO NOTHING;
  END IF;
END $$;
