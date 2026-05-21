package com.legalcoop.tenant.casecreate.validator;

import com.legalcoop.common.exception.ValidationException;
import com.legalcoop.tenant.casecreate.dto.request.ConvertToFullProcessReq;
import com.legalcoop.tenant.domain.enums.FullProcessStage;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
public class ConvertToFullProcessValidator {

    private final JdbcTemplate jdbcTemplate;

    public ConvertToFullProcessValidator(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public ConvertToFullProcessReq validateAndNormalize(String caseId, Map<String, Object> body) {
        if (body == null) {
            throw new ValidationException("请求体不能为空");
        }

        Object stageRaw = body.get("selectedStage");
        if (stageRaw == null || String.valueOf(stageRaw).isBlank()) {
            throw new ValidationException("selectedStage 不能为空");
        }

        FullProcessStage selectedStage;
        try {
            selectedStage = FullProcessStage.valueOf(String.valueOf(stageRaw).toUpperCase(java.util.Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw new ValidationException("selectedStage 不合法: " + stageRaw);
        }

        Object reasonCode = body.get("reasonCode");
        Object reasonRemark = body.get("reasonRemark");

        @SuppressWarnings("unchecked")
        Map<String, Object> inheritOptions = body.get("inheritOptions") instanceof Map<?, ?> m
                ? (Map<String, Object>) m : null;
        @SuppressWarnings("unchecked")
        Map<String, Object> fullProcessPatch = body.get("fullProcessPatch") instanceof Map<?, ?> m
                ? (Map<String, Object>) m : null;

        return new ConvertToFullProcessReq(
                selectedStage,
                reasonCode == null ? null : String.valueOf(reasonCode),
                reasonRemark == null ? null : String.valueOf(reasonRemark),
                inheritOptions,
                fullProcessPatch
        );
    }
}
