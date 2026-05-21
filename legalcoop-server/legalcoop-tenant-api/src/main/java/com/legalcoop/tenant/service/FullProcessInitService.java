package com.legalcoop.tenant.service;

import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.domain.enums.FullProcessStage;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class FullProcessInitService {

    private final JdbcTemplate jdbcTemplate;

    public FullProcessInitService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public InitResult init(String caseId, FullProcessStage stage, String principalId) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        jdbcTemplate.update(
            "UPDATE tenant_app.cases SET process_entry_stage = ?, current_stage = ?, case_status = 'IN_PROGRESS', updated_at = NOW() " +
                "WHERE id = ? AND tenant_id = ?",
            stage.name(), stage.name(), caseId, tenantId
        );

        try {
            jdbcTemplate.update(
                "INSERT INTO tenant_app.case_stage_records (id, tenant_id, case_id, old_stage, new_stage, changed_by, changed_at, remarks) " +
                    "VALUES (?, ?, ?, NULL, ?, ?, NOW(), 'INIT_FULL_PROCESS')",
                "CSR-" + java.util.UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
                tenantId, caseId, stage.name(), userId
            );
        } catch (Exception ignored) {
            // stage record is best-effort
        }

        return new InitResult(stage, false, List.of());
    }

    public record InitResult(
            FullProcessStage currentStage,
            boolean battleCenterInitialized,
            List<String> taskIds
    ) {}
}
