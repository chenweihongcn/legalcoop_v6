package com.legalcoop.common.dto.cases;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * Case detail DTO per docs/14-api-freeze-sheet.md §5.3 and user requirements.
 * Returned by GET /api/tenant/cases/{caseId}.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record CaseDetailDTO(
    String caseId,
    String caseNo,
    String caseName,
    String stageCode,
    String status,
    String riskLevel,
    String caseType,
    String principalAmount,
    String clientName,
    String managerLawyer,
    String filingCourt,
    int respondentsCount,
    int assetClueCount,
    int evidenceCount,
    boolean clientVisible,
    String createdAt,
    String updatedAt
) {}
