package com.legalcoop.common.dto.tasks;

import java.time.OffsetDateTime;

public record TaskUpdateRequest(
    String status, String assigneeId, OffsetDateTime dueAt, String note
) {}
