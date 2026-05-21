package com.legalcoop.bootstrap.platform;

import com.legalcoop.common.exception.PermissionDeniedException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * DB-backed platform permission service.
 * Queries platform_app.platform_users → platform_role_permissions.
 * Completely separate from tenant PermissionService.
 */
@Service
public class PlatformPermissionService {

    private final JdbcTemplate jdbcTemplate;

    public PlatformPermissionService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void requirePermission(String permissionCode) {
        if (!hasPermission(permissionCode)) {
            throw new PermissionDeniedException("Platform permission denied: " + permissionCode);
        }
    }

    public boolean hasPermission(String permissionCode) {
        String userId = PlatformContextHolder.getUserId();
        if (userId == null) return false;

        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM platform_app.platform_role_permissions prp " +
            "JOIN platform_app.platform_users pu ON pu.role_id = prp.role_id " +
            "WHERE pu.user_id = ? AND prp.permission_code = ?",
            Integer.class, userId, permissionCode
        );

        return count != null && count > 0;
    }
}
