-- =====================================================================
-- V20260310_1000__create_schemas.sql
-- Create the three schemas per docs/12-database-design-specification.md §3
-- =====================================================================

CREATE SCHEMA IF NOT EXISTS platform_app;
CREATE SCHEMA IF NOT EXISTS tenant_app;
CREATE SCHEMA IF NOT EXISTS ops_app;
