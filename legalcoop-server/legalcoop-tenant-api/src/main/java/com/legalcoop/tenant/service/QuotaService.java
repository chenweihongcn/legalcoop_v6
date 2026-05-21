package com.legalcoop.tenant.service;

import com.legalcoop.common.tenant.TenantContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/**
 * QuotaService: checks tenant quota limits across seats, cases, and storage.
 * Used by team-side services for enforcement before creating resources.
 */
@Service
public class QuotaService {

    private final JdbcTemplate jdbcTemplate;

    public QuotaService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /**
     * Check if tenant has available seats for new loginable users.
     * @throws QuotaExceededException if seats quota is exceeded
     */
    public void checkSeatsQuota(String tenantId) {
        Integer seatsLimit = queryTenantField(tenantId, "seats_limit");
        if (seatsLimit == null) return; // no limit set

        Integer activeSeats = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.tenant_users WHERE tenant_id = ? AND status = 'ACTIVE' AND login_name IS NOT NULL",
            Integer.class, tenantId);

        if (activeSeats != null && activeSeats >= seatsLimit) {
            throw new QuotaExceededException("USER_SEAT_EXCEEDED",
                "Active loginable users (" + activeSeats + ") have reached seats limit (" + seatsLimit + "). Contact platform administrator.");
        }
    }

    /**
     * Check if tenant has available case quota.
     * @throws QuotaExceededException if case quota is exceeded
     */
    public void checkCaseQuota(String tenantId) {
        Integer caseQuota = queryTenantField(tenantId, "case_quota");
        if (caseQuota == null) return;

        Integer casesCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases WHERE tenant_id = ?",
            Integer.class, tenantId);

        if (casesCount != null && casesCount >= caseQuota) {
            throw new QuotaExceededException("CASE_QUOTA_EXCEEDED",
                "Cases count (" + casesCount + ") has reached quota (" + caseQuota + "). Contact platform administrator.");
        }
    }

    /**
     * Check if tenant has available storage quota.
     * @throws QuotaExceededException if storage quota is exceeded
     */
    public void checkStorageQuota(String tenantId) {
        Integer storageQuotaMb = queryTenantField(tenantId, "storage_quota_mb");
        if (storageQuotaMb == null) return;

        Long storageBytesUsed = jdbcTemplate.queryForObject(
            "SELECT COALESCE(SUM(file_size), 0) FROM tenant_app.files WHERE tenant_id = ?",
            Long.class, tenantId);
        int storageUsedMb = (int) ((storageBytesUsed != null ? storageBytesUsed : 0) / (1024 * 1024));

        if (storageUsedMb >= storageQuotaMb) {
            throw new QuotaExceededException("STORAGE_QUOTA_EXCEEDED",
                "Storage used (" + storageUsedMb + " MB) has reached quota (" + storageQuotaMb + " MB). Contact platform administrator.");
        }
    }

    private Integer queryTenantField(String tenantId, String column) {
        // tenants table query uses direct tenant_id parameter match (no bypass needed)
        try {
            return jdbcTemplate.queryForObject(
                "SELECT " + column + " FROM tenant_app.tenants WHERE tenant_id = ?",
                Integer.class, tenantId);
        } catch (Exception e) {
            return null;
        }
    }

    public static class QuotaExceededException extends RuntimeException {
        private final String code;

        public QuotaExceededException(String code, String message) {
            super(message);
            this.code = code;
        }

        public String getCode() { return code; }
    }
}
