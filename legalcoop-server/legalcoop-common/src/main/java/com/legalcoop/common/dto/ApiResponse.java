package com.legalcoop.common.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * Unified API response wrapper per docs/14-api-freeze-sheet.md §2.3–2.4.
 * <pre>
 * { "code": "OK", "message": "success", "requestId": "...", "data": {} }
 * </pre>
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiResponse<T>(
    String code,
    String message,
    String requestId,
    T data,
    List<FieldError> errors
) {
    public record FieldError(String field, String reason) {}

    public static <T> ApiResponse<T> ok(T data, String requestId) {
        return new ApiResponse<>("OK", "success", requestId, data, null);
    }

    public static <T> ApiResponse<T> error(String code, String message, String requestId) {
        return new ApiResponse<>(code, message, requestId, null, null);
    }

    public static <T> ApiResponse<T> error(String code, String message, String requestId, List<FieldError> errors) {
        return new ApiResponse<>(code, message, requestId, null, errors);
    }
}
