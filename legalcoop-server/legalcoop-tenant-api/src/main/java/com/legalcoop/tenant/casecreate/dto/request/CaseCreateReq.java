package com.legalcoop.tenant.casecreate.dto.request;

import com.legalcoop.tenant.domain.enums.CaseType;
import com.legalcoop.tenant.domain.enums.FullProcessStage;
import com.legalcoop.tenant.domain.enums.IntakeMode;

import java.util.List;
import java.util.Map;

public record CaseCreateReq(
        CaseType caseType,
        IntakeMode intakeMode,
        String draftId,
        Map<String, Object> baseInfo,
        Map<String, Object> clientInfo,
        Map<String, Object> roleAssignments,
        List<Map<String, Object>> parties,
        FullProcessProfile fullProcessProfile,
        SingleMatterProfile singleMatterProfile,
        List<Map<String, Object>> claimItems,
        List<Map<String, Object>> clues,
        List<Map<String, Object>> assets,
        List<Map<String, Object>> attachments,
        Map<String, Object> extra,
        String returnTarget
) {

    public record FullProcessProfile(
            FullProcessStage processEntryStage,
            Map<String, Object> extra
    ) {}

    public record SingleMatterProfile(
            String mainItemCode,
            List<String> subItemCodes,
            Map<String, Object> extra
    ) {}
}
