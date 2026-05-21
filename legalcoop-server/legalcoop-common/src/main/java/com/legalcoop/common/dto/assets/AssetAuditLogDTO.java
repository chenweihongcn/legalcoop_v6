package com.legalcoop.common.dto.assets;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.Map;

/**
 * Asset audit log entry for history display.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AssetAuditLogDTO(
    String id,
    String assetId,
    String actionType,
    Map<String, Object> oldValues,
    Map<String, Object> newValues,
    String reason,
    String operatorId,
    String createdAt
) {}
