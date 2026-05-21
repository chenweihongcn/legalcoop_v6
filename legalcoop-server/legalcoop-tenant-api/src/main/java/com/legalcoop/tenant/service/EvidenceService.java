package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.legalcoop.common.dto.files.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.CaseEntity;
import com.legalcoop.persistence.entity.EvidenceEntity;
import com.legalcoop.persistence.entity.FileEntity;
import com.legalcoop.persistence.mapper.CaseMapper;
import com.legalcoop.persistence.mapper.EvidenceMapper;
import com.legalcoop.persistence.mapper.FileMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Evidence center service: list, create, detail.
 * Audit: EVIDENCE_CREATE, EVIDENCE_VIEW.
 */
@Service
public class EvidenceService {

    private final EvidenceMapper evidenceMapper;
    private final CaseMapper caseMapper;
    private final FileMapper fileMapper;
    private final AuditService auditService;

    public EvidenceService(EvidenceMapper evidenceMapper, CaseMapper caseMapper,
                           FileMapper fileMapper, AuditService auditService) {
        this.evidenceMapper = evidenceMapper;
        this.caseMapper = caseMapper;
        this.fileMapper = fileMapper;
        this.auditService = auditService;
    }

    private CaseEntity requireCase(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        CaseEntity c = caseMapper.selectById(caseId);
        if (c == null || !c.getTenantId().equals(tenantId)) {
            throw new ResourceNotFoundException("Case not found: " + caseId);
        }
        return c;
    }

    @Transactional(readOnly = true)
    public List<EvidenceListItemDTO> listEvidences(String caseId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        List<EvidenceEntity> entities = evidenceMapper.selectList(
            new LambdaQueryWrapper<EvidenceEntity>()
                .eq(EvidenceEntity::getTenantId, tenantId)
                .eq(EvidenceEntity::getCaseId, caseId)
                .orderByDesc(EvidenceEntity::getCreatedAt)
        );

        return entities.stream().map(e -> {
            String fileName = null;
            OffsetDateTime uploadedAt = null;
            if (e.getFileId() != null) {
                FileEntity file = fileMapper.selectById(e.getFileId());
                if (file != null) {
                    fileName = file.getOriginalName();
                    uploadedAt = file.getUploadedAt();
                }
            }
            return new EvidenceListItemDTO(
                e.getId(), e.getTitle(), e.getEvidenceType(), e.getCaseId(),
                e.getSubjectId(), e.getClueId(), e.getFileId(), fileName,
                e.getStatus(), uploadedAt != null ? uploadedAt : e.getCreatedAt(),
                e.getCreatedBy()
            );
        }).toList();
    }

    @Transactional
    public EvidenceListItemDTO createEvidence(String caseId, EvidenceCreateRequest request) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        // Validate fileId belongs to tenant and is COMPLETE
        if (request.fileId() != null && !request.fileId().isBlank()) {
            FileEntity file = fileMapper.selectById(request.fileId());
            if (file == null || !file.getTenantId().equals(tenantId)) {
                throw new IllegalStateException("File not found or not owned: " + request.fileId());
            }
            if (!"COMPLETE".equals(file.getStatus())) {
                throw new IllegalStateException("File must be in COMPLETE status before linking to evidence");
            }
        }

        String evidenceId = "EV-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        EvidenceEntity entity = new EvidenceEntity();
        entity.setId(evidenceId);
        entity.setTenantId(tenantId);
        entity.setCaseId(caseId);
        entity.setTitle(request.title());
        entity.setEvidenceType(request.evidenceType());
        entity.setSubjectId(request.subjectId());
        entity.setClueId(request.clueId());
        entity.setFileId(request.fileId());
        entity.setSummary(request.summary());
        entity.setStatus("REGISTERED");
        entity.setSensitivityLevel("NORMAL");
        entity.setCreatedBy(userId);
        entity.setCreatedAt(OffsetDateTime.now());
        entity.setUpdatedAt(OffsetDateTime.now());
        evidenceMapper.insert(entity);

        auditService.log("EVIDENCE_CREATE", "EVIDENCE", evidenceId, "SUCCESS",
            String.format("{\"title\":\"%s\",\"evidenceType\":\"%s\",\"fileId\":\"%s\"}",
                request.title(), request.evidenceType(), request.fileId()));

        // Return DTO
        String fileName = null;
        if (request.fileId() != null) {
            FileEntity f = fileMapper.selectById(request.fileId());
            if (f != null) fileName = f.getOriginalName();
        }
        return new EvidenceListItemDTO(
            evidenceId, entity.getTitle(), entity.getEvidenceType(), caseId,
            entity.getSubjectId(), entity.getClueId(), entity.getFileId(), fileName,
            entity.getStatus(), entity.getCreatedAt(), userId
        );
    }

    @Transactional(readOnly = true)
    public EvidenceDetailDTO getEvidenceDetail(String caseId, String evidenceId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        EvidenceEntity e = evidenceMapper.selectById(evidenceId);
        if (e == null || !e.getTenantId().equals(tenantId) || !e.getCaseId().equals(caseId)) {
            throw new ResourceNotFoundException("Evidence not found: " + evidenceId);
        }

        String fileName = null;
        String fileContentType = null;
        Long fileSize = null;
        if (e.getFileId() != null) {
            FileEntity file = fileMapper.selectById(e.getFileId());
            if (file != null) {
                fileName = file.getOriginalName();
                fileContentType = file.getContentType();
                fileSize = file.getFileSize();
            }
        }

        auditService.log("EVIDENCE_VIEW", "EVIDENCE", evidenceId, "SUCCESS", null);

        return new EvidenceDetailDTO(
            e.getId(), e.getTitle(), e.getEvidenceType(), e.getCaseId(),
            e.getSubjectId(), e.getClueId(), e.getFileId(), fileName,
            fileContentType, fileSize, e.getSummary(), e.getStatus(),
            e.getSensitivityLevel(), e.getCreatedBy(), e.getCreatedAt()
        );
    }
}
