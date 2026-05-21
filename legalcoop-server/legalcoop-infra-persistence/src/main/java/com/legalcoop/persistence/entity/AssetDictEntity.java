package com.legalcoop.persistence.entity;

import com.baomidou.mybatisplus.annotation.TableName;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableField;
import com.baomidou.mybatisplus.annotation.IdType;
import java.time.OffsetDateTime;

@TableName(value = "asset_dicts", schema = "platform_app")
public class AssetDictEntity {
    @TableId(value = "id", type = IdType.AUTO)
    private Integer id;
    @TableField("code")
    private String code;
    @TableField("name")
    private String name;
    @TableField("level")
    private Integer level;
    @TableField("parent_code")
    private String parentCode;
    @TableField("root_category_code")
    private String rootCategoryCode;
    @TableField("sort_order")
    private Integer sortOrder;
    @TableField("enabled")
    private Boolean enabled;
    @TableField("built_in")
    private Boolean builtIn;
    @TableField("description")
    private String description;
    @TableField("extra_config_json")
    private String extraConfigJson;  // JSONB as String
    @TableField("created_at")
    private OffsetDateTime createdAt;
    @TableField("updated_at")
    private OffsetDateTime updatedAt;

    public Integer getId() { return id; }
    public void setId(Integer id) { this.id = id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public Integer getLevel() { return level; }
    public void setLevel(Integer level) { this.level = level; }
    public String getParentCode() { return parentCode; }
    public void setParentCode(String parentCode) { this.parentCode = parentCode; }
    public String getRootCategoryCode() { return rootCategoryCode; }
    public void setRootCategoryCode(String rootCategoryCode) { this.rootCategoryCode = rootCategoryCode; }
    public Integer getSortOrder() { return sortOrder; }
    public void setSortOrder(Integer sortOrder) { this.sortOrder = sortOrder; }
    public Boolean getEnabled() { return enabled; }
    public void setEnabled(Boolean enabled) { this.enabled = enabled; }
    public Boolean getBuiltIn() { return builtIn; }
    public void setBuiltIn(Boolean builtIn) { this.builtIn = builtIn; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getExtraConfigJson() { return extraConfigJson; }
    public void setExtraConfigJson(String extraConfigJson) { this.extraConfigJson = extraConfigJson; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(OffsetDateTime createdAt) { this.createdAt = createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(OffsetDateTime updatedAt) { this.updatedAt = updatedAt; }
}
