package com.legalcoop.common.dto.funds.delay;

import java.util.List;

public record DelayExportVO(
    DelayCalcSummaryVO summary,
    String explanationText,
    List<DelayCalcDetailVO> details
) {}
