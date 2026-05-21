package com.legalcoop.tenant.service;

import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.AuditEventEntity;
import com.legalcoop.persistence.mapper.AuditEventMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Audit service per docs/10-penetration-graph-module.md §7.2.
 * Writes real records to tenant_app.audit_events.
 */
@Service
public class AuditService {

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);

    private final AuditEventMapper auditEventMapper;
    private final JdbcTemplate jdbcTemplate;

    public AuditService(AuditEventMapper auditEventMapper, JdbcTemplate jdbcTemplate) {
        this.auditEventMapper = auditEventMapper;
        this.jdbcTemplate = jdbcTemplate;
    }

    /**
     * Log an audit event for the current tenant context.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void log(String actionCode, String targetType, String targetId,
                    String resultCode, String extraJson) {
        AuditEventEntity entity = new AuditEventEntity();
        entity.setId(UUID.randomUUID().toString());
        entity.setTenantId(TenantContextHolder.getTenantId());
        entity.setActorUserId(TenantContextHolder.getUserId());
        entity.setActorRoleCode(TenantContextHolder.get() != null ? TenantContextHolder.get().roleCode() : null);
        entity.setActionCode(actionCode);
        entity.setTargetType(targetType);
        entity.setTargetId(targetId);
        entity.setResultCode(resultCode);
        entity.setRequestId(TenantContextHolder.getRequestId());
        entity.setExtraJson(extraJson != null ? extraJson : "{}");
        entity.setCreatedAt(OffsetDateTime.now());

        auditEventMapper.insert(entity);
    }

    /**
     * Log an audit event for platform-side actions (no tenant context).
     * Uses SET LOCAL app.platform_bypass to bypass RLS in REQUIRES_NEW transaction.
     *
     * @param actorUserId   the platform user's ID (from PlatformContextHolder)
     * @param actorRoleCode the platform role (e.g. "platform_admin")
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void logPlatform(String actionCode, String targetType, String targetId,
                            String resultCode, String extraJson,
                            String actorUserId, String actorRoleCode) {
        // Platform audit should never break business endpoints (create/delete/reset, etc.).
        try {
            // Prefer LOCAL scope when transaction is active.
            jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

            AuditEventEntity entity = new AuditEventEntity();
            entity.setId(UUID.randomUUID().toString());
            entity.setTenantId("PLATFORM");
            entity.setActorUserId(actorUserId != null ? actorUserId : "UNKNOWN");
            entity.setActorRoleCode(actorRoleCode != null ? actorRoleCode : "platform");
            entity.setActionCode(actionCode);
            entity.setTargetType(targetType);
            entity.setTargetId(targetId);
            entity.setResultCode(resultCode);
            entity.setRequestId(UUID.randomUUID().toString());
            entity.setExtraJson(extraJson != null ? extraJson : "{}");
            entity.setCreatedAt(OffsetDateTime.now());

            auditEventMapper.insert(entity);
        } catch (Exception ex) {
            log.warn("Platform audit log skipped: action={}, targetType={}, targetId={}, reason={}",
                actionCode, targetType, targetId, ex.getMessage());
        }
    }
}
