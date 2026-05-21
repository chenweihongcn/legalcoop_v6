package com.legalcoop.common.dto.assets;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * Aggregated statistics response.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record AssetStatsDTO(
    List<CategoryStat> byCategory,
    List<CategoryStat> byCategoryAmount,
    List<LabelStat> byControlStatus,
    List<LabelStat> byDisposalPriority,
    List<LabelStat> byClueReliability,
    List<CaseStat> byCase,
    List<SubjectStat> bySubject
) {
    public record CategoryStat(String code, String name, long count, String totalAmount) {}
    public record LabelStat(String label, long count) {}
    public record CaseStat(String caseId, long assetCount, String totalAmount) {}
    public record SubjectStat(String subjectId, long assetCount, String totalAmount) {}
}
