package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.legalcoop.common.dto.documents.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.CaseEntity;
import com.legalcoop.persistence.entity.DocumentEntity;
import com.legalcoop.persistence.entity.FileEntity;
import com.legalcoop.persistence.mapper.CaseMapper;
import com.legalcoop.persistence.mapper.DocumentMapper;
import com.legalcoop.persistence.mapper.FileMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class DocumentService {

    private static final Set<String> VALID_STATUSES = Set.of("DRAFT", "REVIEWING", "FINALIZED", "ARCHIVED");

    private final DocumentMapper documentMapper;
    private final CaseMapper caseMapper;
    private final FileMapper fileMapper;
    private final AuditService auditService;

    public DocumentService(DocumentMapper documentMapper, CaseMapper caseMapper,
                           FileMapper fileMapper, AuditService auditService) {
        this.documentMapper = documentMapper;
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
    public List<DocumentListItemDTO> listDocuments(String caseId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        List<DocumentEntity> entities = documentMapper.selectList(
            new LambdaQueryWrapper<DocumentEntity>()
                .eq(DocumentEntity::getTenantId, tenantId)
                .eq(DocumentEntity::getCaseId, caseId)
                .orderByDesc(DocumentEntity::getUpdatedAt)
        );

        return entities.stream().map(d -> {
            String fileName = resolveFileName(d.getFileId());
            return new DocumentListItemDTO(
                d.getId(), d.getTitle(), d.getDocumentType(), d.getStatus(),
                d.getRelatedSubjectId(), d.getRelatedClueId(), d.getFileId(), fileName,
                d.getCreatedBy(), d.getCreatedAt(), d.getUpdatedAt()
            );
        }).toList();
    }

    @Transactional
    public DocumentListItemDTO createDocument(String caseId, DocumentCreateRequest request) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        String docId = "DOC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        DocumentEntity entity = new DocumentEntity();
        entity.setId(docId);
        entity.setTenantId(tenantId);
        entity.setCaseId(caseId);
        entity.setTitle(request.title());
        entity.setDocumentType(request.documentType());
        entity.setStatus("DRAFT");
        entity.setRelatedSubjectId(request.relatedSubjectId());
        entity.setRelatedClueId(request.relatedClueId());
        entity.setFileId(request.fileId());
        entity.setSummary(request.summary());
        entity.setSensitivityLevel("NORMAL");
        entity.setCreatedBy(userId);
        entity.setCreatedAt(OffsetDateTime.now());
        entity.setUpdatedAt(OffsetDateTime.now());
        documentMapper.insert(entity);

        auditService.log("DOCUMENT_CREATE", "DOCUMENT", docId, "SUCCESS",
            String.format("{\"title\":\"%s\",\"type\":\"%s\"}", request.title(), request.documentType()));

        String fileName = resolveFileName(request.fileId());
        return new DocumentListItemDTO(
            docId, entity.getTitle(), entity.getDocumentType(), entity.getStatus(),
            entity.getRelatedSubjectId(), entity.getRelatedClueId(), entity.getFileId(), fileName,
            userId, entity.getCreatedAt(), entity.getUpdatedAt()
        );
    }

    @Transactional(readOnly = true)
    public DocumentDetailDTO getDocumentDetail(String caseId, String documentId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        DocumentEntity d = documentMapper.selectById(documentId);
        if (d == null || !d.getTenantId().equals(tenantId) || !d.getCaseId().equals(caseId)) {
            throw new ResourceNotFoundException("Document not found: " + documentId);
        }

        String fileName = null;
        String fileContentType = null;
        Long fileSize = null;
        if (d.getFileId() != null) {
            FileEntity file = fileMapper.selectById(d.getFileId());
            if (file != null) {
                fileName = file.getOriginalName();
                fileContentType = file.getContentType();
                fileSize = file.getFileSize();
            }
        }

        auditService.log("DOCUMENT_VIEW", "DOCUMENT", documentId, "SUCCESS", null);

        return new DocumentDetailDTO(
            d.getId(), d.getTitle(), d.getDocumentType(), d.getStatus(), d.getCaseId(),
            d.getRelatedSubjectId(), d.getRelatedClueId(), d.getFileId(), fileName,
            fileContentType, fileSize, d.getSummary(), d.getSensitivityLevel(),
            d.getCreatedBy(), d.getCreatedAt(), d.getUpdatedAt()
        );
    }

    @Transactional
    public DocumentListItemDTO updateStatus(String caseId, String documentId, DocumentStatusUpdateRequest request) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        DocumentEntity d = documentMapper.selectById(documentId);
        if (d == null || !d.getTenantId().equals(tenantId) || !d.getCaseId().equals(caseId)) {
            throw new ResourceNotFoundException("Document not found: " + documentId);
        }

        if (!VALID_STATUSES.contains(request.status())) {
            throw new IllegalStateException("Invalid status: " + request.status()
                + ". Must be one of: " + VALID_STATUSES);
        }

        String oldStatus = d.getStatus();
        d.setStatus(request.status());
        d.setUpdatedAt(OffsetDateTime.now());
        documentMapper.updateById(d);

        auditService.log("DOCUMENT_STATUS_UPDATE", "DOCUMENT", documentId, "SUCCESS",
            String.format("{\"from\":\"%s\",\"to\":\"%s\"}", oldStatus, request.status()));

        String fileName = resolveFileName(d.getFileId());
        return new DocumentListItemDTO(
            d.getId(), d.getTitle(), d.getDocumentType(), d.getStatus(),
            d.getRelatedSubjectId(), d.getRelatedClueId(), d.getFileId(), fileName,
            d.getCreatedBy(), d.getCreatedAt(), d.getUpdatedAt()
        );
    }

    private String resolveFileName(String fileId) {
        if (fileId == null) return null;
        FileEntity file = fileMapper.selectById(fileId);
        return file != null ? file.getOriginalName() : null;
    }
}
