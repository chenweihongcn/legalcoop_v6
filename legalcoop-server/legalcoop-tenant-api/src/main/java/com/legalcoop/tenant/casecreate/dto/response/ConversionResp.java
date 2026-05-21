package com.legalcoop.tenant.casecreate.dto.response;

import com.legalcoop.tenant.domain.enums.ConversionApprovalStatus;
import com.legalcoop.tenant.domain.enums.FullProcessStage;

import java.time.OffsetDateTime;

public record ConversionResp(
        String sourceCaseId,
        String targetCaseId,
        ConversionApprovalStatus status,
        FullProcessStage selectedStage,
        OffsetDateTime createdAt,
        OffsetDateTime approvedAt
) {}
