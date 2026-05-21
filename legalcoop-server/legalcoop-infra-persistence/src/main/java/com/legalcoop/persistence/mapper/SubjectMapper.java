package com.legalcoop.persistence.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.legalcoop.persistence.entity.SubjectEntity;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;
import java.util.List;

@Mapper
public interface SubjectMapper extends BaseMapper<SubjectEntity> {

    /**
     * Find all subjects linked to a case via subject_relations.
     */
    @Select("""
        SELECT DISTINCT s.* FROM tenant_app.subjects s
        INNER JOIN tenant_app.subject_relations sr
            ON (s.id = sr.source_subject_id OR s.id = sr.target_subject_id)
        WHERE sr.case_id = #{caseId} AND sr.tenant_id = #{tenantId} AND s.tenant_id = #{tenantId}
        """)
    List<SubjectEntity> findByCaseId(@Param("tenantId") String tenantId, @Param("caseId") String caseId);
}
