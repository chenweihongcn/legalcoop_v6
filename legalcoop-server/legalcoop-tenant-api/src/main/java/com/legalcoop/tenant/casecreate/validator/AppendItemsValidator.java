package com.legalcoop.tenant.casecreate.validator;

import org.springframework.stereotype.Component;

import java.util.Map;

@Component
public class AppendItemsValidator {

    public void validate(String caseId, Map<String, Object> body) {
        if (caseId == null || caseId.isBlank()) {
            throw new IllegalArgumentException("caseId 不能为空");
        }
    }
}
