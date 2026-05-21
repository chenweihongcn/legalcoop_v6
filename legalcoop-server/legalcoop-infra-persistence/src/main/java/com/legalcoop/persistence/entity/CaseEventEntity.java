package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.time.OffsetDateTime;

@TableName(value = "case_events", schema = "tenant_app")
public class CaseEventEntity {
    @TableId("id")
    private String id;
    @TableField("tenant_id")
    private String tenantId;
    @TableField("case_id")
    private String caseId;
    @TableField("event_code")
    private String eventCode;
    @TableField("related_subject_id")
    private String relatedSubjectId;
    @TableField("related_asset_id")
    private String relatedAssetId;
    @TableField("title")
    private String title;
    @TableField("status")
    private String status;
    @TableField("happened_at")
    private OffsetDateTime happenedAt;
    @TableField("created_by")
    private String createdBy;
    @TableField("created_at")
    private OffsetDateTime createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getCaseId() { return caseId; }
    public void setCaseId(String caseId) { this.caseId = caseId; }
    public String getEventCode() { return eventCode; }
    public void setEventCode(String eventCode) { this.eventCode = eventCode; }
    public String getRelatedSubjectId() { return relatedSubjectId; }
    public void setRelatedSubjectId(String relatedSubjectId) { this.relatedSubjectId = relatedSubjectId; }
    public String getRelatedAssetId() { return relatedAssetId; }
    public void setRelatedAssetId(String relatedAssetId) { this.relatedAssetId = relatedAssetId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public OffsetDateTime getHappenedAt() { return happenedAt; }
    public void setHappenedAt(OffsetDateTime happenedAt) { this.happenedAt = happenedAt; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
}
