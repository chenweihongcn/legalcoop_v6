#!/usr/bin/env pwsh
# 远程执行 Nginx 413 修复的 PowerShell 脚本

param(
    [string]$Host = "legalcoop.cn",
    [string]$User = "root"
)

$ScriptBlock = @"
#!/bin/bash
set -e

NGINX_CONFIG="/etc/nginx/sites-available/legalcoop"

if grep -q "client_max_body_size" "\$NGINX_CONFIG"; then
    echo "✅ 已有 client_max_body_size 配置"
    exit 0
fi

echo "=== 添加 client_max_body_size 配置 ==="
sed -i '/^[[:space:]]*index index.html;/a\    client_max_body_size 50m;' "\$NGINX_CONFIG"

echo "=== 验证 Nginx 配置 ==="
nginx -t

echo "=== 重新加载 Nginx ==="
systemctl reload nginx

echo "✅ Nginx 配置已更新"
grep "client_max_body_size" "\$NGINX_CONFIG"
"@

Write-Host "=== 通过 SSH 连接到生产服务器 ===" -ForegroundColor Cyan
Write-Host "Host: $Host"
Write-Host "User: $User"
Write-Host ""

try {
    $Result = ssh "${User}@${Host}" $ScriptBlock
    Write-Host $Result
    Write-Host "✅ Nginx 配置修复完成！现在可以上传最大 50MB 的文件" -ForegroundColor Green
} catch {
    Write-Host "❌ 执行失败: $_" -ForegroundColor Red
    Write-Host ""
    Write-Host "如果 SSH 密码认证失败，请尝试以下方式:"
    Write-Host "  1. 手动登录服务器: ssh root@legalcoop.cn"
    Write-Host "  2. 复制以下命令执行："
    Write-Host ""
    Write-Host "### 直接执行下面的 bash 命令 ###"
    Write-Host "sed -i '/^[[:space:]]*index index.html;/a\    client_max_body_size 50m;' /etc/nginx/sites-available/legalcoop && nginx -t && systemctl reload nginx && echo '✅ 完成'"
    Write-Host "###########################"
}
