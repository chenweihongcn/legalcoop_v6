#!/usr/bin/env node
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')
const cleanupScriptPath = path.resolve(__dirname, 'cleanup-subject-governance-fixtures.mjs')
const playwrightCliPath = path.resolve(projectRoot, 'node_modules', 'playwright', 'cli.js')

const playwrightBaseArgs = [playwrightCliPath, 'test', '--project=chromium', '--workers=1']

const steps = [
  {
    label: 'subject-match-contract',
    args: [...playwrightBaseArgs, 'e2e/subject-match-contract.spec.ts'],
    diagnosis: '优先检查 /api/subjects/match 返回结构、停用/恢复过滤，以及 src/api/subjects.ts 的归一化适配。',
  },
  {
    label: 'subject-governance-api-safety',
    args: [...playwrightBaseArgs, 'e2e/subject-governance-phase1.spec.ts', '--grep', 'API 安全边界与治理链路保持闭环'],
    diagnosis: '优先检查删除预检、停用/恢复、团队隔离、权限判断和路由顺序。',
  },
  {
    label: 'subject-governance-subject-page-ui',
    args: [...playwrightBaseArgs, 'e2e/subject-governance-phase1.spec.ts', '--grep', '浏览器主体页渲染干净，删除预检与删除流可回归'],
    diagnosis: '优先检查主体页渲染、统计卡、删除预检弹窗、错误提示和前端异常处理。',
  },
  {
    label: 'subject-governance-case-create-ui',
    args: [...playwrightBaseArgs, 'e2e/subject-governance-phase1.spec.ts', '--grep', '收案页主体复用候选遵守停用与恢复状态'],
    diagnosis: '优先检查 CaseCreateEngineView / SubjectSharePanel 接线、/api/subjects/match，或 match 返回结构漂移。',
  },
]

function runCleanup(stageLabel) {
  console.log(`\n[subject-governance smoke] cleanup (${stageLabel})`)
  execFileSync(process.execPath, [cleanupScriptPath, '--execute'], {
    cwd: projectRoot,
    stdio: 'inherit',
    env: process.env,
  })
}

function runStep(step) {
  console.log(`\n=== [subject-governance smoke] ${step.label} ===`)
  console.log(`[subject-governance smoke] base: ${process.env.SUBJECT_GOV_WEB_BASE_URL || 'http://127.0.0.1:4173'} | api: ${process.env.SUBJECT_GOV_API_BASE_URL || 'http://127.0.0.1:3000'}`)
  execFileSync(process.execPath, step.args, {
    cwd: projectRoot,
    stdio: 'inherit',
    env: process.env,
  })
}

let failedStep = null

try {
  runCleanup('before-smoke')
  for (const step of steps) {
    try {
      runStep(step)
    } catch (error) {
      failedStep = step
      throw error
    }
  }
} catch (error) {
  if (failedStep) {
    console.error(`\n[subject-governance smoke] FAILED at ${failedStep.label}`)
    console.error(`[subject-governance smoke] diagnosis: ${failedStep.diagnosis}`)
  }
  throw error
} finally {
  try {
    runCleanup('after-smoke')
  } catch (cleanupError) {
    console.error('\n[subject-governance smoke] final cleanup failed')
    console.error(cleanupError instanceof Error ? cleanupError.message : String(cleanupError))
    process.exitCode = 1
  }
}

if (!process.exitCode) {
  console.log('\n[subject-governance smoke] PASS: 发布前主体治理质量门禁通过。')
}