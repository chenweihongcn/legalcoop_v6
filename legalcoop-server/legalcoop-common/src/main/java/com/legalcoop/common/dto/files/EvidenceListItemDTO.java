package com.legalcoop.common.dto.files;

import java.time.OffsetDateTime;

public record EvidenceListItemDTO(
    String evidenceId,
    String title,
    String evidenceType,
    String caseId,
    String subjectId,
    String clueId,
    String fileId,
    String fileName,
    String status,
    OffsetDateTime uploadedAt,
    String createdBy
) {}
