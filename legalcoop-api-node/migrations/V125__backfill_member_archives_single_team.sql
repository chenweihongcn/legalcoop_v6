BEGIN;

INSERT INTO tenant_app.tenant_user_profile (
    id,
    tenant_id,
    user_id,
    professional_identity,
    team_rank,
    is_team_lead,
    employment_type,
    status,
    created_by,
    updated_by,
    created_at,
    updated_at
)
SELECT
    gen_random_uuid(),
    tu.tenant_id,
    tu.user_id,
    CASE
        WHEN UPPER(COALESCE(tu.role_code, '')) IN ('TENANT_INVESTIGATOR', 'INVESTIGATOR') THEN 'LAWYER_ASSISTANT'
        WHEN UPPER(COALESCE(tu.role_code, '')) IN ('TENANT_FINANCE_SPECIALIST', 'FINANCE_OFFICER') THEN 'SUPPORT_STAFF'
        WHEN UPPER(COALESCE(tu.role_code, '')) IN ('TENANT_LAWYER_ASSISTANT', 'PARALEGAL', 'ASSISTANT', 'RESTRICTED_VIEWER') THEN 'LAWYER_ASSISTANT'
        ELSE 'PRACTICING_LAWYER'
    END AS professional_identity,
    'MEMBER' AS team_rank,
    CASE
        WHEN UPPER(COALESCE(tu.role_code, '')) IN ('TENANT_TEAM_LEAD', 'TEAM_LEAD', 'TEAM_ADMIN') THEN TRUE
        ELSE FALSE
    END AS is_team_lead,
    'INTERNAL' AS employment_type,
    CASE
        WHEN UPPER(COALESCE(tu.status, 'ACTIVE')) = 'DISABLED' THEN 'DISABLED'
        ELSE 'ACTIVE'
    END AS status,
    'migration:V125' AS created_by,
    'migration:V125' AS updated_by,
    COALESCE(tu.created_at, NOW()) AS created_at,
    NOW() AS updated_at
FROM tenant_app.tenant_users tu
WHERE NOT EXISTS (
    SELECT 1
      FROM tenant_app.tenant_user_profile tup
     WHERE tup.tenant_id = tu.tenant_id
       AND tup.user_id = tu.user_id
);

INSERT INTO tenant_app.tenant_user_capability_tags (
    id,
    tenant_id,
    user_id,
    capability_tag_code,
    enabled,
    granted_by,
    granted_at,
    revoked_at,
    created_at,
    updated_at
)
SELECT
    gen_random_uuid(),
    tu.tenant_id,
    tu.user_id,
    capability_tag_code,
    TRUE,
    'migration:V125',
    NOW(),
    NULL,
    NOW(),
    NOW()
FROM (
    SELECT
        tenant_id,
        user_id,
        CASE
            WHEN UPPER(COALESCE(role_code, '')) IN ('TENANT_INVESTIGATOR', 'INVESTIGATOR') THEN 'INVESTIGATION_SUPPORT'
            WHEN UPPER(COALESCE(role_code, '')) IN ('TENANT_FINANCE_SPECIALIST', 'FINANCE_OFFICER') THEN 'FINANCIAL_PROCESSING'
            WHEN UPPER(COALESCE(role_code, '')) IN ('TENANT_LAWYER_ASSISTANT', 'PARALEGAL', 'ASSISTANT', 'RESTRICTED_VIEWER') THEN 'DOCUMENT_SUPPORT'
            ELSE NULL
        END AS capability_tag_code
    FROM tenant_app.tenant_users
) tu
WHERE tu.capability_tag_code IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
        FROM tenant_app.tenant_user_capability_tags tuct
       WHERE tuct.tenant_id = tu.tenant_id
         AND tuct.user_id = tu.user_id
         AND tuct.capability_tag_code = tu.capability_tag_code
  );

COMMIT;