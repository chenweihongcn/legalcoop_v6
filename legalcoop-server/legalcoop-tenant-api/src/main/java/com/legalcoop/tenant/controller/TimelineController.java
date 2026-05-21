package com.legalcoop.tenant.controller;

import com.legalcoop.common.dto.ApiResponse;
import com.legalcoop.common.dto.timeline.TimelineDetailDTO;
import com.legalcoop.common.dto.timeline.TimelineEventDTO;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.tenant.service.PermissionService;
import com.legalcoop.tenant.service.TimelineService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/tenant/cases/{caseId}/timeline")
public class TimelineController {

    private final TimelineService timelineService;
    private final PermissionService permissionService;

    public TimelineController(TimelineService timelineService, PermissionService permissionService) {
        this.timelineService = timelineService;
        this.permissionService = permissionService;
    }

    @GetMapping
    public ApiResponse<List<TimelineEventDTO>> listTimeline(
            @PathVariable String caseId,
            @RequestParam(defaultValue = "1") Integer page,
            @RequestParam(defaultValue = "20") Integer size,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime to) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "timeline.view");
        List<TimelineEventDTO> list = timelineService.listTimeline(caseId, page, size, type, from, to);
        return ApiResponse.ok(list, TenantContextHolder.getRequestId());
    }

    @GetMapping("/{eventId}")
    public ApiResponse<TimelineDetailDTO> getTimelineEvent(
            @PathVariable String caseId,
            @PathVariable String eventId) {
        permissionService.requirePermission(TenantContextHolder.getUserId(), "timeline.view");
        TimelineDetailDTO detail = timelineService.getTimelineEvent(caseId, eventId);
        return ApiResponse.ok(detail, TenantContextHolder.getRequestId());
    }
}
