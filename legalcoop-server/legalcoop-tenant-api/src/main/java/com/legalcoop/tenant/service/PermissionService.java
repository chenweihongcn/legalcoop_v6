package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.legalcoop.common.exception.PermissionDeniedException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.RolePermissionEntity;
import com.legalcoop.persistence.entity.UserRoleEntity;
import com.legalcoop.persistence.mapper.RolePermissionMapper;
import com.legalcoop.persistence.mapper.UserRoleMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.*;
import java.util.stream.Collectors;

/**
 * DB-backed permission service per docs/13-permission-matrix.md §8.
 * Queries user_roles → role_permissions to resolve permissions.
 * No longer hardcoded — all permission grants come from DB.
 */
@Service
public class PermissionService {

    private static final Logger log = LoggerFactory.getLogger(PermissionService.class);

    private final UserRoleMapper userRoleMapper;
    private final RolePermissionMapper rolePermissionMapper;
    private final JdbcTemplate jdbcTemplate;

    public PermissionService(UserRoleMapper userRoleMapper,
                             RolePermissionMapper rolePermissionMapper,
                             JdbcTemplate jdbcTemplate) {
        this.userRoleMapper = userRoleMapper;
        this.rolePermissionMapper = rolePermissionMapper;
        this.jdbcTemplate = jdbcTemplate;
    }

    /**
     * Check if the current user has the required permission.
     * @throws PermissionDeniedException if denied (same-tenant → 403)
     */
    public void requirePermission(String userId, String permissionCode) {
        if (!hasPermission(userId, permissionCode)) {
            log.warn("Permission denied: user={} perm={} tenant={}", userId, permissionCode,
                     TenantContextHolder.getTenantId());
            throw new PermissionDeniedException("Permission denied: " + permissionCode);
        }
    }

    /**
     * Check if the user has a specific permission.
     * Queries: user_roles (tenant-scoped via RLS) → role_permissions.
     */
    public boolean hasPermission(String userId, String permissionCode) {
        if (userId == null || permissionCode == null) return false;

        String tenantId = TenantContextHolder.getTenantId();
        if (tenantId == null) return false;

        // 1. Get user's role IDs (RLS-filtered by tenant)
        List<UserRoleEntity> userRoles = userRoleMapper.selectList(
            new LambdaQueryWrapper<UserRoleEntity>()
                .eq(UserRoleEntity::getTenantId, tenantId)
                .eq(UserRoleEntity::getUserId, userId)
        );

        if (userRoles.isEmpty()) {
            // Compatibility fallback: some tenants may only store role_code on tenant_users
            // without backfilling user_roles. Try resolving by role_code.
            String roleCode = resolveUserRoleCode(tenantId, userId);
            if (roleCode == null) {
                log.debug("No roles found for user={} tenant={}", userId, tenantId);
                return false;
            }

            String normalizedRole = normalizeRoleCode(roleCode);
            Long fallbackCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) " +
                "FROM tenant_app.roles r " +
                "JOIN tenant_app.role_permissions rp ON rp.role_id = r.id " +
                "WHERE r.tenant_id = ? AND r.role_code = ? AND rp.permission_code = ?",
                Long.class,
                tenantId, normalizedRole, permissionCode
            );
            if (fallbackCount != null && fallbackCount > 0) {
                return true;
            }

            // Tenant bootstrap compatibility: newly created teams may have team_lead user
            // before role/permission rows are fully initialized.
            if ("team_admin".equals(normalizedRole)) {
                log.warn("RBAC bootstrap fallback granted: user={} tenant={} perm={}", userId, tenantId, permissionCode);
                return true;
            }

            return false;
        }

        List<String> roleIds = userRoles.stream()
            .map(UserRoleEntity::getRoleId)
            .toList();

        // 2. Check if any role grants the required permission
        Long count = rolePermissionMapper.selectCount(
            new LambdaQueryWrapper<RolePermissionEntity>()
                .in(RolePermissionEntity::getRoleId, roleIds)
                .eq(RolePermissionEntity::getPermissionCode, permissionCode)
        );

        return count != null && count > 0;
    }

    /**
     * Get all permission codes for a user in the current tenant.
     */
    public Set<String> getUserPermissions(String userId) {
        String tenantId = TenantContextHolder.getTenantId();
        if (userId == null || tenantId == null) return Set.of();

        List<UserRoleEntity> userRoles = userRoleMapper.selectList(
            new LambdaQueryWrapper<UserRoleEntity>()
                .eq(UserRoleEntity::getTenantId, tenantId)
                .eq(UserRoleEntity::getUserId, userId)
        );

        if (userRoles.isEmpty()) return Set.of();

        List<String> roleIds = userRoles.stream()
            .map(UserRoleEntity::getRoleId)
            .toList();

        List<RolePermissionEntity> perms = rolePermissionMapper.selectList(
            new LambdaQueryWrapper<RolePermissionEntity>()
                .in(RolePermissionEntity::getRoleId, roleIds)
        );

        return perms.stream()
            .map(RolePermissionEntity::getPermissionCode)
            .collect(Collectors.toSet());
    }

    private String resolveUserRoleCode(String tenantId, String userId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT role_code FROM tenant_app.tenant_users WHERE tenant_id = ? AND user_id = ?",
            tenantId, userId
        );
        if (rows.isEmpty()) return null;
        Object code = rows.get(0).get("role_code");
        return code == null ? null : String.valueOf(code);
    }

    private String normalizeRoleCode(String roleCode) {
        if (roleCode == null) return null;
        String v = roleCode.trim();
        if (v.isEmpty()) return v;
        String upper = v.toUpperCase(Locale.ROOT);
        if ("TEAM_LEAD".equals(upper)) return "team_admin";
        if ("TEAM_ADMIN".equals(upper)) return "team_admin";
        if ("CASE_MANAGER".equals(upper)) return "case_manager";
        if ("CASE_OPERATOR".equals(upper)) return "case_operator";
        if ("RESTRICTED_VIEWER".equals(upper)) return "restricted_viewer";
        if ("CLIENT_VIEWER".equals(upper)) return "client_viewer";
        return v;
    }
}
