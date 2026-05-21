package com.legalcoop.common.dto.tasks;

import java.time.OffsetDateTime;

public record AlertDTO(
    String alertId, String caseId, String alertType, String severity,
    String title, String message, String sourceType, String sourceId,
    OffsetDateTime triggeredAt, String status
) {}
