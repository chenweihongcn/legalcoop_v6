#!/bin/bash
pm2 list
echo "==="
curl -s http://127.0.0.1:3000/ 2>&1 | head -20 || echo "API不可达"
echo "==="
ls -lh /opt/legalcoop/legalcoop-api-node/vite-config-bundle.mjs /opt/legalcoop/legalcoop-api-node/server.mjs 2>&1
