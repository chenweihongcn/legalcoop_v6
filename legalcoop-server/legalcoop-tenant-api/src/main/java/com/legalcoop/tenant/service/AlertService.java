package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.legalcoop.common.dto.tasks.AlertDTO;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.CaseEntity;
import com.legalcoop.persistence.entity.CaseTaskEntity;
import com.legalcoop.persistence.entity.DocumentEntity;
import com.legalcoop.persistence.mapper.CaseMapper;
import com.legalcoop.persistence.mapper.CaseTaskMapper;
import com.legalcoop.persistence.mapper.DocumentMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

/**
 * AlertService: dynamically computes alerts (no separate table).
 *
 * Rules:
 * 1. TASK_OVERDUE      — task.status NOT IN (DONE, CANCELLED) AND due_at < now()
 * 2. HIGH_RISK_CASE    — case.risk_level = 'HIGH'
 * 3. CLUE_VERIFY_TIMEOUT — (skeletonised: clue in VERIFYING > 7 days — uses asset_clues if present)
 * 4. DOCUMENT_REVIEW_PENDING — document.status = 'REVIEWING' AND updated_at < now() - 3 days
 */
@Service
public class AlertService {

    private final CaseMapper caseMapper;
    private final CaseTaskMapper taskMapper;
    private final DocumentMapper documentMapper;
    private final AuditService auditService;

    public AlertService(CaseMapper caseMapper, CaseTaskMapper taskMapper,
                        DocumentMapper documentMapper, AuditService auditService) {
        this.caseMapper = caseMapper;
        this.taskMapper = taskMapper;
        this.documentMapper = documentMapper;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<AlertDTO> computeAlerts(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        CaseEntity caseEntity = caseMapper.selectById(caseId);
        if (caseEntity == null || !caseEntity.getTenantId().equals(tenantId)) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }

        List<AlertDTO> alerts = new ArrayList<>();
        OffsetDateTime now = OffsetDateTime.now();
        int seq = 1;

        // Rule 1: TASK_OVERDUE
        List<CaseTaskEntity> tasks = taskMapper.selectList(
            new LambdaQueryWrapper<CaseTaskEntity>()
                .eq(CaseTaskEntity::getTenantId, tenantId)
                .eq(CaseTaskEntity::getCaseId, caseId)
                .notIn(CaseTaskEntity::getStatus, List.of("DONE", "CANCELLED"))
                .lt(CaseTaskEntity::getDueAt, now)
        );
        for (CaseTaskEntity t : tasks) {
            alerts.add(new AlertDTO(
                "ALERT-" + caseId + "-" + (seq++), caseId, "TASK_OVERDUE", "HIGH",
                "任务逾期: " + t.getTitle(),
                String.format("任务 [%s] 截止日期 %s 已过期，当前状态 %s",
                    t.getTitle(), t.getDueAt() != null ? t.getDueAt().toLocalDate() : "未设置", t.getStatus()),
                "TASK", t.getId(), t.getDueAt(), "ACTIVE"
            ));
        }

        // Rule 2: HIGH_RISK_CASE
        if ("HIGH".equalsIgnoreCase(caseEntity.getRiskLevel())) {
            alerts.add(new AlertDTO(
                "ALERT-" + caseId + "-" + (seq++), caseId, "HIGH_RISK_CASE", "HIGH",
                "高风险案件",
                "本案件风险等级为 HIGH，请重点关注",
                "CASE", caseId, caseEntity.getCreatedAt(), "ACTIVE"
            ));
        }

        // Rule 3: CLUE_VERIFY_TIMEOUT — skeleton (would query asset_clues for VERIFYING > 7 days)
        // Omitted: requires asset_clues.status column which may not exist yet.
        // Will be implemented when clue verification workflow is fully built.

        // Rule 4: DOCUMENT_REVIEW_PENDING
        OffsetDateTime reviewThreshold = now.minusDays(3);
        List<DocumentEntity> pendingDocs = documentMapper.selectList(
            new LambdaQueryWrapper<DocumentEntity>()
                .eq(DocumentEntity::getTenantId, tenantId)
                .eq(DocumentEntity::getCaseId, caseId)
                .eq(DocumentEntity::getStatus, "REVIEWING")
                .lt(DocumentEntity::getUpdatedAt, reviewThreshold)
        );
        for (DocumentEntity d : pendingDocs) {
            alerts.add(new AlertDTO(
                "ALERT-" + caseId + "-" + (seq++), caseId, "DOCUMENT_REVIEW_PENDING", "MEDIUM",
                "文书审核超时: " + d.getTitle(),
                String.format("文书 [%s] 处于审核中已超过 3 天", d.getTitle()),
                "DOCUMENT", d.getId(), d.getUpdatedAt(), "ACTIVE"
            ));
        }

        auditService.log("ALERT_VIEW", "CASE", caseId, "SUCCESS",
            String.format("{\"alertCount\":%d}", alerts.size()));

        return alerts;
    }
}
