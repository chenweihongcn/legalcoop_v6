package com.legalcoop.common.dto.cases;

/**
 * Request body for PATCH /api/tenant/cases/{caseId}/clues/{clueId}.
 * Only supports partial update: status, summary, amount.
 */
public record CluePatchRequest(
    String status,
    String summary,
    String amount
) {}
