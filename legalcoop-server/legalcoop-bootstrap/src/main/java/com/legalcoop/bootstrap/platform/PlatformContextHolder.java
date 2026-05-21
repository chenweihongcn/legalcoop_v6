package com.legalcoop.bootstrap.platform;

/**
 * Platform-side context holder. Completely separate from TenantContextHolder.
 * Stores platform user identity for /api/platform/** requests.
 */
public class PlatformContextHolder {

    private static final ThreadLocal<PlatformContext> CONTEXT = new ThreadLocal<>();

    public static void set(PlatformContext ctx) { CONTEXT.set(ctx); }
    public static PlatformContext get() { return CONTEXT.get(); }
    public static void clear() { CONTEXT.remove(); }

    public static String getUserId() {
        PlatformContext ctx = get();
        return ctx != null ? ctx.userId() : null;
    }

    public static String getPlatformRole() {
        PlatformContext ctx = get();
        return ctx != null ? ctx.platformRole() : null;
    }

    public record PlatformContext(String userId, String platformRole, String requestId) {}
}
