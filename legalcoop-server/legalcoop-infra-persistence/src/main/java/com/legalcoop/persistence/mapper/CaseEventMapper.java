package com.legalcoop.persistence.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalcoop.persistence.entity.CaseEventEntity;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface CaseEventMapper extends BaseMapper<CaseEventEntity> {
}
