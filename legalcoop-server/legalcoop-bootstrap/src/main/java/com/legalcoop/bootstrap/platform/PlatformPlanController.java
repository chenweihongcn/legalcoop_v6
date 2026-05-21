package com.legalcoop.bootstrap.platform;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.tenant.service.AuditService;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import jakarta.servlet.http.HttpServletRequest;
import java.util.*;

@RestController
@RequestMapping("/api/platform/tenants/{tenantId}")
public class PlatformPlanController {

    private final JdbcTemplate jdbcTemplate;
    private final PlatformPermissionService permService;
    private final AuditService auditService;

    public PlatformPlanController(JdbcTemplate jdbcTemplate,
                                   PlatformPermissionService permService,
                                   AuditService auditService) {
        this.jdbcTemplate = jdbcTemplate;
        this.permService = permService;
        this.auditService = auditService;
    }

    // ========== GET plan ==========
    @GetMapping("/plan")
    @Transactional
    public ApiResponse<Map<String, Object>> getPlan(@PathVariable String tenantId, HttpServletRequest request) {
        permService.requirePermission("platform.plan.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");
        Map<String, Object> tenant = queryTenant(tenantId);

        Map<String, Object> plan = new LinkedHashMap<>();
        plan.put("tenantId", tenantId);
        plan.put("planCode", tenant.get("plan_code"));
        plan.put("seatsLimit", tenant.get("seats_limit"));
        plan.put("storageQuotaMb", tenant.get("storage_quota_mb"));
        plan.put("caseQuota", tenant.get("case_quota"));
        plan.put("currentStatus", tenant.get("status"));
        plan.put("updatedAt", tenant.get("updated_at") != null ? tenant.get("updated_at").toString() : null);
        plan.put("updatedBy", tenant.get("updated_by"));

        auditService.logPlatform("PLATFORM_TENANT_PLAN_VIEW", "TENANT", tenantId, "SUCCESS", null,
            PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(plan, requestId);
    }

    // ========== PATCH plan ==========
    @PatchMapping("/plan")
    @Transactional
    public ResponseEntity<?> updatePlan(@PathVariable String tenantId,
                                                         @RequestBody Map<String, Object> body,
                                                         HttpServletRequest request) {
        permService.requirePermission("platform.plan.update");
        String requestId = request.getHeader("X-Request-Id");
        String userId = PlatformContextHolder.getUserId();

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");
        Map<String, Object> before = queryTenant(tenantId);

        List<String> setClauses = new ArrayList<>();
        List<Object> params = new ArrayList<>();
        boolean hasChanges = false;

        if (body.containsKey("planCode")) {
            String newVal = (String) body.get("planCode");
            if (!newVal.equals(before.get("plan_code"))) hasChanges = true;
            setClauses.add("plan_code = ?"); params.add(newVal);
        }
        if (body.containsKey("seatsLimit")) {
            int newVal = ((Number) body.get("seatsLimit")).intValue();
            if (!Integer.valueOf(newVal).equals(before.get("seats_limit"))) hasChanges = true;
            setClauses.add("seats_limit = ?"); params.add(newVal);
        }
        if (body.containsKey("storageQuotaMb")) {
            int newVal = ((Number) body.get("storageQuotaMb")).intValue();
            if (!Integer.valueOf(newVal).equals(before.get("storage_quota_mb"))) hasChanges = true;
            setClauses.add("storage_quota_mb = ?"); params.add(newVal);
        }
        if (body.containsKey("caseQuota")) {
            int newVal = ((Number) body.get("caseQuota")).intValue();
            if (!Integer.valueOf(newVal).equals(before.get("case_quota"))) hasChanges = true;
            setClauses.add("case_quota = ?"); params.add(newVal);
        }

        if (setClauses.isEmpty()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "No fields to update", requestId));
        }
        if (!hasChanges) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("NO_CHANGE", "All values are identical to current plan. No update performed.", requestId));
        }

        setClauses.add("updated_at = NOW()");
        setClauses.add("updated_by = ?"); params.add(userId);
        params.add(tenantId);

        jdbcTemplate.update("UPDATE tenant_app.tenants SET " + String.join(", ", setClauses) +
            " WHERE tenant_id = ?", params.toArray());

        // Re-query for response
        Map<String, Object> updated = queryTenant(tenantId);

        // Write plan history
        String historyId = "PH-" + java.util.UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String reason = body.containsKey("reason") ? (String) body.get("reason") : null;
        jdbcTemplate.update(
            "INSERT INTO platform_app.tenant_plan_history " +
            "(id, tenant_id, changed_by, changed_at, previous_plan_code, current_plan_code, " +
            "previous_seats_limit, current_seats_limit, previous_storage_quota_mb, current_storage_quota_mb, " +
            "previous_case_quota, current_case_quota, reason) " +
            "VALUES (?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            historyId, tenantId, userId,
            before.get("plan_code"), updated.get("plan_code"),
            before.get("seats_limit"), updated.get("seats_limit"),
            before.get("storage_quota_mb"), updated.get("storage_quota_mb"),
            before.get("case_quota"), updated.get("case_quota"),
            reason);

        Map<String, Object> plan = new LinkedHashMap<>();
        plan.put("tenantId", tenantId);
        plan.put("planCode", updated.get("plan_code"));
        plan.put("seatsLimit", updated.get("seats_limit"));
        plan.put("storageQuotaMb", updated.get("storage_quota_mb"));
        plan.put("caseQuota", updated.get("case_quota"));
        plan.put("currentStatus", updated.get("status"));
        plan.put("updatedAt", updated.get("updated_at") != null ? updated.get("updated_at").toString() : null);
        plan.put("updatedBy", updated.get("updated_by"));

        auditService.logPlatform("PLATFORM_TENANT_PLAN_UPDATE", "TENANT", tenantId, "SUCCESS",
            "{\"fields\":\"" + String.join(",", body.keySet()) + "\"}", userId, PlatformContextHolder.getPlatformRole());

        return ResponseEntity.ok(ApiResponse.ok(plan, requestId));
    }

    // ========== GET plan-history ==========
    @GetMapping("/plan-history")
    @Transactional
    public ApiResponse<Map<String, Object>> getPlanHistory(@PathVariable String tenantId, HttpServletRequest request) {
        permService.requirePermission("platform.plan.history.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, tenant_id, changed_by, changed_at, " +
            "previous_plan_code, current_plan_code, " +
            "previous_seats_limit, current_seats_limit, " +
            "previous_storage_quota_mb, current_storage_quota_mb, " +
            "previous_case_quota, current_case_quota, reason " +
            "FROM platform_app.tenant_plan_history WHERE tenant_id = ? " +
            "ORDER BY changed_at DESC LIMIT 50", tenantId);

        List<Map<String, Object>> items = rows.stream().map(r -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("historyId", r.get("id"));
            item.put("tenantId", r.get("tenant_id"));
            item.put("changedBy", r.get("changed_by"));
            item.put("changedAt", r.get("changed_at") != null ? r.get("changed_at").toString() : null);
            item.put("previousPlanCode", r.get("previous_plan_code"));
            item.put("currentPlanCode", r.get("current_plan_code"));
            item.put("previousSeatsLimit", r.get("previous_seats_limit"));
            item.put("currentSeatsLimit", r.get("current_seats_limit"));
            item.put("previousStorageQuotaMb", r.get("previous_storage_quota_mb"));
            item.put("currentStorageQuotaMb", r.get("current_storage_quota_mb"));
            item.put("previousCaseQuota", r.get("previous_case_quota"));
            item.put("currentCaseQuota", r.get("current_case_quota"));
            item.put("reason", r.get("reason"));
            return item;
        }).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("total", items.size());

        auditService.logPlatform("PLATFORM_TENANT_PLAN_HISTORY_VIEW", "TENANT", tenantId, "SUCCESS", null,
            PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ========== GET quota-check ==========
    @GetMapping("/quota-check")
    @Transactional
    public ApiResponse<Map<String, Object>> quotaCheck(@PathVariable String tenantId, HttpServletRequest request) {
        permService.requirePermission("platform.plan.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");
        Map<String, Object> tenant = queryTenant(tenantId);

        int seatsLimit = tenant.get("seats_limit") != null ? ((Number) tenant.get("seats_limit")).intValue() : 10;
        int storageQuotaMb = tenant.get("storage_quota_mb") != null ? ((Number) tenant.get("storage_quota_mb")).intValue() : 5120;
        int caseQuota = tenant.get("case_quota") != null ? ((Number) tenant.get("case_quota")).intValue() : 100;

        // Count active seats (users with login_name)
        Integer seatsUsed = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.tenant_users WHERE tenant_id = ? AND status = 'ACTIVE' AND login_name IS NOT NULL",
            Integer.class, tenantId);

        // Count storage usage
        Long storageBytesUsed = jdbcTemplate.queryForObject(
            "SELECT COALESCE(SUM(file_size), 0) FROM tenant_app.files WHERE tenant_id = ?",
            Long.class, tenantId);
        int storageUsedMb = (int) ((storageBytesUsed != null ? storageBytesUsed : 0) / (1024 * 1024));

        // Count cases
        Integer casesCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases WHERE tenant_id = ?",
            Integer.class, tenantId);

        // Build violations
        List<Map<String, Object>> violations = new ArrayList<>();
        int su = seatsUsed != null ? seatsUsed : 0;
        int cc = casesCount != null ? casesCount : 0;

        if (su >= seatsLimit) {
            violations.add(Map.of("code", "USER_SEAT_EXCEEDED",
                "currentValue", su, "limitValue", seatsLimit,
                "message", "Active loginable users (" + su + ") have reached seats limit (" + seatsLimit + "). Cannot create more."));
        }
        if (storageUsedMb >= storageQuotaMb) {
            violations.add(Map.of("code", "STORAGE_QUOTA_EXCEEDED",
                "currentValue", storageUsedMb, "limitValue", storageQuotaMb,
                "message", "Storage used (" + storageUsedMb + " MB) has reached quota (" + storageQuotaMb + " MB). Cannot upload more."));
        }
        if (cc >= caseQuota) {
            violations.add(Map.of("code", "CASE_QUOTA_EXCEEDED",
                "currentValue", cc, "limitValue", caseQuota,
                "message", "Cases count (" + cc + ") has reached quota (" + caseQuota + "). Cannot create more."));
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("tenantId", tenantId);
        result.put("seatsUsed", su);
        result.put("seatsLimit", seatsLimit);
        result.put("storageUsedMb", storageUsedMb);
        result.put("storageQuotaMb", storageQuotaMb);
        result.put("casesCount", cc);
        result.put("caseQuota", caseQuota);
        result.put("overLimit", !violations.isEmpty());
        result.put("violations", violations);

        auditService.logPlatform("PLATFORM_TENANT_QUOTA_CHECK_VIEW", "TENANT", tenantId, "SUCCESS", null,
            PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    private Map<String, Object> queryTenant(String tenantId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT tenant_id, tenant_name, status, plan_code, seats_limit, storage_quota_mb, " +
            "case_quota, updated_at, updated_by FROM tenant_app.tenants WHERE tenant_id = ?", tenantId);
        if (rows.isEmpty()) throw new ResourceNotFoundException("Tenant not found: " + tenantId);
        return rows.get(0);
    }
}
