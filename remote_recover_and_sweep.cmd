@echo off
set SSH_ASKPASS=i:\LegalCoop_v6\askpass.bat
set SSH_ASKPASS_REQUIRE=force
set DISPLAY=1

echo === RECOVER API ===
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "cd /opt/legalcoop/legalcoop-api-node && pm2 restart legalcoop-api && sleep 2 && pm2 list" < NUL

echo === CHECK OPTIONS ===
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "wget --method=OPTIONS -S -O- http://127.0.0.1:3000/api/tenant/files/presign-upload 2>&1" < NUL

echo === RUN SWEEP SCRIPT ===
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "bash /tmp/remote_continue_sweep.sh" < NUL
