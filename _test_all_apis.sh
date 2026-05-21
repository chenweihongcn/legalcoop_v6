#!/bin/bash
# 综合功能测试
LOGIN_RESP=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123","tenantSlug":"liangjian"}')

TOKEN=$(echo "$LOGIN_RESP" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8'); try{const p=JSON.parse(d);console.log(p.data?.accessToken||p.accessToken||'')}catch(e){}" 2>/dev/null)

if [ -z "$TOKEN" ]; then echo "登录失败"; exit 1; fi
echo "✅ 登录成功"

test_api() {
  local label="$1"
  local url="$2"
  local resp=$(curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:3000$url")
  local code=$(echo "$resp" | node -e "const d=require('fs').readFileSync('/dev/stdin','utf8'); try{const p=JSON.parse(d);console.log(p.code||'')}catch(e){}" 2>/dev/null)
  if [ "$code" = "OK" ]; then
    echo "✅ $label → OK"
  else
    echo "❌ $label → $code | $(echo $resp | head -c 150)"
  fi
}

test_api "用户列表" "/api/tenant/users"
test_api "我的案件(cases-search)" "/api/tenant/cases-search?pageSize=3"
test_api "全所案件(cases)" "/api/tenant/cases?pageSize=3"
test_api "角色权限" "/api/tenant/roles/permissions"
test_api "角色完整" "/api/tenant/roles/full"
test_api "角色列表(v2)" "/api/tenant/roles/list"
test_api "字典" "/api/tenant/dicts"
test_api "文件列表" "/api/tenant/files"
