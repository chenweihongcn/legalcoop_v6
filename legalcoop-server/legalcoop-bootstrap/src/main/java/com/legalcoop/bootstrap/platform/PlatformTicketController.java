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

/**
 * Platform support ticket controller — minimal closed loop.
 *
 * Status flow:
 *   OPEN → IN_PROGRESS
 *   IN_PROGRESS → RESOLVED | OPEN (return)
 *   RESOLVED → CLOSED
 */
@RestController
@RequestMapping("/api/platform/tickets")
public class PlatformTicketController {

    private final JdbcTemplate jdbcTemplate;
    private final PlatformPermissionService permService;
    private final AuditService auditService;

    // Legal transitions: from → set(to)
    private static final Map<String, Set<String>> TRANSITIONS = Map.of(
        "OPEN", Set.of("IN_PROGRESS"),
        "IN_PROGRESS", Set.of("RESOLVED", "OPEN"),
        "RESOLVED", Set.of("CLOSED")
    );

    public PlatformTicketController(JdbcTemplate jdbcTemplate,
                                     PlatformPermissionService permService,
                                     AuditService auditService) {
        this.jdbcTemplate = jdbcTemplate;
        this.permService = permService;
        this.auditService = auditService;
    }

    // ──────── List ────────

    @GetMapping
    @Transactional
    public ApiResponse<Map<String, Object>> listTickets(
            @RequestParam(required = false) String tenantId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String assigneeId,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int size,
            HttpServletRequest request) {

        permService.requirePermission("platform.ticket.view");
        String requestId = request.getHeader("X-Request-Id");

        StringBuilder where = new StringBuilder("WHERE 1=1 ");
        List<Object> params = new ArrayList<>();

        if (tenantId != null) { where.append("AND t.tenant_id = ? "); params.add(tenantId); }
        if (status != null) { where.append("AND t.status = ? "); params.add(status); }
        if (assigneeId != null) { where.append("AND t.assignee_id = ? "); params.add(assigneeId); }
        if (category != null) { where.append("AND t.category = ? "); params.add(category); }
        if (keyword != null && !keyword.isBlank()) {
            where.append("AND (t.title ILIKE ? OR t.content ILIKE ?) ");
            params.add("%" + keyword + "%"); params.add("%" + keyword + "%");
        }

        String countSql = "SELECT COUNT(*) FROM platform_app.support_tickets t " + where;
        Integer total = jdbcTemplate.queryForObject(countSql, Integer.class, params.toArray());

        int offset = (page - 1) * size;
        params.add(size); params.add(offset);
        String querySql = "SELECT t.ticket_id, t.tenant_id, tn.tenant_name, t.title, t.category, " +
            "t.status, t.priority, t.assignee_id, t.created_by, t.created_at, t.updated_at " +
            "FROM platform_app.support_tickets t " +
            "LEFT JOIN tenant_app.tenants tn ON tn.tenant_id = t.tenant_id " +
            where + "ORDER BY t.created_at DESC LIMIT ? OFFSET ?";

        // Need platform bypass for tenant_app join
        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(querySql, params.toArray());

        List<Map<String, Object>> items = rows.stream().map(this::mapListItem).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("total", total != null ? total : 0);

        auditService.logPlatform("PLATFORM_TICKET_LIST_VIEW", "PLATFORM", null,
            "SUCCESS", "{}", PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ──────── Detail ────────

    @GetMapping("/{ticketId}")
    @Transactional
    public ApiResponse<Map<String, Object>> getTicket(
            @PathVariable String ticketId, HttpServletRequest request) {

        permService.requirePermission("platform.ticket.view");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT t.*, tn.tenant_name FROM platform_app.support_tickets t " +
            "LEFT JOIN tenant_app.tenants tn ON tn.tenant_id = t.tenant_id " +
            "WHERE t.ticket_id = ?", ticketId);

        if (rows.isEmpty()) throw new ResourceNotFoundException("Ticket not found: " + ticketId);

        Map<String, Object> row = rows.get(0);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ticketId", row.get("ticket_id"));
        result.put("tenantId", row.get("tenant_id"));
        result.put("tenantName", row.get("tenant_name"));
        result.put("title", row.get("title"));
        result.put("category", row.get("category"));
        result.put("content", row.get("content"));
        result.put("status", row.get("status"));
        result.put("priority", row.get("priority"));
        result.put("assigneeId", row.get("assignee_id"));
        result.put("assigneeName", resolveAssigneeName(str(row.get("assignee_id"))));
        result.put("createdBy", row.get("created_by"));
        result.put("createdAt", str(row.get("created_at")));
        result.put("updatedAt", str(row.get("updated_at")));
        result.put("latestNote", fetchLatestNote(ticketId));

        auditService.logPlatform("PLATFORM_TICKET_DETAIL_VIEW", "TICKET", ticketId,
            "SUCCESS", "{}", PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ──────── Create ────────

    @PostMapping
    @Transactional
    public ResponseEntity<?> createTicket(
            @RequestBody Map<String, String> body, HttpServletRequest request) {

        permService.requirePermission("platform.ticket.create");
        String requestId = request.getHeader("X-Request-Id");

        jdbcTemplate.execute("SET LOCAL app.platform_bypass = 'true'");

        String tenantId = body.getOrDefault("tenantId", "").trim();
        String title = body.getOrDefault("title", "").trim();
        String cat = body.getOrDefault("category", "ISSUE");
        String content = body.getOrDefault("content", "");
        String priority = body.getOrDefault("priority", "NORMAL");
        String assigneeId = body.get("assigneeId");
        String createdBy = PlatformContextHolder.getUserId();

        // ── Required field validation ──
        if (tenantId.isBlank()) {
            Map<String, String> err = new LinkedHashMap<>();
            err.put("code", "BAD_REQUEST");
            err.put("message", "tenantId is required");
            return ResponseEntity.badRequest().body(err);
        }
        if (title.isBlank()) {
            Map<String, String> err = new LinkedHashMap<>();
            err.put("code", "BAD_REQUEST");
            err.put("message", "title is required");
            return ResponseEntity.badRequest().body(err);
        }

        // ── Tenant existence check ──
        Integer tenantCount = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.tenants WHERE tenant_id = ?", Integer.class, tenantId);
        if (tenantCount == null || tenantCount == 0) {
            Map<String, String> err = new LinkedHashMap<>();
            err.put("code", "NOT_FOUND");
            err.put("message", "Tenant not found: " + tenantId);
            return ResponseEntity.status(404).body(err);
        }

        String tktId = "TKT-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        jdbcTemplate.update(
            "INSERT INTO platform_app.support_tickets " +
            "(ticket_id, tenant_id, title, category, content, status, priority, assignee_id, created_by) " +
            "VALUES (?, ?, ?, ?, ?, 'OPEN', ?, ?, ?)",
            tktId, tenantId, title, cat, content, priority, assigneeId, createdBy);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ticketId", tktId);
        result.put("status", "OPEN");
        result.put("createdBy", createdBy);

        auditService.logPlatform("PLATFORM_TICKET_CREATE", "TICKET", tktId,
            "SUCCESS", "{\"tenantId\":\"" + tenantId + "\",\"title\":\"" + title + "\"}",
            createdBy, PlatformContextHolder.getPlatformRole());

        return ResponseEntity.ok(ApiResponse.ok(result, requestId));

    }

    // ──────── Update (status flow + assignee + note) ────────

    @PatchMapping("/{ticketId}")
    @Transactional
    public ResponseEntity<?> updateTicket(
            @PathVariable String ticketId,
            @RequestBody Map<String, String> body,
            HttpServletRequest request) {

        permService.requirePermission("platform.ticket.update");
        String requestId = request.getHeader("X-Request-Id");

        // Fetch current status + assignee
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT status, assignee_id FROM platform_app.support_tickets WHERE ticket_id = ?", ticketId);
        if (rows.isEmpty()) throw new ResourceNotFoundException("Ticket not found: " + ticketId);

        String currentStatus = (String) rows.get(0).get("status");
        String currentAssignee = str(rows.get(0).get("assignee_id"));

        List<String> setClauses = new ArrayList<>();
        List<Object> params = new ArrayList<>();

        // Status transition
        if (body.containsKey("status")) {
            String newStatus = body.get("status");
            Set<String> allowed = TRANSITIONS.getOrDefault(currentStatus, Set.of());
            if (!allowed.contains(newStatus)) {
                Map<String, String> err = new LinkedHashMap<>();
                err.put("code", "BAD_REQUEST");
                err.put("message", "Invalid transition: " + currentStatus + " -> " + newStatus + ". Allowed: " + allowed);
                return ResponseEntity.badRequest().body(err);
            }
            setClauses.add("status = ?"); params.add(newStatus);
        }

        if (body.containsKey("assigneeId")) {
            setClauses.add("assignee_id = ?"); params.add(body.get("assigneeId"));
        }
        if (body.containsKey("latestNote")) {
            setClauses.add("latest_note = ?"); params.add(body.get("latestNote"));
        }

        if (setClauses.isEmpty()) {
            Map<String, String> err = new LinkedHashMap<>();
            err.put("code", "BAD_REQUEST");
            err.put("message", "No updatable fields provided");
            return ResponseEntity.badRequest().body(err);
        }

        setClauses.add("updated_at = NOW()");
        params.add(ticketId);

        jdbcTemplate.update(
            "UPDATE platform_app.support_tickets SET " + String.join(", ", setClauses) + " WHERE ticket_id = ?",
            params.toArray());

        // ── Auto-write update history ──
        String operator = PlatformContextHolder.getUserId();
        if (body.containsKey("status")) {
            writeUpdate(ticketId, "STATUS_CHANGED", currentStatus, body.get("status"),
                null, null, body.getOrDefault("latestNote", ""), operator);
        }
        if (body.containsKey("assigneeId")) {
            writeUpdate(ticketId, "ASSIGNEE_CHANGED", null, null,
                currentAssignee, body.get("assigneeId"),
                body.getOrDefault("latestNote", ""), operator);
        }
        if (body.containsKey("latestNote") && !body.containsKey("status") && !body.containsKey("assigneeId")) {
            writeUpdate(ticketId, "NOTE_ADDED", null, null, null, null,
                body.get("latestNote"), operator);
        }

        // Sync latest_note on ticket from update history
        String latestNote = fetchLatestNote(ticketId);
        if (latestNote != null) {
            jdbcTemplate.update("UPDATE platform_app.support_tickets SET latest_note = ? WHERE ticket_id = ?",
                latestNote, ticketId);
        }

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("ticketId", ticketId);
        result.put("previousStatus", currentStatus);
        result.put("updated", body.keySet());
        result.put("updatedBy", operator);

        auditService.logPlatform("PLATFORM_TICKET_UPDATE", "TICKET", ticketId,
            "SUCCESS", "{\"from\":\"" + currentStatus + "\",\"fields\":" + body.keySet() + "}",
            operator, PlatformContextHolder.getPlatformRole());

        return ResponseEntity.ok(ApiResponse.ok(result, requestId));
    }

    // ──────── Update History: List ────────

    @GetMapping("/{ticketId}/updates")
    @Transactional
    public ApiResponse<Map<String, Object>> listUpdates(
            @PathVariable String ticketId, HttpServletRequest request) {

        permService.requirePermission("platform.ticket.view");
        String requestId = request.getHeader("X-Request-Id");

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT * FROM platform_app.support_ticket_updates WHERE ticket_id = ? ORDER BY created_at ASC",
            ticketId);

        List<Map<String, Object>> items = rows.stream().map(r -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("updateId", r.get("update_id"));
            m.put("ticketId", r.get("ticket_id"));
            m.put("actionType", r.get("action_type"));
            m.put("previousStatus", r.get("previous_status"));
            m.put("currentStatus", r.get("current_status"));
            m.put("previousAssigneeId", r.get("previous_assignee_id"));
            m.put("currentAssigneeId", r.get("current_assignee_id"));
            m.put("note", r.get("note"));
            m.put("operatorId", r.get("operator_id"));
            m.put("createdAt", str(r.get("created_at")));
            return m;
        }).toList();

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("items", items);
        result.put("total", items.size());

        auditService.logPlatform("PLATFORM_TICKET_UPDATE_LIST_VIEW", "TICKET", ticketId,
            "SUCCESS", "{}", PlatformContextHolder.getUserId(), PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ──────── Update History: Create note ────────

    @PostMapping("/{ticketId}/updates")
    @Transactional
    public ApiResponse<Map<String, Object>> createUpdate(
            @PathVariable String ticketId,
            @RequestBody Map<String, String> body,
            HttpServletRequest request) {

        permService.requirePermission("platform.ticket.update");
        String requestId = request.getHeader("X-Request-Id");

        // Verify ticket exists
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM platform_app.support_tickets WHERE ticket_id = ?", Integer.class, ticketId);
        if (count == null || count == 0) throw new ResourceNotFoundException("Ticket not found: " + ticketId);

        String note = body.getOrDefault("note", "");
        String operator = PlatformContextHolder.getUserId();

        String updateId = writeUpdate(ticketId, "NOTE_ADDED", null, null, null, null, note, operator);

        // Sync latest_note on ticket
        jdbcTemplate.update("UPDATE platform_app.support_tickets SET latest_note = ?, updated_at = NOW() WHERE ticket_id = ?",
            note, ticketId);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("updateId", updateId);
        result.put("ticketId", ticketId);
        result.put("actionType", "NOTE_ADDED");
        result.put("note", note);
        result.put("operatorId", operator);

        auditService.logPlatform("PLATFORM_TICKET_UPDATE_CREATE", "TICKET", ticketId,
            "SUCCESS", "{}", operator, PlatformContextHolder.getPlatformRole());

        return ApiResponse.ok(result, requestId);
    }

    // ── helpers ──
    private Map<String, Object> mapListItem(Map<String, Object> row) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("ticketId", row.get("ticket_id"));
        item.put("tenantId", row.get("tenant_id"));
        item.put("tenantName", row.get("tenant_name"));
        item.put("title", row.get("title"));
        item.put("category", row.get("category"));
        item.put("status", row.get("status"));
        item.put("priority", row.get("priority"));
        item.put("assigneeId", row.get("assignee_id"));
        item.put("assigneeName", resolveAssigneeName(str(row.get("assignee_id"))));
        item.put("createdBy", row.get("created_by"));
        item.put("createdAt", str(row.get("created_at")));
        item.put("updatedAt", str(row.get("updated_at")));
        return item;
    }

    private String resolveAssigneeName(String id) {
        if (id == null || id.isBlank()) return null;
        if (id.contains("ADMIN")) return "\u5e73\u53f0\u7ba1\u7406\u5458";
        if (id.contains("SUPPORT")) return "\u5e73\u53f0\u652f\u6301";
        return id;
    }

    private String writeUpdate(String ticketId, String actionType,
                                String prevStatus, String curStatus,
                                String prevAssignee, String curAssignee,
                                String note, String operator) {
        String id = "UPD-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        jdbcTemplate.update(
            "INSERT INTO platform_app.support_ticket_updates " +
            "(update_id, ticket_id, action_type, previous_status, current_status, " +
            "previous_assignee_id, current_assignee_id, note, operator_id) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            id, ticketId, actionType, prevStatus, curStatus, prevAssignee, curAssignee, note, operator);
        return id;
    }

    private String fetchLatestNote(String ticketId) {
        List<String> notes = jdbcTemplate.queryForList(
            "SELECT note FROM platform_app.support_ticket_updates " +
            "WHERE ticket_id = ? AND note IS NOT NULL AND note != '' " +
            "ORDER BY created_at DESC LIMIT 1", String.class, ticketId);
        return notes.isEmpty() ? null : notes.get(0);
    }

    private static String str(Object o) { return o != null ? o.toString() : null; }
}
