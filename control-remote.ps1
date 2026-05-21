param([string]$action = "status")

$env:SSH_ASKPASS='i:\LegalCoop_v6\askpass.bat'
$env:SSH_ASKPASS_REQUIRE='force'
$env:DISPLAY='1'

switch ($action) {
  "check" {
    Write-Host "[*] Checking remote PM2 status..."
    & ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "pm2 list; echo '---'; pm2 logs legalcoop-api --lines 5 --nostream"
  }
  "restart" {
    Write-Host "[*] Uploading fixed bundle..."
    & scp -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no "i:\LegalCoop_v6\legalcoop-api-node\vite-config-bundle.mjs" root@legalcoop.cn:/opt/legalcoop/legalcoop-api-node/
    Write-Host "[*] Restarting PM2..."
    & ssh -o PreferredAuthentications=password -o PubkeyAuthentication=no -o StrictHostKeyChecking=no root@legalcoop.cn "cd /opt/legalcoop/legalcoop-api-node && pm2 restart 0 && sleep 2 && pm2 list"
  }
  default {
    Write-Host "Available actions: check, restart"
  }
}
