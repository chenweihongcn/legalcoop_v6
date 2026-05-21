package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

@TableName(value = "case_delay_payment_allocations", schema = "tenant_app")
public class CaseRecoveryAllocationEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("case_id") private String caseId;
    @TableField("payment_event_id") private String paymentEventId;
    @TableField("debt_id") private String debtId;
    @TableField("allocated_principal") private BigDecimal allocatedPrincipal;
    @TableField("allocated_general_interest") private BigDecimal allocatedGeneralInterest;
    @TableField("allocated_doubled_interest") private BigDecimal allocatedDoubledInterest;
    @TableField("allocated_fee") private BigDecimal allocatedFee;
    @TableField("allocated_other") private BigDecimal allocatedOther;
    @TableField("note") private String note;
    @TableField("created_by") private String createdBy;
    @TableField("created_at") private OffsetDateTime createdAt;

    public String getId() { return id; } public void setId(String v) { this.id = v; }
    public String getTenantId() { return tenantId; } public void setTenantId(String v) { this.tenantId = v; }
    public String getCaseId() { return caseId; } public void setCaseId(String v) { this.caseId = v; }
    public String getPaymentEventId() { return paymentEventId; } public void setPaymentEventId(String v) { this.paymentEventId = v; }
    public String getDebtId() { return debtId; } public void setDebtId(String v) { this.debtId = v; }
    public BigDecimal getAllocatedPrincipal() { return allocatedPrincipal; } public void setAllocatedPrincipal(BigDecimal v) { this.allocatedPrincipal = v; }
    public BigDecimal getAllocatedGeneralInterest() { return allocatedGeneralInterest; } public void setAllocatedGeneralInterest(BigDecimal v) { this.allocatedGeneralInterest = v; }
    public BigDecimal getAllocatedDoubledInterest() { return allocatedDoubledInterest; } public void setAllocatedDoubledInterest(BigDecimal v) { this.allocatedDoubledInterest = v; }
    public BigDecimal getAllocatedFee() { return allocatedFee; } public void setAllocatedFee(BigDecimal v) { this.allocatedFee = v; }
    public BigDecimal getAllocatedOther() { return allocatedOther; } public void setAllocatedOther(BigDecimal v) { this.allocatedOther = v; }
    public String getNote() { return note; } public void setNote(String v) { this.note = v; }
    public String getCreatedBy() { return createdBy; } public void setCreatedBy(String v) { this.createdBy = v; }
    public OffsetDateTime getCreatedAt() { return createdAt; } public void setCreatedAt(OffsetDateTime v) { this.createdAt = v; }
}
