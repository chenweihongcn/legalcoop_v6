package com.legalcoop.persistence.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalcoop.persistence.entity.AssetAuditLogEntity;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface AssetAuditLogMapper extends BaseMapper<AssetAuditLogEntity> {
}
