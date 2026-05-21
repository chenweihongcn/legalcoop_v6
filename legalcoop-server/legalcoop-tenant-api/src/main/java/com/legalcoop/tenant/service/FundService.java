package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.legalcoop.common.dto.funds.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.CaseEntity;
import com.legalcoop.persistence.entity.FundAllocationEntity;
import com.legalcoop.persistence.entity.FundTransactionEntity;
import com.legalcoop.persistence.mapper.CaseMapper;
import com.legalcoop.persistence.mapper.FundAllocationMapper;
import com.legalcoop.persistence.mapper.FundTransactionMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.*;

@Service
public class FundService {

    private static final Set<String> VALID_TXN_TYPES = Set.of("RECEIPT", "RETURN", "EXPENSE");
    private static final Set<String> VALID_TXN_STATUSES = Set.of("PENDING", "CONFIRMED", "VOIDED");
    private static final Set<String> VALID_ALLOC_TYPES = Set.of("CLIENT_RETURN", "LAW_FEE", "ENFORCEMENT_FEE", "OTHER");

    private final FundTransactionMapper txnMapper;
    private final FundAllocationMapper allocMapper;
    private final CaseMapper caseMapper;
    private final AuditService auditService;

    public FundService(FundTransactionMapper txnMapper, FundAllocationMapper allocMapper,
                       CaseMapper caseMapper, AuditService auditService) {
        this.txnMapper = txnMapper;
        this.allocMapper = allocMapper;
        this.caseMapper = caseMapper;
        this.auditService = auditService;
    }

    private CaseEntity requireCase(String caseId) {
        String tenantId = TenantContextHolder.getTenantId();
        CaseEntity c = caseMapper.selectById(caseId);
        if (c == null || !c.getTenantId().equals(tenantId))
            throw new ResourceNotFoundException("Case not found: " + caseId);
        return c;
    }

    // ── Summary ─────────────────────────────────────────────────
    @Transactional(readOnly = true)
    public FundSummaryDTO getSummary(String caseId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();

        List<FundTransactionEntity> txns = txnMapper.selectList(
            new LambdaQueryWrapper<FundTransactionEntity>()
                .eq(FundTransactionEntity::getTenantId, tenantId)
                .eq(FundTransactionEntity::getCaseId, caseId));

        List<FundAllocationEntity> allocs = allocMapper.selectList(
            new LambdaQueryWrapper<FundAllocationEntity>()
                .eq(FundAllocationEntity::getTenantId, tenantId)
                .eq(FundAllocationEntity::getCaseId, caseId));

        BigDecimal totalReceived = BigDecimal.ZERO;
        BigDecimal totalPending = BigDecimal.ZERO;
        BigDecimal totalReturned = BigDecimal.ZERO;
        OffsetDateTime lastTxnAt = null;

        for (FundTransactionEntity t : txns) {
            if ("RECEIPT".equals(t.getType())) {
                if ("CONFIRMED".equals(t.getStatus())) totalReceived = totalReceived.add(t.getAmount());
                else if ("PENDING".equals(t.getStatus())) totalPending = totalPending.add(t.getAmount());
            } else if ("RETURN".equals(t.getType()) && "CONFIRMED".equals(t.getStatus())) {
                totalReturned = totalReturned.add(t.getAmount());
            }
            if (lastTxnAt == null || (t.getOccurredAt() != null && t.getOccurredAt().isAfter(lastTxnAt)))
                lastTxnAt = t.getOccurredAt();
        }

        BigDecimal totalAllocated = BigDecimal.ZERO;
        OffsetDateTime lastAllocAt = null;
        for (FundAllocationEntity a : allocs) {
            totalAllocated = totalAllocated.add(a.getAmount());
            if (lastAllocAt == null || (a.getCreatedAt() != null && a.getCreatedAt().isAfter(lastAllocAt)))
                lastAllocAt = a.getCreatedAt();
        }

        auditService.log("FUND_SUMMARY_VIEW", "CASE", caseId, "SUCCESS", null);

        return new FundSummaryDTO(caseId, totalReceived, totalAllocated, totalPending,
            totalReturned, "CNY", lastTxnAt, lastAllocAt);
    }

    // ── Transactions ────────────────────────────────────────────
    @Transactional(readOnly = true)
    public List<FundTransactionDTO> listTransactions(String caseId, String type, String status,
                                                      OffsetDateTime from, OffsetDateTime to) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        LambdaQueryWrapper<FundTransactionEntity> w = new LambdaQueryWrapper<FundTransactionEntity>()
            .eq(FundTransactionEntity::getTenantId, tenantId)
            .eq(FundTransactionEntity::getCaseId, caseId)
            .orderByDesc(FundTransactionEntity::getOccurredAt);
        if (type != null && !type.isBlank()) w.eq(FundTransactionEntity::getType, type);
        if (status != null && !status.isBlank()) w.eq(FundTransactionEntity::getStatus, status);
        if (from != null) w.ge(FundTransactionEntity::getOccurredAt, from);
        if (to != null) w.le(FundTransactionEntity::getOccurredAt, to);

        auditService.log("FUND_TRANSACTION_VIEW", "CASE", caseId, "SUCCESS", null);
        return txnMapper.selectList(w).stream().map(this::toTxnDTO).toList();
    }

    @Transactional
    public FundTransactionDTO createTransaction(String caseId, FundTransactionCreateRequest req) {
        requireCase(caseId);
        if (!VALID_TXN_TYPES.contains(req.type()))
            throw new IllegalStateException("Invalid type: " + req.type());
        String st = req.status() != null ? req.status() : "PENDING";
        if (!VALID_TXN_STATUSES.contains(st))
            throw new IllegalStateException("Invalid status: " + st);
        if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0)
            throw new IllegalStateException("Amount must be positive");

        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        String txnId = "TXN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        FundTransactionEntity e = new FundTransactionEntity();
        e.setId(txnId); e.setTenantId(tenantId); e.setCaseId(caseId);
        e.setType(req.type()); e.setStatus(st); e.setAmount(req.amount());
        e.setCurrency(req.currency() != null ? req.currency() : "CNY");
        e.setPayerName(req.payerName()); e.setReferenceNo(req.referenceNo());
        e.setOccurredAt(req.occurredAt() != null ? req.occurredAt() : OffsetDateTime.now());
        e.setNote(req.note()); e.setCreatedBy(userId);
        e.setCreatedAt(OffsetDateTime.now()); e.setUpdatedAt(OffsetDateTime.now());
        txnMapper.insert(e);

        auditService.log("FUND_TRANSACTION_CREATE", "FUND_TXN", txnId, "SUCCESS",
            String.format("{\"type\":\"%s\",\"amount\":%s,\"caseId\":\"%s\"}", req.type(), req.amount(), caseId));
        return toTxnDTO(e);
    }

    // ── Allocations ─────────────────────────────────────────────
    @Transactional(readOnly = true)
    public List<FundAllocationDTO> listAllocations(String caseId) {
        requireCase(caseId);
        String tenantId = TenantContextHolder.getTenantId();
        auditService.log("FUND_ALLOCATION_VIEW", "CASE", caseId, "SUCCESS", null);
        return allocMapper.selectList(
            new LambdaQueryWrapper<FundAllocationEntity>()
                .eq(FundAllocationEntity::getTenantId, tenantId)
                .eq(FundAllocationEntity::getCaseId, caseId)
                .orderByDesc(FundAllocationEntity::getCreatedAt)
        ).stream().map(this::toAllocDTO).toList();
    }

    /**
     * Create allocation with balance validation:
     * 1. Source transaction must be same case, same tenant, type=RECEIPT, status=CONFIRMED
     * 2. Sum of existing allocations + new amount must not exceed transaction amount
     */
    @Transactional
    public FundAllocationDTO createAllocation(String caseId, FundAllocationCreateRequest req) {
        requireCase(caseId);
        if (!VALID_ALLOC_TYPES.contains(req.allocationType()))
            throw new IllegalStateException("Invalid allocationType: " + req.allocationType());
        if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0)
            throw new IllegalStateException("Amount must be positive");

        String tenantId = TenantContextHolder.getTenantId();

        // Validate source transaction
        FundTransactionEntity src = txnMapper.selectById(req.sourceTransactionId());
        if (src == null || !src.getTenantId().equals(tenantId) || !src.getCaseId().equals(caseId))
            throw new ResourceNotFoundException("Source transaction not found: " + req.sourceTransactionId());
        if (!"RECEIPT".equals(src.getType()))
            throw new IllegalStateException("Can only allocate from RECEIPT transactions");
        if (!"CONFIRMED".equals(src.getStatus()))
            throw new IllegalStateException("Source transaction must be CONFIRMED");

        // Check available balance
        BigDecimal alreadyAllocated = allocMapper.selectList(
            new LambdaQueryWrapper<FundAllocationEntity>()
                .eq(FundAllocationEntity::getTenantId, tenantId)
                .eq(FundAllocationEntity::getSourceTransactionId, req.sourceTransactionId())
        ).stream().map(FundAllocationEntity::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal available = src.getAmount().subtract(alreadyAllocated);
        if (req.amount().compareTo(available) > 0)
            throw new IllegalStateException(
                String.format("Insufficient balance: available=%.2f, requested=%.2f", available, req.amount()));

        String userId = TenantContextHolder.getUserId();
        String allocId = "ALLOC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        FundAllocationEntity e = new FundAllocationEntity();
        e.setId(allocId); e.setTenantId(tenantId); e.setCaseId(caseId);
        e.setSourceTransactionId(req.sourceTransactionId()); e.setAllocationType(req.allocationType());
        e.setAmount(req.amount()); e.setCurrency(req.currency() != null ? req.currency() : "CNY");
        e.setReceiverType(req.receiverType()); e.setReceiverName(req.receiverName());
        e.setNote(req.note()); e.setCreatedBy(userId); e.setCreatedAt(OffsetDateTime.now());
        allocMapper.insert(e);

        auditService.log("FUND_ALLOCATION_CREATE", "FUND_ALLOC", allocId, "SUCCESS",
            String.format("{\"source\":\"%s\",\"type\":\"%s\",\"amount\":%s}", req.sourceTransactionId(), req.allocationType(), req.amount()));
        return toAllocDTO(e);
    }

    private FundTransactionDTO toTxnDTO(FundTransactionEntity e) {
        return new FundTransactionDTO(e.getId(), e.getCaseId(), e.getType(), e.getStatus(),
            e.getAmount(), e.getCurrency(), e.getPayerName(), e.getReferenceNo(),
            e.getOccurredAt(), e.getNote(), e.getCreatedBy(), e.getCreatedAt());
    }
    private FundAllocationDTO toAllocDTO(FundAllocationEntity e) {
        return new FundAllocationDTO(e.getId(), e.getCaseId(), e.getSourceTransactionId(),
            e.getAllocationType(), e.getAmount(), e.getCurrency(), e.getReceiverType(),
            e.getReceiverName(), e.getNote(), e.getCreatedBy(), e.getCreatedAt());
    }
}
