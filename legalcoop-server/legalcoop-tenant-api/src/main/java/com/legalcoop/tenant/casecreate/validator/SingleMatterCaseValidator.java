package com.legalcoop.tenant.casecreate.validator;

import org.springframework.stereotype.Component;

import java.util.Map;

@Component
public class SingleMatterCaseValidator {

    public String defaultCollectionGoal(Map<String, Object> extra) {
        if (extra == null) {
            return null;
        }
        Object value = extra.get("collectionGoal");
        return value == null ? null : String.valueOf(value);
    }

    public Object defaultCloseByItemCompletion(Map<String, Object> extra) {
        if (extra == null) {
            return Boolean.TRUE;
        }
        Object value = extra.get("closeByItemCompletion");
        return value == null ? Boolean.TRUE : value;
    }
}
