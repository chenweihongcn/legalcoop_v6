package com.legalcoop.tenant.service.delay;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * 利率指数查表服务 — 查询 platform_app.interest_rate_index_entries
 * 返回指定 indexCode 在 [from, to) 区间内的分段利率列表。
 */
@Component
public class RateIndexLookup {

    private final JdbcTemplate jdbcTemplate;

    public RateIndexLookup(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /**
     * 查询指定利率指数在日期区间内的所有变化点，构造分段列表。
     *
     * @param indexCode  利率指数代码 (LPR_1Y, LPR_5Y, PBOC_BENCHMARK, ...)
     * @param from       起算日（含）
     * @param to         截止日（不含）
     * @return 连续覆盖 [from, to) 的分段列表；如果 DB 无数据则返回空列表
     */
    public List<RateSegment> resolveSegments(String indexCode, LocalDate from, LocalDate to) {
        if (from == null || to == null || !to.isAfter(from) || indexCode == null) {
            return List.of();
        }

        // 取 ≤ to 的所有利率点（含 from 之前最近一条，用于确定区间起始利率）
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            """
            SELECT effective_date, rate_value
            FROM platform_app.interest_rate_index_entries
            WHERE index_code = ? AND effective_date <= ?
            ORDER BY effective_date ASC
            """,
            indexCode, to
        );

        if (rows.isEmpty()) {
            return List.of();
        }

        // 找到 from 之前最近的利率（作为初始适用利率）
        BigDecimal currentRate = null;
        List<RateChangePoint> changePoints = new ArrayList<>();

        for (Map<String, Object> row : rows) {
            LocalDate effDate = extractDate(row.get("effective_date"));
            BigDecimal rateValue = extractDecimal(row.get("rate_value"));
            if (effDate == null || rateValue == null) continue;

            if (!effDate.isAfter(from)) {
                // 在 from 之前或当天 → 更新初始利率
                currentRate = rateValue;
            }
            if (effDate.isAfter(from) && effDate.isBefore(to)) {
                // 在区间内的变化点
                changePoints.add(new RateChangePoint(effDate, rateValue));
            }
        }

        if (currentRate == null) {
            // 区间起始日之前没有利率数据，取区间内第一个
            if (changePoints.isEmpty()) return List.of();
            // 从第一个变化点开始
            RateChangePoint first = changePoints.remove(0);
            currentRate = first.rate;
            from = first.date;
        }

        List<RateSegment> segments = new ArrayList<>();
        LocalDate segStart = from;

        for (RateChangePoint cp : changePoints) {
            if (cp.date.isAfter(segStart)) {
                segments.add(new RateSegment(segStart, cp.date, currentRate));
            }
            segStart = cp.date;
            currentRate = cp.rate;
        }

        // 末段
        if (segStart.isBefore(to)) {
            segments.add(new RateSegment(segStart, to, currentRate));
        }

        return segments;
    }

    /**
     * 查询指定日期适用的利率值（取 effective_date ≤ date 的最近一条）。
     * 用于 resetMode=NONE 模式下锁定起算日利率。
     */
    public BigDecimal rateAt(String indexCode, LocalDate date) {
        if (indexCode == null || date == null) return null;
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
            """
            SELECT rate_value
            FROM platform_app.interest_rate_index_entries
            WHERE index_code = ? AND effective_date <= ?
            ORDER BY effective_date DESC
            LIMIT 1
            """,
            indexCode, date
        );
        if (rows.isEmpty()) return null;
        return extractDecimal(rows.get(0).get("rate_value"));
    }

    private LocalDate extractDate(Object val) {
        if (val instanceof LocalDate ld) return ld;
        if (val instanceof java.sql.Date sd) return sd.toLocalDate();
        if (val instanceof java.util.Date d) return new java.sql.Date(d.getTime()).toLocalDate();
        if (val instanceof String s) return LocalDate.parse(s.substring(0, Math.min(10, s.length())));
        return null;
    }

    private BigDecimal extractDecimal(Object val) {
        if (val instanceof BigDecimal bd) return bd;
        if (val instanceof Number n) return BigDecimal.valueOf(n.doubleValue());
        if (val instanceof String s) return new BigDecimal(s);
        return null;
    }

    /**
     * 利率分段：[from, to) 区间内适用年利率 annualRate（小数）
     */
    public record RateSegment(LocalDate from, LocalDate to, BigDecimal annualRate) {}

    private record RateChangePoint(LocalDate date, BigDecimal rate) {}
}
