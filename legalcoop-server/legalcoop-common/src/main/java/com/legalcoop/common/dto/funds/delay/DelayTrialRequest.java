package com.legalcoop.common.dto.funds.delay;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

public record DelayTrialRequest(@NotNull LocalDate asOfDate) {}
