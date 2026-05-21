package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.time.OffsetDateTime;

@TableName(value = "subject_relations", schema = "tenant_app")
public class SubjectRelationEntity {
    @TableId("id")
    private String id;
    @TableField("tenant_id")
    private String tenantId;
    @TableField("case_id")
    private String caseId;
    @TableField("source_subject_id")
    private String sourceSubjectId;
    @TableField("target_subject_id")
    private String targetSubjectId;
    @TableField("relation_type")
    private String relationType;
    @TableField("strength_code")
    private String strengthCode;
    @TableField("score_code")
    private String scoreCode;
    @TableField("source_type")
    private String sourceType;
    @TableField("created_at")
    private OffsetDateTime createdAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getCaseId() { return caseId; }
    public void setCaseId(String caseId) { this.caseId = caseId; }
    public String getSourceSubjectId() { return sourceSubjectId; }
    public void setSourceSubjectId(String sourceSubjectId) { this.sourceSubjectId = sourceSubjectId; }
    public String getTargetSubjectId() { return targetSubjectId; }
    public void setTargetSubjectId(String targetSubjectId) { this.targetSubjectId = targetSubjectId; }
    public String getRelationType() { return relationType; }
    public void setRelationType(String relationType) { this.relationType = relationType; }
    public String getStrengthCode() { return strengthCode; }
    public void setStrengthCode(String strengthCode) { this.strengthCode = strengthCode; }
    public String getScoreCode() { return scoreCode; }
    public void setScoreCode(String scoreCode) { this.scoreCode = scoreCode; }
    public String getSourceType() { return sourceType; }
    public void setSourceType(String sourceType) { this.sourceType = sourceType; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
}
