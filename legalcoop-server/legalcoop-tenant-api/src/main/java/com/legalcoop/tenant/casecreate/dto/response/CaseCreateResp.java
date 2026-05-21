package com.legalcoop.tenant.casecreate.dto.response;

import com.legalcoop.tenant.domain.enums.CaseType;

public record CaseCreateResp(
        String caseId,
        String caseNo,
        CaseType caseType,
        String caseStatus,
        String currentStage,
        String mainItemCode,
        boolean battleCenterInitialized,
        boolean initialTasksCreated,
        String redirectUrl
) {}
