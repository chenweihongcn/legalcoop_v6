#!/bin/bash
set -e

echo "=== Updating Nginx config for legalcoop.cn ==="

cat > /etc/nginx/sites-available/legalcoop << 'NGINX'
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name legalcoop.cn www.legalcoop.cn _;

    root /opt/legalcoop/legalcoop-web/dist;
    index index.html;

    # Allow large file uploads
    client_max_body_size 50m;

    # API proxy
    location /api/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
        proxy_connect_timeout 10s;
        proxy_buffering off;
    }

    # Actuator proxy
    location /actuator/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    # SPA fallback
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Static asset caching
    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    # Gzip compression
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml application/xml+rss text/javascript;
    gzip_min_length 256;
}
NGINX

nginx -t && systemctl reload nginx
echo "Nginx updated for legalcoop.cn"

echo "=== Installing Certbot for HTTPS ==="
apt-get install -y -qq certbot python3-certbot-nginx > /dev/null 2>&1
echo "Certbot installed"

echo "=== Requesting SSL certificate ==="
certbot --nginx -d legalcoop.cn -d www.legalcoop.cn --non-interactive --agree-tos --email admin@legalcoop.cn --redirect 2>&1 || echo "SSL cert request completed (check output above)"

echo "=== Final Nginx config ==="
cat /etc/nginx/sites-available/legalcoop

echo "=== DONE ==="
