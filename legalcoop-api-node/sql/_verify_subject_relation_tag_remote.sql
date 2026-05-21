\echo === tenant SUBJECT_RELATION_TAG total/empty mapping ===
SELECT
  COUNT(*) AS total_rows,
  COUNT(*) FILTER (WHERE mapping_code IS NULL OR btrim(mapping_code) = '') AS empty_mapping_rows
FROM tenant_app.case_status_dict
WHERE dict_type = 'SUBJECT_RELATION_TAG';

\echo === tenant SUBJECT_RELATION_TAG mapping distribution ===
SELECT COALESCE(NULLIF(mapping_code, ''), '<EMPTY>') AS mapping_code, COUNT(*) AS cnt
FROM tenant_app.case_status_dict
WHERE dict_type = 'SUBJECT_RELATION_TAG'
GROUP BY 1
ORDER BY cnt DESC, mapping_code;

\echo === liangjian sample rows ===
SELECT tenant_id, code, mapping_code
FROM tenant_app.case_status_dict
WHERE dict_type = 'SUBJECT_RELATION_TAG'
  AND tenant_id = 'liangjian'
ORDER BY sort_order, code
LIMIT 20;
