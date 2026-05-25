const fs = require('fs');
const path = require('path');

const bundlePath = path.resolve(__dirname, '..', 'vite-config-bundle.mjs');
const src = fs.readFileSync(bundlePath, 'utf8');

const checks = [
  {
    name: 'Unified permission aggregator exists',
    test: /async function buildUserPermissionContext\(/.test(src),
  },
  {
    name: 'Org permission endpoint supports caseId',
    test: /\/api\/tenant\/me\/permissions/.test(src) && /searchParams\.get\("caseId"\)/.test(src),
  },
  {
    name: 'User case role summary endpoint exists',
    test: /handleGetUserCaseRoleSummary/.test(src) && (/case-roles\/summary/.test(src) || /ucrMatch/.test(src)),
  },
  {
    name: 'Case members dynamic role column resolution',
    test: /resolveCaseMemberRoleColumn\(client\)/.test(src) && /\$\{roleColumn\}/.test(src),
  },
  {
    name: 'Case member write supports userId fallback',
    test:
      (/if \(m === "PUT"\)/.test(src) && /if\(!r\.rowCount&&userId\)/.test(src)) ||
      (/async function updateCaseMemberRoleCompat\(/.test(src) && /const memberUserId = String\(userId \|\| ""\)\.trim\(\)/.test(src) && /if \(memberUserId\)/.test(src)),
  },
];

let failed = 0;
for (const c of checks) {
  if (c.test) {
    console.log(`PASS: ${c.name}`);
  } else {
    failed += 1;
    console.error(`FAIL: ${c.name}`);
  }
}

if (failed > 0) {
  console.error(`\nrole-model-compat-gate failed (${failed} checks).`);
  process.exit(1);
}

console.log('\nrole-model-compat-gate passed.');
