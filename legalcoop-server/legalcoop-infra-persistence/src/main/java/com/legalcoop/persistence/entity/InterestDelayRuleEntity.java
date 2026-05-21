package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

@TableName(value = "case_delay_interest_rules", schema = "tenant_app")
public class InterestDelayRuleEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("case_id") private String caseId;
    @TableField("rule_version") private String ruleVersion;
    @TableField("daily_rate") private BigDecimal dailyRate;
    @TableField("payment_allocation_mode") private String paymentAllocationMode;
    @TableField("calc_rounding_mode") private String calcRoundingMode;
    @TableField("lock_after_confirm") private Boolean lockAfterConfirm;
    @TableField("enabled") private Boolean enabled;
    @TableField("extra_json") private String extraJson;
    @TableField("created_by") private String createdBy;
    @TableField("updated_by") private String updatedBy;
    @TableField("created_at") private OffsetDateTime createdAt;
    @TableField("updated_at") private OffsetDateTime updatedAt;

    public String getId() { return id; } public void setId(String v) { this.id = v; }
    public String getTenantId() { return tenantId; } public void setTenantId(String v) { this.tenantId = v; }
    public String getCaseId() { return caseId; } public void setCaseId(String v) { this.caseId = v; }
    public String getRuleVersion() { return ruleVersion; } public void setRuleVersion(String v) { this.ruleVersion = v; }
    public BigDecimal getDailyRate() { return dailyRate; } public void setDailyRate(BigDecimal v) { this.dailyRate = v; }
    public String getPaymentAllocationMode() { return paymentAllocationMode; } public void setPaymentAllocationMode(String v) { this.paymentAllocationMode = v; }
    public String getCalcRoundingMode() { return calcRoundingMode; } public void setCalcRoundingMode(String v) { this.calcRoundingMode = v; }
    public Boolean getLockAfterConfirm() { return lockAfterConfirm; } public void setLockAfterConfirm(Boolean v) { this.lockAfterConfirm = v; }
    public Boolean getEnabled() { return enabled; } public void setEnabled(Boolean v) { this.enabled = v; }
    public String getExtraJson() { return extraJson; } public void setExtraJson(String v) { this.extraJson = v; }
    public String getCreatedBy() { return createdBy; } public void setCreatedBy(String v) { this.createdBy = v; }
    public String getUpdatedBy() { return updatedBy; } public void setUpdatedBy(String v) { this.updatedBy = v; }
    public OffsetDateTime getCreatedAt() { return createdAt; } public void setCreatedAt(OffsetDateTime v) { this.createdAt = v; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; } public void setUpdatedAt(OffsetDateTime v) { this.updatedAt = v; }
}
