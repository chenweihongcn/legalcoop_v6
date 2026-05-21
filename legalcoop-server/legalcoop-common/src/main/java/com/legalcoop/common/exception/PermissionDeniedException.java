package com.legalcoop.common.exception;

/**
 * Per doc 09 §2.7: same-tenant but no permission → 403.
 */
public class PermissionDeniedException extends BusinessException {
    public PermissionDeniedException(String message) {
        super("FORBIDDEN", message);
    }
}
