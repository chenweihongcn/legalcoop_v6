package com.legalcoop.common.dto.cases;

import jakarta.validation.constraints.NotBlank;

/**
 * Request body for POST /api/tenant/cases/{caseId}/tracks.
 */
public record TrackCreateRequest(
    @NotBlank String type,
    @NotBlank String title,
    String note,
    String relatedClueId
) {}
