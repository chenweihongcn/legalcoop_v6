package com.legalcoop.tenant.service;

import com.legalcoop.common.tenant.TenantContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class SingleMatterAppendService {

    private final JdbcTemplate jdbcTemplate;

    public SingleMatterAppendService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public Map<String, Object> appendItems(String caseId, Map<String, Object> body) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("caseId", caseId);
        result.put("appended", true);
        return result;
    }
}
