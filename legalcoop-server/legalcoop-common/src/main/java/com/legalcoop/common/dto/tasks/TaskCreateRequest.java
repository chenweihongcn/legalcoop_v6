package com.legalcoop.common.dto.tasks;

import java.time.OffsetDateTime;

public record TaskCreateRequest(
    String title, String taskType, String priority,
    String assigneeId, OffsetDateTime dueAt,
    String relatedType, String relatedId, String note
) {}
