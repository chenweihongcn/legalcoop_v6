#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const tasks = [
  {
    name: 'Identity-Role TAB Smoke',
    cmd: process.execPath,
    args: [path.resolve(__dirname, 'playwright-identity-role-tab-smoke.mjs')],
  },
  {
    name: 'Identity-Role Visual Regression',
    cmd: process.execPath,
    args: [path.resolve(__dirname, 'legalcoop-web', 'scripts', 'playwright-identity-role-visual-regression.mjs')],
  },
];

function runTask(task) {
  console.log(`\n=== RUN: ${task.name} ===`);
  const r = spawnSync(task.cmd, task.args, {
    cwd: __dirname,
    stdio: 'inherit',
    windowsHide: true,
  });
  if (typeof r.status === 'number' && r.status !== 0) {
    console.error(`\nFAILED: ${task.name} (exit=${r.status})`);
    process.exit(r.status);
  }
  if (r.error) {
    console.error(`\nFAILED: ${task.name} (${r.error.message})`);
    process.exit(1);
  }
  console.log(`SUCCESS: ${task.name}`);
}

function printLatestVisualReport() {
  const base = path.resolve(__dirname, 'artifacts', 'identity-role-visual-regression');
  if (!fs.existsSync(base)) return;
  const dirs = fs.readdirSync(base, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  if (!dirs.length) return;
  const latest = dirs[dirs.length - 1];
  const report = path.resolve(base, latest, 'report.json');
  if (fs.existsSync(report)) {
    console.log(`LATEST_VISUAL_REPORT: ${report}`);
  }
}

for (const t of tasks) {
  runTask(t);
}

printLatestVisualReport();
console.log('\nSUMMARY: PASS identity-role combined regression');
