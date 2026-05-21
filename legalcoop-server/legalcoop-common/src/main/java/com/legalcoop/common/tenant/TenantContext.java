package com.legalcoop.common.tenant;

/**
 * Immutable tenant context extracted from JWT.
 */
public record TenantContext(
    String tenantId,
    String userId,
    String roleCode,
    String requestId
) {}
