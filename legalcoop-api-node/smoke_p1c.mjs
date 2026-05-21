// P1-C smoke test: Collab gates + Deadline suggestion engine
import { NodeSSH } from 'node-ssh';
const BASE = 'https://legalcoop.cn';
let TOKEN = '', CASE_ID = '', pass = 0, fail = 0;

async function api(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (TOKEN) opts.headers['Authorization'] = `Bearer ${TOKEN}`;
  if (body) opts.body = JSON.stringify(body);
  const r = await fetch(BASE + path, opts);
  return r.json();
}
function ok(name) { pass++; console.log(`  OK ${name}`) }
function fa(name, detail) { fail++; console.log(`  FAIL ${name}: ${JSON.stringify(detail).slice(0,200)}`) }

// 1. Login
const login = await api('POST', '/api/auth/login', { username: 'admin.liangjian', password: 'admin123' });
if (login.accessToken) {
  TOKEN = login.accessToken; ok('Login');
} else {
  fa('Login', login); process.exit(1);
}

// 2. Get a case
const cases = await api('GET', '/api/tenant/cases?page=1&pageSize=1');
CASE_ID = cases?.data?.items?.[0]?.id;
if (CASE_ID) {
  ok(`Got case ${CASE_ID}`);
} else {
  fa('Get case', cases); process.exit(1);
}

// 3. GET stage-guidance — should now include collabGateProgress
const guidance = await api('GET', `/api/tenant/cases/${CASE_ID}/stage-guidance`);
if (guidance?.data?.collabGateProgress !== undefined) {
  ok(`Stage guidance has collabGateProgress (hasRules=${guidance.data.collabGateProgress?.hasRules}, items=${guidance.data.collabGateProgress?.items?.length || 0})`)
} else {
  fa('Stage guidance collabGateProgress', guidance?.data)
}

// 4. GET collab-gate-rules
const gateRules = await api('GET', '/api/tenant/collab-gate-rules');
if (gateRules?.data?.items?.length > 0) {
  ok(`Collab gate rules: ${gateRules.data.items.length} rules`)
} else {
  fa('Collab gate rules', gateRules)
}

// 5. GET deadline-suggestion-rules
const dlRules = await api('GET', '/api/tenant/deadline-suggestion-rules');
if (dlRules?.data?.items?.length > 0) {
  ok(`Deadline suggestion rules: ${dlRules.data.items.length} rules`)
} else {
  fa('Deadline suggestion rules', dlRules)
}

// 6. GET deadline-suggestions?category=JUDGE
const dlJudge = await api('GET', '/api/tenant/deadline-suggestions?category=JUDGE');
if (dlJudge?.data?.items?.length > 0) {
  ok(`Deadline suggestions for JUDGE: ${dlJudge.data.items.length} items`)
} else {
  fa('Deadline suggestions JUDGE', dlJudge)
}

// 7. GET deadline-suggestions?category=AGENCY&resultStatus=COMPLETED
const dlAgency = await api('GET', '/api/tenant/deadline-suggestions?category=AGENCY&resultStatus=COMPLETED');
if (dlAgency?.data?.items?.length > 0) {
  ok(`Deadline suggestions AGENCY+COMPLETED: ${dlAgency.data.items.length} items`)
} else {
  fa('Deadline suggestions AGENCY+COMPLETED', dlAgency)
}

// 8. GET deadline-suggestions?category=PARTY&resultStatus=FOLLOW_UP
const dlParty = await api('GET', '/api/tenant/deadline-suggestions?category=PARTY&resultStatus=FOLLOW_UP');
if (dlParty?.data?.items?.length > 0) {
  ok(`Deadline suggestions PARTY+FOLLOW_UP: ${dlParty.data.items.length} items`)
} else {
  fa('Deadline suggestions PARTY+FOLLOW_UP', dlParty)
}

// 9. Create collab (JUDGE + COMPLETED) → response should include deadlineSuggestions
const createJudge = await api('POST', `/api/tenant/cases/${CASE_ID}/collaborations`, {
  category: 'JUDGE', type: 'PHONE', title: 'P1C 冒烟-法官电话',
  content: '确认执行立案进度', resultStatus: 'COMPLETED'
});
if (createJudge?.data?.collabId) {
  const dlCount = createJudge.data.deadlineSuggestions?.length || 0;
  if (dlCount > 0) {
    ok(`Create JUDGE collab → ${dlCount} deadline suggestions (e.g. ${createJudge.data.deadlineSuggestions[0]?.deadlineName})`)
  } else {
    fa('Create JUDGE collab - no deadline suggestions', createJudge.data)
  }
} else {
  fa('Create JUDGE collab', createJudge)
}

// 10. Create collab (PARTY + FOLLOW_UP) → should get deadline suggestions + auto follow-up
const createParty = await api('POST', `/api/tenant/cases/${CASE_ID}/collaborations`, {
  category: 'PARTY', type: 'PHONE', title: 'P1C 冒烟-当事人电话',
  content: '和解方案沟通', resultStatus: 'FOLLOW_UP'
});
if (createParty?.data?.collabId && createParty.data?.autoFollowUpId) {
  const dlCount = createParty.data.deadlineSuggestions?.length || 0;
  if (dlCount > 0) {
    ok(`Create PARTY+FU collab → autoFollowUp + ${dlCount} deadline suggestions`)
  } else {
    fa('Create PARTY+FU collab - no deadline suggestions', createParty.data)
  }
} else {
  fa('Create PARTY+FU collab', createParty)
}

// 11. Verify stage guidance again — collabGateProgress should reflect new counts
const guidance2 = await api('GET', `/api/tenant/cases/${CASE_ID}/stage-guidance`);
const cgp = guidance2?.data?.collabGateProgress;
if (cgp) {
  const judgeItems = (cgp.items || []).filter(i => i.category === 'JUDGE');
  if (judgeItems.length > 0 && judgeItems[0].currentCount > 0) {
    ok(`Guidance updated: JUDGE count=${judgeItems[0].currentCount}`)
  } else if (cgp.hasRules === false) {
    ok('Guidance: no collab gate rules for current transition (stage-dependent)')
  } else {
    fa('Guidance JUDGE count not updated', cgp)
  }
} else {
  fa('Guidance2 missing collabGateProgress', guidance2?.data)
}

console.log(`\nP1-C: ${pass} pass, ${fail} fail`);
