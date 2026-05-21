package com.legalcoop.tenant.service;

import com.legalcoop.common.tenant.TenantContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class CaseIntakeConfigService {

    private final JdbcTemplate jdbcTemplate;

    public CaseIntakeConfigService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getIntakeConfig() {
        return new LinkedHashMap<>();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getStageOptions() {
        return new LinkedHashMap<>();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getSingleItemOptions() {
        return new LinkedHashMap<>();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getSingleItemComboRules(String mainItemCode) {
        return new LinkedHashMap<>();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getIntakeFormConfig(String caseTypeRaw, String stageRaw,
                                                    String mainItemCode, String intakeModeRaw) {
        return new LinkedHashMap<>();
    }
}
