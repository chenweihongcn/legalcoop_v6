package com.legalcoop.tenant.service;

import com.legalcoop.common.tenant.TenantContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class PartySharingService {

    private final JdbcTemplate jdbcTemplate;

    public PartySharingService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> search(Object filter, String idNumber, String uscc,
                                             int page, int size) {
        String tenantId = TenantContextHolder.getTenantId();
        if (tenantId == null) {
            return List.of();
        }
        String query = idNumber != null ? idNumber : uscc;
        if (query == null || query.isBlank()) {
            return List.of();
        }
        try {
            return jdbcTemplate.queryForList(
                "SELECT id, name, id_number, phone FROM tenant_app.shared_parties " +
                    "WHERE tenant_id = ? AND (id_number = ? OR uscc = ?) AND deleted = FALSE LIMIT ?",
                tenantId, idNumber, uscc, size
            );
        } catch (Exception e) {
            return List.of();
        }
    }

    @Transactional
    public void linkSubjectsForCase(String caseId, List<Map<String, Object>> subjects) {
        if (subjects == null || subjects.isEmpty()) {
            return;
        }
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        for (Map<String, Object> subject : subjects) {
            if (subject == null) {
                continue;
            }
            String name = subject.get("name") == null ? null : String.valueOf(subject.get("name"));
            if (name == null || name.isBlank()) {
                continue;
            }
            try {
                jdbcTemplate.update(
                    "INSERT INTO tenant_app.case_parties (id, tenant_id, case_id, name, party_type, created_by, created_at, updated_at) " +
                        "VALUES (?, ?, ?, ?, ?, ?, NOW(), NOW()) ON CONFLICT DO NOTHING",
                    "CPT-" + java.util.UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                    tenantId, caseId, name,
                    subject.get("type") == null ? "OTHER" : String.valueOf(subject.get("type")),
                    userId
                );
            } catch (Exception ignored) {
                // best-effort party linking
            }
        }
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listCaseParties(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        if (tenantId == null) {
            return List.of();
        }
        try {
            return jdbcTemplate.queryForList(
                "SELECT id, name, party_type FROM tenant_app.case_parties WHERE tenant_id = ? AND case_id = ?",
                tenantId, caseId
            );
        } catch (Exception e) {
            return List.of();
        }
    }
}
