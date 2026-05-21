@echo off
set SSH_ASKPASS=i:\LegalCoop_v6\askpass.bat
set SSH_ASKPASS_REQUIRE=force
set DISPLAY=1

echo [1/4] upload hotfix bundle...
scp -q -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no i:\LegalCoop_v6\legalcoop-api-node\vite-config-bundle.mjs root@legalcoop.cn:/opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs < NUL

echo [2/4] restart api...
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "pm2 restart legalcoop-api && pm2 list" < NUL

echo [3/4] rerun fix round2 (permissions + e2e)...
cmd /c i:\LegalCoop_v6\run_fix_round2.cmd

echo [4/4] quick live verify...
cmd /c i:\LegalCoop_v6\remote_verify.cmd
