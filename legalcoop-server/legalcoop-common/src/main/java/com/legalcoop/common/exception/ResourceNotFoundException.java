package com.legalcoop.common.exception;

/**
 * Per doc 09 §2.6: cross-tenant access → unified 404 (hide existence).
 * Also used for genuinely missing resources.
 */
public class ResourceNotFoundException extends BusinessException {
    public ResourceNotFoundException(String message) {
        super("NOT_FOUND", message);
    }
}
