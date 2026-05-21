#!/bin/bash
# 临时脚本：修复Nginx HTTP 413问题

set -e

NGINX_CONFIG="/etc/nginx/sites-available/legalcoop"
BACKUP="/etc/nginx/sites-available/legalcoop.backup.$(date +%s)"

# 1. 备份当前配置
echo "正在备份Nginx配置..."
cp "$NGINX_CONFIG" "$BACKUP"

# 2. 检查是否已存在配置
if grep -q "client_max_body_size" "$NGINX_CONFIG"; then
    echo "✓ client_max_body_size 配置已存在"
    grep "client_max_body_size" "$NGINX_CONFIG"
else
    echo "正在添加 client_max_body_size 配置..."
    sed -i '/^[[:space:]]*index index.html;/a\    client_max_body_size 50m;' "$NGINX_CONFIG"
fi

# 3. 验证配置语法
echo "正在验证Nginx配置..."
nginx -t

# 4. 重新加载Nginx
echo "正在重新加载Nginx..."
systemctl reload nginx

# 5. 验证服务状态
echo "正在验证服务状态..."
sleep 1
if systemctl is-active --quiet nginx; then
    echo "✓ Nginx 服务运行正常"
else
    echo "✗ Nginx 服务异常，正在恢复备份..."
    cp "$BACKUP" "$NGINX_CONFIG"
    systemctl reload nginx
    exit 1
fi

# 6. 显示最终配置
echo ""
echo "✓ Nginx 配置已更新，以下是新增的配置行："
grep "client_max_body_size" "$NGINX_CONFIG"

echo ""
echo "✓ 现在可以上传最大 50MB 的文件"
echo "✓ 备份保存在: $BACKUP"
