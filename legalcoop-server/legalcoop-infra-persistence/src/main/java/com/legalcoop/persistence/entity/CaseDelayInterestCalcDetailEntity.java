package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

@TableName(value = "case_delay_calc_lines", schema = "tenant_app")
public class CaseDelayInterestCalcDetailEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("case_id") private String caseId;
    @TableField("run_id") private String runId;
    @TableField("debt_id") private String debtId;
    @TableField("period_start") private LocalDate periodStart;
    @TableField("period_end") private LocalDate periodEnd;
    @TableField("days") private Integer days;
    @TableField("unpaid_base") private BigDecimal unpaidBase;
    @TableField("daily_rate") private BigDecimal dailyRate;
    @TableField("doubled_interest_amount") private BigDecimal doubledInterestAmount;
    @TableField("general_interest_amount") private BigDecimal generalInterestAmount;
    @TableField("trigger_event_type") private String triggerEventType;
    @TableField("trigger_event_id") private String triggerEventId;
    @TableField("explanation") private String explanation;
    @TableField("sort_order") private Integer sortOrder;
    @TableField("created_at") private OffsetDateTime createdAt;

    public String getId() { return id; } public void setId(String v) { this.id = v; }
    public String getTenantId() { return tenantId; } public void setTenantId(String v) { this.tenantId = v; }
    public String getCaseId() { return caseId; } public void setCaseId(String v) { this.caseId = v; }
    public String getRunId() { return runId; } public void setRunId(String v) { this.runId = v; }
    public String getDebtId() { return debtId; } public void setDebtId(String v) { this.debtId = v; }
    public LocalDate getPeriodStart() { return periodStart; } public void setPeriodStart(LocalDate v) { this.periodStart = v; }
    public LocalDate getPeriodEnd() { return periodEnd; } public void setPeriodEnd(LocalDate v) { this.periodEnd = v; }
    public Integer getDays() { return days; } public void setDays(Integer v) { this.days = v; }
    public BigDecimal getUnpaidBase() { return unpaidBase; } public void setUnpaidBase(BigDecimal v) { this.unpaidBase = v; }
    public BigDecimal getDailyRate() { return dailyRate; } public void setDailyRate(BigDecimal v) { this.dailyRate = v; }
    public BigDecimal getDoubledInterestAmount() { return doubledInterestAmount; } public void setDoubledInterestAmount(BigDecimal v) { this.doubledInterestAmount = v; }
    public BigDecimal getGeneralInterestAmount() { return generalInterestAmount; } public void setGeneralInterestAmount(BigDecimal v) { this.generalInterestAmount = v; }
    public String getTriggerEventType() { return triggerEventType; } public void setTriggerEventType(String v) { this.triggerEventType = v; }
    public String getTriggerEventId() { return triggerEventId; } public void setTriggerEventId(String v) { this.triggerEventId = v; }
    public String getExplanation() { return explanation; } public void setExplanation(String v) { this.explanation = v; }
    public Integer getSortOrder() { return sortOrder; } public void setSortOrder(Integer v) { this.sortOrder = v; }
    public OffsetDateTime getCreatedAt() { return createdAt; } public void setCreatedAt(OffsetDateTime v) { this.createdAt = v; }
}
