# LegalCoop Web (执联云 团队端前端)

## 技术栈
- Vue 3 + TypeScript
- Vite
- Axios
- CSS Variables (双主题)

## 安装

```bash
npm install
```

## 本地手动启动（2026-05-09 已验证）

当前仓库在 Windows PowerShell 下，访问 `http://127.0.0.1:4173/login` 的最稳妥启动方式如下。

### 1. 启动后端 API（3000）

```powershell
cd I:\LegalCoop_v6\legalcoop-api-node
npm.cmd install
$env:JWT_SECRET='LocalPreviewJwtSecret_20260509_1234567890abcd'
node .\server.mjs
```

说明：
- 本地后端要求 `JWT_SECRET` 至少 32 位，否则会直接 fail-fast 退出。
- 当前仓库 `npm.cmd start` 会先经过 `prestart` 门禁；若只是本地页面联调，直接运行 `node .\server.mjs` 更稳。
- 成功启动后应看到：`[legalcoop-api] listening on port 3000`

### 2. 启动前端预览（4173）

```powershell
cd I:\LegalCoop_v6\legalcoop-web
npm.cmd install
npm.cmd run build
$env:JWT_SECRET='LocalPreviewJwtSecret_20260509_1234567890abcd'
npm.cmd run preview -- --host 127.0.0.1 --port 4173
```

说明：
- 前端预览同样要求 `JWT_SECRET` 有效，否则 `vite preview` 会直接退出。
- 成功启动后应看到：`Local: http://127.0.0.1:4173/`

### 3. 打开并登录

- 登录页：[http://127.0.0.1:4173/login](http://127.0.0.1:4173/login)
- 已验证可用账号：`admin.liangjian` / `admin123`

### 4. 常见问题

- 若 4173 能打开但接口报错：先确认 3000 后端窗口没有退出。
- 若前端或后端提示 `JWT_SECRET 无效`：说明当前 PowerShell 会话没有设置有效密钥，重新执行上面的 `$env:JWT_SECRET=...`。
- 若想停止服务：分别在前后端 PowerShell 窗口按 `Ctrl + C`。

## 开发启动

```bash
npm run dev
```

默认地址: `http://localhost:5173`

API 代理: Vite dev server 自动代理 `/api/*` 到 `http://127.0.0.1:3000`

## 生产构建

```bash
npm run build
```

## 页面路由

| 路径 | 页面 | 说明 |
|---|---|---|
| `/cases` | 案件列表 | 搜索/筛选/分页 |
| `/cases/:caseId` | 案件详情 | 10 Tab 工作台 |

## 案件详情 Tab (10个, 全部真数据)

| Tab | API 模块 | 状态 |
|---|---|---|
| 概览 | `cases.ts` | ✅ |
| 穿透图谱 | `graph.ts` | ✅ |
| 线索/调查 | `clues.ts` | ✅ |
| 证据中心 | `evidence.ts` | ✅ |
| 文件/卷宗 | `documents.ts` | ✅ |
| 时间线 | `timeline.ts` | ✅ |
| 任务/预警 | `tasks.ts` | ✅ |
| 案款 | `funds.ts` | ✅ |
| 审计 | `audit.ts` | ✅ |
| 归档/复盘 | `archive.ts` | ✅ |

## 目录结构

```
src/
  api/       # API 模块 (10个)
  views/     # Vue 组件 (12个)
  stores/    # Pinia 状态
  router/    # Vue Router
  App.vue    # 入口
```
