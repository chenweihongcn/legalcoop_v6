package com.legalcoop.common.dto.tasks;

import java.time.OffsetDateTime;

public record TaskCenterItemDTO(
    String taskId,
    String caseId,
    String caseTitle,
    String caseNo,
    String title,
    String taskType,
    String status,
    String priority,
    String myRole,
    String relatedType,
    String relatedId,
    String note,
    OffsetDateTime dueAt,
    OffsetDateTime updatedAt
) {}
