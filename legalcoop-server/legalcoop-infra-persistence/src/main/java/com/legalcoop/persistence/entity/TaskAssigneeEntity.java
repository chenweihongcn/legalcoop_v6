package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;

import java.time.OffsetDateTime;

@TableName(value = "task_assignee", schema = "tenant_app")
public class TaskAssigneeEntity {
    @TableId("id") private String id;
    @TableField("tenant_id") private String tenantId;
    @TableField("task_id") private String taskId;
    @TableField("user_id") private String userId;
    @TableField("role_in_task") private String roleInTask;
    @TableField("assigned_at") private OffsetDateTime assignedAt;
    @TableField("accepted_at") private OffsetDateTime acceptedAt;

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getTenantId() { return tenantId; }
    public void setTenantId(String tenantId) { this.tenantId = tenantId; }
    public String getTaskId() { return taskId; }
    public void setTaskId(String taskId) { this.taskId = taskId; }
    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }
    public String getRoleInTask() { return roleInTask; }
    public void setRoleInTask(String roleInTask) { this.roleInTask = roleInTask; }
    public OffsetDateTime getAssignedAt() { return assignedAt; }
    public void setAssignedAt(OffsetDateTime assignedAt) { this.assignedAt = assignedAt; }
    public OffsetDateTime getAcceptedAt() { return acceptedAt; }
    public void setAcceptedAt(OffsetDateTime acceptedAt) { this.acceptedAt = acceptedAt; }
}
