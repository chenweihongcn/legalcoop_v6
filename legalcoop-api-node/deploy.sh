#!/bin/bash
# Deploy the Node.js API middleware to production
set -e

echo "=== Step 1: Install Node.js 20 ==="
if ! command -v node &>/dev/null || [[ $(node -v 2>/dev/null) != v20* ]]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi
echo "Node.js version: $(node -v)"
echo "npm version: $(npm -v)"

echo "=== Step 2: Create app directory ==="
mkdir -p /opt/legalcoop/legalcoop-api-node
cd /opt/legalcoop/legalcoop-api-node

echo "=== Step 3: Install dependencies ==="
npm install --production 2>&1 | tail -5

echo "=== Step 4: Validate JWT_SECRET ==="
ENV_FILE="/etc/legalcoop/legalcoop-node.env"
if [ ! -f "$ENV_FILE" ]; then
  echo "🔴 FATAL: $ENV_FILE 不存在。"
  echo "   请先创建: echo 'JWT_SECRET=<your-real-secret-min-32-chars>' > $ENV_FILE && chmod 600 $ENV_FILE"
  exit 1
fi
LOADED_SECRET=$(grep -oP '^JWT_SECRET=\K.+' "$ENV_FILE" 2>/dev/null || echo "")
if [ -z "$LOADED_SECRET" ]; then
  echo "🔴 FATAL: $ENV_FILE 中未找到 JWT_SECRET"; exit 1
fi
if echo "$LOADED_SECRET" | grep -qiE 'MUST_SET|replace_me|change-in-production|dev-secret|placeholder'; then
  echo "🔴 FATAL: JWT_SECRET 是占位值: $LOADED_SECRET"; exit 1
fi
if [ ${#LOADED_SECRET} -lt 32 ]; then
  echo "🔴 FATAL: JWT_SECRET 长度不足 32 字符 (当前 ${#LOADED_SECRET})"; exit 1
fi
echo "✅ JWT_SECRET 校验通过 (长度 ${#LOADED_SECRET})"

echo "=== Step 5: Create systemd service ==="
cat > /etc/systemd/system/legalcoop-node.service << 'SERVICEEOF'
[Unit]
Description=LegalCoop Node.js API Service
After=network.target docker.service

[Service]
Type=simple
WorkingDirectory=/opt/legalcoop/legalcoop-api-node
ExecStartPre=/usr/bin/node scripts/isolation-gate.cjs
ExecStart=/usr/bin/node server.mjs
Restart=always
RestartSec=5
Environment=NODE_ENV=production
Environment=PORT=3000
EnvironmentFile=/etc/legalcoop/legalcoop-node.env
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
SERVICEEOF

systemctl daemon-reload
systemctl enable legalcoop-node

echo "=== Step 5: Update Nginx ==="
cat > /etc/nginx/sites-available/legalcoop << 'NGINXEOF'
# Redirect HTTP to HTTPS
server {
    listen 80;
    server_name legalcoop.cn www.legalcoop.cn _;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name legalcoop.cn www.legalcoop.cn _;

    ssl_certificate /etc/letsencrypt/live/legalcoop.cn/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/legalcoop.cn/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;

    root /opt/legalcoop/legalcoop-web/dist;
    index index.html;

    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml;

    # Java backend: auth and actuator
    location /api/auth/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /actuator/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
    }

    # All other API calls -> Node.js service (port 3000)
    location /api/ {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
        client_max_body_size 50M;
    }

    # SPA fallback
    location / {
        try_files $uri $uri/ /index.html;
    }
}
NGINXEOF

nginx -t && systemctl reload nginx

echo "=== Step 6: Start Node.js service ==="
systemctl restart legalcoop-node
sleep 2
systemctl status legalcoop-node --no-pager || true

echo "=== Done! ==="
echo "Node.js API running on port 3000"
echo "Nginx routing: /api/auth/ -> Java:8080, /api/* -> Node:3000"
