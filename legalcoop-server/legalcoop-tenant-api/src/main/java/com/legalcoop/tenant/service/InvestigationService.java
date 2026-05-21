package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.baomidou.mybatisplus.core.conditions.update.LambdaUpdateWrapper;
import com.legalcoop.common.dto.cases.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.*;
import com.legalcoop.persistence.mapper.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

/**
 * Investigation service: clue create/update + track create/list.
 * Per docs/11-detailed-business-rules.md §5 (Track rules).
 *
 * Audit actions: CLUE_CREATE, CLUE_UPDATE, TRACK_CREATE
 */
@Service
public class InvestigationService {

    private static final Set<String> VALID_CLUE_STATUS = Set.of("NEW", "VERIFYING", "CONFIRMED", "CLOSED");
    private static final Set<String> VALID_TRACK_STATUS = Set.of("OPEN", "DONE");

    private final CaseMapper caseMapper;
    private final AssetClueMapper assetClueMapper;
    private final SubjectMapper subjectMapper;
    private final InvestigationTrackMapper trackMapper;
    private final AuditService auditService;

    public InvestigationService(CaseMapper caseMapper, AssetClueMapper assetClueMapper,
                                 SubjectMapper subjectMapper, InvestigationTrackMapper trackMapper,
                                 AuditService auditService) {
        this.caseMapper = caseMapper;
        this.assetClueMapper = assetClueMapper;
        this.subjectMapper = subjectMapper;
        this.trackMapper = trackMapper;
        this.auditService = auditService;
    }

    // ========== POST /api/tenant/cases/{caseId}/clues ==========

    @Transactional
    public ClueListItemDTO createClue(String caseId, ClueCreateRequest req) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        AssetClueEntity entity = new AssetClueEntity();
        String clueId = "CLUE-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        entity.setId(clueId);
        entity.setTenantId(tenantId);
        entity.setCaseId(caseId);
        entity.setClueType(req.clueType());
        entity.setLinkedSubjectId(req.subjectId());
        entity.setTitle(req.clueType() + " 线索");
        entity.setVerificationStatus("NEW");
        entity.setEvidenceLevel("E1");
        entity.setScoreCode("B");
        entity.setSourceType(req.source());
        entity.setSummary(req.summary());
        entity.setCurrency(req.currency() != null ? req.currency() : "CNY");
        entity.setCreatedBy(userId);

        if (req.amount() != null && !req.amount().isBlank()) {
            entity.setAmount(new BigDecimal(req.amount()));
        }
        if (req.discoveredAt() != null && !req.discoveredAt().isBlank()) {
            entity.setDiscoveredAt(OffsetDateTime.parse(req.discoveredAt()));
        } else {
            entity.setDiscoveredAt(OffsetDateTime.now());
        }

        entity.setCreatedAt(OffsetDateTime.now());
        entity.setUpdatedAt(OffsetDateTime.now());

        assetClueMapper.insert(entity);

        // Audit
        auditService.log("CLUE_CREATE", "ASSET_CLUE", clueId, "SUCCESS",
            "{\"caseId\":\"" + caseId + "\",\"clueType\":\"" + req.clueType() + "\"}");

        // Resolve subject name
        String subjectName = resolveSubjectName(req.subjectId());

        return new ClueListItemDTO(
            clueId, entity.getClueType(), entity.getTitle(),
            entity.getLinkedSubjectId(), subjectName,
            entity.getVerificationStatus(),
            entity.getAmount() != null ? entity.getAmount().toPlainString() : null,
            entity.getSourceType(), entity.getEvidenceLevel(), entity.getScoreCode(),
            formatTime(entity.getDiscoveredAt())
        );
    }

    // ========== PATCH /api/tenant/cases/{caseId}/clues/{clueId} ==========

    @Transactional
    public ClueListItemDTO updateClue(String caseId, String clueId, CluePatchRequest req) {
        requireCase(caseId);
        AssetClueEntity existing = requireClue(caseId, clueId);

        LambdaUpdateWrapper<AssetClueEntity> uw = new LambdaUpdateWrapper<>();
        uw.eq(AssetClueEntity::getId, clueId);
        uw.eq(AssetClueEntity::getTenantId, TenantContextHolder.getTenantId());

        StringBuilder changes = new StringBuilder("{");
        boolean hasChange = false;

        if (req.status() != null) {
            if (!VALID_CLUE_STATUS.contains(req.status())) {
                throw new IllegalArgumentException("Invalid clue status: " + req.status());
            }
            uw.set(AssetClueEntity::getVerificationStatus, req.status());
            changes.append("\"status\":\"").append(req.status()).append("\"");
            hasChange = true;
        }
        if (req.summary() != null) {
            if (hasChange) changes.append(",");
            uw.set(AssetClueEntity::getSummary, req.summary());
            changes.append("\"summary\":\"updated\"");
            hasChange = true;
        }
        if (req.amount() != null) {
            if (hasChange) changes.append(",");
            uw.set(AssetClueEntity::getAmount, new BigDecimal(req.amount()));
            changes.append("\"amount\":\"").append(req.amount()).append("\"");
            hasChange = true;
        }

        if (!hasChange) {
            throw new IllegalArgumentException("No fields to update");
        }
        changes.append("}");

        uw.set(AssetClueEntity::getUpdatedAt, OffsetDateTime.now());
        assetClueMapper.update(null, uw);

        // Audit
        auditService.log("CLUE_UPDATE", "ASSET_CLUE", clueId, "SUCCESS", changes.toString());

        // Reload and return
        AssetClueEntity updated = assetClueMapper.selectById(clueId);
        String subjectName = resolveSubjectName(updated.getLinkedSubjectId());
        return new ClueListItemDTO(
            updated.getId(), updated.getClueType(), updated.getTitle(),
            updated.getLinkedSubjectId(), subjectName,
            updated.getVerificationStatus(),
            updated.getAmount() != null ? updated.getAmount().toPlainString() : null,
            updated.getSourceType(), updated.getEvidenceLevel(), updated.getScoreCode(),
            updated.getDiscoveredAt() != null ? formatTime(updated.getDiscoveredAt()) : null
        );
    }

    // ========== GET /api/tenant/cases/{caseId}/tracks ==========

    @Transactional(readOnly = true)
    public List<TrackDTO> listTracks(String caseId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        List<InvestigationTrackEntity> tracks = trackMapper.selectList(
            new LambdaQueryWrapper<InvestigationTrackEntity>()
                .eq(InvestigationTrackEntity::getTenantId, tenantId)
                .eq(InvestigationTrackEntity::getCaseId, caseId)
                .orderByDesc(InvestigationTrackEntity::getCreatedAt)
        );

        return tracks.stream()
            .map(t -> new TrackDTO(
                t.getId(), t.getType(), t.getTitle(), t.getNote(),
                t.getStatus(), t.getOperator(), t.getRelatedClueId(),
                formatTime(t.getCreatedAt())
            ))
            .toList();
    }

    // ========== POST /api/tenant/cases/{caseId}/tracks ==========

    @Transactional
    public TrackDTO createTrack(String caseId, TrackCreateRequest req) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        InvestigationTrackEntity entity = new InvestigationTrackEntity();
        String trackId = "TRK-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        entity.setId(trackId);
        entity.setTenantId(tenantId);
        entity.setCaseId(caseId);
        entity.setRelatedClueId(req.relatedClueId());
        entity.setType(req.type());
        entity.setTitle(req.title());
        entity.setNote(req.note());
        entity.setStatus("OPEN");
        entity.setOperator(userId);
        entity.setCreatedBy(userId);
        entity.setCreatedAt(OffsetDateTime.now());
        entity.setUpdatedAt(OffsetDateTime.now());

        trackMapper.insert(entity);

        // Audit
        auditService.log("TRACK_CREATE", "INVESTIGATION_TRACK", trackId, "SUCCESS",
            "{\"caseId\":\"" + caseId + "\",\"type\":\"" + req.type() + "\",\"relatedClueId\":\"" +
            (req.relatedClueId() != null ? req.relatedClueId() : "") + "\"}");

        return new TrackDTO(
            trackId, entity.getType(), entity.getTitle(), entity.getNote(),
            entity.getStatus(), entity.getOperator(), entity.getRelatedClueId(),
            formatTime(entity.getCreatedAt())
        );
    }

    // ========== Private helpers ==========

    private CaseEntity requireCase(String caseId) {
        CaseEntity c = caseMapper.selectById(caseId);
        if (c == null) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
        String currentTenant = TenantContextHolder.getTenantId();
        if (currentTenant != null && !currentTenant.equals(c.getTenantId())) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
        return c;
    }

    private AssetClueEntity requireClue(String caseId, String clueId) {
        AssetClueEntity clue = assetClueMapper.selectById(clueId);
        if (clue == null || !caseId.equals(clue.getCaseId())) {
            throw new ResourceNotFoundException("Clue not found: " + clueId);
        }
        String currentTenant = TenantContextHolder.getTenantId();
        if (currentTenant != null && !currentTenant.equals(clue.getTenantId())) {
            throw new ResourceNotFoundException("Clue not found: " + clueId);
        }
        return clue;
    }

    private String resolveSubjectName(String subjectId) {
        if (subjectId == null) return null;
        SubjectEntity s = subjectMapper.selectById(subjectId);
        return s != null ? s.getName() : null;
    }

    private String formatTime(OffsetDateTime t) {
        return t != null ? t.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME) : null;
    }
}
