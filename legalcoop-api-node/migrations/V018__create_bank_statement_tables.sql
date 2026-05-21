-- V018__create_bank_statement_tables.sql
-- NOTE:
-- This migration is intentionally a no-op.
-- The bank statement schema is formally created in V019__fix_bank_statement_schema.sql,
-- which drops/recreates the tables in tenant_app with the correct tenant model and RLS rules.

DO $$
BEGIN
    RAISE NOTICE 'V018 skipped; schema will be created by V019';
END
$$;
