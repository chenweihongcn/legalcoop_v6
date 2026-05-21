#!/usr/bin/env node
/**
 * 快速恢复脚本：重新同步并重启后端
 */
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

const sshCmd = (cmd) => {
  const askpass = 'i:\\LegalCoop_v6\\askpass.bat';
  const env = {
    ...process.env,
    SSH_ASKPASS: askpass,
    SSH_ASKPASS_REQUIRE: 'force',
    DISPLAY: '1',
  };
  try {
    const result = execSync(
      `ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "${cmd}"`,
      { env, timeout: 15000, encoding: 'utf8' }
    );
    return result;
  } catch (e) {
    return `Error: ${e.message}`;
  }
};

console.log('📋 Recovering deployment...\n');

console.log('[1/4] Checking PM2 status...');
console.log(sshCmd('pm2 list 2>&1 | head -20'));

console.log('\n[2/4] Uploading fixed bundle...');
try {
  execSync(
    `scp -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no i:\\LegalCoop_v6\\legalcoop-api-node\\vite-config-bundle.mjs root@legalcoop.cn:/opt/legalcoop/legalcoop-api-node/`,
    { 
      env: { SSH_ASKPASS: 'i:\\LegalCoop_v6\\askpass.bat', SSH_ASKPASS_REQUIRE: 'force', DISPLAY: '1' },
      stdio: 'inherit'
    }
  );
  console.log('✅ Bundle uploaded');
} catch (e) {
  console.log('⚠️  Upload failed:', e.message);
}

console.log('\n[3/4] Restarting API...');
console.log(sshCmd('pm2 restart 0 && sleep 3 && pm2 list'));

console.log('\n[4/4] API health check...');
console.log(sshCmd('curl -s http://127.0.0.1:3000/ 2>&1 | head -5 || echo "Not responding"'));

console.log('\n✅ Recovery script completed');
