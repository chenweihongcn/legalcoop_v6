package com.legalcoop.common.dto.files;

import java.time.OffsetDateTime;

public record EvidenceDetailDTO(
    String evidenceId,
    String title,
    String evidenceType,
    String caseId,
    String subjectId,
    String clueId,
    String fileId,
    String fileName,
    String fileContentType,
    Long fileSize,
    String summary,
    String status,
    String sensitivityLevel,
    String createdBy,
    OffsetDateTime createdAt
) {}
