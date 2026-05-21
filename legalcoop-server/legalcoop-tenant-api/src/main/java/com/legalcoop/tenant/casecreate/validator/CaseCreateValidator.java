package com.legalcoop.tenant.casecreate.validator;

import com.legalcoop.common.exception.ValidationException;
import com.legalcoop.tenant.casecreate.dto.request.CaseCreateReq;
import org.springframework.stereotype.Component;

@Component
public class CaseCreateValidator {

    public void validate(CaseCreateReq req) {
        if (req.caseType() == null) {
            throw new ValidationException("caseType 不能为空");
        }
        if (req.intakeMode() == null) {
            throw new ValidationException("intakeMode 不能为空");
        }
    }
}
