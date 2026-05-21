import { NodeSSH } from 'node-ssh';
import fs from 'fs';
import path from 'path';

const ssh = new NodeSSH();
await ssh.connect({ host: 'legalcoop.cn', username: 'root', password: 'Ckp800810' });

const distDir = 'i:/LegalCoop_v6/legalcoop-web/dist';
await ssh.execCommand('rm -rf /tmp/dist_upload && mkdir -p /tmp/dist_upload');

// Upload dist directory
await ssh.putDirectory(distDir, '/tmp/dist_upload', {
  recursive: true,
  concurrency: 5,
});

// Replace nginx web root
await ssh.execCommand('rm -rf /opt/legalcoop/legalcoop-web/dist && cp -r /tmp/dist_upload /opt/legalcoop/legalcoop-web/dist');

// Verify
const r = await ssh.execCommand('ls -la /opt/legalcoop/legalcoop-web/dist/index.html');
console.log('Frontend:', r.stdout.trim());

ssh.dispose();
console.log('Frontend uploaded');
