package com.legalcoop.tenant.casecreate.dto.request;

import com.legalcoop.tenant.domain.enums.FullProcessStage;

import java.util.Map;

public record ConvertToFullProcessReq(
        FullProcessStage selectedStage,
        String reasonCode,
        String reasonRemark,
        Map<String, Object> inheritOptions,
        Map<String, Object> fullProcessPatch
) {}
