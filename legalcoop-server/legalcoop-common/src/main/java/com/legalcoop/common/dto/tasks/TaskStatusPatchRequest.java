package com.legalcoop.common.dto.tasks;

public record TaskStatusPatchRequest(
    String status,
    String comment
) {}
