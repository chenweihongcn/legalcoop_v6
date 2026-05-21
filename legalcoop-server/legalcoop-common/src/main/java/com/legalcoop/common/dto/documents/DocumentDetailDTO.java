package com.legalcoop.common.dto.documents;

import java.time.OffsetDateTime;

public record DocumentDetailDTO(
    String documentId,
    String title,
    String documentType,
    String status,
    String caseId,
    String relatedSubjectId,
    String relatedClueId,
    String fileId,
    String fileName,
    String fileContentType,
    Long fileSize,
    String summary,
    String sensitivityLevel,
    String createdBy,
    OffsetDateTime createdAt,
    OffsetDateTime updatedAt
) {}
