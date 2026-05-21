package com.legalcoop.common.dto.tasks;

public record TaskMySummaryDTO(
    int todayTodo,
    int weekDue,
    int overdue,
    int pendingApproval,
    int returnedForFix,
    int totalReminder
) {}
