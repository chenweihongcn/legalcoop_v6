package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@TableName(value = "case_delay_debts", schema = "tenant_app")
public class CaseEnforcementDebtEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("case_id") private String caseId;
    @TableField("debt_code") private String debtCode;
    @TableField("debt_type") private String debtType;
    @TableField("debt_name") private String debtName;
    @TableField("principal_amount") private BigDecimal principalAmount;
    @TableField("fee_amount") private BigDecimal feeAmount;
    @TableField("penalty_amount") private BigDecimal penaltyAmount;
    @TableField("other_amount") private BigDecimal otherAmount;
    @TableField("general_interest_mode") private String generalInterestMode;
    @TableField("general_interest_amount") private BigDecimal generalInterestAmount;
    @TableField("general_interest_rate") private BigDecimal generalInterestRate;
    @TableField("title_effective_date") private LocalDate titleEffectiveDate;
    @TableField("due_date") private LocalDate dueDate;
    @TableField("start_calc_date") private LocalDate startCalcDate;
    @TableField("is_monetary_obligation") private Boolean isMonetaryObligation;
    @TableField("enabled") private Boolean enabled;
    @TableField("sort_order") private Integer sortOrder;
    @TableField("extra_json") private String extraJson;
    @TableField("created_by") private String createdBy;
    @TableField("updated_by") private String updatedBy;
    @TableField("created_at") private OffsetDateTime createdAt;
    @TableField("updated_at") private OffsetDateTime updatedAt;

    public String getId() { return id; } public void setId(String v) { this.id = v; }
    public String getTenantId() { return tenantId; } public void setTenantId(String v) { this.tenantId = v; }
    public String getCaseId() { return caseId; } public void setCaseId(String v) { this.caseId = v; }
    public String getDebtCode() { return debtCode; } public void setDebtCode(String v) { this.debtCode = v; }
    public String getDebtType() { return debtType; } public void setDebtType(String v) { this.debtType = v; }
    public String getDebtName() { return debtName; } public void setDebtName(String v) { this.debtName = v; }
    public BigDecimal getPrincipalAmount() { return principalAmount; } public void setPrincipalAmount(BigDecimal v) { this.principalAmount = v; }
    public BigDecimal getFeeAmount() { return feeAmount; } public void setFeeAmount(BigDecimal v) { this.feeAmount = v; }
    public BigDecimal getPenaltyAmount() { return penaltyAmount; } public void setPenaltyAmount(BigDecimal v) { this.penaltyAmount = v; }
    public BigDecimal getOtherAmount() { return otherAmount; } public void setOtherAmount(BigDecimal v) { this.otherAmount = v; }
    public String getGeneralInterestMode() { return generalInterestMode; } public void setGeneralInterestMode(String v) { this.generalInterestMode = v; }
    public BigDecimal getGeneralInterestAmount() { return generalInterestAmount; } public void setGeneralInterestAmount(BigDecimal v) { this.generalInterestAmount = v; }
    public BigDecimal getGeneralInterestRate() { return generalInterestRate; } public void setGeneralInterestRate(BigDecimal v) { this.generalInterestRate = v; }
    public LocalDate getTitleEffectiveDate() { return titleEffectiveDate; } public void setTitleEffectiveDate(LocalDate v) { this.titleEffectiveDate = v; }
    public LocalDate getDueDate() { return dueDate; } public void setDueDate(LocalDate v) { this.dueDate = v; }
    public LocalDate getStartCalcDate() { return startCalcDate; } public void setStartCalcDate(LocalDate v) { this.startCalcDate = v; }
    public Boolean getIsMonetaryObligation() { return isMonetaryObligation; } public void setIsMonetaryObligation(Boolean v) { this.isMonetaryObligation = v; }
    public Boolean getEnabled() { return enabled; } public void setEnabled(Boolean v) { this.enabled = v; }
    public Integer getSortOrder() { return sortOrder; } public void setSortOrder(Integer v) { this.sortOrder = v; }
    public String getExtraJson() { return extraJson; } public void setExtraJson(String v) { this.extraJson = v; }
    public String getCreatedBy() { return createdBy; } public void setCreatedBy(String v) { this.createdBy = v; }
    public String getUpdatedBy() { return updatedBy; } public void setUpdatedBy(String v) { this.updatedBy = v; }
    public OffsetDateTime getCreatedAt() { return createdAt; } public void setCreatedAt(OffsetDateTime v) { this.createdAt = v; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; } public void setUpdatedAt(OffsetDateTime v) { this.updatedAt = v; }
}
