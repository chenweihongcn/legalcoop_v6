package com.legalcoop.common.dto.cases;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Investigation track DTO for GET /api/tenant/cases/{caseId}/tracks.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record TrackDTO(
    String trackId,
    String type,
    String title,
    String note,
    String status,
    String operator,
    String relatedClueId,
    String createdAt
) {}
