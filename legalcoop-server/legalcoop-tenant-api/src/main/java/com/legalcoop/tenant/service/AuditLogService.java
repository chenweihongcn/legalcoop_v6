package com.legalcoop.tenant.service;

import com.legalcoop.common.tenant.TenantContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class AuditLogService {

    private final JdbcTemplate jdbcTemplate;

    public AuditLogService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void logCaseWorkflowEvent(String caseId, String eventCode, Map<String, Object> extra) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        if (tenantId == null || caseId == null || eventCode == null) {
            return;
        }
        try {
            jdbcTemplate.update(
                "INSERT INTO tenant_app.audit_events (id, tenant_id, actor_user_id, action_code, target_type, target_id, result_code, extra_json, created_at) " +
                    "VALUES (?, ?, ?, ?, 'CASE', ?, 'SUCCESS', ?::jsonb, NOW())",
                "AEV-" + java.util.UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                tenantId,
                userId,
                eventCode,
                caseId,
                toJson(extra)
            );
        } catch (Exception ignored) {
            // best-effort audit logging
        }
    }

    private String toJson(Object value) {
        if (value == null) {
            return "{}";
        }
        try {
            return new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(value);
        } catch (Exception e) {
            return "{}";
        }
    }
}
