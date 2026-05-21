#!/usr/bin/env node
/**
 * sync_lpr.mjs — 独立的 Tushare LPR 利率同步脚本
 *
 * 用法:
 *   TUSHARE_TOKEN=xxx node sync_lpr.mjs
 *
 * 直连 PostgreSQL, 拉取 Tushare shibor_lpr 数据,
 * 去重（仅保留利率变化点）后写入 platform_app.lpr_rate_effective_history。
 */

import pg from "pg";

const { Pool } = pg;

const TUSHARE_TOKEN = process.env.TUSHARE_TOKEN;
if (!TUSHARE_TOKEN) {
  console.error("❌ 请设置环境变量 TUSHARE_TOKEN");
  process.exit(1);
}

const pool = new Pool({
  host: process.env.PGHOST || "localhost",
  port: parseInt(process.env.PGPORT || "5432", 10),
  database: process.env.PGDATABASE || "legalcoop",
  user: process.env.PGUSER || "legalcoop",
  password: process.env.PGPASSWORD || "legalcoop",
});

async function fetchTushare() {
  console.log("⏳ 请求 Tushare shibor_lpr …");
  const res = await fetch("https://api.tushare.pro", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_name: "shibor_lpr",
      token: TUSHARE_TOKEN,
      params: {},
      fields: "date,1y,5y",
    }),
  });
  const data = await res.json();
  if (data.code !== 0) {
    throw new Error(`Tushare error: ${data.msg || JSON.stringify(data)}`);
  }
  return data.data;
}

function dedup(tsData) {
  const fields = tsData.fields || [];
  const items = tsData.items || [];
  const dateIdx = fields.indexOf("date");
  const lpr1yIdx = fields.indexOf("1y") !== -1 ? fields.indexOf("1y") : fields.indexOf("lpr_1y");
  const lpr5yIdx = fields.indexOf("5y") !== -1 ? fields.indexOf("5y") : fields.indexOf("lpr_5y");

  // Sort ascending by date
  const sorted = items.slice().sort((a, b) => (a[dateIdx] || "").localeCompare(b[dateIdx] || ""));

  const changes = [];
  let prev1y = null;
  let prev5y = null;

  for (const row of sorted) {
    const d = row[dateIdx];
    if (!d) continue;
    const effDate = d.slice(0, 4) + "-" + d.slice(4, 6) + "-" + d.slice(6, 8);
    const v1y = row[lpr1yIdx];
    const v5y = row[lpr5yIdx];

    if (v1y != null && v1y !== prev1y) {
      changes.push({
        id: `LPR-1Y-${d}`,
        product: "1Y",
        effectiveDate: effDate,
        rateValue: v1y / 100,  // Tushare returns percentage, we store decimal
        source: "TUSHARE",
        sourceDate: effDate,
      });
      prev1y = v1y;
    }
    if (v5y != null && v5y !== prev5y) {
      changes.push({
        id: `LPR-5Y-${d}`,
        product: "5Y",
        effectiveDate: effDate,
        rateValue: v5y / 100,
        source: "TUSHARE",
        sourceDate: effDate,
      });
      prev5y = v5y;
    }
  }

  return { rawCount: items.length, changes };
}

async function syncToDB(changes) {
  const client = await pool.connect();
  let inserted = 0;
  let updated = 0;
  try {
    for (const ch of changes) {
      const r = await client.query(
        `INSERT INTO platform_app.lpr_rate_effective_history
           (id, product, rate, effective_date, source, source_date)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (product, effective_date)
         DO UPDATE SET rate = EXCLUDED.rate, source = EXCLUDED.source, source_date = EXCLUDED.source_date, updated_at = NOW(), id = EXCLUDED.id
         RETURNING (xmax = 0) AS is_insert`,
        [ch.id, ch.product, ch.rateValue, ch.effectiveDate, ch.source, ch.sourceDate]
      );
      if (r.rows[0]?.is_insert) inserted++;
      else updated++;
    }
  } finally {
    client.release();
  }
  return { inserted, updated };
}

async function main() {
  try {
    const tsData = await fetchTushare();
    const { rawCount, changes } = dedup(tsData);

    console.log(`📊 Tushare 返回 ${rawCount} 行原始数据`);
    console.log(`📉 去重后保留 ${changes.length} 个利率变化点 (1Y: ${changes.filter(c => c.product === "1Y").length}, 5Y: ${changes.filter(c => c.product === "5Y").length})`);

    const result = await syncToDB(changes);
    console.log(`✅ 写入完成: 新增 ${result.inserted} 条, 更新 ${result.updated} 条, 保留 ${changes.length - result.inserted - result.updated} 条`);
  } catch (e) {
    console.error("❌", e.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
