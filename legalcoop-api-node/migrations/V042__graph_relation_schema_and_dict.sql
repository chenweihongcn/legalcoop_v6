-- V042: 图谱主体关系 schema 扩展 + 字典命名空间种子数据
-- 1. 扩展 subject_relations 表（关系属性：持股比例、关系属性JSONB、方向性、核实状态）
-- 2. 新增 asset_subject_links 表（财产多所有权人支持）
-- 3. 在 matter_dict 中种入 __GRAPH__:SUBJECT_RELATION 和 __GRAPH__:ASSET_OWNERSHIP 命名空间

BEGIN;

-- ── 1. 扩展 subject_relations ──────────────────────────────────────────────
DO $$
BEGIN
  ALTER TABLE tenant_app.subject_relations  
    ADD COLUMN IF NOT EXISTS share_percentage NUMERIC(5,2),        -- 持股比例 (REL_SHAREHOLDING)  
    ADD COLUMN IF NOT EXISTS relation_attrs   JSONB DEFAULT '{}',  -- 扩展属性（如特殊说明）  
    ADD COLUMN IF NOT EXISTS direction_type   VARCHAR(20) DEFAULT 'DIRECTED',  -- DIRECTED | UNDIRECTED  
    ADD COLUMN IF NOT EXISTS is_verified      BOOLEAN NOT NULL DEFAULT FALSE,  -- 经律师核实  
    ADD COLUMN IF NOT EXISTS data_source      VARCHAR(64);         -- 数据来源（如企查查/法院文书）  
    
  COMMENT ON COLUMN tenant_app.subject_relations.share_percentage IS '持股比例，仅 REL_SHAREHOLDING 有效，范围 0.01~100.00';  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V042__graph_relation_schema_and_dict.sql] ALTER TABLE tenant_app.subject_relations: %', SQLERRM;
END $$;
COMMENT ON COLUMN tenant_app.subject_relations.direction_type   IS 'DIRECTED=有向（A→B），UNDIRECTED=无向（配偶/兄弟姐妹）';
COMMENT ON COLUMN tenant_app.subject_relations.is_verified      IS '律师已核实该关系真实性';
COMMENT ON COLUMN tenant_app.subject_relations.data_source      IS '信息来源，如：企查查、工商局、法院文书、当事人陈述';

-- ── 2. 财产多所有权人关联表 asset_subject_links ─────────────────────────────
CREATE TABLE IF NOT EXISTS tenant_app.asset_subject_links (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        VARCHAR(64) NOT NULL,
  case_id          VARCHAR(64) NOT NULL,
  asset_clue_id    UUID        NOT NULL,   -- 指向 asset_clues.id 或 case_clue.id
  subject_id       VARCHAR(64) NOT NULL,   -- 指向 subjects.id
  ownership_type   VARCHAR(40) NOT NULL DEFAULT 'OWN_REGISTERED',
                   -- 来自 __GRAPH__:ASSET_OWNERSHIP 命名空间
  share_percentage NUMERIC(5,2),           -- 共有份额（可为空）
  is_primary       BOOLEAN NOT NULL DEFAULT FALSE,  -- 是否为主要权利人
  note             TEXT,
  created_by       VARCHAR(64),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE  tenant_app.asset_subject_links IS '财产-主体多方所有权关联，支持多个主体对同一财产持有不同权利身份';
COMMENT ON COLUMN tenant_app.asset_subject_links.ownership_type IS '引用 matter_dict 的 __GRAPH__:ASSET_OWNERSHIP 命名空间';

DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_asl_case_tenant  
    ON tenant_app.asset_subject_links (tenant_id, case_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V042__graph_relation_schema_and_dict.sql] CREATE INDEX IF NOT EXISTS idx_asl_case_tenant: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_asl_asset_clue  
    ON tenant_app.asset_subject_links (asset_clue_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V042__graph_relation_schema_and_dict.sql] CREATE INDEX IF NOT EXISTS idx_asl_asset_clue: %', SQLERRM;
END $$;
DO $$
BEGIN
  CREATE INDEX IF NOT EXISTS idx_asl_subject  
    ON tenant_app.asset_subject_links (subject_id);  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V042__graph_relation_schema_and_dict.sql] CREATE INDEX IF NOT EXISTS idx_asl_subject: %', SQLERRM;
END $$;

-- RLS 隔离（与其他表保持一致）
DO $$
BEGIN
  ALTER TABLE tenant_app.asset_subject_links ENABLE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V042__graph_relation_schema_and_dict.sql] ALTER TABLE tenant_app.asset_subject_links ENABLE ROW LEVEL : %', SQLERRM;
END $$;
DO $$
BEGIN
  ALTER TABLE tenant_app.asset_subject_links FORCE ROW LEVEL SECURITY;  
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'SKIP [V042__graph_relation_schema_and_dict.sql] ALTER TABLE tenant_app.asset_subject_links FORCE ROW LEVEL S: %', SQLERRM;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'tenant_app'
      AND tablename  = 'asset_subject_links'
      AND policyname = 'p_asset_subject_links_tenant_isolation'
  ) THEN
    CREATE POLICY p_asset_subject_links_tenant_isolation
      ON tenant_app.asset_subject_links
      USING (
        tenant_id = current_setting('app.current_tenant', true)
        OR current_setting('app.platform_bypass', true) = 'true'
      );
  END IF;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON tenant_app.asset_subject_links TO legalcoop;

-- ── 3. matter_dict 图谱关系类型种子数据 ────────────────────────────────────
-- 命名空间约定：
--   __GRAPH__:SUBJECT_RELATION  主体→主体 的关系类型
--   __GRAPH__:ASSET_OWNERSHIP   主体→财产 的权利身份
-- 与已有 __IDENTITY__:PERSON_TYPE / __IDENTITY__:CASE_ROLE 保持同样规范

DO $$
DECLARE
  tid TEXT;
BEGIN
  FOR tid IN (
    SELECT DISTINCT tenant_id::text
    FROM   tenant_app.tenant_users
    WHERE  tenant_id IS NOT NULL
    UNION
    SELECT 'T-GMGEKD'
  ) LOOP

    -- ─── 主体间关系类型 __GRAPH__:SUBJECT_RELATION ────────────────────────
    -- direction_type 约定写在 description 末尾 [DIRECTED] / [UNDIRECTED]，
    -- 供前端在创建关系时预填方向。
    INSERT INTO tenant_app.matter_dict
      (tenant_id, code, name, parent_code, sort_order, status, description, built_in)
    VALUES
      (tid, 'REL_CONTROLS',
       '实际控制',     '__GRAPH__:SUBJECT_RELATION', 10,  'ENABLED',
       'A 对 B 实施实际控制（如实控人与企业）[DIRECTED]', TRUE),
      (tid, 'REL_SHAREHOLDING',
       '股权持有',     '__GRAPH__:SUBJECT_RELATION', 20,  'ENABLED',
       'A 持有 B 公司股权，可填写持股比例 [DIRECTED]', TRUE),
      (tid, 'REL_LEGAL_REP',
       '法定代表人',   '__GRAPH__:SUBJECT_RELATION', 30,  'ENABLED',
       '自然人 A 担任企业 B 的法定代表人 [DIRECTED]', TRUE),
      (tid, 'REL_SPOUSE',
       '配偶',         '__GRAPH__:SUBJECT_RELATION', 40,  'ENABLED',
       '夫妻关系，涉及夫妻共同财产调查 [UNDIRECTED]', TRUE),
      (tid, 'REL_PARENT_CHILD',
       '亲子',         '__GRAPH__:SUBJECT_RELATION', 50,  'ENABLED',
       '父母（source）与子女（target）关系，关注赠与/代持 [DIRECTED]', TRUE),
      (tid, 'REL_SIBLING',
       '兄弟姐妹',     '__GRAPH__:SUBJECT_RELATION', 60,  'ENABLED',
       '兄弟姐妹关系 [UNDIRECTED]', TRUE),
      (tid, 'REL_GUARANTOR',
       '担保人',       '__GRAPH__:SUBJECT_RELATION', 70,  'ENABLED',
       'A 为 B 的债务提供担保（关注连带责任） [DIRECTED]', TRUE),
      (tid, 'REL_AFFILIATE',
       '关联企业',     '__GRAPH__:SUBJECT_RELATION', 80,  'ENABLED',
       '受同一实控人控制的关联/兄弟公司 [UNDIRECTED]', TRUE),
      (tid, 'REL_NOMINEE',
       '代持',         '__GRAPH__:SUBJECT_RELATION', 90,  'ENABLED',
       'A 名义持有，B（source）为实际控制人 [DIRECTED]', TRUE),
      (tid, 'REL_DEBTOR_OF',
       '债务关系',     '__GRAPH__:SUBJECT_RELATION', 100, 'ENABLED',
       'A（source）欠 B 的债务，可作为可执行债权线索 [DIRECTED]', TRUE),
      (tid, 'REL_EMPLOYED_BY',
       '雇佣关系',     '__GRAPH__:SUBJECT_RELATION', 110, 'ENABLED',
       'A 受雇于 B，追查工资账户收入线索 [DIRECTED]', TRUE),
      (tid, 'REL_PARTNER',
       '合伙人',       '__GRAPH__:SUBJECT_RELATION', 120, 'ENABLED',
       '共同经营合伙关系 [UNDIRECTED]', TRUE)
    ON CONFLICT (tenant_id, code) DO NOTHING;

    -- ─── 主体对财产的权利身份 __GRAPH__:ASSET_OWNERSHIP ──────────────────
    INSERT INTO tenant_app.matter_dict
      (tenant_id, code, name, parent_code, sort_order, status, description, built_in)
    VALUES
      (tid, 'OWN_REGISTERED',
       '登记权利人',   '__GRAPH__:ASSET_OWNERSHIP', 10,  'ENABLED',
       '财产登记机关登记的名义权利人（不动产/车辆/股权）', TRUE),
      (tid, 'OWN_ACTUAL',
       '实际控制人',   '__GRAPH__:ASSET_OWNERSHIP', 20,  'ENABLED',
       '实际控制该财产但未登记，存在代持或隐名持有情形', TRUE),
      (tid, 'OWN_JOINT',
       '共有人',       '__GRAPH__:ASSET_OWNERSHIP', 30,  'ENABLED',
       '夫妻共同财产或其他形式的共有权利人，可填写份额', TRUE),
      (tid, 'OWN_LEGAL_REP',
       '企业法定代表人', '__GRAPH__:ASSET_OWNERSHIP', 40, 'ENABLED',
       '通过担任企业法定代表人间接控制企业名下资产', TRUE),
      (tid, 'OWN_CLAIMANT',
       '权利主张人',   '__GRAPH__:ASSET_OWNERSHIP', 50,  'ENABLED',
       '对该财产主张权利但尚未确权（诉争/执行异议状态）', TRUE),
      (tid, 'OWN_BENEFICIAL',
       '受益人',       '__GRAPH__:ASSET_OWNERSHIP', 60,  'ENABLED',
       '信托、保险等安排下的受益人', TRUE)
    ON CONFLICT (tenant_id, code) DO NOTHING;

  END LOOP;
END $$;

COMMIT;
