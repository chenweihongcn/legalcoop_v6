package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.time.OffsetDateTime;

/**
 * Maps to tenant_app.case_stage_records table.
 * Used for storing the history of case lifecycle/stage transitions.
 */
@TableName(value = "case_stage_records", schema = "tenant_app")
public class CaseStageRecordEntity {

    @TableId("id")
    private String id;
    
    @TableField("tenant_id")
    private String tenantId;
    
    @TableField("case_id")
    private String caseId;
    
    @TableField("old_stage")
    private String oldStage;
    
    @TableField("new_stage")
    private String newStage;
    
    @TableField("changed_by")
    private String changedBy;
    
    @TableField("changed_at")
    private OffsetDateTime changedAt;
    
    @TableField("remarks")
    private String remarks;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }

    public String getCaseId() { return caseId; }
    public void setCaseId(String caseId) { this.caseId = caseId; }

    public String getOldStage() { return oldStage; }
    public void setOldStage(String oldStage) { this.oldStage = oldStage; }

    public String getNewStage() { return newStage; }
    public void setNewStage(String newStage) { this.newStage = newStage; }

    public String getChangedBy() { return changedBy; }
    public void setChangedBy(String changedBy) { this.changedBy = changedBy; }

    public OffsetDateTime getChangedAt() { return changedAt; }
    public void setChangedAt(OffsetDateTime changedAt) { this.changedAt = changedAt; }

    public String getRemarks() { return remarks; }
    public void setRemarks(String remarks) { this.remarks = remarks; }
}
