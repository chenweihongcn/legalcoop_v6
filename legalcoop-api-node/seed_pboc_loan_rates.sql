-- PBOC贷款基准利率种子数据（2000年1月至2019年8月19日）
-- 来源：中国人民银行历次基准利率调整公告
-- 五档：6个月以内、1年以内、1-3年、3-5年、5年以上
-- rate_value 为年化利率小数形式（如 0.0531 = 5.31%）

-- 先清理已有PBOC贷款基准利率数据
DELETE FROM platform_app.interest_rate_index_entries
WHERE index_code IN ('PBOC_LOAN_6M','PBOC_LOAN_1Y','PBOC_LOAN_1_3Y','PBOC_LOAN_3_5Y','PBOC_LOAN_5Y_PLUS');

-- ═══ 2000-02-02 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2000-02-02', 0.0580, 'PBOC 2000-02-02'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2000-02-02', 0.0580, 'PBOC 2000-02-02'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2000-02-02', 0.0580, 'PBOC 2000-02-02'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2000-02-02', 0.0580, 'PBOC 2000-02-02'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2000-02-02', 0.0580, 'PBOC 2000-02-02');

-- ═══ 2002-02-21 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2002-02-21', 0.0504, 'PBOC 2002-02-21'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2002-02-21', 0.0531, 'PBOC 2002-02-21'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2002-02-21', 0.0549, 'PBOC 2002-02-21'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2002-02-21', 0.0558, 'PBOC 2002-02-21'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2002-02-21', 0.0576, 'PBOC 2002-02-21');

-- ═══ 2004-10-29 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2004-10-29', 0.0522, 'PBOC 2004-10-29'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2004-10-29', 0.0558, 'PBOC 2004-10-29'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2004-10-29', 0.0571, 'PBOC 2004-10-29'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2004-10-29', 0.0580, 'PBOC 2004-10-29'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2004-10-29', 0.0604, 'PBOC 2004-10-29');

-- ═══ 2006-04-28 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2006-04-28', 0.0530, 'PBOC 2006-04-28'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2006-04-28', 0.0585, 'PBOC 2006-04-28'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2006-04-28', 0.0604, 'PBOC 2006-04-28'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2006-04-28', 0.0612, 'PBOC 2006-04-28'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2006-04-28', 0.0639, 'PBOC 2006-04-28');

-- ═══ 2006-08-19 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2006-08-19', 0.0540, 'PBOC 2006-08-19'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2006-08-19', 0.0612, 'PBOC 2006-08-19'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2006-08-19', 0.0630, 'PBOC 2006-08-19'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2006-08-19', 0.0639, 'PBOC 2006-08-19'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2006-08-19', 0.0660, 'PBOC 2006-08-19');

-- ═══ 2007-03-18 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2007-03-18', 0.0557, 'PBOC 2007-03-18'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2007-03-18', 0.0639, 'PBOC 2007-03-18'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2007-03-18', 0.0657, 'PBOC 2007-03-18'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2007-03-18', 0.0666, 'PBOC 2007-03-18'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2007-03-18', 0.0684, 'PBOC 2007-03-18');

-- ═══ 2007-05-19 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2007-05-19', 0.0575, 'PBOC 2007-05-19'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2007-05-19', 0.0657, 'PBOC 2007-05-19'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2007-05-19', 0.0675, 'PBOC 2007-05-19'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2007-05-19', 0.0684, 'PBOC 2007-05-19'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2007-05-19', 0.0702, 'PBOC 2007-05-19');

-- ═══ 2007-07-21 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2007-07-21', 0.0585, 'PBOC 2007-07-21'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2007-07-21', 0.0667, 'PBOC 2007-07-21'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2007-07-21', 0.0685, 'PBOC 2007-07-21'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2007-07-21', 0.0694, 'PBOC 2007-07-21'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2007-07-21', 0.0720, 'PBOC 2007-07-21');

-- ═══ 2007-08-22 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2007-08-22', 0.0603, 'PBOC 2007-08-22'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2007-08-22', 0.0685, 'PBOC 2007-08-22'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2007-08-22', 0.0703, 'PBOC 2007-08-22'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2007-08-22', 0.0712, 'PBOC 2007-08-22'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2007-08-22', 0.0738, 'PBOC 2007-08-22');

-- ═══ 2007-09-15 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2007-09-15', 0.0621, 'PBOC 2007-09-15'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2007-09-15', 0.0703, 'PBOC 2007-09-15'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2007-09-15', 0.0721, 'PBOC 2007-09-15'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2007-09-15', 0.0730, 'PBOC 2007-09-15'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2007-09-15', 0.0756, 'PBOC 2007-09-15');

-- ═══ 2007-12-21 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2007-12-21', 0.0648, 'PBOC 2007-12-21'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2007-12-21', 0.0747, 'PBOC 2007-12-21'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2007-12-21', 0.0756, 'PBOC 2007-12-21'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2007-12-21', 0.0774, 'PBOC 2007-12-21'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2007-12-21', 0.0783, 'PBOC 2007-12-21');

-- ═══ 2008-09-16 调整（降息周期开始）═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2008-09-16', 0.0621, 'PBOC 2008-09-16'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2008-09-16', 0.0720, 'PBOC 2008-09-16'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2008-09-16', 0.0729, 'PBOC 2008-09-16'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2008-09-16', 0.0747, 'PBOC 2008-09-16'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2008-09-16', 0.0756, 'PBOC 2008-09-16');

-- ═══ 2008-10-09 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2008-10-09', 0.0593, 'PBOC 2008-10-09'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2008-10-09', 0.0693, 'PBOC 2008-10-09'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2008-10-09', 0.0702, 'PBOC 2008-10-09'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2008-10-09', 0.0720, 'PBOC 2008-10-09'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2008-10-09', 0.0729, 'PBOC 2008-10-09');

-- ═══ 2008-10-30 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2008-10-30', 0.0566, 'PBOC 2008-10-30'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2008-10-30', 0.0666, 'PBOC 2008-10-30'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2008-10-30', 0.0674, 'PBOC 2008-10-30'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2008-10-30', 0.0692, 'PBOC 2008-10-30'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2008-10-30', 0.0702, 'PBOC 2008-10-30');

-- ═══ 2008-11-27 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2008-11-27', 0.0504, 'PBOC 2008-11-27'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2008-11-27', 0.0558, 'PBOC 2008-11-27'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2008-11-27', 0.0566, 'PBOC 2008-11-27'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2008-11-27', 0.0584, 'PBOC 2008-11-27'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2008-11-27', 0.0594, 'PBOC 2008-11-27');

-- ═══ 2008-12-23 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2008-12-23', 0.0468, 'PBOC 2008-12-23'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2008-12-23', 0.0531, 'PBOC 2008-12-23'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2008-12-23', 0.0540, 'PBOC 2008-12-23'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2008-12-23', 0.0557, 'PBOC 2008-12-23'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2008-12-23', 0.0594, 'PBOC 2008-12-23');

-- ═══ 2010-10-20 调整（加息周期）═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2010-10-20', 0.0486, 'PBOC 2010-10-20'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2010-10-20', 0.0556, 'PBOC 2010-10-20'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2010-10-20', 0.0560, 'PBOC 2010-10-20'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2010-10-20', 0.0596, 'PBOC 2010-10-20'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2010-10-20', 0.0614, 'PBOC 2010-10-20');

-- ═══ 2010-12-26 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2010-12-26', 0.0510, 'PBOC 2010-12-26'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2010-12-26', 0.0581, 'PBOC 2010-12-26'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2010-12-26', 0.0590, 'PBOC 2010-12-26'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2010-12-26', 0.0620, 'PBOC 2010-12-26'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2010-12-26', 0.0640, 'PBOC 2010-12-26');

-- ═══ 2011-02-09 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2011-02-09', 0.0530, 'PBOC 2011-02-09'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2011-02-09', 0.0606, 'PBOC 2011-02-09'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2011-02-09', 0.0610, 'PBOC 2011-02-09'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2011-02-09', 0.0645, 'PBOC 2011-02-09'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2011-02-09', 0.0660, 'PBOC 2011-02-09');

-- ═══ 2011-04-06 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2011-04-06', 0.0555, 'PBOC 2011-04-06'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2011-04-06', 0.0631, 'PBOC 2011-04-06'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2011-04-06', 0.0640, 'PBOC 2011-04-06'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2011-04-06', 0.0665, 'PBOC 2011-04-06'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2011-04-06', 0.0680, 'PBOC 2011-04-06');

-- ═══ 2011-07-07 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2011-07-07', 0.0580, 'PBOC 2011-07-07'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2011-07-07', 0.0656, 'PBOC 2011-07-07'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2011-07-07', 0.0665, 'PBOC 2011-07-07'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2011-07-07', 0.0690, 'PBOC 2011-07-07'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2011-07-07', 0.0705, 'PBOC 2011-07-07');

-- ═══ 2012-06-08 调整（降息周期）═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2012-06-08', 0.0555, 'PBOC 2012-06-08'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2012-06-08', 0.0631, 'PBOC 2012-06-08'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2012-06-08', 0.0640, 'PBOC 2012-06-08'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2012-06-08', 0.0665, 'PBOC 2012-06-08'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2012-06-08', 0.0680, 'PBOC 2012-06-08');

-- ═══ 2012-07-06 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2012-07-06', 0.0530, 'PBOC 2012-07-06'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2012-07-06', 0.0600, 'PBOC 2012-07-06'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2012-07-06', 0.0615, 'PBOC 2012-07-06'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2012-07-06', 0.0640, 'PBOC 2012-07-06'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2012-07-06', 0.0655, 'PBOC 2012-07-06');

-- ═══ 2014-11-22 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2014-11-22', 0.0510, 'PBOC 2014-11-22'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2014-11-22', 0.0560, 'PBOC 2014-11-22'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2014-11-22', 0.0600, 'PBOC 2014-11-22'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2014-11-22', 0.0600, 'PBOC 2014-11-22'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2014-11-22', 0.0615, 'PBOC 2014-11-22');

-- ═══ 2015-03-01 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2015-03-01', 0.0485, 'PBOC 2015-03-01'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2015-03-01', 0.0535, 'PBOC 2015-03-01'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2015-03-01', 0.0575, 'PBOC 2015-03-01'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2015-03-01', 0.0575, 'PBOC 2015-03-01'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2015-03-01', 0.0590, 'PBOC 2015-03-01');

-- ═══ 2015-05-11 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2015-05-11', 0.0460, 'PBOC 2015-05-11'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2015-05-11', 0.0510, 'PBOC 2015-05-11'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2015-05-11', 0.0550, 'PBOC 2015-05-11'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2015-05-11', 0.0550, 'PBOC 2015-05-11'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2015-05-11', 0.0565, 'PBOC 2015-05-11');

-- ═══ 2015-06-28 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2015-06-28', 0.0435, 'PBOC 2015-06-28'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2015-06-28', 0.0485, 'PBOC 2015-06-28'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2015-06-28', 0.0525, 'PBOC 2015-06-28'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2015-06-28', 0.0525, 'PBOC 2015-06-28'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2015-06-28', 0.0540, 'PBOC 2015-06-28');

-- ═══ 2015-08-26 调整 ═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2015-08-26', 0.0410, 'PBOC 2015-08-26'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2015-08-26', 0.0460, 'PBOC 2015-08-26'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2015-08-26', 0.0500, 'PBOC 2015-08-26'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2015-08-26', 0.0500, 'PBOC 2015-08-26'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2015-08-26', 0.0515, 'PBOC 2015-08-26');

-- ═══ 2015-10-24 调整（最后一次调整，一直持续到2019.08.20 LPR改革）═══
INSERT INTO platform_app.interest_rate_index_entries (id, index_code, effective_date, rate_value, source_label) VALUES
(gen_random_uuid(), 'PBOC_LOAN_6M',      '2015-10-24', 0.0435, 'PBOC 2015-10-24'),
(gen_random_uuid(), 'PBOC_LOAN_1Y',      '2015-10-24', 0.0435, 'PBOC 2015-10-24'),
(gen_random_uuid(), 'PBOC_LOAN_1_3Y',    '2015-10-24', 0.0475, 'PBOC 2015-10-24'),
(gen_random_uuid(), 'PBOC_LOAN_3_5Y',    '2015-10-24', 0.0475, 'PBOC 2015-10-24'),
(gen_random_uuid(), 'PBOC_LOAN_5Y_PLUS', '2015-10-24', 0.0490, 'PBOC 2015-10-24');
