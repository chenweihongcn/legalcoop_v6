package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.PageDTO;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.AuditService;
import com.legalcoop.tenant.service.PermissionService;
import com.legalcoop.tenant.service.UserService;
import com.legalcoop.tenant.service.QuotaService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/**
 * Team user management API controller.
 * Provides list, create, status update, and password reset for tenant users.
 * All endpoints enforce DB-backed permission checks.
 */
@RestController
@RequestMapping("/api/tenant/users")
public class UserController {

    private final UserService userService;
    private final PermissionService permissionService;
    private final AuditService auditService;

    public UserController(UserService userService, PermissionService permissionService,
                          AuditService auditService) {
        this.userService = userService;
        this.permissionService = permissionService;
        this.auditService = auditService;
    }

    @GetMapping
    public ApiResponse<PageDTO<Map<String, Object>>> listUsers(
            @RequestParam(name = "pageNo", defaultValue = "1") int pageNo,
            @RequestParam(name = "pageSize", defaultValue = "20") int pageSize,
            @RequestParam(name = "keyword", required = false) String keyword,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "roleCode", required = false) String roleCode) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "user.view");
        PageDTO<Map<String, Object>> page = userService.listUsers(pageNo, pageSize, keyword, status, roleCode);
        auditService.log("USER_LIST_VIEW", "USER", null, "SUCCESS", null);
        return ApiResponse.ok(page, TenantContextHolder.getRequestId());
    }

    @PostMapping
    public ResponseEntity<?> createUser(@RequestBody Map<String, String> body) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "user.create");

        String displayName = body.getOrDefault("displayName", "").trim();
        String loginName = body.getOrDefault("loginName", "").trim();
        String password = body.getOrDefault("password", "").trim();
        String roleCode = body.getOrDefault("roleCode", "").trim();

        if (displayName.isBlank()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "displayName is required", TenantContextHolder.getRequestId()));
        }
        if (loginName.isBlank()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "loginName is required", TenantContextHolder.getRequestId()));
        }
        if (password.isBlank()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "password is required", TenantContextHolder.getRequestId()));
        }
        if (roleCode.isBlank()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "roleCode is required", TenantContextHolder.getRequestId()));
        }

        try {
            Map<String, Object> result = userService.createUser(displayName, loginName, password, roleCode);
            auditService.log("USER_CREATE", "USER", (String) result.get("userId"), "SUCCESS",
                "{\"loginName\":\"" + loginName + "\",\"roleCode\":\"" + roleCode + "\"}");
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (QuotaService.QuotaExceededException e) {
            return ResponseEntity.status(403).body(
                ApiResponse.error(e.getCode(), e.getMessage(), TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    @PatchMapping("/{userId}/status")
    public ResponseEntity<?> updateStatus(@PathVariable String userId,
                                           @RequestBody Map<String, String> body) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "user.update");

        String newStatus = body.getOrDefault("status", "").trim();
        if (newStatus.isBlank()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "status is required", TenantContextHolder.getRequestId()));
        }

        try {
            Map<String, Object> result = userService.updateUserStatus(userId, newStatus);
            auditService.log("USER_STATUS_UPDATE", "USER", userId, "SUCCESS",
                "{\"newStatus\":\"" + newStatus + "\"}");
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    @PatchMapping("/{userId}/role")
    public ResponseEntity<?> updateRole(@PathVariable String userId,
                                         @RequestBody Map<String, String> body) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "user.update");

        String roleCode = body.getOrDefault("roleCode", "").trim();
        if (roleCode.isBlank()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "roleCode is required", TenantContextHolder.getRequestId()));
        }

        try {
            Map<String, Object> result = userService.updateUserRole(userId, roleCode);
            auditService.log("USER_ROLE_UPDATE", "USER", userId, "SUCCESS",
                "{\"newRoleCode\":\"" + result.get("roleCode") + "\"}");
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }

    @PostMapping("/{userId}/reset-password")
    public ResponseEntity<?> resetPassword(@PathVariable String userId,
                                            @RequestBody Map<String, String> body) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "user.reset_password");

        String newPassword = body.getOrDefault("newPassword", "").trim();
        if (newPassword.isBlank()) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", "newPassword is required", TenantContextHolder.getRequestId()));
        }

        try {
            Map<String, Object> result = userService.resetPassword(userId, newPassword);
            // Never log the password itself
            auditService.log("USER_PASSWORD_RESET", "USER", userId, "SUCCESS", null);
            return ResponseEntity.ok(ApiResponse.ok(result, TenantContextHolder.getRequestId()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(
                ApiResponse.error("BAD_REQUEST", e.getMessage(), TenantContextHolder.getRequestId()));
        }
    }
}
