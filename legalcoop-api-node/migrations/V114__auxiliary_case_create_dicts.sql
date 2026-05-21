-- V114: auxiliary read-only dictionaries required by the case-create flow
-- Goal:
-- 1) Keep ID_TYPE and CLUE_SOURCE_CATEGORY out of frontend preview-only mocks.
-- 2) Seed them as platform-owned built-ins so tenant runtime has one backend source.

BEGIN;

SELECT set_config('app.platform_bypass', 'true', true);

CREATE SCHEMA IF NOT EXISTS platform_app;

CREATE TABLE IF NOT EXISTS platform_app.case_status_dict (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dict_type VARCHAR(64) NOT NULL,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(128) NOT NULL,
  description TEXT,
  mapping_code VARCHAR(64),
  sort_order INT NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'ENABLED',
  built_in BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uk_platform_case_status_dict_type_code UNIQUE (dict_type, code)
);

INSERT INTO platform_app.case_status_dict (
  dict_type, code, name, description, mapping_code, sort_order, status, built_in
)
VALUES
  ('ID_TYPE', 'ID_CARD', '居民身份证', '中国大陆自然人居民身份证。', NULL, 10, 'ENABLED', TRUE),
  ('ID_TYPE', 'BUSINESS_LICENSE', '统一社会信用代码', '法人和非法人组织统一社会信用代码。', NULL, 20, 'ENABLED', TRUE),
  ('ID_TYPE', 'PASSPORT', '护照', '境内外自然人护照证件号。', NULL, 30, 'ENABLED', TRUE),
  ('ID_TYPE', 'OTHER_ID', '其他证件', '无法归入身份证、统一社会信用代码或护照的其他证件。', NULL, 40, 'ENABLED', TRUE),
  ('CLUE_SOURCE_CATEGORY', 'PARTY_PROVIDED', '当事人提供', '由委托人、联系人或其授权人员直接提供。', NULL, 10, 'ENABLED', TRUE),
  ('CLUE_SOURCE_CATEGORY', 'COURT_PUBLIC', '法院公开', '来自法院公开信息、执行公开或法院反馈。', NULL, 20, 'ENABLED', TRUE),
  ('CLUE_SOURCE_CATEGORY', 'LAWYER_SURVEY', '律师调查', '由律师团队调查、访谈或外勤核实获得。', NULL, 30, 'ENABLED', TRUE),
  ('CLUE_SOURCE_CATEGORY', 'THIRD_PARTY_PLATFORM', '第三方平台', '来自工商、征信、商业数据库或第三方平台。', NULL, 40, 'ENABLED', TRUE),
  ('CLUE_SOURCE_CATEGORY', 'OTHER', '其他', '暂无法归入既有来源类别的其他来源。', NULL, 50, 'ENABLED', TRUE)
ON CONFLICT (dict_type, code) DO UPDATE
SET name = EXCLUDED.name,
    description = EXCLUDED.description,
    mapping_code = EXCLUDED.mapping_code,
    sort_order = EXCLUDED.sort_order,
    status = EXCLUDED.status,
    built_in = TRUE,
    updated_at = NOW();

COMMIT;