package com.legalcoop.common.dto.tasks;

import java.time.OffsetDateTime;

public record TaskListItemDTO(
    String taskId, String caseId, String title, String taskType,
    String status, String priority, String assigneeId, String assigneeName,
    OffsetDateTime dueAt, String relatedType, String relatedId,
    String createdBy, OffsetDateTime createdAt, OffsetDateTime updatedAt
) {}
