-- V081: 案由字典表 + 程序类别联动 + 种子数据（约80条常用案由）
-- 支持：新建案件窗口"程序识别区"案由联动选择

-- ═══════════════════════════════════════
-- 1. platform_app.cause_of_action_dict（平台级）
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS platform_app.cause_of_action_dict (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code                      VARCHAR(64) NOT NULL UNIQUE,
    name                      VARCHAR(255) NOT NULL,
    parent_code               VARCHAR(64),           -- NULL=一级案由, 非NULL=二级案由
    level                     INT NOT NULL DEFAULT 1,
    category                  VARCHAR(64),            -- 案由大类（合同/侵权/婚姻家庭等）
    applicable_procedure_codes TEXT[] NOT NULL DEFAULT '{}'::text[],  -- 适用的程序二级分类代码数组
    sort_order                INT NOT NULL DEFAULT 0,
    status                    VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description               TEXT,
    built_in                  BOOLEAN NOT NULL DEFAULT TRUE,
    created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ═══════════════════════════════════════
-- 2. tenant_app.cause_of_action_dict（租户级覆盖/扩展）
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS tenant_app.cause_of_action_dict (
    id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id                 VARCHAR(64) NOT NULL,
    code                      VARCHAR(64) NOT NULL,
    name                      VARCHAR(255) NOT NULL,
    parent_code               VARCHAR(64),
    level                     INT NOT NULL DEFAULT 1,
    category                  VARCHAR(64),
    applicable_procedure_codes TEXT[] NOT NULL DEFAULT '{}'::text[],
    sort_order                INT NOT NULL DEFAULT 0,
    status                    VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
    description               TEXT,
    created_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at                TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_coa_dict_tenant_code UNIQUE (tenant_id, code)
);

-- RLS
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'cause_of_action_dict_tenant_isolation'
                 AND tablename = 'cause_of_action_dict' AND schemaname = 'tenant_app') THEN
    ALTER TABLE tenant_app.cause_of_action_dict ENABLE ROW LEVEL SECURITY;
    CREATE POLICY cause_of_action_dict_tenant_isolation ON tenant_app.cause_of_action_dict
      USING (tenant_id = current_setting('app.current_tenant', true));
  END IF;
END $$;

-- ═══════════════════════════════════════
-- 3. 种子数据：一级案由（约15类）+ 常用二级案由（约65条）
--    applicable_procedure_codes 标注适用程序类别
-- ═══════════════════════════════════════

-- ── 一级案由分类 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_CONTRACT',      '合同纠纷',           NULL, 1, '合同',     '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 1),
  ('COA_TORT',          '侵权责任纠纷',       NULL, 1, '侵权',     '{CIVIL_LITIGATION}', 2),
  ('COA_PROPERTY',      '物权纠纷',           NULL, 1, '物权',     '{CIVIL_LITIGATION}', 3),
  ('COA_MARRIAGE',      '婚姻家庭纠纷',       NULL, 1, '婚姻家庭', '{CIVIL_LITIGATION}', 4),
  ('COA_INHERITANCE',   '继承纠纷',           NULL, 1, '继承',     '{CIVIL_LITIGATION}', 5),
  ('COA_LABOR',         '劳动争议',           NULL, 1, '劳动',     '{CIVIL_LITIGATION,LABOR_ARBITRATION}', 6),
  ('COA_PERSONNEL',     '人事争议',           NULL, 1, '人事',     '{LABOR_ARBITRATION}', 7),
  ('COA_COMPANY',       '公司纠纷',           NULL, 1, '商事',     '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 8),
  ('COA_SECURITIES',    '证券期货纠纷',       NULL, 1, '商事',     '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 9),
  ('COA_INSURANCE',     '保险纠纷',           NULL, 1, '商事',     '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 10),
  ('COA_MARITIME',      '海事海商纠纷',       NULL, 1, '海事',     '{MARITIME_LITIGATION}', 11),
  ('COA_EXEC',          '执行案件',           NULL, 1, '执行',     '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION,LABOR_ARBITRATION,NOTARIZED_DEBT_EXEC,PAYMENT_ORDER,SECURITY_REALIZATION}', 12),
  ('COA_ADMIN',         '行政纠纷',           NULL, 1, '行政',     '{ADMIN_LITIGATION}', 13),
  ('COA_CRIMINAL_CIVIL','刑事附带民事纠纷',   NULL, 1, '刑事',     '{CRIMINAL_LITIGATION}', 14),
  ('COA_IP',            '知识产权纠纷',       NULL, 1, '知产',     '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 15)
ON CONFLICT (code) DO NOTHING;

-- ── 二级案由：合同纠纷 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_CONTRACT_SALE',       '买卖合同纠纷',       'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 1),
  ('COA_CONTRACT_LOAN',       '借款合同纠纷',       'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 2),
  ('COA_CONTRACT_FINANCIAL',  '金融借款合同纠纷',   'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 3),
  ('COA_CONTRACT_PRIVATE_LOAN','民间借贷纠纷',      'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION}', 4),
  ('COA_CONTRACT_LEASE',      '租赁合同纠纷',       'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 5),
  ('COA_CONTRACT_CONSTRUCTION','建设工程合同纠纷',  'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 6),
  ('COA_CONTRACT_SERVICE',    '服务合同纠纷',       'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 7),
  ('COA_CONTRACT_COMMISSION', '委托合同纠纷',       'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 8),
  ('COA_CONTRACT_TRANSPORT',  '运输合同纠纷',       'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 9),
  ('COA_CONTRACT_GUARANTEE',  '保证合同纠纷',       'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 10),
  ('COA_CONTRACT_MORTGAGE',   '抵押合同纠纷',       'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 11),
  ('COA_CONTRACT_PLEDGE',     '质押合同纠纷',       'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 12),
  ('COA_CONTRACT_SUPPLY',     '供用电/水/气合同纠纷','COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION}', 13),
  ('COA_CONTRACT_INSURANCE',  '保险合同纠纷',       'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 14),
  ('COA_CONTRACT_FRANCHISE',  '特许经营合同纠纷',   'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 15),
  ('COA_CONTRACT_OTHER',      '其他合同纠纷',       'COA_CONTRACT', 2, '合同', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 99)
ON CONFLICT (code) DO NOTHING;

-- ── 二级案由：侵权责任纠纷 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_TORT_PERSONAL',       '生命权/健康权/身体权纠纷', 'COA_TORT', 2, '侵权', '{CIVIL_LITIGATION}', 1),
  ('COA_TORT_REPUTATION',     '名誉权纠纷',               'COA_TORT', 2, '侵权', '{CIVIL_LITIGATION}', 2),
  ('COA_TORT_TRAFFIC',        '机动车交通事故责任纠纷',   'COA_TORT', 2, '侵权', '{CIVIL_LITIGATION}', 3),
  ('COA_TORT_MEDICAL',        '医疗损害责任纠纷',         'COA_TORT', 2, '侵权', '{CIVIL_LITIGATION}', 4),
  ('COA_TORT_PRODUCT',        '产品责任纠纷',             'COA_TORT', 2, '侵权', '{CIVIL_LITIGATION}', 5),
  ('COA_TORT_ENVIRONMENT',    '环境污染责任纠纷',         'COA_TORT', 2, '侵权', '{CIVIL_LITIGATION}', 6),
  ('COA_TORT_PROPERTY_DAMAGE','财产损害赔偿纠纷',         'COA_TORT', 2, '侵权', '{CIVIL_LITIGATION}', 7),
  ('COA_TORT_OTHER',          '其他侵权责任纠纷',         'COA_TORT', 2, '侵权', '{CIVIL_LITIGATION}', 99)
ON CONFLICT (code) DO NOTHING;

-- ── 二级案由：物权纠纷 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_PROPERTY_OWNERSHIP',     '所有权纠纷',     'COA_PROPERTY', 2, '物权', '{CIVIL_LITIGATION}', 1),
  ('COA_PROPERTY_USUFRUCT',      '用益物权纠纷',   'COA_PROPERTY', 2, '物权', '{CIVIL_LITIGATION}', 2),
  ('COA_PROPERTY_NEIGHBOR',      '相邻关系纠纷',   'COA_PROPERTY', 2, '物权', '{CIVIL_LITIGATION}', 3),
  ('COA_PROPERTY_COOWN',         '共有纠纷',       'COA_PROPERTY', 2, '物权', '{CIVIL_LITIGATION}', 4)
ON CONFLICT (code) DO NOTHING;

-- ── 二级案由：婚姻家庭纠纷 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_MARRIAGE_DIVORCE',       '离婚纠纷',           'COA_MARRIAGE', 2, '婚姻家庭', '{CIVIL_LITIGATION}', 1),
  ('COA_MARRIAGE_CUSTODY',       '抚养权纠纷',         'COA_MARRIAGE', 2, '婚姻家庭', '{CIVIL_LITIGATION}', 2),
  ('COA_MARRIAGE_ALIMONY',       '赡养纠纷',           'COA_MARRIAGE', 2, '婚姻家庭', '{CIVIL_LITIGATION}', 3),
  ('COA_MARRIAGE_PROPERTY',      '婚姻财产分割纠纷',   'COA_MARRIAGE', 2, '婚姻家庭', '{CIVIL_LITIGATION}', 4),
  ('COA_MARRIAGE_ADOPTION',      '收养关系纠纷',       'COA_MARRIAGE', 2, '婚姻家庭', '{CIVIL_LITIGATION}', 5)
ON CONFLICT (code) DO NOTHING;

-- ── 二级案由：继承纠纷 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_INHERITANCE_STATUTORY',  '法定继承纠纷',   'COA_INHERITANCE', 2, '继承', '{CIVIL_LITIGATION}', 1),
  ('COA_INHERITANCE_WILL',       '遗嘱继承纠纷',   'COA_INHERITANCE', 2, '继承', '{CIVIL_LITIGATION}', 2),
  ('COA_INHERITANCE_BEQUEST',    '遗赠纠纷',       'COA_INHERITANCE', 2, '继承', '{CIVIL_LITIGATION}', 3)
ON CONFLICT (code) DO NOTHING;

-- ── 二级案由：劳动争议 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_LABOR_CONTRACT',          '劳动合同纠纷',       'COA_LABOR', 2, '劳动', '{CIVIL_LITIGATION,LABOR_ARBITRATION}', 1),
  ('COA_LABOR_REMUNERATION',      '追索劳动报酬纠纷',   'COA_LABOR', 2, '劳动', '{CIVIL_LITIGATION,LABOR_ARBITRATION}', 2),
  ('COA_LABOR_INJURY',            '工伤保险待遇纠纷',   'COA_LABOR', 2, '劳动', '{CIVIL_LITIGATION,LABOR_ARBITRATION}', 3),
  ('COA_LABOR_DISMISSAL',         '违法解除劳动合同纠纷','COA_LABOR', 2, '劳动', '{CIVIL_LITIGATION,LABOR_ARBITRATION}', 4),
  ('COA_LABOR_SOCIAL_INSURANCE',  '社会保险纠纷',       'COA_LABOR', 2, '劳动', '{CIVIL_LITIGATION,LABOR_ARBITRATION}', 5)
ON CONFLICT (code) DO NOTHING;

-- ── 二级案由：公司纠纷 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_COMPANY_SHAREHOLDER',    '股东资格确认纠纷',   'COA_COMPANY', 2, '商事', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 1),
  ('COA_COMPANY_TRANSFER',       '股权转让纠纷',       'COA_COMPANY', 2, '商事', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 2),
  ('COA_COMPANY_RESOLUTION',     '公司决议纠纷',       'COA_COMPANY', 2, '商事', '{CIVIL_LITIGATION}', 3),
  ('COA_COMPANY_DISSOLUTION',    '公司解散纠纷',       'COA_COMPANY', 2, '商事', '{CIVIL_LITIGATION}', 4),
  ('COA_COMPANY_DAMAGE',         '损害公司利益纠纷',   'COA_COMPANY', 2, '商事', '{CIVIL_LITIGATION}', 5)
ON CONFLICT (code) DO NOTHING;

-- ── 二级案由：知识产权纠纷 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_IP_COPYRIGHT',    '著作权纠纷',       'COA_IP', 2, '知产', '{CIVIL_LITIGATION}', 1),
  ('COA_IP_TRADEMARK',    '商标权纠纷',       'COA_IP', 2, '知产', '{CIVIL_LITIGATION}', 2),
  ('COA_IP_PATENT',       '专利权纠纷',       'COA_IP', 2, '知产', '{CIVIL_LITIGATION}', 3),
  ('COA_IP_UNFAIR',       '不正当竞争纠纷',   'COA_IP', 2, '知产', '{CIVIL_LITIGATION}', 4),
  ('COA_IP_TRADE_SECRET', '商业秘密纠纷',     'COA_IP', 2, '知产', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION}', 5)
ON CONFLICT (code) DO NOTHING;

-- ── 二级案由：海事海商纠纷 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_MARITIME_CARGO',     '海上货物运输合同纠纷', 'COA_MARITIME', 2, '海事', '{MARITIME_LITIGATION}', 1),
  ('COA_MARITIME_COLLISION', '船舶碰撞损害纠纷',     'COA_MARITIME', 2, '海事', '{MARITIME_LITIGATION}', 2),
  ('COA_MARITIME_INSURANCE', '海上保险合同纠纷',     'COA_MARITIME', 2, '海事', '{MARITIME_LITIGATION}', 3)
ON CONFLICT (code) DO NOTHING;

-- ── 二级案由：行政纠纷 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_ADMIN_PENALTY',       '行政处罚纠纷',       'COA_ADMIN', 2, '行政', '{ADMIN_LITIGATION}', 1),
  ('COA_ADMIN_LICENSE',       '行政许可纠纷',       'COA_ADMIN', 2, '行政', '{ADMIN_LITIGATION}', 2),
  ('COA_ADMIN_COMPENSATION',  '行政赔偿纠纷',       'COA_ADMIN', 2, '行政', '{ADMIN_LITIGATION}', 3),
  ('COA_ADMIN_EXPROPRIATION', '征收征用补偿纠纷',   'COA_ADMIN', 2, '行政', '{ADMIN_LITIGATION}', 4),
  ('COA_ADMIN_CONTRACT',      '行政协议纠纷',       'COA_ADMIN', 2, '行政', '{ADMIN_LITIGATION}', 5)
ON CONFLICT (code) DO NOTHING;

-- ── 二级案由：执行案件 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_EXEC_GENERAL',         '一般执行案件',       'COA_EXEC', 2, '执行', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION,LABOR_ARBITRATION,NOTARIZED_DEBT_EXEC,PAYMENT_ORDER,SECURITY_REALIZATION}', 1),
  ('COA_EXEC_OBJECTION',       '执行异议',           'COA_EXEC', 2, '执行', '{CIVIL_LITIGATION}', 2),
  ('COA_EXEC_OBJECTION_SUIT',  '执行异议之诉',       'COA_EXEC', 2, '执行', '{CIVIL_LITIGATION}', 3),
  ('COA_EXEC_RESUME',          '恢复执行案件',       'COA_EXEC', 2, '执行', '{CIVIL_LITIGATION,COMMERCIAL_ARBITRATION,LABOR_ARBITRATION}', 4),
  ('COA_EXEC_DISTRIBUTION',    '执行分配方案异议之诉','COA_EXEC', 2, '执行', '{CIVIL_LITIGATION}', 5)
ON CONFLICT (code) DO NOTHING;

-- ── 二级案由：刑事附带民事 ──
INSERT INTO platform_app.cause_of_action_dict (code, name, parent_code, level, category, applicable_procedure_codes, sort_order) VALUES
  ('COA_CRIMINAL_DAMAGE',      '刑事附带民事赔偿纠纷', 'COA_CRIMINAL_CIVIL', 2, '刑事', '{CRIMINAL_LITIGATION}', 1)
ON CONFLICT (code) DO NOTHING;
