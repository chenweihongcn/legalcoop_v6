package com.legalcoop.tenant.service;

import com.legalcoop.common.dto.graph.*;
import com.legalcoop.common.exception.PermissionDeniedException;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContext;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.*;
import com.legalcoop.persistence.mapper.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Unit tests for GraphService.
 * Per docs/39-test-case-library.md: DTO conversion, permission check, cross-tenant 404.
 */
@ExtendWith(MockitoExtension.class)
class GraphServiceTest {

    @Mock CaseMapper caseMapper;
    @Mock SubjectMapper subjectMapper;
    @Mock SubjectRelationMapper subjectRelationMapper;
    @Mock AssetClueMapper assetClueMapper;
    @Mock CaseEventMapper caseEventMapper;
    @Mock AuditEventMapper auditEventMapper;

    @InjectMocks GraphService graphService;

    private PermissionService realPermissionService;
    private AuditService realAuditService;
    @Mock UserRoleMapper userRoleMapper;
    @Mock RolePermissionMapper rolePermissionMapper;

    @BeforeEach
    void setUp() {
        // PermissionService now requires DB mappers; mock them to grant
        // all permissions for U-1001 (simulating case_operator)
        UserRoleEntity ur = new UserRoleEntity();
        ur.setId("UR-T");
        ur.setTenantId("T-DEMO-001");
        ur.setUserId("U-1001");
        ur.setRoleId("ROLE-DEMO-OPS");
        lenient().when(userRoleMapper.selectList(any())).thenReturn(List.of(ur));
        lenient().when(rolePermissionMapper.selectCount(any())).thenReturn(1L);

        realPermissionService = new PermissionService(userRoleMapper, rolePermissionMapper,
                org.mockito.Mockito.mock(org.springframework.jdbc.core.JdbcTemplate.class));
        realAuditService = new AuditService(auditEventMapper, org.mockito.Mockito.mock(org.springframework.jdbc.core.JdbcTemplate.class));
        graphService = new GraphService(
            caseMapper, subjectMapper, subjectRelationMapper, assetClueMapper,
            caseEventMapper, realPermissionService, realAuditService
        );

        // Set up tenant context for test
        TenantContextHolder.set(new TenantContext("T-DEMO-001", "U-1001", "LAWYER", "req-test-001"));
    }

    @AfterEach
    void tearDown() {
        TenantContextHolder.clear();
    }

    // ---------- getGraph ----------

    @Test
    @DisplayName("getGraph: returns real subjects + clues + events as nodes")
    void getGraph_returnsAllNodeTypes() {
        CaseEntity caseEntity = mockCase("CASE-001", "CONTROL");
        when(caseMapper.selectById("CASE-001")).thenReturn(caseEntity);

        SubjectEntity sub = mockSubject("SUB-001", "张三", "NATURAL_PERSON", "HIGH");
        when(subjectMapper.findByCaseId("T-DEMO-001", "CASE-001")).thenReturn(List.of(sub));

        AssetClueEntity clue = mockClue("CLUE-001", "银行账户", "BANK_ACCOUNT", "SUB-001");
        when(assetClueMapper.selectList(any())).thenReturn(List.of(clue));

        CaseEventEntity event = mockEvent("EVT-001", "新增线索", "EVT_CLUE_ADDED", "SUB-001");
        when(caseEventMapper.selectList(any())).thenReturn(List.of(event));

        SubjectRelationEntity rel = mockRelation("REL-001", "SUB-001", "SUB-002", "LEGAL_REPRESENTATIVE");
        when(subjectRelationMapper.selectList(any())).thenReturn(List.of(rel));

        GraphDTO result = graphService.getGraph("CASE-001", "penetration", 1, null);

        assertNotNull(result);
        assertNotNull(result.meta());
        assertEquals("CASE-001", result.meta().caseId());

        // Should have at least 3 nodes: 1 subject + 1 clue + 1 event
        assertTrue(result.nodes().size() >= 3, "Should have SUBJECT + CLUE + EVENT nodes");

        // Check node types present
        long subjectNodes = result.nodes().stream().filter(n -> "SUBJECT".equals(n.type())).count();
        long clueNodes = result.nodes().stream().filter(n -> "CLUE".equals(n.type())).count();
        long eventNodes = result.nodes().stream().filter(n -> "EVENT".equals(n.type())).count();
        assertTrue(subjectNodes >= 1);
        assertTrue(clueNodes >= 1);
        assertTrue(eventNodes >= 1);

        // Edges should exist
        assertFalse(result.edges().isEmpty());

        // Verify audit was called
        verify(auditEventMapper, atLeastOnce()).insert(any(AuditEventEntity.class));
    }

    @Test
    @DisplayName("getGraph: case not found returns 404")
    void getGraph_caseNotFound_throws404() {
        when(caseMapper.selectById("NONEXISTENT")).thenReturn(null);

        ResourceNotFoundException ex = assertThrows(ResourceNotFoundException.class,
            () -> graphService.getGraph("NONEXISTENT", "penetration", 1, null));
        assertTrue(ex.getMessage().contains("NONEXISTENT"));
    }

    @Test
    @DisplayName("getGraph: sensitive subject nodes are marked")
    void getGraph_sensitiveNodes_marked() {
        CaseEntity c = mockCase("CASE-001", "CONTROL");
        when(caseMapper.selectById("CASE-001")).thenReturn(c);

        SubjectEntity highRisk = mockSubject("SUB-HIGH", "高风险人", "NATURAL_PERSON", "HIGH");
        SubjectEntity lowRisk = mockSubject("SUB-LOW", "低风险人", "NATURAL_PERSON", "LOW");
        when(subjectMapper.findByCaseId(any(), any())).thenReturn(List.of(highRisk, lowRisk));
        when(assetClueMapper.selectList(any())).thenReturn(List.of());
        when(caseEventMapper.selectList(any())).thenReturn(List.of());
        when(subjectRelationMapper.selectList(any())).thenReturn(List.of());

        GraphDTO result = graphService.getGraph("CASE-001", "penetration", 1, null);

        NodeDTO sensitiveNode = result.nodes().stream()
            .filter(n -> "SUB-HIGH".equals(n.id())).findFirst().orElseThrow();
        assertTrue(sensitiveNode.sensitive(), "HIGH risk node should be marked sensitive");

        NodeDTO normalNode = result.nodes().stream()
            .filter(n -> "SUB-LOW".equals(n.id())).findFirst().orElseThrow();
        assertFalse(normalNode.sensitive(), "LOW risk node should NOT be marked sensitive");
    }

    // ---------- expandGraph ----------

    @Test
    @DisplayName("expandGraph: returns delta nodes and edges for a given nodeId")
    void expandGraph_returnsDelta() {
        CaseEntity c = mockCase("CASE-001", "CONTROL");
        when(caseMapper.selectById("CASE-001")).thenReturn(c);

        SubjectRelationEntity rel = mockRelation("REL-001", "SUB-001", "SUB-002", "SHAREHOLDER");
        when(subjectRelationMapper.selectList(any())).thenReturn(List.of(rel));

        SubjectEntity connected = mockSubject("SUB-002", "公司B", "ENTERPRISE", "MEDIUM");
        when(subjectMapper.selectBatchIds(any())).thenReturn(List.of(connected));
        when(assetClueMapper.selectList(any())).thenReturn(List.of());
        when(caseEventMapper.selectList(any())).thenReturn(List.of());

        GraphExpandRequest req = new GraphExpandRequest("SUB-001", 1, null);
        GraphDeltaDTO delta = graphService.expandGraph("CASE-001", req);

        assertFalse(delta.deltaNodes().isEmpty());
        assertFalse(delta.deltaEdges().isEmpty());
        assertEquals("SUB-002", delta.deltaNodes().get(0).id());
    }

    @Test
    @DisplayName("expandGraph: respects filters.includeTypes")
    void expandGraph_filtersApplied() {
        CaseEntity c = mockCase("CASE-001", "CONTROL");
        when(caseMapper.selectById("CASE-001")).thenReturn(c);

        // Only SUBJECT filter is applied, so only subject relation mapper is invoked
        when(subjectRelationMapper.selectList(any())).thenReturn(List.of());

        // Only include SUBJECT (no CLUE, no EVENT — those mappers won't be called)
        Map<String, Object> filters = Map.of("includeTypes", List.of("SUBJECT"));
        GraphExpandRequest req = new GraphExpandRequest("SUB-001", 1, filters);
        GraphDeltaDTO delta = graphService.expandGraph("CASE-001", req);

        // With no relations, should have empty delta
        assertTrue(delta.deltaNodes().isEmpty());
        assertTrue(delta.deltaEdges().isEmpty());
    }

    // ---------- getNodeDetail ----------

    @Test
    @DisplayName("getNodeDetail: returns subject node detail with timeline")
    void getNodeDetail_subject() {
        CaseEntity c = mockCase("CASE-001", "CONTROL");
        when(caseMapper.selectById("CASE-001")).thenReturn(c);

        SubjectEntity sub = mockSubject("SUB-001", "张三", "NATURAL_PERSON", "LOW");
        when(subjectMapper.selectById("SUB-001")).thenReturn(sub);

        CaseEventEntity evt = mockEvent("EVT-001", "线索新增", "EVT_CLUE_ADDED", "SUB-001");
        when(caseEventMapper.selectList(any())).thenReturn(List.of(evt));

        NodeDetailDTO detail = graphService.getNodeDetail("CASE-001", "SUB-001");

        assertNotNull(detail);
        assertEquals("SUB-001", detail.node().id());
        assertEquals("SUBJECT", detail.node().type());
        assertFalse(detail.timeline().isEmpty());
        assertTrue(detail.actions().contains("expand"));
    }

    @Test
    @DisplayName("getNodeDetail: sensitive subject requires view_sensitive permission")
    void getNodeDetail_sensitiveSubject_requiresPermission() {
        // Set context to a non-elevated user with no roles
        TenantContextHolder.set(new TenantContext("T-DEMO-001", "U-9999", "STAFF", "req-test"));
        // Override mapper stub: U-9999 has no roles → permission denied
        when(userRoleMapper.selectList(any())).thenReturn(List.of());

        CaseEntity c = mockCase("CASE-001", "CONTROL");
        when(caseMapper.selectById("CASE-001")).thenReturn(c);

        SubjectEntity highRisk = mockSubject("SUB-HIGH", "高风险", "NATURAL_PERSON", "HIGH");
        when(subjectMapper.selectById("SUB-HIGH")).thenReturn(highRisk);

        // U-9999 doesn't have case.graph.view_sensitive
        assertThrows(PermissionDeniedException.class,
            () -> graphService.getNodeDetail("CASE-001", "SUB-HIGH"));
    }

    @Test
    @DisplayName("getNodeDetail: node not found returns 404")
    void getNodeDetail_notFound() {
        CaseEntity c = mockCase("CASE-001", "CONTROL");
        when(caseMapper.selectById("CASE-001")).thenReturn(c);
        when(subjectMapper.selectById("NONE")).thenReturn(null);
        when(assetClueMapper.selectById("NONE")).thenReturn(null);
        when(caseEventMapper.selectById("NONE")).thenReturn(null);

        assertThrows(ResourceNotFoundException.class,
            () -> graphService.getNodeDetail("CASE-001", "NONE"));
    }

    // ---------- Permission ----------

    @Test
    @DisplayName("Permission: case_operator has graph.view and graph.expand")
    void permission_operatorAllowed() {
        // Already set up in setUp() — U-1001 with mocked role granting all permissions
        assertTrue(realPermissionService.hasPermission("U-1001", "graph.view"));
        assertTrue(realPermissionService.hasPermission("U-1001", "graph.expand"));
    }

    @Test
    @DisplayName("Permission: user without roles is denied")
    void permission_noRolesDenied() {
        // Mock: user with no roles
        when(userRoleMapper.selectList(any())).thenReturn(List.of());
        PermissionService ps = new PermissionService(userRoleMapper, rolePermissionMapper,
                org.mockito.Mockito.mock(org.springframework.jdbc.core.JdbcTemplate.class));
        assertFalse(ps.hasPermission("U-9999", "graph.view"));
    }

    // ---------- Cross-tenant ----------

    @Test
    @DisplayName("Cross-tenant: accessing case that doesn't exist in current tenant returns 404")
    void crossTenant_returns404() {
        // Tenant context is T-DEMO-001 but case belongs to another tenant
        // RLS would hide it, so selectById returns null
        when(caseMapper.selectById("CASE-OTHER")).thenReturn(null);

        assertThrows(ResourceNotFoundException.class,
            () -> graphService.getGraph("CASE-OTHER", "penetration", 1, null));
    }

    // ---------- helpers ----------

    private CaseEntity mockCase(String id, String stage) {
        CaseEntity c = new CaseEntity();
        c.setId(id);
        c.setTenantId("T-DEMO-001");
        c.setStageCode(stage);
        c.setCaseNo("(2026)测试123号");
        c.setCaseTitle("测试案件");
        c.setCaseType("CIVIL_EXECUTION");
        return c;
    }

    private SubjectEntity mockSubject(String id, String name, String kind, String riskLevel) {
        SubjectEntity s = new SubjectEntity();
        s.setId(id);
        s.setTenantId("T-DEMO-001");
        s.setName(name);
        s.setSubjectKind(kind);
        s.setRiskLevel(riskLevel);
        s.setStatus("ACTIVE");
        s.setSourceType("MANUAL");
        return s;
    }

    private AssetClueEntity mockClue(String id, String title, String type, String linkedSubjectId) {
        AssetClueEntity c = new AssetClueEntity();
        c.setId(id);
        c.setTenantId("T-DEMO-001");
        c.setCaseId("CASE-001");
        c.setTitle(title);
        c.setClueType(type);
        c.setLinkedSubjectId(linkedSubjectId);
        c.setVerificationStatus("PENDING");
        c.setEvidenceLevel("E2");
        c.setScoreCode("B");
        c.setSourceType("MANUAL");
        return c;
    }

    private CaseEventEntity mockEvent(String id, String title, String code, String subjectId) {
        CaseEventEntity e = new CaseEventEntity();
        e.setId(id);
        e.setTenantId("T-DEMO-001");
        e.setCaseId("CASE-001");
        e.setTitle(title);
        e.setEventCode(code);
        e.setRelatedSubjectId(subjectId);
        e.setStatus("DONE");
        e.setHappenedAt(OffsetDateTime.now());
        return e;
    }

    private SubjectRelationEntity mockRelation(String id, String source, String target, String type) {
        SubjectRelationEntity r = new SubjectRelationEntity();
        r.setId(id);
        r.setTenantId("T-DEMO-001");
        r.setCaseId("CASE-001");
        r.setSourceSubjectId(source);
        r.setTargetSubjectId(target);
        r.setRelationType(type);
        r.setStrengthCode("E1");
        r.setScoreCode("A");
        r.setSourceType("REGISTRY");
        return r;
    }
}
