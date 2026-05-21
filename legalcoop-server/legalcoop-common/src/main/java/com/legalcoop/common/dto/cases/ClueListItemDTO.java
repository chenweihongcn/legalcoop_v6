package com.legalcoop.common.dto.cases;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Clue list item DTO per user requirements.
 * Returned by GET /api/tenant/cases/{caseId}/clues.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ClueListItemDTO(
    String clueId,
    String clueType,
    String title,
    String subjectId,
    String subjectName,
    String status,
    String amount,
    String source,
    String evidenceLevel,
    String scoreCode,
    String discoveredAt
) {}
