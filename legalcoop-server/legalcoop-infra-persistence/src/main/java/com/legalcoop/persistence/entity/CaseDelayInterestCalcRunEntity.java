package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@TableName(value = "case_delay_calc_runs", schema = "tenant_app")
public class CaseDelayInterestCalcRunEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("case_id") private String caseId;
    @TableField("rule_id") private String ruleId;
    @TableField("as_of_date") private LocalDate asOfDate;
    @TableField("is_trial") private Boolean isTrial;
    @TableField("status") private String status;
    @TableField("principal_total") private BigDecimal principalTotal;
    @TableField("general_interest_total") private BigDecimal generalInterestTotal;
    @TableField("doubled_interest_total") private BigDecimal doubledInterestTotal;
    @TableField("total_payable") private BigDecimal totalPayable;
    @TableField("total_paid") private BigDecimal totalPaid;
    @TableField("outstanding_total") private BigDecimal outstandingTotal;
    @TableField("line_count") private Integer lineCount;
    @TableField("explanation_text") private String explanationText;
    @TableField("snapshot_json") private String snapshotJson;
    @TableField("locked_by") private String lockedBy;
    @TableField("locked_at") private OffsetDateTime lockedAt;
    @TableField("created_by") private String createdBy;
    @TableField("created_at") private OffsetDateTime createdAt;
    @TableField("updated_at") private OffsetDateTime updatedAt;

    public String getId() { return id; } public void setId(String v) { this.id = v; }
    public String getTenantId() { return tenantId; } public void setTenantId(String v) { this.tenantId = v; }
    public String getCaseId() { return caseId; } public void setCaseId(String v) { this.caseId = v; }
    public String getRuleId() { return ruleId; } public void setRuleId(String v) { this.ruleId = v; }
    public LocalDate getAsOfDate() { return asOfDate; } public void setAsOfDate(LocalDate v) { this.asOfDate = v; }
    public Boolean getIsTrial() { return isTrial; } public void setIsTrial(Boolean v) { this.isTrial = v; }
    public String getStatus() { return status; } public void setStatus(String v) { this.status = v; }
    public BigDecimal getPrincipalTotal() { return principalTotal; } public void setPrincipalTotal(BigDecimal v) { this.principalTotal = v; }
    public BigDecimal getGeneralInterestTotal() { return generalInterestTotal; } public void setGeneralInterestTotal(BigDecimal v) { this.generalInterestTotal = v; }
    public BigDecimal getDoubledInterestTotal() { return doubledInterestTotal; } public void setDoubledInterestTotal(BigDecimal v) { this.doubledInterestTotal = v; }
    public BigDecimal getTotalPayable() { return totalPayable; } public void setTotalPayable(BigDecimal v) { this.totalPayable = v; }
    public BigDecimal getTotalPaid() { return totalPaid; } public void setTotalPaid(BigDecimal v) { this.totalPaid = v; }
    public BigDecimal getOutstandingTotal() { return outstandingTotal; } public void setOutstandingTotal(BigDecimal v) { this.outstandingTotal = v; }
    public Integer getLineCount() { return lineCount; } public void setLineCount(Integer v) { this.lineCount = v; }
    public String getExplanationText() { return explanationText; } public void setExplanationText(String v) { this.explanationText = v; }
    public String getSnapshotJson() { return snapshotJson; } public void setSnapshotJson(String v) { this.snapshotJson = v; }
    public String getLockedBy() { return lockedBy; } public void setLockedBy(String v) { this.lockedBy = v; }
    public OffsetDateTime getLockedAt() { return lockedAt; } public void setLockedAt(OffsetDateTime v) { this.lockedAt = v; }
    public String getCreatedBy() { return createdBy; } public void setCreatedBy(String v) { this.createdBy = v; }
    public OffsetDateTime getCreatedAt() { return createdAt; } public void setCreatedAt(OffsetDateTime v) { this.createdAt = v; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; } public void setUpdatedAt(OffsetDateTime v) { this.updatedAt = v; }
}
