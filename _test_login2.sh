#!/bin/bash
echo "=== 测试登录 /api/auth/login ==="
LOGIN_RESP=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123","tenantSlug":"liangjian"}')
echo "登录响应: $LOGIN_RESP" | head -c 600
echo ""

TOKEN=$(echo "$LOGIN_RESP" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8'); try{const p=JSON.parse(d);console.log(p.data?.accessToken||p.accessToken||'')}catch(e){}" 2>/dev/null)

if [ -n "$TOKEN" ]; then
  echo "✅ 登录成功，Token: ${TOKEN:0:60}..."
  echo ""
  echo "=== 用户列表 /api/tenant/users ==="
  curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/tenant/users | head -c 400
  echo ""
  echo "=== 角色列表 /api/tenant/roles ==="
  curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/tenant/roles | head -c 400
  echo ""
  echo "=== 案件列表 /api/tenant/cases ==="
  curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:3000/api/tenant/cases?page=1&pageSize=3" | head -c 400
else
  echo "❌ 未获取到 Token"
  echo "完整响应: $LOGIN_RESP"
fi
