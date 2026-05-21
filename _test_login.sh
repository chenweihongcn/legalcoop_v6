#!/bin/bash
# 验证登录和核心接口

echo "=== 测试登录 api/tenant/auth/login ==="
LOGIN_RESP=$(curl -s -X POST http://localhost:3000/api/tenant/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123","tenantSlug":"liangjian"}')
echo "$LOGIN_RESP" | head -c 500

echo ""
TOKEN=$(echo "$LOGIN_RESP" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8'); try{console.log(JSON.parse(d).data?.accessToken||'')}catch(e){}" 2>/dev/null)

if [ -z "$TOKEN" ]; then
  echo "❌ 未获取到 Token，尝试不带 tenantSlug..."
  LOGIN_RESP2=$(curl -s -X POST http://localhost:3000/api/tenant/auth/login \
    -H "Content-Type: application/json" \
    -d '{"username":"admin","password":"admin123"}')
  echo "$LOGIN_RESP2" | head -c 500
  TOKEN=$(echo "$LOGIN_RESP2" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8'); try{console.log(JSON.parse(d).data?.accessToken||'')}catch(e){}" 2>/dev/null)
fi

if [ -n "$TOKEN" ]; then
  echo ""
  echo "✅ 登录成功，Token 前50字符: ${TOKEN:0:50}..."
  echo ""
  echo "=== 测试用户列表 /api/tenant/users ==="
  curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/tenant/users | head -c 300
  echo ""
  echo "=== 测试角色列表 /api/tenant/roles ==="
  curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/tenant/roles | head -c 300
  echo ""
  echo "=== 测试案件列表 /api/tenant/cases ==="
  curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:3000/api/tenant/cases?page=1&pageSize=5" | head -c 300
  echo ""
else
  echo "❌ 登录失败"
fi
