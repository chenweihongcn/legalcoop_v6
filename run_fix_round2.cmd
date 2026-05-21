@echo off
set SSH_ASKPASS=i:\LegalCoop_v6\askpass.bat
set SSH_ASKPASS_REQUIRE=force
set DISPLAY=1

echo [1/2] upload round2 script...
scp -q -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no i:\LegalCoop_v6\remote_fix_round2.sh root@legalcoop.cn:/tmp/remote_fix_round2.sh < NUL

echo [2/2] execute round2 script...
ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "chmod +x /tmp/remote_fix_round2.sh && bash /tmp/remote_fix_round2.sh" < NUL
