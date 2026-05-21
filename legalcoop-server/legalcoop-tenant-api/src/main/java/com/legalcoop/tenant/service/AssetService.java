package com.legalcoop.tenant.service;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.legalcoop.common.dto.PageDTO;
import com.legalcoop.common.dto.assets.*;
import com.legalcoop.common.exception.ResourceNotFoundException;
import com.legalcoop.common.tenant.TenantContextHolder;
import com.legalcoop.persistence.entity.*;
import com.legalcoop.persistence.mapper.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

/**
 * AssetService: 财产分类体系核心业务层 (Slice 2.1 修正版).
 *
 * 修正点:
 *  1. jsonbToMap() 统一处理 PGobject / String / Map / null
 *  2. updateAsset 禁止修改分类字段，分类调整只能走 reclassify
 *  3. controlStatus 变更时写 STATUS_CHANGE 审计
 *  4. 入参全部使用 typed DTO
 *  5. 移除未使用依赖
 */
@Service
public class AssetService {

    private final CaseAssetMapper assetMapper;
    private final CaseAssetExtMapper extMapper;
    private final AssetAuditLogMapper auditLogMapper;
    private final AssetDictMapper dictMapper;
    private final JdbcTemplate jdbcTemplate;
    private final ObjectMapper objectMapper;

    private static final String OTHER_PROPERTY = "OTHER_PROPERTY";

    public AssetService(CaseAssetMapper assetMapper, CaseAssetExtMapper extMapper,
                        AssetAuditLogMapper auditLogMapper, AssetDictMapper dictMapper,
                        JdbcTemplate jdbcTemplate, ObjectMapper objectMapper) {
        this.assetMapper = assetMapper;
        this.extMapper = extMapper;
        this.auditLogMapper = auditLogMapper;
        this.dictMapper = dictMapper;
        this.jdbcTemplate = jdbcTemplate;
        this.objectMapper = objectMapper;
    }

    // ══════════════════════════════════════════════
    // 1. 字典树查询
    // ══════════════════════════════════════════════

    @Transactional(readOnly = true)
    public List<AssetDictNodeDTO> getDictTree() {
        List<AssetDictEntity> all = dictMapper.selectList(
            new LambdaQueryWrapper<AssetDictEntity>()
                .eq(AssetDictEntity::getEnabled, true)
                .orderByAsc(AssetDictEntity::getSortOrder)
        );
        return buildTree(all, null);
    }

    @Transactional(readOnly = true)
    public List<AssetDictNodeDTO> getDictSubTree(String rootCode) {
        List<AssetDictEntity> all = dictMapper.selectList(
            new LambdaQueryWrapper<AssetDictEntity>()
                .eq(AssetDictEntity::getEnabled, true)
                .eq(AssetDictEntity::getRootCategoryCode, rootCode)
                .orderByAsc(AssetDictEntity::getSortOrder)
        );
        return buildTree(all, null);
    }

    private List<AssetDictNodeDTO> buildTree(List<AssetDictEntity> all, String parentCode) {
        return all.stream()
            .filter(d -> Objects.equals(d.getParentCode(), parentCode))
            .map(d -> {
                Map<String, Object> config = jsonbToMap(d.getExtraConfigJson());
                return new AssetDictNodeDTO(
                    d.getCode(), d.getName(), d.getLevel(), d.getParentCode(),
                    d.getRootCategoryCode(), d.getSortOrder(),
                    Boolean.TRUE.equals(d.getEnabled()), Boolean.TRUE.equals(d.getBuiltIn()),
                    d.getDescription(), config,
                    buildTree(all, d.getCode())
                );
            })
            .toList();
    }

    // ══════════════════════════════════════════════
    // 2. 新增财产
    // ══════════════════════════════════════════════

    @Transactional
    public AssetDetailDTO createAsset(AssetCreateReq req) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        requireNotBlank(req.assetName(), "assetName");
        requireNotBlank(req.caseId(), "caseId");
        requireNotBlank(req.level1Code(), "level1Code");
        requireNotBlank(req.level2Code(), "level2Code");
        requireNotBlank(req.ownershipStatus(), "ownershipStatus");
        requireNotBlank(req.controlStatus(), "controlStatus");
        requireNotBlank(req.clueReliability(), "clueReliability");
        requireNotBlank(req.liquidityLevel(), "liquidityLevel");
        requireNotBlank(req.disposalPriority(), "disposalPriority");

        // 分类树一致性校验
        validateCategoryTree(req.level1Code(), req.level2Code(), req.level3Code());

        // OTHER_PROPERTY 强校验
        Map<String, Object> extData = req.extData() != null ? new HashMap<>(req.extData()) : new HashMap<>();
        if (OTHER_PROPERTY.equals(req.level1Code())) {
            validateOtherPropertyRequiredFields(extData);
        }

        String id = UUID.randomUUID().toString();
        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_assets (id, tenant_id, case_id, subject_id, asset_name, " +
            "level1_code, level2_code, level3_code, " +
            "ownership_status, control_status, clue_reliability, liquidity_level, disposal_priority, " +
            "estimated_value, currency, source_channel, source_note, property_description, rights_basis, " +
            "holder_name, holder_id_no, related_platform_name, related_account_identifier, " +
            "status, is_deleted, created_by, updated_by) " +
            "VALUES (?::uuid,?,?::uuid,?::uuid,?, ?,?,?, ?,?,?,?,?, ?,?,?,?,?,?, ?,?,?,?, ?,?,?,?)",
            id, tenantId, req.caseId(), req.subjectId(), req.assetName(),
            req.level1Code(), req.level2Code(), req.level3Code(),
            req.ownershipStatus(), req.controlStatus(), req.clueReliability(),
            req.liquidityLevel(), req.disposalPriority(),
            req.estimatedValue(), req.currency() != null ? req.currency() : "CNY",
            req.sourceChannel(), req.sourceNote(), req.propertyDescription(),
            req.rightsBasis(), req.holderName(), req.holderIdNo(),
            req.relatedPlatformName(), req.relatedAccountIdentifier(),
            "ACTIVE", false, userId, userId
        );

        saveExtData(id, tenantId, extData);

        writeAuditLog(tenantId, id, "CREATE", null,
            Map.of("level1", req.level1Code(), "level2", req.level2Code(),
                   "level3", req.level3Code() != null ? req.level3Code() : "",
                   "assetName", req.assetName()),
            null, userId);

        return getAssetDetail(id);
    }

    // ══════════════════════════════════════════════
    // 3. 编辑财产 (禁止修改分类字段)
    // ══════════════════════════════════════════════

    @Transactional
    public AssetDetailDTO updateAsset(String assetId, AssetUpdateReq req) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        CaseAssetEntity existing = requireAsset(assetId, tenantId);

        // 检测 controlStatus 是否变化 -> STATUS_CHANGE 审计
        boolean statusChanged = req.controlStatus() != null
            && !req.controlStatus().isBlank()
            && !req.controlStatus().equals(existing.getControlStatus());

        // OTHER_PROPERTY 强校验: 如果当前就是 OTHER_PROPERTY，更新时也需要保证扩展必填字段
        Map<String, Object> extData = req.extData();
        if (OTHER_PROPERTY.equals(existing.getLevel1Code())) {
            Map<String, Object> mergedExt = loadExtData(assetId, tenantId);
            if (extData != null) mergedExt.putAll(extData);
            validateOtherPropertyRequiredFields(mergedExt);
            extData = mergedExt;
        }

        // 构建动态 UPDATE
        StringBuilder sql = new StringBuilder("UPDATE tenant_app.case_assets SET updated_by = ?");
        List<Object> params = new ArrayList<>();
        params.add(userId);

        if (req.assetName() != null && !req.assetName().isBlank()) {
            sql.append(", asset_name = ?"); params.add(req.assetName());
        }
        if (req.subjectId() != null) {
            sql.append(", subject_id = ?::uuid"); params.add(req.subjectId());
        }
        if (req.ownershipStatus() != null && !req.ownershipStatus().isBlank()) {
            sql.append(", ownership_status = ?"); params.add(req.ownershipStatus());
        }
        if (req.controlStatus() != null && !req.controlStatus().isBlank()) {
            sql.append(", control_status = ?"); params.add(req.controlStatus());
        }
        if (req.clueReliability() != null && !req.clueReliability().isBlank()) {
            sql.append(", clue_reliability = ?"); params.add(req.clueReliability());
        }
        if (req.liquidityLevel() != null && !req.liquidityLevel().isBlank()) {
            sql.append(", liquidity_level = ?"); params.add(req.liquidityLevel());
        }
        if (req.disposalPriority() != null && !req.disposalPriority().isBlank()) {
            sql.append(", disposal_priority = ?"); params.add(req.disposalPriority());
        }
        if (req.estimatedValue() != null) {
            sql.append(", estimated_value = ?"); params.add(req.estimatedValue());
        }
        if (req.currency() != null && !req.currency().isBlank()) {
            sql.append(", currency = ?"); params.add(req.currency());
        }
        if (req.sourceChannel() != null) {
            sql.append(", source_channel = ?"); params.add(req.sourceChannel());
        }
        if (req.sourceNote() != null) {
            sql.append(", source_note = ?"); params.add(req.sourceNote());
        }
        if (req.propertyDescription() != null) {
            sql.append(", property_description = ?"); params.add(req.propertyDescription());
        }
        if (req.rightsBasis() != null) {
            sql.append(", rights_basis = ?"); params.add(req.rightsBasis());
        }
        if (req.holderName() != null) {
            sql.append(", holder_name = ?"); params.add(req.holderName());
        }
        if (req.holderIdNo() != null) {
            sql.append(", holder_id_no = ?"); params.add(req.holderIdNo());
        }
        if (req.relatedPlatformName() != null) {
            sql.append(", related_platform_name = ?"); params.add(req.relatedPlatformName());
        }
        if (req.relatedAccountIdentifier() != null) {
            sql.append(", related_account_identifier = ?"); params.add(req.relatedAccountIdentifier());
        }

        sql.append(" WHERE id = ?::uuid AND tenant_id = ?");
        params.add(assetId);
        params.add(tenantId);
        jdbcTemplate.update(sql.toString(), params.toArray());

        // 更新扩展表
        if (extData != null) {
            saveExtData(assetId, tenantId, extData);
        }

        // 审计日志
        if (statusChanged) {
            writeAuditLog(tenantId, assetId, "STATUS_CHANGE",
                Map.of("old_control_status", existing.getControlStatus()),
                Map.of("new_control_status", req.controlStatus()),
                null, userId);
        } else {
            writeAuditLog(tenantId, assetId, "UPDATE", null, null, null, userId);
        }

        return getAssetDetail(assetId);
    }

    // ══════════════════════════════════════════════
    // 4. 分类调整专用接口 (reason 强制必填)
    // ══════════════════════════════════════════════

    @Transactional
    public AssetDetailDTO reclassifyAsset(String assetId, AssetReclassifyReq req) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();

        requireNotBlank(req.level1Code(), "level1Code");
        requireNotBlank(req.level2Code(), "level2Code");
        if (req.reason() == null || req.reason().isBlank()) {
            throw new IllegalArgumentException("分类调整必须提供 reason");
        }

        CaseAssetEntity existing = requireAsset(assetId, tenantId);
        validateCategoryTree(req.level1Code(), req.level2Code(), req.level3Code());

        // OTHER_PROPERTY 强校验: 合并已有 extData + 请求提交的 extData，再统一校验
        if (OTHER_PROPERTY.equals(req.level1Code())) {
            Map<String, Object> mergedExt = loadExtData(assetId, tenantId);
            if (req.extData() != null) {
                mergedExt.putAll(req.extData());
            }
            validateOtherPropertyRequiredFields(mergedExt);
            // 校验通过后保存合并后的 extData
            saveExtData(assetId, tenantId, mergedExt);
        }

        jdbcTemplate.update(
            "UPDATE tenant_app.case_assets SET level1_code = ?, level2_code = ?, level3_code = ?, " +
            "updated_by = ? WHERE id = ?::uuid AND tenant_id = ?",
            req.level1Code(), req.level2Code(), req.level3Code(), userId, assetId, tenantId
        );

        writeAuditLog(tenantId, assetId, "CLASSIFY_CHANGE",
            Map.of("old_level1", existing.getLevel1Code(),
                   "old_level2", existing.getLevel2Code(),
                   "old_level3", existing.getLevel3Code() != null ? existing.getLevel3Code() : ""),
            Map.of("new_level1", req.level1Code(),
                   "new_level2", req.level2Code(),
                   "new_level3", req.level3Code() != null ? req.level3Code() : ""),
            req.reason(), userId);

        return getAssetDetail(assetId);
    }

    // ══════════════════════════════════════════════
    // 5. 逻辑删除
    // ══════════════════════════════════════════════

    @Transactional
    public void deleteAsset(String assetId) {
        String tenantId = TenantContextHolder.getTenantId();
        String userId = TenantContextHolder.getUserId();
        requireAsset(assetId, tenantId);

        jdbcTemplate.update(
            "UPDATE tenant_app.case_assets SET is_deleted = true, status = 'ARCHIVED', " +
            "updated_by = ? WHERE id = ?::uuid AND tenant_id = ?",
            userId, assetId, tenantId
        );

        writeAuditLog(tenantId, assetId, "DELETE", null, null, "逻辑删除", userId);
    }

    // ══════════════════════════════════════════════
    // 6. 详情
    // ══════════════════════════════════════════════

    @Transactional(readOnly = true)
    public AssetDetailDTO getAssetDetail(String assetId) {
        String tenantId = TenantContextHolder.getTenantId();
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT * FROM tenant_app.case_assets WHERE id = ?::uuid AND tenant_id = ? AND is_deleted = false",
            assetId, tenantId
        );
        if (rows.isEmpty()) throw new ResourceNotFoundException("Asset not found: " + assetId);

        Map<String, Object> extData = loadExtData(assetId, tenantId);
        Map<String, String> dictNames = loadDictNames();

        return toDetailDTO(rows.get(0), extData, dictNames);
    }

    // ══════════════════════════════════════════════
    // 7. 分页查询
    // ══════════════════════════════════════════════

    @Transactional(readOnly = true)
    public PageDTO<AssetListItemDTO> listAssets(int pageNo, int pageSize,
            String level1Code, String level2Code, String level3Code,
            String controlStatus, String clueReliability, String liquidityLevel,
            String disposalPriority, String caseId, String subjectId, String keyword) {

        String tenantId = TenantContextHolder.getTenantId();

        StringBuilder where = new StringBuilder("WHERE tenant_id = ? AND is_deleted = false");
        List<Object> params = new ArrayList<>();
        params.add(tenantId);

        if (isNotBlank(level1Code))      { where.append(" AND level1_code = ?");      params.add(level1Code); }
        if (isNotBlank(level2Code))      { where.append(" AND level2_code = ?");      params.add(level2Code); }
        if (isNotBlank(level3Code))      { where.append(" AND level3_code = ?");      params.add(level3Code); }
        if (isNotBlank(controlStatus))   { where.append(" AND control_status = ?");   params.add(controlStatus); }
        if (isNotBlank(clueReliability)) { where.append(" AND clue_reliability = ?"); params.add(clueReliability); }
        if (isNotBlank(liquidityLevel))  { where.append(" AND liquidity_level = ?");  params.add(liquidityLevel); }
        if (isNotBlank(disposalPriority)){ where.append(" AND disposal_priority = ?");params.add(disposalPriority); }
        if (isNotBlank(caseId))          { where.append(" AND case_id = ?::uuid");    params.add(caseId); }
        if (isNotBlank(subjectId))       { where.append(" AND subject_id = ?::uuid"); params.add(subjectId); }
        if (isNotBlank(keyword)) {
            where.append(" AND (asset_name ILIKE ? OR holder_name ILIKE ? OR related_platform_name ILIKE ?)");
            String kw = "%" + keyword + "%";
            params.add(kw); params.add(kw); params.add(kw);
        }

        Long total = jdbcTemplate.queryForObject(
            "SELECT COUNT(*) FROM tenant_app.case_assets " + where, Long.class, params.toArray());
        if (total == null) total = 0L;

        int offset = (pageNo - 1) * pageSize;
        params.add(pageSize);
        params.add(offset);
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT * FROM tenant_app.case_assets " + where + " ORDER BY updated_at DESC LIMIT ? OFFSET ?",
            params.toArray()
        );

        Map<String, String> dictNames = loadDictNames();
        List<AssetListItemDTO> items = rows.stream().map(r -> toListItemDTO(r, dictNames)).toList();

        return new PageDTO<>(pageNo, pageSize, total, items);
    }

    // ══════════════════════════════════════════════
    // 8. 统计接口
    // ══════════════════════════════════════════════

    @Transactional(readOnly = true)
    public AssetStatsDTO getStats(String caseId, String subjectId) {
        String tenantId = TenantContextHolder.getTenantId();
        String baseWhere = "WHERE tenant_id = ? AND is_deleted = false";
        List<Object> baseParams = new ArrayList<>();
        baseParams.add(tenantId);
        if (isNotBlank(caseId))    { baseWhere += " AND case_id = ?::uuid";    baseParams.add(caseId); }
        if (isNotBlank(subjectId)) { baseWhere += " AND subject_id = ?::uuid"; baseParams.add(subjectId); }

        Map<String, String> dictNames = loadDictNames();

        List<AssetStatsDTO.CategoryStat> byCategory = jdbcTemplate.queryForList(
            "SELECT level1_code, COUNT(*) as cnt FROM tenant_app.case_assets " + baseWhere +
            " GROUP BY level1_code", baseParams.toArray()
        ).stream().map(r -> new AssetStatsDTO.CategoryStat(
            (String) r.get("level1_code"),
            dictNames.getOrDefault(r.get("level1_code"), (String) r.get("level1_code")),
            ((Number) r.get("cnt")).longValue(), null
        )).toList();

        List<AssetStatsDTO.CategoryStat> byCategoryAmount = jdbcTemplate.queryForList(
            "SELECT level1_code, COUNT(*) as cnt, COALESCE(SUM(estimated_value),0) as total_val " +
            "FROM tenant_app.case_assets " + baseWhere + " GROUP BY level1_code", baseParams.toArray()
        ).stream().map(r -> new AssetStatsDTO.CategoryStat(
            (String) r.get("level1_code"),
            dictNames.getOrDefault(r.get("level1_code"), (String) r.get("level1_code")),
            ((Number) r.get("cnt")).longValue(),
            r.get("total_val") != null ? r.get("total_val").toString() : "0"
        )).toList();

        List<AssetStatsDTO.LabelStat> byControlStatus = groupByLabel("control_status", baseWhere, baseParams);
        List<AssetStatsDTO.LabelStat> byPriority      = groupByLabel("disposal_priority", baseWhere, baseParams);
        List<AssetStatsDTO.LabelStat> byReliability    = groupByLabel("clue_reliability", baseWhere, baseParams);

        List<AssetStatsDTO.CaseStat> byCase = jdbcTemplate.queryForList(
            "SELECT case_id, COUNT(*) as cnt, COALESCE(SUM(estimated_value),0) as total_val " +
            "FROM tenant_app.case_assets " + baseWhere + " GROUP BY case_id", baseParams.toArray()
        ).stream().map(r -> new AssetStatsDTO.CaseStat(
            r.get("case_id") != null ? r.get("case_id").toString() : null,
            ((Number) r.get("cnt")).longValue(),
            r.get("total_val") != null ? r.get("total_val").toString() : "0"
        )).toList();

        List<AssetStatsDTO.SubjectStat> bySubject = jdbcTemplate.queryForList(
            "SELECT subject_id, COUNT(*) as cnt, COALESCE(SUM(estimated_value),0) as total_val " +
            "FROM tenant_app.case_assets " + baseWhere + " AND subject_id IS NOT NULL GROUP BY subject_id",
            baseParams.toArray()
        ).stream().map(r -> new AssetStatsDTO.SubjectStat(
            r.get("subject_id") != null ? r.get("subject_id").toString() : null,
            ((Number) r.get("cnt")).longValue(),
            r.get("total_val") != null ? r.get("total_val").toString() : "0"
        )).toList();

        return new AssetStatsDTO(byCategory, byCategoryAmount, byControlStatus, byPriority,
                                  byReliability, byCase, bySubject);
    }

    // ══════════════════════════════════════════════
    // 9. 审计日志查询
    // ══════════════════════════════════════════════

    @Transactional(readOnly = true)
    public List<AssetAuditLogDTO> getAuditLogs(String assetId) {
        String tenantId = TenantContextHolder.getTenantId();
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT * FROM tenant_app.asset_audit_logs WHERE asset_id = ?::uuid AND tenant_id = ? " +
            "ORDER BY created_at DESC",
            assetId, tenantId
        );
        return rows.stream().map(r -> new AssetAuditLogDTO(
            objToStr(r.get("id")),
            objToStr(r.get("asset_id")),
            (String) r.get("action_type"),
            jsonbToMap(r.get("old_values")),   // FIX #1: 统一走 jsonbToMap
            jsonbToMap(r.get("new_values")),   // FIX #1: 统一走 jsonbToMap
            (String) r.get("reason"),
            (String) r.get("operator_id"),
            objToStr(r.get("created_at"))
        )).toList();
    }

    // ══════════════════════════════════════════════
    // 校验逻辑
    // ══════════════════════════════════════════════

    private void validateCategoryTree(String level1, String level2, String level3) {
        AssetDictEntity dict1 = dictMapper.selectOne(
            new LambdaQueryWrapper<AssetDictEntity>()
                .eq(AssetDictEntity::getCode, level1).eq(AssetDictEntity::getLevel, 1)
        );
        if (dict1 == null) throw new IllegalArgumentException("无效的一级分类 code: " + level1);

        AssetDictEntity dict2 = dictMapper.selectOne(
            new LambdaQueryWrapper<AssetDictEntity>()
                .eq(AssetDictEntity::getCode, level2).eq(AssetDictEntity::getLevel, 2)
        );
        if (dict2 == null) throw new IllegalArgumentException("无效的二级分类 code: " + level2);
        if (!level1.equals(dict2.getParentCode())) {
            throw new IllegalArgumentException(
                "分类树不一致: level2_code '" + level2 + "' 不属于 level1_code '" + level1 + "'");
        }

        if (level3 != null && !level3.isBlank()) {
            AssetDictEntity dict3 = dictMapper.selectOne(
                new LambdaQueryWrapper<AssetDictEntity>()
                    .eq(AssetDictEntity::getCode, level3).eq(AssetDictEntity::getLevel, 3)
            );
            if (dict3 == null) throw new IllegalArgumentException("无效的三级分类 code: " + level3);
            if (!level2.equals(dict3.getParentCode())) {
                throw new IllegalArgumentException(
                    "分类树不一致: level3_code '" + level3 + "' 不属于 level2_code '" + level2 + "'");
            }
        }
    }

    private void validateOtherPropertyRequiredFields(Map<String, Object> extData) {
        AssetDictEntity otherDict = dictMapper.selectOne(
            new LambdaQueryWrapper<AssetDictEntity>().eq(AssetDictEntity::getCode, OTHER_PROPERTY)
        );
        if (otherDict != null && otherDict.getExtraConfigJson() != null) {
            Map<String, Object> config = jsonbToMap(otherDict.getExtraConfigJson());
            if (config != null) {
                @SuppressWarnings("unchecked")
                List<String> required = (List<String>) config.get("requiredExtFields");
                if (required != null) {
                    for (String field : required) {
                        Object val = extData.get(field);
                        if (val == null || (val instanceof String s && s.isBlank())) {
                            throw new IllegalArgumentException(
                                "其他财产类必填扩展字段缺失: " + field +
                                " (归类说明、建议转入目标类别、线索成熟度、下次核验时间 均为必填)");
                        }
                    }
                }
            }
        }
    }

    // ══════════════════════════════════════════════
    // 内部工具方法
    // ══════════════════════════════════════════════

    /**
     * 通用 JSONB -> Map 转换.
     * 兼容: PGobject, String, Map, null.
     */
    private Map<String, Object> jsonbToMap(Object raw) {
        if (raw == null) return null;

        String json;
        if (raw instanceof String s) {
            json = s;
        } else if (raw instanceof Map) {
            @SuppressWarnings("unchecked")
            Map<String, Object> m = (Map<String, Object>) raw;
            return m;
        } else {
            // org.postgresql.util.PGobject 或其他类型: 调用 toString() 取得 JSON 文本
            json = raw.toString();
        }

        if (json.isBlank()) return null;
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception e) {
            return null;
        }
    }

    private CaseAssetEntity requireAsset(String assetId, String tenantId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT id FROM tenant_app.case_assets WHERE id = ?::uuid AND tenant_id = ? AND is_deleted = false",
            assetId, tenantId
        );
        if (rows.isEmpty()) throw new ResourceNotFoundException("Asset not found: " + assetId);

        CaseAssetEntity entity = assetMapper.selectById(assetId);
        if (entity == null || !tenantId.equals(entity.getTenantId())) {
            throw new ResourceNotFoundException("Asset not found: " + assetId);
        }
        return entity;
    }

    private void saveExtData(String assetId, String tenantId, Map<String, Object> extData) {
        String json;
        try { json = objectMapper.writeValueAsString(extData); } catch (Exception e) { json = "{}"; }

        jdbcTemplate.update(
            "INSERT INTO tenant_app.case_assets_ext (id, tenant_id, asset_id, ext_data) " +
            "VALUES (?::uuid, ?, ?::uuid, ?::jsonb) " +
            "ON CONFLICT (asset_id) DO UPDATE SET ext_data = EXCLUDED.ext_data",
            UUID.randomUUID().toString(), tenantId, assetId, json
        );
    }

    private Map<String, Object> loadExtData(String assetId, String tenantId) {
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            "SELECT ext_data FROM tenant_app.case_assets_ext WHERE asset_id = ?::uuid AND tenant_id = ?",
            assetId, tenantId
        );
        if (rows.isEmpty()) return new HashMap<>();
        Map<String, Object> parsed = jsonbToMap(rows.get(0).get("ext_data"));
        return parsed != null ? new HashMap<>(parsed) : new HashMap<>();
    }

    private void writeAuditLog(String tenantId, String assetId, String actionType,
                                Map<String, Object> oldValues, Map<String, Object> newValues,
                                String reason, String operatorId) {
        String oldJson = null, newJson = null;
        try {
            if (oldValues != null) oldJson = objectMapper.writeValueAsString(oldValues);
            if (newValues != null) newJson = objectMapper.writeValueAsString(newValues);
        } catch (Exception ignored) {}

        jdbcTemplate.update(
            "INSERT INTO tenant_app.asset_audit_logs (id, tenant_id, asset_id, action_type, old_values, new_values, reason, operator_id) " +
            "VALUES (?::uuid, ?, ?::uuid, ?, ?::jsonb, ?::jsonb, ?, ?)",
            UUID.randomUUID().toString(), tenantId, assetId, actionType, oldJson, newJson, reason, operatorId
        );
    }

    private Map<String, String> loadDictNames() {
        List<AssetDictEntity> all = dictMapper.selectList(
            new LambdaQueryWrapper<AssetDictEntity>().eq(AssetDictEntity::getEnabled, true)
        );
        return all.stream().collect(Collectors.toMap(AssetDictEntity::getCode, AssetDictEntity::getName, (a, b) -> a));
    }

    private List<AssetStatsDTO.LabelStat> groupByLabel(String column, String baseWhere, List<Object> baseParams) {
        return jdbcTemplate.queryForList(
            "SELECT " + column + " as label, COUNT(*) as cnt FROM tenant_app.case_assets " +
            baseWhere + " GROUP BY " + column, baseParams.toArray()
        ).stream().map(r -> new AssetStatsDTO.LabelStat(
            (String) r.get("label"), ((Number) r.get("cnt")).longValue()
        )).toList();
    }

    private AssetDetailDTO toDetailDTO(Map<String, Object> r, Map<String, Object> extData, Map<String, String> dictNames) {
        return new AssetDetailDTO(
            objToStr(r.get("id")), objToStr(r.get("case_id")), objToStr(r.get("subject_id")),
            (String) r.get("asset_name"),
            (String) r.get("level1_code"), dictNames.getOrDefault(r.get("level1_code"), (String) r.get("level1_code")),
            (String) r.get("level2_code"), dictNames.getOrDefault(r.get("level2_code"), (String) r.get("level2_code")),
            (String) r.get("level3_code"), dictNames.getOrDefault(r.get("level3_code"), (String) r.get("level3_code")),
            (String) r.get("ownership_status"), (String) r.get("control_status"),
            (String) r.get("clue_reliability"), (String) r.get("liquidity_level"),
            (String) r.get("disposal_priority"),
            r.get("estimated_value") != null ? r.get("estimated_value").toString() : null,
            (String) r.get("currency"), (String) r.get("source_channel"), (String) r.get("source_note"),
            (String) r.get("property_description"), (String) r.get("rights_basis"),
            (String) r.get("holder_name"), (String) r.get("holder_id_no"),
            (String) r.get("related_platform_name"), (String) r.get("related_account_identifier"),
            (String) r.get("status"), extData, (String) r.get("created_by"), (String) r.get("updated_by"),
            objToStr(r.get("created_at")), objToStr(r.get("updated_at"))
        );
    }

    private AssetListItemDTO toListItemDTO(Map<String, Object> r, Map<String, String> dictNames) {
        return new AssetListItemDTO(
            objToStr(r.get("id")), (String) r.get("asset_name"),
            (String) r.get("level1_code"), dictNames.getOrDefault(r.get("level1_code"), (String) r.get("level1_code")),
            (String) r.get("level2_code"), dictNames.getOrDefault(r.get("level2_code"), (String) r.get("level2_code")),
            (String) r.get("level3_code"), dictNames.getOrDefault(r.get("level3_code"), (String) r.get("level3_code")),
            (String) r.get("control_status"), (String) r.get("clue_reliability"),
            (String) r.get("liquidity_level"), (String) r.get("disposal_priority"),
            r.get("estimated_value") != null ? r.get("estimated_value").toString() : null,
            (String) r.get("currency"), objToStr(r.get("case_id")), objToStr(r.get("subject_id")),
            objToStr(r.get("updated_at"))
        );
    }

    private static String objToStr(Object v) { return v != null ? v.toString() : null; }
    private static boolean isNotBlank(String s) { return s != null && !s.isBlank(); }

    private static void requireNotBlank(String v, String fieldName) {
        if (v == null || v.isBlank()) throw new IllegalArgumentException("缺少必填字段: " + fieldName);
    }
}
