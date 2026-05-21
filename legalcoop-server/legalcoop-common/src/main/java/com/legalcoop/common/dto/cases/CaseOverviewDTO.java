package com.legalcoop.common.dto.cases;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Case overview DTO for overview card.
 * Returned by GET /api/tenant/cases/{caseId}/overview.
 * Subset of CaseDetailDTO with overview-specific aggregations.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record CaseOverviewDTO(
    String caseId,
    String caseNo,
    String caseName,
    String stageCode,
    String status,
    String riskLevel,
    String principalAmount,
    String clientName,
    String managerLawyer,
    String filingCourt,
    int respondentsCount,
    int assetClueCount,
    int eventCount,
    String createdAt,
    String updatedAt
) {}
