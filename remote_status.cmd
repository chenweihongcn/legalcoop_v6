@echo off
set SSH_ASKPASS=i:\LegalCoop_v6\askpass.bat
set SSH_ASKPASS_REQUIRE=force
set DISPLAY=1

echo === PORT 5432 ===
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "netstat -lntp" < NUL

echo === DOCKER PS -A ===
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "docker ps -a" < NUL

echo === PM2 LIST ===
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "pm2 list" < NUL
