#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/.."

node <<'NODE'
const fs = require('fs')

const files = [
  'legalcoop-web/vite.config.ts',
  'legalcoop-api-node/vite-config-bundle.mjs',
  'legalcoop-web/vite-mock-tabs.mjs',
]

let failures = 0

function assertNearby(text, anchor, mustContain, windowSize, label, file) {
  const m = text.match(anchor)
  if (!m || m.index === undefined) {
    console.error(`[FAIL] ${file} missing anchor: ${label}`)
    failures++
    return
  }
  const start = m.index
  const segment = text.slice(start, Math.min(start + windowSize, text.length))
  if (!mustContain.test(segment)) {
    console.error(`[FAIL] ${file} missing case ownership check near: ${label}`)
    failures++
  }
}

for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  const lines = text.split(/\r?\n/)

  // Rule 1: tenant route nearby must not contain platform_bypass assignment.
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes('/api/tenant/')) continue
    const window = lines.slice(i, Math.min(i + 30, lines.length)).join('\n')
    if (/SET\s+LOCAL\s+app\.platform_bypass\s*=\s*'true'|SET\s+app\.platform_bypass\s*=\s*'true'/.test(window)) {
      console.error(`[FAIL] ${file}:${i + 1} tenant handler window contains platform_bypass`)
      failures++
    }
  }

  // Rule 2: tenant permission endpoints must not trust tenantId/userId from query params.
  if (/\/api\/tenant\/roles\/permissions[\s\S]{0,250}tenantId\s+required/.test(text)) {
    console.error(`[FAIL] ${file} still requires tenantId query for tenant role permissions`)
    failures++
  }
  if (/\/api\/tenant\/me\/permissions[\s\S]{0,350}tenantId and userId required/.test(text)) {
    console.error(`[FAIL] ${file} still trusts tenantId\/userId query for my permissions`)
    failures++
  }

  // Rule 3: explicit regex parsing of tenantId query in tenant route area is forbidden.
  if (/url\.match\(\/\[\?&\]tenantId=\(\[\^&\]\+\)\//.test(text)) {
    console.error(`[FAIL] ${file} contains query tenantId extraction`)
    failures++
  }

  // Rule 4: caseId child resource handlers must verify case ownership.
  // Applies to dev/prod middleware files where these handlers are implemented.
  if (file === 'legalcoop-web/vite.config.ts' || file === 'legalcoop-api-node/vite-config-bundle.mjs') {
    assertNearby(
      text,
      /if\s*\(m\s*===\s*["']POST["']\s*&&\s*docCreateMatch\)/,
      /requireCaseInTenant\s*\(/,
      900,
      'documents create',
      file,
    )
    assertNearby(
      text,
      /if\s*\(m\s*===\s*["']PATCH["']\s*&&\s*docStatusMatch\)/,
      /requireCaseInTenant\s*\(/,
      900,
      'documents status',
      file,
    )
    assertNearby(
      text,
      /if\s*\(m\s*===\s*["']GET["']\s*&&\s*evListMatch/,
      /requireCaseInTenant\s*\(/,
      900,
      'evidences list',
      file,
    )
    assertNearby(
      text,
      /if\s*\(m\s*===\s*["']POST["']\s*&&\s*evCreateMatch\)/,
      /requireCaseInTenant\s*\(/,
      900,
      'evidences create',
      file,
    )
    assertNearby(
      text,
      /if\s*\(cmMatch\)/,
      /requireCaseInTenant\s*\(/,
      2600,
      'case members add/remove ownership',
      file,
    )
    assertNearby(
      text,
      /if\s*\(cmMatch\)/,
      /DELETE FROM tenant_app\.case_members[\s\S]{0,140}tenant_id/,
      6500,
      'case members remove tenant scope',
      file,
    )
  }
}

if (failures > 0) {
  console.error(`\nTenant API isolation gate FAILED: ${failures} issue(s)`)
  process.exit(1)
}

console.log('Tenant API isolation gate passed')
NODE
