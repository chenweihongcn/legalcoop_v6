-- PR-6B three-environment real-time read-only verification SQL
-- READONLY ONLY: SELECT statements and psql display directives only

\pset footer off
\pset null '(null)'

\echo =====================================================================
\echo [READONLY] PR-6B verification start
\echo =====================================================================

-- Required variables (can be overridden by -v on psql command line)
\set WL1 'REPLACE_WITH_LOCKED_WL_1'
\set WL2 'REPLACE_WITH_LOCKED_WL_2'
\set WL3 'REPLACE_WITH_LOCKED_WL_3'
\set WL4 'REPLACE_WITH_LOCKED_WL_4'
\set EXPECT_STD_TYPE_COUNT '-1'
\set EXPECT_RULE_COUNT '-1'
\set EXPECT_TENANT_EXT_COUNT '-1'

\echo
\echo [READONLY][S01] Active clue table and core table existence
WITH base AS (
  SELECT
    to_regclass('tenant_app.case_clue') IS NOT NULL AS has_case_clue,
    to_regclass('tenant_app.asset_clues') IS NOT NULL AS has_asset_clues,
    to_regclass('tenant_app.clue_dict') IS NOT NULL AS has_tenant_clue_dict,
    to_regclass('platform_app.clue_dict') IS NOT NULL AS has_platform_clue_dict,
    to_regclass('tenant_app.case_assets') IS NOT NULL AS has_case_assets,
    to_regclass('tenant_app.asset_subject_links') IS NOT NULL AS has_asset_subject_links,
    to_regclass('tenant_app.clue_asset_links') IS NOT NULL AS has_clue_asset_links,
    to_regclass('platform_app.clue_standard_type_dict') IS NOT NULL AS has_std_type_dict,
    to_regclass('platform_app.clue_standard_conversion_rule_dict') IS NOT NULL AS has_std_rule_dict,
    to_regclass('tenant_app.clue_extension_config') IS NOT NULL AS has_tenant_ext
), active AS (
  SELECT
    CASE
      WHEN has_case_clue THEN 'case_clue'
      WHEN has_asset_clues THEN 'asset_clues'
      ELSE 'none'
    END AS active_clue_table,
    *
  FROM base
)
SELECT
  'S01' AS check_id,
  'YES' AS readonly,
  active_clue_table,
  has_case_clue,
  has_asset_clues,
  has_tenant_clue_dict,
  has_platform_clue_dict,
  has_case_assets,
  has_asset_subject_links,
  has_clue_asset_links,
  has_std_type_dict,
  has_std_rule_dict,
  has_tenant_ext
FROM active;

\echo
\echo [READONLY][S02] Historical clue total count
WITH active AS (
  SELECT CASE
    WHEN to_regclass('tenant_app.case_clue') IS NOT NULL THEN 'case_clue'
    WHEN to_regclass('tenant_app.asset_clues') IS NOT NULL THEN 'asset_clues'
    ELSE 'none'
  END AS t
), clue_rows AS (
  SELECT id::text AS clue_id, upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type, coalesce(to_jsonb(c)->>'source_type','') AS source_type
  FROM tenant_app.case_clue c
  WHERE (SELECT t FROM active) = 'case_clue'
  UNION ALL
  SELECT id::text AS clue_id, upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type, coalesce(to_jsonb(c)->>'source_type','') AS source_type
  FROM tenant_app.asset_clues c
  WHERE (SELECT t FROM active) = 'asset_clues'
)
SELECT
  'S02' AS check_id,
  'YES' AS readonly,
  count(*)::bigint AS clue_total
FROM clue_rows;

\echo
\echo [READONLY][S03] Standard type count in historical clues
WITH active AS (
  SELECT CASE
    WHEN to_regclass('tenant_app.case_clue') IS NOT NULL THEN 'case_clue'
    WHEN to_regclass('tenant_app.asset_clues') IS NOT NULL THEN 'asset_clues'
    ELSE 'none'
  END AS t
), clue_rows AS (
  SELECT id::text AS clue_id, upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type
  FROM tenant_app.case_clue c
  WHERE (SELECT t FROM active) = 'case_clue'
  UNION ALL
  SELECT id::text AS clue_id, upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type
  FROM tenant_app.asset_clues c
  WHERE (SELECT t FROM active) = 'asset_clues'
), std_flags AS (
  SELECT to_regclass('platform_app.clue_standard_type_dict') IS NOT NULL AS has_std
), std_xml AS (
  SELECT CASE
    WHEN (SELECT has_std FROM std_flags)
      THEN query_to_xml(
        'SELECT type_code AS c FROM platform_app.clue_standard_type_dict WHERE status = ''ENABLED'' '
        || 'UNION SELECT type_key AS c FROM platform_app.clue_standard_type_dict WHERE status = ''ENABLED''',
        true,
        true,
        ''
      )
    ELSE xmlparse(content '<table/>')
  END AS x
), std_types AS (
  SELECT upper((xpath('./c/text()', r))[1]::text) AS clue_type
  FROM std_xml, unnest(xpath('/table/row', x)) AS r
)
SELECT
  'S03' AS check_id,
  'YES' AS readonly,
  CASE
    WHEN NOT (SELECT has_std FROM std_flags) THEN NULL
    ELSE (SELECT count(*)::bigint FROM clue_rows c JOIN std_types s ON s.clue_type = c.clue_type)
  END AS standard_type_hit_count,
  CASE
    WHEN NOT (SELECT has_std FROM std_flags) THEN 'MISSING_STANDARD_TYPE_DICT'
    ELSE 'OK'
  END AS standard_type_count_status;

\echo
\echo [READONLY][S04] Legacy type but whitelist-auto-mappable count (4 locked rules)
WITH active AS (
  SELECT CASE
    WHEN to_regclass('tenant_app.case_clue') IS NOT NULL THEN 'case_clue'
    WHEN to_regclass('tenant_app.asset_clues') IS NOT NULL THEN 'asset_clues'
    ELSE 'none'
  END AS t
), clue_rows AS (
  SELECT id::text AS clue_id, upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type
  FROM tenant_app.case_clue c
  WHERE (SELECT t FROM active) = 'case_clue'
  UNION ALL
  SELECT id::text AS clue_id, upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type
  FROM tenant_app.asset_clues c
  WHERE (SELECT t FROM active) = 'asset_clues'
), std_flags AS (
  SELECT to_regclass('platform_app.clue_standard_type_dict') IS NOT NULL AS has_std
), std_xml AS (
  SELECT CASE
    WHEN (SELECT has_std FROM std_flags)
      THEN query_to_xml(
        'SELECT type_code AS c FROM platform_app.clue_standard_type_dict WHERE status = ''ENABLED'' '
        || 'UNION SELECT type_key AS c FROM platform_app.clue_standard_type_dict WHERE status = ''ENABLED''',
        true,
        true,
        ''
      )
    ELSE xmlparse(content '<table/>')
  END AS x
), std_types AS (
  SELECT upper((xpath('./c/text()', r))[1]::text) AS clue_type
  FROM std_xml, unnest(xpath('/table/row', x)) AS r
), whitelist AS (
  SELECT upper(v.clue_type) AS clue_type
  FROM (VALUES (:'WL1'), (:'WL2'), (:'WL3'), (:'WL4')) v(clue_type)
)
SELECT
  'S04' AS check_id,
  'YES' AS readonly,
  CASE
    WHEN NOT (SELECT has_std FROM std_flags) THEN NULL
    ELSE (
      SELECT count(*)::bigint
      FROM clue_rows c
      JOIN whitelist w ON w.clue_type = c.clue_type
      LEFT JOIN std_types s ON s.clue_type = c.clue_type
      WHERE s.clue_type IS NULL
    )
  END AS legacy_whitelist_auto_count,
  CASE
    WHEN NOT (SELECT has_std FROM std_flags) THEN 'MISSING_STANDARD_TYPE_DICT'
    ELSE 'OK'
  END AS whitelist_auto_count_status;

\echo
\echo [READONLY][S05] Not auto-mappable and must-manual-audit count
WITH active AS (
  SELECT CASE
    WHEN to_regclass('tenant_app.case_clue') IS NOT NULL THEN 'case_clue'
    WHEN to_regclass('tenant_app.asset_clues') IS NOT NULL THEN 'asset_clues'
    ELSE 'none'
  END AS t
), clue_rows AS (
  SELECT id::text AS clue_id, upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type
  FROM tenant_app.case_clue c
  WHERE (SELECT t FROM active) = 'case_clue'
  UNION ALL
  SELECT id::text AS clue_id, upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type
  FROM tenant_app.asset_clues c
  WHERE (SELECT t FROM active) = 'asset_clues'
), std_flags AS (
  SELECT to_regclass('platform_app.clue_standard_type_dict') IS NOT NULL AS has_std
), std_xml AS (
  SELECT CASE
    WHEN (SELECT has_std FROM std_flags)
      THEN query_to_xml(
        'SELECT type_code AS c FROM platform_app.clue_standard_type_dict WHERE status = ''ENABLED'' '
        || 'UNION SELECT type_key AS c FROM platform_app.clue_standard_type_dict WHERE status = ''ENABLED''',
        true,
        true,
        ''
      )
    ELSE xmlparse(content '<table/>')
  END AS x
), std_types AS (
  SELECT upper((xpath('./c/text()', r))[1]::text) AS clue_type
  FROM std_xml, unnest(xpath('/table/row', x)) AS r
), whitelist AS (
  SELECT upper(v.clue_type) AS clue_type
  FROM (VALUES (:'WL1'), (:'WL2'), (:'WL3'), (:'WL4')) v(clue_type)
)
SELECT
  'S05' AS check_id,
  'YES' AS readonly,
  CASE
    WHEN NOT (SELECT has_std FROM std_flags) THEN NULL
    ELSE (
      SELECT count(*)::bigint
      FROM clue_rows c
      LEFT JOIN std_types s ON s.clue_type = c.clue_type
      LEFT JOIN whitelist w ON w.clue_type = c.clue_type
      WHERE w.clue_type IS NULL
        AND (s.clue_type IS NULL OR c.clue_type = 'ACCOUNT')
    )
  END AS must_manual_audit_count,
  CASE
    WHEN NOT (SELECT has_std FROM std_flags) THEN 'MISSING_STANDARD_TYPE_DICT'
    ELSE 'OK'
  END AS manual_audit_count_status;

\echo
\echo [READONLY][S06] Whitelist hit records (4 locked rules)
WITH active AS (
  SELECT CASE
    WHEN to_regclass('tenant_app.case_clue') IS NOT NULL THEN 'case_clue'
    WHEN to_regclass('tenant_app.asset_clues') IS NOT NULL THEN 'asset_clues'
    ELSE 'none'
  END AS t
), clue_rows AS (
  SELECT id::text AS clue_id,
         upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type,
         coalesce(to_jsonb(c)->>'title','') AS clue_title,
         coalesce(to_jsonb(c)->>'verification_status','') AS verification_status,
         coalesce(to_jsonb(c)->>'source_type','') AS source_type,
         coalesce(to_jsonb(c)->>'created_at','') AS created_at_text
  FROM tenant_app.case_clue c
  WHERE (SELECT t FROM active) = 'case_clue'
  UNION ALL
  SELECT id::text AS clue_id,
         upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type,
         coalesce(to_jsonb(c)->>'title','') AS clue_title,
         coalesce(to_jsonb(c)->>'verification_status','') AS verification_status,
         coalesce(to_jsonb(c)->>'source_type','') AS source_type,
         coalesce(to_jsonb(c)->>'created_at','') AS created_at_text
  FROM tenant_app.asset_clues c
  WHERE (SELECT t FROM active) = 'asset_clues'
), whitelist AS (
  SELECT upper(v.clue_type) AS clue_type
  FROM (VALUES (:'WL1'), (:'WL2'), (:'WL3'), (:'WL4')) v(clue_type)
)
SELECT
  'S06' AS check_id,
  'YES' AS readonly,
  c.clue_id,
  c.clue_type,
  c.clue_title,
  c.verification_status,
  c.source_type,
  c.created_at_text
FROM clue_rows c
JOIN whitelist w ON w.clue_type = c.clue_type
ORDER BY c.created_at_text DESC, c.clue_id
LIMIT 200;

\echo
\echo [READONLY][S07] ACCOUNT manual-audit records
WITH active AS (
  SELECT CASE
    WHEN to_regclass('tenant_app.case_clue') IS NOT NULL THEN 'case_clue'
    WHEN to_regclass('tenant_app.asset_clues') IS NOT NULL THEN 'asset_clues'
    ELSE 'none'
  END AS t
), clue_rows AS (
  SELECT id::text AS clue_id,
         upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type,
         coalesce(to_jsonb(c)->>'title','') AS clue_title,
         coalesce(to_jsonb(c)->>'verification_status','') AS verification_status,
         coalesce(to_jsonb(c)->>'source_type','') AS source_type,
         coalesce(to_jsonb(c)->>'created_at','') AS created_at_text
  FROM tenant_app.case_clue c
  WHERE (SELECT t FROM active) = 'case_clue'
  UNION ALL
  SELECT id::text AS clue_id,
         upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type,
         coalesce(to_jsonb(c)->>'title','') AS clue_title,
         coalesce(to_jsonb(c)->>'verification_status','') AS verification_status,
         coalesce(to_jsonb(c)->>'source_type','') AS source_type,
         coalesce(to_jsonb(c)->>'created_at','') AS created_at_text
  FROM tenant_app.asset_clues c
  WHERE (SELECT t FROM active) = 'asset_clues'
)
SELECT
  'S07' AS check_id,
  'YES' AS readonly,
  clue_id,
  clue_type,
  clue_title,
  verification_status,
  source_type,
  created_at_text
FROM clue_rows
WHERE clue_type = 'ACCOUNT'
ORDER BY created_at_text DESC, clue_id
LIMIT 200;

\echo
\echo [READONLY][S08] Legacy dict and clue table existence
SELECT
  'S08' AS check_id,
  'YES' AS readonly,
  to_regclass('platform_app.clue_dict') IS NOT NULL AS has_platform_clue_dict,
  to_regclass('tenant_app.clue_dict') IS NOT NULL AS has_tenant_clue_dict,
  to_regclass('tenant_app.case_clue') IS NOT NULL AS has_case_clue,
  to_regclass('tenant_app.asset_clues') IS NOT NULL AS has_asset_clues,
  CASE
    WHEN to_regclass('tenant_app.case_clue') IS NOT NULL THEN 'case_clue'
    WHEN to_regclass('tenant_app.asset_clues') IS NOT NULL THEN 'asset_clues'
    ELSE 'none'
  END AS active_clue_table;

\echo
\echo [READONLY][S09] case_assets compatibility structure existence
SELECT
  'S09' AS check_id,
  'YES' AS readonly,
  EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='tenant_app' AND table_name='case_assets') AS has_case_assets,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_assets' AND column_name='source_clue_id') AS has_source_clue_id,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_assets' AND column_name='source_type') AS has_source_type,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_assets' AND column_name='data_source') AS has_data_source,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_assets' AND column_name='source_channel') AS has_source_channel,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_assets' AND column_name='detail_json') AS has_detail_json,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_assets' AND column_name='status') AS has_status,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_assets' AND column_name='exec_status') AS has_exec_status;

\echo
\echo [READONLY][S10] asset_subject_links compatibility structure existence
SELECT
  'S10' AS check_id,
  'YES' AS readonly,
  EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='tenant_app' AND table_name='asset_subject_links') AS has_asset_subject_links,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='asset_subject_links' AND column_name='asset_clue_id') AS has_asset_clue_id,
  EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='asset_subject_links' AND column_name='case_asset_id') AS has_case_asset_id,
  COALESCE((
    SELECT data_type
    FROM information_schema.columns
    WHERE table_schema='tenant_app' AND table_name='asset_subject_links' AND column_name='asset_clue_id'
    LIMIT 1
  ), '(null)') AS asset_clue_id_data_type;

\echo
\echo [READONLY][S11] clue_asset_links current row count
SELECT
  'S11' AS check_id,
  'YES' AS readonly,
  CASE
    WHEN to_regclass('tenant_app.clue_asset_links') IS NULL THEN NULL
    ELSE (SELECT count(*)::bigint FROM tenant_app.clue_asset_links)
  END AS clue_asset_links_count;

\echo
\echo [READONLY][S12] Reverse shadow clue source records (FROM_LEDGER)
WITH active AS (
  SELECT CASE
    WHEN to_regclass('tenant_app.case_clue') IS NOT NULL THEN 'case_clue'
    WHEN to_regclass('tenant_app.asset_clues') IS NOT NULL THEN 'asset_clues'
    ELSE 'none'
  END AS t
), clue_rows AS (
  SELECT id::text AS clue_id,
         upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type,
         coalesce(to_jsonb(c)->>'title','') AS clue_title,
         coalesce(to_jsonb(c)->>'source_type','') AS source_type,
         coalesce(to_jsonb(c)->>'created_at','') AS created_at_text
  FROM tenant_app.case_clue c
  WHERE (SELECT t FROM active) = 'case_clue'
  UNION ALL
  SELECT id::text AS clue_id,
         upper(coalesce(to_jsonb(c)->>'clue_type','')) AS clue_type,
         coalesce(to_jsonb(c)->>'title','') AS clue_title,
         coalesce(to_jsonb(c)->>'source_type','') AS source_type,
         coalesce(to_jsonb(c)->>'created_at','') AS created_at_text
  FROM tenant_app.asset_clues c
  WHERE (SELECT t FROM active) = 'asset_clues'
)
SELECT
  'S12' AS check_id,
  'YES' AS readonly,
  count(*)::bigint AS from_ledger_count
FROM clue_rows
WHERE upper(source_type) = 'FROM_LEDGER';

\echo
\echo [READONLY][S13] Platform standard directory and conversion rule counts
WITH std AS (
  SELECT
    CASE WHEN to_regclass('platform_app.clue_standard_type_dict') IS NULL THEN NULL
         ELSE (
           (xpath('/table/row/c/text()', query_to_xml('SELECT count(*)::bigint AS c FROM platform_app.clue_standard_type_dict', true, true, '')))[1]::text::bigint
         )
    END AS standard_type_count,
    CASE WHEN to_regclass('platform_app.clue_standard_conversion_rule_dict') IS NULL THEN NULL
         ELSE (
           (xpath('/table/row/c/text()', query_to_xml('SELECT count(*)::bigint AS c FROM platform_app.clue_standard_conversion_rule_dict', true, true, '')))[1]::text::bigint
         )
    END AS conversion_rule_count,
    CASE WHEN to_regclass('tenant_app.clue_extension_config') IS NULL THEN NULL
         ELSE (
           (xpath('/table/row/c/text()', query_to_xml('SELECT count(*)::bigint AS c FROM tenant_app.clue_extension_config', true, true, '')))[1]::text::bigint
         )
    END AS tenant_extension_count
)
SELECT
  'S13' AS check_id,
  'YES' AS readonly,
  standard_type_count,
  conversion_rule_count,
  tenant_extension_count,
  CASE
    WHEN :'EXPECT_STD_TYPE_COUNT' = '-1' OR standard_type_count IS NULL THEN '(skip)'
    WHEN standard_type_count = (:'EXPECT_STD_TYPE_COUNT')::bigint THEN 'PASS'
    ELSE 'FAIL'
  END AS standard_type_count_check,
  CASE
    WHEN :'EXPECT_RULE_COUNT' = '-1' OR conversion_rule_count IS NULL THEN '(skip)'
    WHEN conversion_rule_count = (:'EXPECT_RULE_COUNT')::bigint THEN 'PASS'
    ELSE 'FAIL'
  END AS conversion_rule_count_check,
  CASE
    WHEN :'EXPECT_TENANT_EXT_COUNT' = '-1' OR tenant_extension_count IS NULL THEN '(skip)'
    WHEN tenant_extension_count = (:'EXPECT_TENANT_EXT_COUNT')::bigint THEN 'PASS'
    ELSE 'FAIL'
  END AS tenant_extension_count_check
FROM std;

\echo
\echo [READONLY][S14] PR-1 to PR-5 key outcome proxy checks (structure/linkage only)
WITH active AS (
  SELECT CASE
    WHEN to_regclass('tenant_app.case_clue') IS NOT NULL THEN 'case_clue'
    WHEN to_regclass('tenant_app.asset_clues') IS NOT NULL THEN 'asset_clues'
    ELSE 'none'
  END AS t
), probe AS (
  SELECT
    (SELECT t FROM active) AS active_table,
    to_regclass('tenant_app.case_clue') IS NOT NULL AS has_case_clue,
    to_regclass('tenant_app.asset_clues') IS NOT NULL AS has_asset_clues,
    to_regclass('platform_app.clue_dict') IS NOT NULL AS has_platform_clue_dict,
    to_regclass('platform_app.clue_standard_type_dict') IS NOT NULL AS has_std_type_dict,
    to_regclass('platform_app.clue_standard_conversion_rule_dict') IS NOT NULL AS has_std_rule_dict,
    to_regclass('tenant_app.case_assets') IS NOT NULL AS has_case_assets,
    to_regclass('tenant_app.clue_asset_links') IS NOT NULL AS has_clue_asset_links,
    to_regclass('tenant_app.asset_subject_links') IS NOT NULL AS has_asset_subject_links
)
SELECT
  'S14' AS check_id,
  'YES' AS readonly,
  active_table,
  has_case_clue,
  has_asset_clues,
  has_platform_clue_dict,
  has_std_type_dict,
  has_std_rule_dict,
  has_case_assets,
  has_clue_asset_links,
  has_asset_subject_links,
  CASE WHEN active_table <> 'none' AND has_platform_clue_dict AND has_case_assets THEN 'PASS' ELSE 'FAIL' END AS pr1_pr5_proxy_status
FROM probe;

\echo
\echo =====================================================================
\echo [READONLY] PR-6B verification end
\echo =====================================================================
