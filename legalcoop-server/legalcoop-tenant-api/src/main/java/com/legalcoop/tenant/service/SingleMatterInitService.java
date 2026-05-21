package com.legalcoop.tenant.service;

import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.domain.enums.ItemRole;
import com.legalcoop.tenant.domain.enums.ItemStatus;
import com.legalcoop.tenant.domain.enums.SourceAction;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

@Service
public class SingleMatterInitService {

    private final JdbcTemplate jdbcTemplate;

    public SingleMatterInitService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public InitResult init(String caseId, String mainItemCode, List<String> subItemCodes,
                           String principalId) {
        String tenantId = TenantContextHolder.getTenantId();

        insertItem(caseId, mainItemCode, ItemRole.MAIN, null, tenantId);
        if (subItemCodes != null) {
            for (String sub : subItemCodes) {
                insertItem(caseId, mainItemCode, ItemRole.SUB, sub.toUpperCase(Locale.ROOT), tenantId);
            }
        }

        jdbcTemplate.update(
            "UPDATE tenant_app.cases SET main_item_code = ?, case_close_rule = 'ITEM_COMPLETION', case_status = 'IN_PROGRESS', updated_at = NOW() " +
                "WHERE id = ? AND tenant_id = ?",
            mainItemCode, caseId, tenantId
        );

        return new InitResult(mainItemCode, false, List.of());
    }

    private void insertItem(String caseId, String mainItemCode, ItemRole role, String subItemCode,
                            String tenantId) {
        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_single_items " +
                "(id, tenant_id, case_id, main_item_code, sub_item_code, item_role, item_status, source_action, deleted, created_at, updated_at) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, FALSE, NOW(), NOW())",
            "SMI-" + java.util.UUID.randomUUID().toString().substring(0, 8).toUpperCase(),
            tenantId, caseId, mainItemCode,
            role == ItemRole.SUB ? subItemCode : null,
            role.name(),
            ItemStatus.NOT_STARTED.name(),
            SourceAction.CREATE_CASE.name()
        );
    }

    public record InitResult(
            String mainItemCode,
            boolean battleCenterInitialized,
            List<String> taskIds
    ) {}
}
