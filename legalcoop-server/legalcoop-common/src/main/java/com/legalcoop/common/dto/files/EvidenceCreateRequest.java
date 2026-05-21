package com.legalcoop.common.dto.files;

public record EvidenceCreateRequest(
    String title,
    String evidenceType,
    String subjectId,
    String clueId,
    String fileId,
    String summary
) {}
