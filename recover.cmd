@echo off
setlocal enabledelayedexpansion

set LOCAL=i:\LegalCoop_v6\legalcoop-api-node
set REMOTE=root@legalcoop.cn
set REMOTE_PATH=/opt/legalcoop/legalcoop-api-node

echo [1/3] Uploading fixed bundle...
scp -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no "%LOCAL%\vite-config-bundle.mjs" %REMOTE%:%REMOTE_PATH%/ < NUL
echo [2/3] Restarting PM2...
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no %REMOTE% "cd %REMOTE_PATH% && pm2 restart ecosystem.config.cjs --update-env 0 && sleep 3 && pm2 list" < NUL
echo [3/3] Health check...
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no %REMOTE% "curl -s http://127.0.0.1:3000/ 2>&1 | head -c 100" < NUL
echo ✅ Recovery complete
