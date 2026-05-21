package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.legalcoop.common.dto.archive.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.*;
import com.legalcoop.persistence.mapper.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;

@Service
public class ArchiveService {

    private final CaseMapper caseMapper;
    private final CaseTaskMapper taskMapper;
    private final DocumentMapper documentMapper;
    private final FundTransactionMapper txnMapper;
    private final RetrospectiveMapper retroMapper;
    private final InvestigationTrackMapper trackMapper;
    private final AuditService auditService;

    public ArchiveService(CaseMapper caseMapper, CaseTaskMapper taskMapper,
                          DocumentMapper documentMapper, FundTransactionMapper txnMapper,
                          RetrospectiveMapper retroMapper, InvestigationTrackMapper trackMapper,
                          AuditService auditService) {
        this.caseMapper = caseMapper;
        this.taskMapper = taskMapper;
        this.documentMapper = documentMapper;
        this.txnMapper = txnMapper;
        this.retroMapper = retroMapper;
        this.trackMapper = trackMapper;
        this.auditService = auditService;
    }

    private CaseEntity requireCase(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        CaseEntity c = caseMapper.selectById(caseId);
        if (c == null || !c.getTenantId().equals(tenantId))
            throw new ResourceNotFoundException("Case not found: " + caseId);
        return c;
    }

    @Transactional(readOnly = true)
    public ArchiveReadinessDTO getReadiness(String caseId) {
        CaseEntity caseEntity = requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        List<ArchiveReadinessDTO.ChecklistItem> checklist = new ArrayList<>();
        List<String> blockers = new ArrayList<>();

        // Already archived?
        if ("ARCHIVED".equals(caseEntity.getArchiveStatus())) {
            auditService.log("ARCHIVE_READINESS_VIEW", "CASE", caseId, "SUCCESS", "{\"status\":\"ARCHIVED\"}");
            return new ArchiveReadinessDTO(caseId, false, "ARCHIVED",
                List.of(new ArchiveReadinessDTO.ChecklistItem("ALREADY_ARCHIVED", "已归档", true, "案件已完成归档")),
                List.of(), OffsetDateTime.now());
        }

        // Rule 1: No incomplete tasks
        long incompleteTasks = taskMapper.selectCount(
            new LambdaQueryWrapper<CaseTaskEntity>()
                .eq(CaseTaskEntity::getTenantId, tenantId)
                .eq(CaseTaskEntity::getCaseId, caseId)
                .notIn(CaseTaskEntity::getStatus, List.of("DONE", "CANCELLED")));
        boolean tasksOk = incompleteTasks == 0;
        checklist.add(new ArchiveReadinessDTO.ChecklistItem("NO_INCOMPLETE_TASKS", "无未完成任务",
            tasksOk, tasksOk ? "所有任务已完成" : "存在 " + incompleteTasks + " 项未完成任务"));
        if (!tasksOk) blockers.add("存在 " + incompleteTasks + " 项未完成任务");

        // Rule 2: No OPEN investigation tracks (real query against investigation_tracks.status)
        long openTracks = trackMapper.selectCount(
            new LambdaQueryWrapper<InvestigationTrackEntity>()
                .eq(InvestigationTrackEntity::getTenantId, tenantId)
                .eq(InvestigationTrackEntity::getCaseId, caseId)
                .notIn(InvestigationTrackEntity::getStatus, List.of("DONE", "CANCELLED", "CLOSED")));
        boolean tracksOk = openTracks == 0;
        checklist.add(new ArchiveReadinessDTO.ChecklistItem("NO_OPEN_TRACKS", "无进行中调查",
            tracksOk, tracksOk ? "所有调查已完成" : "存在 " + openTracks + " 条未完成调查"));
        if (!tracksOk) blockers.add("存在 " + openTracks + " 条未完成调查");

        // Rule 3: No DRAFT/REVIEWING documents
        long draftDocs = documentMapper.selectCount(
            new LambdaQueryWrapper<DocumentEntity>()
                .eq(DocumentEntity::getTenantId, tenantId)
                .eq(DocumentEntity::getCaseId, caseId)
                .in(DocumentEntity::getStatus, List.of("DRAFT", "REVIEWING")));
        boolean docsOk = draftDocs == 0;
        checklist.add(new ArchiveReadinessDTO.ChecklistItem("NO_DRAFT_DOCUMENTS", "无未定稿文书",
            docsOk, docsOk ? "所有文书已定稿或归档" : "存在 " + draftDocs + " 份未定稿文书"));
        if (!docsOk) blockers.add("存在 " + draftDocs + " 份未定稿文书");

        // Rule 4: No PENDING fund transactions
        long pendingTxn = txnMapper.selectCount(
            new LambdaQueryWrapper<FundTransactionEntity>()
                .eq(FundTransactionEntity::getTenantId, tenantId)
                .eq(FundTransactionEntity::getCaseId, caseId)
                .eq(FundTransactionEntity::getStatus, "PENDING"));
        boolean fundsOk = pendingTxn == 0;
        checklist.add(new ArchiveReadinessDTO.ChecklistItem("NO_PENDING_FUNDS", "无待确认流水",
            fundsOk, fundsOk ? "所有流水已确认" : "存在 " + pendingTxn + " 条待确认流水"));
        if (!fundsOk) blockers.add("存在 " + pendingTxn + " 条待确认流水");

        // Rule 5: Has retrospective
        boolean hasRetro = retroMapper.selectCount(
            new LambdaQueryWrapper<RetrospectiveEntity>()
                .eq(RetrospectiveEntity::getTenantId, tenantId)
                .eq(RetrospectiveEntity::getCaseId, caseId)) > 0;
        checklist.add(new ArchiveReadinessDTO.ChecklistItem("HAS_RETROSPECTIVE", "已录入复盘",
            hasRetro, hasRetro ? "复盘记录已存在" : "请先完成复盘"));
        if (!hasRetro) blockers.add("请先完成复盘记录");

        boolean canArchive = blockers.isEmpty();
        String archiveStatus = canArchive ? "READY" : "NOT_READY";

        auditService.log("ARCHIVE_READINESS_VIEW", "CASE", caseId, "SUCCESS",
            String.format("{\"canArchive\":%s,\"blockers\":%d}", canArchive, blockers.size()));

        return new ArchiveReadinessDTO(caseId, canArchive, archiveStatus, checklist, blockers, OffsetDateTime.now());
    }

    @Transactional
    public ArchiveReadinessDTO finalize(String caseId, ArchiveFinalizeRequest req) {
        CaseEntity caseEntity = requireCase(caseId);

        if ("ARCHIVED".equals(caseEntity.getArchiveStatus()))
            throw new IllegalStateException("案件已归档，不可重复归档");

        // Check readiness
        ArchiveReadinessDTO readiness = getReadiness(caseId);
        if (!readiness.canArchive())
            throw new IllegalStateException("归档条件未满足: " + String.join("; ", readiness.blockers()));

        // Update case
        String userId = TenantContextHolder.getUserId();
        caseEntity.setArchiveStatus("ARCHIVED");
        caseEntity.setArchivedAt(OffsetDateTime.now());
        caseEntity.setArchivedBy(userId);
        caseEntity.setUpdatedAt(OffsetDateTime.now());
        caseMapper.updateById(caseEntity);

        auditService.log("ARCHIVE_FINALIZE", "CASE", caseId, "SUCCESS",
            String.format("{\"summary\":\"%s\"}", req.summary() != null ? req.summary() : ""));

        return new ArchiveReadinessDTO(caseId, false, "ARCHIVED",
            readiness.checklist(), List.of(), OffsetDateTime.now());
    }
}
