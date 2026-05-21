package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

@TableName(value = "case_fund_transactions", schema = "tenant_app")
public class FundTransactionEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("case_id") private String caseId;
    @TableField("type") private String type;
    @TableField("status") private String status;
    @TableField("amount") private BigDecimal amount;
    @TableField("currency") private String currency;
    @TableField("payer_name") private String payerName;
    @TableField("reference_no") private String referenceNo;
    @TableField("occurred_at") private OffsetDateTime occurredAt;
    @TableField("note") private String note;
    @TableField("created_by") private String createdBy;
    @TableField("created_at") private OffsetDateTime createdAt;
    @TableField("updated_at") private OffsetDateTime updatedAt;

    public String getId() { return id; } public void setId(String v) { this.id = v; }
    public String getTenantId() { return tenantId; } public void setTenantId(String v) { this.tenantId = v; }
    public String getCaseId() { return caseId; } public void setCaseId(String v) { this.caseId = v; }
    public String getType() { return type; } public void setType(String v) { this.type = v; }
    public String getStatus() { return status; } public void setStatus(String v) { this.status = v; }
    public BigDecimal getAmount() { return amount; } public void setAmount(BigDecimal v) { this.amount = v; }
    public String getCurrency() { return currency; } public void setCurrency(String v) { this.currency = v; }
    public String getPayerName() { return payerName; } public void setPayerName(String v) { this.payerName = v; }
    public String getReferenceNo() { return referenceNo; } public void setReferenceNo(String v) { this.referenceNo = v; }
    public OffsetDateTime getOccurredAt() { return occurredAt; } public void setOccurredAt(OffsetDateTime v) { this.occurredAt = v; }
    public String getNote() { return note; } public void setNote(String v) { this.note = v; }
    public String getCreatedBy() { return createdBy; } public void setCreatedBy(String v) { this.createdBy = v; }
    public OffsetDateTime getCreatedAt() { return createdAt; } public void setCreatedAt(OffsetDateTime v) { this.createdAt = v; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; } public void setUpdatedAt(OffsetDateTime v) { this.updatedAt = v; }
}
