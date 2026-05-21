package com.legalcoop.common.dto.documents;

public record DocumentCreateRequest(
    String title,
    String documentType,
    String relatedSubjectId,
    String relatedClueId,
    String fileId,
    String summary
) {}
