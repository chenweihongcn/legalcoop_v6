package com.legalcoop.common.dto.graph;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import java.util.List;
import java.util.Map;

/**
 * Request body for POST /api/tenant/cases/{caseId}/graph/expand
 * per docs/04-openapi.yaml GraphExpandRequest.
 * R2: added filters as structured object with includeTypes.
 */
public record GraphExpandRequest(
    @NotBlank String nodeId,
    @Min(1) @Max(2) int depth,
    Map<String, Object> filters
) {
    /**
     * Extract includeTypes from filters map, e.g. ["SUBJECT","ASSET","EVENT","CLUE"].
     * Returns null if not specified (meaning include all).
     */
    @SuppressWarnings("unchecked")
    public List<String> includeTypes() {
        if (filters == null) return null;
        Object types = filters.get("includeTypes");
        if (types instanceof List<?> list) {
            return list.stream().map(Object::toString).toList();
        }
        return null;
    }
}
