package com.legalcoop.common.dto.audit;

import java.time.OffsetDateTime;

public record AuditDetailDTO(
    String auditId,
    String caseId,
    String actionCode,
    String targetType,
    String targetId,
    String operatorId,
    String operatorName,
    String resultCode,
    String requestId,
    OffsetDateTime createdAt,
    String summary,
    Object detailJson,
    String actorRoleCode
) {}
