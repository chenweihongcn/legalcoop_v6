package com.legalcoop.common.dto.cases;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Case list item DTO per docs/14-api-freeze-sheet.md §5.2.
 * Returned by GET /api/tenant/cases.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record CaseListItemDTO(
    String id,
    String caseNo,
    String caseName,
    String caseType,
    String stageCode,
    String status,
    String riskLevel,
    String principalAmount,
    OwnerDTO owner,
    String clientName,
    boolean clientVisible,
    String updatedAt
) {
    public record OwnerDTO(String id, String name) {}
}
