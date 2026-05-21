#!/bin/bash
echo "=== PM2 Status ==="
pm2 list
echo ""
echo "=== Last 50 Log Lines ==="
pm2 logs legalcoop-api --lines 50 --nostream 2>&1 | tail -50
echo ""
echo "=== API Health Check ==="
curl -v http://127.0.0.1:3000/health 2>&1 | head -20
