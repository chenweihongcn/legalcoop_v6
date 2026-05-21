#!/usr/bin/env node
import { spawn } from 'child_process';
import fs from 'fs';

const askpassPath = 'i:\\LegalCoop_v6\\askpass.bat';
const password = fs.readFileSync(askpassPath, 'utf8').match(/echo\s+(.+)/)?.[1] || '';

const cmd = `pm2 list && echo "===" && curl -s http://127.0.0.1:3000/ | head -5 || echo "API not responding"`;

const proc = spawn('ssh', [
  '-o', 'PreferredAuthentications=password',
  '-o', 'PubkeyAuthentication=no',
  '-o', 'StrictHostKeyChecking=no',
  'root@legalcoop.cn',
  cmd
], {
  stdio: ['pipe', 'inherit', 'inherit'],
  timeout: 10000
});

if (password) {
  setTimeout(() => proc.stdin.write(password + '\n'), 500);
}

proc.on('close', code => process.exit(code));
