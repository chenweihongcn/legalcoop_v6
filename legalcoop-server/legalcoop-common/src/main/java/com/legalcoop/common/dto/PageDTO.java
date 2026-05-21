package com.legalcoop.common.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/**
 * Generic paginated response per docs/14-api-freeze-sheet.md §3.1.
 * { "pageNo": 1, "pageSize": 20, "total": 125, "items": [] }
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record PageDTO<T>(
    int pageNo,
    int pageSize,
    long total,
    List<T> items
) {}
