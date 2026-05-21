package com.legalcoop.persistence.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalcoop.persistence.entity.CaseEntity;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface CaseMapper extends BaseMapper<CaseEntity> {
}
