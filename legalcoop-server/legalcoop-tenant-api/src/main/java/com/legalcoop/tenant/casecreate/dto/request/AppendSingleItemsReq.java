package com.legalcoop.tenant.casecreate.dto.request;

import java.util.List;
import java.util.Map;

public record AppendSingleItemsReq(
        String mainItemCode,
        List<String> subItemCodes,
        Map<String, Object> extra
) {}
