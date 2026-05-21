package com.legalcoop.tenant.casecreate.dto.response;

import com.legalcoop.tenant.domain.enums.CaseType;
import com.legalcoop.tenant.domain.enums.IntakeMode;

import java.time.OffsetDateTime;
import java.util.Map;

public record DraftDetailResp(
        String draftNo,
        CaseType caseType,
        IntakeMode intakeMode,
        String stageOrMainItem,
        Map<String, Object> payload,
        long version,
        OffsetDateTime updatedAt
) {}
