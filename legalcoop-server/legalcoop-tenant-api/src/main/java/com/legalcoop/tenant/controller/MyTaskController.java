package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.MyTaskService;
import com.legalcoop.tenant.service.PermissionService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/tenant")
public class MyTaskController {

    private final MyTaskService myTaskService;
    private final PermissionService permissionService;

    public MyTaskController(MyTaskService myTaskService, PermissionService permissionService) {
        this.myTaskService = myTaskService;
        this.permissionService = permissionService;
    }

    @GetMapping("/my-tasks")
    public ApiResponse<List<Map<String, Object>>> myTasks(@RequestParam(required = false) String userId) {
        String currentUserId = userId != null ? userId : TenantContextHolder.getUserId();
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.view");
        return ApiResponse.ok(myTaskService.listMyTasks(currentUserId), TenantContextHolder.getRequestId());
    }

    @GetMapping("/tasks-monitor")
    public ApiResponse<Map<String, Object>> tasksMonitor(@RequestParam(required = false) String userId) {
        String currentUserId = userId != null ? userId : TenantContextHolder.getUserId();
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.view");
        return ApiResponse.ok(myTaskService.monitorTasks(currentUserId), TenantContextHolder.getRequestId());
    }

    @GetMapping("/team-tasks")
    public ApiResponse<List<Map<String, Object>>> teamTasks() {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "task.view");
        return ApiResponse.ok(myTaskService.teamTasks(), TenantContextHolder.getRequestId());
    }
}
