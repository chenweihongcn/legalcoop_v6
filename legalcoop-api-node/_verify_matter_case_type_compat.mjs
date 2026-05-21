#!/usr/bin/env node
/**
 * Verify matter dictionary caseType compatibility:
 * SINGLE_MATTER vs SINGLE_MATTER_CASE
 * FULL_PROCESS vs FULL_PROCESS_CASE
 *
 * Usage:
 *   node _verify_matter_case_type_compat.mjs
 *
 * Required env:
 *   API_BASE      e.g. https://api.legalcoop.example.com
 *   API_TOKEN     bearer token
 * Optional env:
 *   INCLUDE_GLOBAL=true|false (default true)
 */

const API_BASE = String(process.env.API_BASE || '').trim().replace(/\/$/, '')
const API_TOKEN = String(process.env.API_TOKEN || '').trim()
const INCLUDE_GLOBAL = String(process.env.INCLUDE_GLOBAL || 'true').trim().toLowerCase()
const includeGlobal = ['1', 'true', 'yes', 'on'].includes(INCLUDE_GLOBAL)

if (!API_BASE || !API_TOKEN) {
  console.error('Missing API_BASE or API_TOKEN')
  process.exit(2)
}

function toCodeSet(items) {
  return new Set((Array.isArray(items) ? items : []).map(i => String(i?.code || '').trim()).filter(Boolean))
}

function diff(a, b) {
  const onlyA = [...a].filter(x => !b.has(x))
  const onlyB = [...b].filter(x => !a.has(x))
  return { onlyA, onlyB }
}

async function fetchMainMatters(caseType) {
  const url = `${API_BASE}/api/tenant/dicts/matters/main?caseType=${encodeURIComponent(caseType)}&includeGlobal=${includeGlobal}`
  const res = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${API_TOKEN}`,
      Accept: 'application/json',
    },
  })

  if (!res.ok) {
    const txt = await res.text().catch(() => '')
    throw new Error(`HTTP ${res.status} for ${caseType}: ${txt}`)
  }

  const body = await res.json()
  return Array.isArray(body?.data) ? body.data : []
}

async function main() {
  const pairs = [
    ['SINGLE_MATTER', 'SINGLE_MATTER_CASE'],
    ['FULL_PROCESS', 'FULL_PROCESS_CASE'],
  ]

  let failed = false

  for (const [lhs, rhs] of pairs) {
    const [leftItems, rightItems] = await Promise.all([
      fetchMainMatters(lhs),
      fetchMainMatters(rhs),
    ])

    const leftSet = toCodeSet(leftItems)
    const rightSet = toCodeSet(rightItems)
    const { onlyA, onlyB } = diff(leftSet, rightSet)

    if (onlyA.length || onlyB.length) {
      failed = true
      console.error(`[FAIL] ${lhs} vs ${rhs}`)
      console.error(`  only ${lhs}: ${onlyA.join(', ') || '(none)'}`)
      console.error(`  only ${rhs}: ${onlyB.join(', ') || '(none)'}`)
    } else {
      console.log(`[PASS] ${lhs} vs ${rhs} -> ${leftSet.size} items`) 
    }
  }

  if (failed) process.exit(1)
  console.log('Compatibility verification passed.')
}

main().catch((err) => {
  console.error('Verification failed:', err.message)
  process.exit(1)
})
