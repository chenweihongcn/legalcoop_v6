const pg = require('pg');
const p = new pg.Pool({host:'localhost',port:5432,database:'legalcoop',user:'legalcoop',password:'legalcoop'});

async function main() {
  const r1 = await p.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_debts' AND column_name IN ('claim_item_id','rate_ref_type','currency','reset_mode','term_bucket','transition_policy','rate_expression') ORDER BY column_name`);
  console.log('delay_debts:', r1.rows.map(x=>x.column_name).join(', '));

  const r2 = await p.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_calc_runs' AND column_name IN ('input_snapshot_hash','confirmed_by','confirmed_at','rule_snapshot_json','input_snapshot_json')`);
  console.log('calc_runs:', r2.rows.map(x=>x.column_name).join(', '));

  const r3 = await p.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_interest_events' AND column_name IN ('affects_general_interest','affects_overdue_interest','end_date','linked_recovery_event_id')`);
  console.log('interest_events:', r3.rows.map(x=>x.column_name).join(', '));

  const r4 = await p.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_interest_rules' AND column_name IN ('rule_version_mode','settlement_override_json','fx_conversion_policy','general_interest_stop_policy','custom_payment_order_json')`);
  console.log('delay_rules:', r4.rows.map(x=>x.column_name).join(', '));

  const r5 = await p.query(`SELECT column_name FROM information_schema.columns WHERE table_schema='tenant_app' AND table_name='case_delay_calc_lines' AND column_name IN ('rate_ref_type','rate_applied','general_interest_paused','overdue_interest_paused')`);
  console.log('calc_lines:', r5.rows.map(x=>x.column_name).join(', '));

  await p.end();
}
main().catch(e => { console.error(e); process.exit(1); });
