package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import java.time.OffsetDateTime;

@TableName(value = "case_tasks", schema = "tenant_app")
public class CaseTaskEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("case_id") private String caseId;
    @TableField("title") private String title;
    @TableField("task_type") private String taskType;
    @TableField("status") private String status;
    @TableField("priority") private String priority;
    @TableField("assignee_id") private String assigneeId;
    @TableField("assignee_name") private String assigneeName;
    @TableField("due_at") private OffsetDateTime dueAt;
    @TableField("related_type") private String relatedType;
    @TableField("related_id") private String relatedId;
    @TableField("note") private String note;
    @TableField("created_by") private String createdBy;
    @TableField("created_at") private OffsetDateTime createdAt;
    @TableField("updated_at") private OffsetDateTime updatedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String t) { this.tenantId = t; }
    public String getCaseId() { return caseId; }
    public void setCaseId(String c) { this.caseId = c; }
    public String getTitle() { return title; }
    public void setTitle(String t) { this.title = t; }
    public String getTaskType() { return taskType; }
    public void setTaskType(String t) { this.taskType = t; }
    public String getStatus() { return status; }
    public void setStatus(String s) { this.status = s; }
    public String getPriority() { return priority; }
    public void setPriority(String p) { this.priority = p; }
    public String getAssigneeId() { return assigneeId; }
    public void setAssigneeId(String a) { this.assigneeId = a; }
    public String getAssigneeName() { return assigneeName; }
    public void setAssigneeName(String n) { this.assigneeName = n; }
    public OffsetDateTime getDueAt() { return dueAt; }
    public void setDueAt(OffsetDateTime d) { this.dueAt = d; }
    public String getRelatedType() { return relatedType; }
    public void setRelatedType(String r) { this.relatedType = r; }
    public String getRelatedId() { return relatedId; }
    public void setRelatedId(String r) { this.relatedId = r; }
    public String getNote() { return note; }
    public void setNote(String n) { this.note = n; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String c) { this.createdBy = c; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime c) { this.createdAt = c; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime u) { this.updatedAt = u; }
}
