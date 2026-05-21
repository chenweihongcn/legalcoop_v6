package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.legalcoop.common.dto.archive.RetrospectiveDTO;
import com.legalcoop.common.dto.archive.RetrospectiveRequest;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.CaseEntity;
import com.legalcoop.persistence.entity.RetrospectiveEntity;
import com.legalcoop.persistence.mapper.CaseMapper;
import com.legalcoop.persistence.mapper.RetrospectiveMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.UUID;

@Service
public class RetrospectiveService {

    private final RetrospectiveMapper retroMapper;
    private final CaseMapper caseMapper;
    private final AuditService auditService;

    public RetrospectiveService(RetrospectiveMapper retroMapper, CaseMapper caseMapper, AuditService auditService) {
        this.retroMapper = retroMapper;
        this.caseMapper = caseMapper;
        this.auditService = auditService;
    }

    private void requireCase(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        CaseEntity c = caseMapper.selectById(caseId);
        if (c == null || !c.getTenantId().equals(tenantId))
            throw new ResourceNotFoundException("Case not found: " + caseId);
    }

    @Transactional(readOnly = true)
    public RetrospectiveDTO getRetrospective(String caseId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        RetrospectiveEntity e = retroMapper.selectOne(
            new LambdaQueryWrapper<RetrospectiveEntity>()
                .eq(RetrospectiveEntity::getTenantId, tenantId)
                .eq(RetrospectiveEntity::getCaseId, caseId));

        auditService.log("RETROSPECTIVE_VIEW", "CASE", caseId, "SUCCESS", null);

        if (e == null) return new RetrospectiveDTO(caseId, null, null, null, null, null);
        return toDTO(e);
    }

    @Transactional
    public RetrospectiveDTO saveRetrospective(String caseId, RetrospectiveRequest req) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        RetrospectiveEntity existing = retroMapper.selectOne(
            new LambdaQueryWrapper<RetrospectiveEntity>()
                .eq(RetrospectiveEntity::getTenantId, tenantId)
                .eq(RetrospectiveEntity::getCaseId, caseId));

        if (existing != null) {
            existing.setOutcome(req.outcome());
            existing.setLessonsLearned(req.lessonsLearned());
            existing.setNextActions(req.nextActions());
            existing.setUpdatedBy(userId);
            existing.setUpdatedAt(OffsetDateTime.now());
            retroMapper.updateById(existing);
            auditService.log("RETROSPECTIVE_UPDATE", "RETROSPECTIVE", existing.getId(), "SUCCESS", null);
            return toDTO(existing);
        } else {
            String id = "RETRO-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
            RetrospectiveEntity e = new RetrospectiveEntity();
            e.setId(id); e.setTenantId(tenantId); e.setCaseId(caseId);
            e.setOutcome(req.outcome()); e.setLessonsLearned(req.lessonsLearned());
            e.setNextActions(req.nextActions()); e.setUpdatedBy(userId);
            e.setCreatedAt(OffsetDateTime.now()); e.setUpdatedAt(OffsetDateTime.now());
            retroMapper.insert(e);
            auditService.log("RETROSPECTIVE_UPDATE", "RETROSPECTIVE", id, "SUCCESS", null);
            return toDTO(e);
        }
    }

    private RetrospectiveDTO toDTO(RetrospectiveEntity e) {
        return new RetrospectiveDTO(e.getCaseId(), e.getOutcome(), e.getLessonsLearned(),
            e.getNextActions(), e.getUpdatedBy(), e.getUpdatedAt());
    }
}
