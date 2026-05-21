package com.legalcoop.tenant.service;

import com.legalcoop.common.tenant.TenantContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class CollaborationService {

    private final JdbcTemplate jdbcTemplate;
    private final AuditService auditService;
    private final PermissionService permissionService;

    public CollaborationService(JdbcTemplate jdbcTemplate, AuditService auditService,
                                 PermissionService permissionService) {
        this.jdbcTemplate = jdbcTemplate;
        this.auditService = auditService;
        this.permissionService = permissionService;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listNotes(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        permissionService.requirePermission(userId, "case.collaboration.view");

        verifyCaseExists(caseId, tenantId);

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, case_id, note_type, content, next_action, next_action_due_at, " +
            "created_by, created_at FROM tenant_app.case_collaboration_notes " +
            "WHERE case_id = ? AND tenant_id = ? ORDER BY created_at DESC", caseId, tenantId);

        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("noteId", row.get("id"));
            item.put("caseId", row.get("case_id"));
            item.put("noteType", row.get("note_type"));
            item.put("content", row.get("content"));
            item.put("nextAction", row.get("next_action"));
            item.put("nextActionDueAt", row.get("next_action_due_at") != null ? row.get("next_action_due_at").toString() : null);
            item.put("createdBy", row.get("created_by"));
            item.put("createdAt", row.get("created_at") != null ? row.get("created_at").toString() : null);
            result.add(item);
        }

        auditService.log("COLLABORATION_NOTE_LIST_VIEW", "CASE", caseId, "SUCCESS",
            "{\"caseId\":\"" + caseId + "\",\"count\":" + result.size() + "}");

        return result;
    }

    @Transactional
    public Map<String, Object> createNote(String caseId, String noteType, String content,
                                           String nextAction, String nextActionDueAt) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        permissionService.requirePermission(userId, "case.collaboration.create");

        verifyCaseExists(caseId, tenantId);

        if (noteType == null || noteType.isBlank()) throw new IllegalArgumentException("noteType is required");
        if (content == null || content.isBlank()) throw new IllegalArgumentException("content is required");

        Set<String> validTypes = Set.of("INTERNAL_SYNC", "CLIENT_COMM", "COURT_COMM", "STRATEGY");
        if (!validTypes.contains(noteType)) throw new IllegalArgumentException("Invalid noteType: " + noteType);

        String noteId = "CN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_collaboration_notes " +
            "(id, tenant_id, case_id, note_type, content, next_action, next_action_due_at, created_by) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?::timestamptz, ?)",
            noteId, tenantId, caseId, noteType, content, nextAction,
            nextActionDueAt, userId);

        auditService.log("COLLABORATION_NOTE_CREATE", "CASE", caseId, "SUCCESS",
            "{\"caseId\":\"" + caseId + "\",\"noteId\":\"" + noteId + "\",\"noteType\":\"" + noteType + "\"}");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("noteId", noteId);
        result.put("caseId", caseId);
        result.put("noteType", noteType);
        result.put("content", content);
        result.put("nextAction", nextAction);
        result.put("nextActionDueAt", nextActionDueAt);
        result.put("createdBy", userId);
        return result;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> listCourtContacts(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        permissionService.requirePermission(userId, "case.court_contact.view");

        verifyCaseExists(caseId, tenantId);

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id, case_id, court_name, judge_name, contact_method, summary, " +
            "contacted_at, created_by, created_at FROM tenant_app.case_court_contacts " +
            "WHERE case_id = ? AND tenant_id = ? ORDER BY contacted_at DESC", caseId, tenantId);

        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> row : rows) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("contactId", row.get("id"));
            item.put("caseId", row.get("case_id"));
            item.put("courtName", row.get("court_name"));
            item.put("judgeName", row.get("judge_name"));
            item.put("contactMethod", row.get("contact_method"));
            item.put("summary", row.get("summary"));
            item.put("contactedAt", row.get("contacted_at") != null ? row.get("contacted_at").toString() : null);
            item.put("createdBy", row.get("created_by"));
            item.put("createdAt", row.get("created_at") != null ? row.get("created_at").toString() : null);
            result.add(item);
        }

        auditService.log("COURT_CONTACT_LIST_VIEW", "CASE", caseId, "SUCCESS",
            "{\"caseId\":\"" + caseId + "\",\"count\":" + result.size() + "}");

        return result;
    }

    @Transactional
    public Map<String, Object> createCourtContact(String caseId, String courtName, String judgeName,
                                                    String contactMethod, String summary, String contactedAt) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        permissionService.requirePermission(userId, "case.court_contact.create");

        verifyCaseExists(caseId, tenantId);

        if (courtName == null || courtName.isBlank()) throw new IllegalArgumentException("courtName is required");
        if (judgeName == null || judgeName.isBlank()) throw new IllegalArgumentException("judgeName is required");
        if (contactMethod == null || contactMethod.isBlank()) throw new IllegalArgumentException("contactMethod is required");
        if (summary == null || summary.isBlank()) throw new IllegalArgumentException("summary is required");

        Set<String> validMethods = Set.of("PHONE", "ONSITE", "WRITTEN", "ONLINE");
        if (!validMethods.contains(contactMethod)) throw new IllegalArgumentException("Invalid contactMethod: " + contactMethod);

        String contactId = "CC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_court_contacts " +
            "(id, tenant_id, case_id, court_name, judge_name, contact_method, summary, contacted_at, created_by) " +
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?::timestamptz, ?)",
            contactId, tenantId, caseId, courtName, judgeName, contactMethod, summary, contactedAt, userId);

        auditService.log("COURT_CONTACT_CREATE", "CASE", caseId, "SUCCESS",
            "{\"caseId\":\"" + caseId + "\",\"contactId\":\"" + contactId + "\",\"courtName\":\"" + courtName + "\"}");

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("contactId", contactId);
        result.put("caseId", caseId);
        result.put("courtName", courtName);
        result.put("judgeName", judgeName);
        result.put("contactMethod", contactMethod);
        result.put("summary", summary);
        result.put("contactedAt", contactedAt);
        result.put("createdBy", userId);
        return result;
    }

    private void verifyCaseExists(String caseId, String tenantId) {
        Integer count = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.cases WHERE id = ? AND tenant_id = ?",
            Integer.class, caseId, tenantId);
        if (count == null || count == 0) {
            throw new IllegalArgumentException("Case not found: " + caseId);
        }
    }
}
