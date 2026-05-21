package com.legalcoop.common.dto.cases;

import jakarta.validation.constraints.NotBlank;

/**
 * Request body for POST /api/tenant/cases/{caseId}/clues.
 * tenant_id injected from context.
 */
public record ClueCreateRequest(
    @NotBlank String clueType,
    String subjectId,
    String amount,
    String currency,
    @NotBlank String source,
    String summary,
    String discoveredAt
) {}
