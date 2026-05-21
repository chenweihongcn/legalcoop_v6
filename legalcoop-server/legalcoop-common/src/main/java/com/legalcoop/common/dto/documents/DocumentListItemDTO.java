package com.legalcoop.common.dto.documents;

import java.time.OffsetDateTime;

public record DocumentListItemDTO(
    String documentId,
    String title,
    String documentType,
    String status,
    String relatedSubjectId,
    String relatedClueId,
    String fileId,
    String fileName,
    String createdBy,
    OffsetDateTime createdAt,
    OffsetDateTime updatedAt
) {}
