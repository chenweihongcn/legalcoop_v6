#!/bin/bash
# 紧急修复：HTTP 413 Large Request Body
# 解决方案：添加 client_max_body_size 到 Nginx 配置

set -e

NGINX_CONFIG="/etc/nginx/sites-available/legalcoop"

echo "=== 检查当前 Nginx 配置 ==="
if grep -q "client_max_body_size" "$NGINX_CONFIG"; then
    echo "✅ 已有 client_max_body_size 配置"
    grep "client_max_body_size" "$NGINX_CONFIG"
    exit 0
fi

echo "=== 添加 client_max_body_size 配置 ==="
# 在 server 块中的 index 行之后添加配置
sed -i '/^[[:space:]]*index index.html;/a\    client_max_body_size 50m;' "$NGINX_CONFIG"

echo "=== 验证 Nginx 配置 ==="
nginx -t

echo "=== 重新加载 Nginx ==="
systemctl reload nginx

echo "=== 验证 reload 成功 ==="
sleep 1
curl -s http://127.0.0.1/api/tenant/auth/status >/dev/null && echo "✅ API 服务正常" || echo "⚠️  API 服务未响应，请检查"

echo ""
echo "✅ Nginx 配置已更新："
grep "client_max_body_size" "$NGINX_CONFIG"
echo ""
echo "现在可以上传最大 50MB 的文件"
