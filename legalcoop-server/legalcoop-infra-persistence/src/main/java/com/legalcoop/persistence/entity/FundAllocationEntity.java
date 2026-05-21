package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

@TableName(value = "case_fund_allocations", schema = "tenant_app")
public class FundAllocationEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("case_id") private String caseId;
    @TableField("source_transaction_id") private String sourceTransactionId;
    @TableField("allocation_type") private String allocationType;
    @TableField("amount") private BigDecimal amount;
    @TableField("currency") private String currency;
    @TableField("receiver_type") private String receiverType;
    @TableField("receiver_name") private String receiverName;
    @TableField("note") private String note;
    @TableField("created_by") private String createdBy;
    @TableField("created_at") private OffsetDateTime createdAt;

    public String getId() { return id; } public void setId(String v) { this.id = v; }
    public String getTenantId() { return tenantId; } public void setTenantId(String v) { this.tenantId = v; }
    public String getCaseId() { return caseId; } public void setCaseId(String v) { this.caseId = v; }
    public String getSourceTransactionId() { return sourceTransactionId; } public void setSourceTransactionId(String v) { this.sourceTransactionId = v; }
    public String getAllocationType() { return allocationType; } public void setAllocationType(String v) { this.allocationType = v; }
    public BigDecimal getAmount() { return amount; } public void setAmount(BigDecimal v) { this.amount = v; }
    public String getCurrency() { return currency; } public void setCurrency(String v) { this.currency = v; }
    public String getReceiverType() { return receiverType; } public void setReceiverType(String v) { this.receiverType = v; }
    public String getReceiverName() { return receiverName; } public void setReceiverName(String v) { this.receiverName = v; }
    public String getNote() { return note; } public void setNote(String v) { this.note = v; }
    public String getCreatedBy() { return createdBy; } public void setCreatedBy(String v) { this.createdBy = v; }
    public OffsetDateTime getCreatedAt() { return createdAt; } public void setCreatedAt(OffsetDateTime v) { this.createdAt = v; }
}
