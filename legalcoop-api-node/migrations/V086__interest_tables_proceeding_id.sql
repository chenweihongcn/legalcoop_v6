-- V086: 为利息计算相关表添加 proceeding_id 列
-- 支持将利息计算从 case 维度迁移到 proceeding 维度
-- 过渡期内 proceeding_id 可为 NULL（向后兼容）

-- ═══════════════════════════════════════
-- 1. case_interest_calc_runs + proceeding_id
-- ═══════════════════════════════════════
DO $$ BEGIN
    IF to_regclass('tenant_app.case_interest_calc_runs') IS NULL THEN
        RAISE NOTICE 'V086: tenant_app.case_interest_calc_runs missing, skip';
    ELSE
        BEGIN
            EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_runs ADD COLUMN proceeding_id VARCHAR(40)';
        EXCEPTION WHEN duplicate_column THEN
            RAISE NOTICE 'V086: case_interest_calc_runs.proceeding_id already exists';
        END;
    END IF;
END $$;

-- ═══════════════════════════════════════
-- 2. case_interest_calc_run_lines + proceeding_id
-- ═══════════════════════════════════════
DO $$ BEGIN
    IF to_regclass('tenant_app.case_interest_calc_run_lines') IS NULL THEN
        RAISE NOTICE 'V086: tenant_app.case_interest_calc_run_lines missing, skip';
    ELSE
        BEGIN
            EXECUTE 'ALTER TABLE tenant_app.case_interest_calc_run_lines ADD COLUMN proceeding_id VARCHAR(40)';
        EXCEPTION WHEN duplicate_column THEN
            RAISE NOTICE 'V086: case_interest_calc_run_lines.proceeding_id already exists';
        END;
    END IF;
END $$;

-- ═══════════════════════════════════════
-- 3. case_delay_interest_rules + proceeding_id
-- ═══════════════════════════════════════
DO $$ BEGIN
    IF to_regclass('tenant_app.case_delay_interest_rules') IS NULL THEN
        RAISE NOTICE 'V086: tenant_app.case_delay_interest_rules missing, skip';
    ELSE
        BEGIN
            EXECUTE 'ALTER TABLE tenant_app.case_delay_interest_rules ADD COLUMN proceeding_id VARCHAR(40)';
        EXCEPTION WHEN duplicate_column THEN
            RAISE NOTICE 'V086: case_delay_interest_rules.proceeding_id already exists';
        END;
    END IF;
END $$;

-- ═══════════════════════════════════════
-- 4. case_claim_items + proceeding_id
-- ═══════════════════════════════════════
DO $$ BEGIN
    IF to_regclass('tenant_app.case_claim_items') IS NULL THEN
        RAISE NOTICE 'V086: tenant_app.case_claim_items missing, skip';
    ELSE
        BEGIN
            EXECUTE 'ALTER TABLE tenant_app.case_claim_items ADD COLUMN proceeding_id VARCHAR(40)';
        EXCEPTION WHEN duplicate_column THEN
            RAISE NOTICE 'V086: case_claim_items.proceeding_id already exists';
        END;
    END IF;
END $$;

-- ═══════════════════════════════════════
-- 5. case_fund_transactions + proceeding_id
-- ═══════════════════════════════════════
DO $$ BEGIN
    IF to_regclass('tenant_app.case_fund_transactions') IS NULL THEN
        RAISE NOTICE 'V086: tenant_app.case_fund_transactions missing, skip';
    ELSE
        BEGIN
            EXECUTE 'ALTER TABLE tenant_app.case_fund_transactions ADD COLUMN proceeding_id VARCHAR(40)';
        EXCEPTION WHEN duplicate_column THEN
            RAISE NOTICE 'V086: case_fund_transactions.proceeding_id already exists';
        END;
    END IF;
END $$;

-- ═══════════════════════════════════════
-- 6. case_fund_allocations + proceeding_id
-- ═══════════════════════════════════════
DO $$ BEGIN
    IF to_regclass('tenant_app.case_fund_allocations') IS NULL THEN
        RAISE NOTICE 'V086: tenant_app.case_fund_allocations missing, skip';
    ELSE
        BEGIN
            EXECUTE 'ALTER TABLE tenant_app.case_fund_allocations ADD COLUMN proceeding_id VARCHAR(40)';
        EXCEPTION WHEN duplicate_column THEN
            RAISE NOTICE 'V086: case_fund_allocations.proceeding_id already exists';
        END;
    END IF;
END $$;

-- ═══════════════════════════════════════
-- 7. 索引（在 proceeding_id 上便于查询）
-- ═══════════════════════════════════════
DO $$ BEGIN
    IF to_regclass('tenant_app.case_interest_calc_runs') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_calc_runs_proceeding ON tenant_app.case_interest_calc_runs(proceeding_id) WHERE proceeding_id IS NOT NULL';
    END IF;

    IF to_regclass('tenant_app.case_interest_calc_run_lines') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_calc_lines_proceeding ON tenant_app.case_interest_calc_run_lines(proceeding_id) WHERE proceeding_id IS NOT NULL';
    END IF;

    IF to_regclass('tenant_app.case_delay_interest_rules') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_delay_rules_proceeding ON tenant_app.case_delay_interest_rules(proceeding_id) WHERE proceeding_id IS NOT NULL';
    END IF;

    IF to_regclass('tenant_app.case_claim_items') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_claim_items_proceeding ON tenant_app.case_claim_items(proceeding_id) WHERE proceeding_id IS NOT NULL';
    END IF;

    IF to_regclass('tenant_app.case_fund_transactions') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_fund_txn_proceeding ON tenant_app.case_fund_transactions(proceeding_id) WHERE proceeding_id IS NOT NULL';
    END IF;

    IF to_regclass('tenant_app.case_fund_allocations') IS NOT NULL THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_fund_alloc_proceeding ON tenant_app.case_fund_allocations(proceeding_id) WHERE proceeding_id IS NOT NULL';
    END IF;
END $$;

-- ═══════════════════════════════════════
-- 8. 回填：将现有记录的 proceeding_id 指向各案件的主程序分支
-- ═══════════════════════════════════════
DO $$ BEGIN
        IF to_regclass('tenant_app.proceedings') IS NOT NULL THEN
                IF to_regclass('tenant_app.case_interest_calc_runs') IS NOT NULL THEN
                        EXECUTE $sql$
                                UPDATE tenant_app.case_interest_calc_runs r
                                SET proceeding_id = p.id
                                FROM tenant_app.proceedings p
                                WHERE p.case_id = r.case_id AND p.tenant_id = r.tenant_id AND p.is_primary = TRUE
                                    AND r.proceeding_id IS NULL
                        $sql$;
                END IF;

                IF to_regclass('tenant_app.case_interest_calc_run_lines') IS NOT NULL
                     AND to_regclass('tenant_app.case_interest_calc_runs') IS NOT NULL THEN
                        EXECUTE $sql$
                                UPDATE tenant_app.case_interest_calc_run_lines l
                                SET proceeding_id = p.id
                                FROM tenant_app.proceedings p,
                                         tenant_app.case_interest_calc_runs r
                                WHERE p.case_id = r.case_id AND p.tenant_id = r.tenant_id AND p.is_primary = TRUE
                                    AND r.id = l.run_id
                                    AND l.proceeding_id IS NULL
                        $sql$;
                END IF;

                IF to_regclass('tenant_app.case_delay_interest_rules') IS NOT NULL THEN
                        EXECUTE $sql$
                                UPDATE tenant_app.case_delay_interest_rules d
                                SET proceeding_id = p.id
                                FROM tenant_app.proceedings p
                                WHERE p.case_id = d.case_id AND p.tenant_id = d.tenant_id AND p.is_primary = TRUE
                                    AND d.proceeding_id IS NULL
                        $sql$;
                END IF;

                IF to_regclass('tenant_app.case_claim_items') IS NOT NULL THEN
                        EXECUTE $sql$
                                UPDATE tenant_app.case_claim_items ci
                                SET proceeding_id = p.id
                                FROM tenant_app.proceedings p
                                WHERE p.case_id = ci.case_id AND p.tenant_id = ci.tenant_id AND p.is_primary = TRUE
                                    AND ci.proceeding_id IS NULL
                        $sql$;
                END IF;

                IF to_regclass('tenant_app.case_fund_transactions') IS NOT NULL THEN
                        EXECUTE $sql$
                                UPDATE tenant_app.case_fund_transactions ft
                                SET proceeding_id = p.id
                                FROM tenant_app.proceedings p
                                WHERE p.case_id = ft.case_id AND p.tenant_id = ft.tenant_id AND p.is_primary = TRUE
                                    AND ft.proceeding_id IS NULL
                        $sql$;
                END IF;

                IF to_regclass('tenant_app.case_fund_allocations') IS NOT NULL
                     AND to_regclass('tenant_app.case_fund_transactions') IS NOT NULL THEN
                        EXECUTE $sql$
                                UPDATE tenant_app.case_fund_allocations fa
                                SET proceeding_id = p.id
                                FROM tenant_app.proceedings p,
                                         tenant_app.case_fund_transactions ft
                                WHERE p.case_id = ft.case_id AND p.tenant_id = ft.tenant_id AND p.is_primary = TRUE
                                    AND ft.id = fa.transaction_id
                                    AND fa.proceeding_id IS NULL
                        $sql$;
                END IF;

                RAISE NOTICE 'V086: backfilled proceeding_id on interest/fund tables';
        ELSE
                RAISE NOTICE 'V086: proceedings table missing, skip backfill';
        END IF;

EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'V086: backfill partial: %', SQLERRM;
END $$;
