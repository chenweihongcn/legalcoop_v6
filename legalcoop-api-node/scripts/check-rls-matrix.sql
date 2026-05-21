-- ═══════════════════════════════════════════════════════════
-- RLS 矩阵查询 — 输出 tenant_app + platform_app 所有表的 RLS 状态
-- 只读查询，不修改任何数据
-- ═══════════════════════════════════════════════════════════

SELECT
    n.nspname                                   AS schema_name,
    c.relname                                   AS table_name,
    -- 是否有 tenant_id 列
    EXISTS (
        SELECT 1 FROM pg_attribute a
        WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped
    )                                           AS has_tenant_id,
    -- RLS 是否启用
    c.relrowsecurity                            AS rls_enabled,
    -- FORCE RLS 是否启用
    c.relforcerowsecurity                       AS force_rls,
    -- 策略数量
    COALESCE(pol.policy_count, 0)               AS policy_count,
    -- 策略名称列表
    COALESCE(pol.policy_names, '—')             AS policy_names,
    -- 是否有 USING 子句
    COALESCE(pol.has_using, false)              AS has_using,
    -- 是否有 WITH CHECK 子句
    COALESCE(pol.has_with_check, false)         AS has_with_check,
    -- 是否有 platform_bypass 相关策略
    COALESCE(pol.has_bypass_policy, false)      AS has_bypass_policy,
    -- bypass 策略详情
    COALESCE(pol.bypass_policy_detail, '—')     AS bypass_policy_detail
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
LEFT JOIN LATERAL (
    SELECT
        COUNT(*)::int                                           AS policy_count,
        string_agg(p.polname, ', ' ORDER BY p.polname)         AS policy_names,
        bool_or(p.polqual IS NOT NULL)                         AS has_using,
        bool_or(p.polwithcheck IS NOT NULL)                    AS has_with_check,
        bool_or(pg_get_expr(p.polqual, p.polrelid) LIKE '%platform_bypass%'
             OR pg_get_expr(p.polwithcheck, p.polrelid) LIKE '%platform_bypass%')
                                                                AS has_bypass_policy,
        string_agg(
            CASE WHEN pg_get_expr(p.polqual, p.polrelid) LIKE '%platform_bypass%'
                   OR pg_get_expr(p.polwithcheck, p.polrelid) LIKE '%platform_bypass%'
                 THEN p.polname || ': ' || pg_get_expr(p.polqual, p.polrelid)
                 ELSE NULL
            END,
            ' | '
        )                                                       AS bypass_policy_detail
    FROM pg_policy p
    WHERE p.polrelid = c.oid
) pol ON true
WHERE
    c.relkind = 'r'                           -- 仅普通表
    AND n.nspname IN ('tenant_app', 'platform_app')
ORDER BY
    n.nspname,
    c.relname;
