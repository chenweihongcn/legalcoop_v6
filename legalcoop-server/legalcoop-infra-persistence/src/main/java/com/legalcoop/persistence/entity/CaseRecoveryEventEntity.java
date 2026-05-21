package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@TableName(value = "case_delay_payment_events", schema = "tenant_app")
public class CaseRecoveryEventEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("case_id") private String caseId;
    @TableField("event_date") private LocalDate eventDate;
    @TableField("source_type") private String sourceType;
    @TableField("amount") private BigDecimal amount;
    @TableField("reference_no") private String referenceNo;
    @TableField("note") private String note;
    @TableField("enabled") private Boolean enabled;
    @TableField("extra_json") private String extraJson;
    @TableField("created_by") private String createdBy;
    @TableField("updated_by") private String updatedBy;
    @TableField("created_at") private OffsetDateTime createdAt;
    @TableField("updated_at") private OffsetDateTime updatedAt;

    public String getId() { return id; } public void setId(String v) { this.id = v; }
    public String getTenantId() { return tenantId; } public void setTenantId(String v) { this.tenantId = v; }
    public String getCaseId() { return caseId; } public void setCaseId(String v) { this.caseId = v; }
    public LocalDate getEventDate() { return eventDate; } public void setEventDate(LocalDate v) { this.eventDate = v; }
    public String getSourceType() { return sourceType; } public void setSourceType(String v) { this.sourceType = v; }
    public BigDecimal getAmount() { return amount; } public void setAmount(BigDecimal v) { this.amount = v; }
    public String getReferenceNo() { return referenceNo; } public void setReferenceNo(String v) { this.referenceNo = v; }
    public String getNote() { return note; } public void setNote(String v) { this.note = v; }
    public Boolean getEnabled() { return enabled; } public void setEnabled(Boolean v) { this.enabled = v; }
    public String getExtraJson() { return extraJson; } public void setExtraJson(String v) { this.extraJson = v; }
    public String getCreatedBy() { return createdBy; } public void setCreatedBy(String v) { this.createdBy = v; }
    public String getUpdatedBy() { return updatedBy; } public void setUpdatedBy(String v) { this.updatedBy = v; }
    public OffsetDateTime getCreatedAt() { return createdAt; } public void setCreatedAt(OffsetDateTime v) { this.createdAt = v; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; } public void setUpdatedAt(OffsetDateTime v) { this.updatedAt = v; }
}
