@echo off
set SSH_ASKPASS=i:\LegalCoop_v6\askpass.bat
set SSH_ASKPASS_REQUIRE=force
set DISPLAY=1

echo === PM2 LIST ===
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "pm2 list" < NUL

echo === PM2 LOGS (last 30) ===
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "pm2 logs legalcoop-api --lines 30 --nostream" < NUL

echo === HTTP ROOT ===
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "wget -S -O- http://127.0.0.1:3000/ 2>&1" < NUL

echo === HTTP FILE ENDPOINT OPTIONS ===
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "wget --method=OPTIONS -S -O- http://127.0.0.1:3000/api/tenant/files/presign-upload 2>&1" < NUL

echo === HTTP FILE ENDPOINT POST (no token) ===
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "wget --method=POST --header=Content-Type:application/json --body-data={} -S -O- http://127.0.0.1:3000/api/tenant/files/presign-upload 2>&1" < NUL
