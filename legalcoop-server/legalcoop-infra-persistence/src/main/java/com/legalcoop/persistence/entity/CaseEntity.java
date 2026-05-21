package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.math.BigDecimal;
import java.time.OffsetDateTime;

@TableName(value = "cases", schema = "tenant_app")
public class CaseEntity {
    @TableId("id")
    private String id;
    @TableField("tenant_id")
    private String tenantId;
    @TableField("case_no")
    private String caseNo;
    @TableField("case_title")
    private String caseTitle;
    @TableField("stage_code")
    private String stageCode;
    @TableField("case_type")
    private String caseType;
    @TableField("principal_amount")
    private BigDecimal principalAmount;
    @TableField("owner_user_id")
    private String ownerUserId;
    @TableField("client_visible")
    private Boolean clientVisible;
    @TableField("risk_level")
    private String riskLevel;
    @TableField("client_name")
    private String clientName;
    @TableField("manager_lawyer_id")
    private String managerLawyerId;
    @TableField("filing_court")
    private String filingCourt;
    @TableField("status")
    private String status;
    @TableField("created_at")
    private OffsetDateTime createdAt;
    @TableField("updated_at")
    private OffsetDateTime updatedAt;
    
    // New persistence columns
    @TableField("cause_of_action") private String causeOfAction;
    @TableField("intake_date") private java.time.LocalDate intakeDate;
    @TableField("case_developer") private String caseDeveloper;
    @TableField("special_goals") private String specialGoals;
    @TableField("related_case_no") private String relatedCaseNo;
    @TableField("stage_data") private String stageData;
    @TableField("process_stage") private String processStage;
    @TableField("current_stage") private String currentStage;
    @TableField("lifecycle_status") private String lifecycleStatus;

    // --- getters / setters ---
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getCaseNo() { return caseNo; }
    public void setCaseNo(String caseNo) { this.caseNo = caseNo; }
    public String getCaseTitle() { return caseTitle; }
    public void setCaseTitle(String caseTitle) { this.caseTitle = caseTitle; }
    public String getStageCode() { return stageCode; }
    public void setStageCode(String stageCode) { this.stageCode = stageCode; }
    public String getCaseType() { return caseType; }
    public void setCaseType(String caseType) { this.caseType = caseType; }
    public BigDecimal getPrincipalAmount() { return principalAmount; }
    public void setPrincipalAmount(BigDecimal principalAmount) { this.principalAmount = principalAmount; }
    public String getOwnerUserId() { return ownerUserId; }
    public void setOwnerUserId(String ownerUserId) { this.ownerUserId = ownerUserId; }
    public Boolean getClientVisible() { return clientVisible; }
    public void setClientVisible(Boolean clientVisible) { this.clientVisible = clientVisible; }
    public String getRiskLevel() { return riskLevel; }
    public void setRiskLevel(String riskLevel) { this.riskLevel = riskLevel; }
    public String getClientName() { return clientName; }
    public void setClientName(String clientName) { this.clientName = clientName; }
    public String getManagerLawyerId() { return managerLawyerId; }
    public void setManagerLawyerId(String managerLawyerId) { this.managerLawyerId = managerLawyerId; }
    public String getFilingCourt() { return filingCourt; }
    public void setFilingCourt(String filingCourt) { this.filingCourt = filingCourt; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }

    public String getCauseOfAction() { return causeOfAction; }
    public void setCauseOfAction(String causeOfAction) { this.causeOfAction = causeOfAction; }
    public java.time.LocalDate getIntakeDate() { return intakeDate; }
    public void setIntakeDate(java.time.LocalDate intakeDate) { this.intakeDate = intakeDate; }
    public String getCaseDeveloper() { return caseDeveloper; }
    public void setCaseDeveloper(String caseDeveloper) { this.caseDeveloper = caseDeveloper; }
    public String getSpecialGoals() { return specialGoals; }
    public void setSpecialGoals(String specialGoals) { this.specialGoals = specialGoals; }
    public String getRelatedCaseNo() { return relatedCaseNo; }
    public void setRelatedCaseNo(String relatedCaseNo) { this.relatedCaseNo = relatedCaseNo; }
    public String getStageData() { return stageData; }
    public void setStageData(String stageData) { this.stageData = stageData; }
    public String getProcessStage() { return processStage; }
    public void setProcessStage(String processStage) { this.processStage = processStage; }
    public String getCurrentStage() { return currentStage; }
    public void setCurrentStage(String currentStage) { this.currentStage = currentStage; }
    public String getLifecycleStatus() { return lifecycleStatus; }
    public void setLifecycleStatus(String lifecycleStatus) { this.lifecycleStatus = lifecycleStatus; }

    @TableField("archive_status") private String archiveStatus;
    @TableField("archived_at") private OffsetDateTime archivedAt;
    @TableField("archived_by") private String archivedBy;
    public String getArchiveStatus() { return archiveStatus; }
    public void setArchiveStatus(String v) { this.archiveStatus = v; }
    public OffsetDateTime getArchivedAt() { return archivedAt; }
    public void setArchivedAt(OffsetDateTime v) { this.archivedAt = v; }
    public String getArchivedBy() { return archivedBy; }
    public void setArchivedBy(String v) { this.archivedBy = v; }
}
