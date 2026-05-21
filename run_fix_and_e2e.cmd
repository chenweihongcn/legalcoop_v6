@echo off
set SSH_ASKPASS=i:\LegalCoop_v6\askpass.bat
set SSH_ASKPASS_REQUIRE=force
set DISPLAY=1

echo [1/3] upload local e2e script + fixer...
scp -q -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no i:\LegalCoop_v6\remote_fix_and_e2e.sh root@legalcoop.cn:/tmp/remote_fix_and_e2e.sh < NUL
scp -q -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no i:\LegalCoop_v6\legalcoop-api-node\test-file-storage.mjs root@legalcoop.cn:/opt/legalcoop/legalcoop-api-node/test-file-storage.mjs < NUL

echo [2/3] execute remote fix + e2e...
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "chmod +x /tmp/remote_fix_and_e2e.sh && bash /tmp/remote_fix_and_e2e.sh" < NUL

echo [3/3] tail pm2 errors after fix...
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "pm2 logs legalcoop-api --lines 40 --nostream" < NUL
