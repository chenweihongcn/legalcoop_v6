package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.archive.ArchiveSnapshotListDTO;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.ArchiveSnapshotService;
import com.legalcoop.tenant.service.PermissionService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/tenant/archive-snapshots")
public class ArchiveSnapshotListController {

    private final ArchiveSnapshotService snapshotService;
    private final PermissionService permissionService;

    public ArchiveSnapshotListController(ArchiveSnapshotService snapshotService,
                                         PermissionService permissionService) {
        this.snapshotService = snapshotService;
        this.permissionService = permissionService;
    }

    @GetMapping
    public ApiResponse<ArchiveSnapshotListDTO> listAll(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String status) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "archive.view");
        return ApiResponse.ok(snapshotService.listAllSnapshots(type, status),
            TenantContextHolder.getRequestId());
    }
}
