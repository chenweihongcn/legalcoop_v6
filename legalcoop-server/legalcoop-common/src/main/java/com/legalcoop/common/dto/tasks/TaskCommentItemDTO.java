package com.legalcoop.common.dto.tasks;

import java.time.OffsetDateTime;

public record TaskCommentItemDTO(
    String commentId,
    String taskId,
    String userId,
    String content,
    OffsetDateTime createdAt
) {}
