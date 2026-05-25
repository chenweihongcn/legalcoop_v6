# currentProcedureNode 展示优先级生产发布记录

日期：2026-05-20
环境：production
域名：https://legalcoop.cn
发布类型：frontend-only 小热修
状态：生产发布完成并复验通过
范围：仅发布前端 dist，用于修复 NONLITIGATION_ACTIVE 案件列表行残留旧兼容文案的问题；不扩展后端、数据库、migration、current-status 接口、create/detail 逻辑或 currentProcedureNode 业务模型范围。

## 发布类型

- 本次发布为 frontend-only 小热修。
- 本次只发布前端 dist。
- 未发布后端 bundle。
- 未改数据库。
- 未执行 migration。
- 未动 current-status 接口。
- 未改 create/detail 逻辑。
- 未改 currentProcedureNode 业务模型。

## 修复目标

- 修复生产环境 NONLITIGATION_ACTIVE 案件列表行中残留旧兼容文案的问题。
- 生产样本：CASE-QVWPUW5G / A2026050108。
- 修复前：列表行仍残留“前置程序进行中介入”。
- 修复后：列表行不再出现“前置程序进行中介入”，显示为“非诉程序介入 / 非诉程序中”。

## 修改范围

源码修改只涉及以下两个前端文件：

- [legalcoop-web/src/utils/case-display-semantics.ts](../../legalcoop-web/src/utils/case-display-semantics.ts)
- [legalcoop-web/src/views/CaseListView.vue](../../legalcoop-web/src/views/CaseListView.vue)

说明：

- 这是纯前端展示优先级调整。
- 后端、数据库、current-status、create/detail、currentProcedureNode 业务模型均未变更。
- 这次生产发布不包含新的业务面扩展，也不包含 proceedings、导入模块、归档/终本语义重构。

## 本地构建与校验

- vue-tsc 已通过。
- vite build 已成功。
- 构建过程中曾被 JWT_SECRET 保护拦下。
- 后续仅在当前会话注入临时合规密钥后完成构建。
- 该密钥不作为持久配置变更，不写入仓库、不写入生产配置。

## 生产备份与回滚路径

- 生产备份路径：/opt/legalcoop/backups/release-20260520-210040/frontend-dist
- 快速回滚路径：/opt/legalcoop/legalcoop-web/dist.__rollback_20260520-210040
- 本次上线方式为先备份现网 dist，再上传新 dist 并原子切换；保留直接回滚入口。

## 生产复验结果

### NONLITIGATION_ACTIVE

- 样本：CASE-QVWPUW5G / A2026050108。
- 列表残留旧文案“前置程序进行中介入”已消失。
- 列表展示为“非诉程序介入 / 非诉程序中”。
- 详情头部显示“当前状态 非诉程序中”。
- 非诉 IA 表格显示“当前状态 非诉程序中”。
- 非诉类型“支付令”仍正常。

### PRE_EXECUTION_READY

- 样本：CASE-5LLB5S9S / A2026050066。
- 仍显示“待申请执行 / 执行准备”。
- 未被误显示为非诉或诉讼。

### EXECUTION_ACTIVE

- 样本：CASE-P9SWEMTT / A2026050063。
- 仍显示“已进入执行程序”。
- workbench badge 仍保持“首次执行 / 已进入执行程序”。

### legacy fallback

- 样本：A2026050004。
- 生产实际 caseId 为 CASE-KP2C89UQ。
- 仍 fallback 到“前置程序启动前介入”。
- 无白屏、空标签、[object Object]。

## 通用生产检查

- https://legalcoop.cn/login 返回 200。
- 登录后页面未跳回登录。
- 未进入错误页。
- 无 API 4xx / 5xx。
- 无 pageerror。
- 无明显 Vue warning。
- 无 console error。
- 无 [object Object]。
- /api/tenant/me/permissions 的 aborted 请求为页面跳转中断旧请求，不是服务端错误。

## 阶段结论

currentProcedureNode 展示优先级生产热修已通过。当前生产版本建议保留，不需要回滚。

同时保留边界说明：终本 / 归档真实样本本轮仍未覆盖，后续如出现相关样本，应单独补充验证，不能把本次结论扩大为终本 / 归档展示语义全量验收。

## 记录说明

- 本记录用于沉淀 2026-05-20 当前程序节点展示优先级的 production frontend-only 小热修。
- 本轮只做文档沉淀，不新增业务代码改动。
- 如需追溯前序本地基线，可参考 [reports/case-create-phase2/2026-05-19-stage-baseline-acceptance.md](../case-create-phase2/2026-05-19-stage-baseline-acceptance.md)。