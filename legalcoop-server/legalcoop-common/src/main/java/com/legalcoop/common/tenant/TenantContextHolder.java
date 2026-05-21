package com.legalcoop.common.tenant;

/**
 * ThreadLocal holder for current tenant context.
 * Per doc 09: tenant_id MUST only come from JWT/Session, never from request body/query.
 * Per doc 09: MUST be cleared at end of request.
 */
public final class TenantContextHolder {

    private static final ThreadLocal<TenantContext> CONTEXT = new ThreadLocal<>();

    private TenantContextHolder() {}

    public static void set(TenantContext ctx) {
        CONTEXT.set(ctx);
    }

    public static TenantContext get() {
        return CONTEXT.get();
    }

    public static String getTenantId() {
        TenantContext ctx = CONTEXT.get();
        return ctx != null ? ctx.tenantId() : null;
    }

    public static String getUserId() {
        TenantContext ctx = CONTEXT.get();
        return ctx != null ? ctx.userId() : null;
    }

    public static String getRequestId() {
        TenantContext ctx = CONTEXT.get();
        return ctx != null ? ctx.requestId() : null;
    }

    public static void clear() {
        CONTEXT.remove();
    }
}
