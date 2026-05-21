#!/bin/bash
set -e

echo "=== Setting up database user ==="
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'lc_app') THEN CREATE ROLE lc_app LOGIN PASSWORD 'lc_app_dev'; END IF; END \$\$;"
docker exec legalcoop-postgres psql -U legalcoop -d legalcoop -c "GRANT CONNECT ON DATABASE legalcoop TO lc_app;"
echo "DB user created"

echo "=== Creating application config ==="
cat > /opt/legalcoop/application-prod.yml << 'YAML'
spring:
  datasource:
    url: jdbc:postgresql://localhost:5432/legalcoop
    username: lc_app
    password: lc_app_dev
  flyway:
    user: legalcoop
    password: legalcoop
  data:
    redis:
      host: localhost
      port: 6379

logging:
  level:
    com.legalcoop: INFO
    org.springframework.web: INFO

legalcoop:
  jwt:
    secret: prod-secret-key-for-legalcoop-deployment-must-be-at-least-256-bits-long!!
  s3:
    endpoint: http://localhost:9000
    access-key: minioadmin
    secret-key: minioadmin
    bucket: legalcoop-bucket
    region: us-east-1
YAML
echo "Config created"

echo "=== Creating systemd service ==="
cat > /etc/systemd/system/legalcoop-api.service << 'SERVICE'
[Unit]
Description=LegalCoop API Server
After=network.target docker.service
Requires=docker.service

[Service]
Type=simple
User=root
WorkingDirectory=/opt/legalcoop
ExecStart=/usr/bin/java -Xms256m -Xmx512m -jar /opt/legalcoop/legalcoop-bootstrap.jar --spring.profiles.active=prod --spring.config.additional-location=file:/opt/legalcoop/application-prod.yml --spring.flyway.enabled=true
Restart=on-failure
RestartSec=10
StandardOutput=journal
StandardError=journal

[Install]
WantedBy=multi-user.target
SERVICE

systemctl daemon-reload
echo "Systemd service created"

echo "=== Configuring Nginx ==="
cat > /etc/nginx/sites-available/legalcoop << 'NGINX'
server {
    listen 80 default_server;
    server_name _;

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
}
NGINX

# Remove default site and enable legalcoop
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/legalcoop /etc/nginx/sites-enabled/legalcoop
nginx -t && systemctl restart nginx
echo "Nginx configured"

echo "=== Starting backend ==="
systemctl enable legalcoop-api
systemctl start legalcoop-api
echo "Backend starting..."

# Wait for backend to be ready
echo "Waiting for backend health..."
for i in $(seq 1 60); do
  if curl -sf http://localhost:8080/actuator/health/liveness > /dev/null 2>&1; then
    echo "Backend is UP!"
    break
  fi
  if [ $i -eq 60 ]; then
    echo "Backend did not start within 60 seconds, checking logs..."
    journalctl -u legalcoop-api --no-pager -n 30
  fi
  sleep 1
done

echo "=== SETUP COMPLETE ==="
