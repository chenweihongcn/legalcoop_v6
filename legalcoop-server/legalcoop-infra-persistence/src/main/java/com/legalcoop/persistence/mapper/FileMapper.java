package com.legalcoop.persistence.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalcoop.persistence.entity.FileEntity;
import org.apache.ibatis.annotations.Mapper;

@Mapper
public interface FileMapper extends BaseMapper<FileEntity> {
}
