package com.legalcoop.common.dto.timeline;

import java.time.OffsetDateTime;

public record TimelineEventDTO(
    String eventId,
    String caseId,
    String type,
    String title,
    String summary,
    String sourceType,
    String sourceId,
    String operatorId,
    String operatorName,
    OffsetDateTime occurredAt,
    boolean sensitive,
    Object extra
) {}
