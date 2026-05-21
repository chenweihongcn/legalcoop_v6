#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const workspaceRoot = process.cwd()
const targets = [
  path.join(workspaceRoot, 'legalcoop-api-node'),
  path.join(workspaceRoot, 'legalcoop-server'),
]

const allowedExt = new Set(['.js', '.cjs', '.mjs', '.ts'])

const forbiddenPatterns = [
  /platform_bypass/i,
  /SET\s+LOCAL\s+app\.platform_bypass\s*=\s*['"]true['"]/i,
  /SET\s+app\.platform_bypass\s*=\s*['"]true['"]/i,
  /RESET\s+ROLE/i,
  /DISABLE\s+ROW\s+LEVEL\s+SECURITY/i,
  /ALTER\s+TABLE\s+.+\s+NO\s+FORCE\s+ROW\s+LEVEL\s+SECURITY/i,
]

function walk(dir) {
  if (!fs.existsSync(dir)) return []
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
    const abs = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...walk(abs))
      continue
    }
    if (allowedExt.has(path.extname(entry.name))) {
      files.push(abs)
    }
  }
  return files
}

function isTenantHandlerLine(line) {
  return /\/api\/tenant\//i.test(line) || /tenant[-_ ]?api/i.test(line)
}

function scanFile(filePath) {
  const rel = path.relative(workspaceRoot, filePath).replace(/\\/g, '/')
  const text = fs.readFileSync(filePath, 'utf8')
  const lines = text.split(/\r?\n/)
  const findings = []

  // Use a sliding window: if a forbidden token appears near tenant route handling,
  // treat as a hard violation candidate.
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    for (const pattern of forbiddenPatterns) {
      if (!pattern.test(line)) continue

      const from = Math.max(0, i - 25)
      const to = Math.min(lines.length - 1, i + 25)
      const window = lines.slice(from, to + 1)
      const hasTenantContext = window.some(isTenantHandlerLine)

      if (hasTenantContext) {
        findings.push({
          file: rel,
          line: i + 1,
          code: line.trim(),
          pattern: String(pattern),
        })
      }
    }
  }

  return findings
}

function main() {
  const allFiles = targets.flatMap(walk)
  const allFindings = allFiles.flatMap(scanFile)

  if (allFindings.length === 0) {
    console.log('PASS: tenant isolation gate found no forbidden bypass patterns near tenant handlers.')
    process.exit(0)
  }

  console.error('FAIL: tenant isolation gate found forbidden patterns in tenant handler context:')
  for (const f of allFindings) {
    console.error(`- ${f.file}:${f.line}`)
    console.error(`  ${f.code}`)
  }

  process.exit(1)
}

main()
