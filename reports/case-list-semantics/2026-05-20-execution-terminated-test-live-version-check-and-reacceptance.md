# 执行 / 终本案件列表 test live 版本核对与重验收记录

日期：2026-05-20
环境：test.legalcoop.cn / 本地 5174 前端直连 test API
租户：test
状态：已确认 test live 部署滞后；已完成最小 bundle 部署与 PM2 reload；重跑后 execution / terminated 固定样本验收通过

## 结论摘要

本轮首先核对了 test live 实际运行的后端 bundle。结果确认：test live 在部署前不是当前本地版本。

根因证据很明确：

- 本地当前 bundle SHA256 为 441c9cddc0da17bd4935686716e8ef1133f6fab82a76742c02c6e1fd5d174671。
- test live 部署前 bundle SHA256 为 0b9014f648dc83ac779ca93e39793702adc4f6d9005ad6e3aec0e7ffd1092b22。
- test live 部署前的 execution 透镜分支仍包含 “AND NOT terminatedClause”。
- 本地当前透镜实现已经去掉这层排除，因此允许终本续管与终结执行同时进入 execution。

因此，部署前“两条终本样本只进入 terminated、不进入 execution”的原因，不是当前本地逻辑本身仍有缺陷，而是 test live 运行版本滞后。

在将本地当前 bundle 最小部署到 test live 并 reload 对应 PM2 进程后，远端 SHA 已与本地一致，execution / terminated 固定样本验收已恢复通过；同时此前报告中的 DTO 根字段缺口也一并消失。

## 本地 / 远端 / API 三方对比

### 本地当前源码

本地当前 execution 透镜位于 [legalcoop-api-node/vite-config-bundle.mjs](../../legalcoop-api-node/vite-config-bundle.mjs#L370-L391)。

其中 execution 主状态集合包含：

- PRE_EXECUTION
- EXECUTION_APPLICATION
- FIRST_ENFORCEMENT
- POST_TERMINATION_THIS_TIME_MANAGING
- RESTORED_ENFORCEMENT
- POST_TERMINATED_EXECUTION

本地当前 execution 返回条件为：

- activeClause
- 并且命中 executionMainClause 或执行类 category / caseType
- 不再额外排除 terminatedClause

### test live 部署前远端 bundle

部署前 test live 实际运行进程为：

- PM2 名称：legalcoop-api-test
- 脚本路径：server.mjs 包装入口
- 工作目录：test backend 目录
- 部署前 uptime：9h
- 部署前 created at：2026-05-19T14:17:53.324Z

部署前远端透镜片段显示：

- executionMainClause 已包含上述 6 个 mainStatusCode
- 但 execution 返回条件仍带有 “AND NOT terminatedClause”

也就是说，远端旧版本虽然已经认识终本续管 / 终结执行这两个执行主状态，但 execution 视图仍在最后一步把 terminated 样本剔除了。

### 当前 API 返回结果

部署前 API 实测：

- execution 只返回 CASE-FV65WTYM / A2026050011 与 CASE-XFEQ8RV9 / A2026050010
- terminated 返回 CASE-N3JJN7TM / A2026050013 与 CASE-L3NBE2V4 / A2026050012

这与部署前远端 execution 分支中的 “AND NOT terminatedClause” 完全一致。

部署后 API 实测：

- execution 返回 4 条固定样本：
  - CASE-N3JJN7TM / A2026050013 / POST_TERMINATED_EXECUTION
  - CASE-L3NBE2V4 / A2026050012 / POST_TERMINATION_THIS_TIME_MANAGING
  - CASE-FV65WTYM / A2026050011 / RESTORED_ENFORCEMENT
  - CASE-XFEQ8RV9 / A2026050010 / FIRST_ENFORCEMENT
- terminated 继续返回 2 条终本样本：
  - CASE-N3JJN7TM / A2026050013
  - CASE-L3NBE2V4 / A2026050012

因此，重跑后的 API 结果已经与本地当前透镜语义一致。

## 本轮最小操作

本轮未修改任何业务代码。

执行的仅是 test live 最小部署动作：

- 先备份远端当前 bundle。
- 仅上传本地当前 [legalcoop-api-node/vite-config-bundle.mjs](../../legalcoop-api-node/vite-config-bundle.mjs) 到 test backend bundle 位置。
- 远端执行 node --check。
- 对 legalcoop-api-test 执行 startOrReload。

结果：

- reload 后 legalcoop-api-test 新 pid 为 2101383。
- reload 后 uptime 归零。
- reload 后远端 bundle SHA256 已变为 441c9cddc0da17bd4935686716e8ef1133f6fab82a76742c02c6e1fd5d174671，与本地一致。

## 固定样本重验收结果

重跑脚本 [legalcoop-api-node/scripts/run-case-list-semantics-fixture-acceptance.mjs](../../legalcoop-api-node/scripts/run-case-list-semantics-fixture-acceptance.mjs) 后，结果为：

- Prepared fixtures: 5
- Execution fixtures found: 4
- Terminated fixtures found: 2
- API acceptance failures: 0
- DTO root field gaps: 0
- Browser acceptance: passed

最新原始报告见 [legalcoop-api-node/temp/case-list-semantics-fixtures/latest-report.json](../../legalcoop-api-node/temp/case-list-semantics-fixtures/latest-report.json)。

### execution 视图

- CASE-XFEQ8RV9 / A2026050010 / FIRST_ENFORCEMENT
- CASE-FV65WTYM / A2026050011 / RESTORED_ENFORCEMENT
- CASE-L3NBE2V4 / A2026050012 / POST_TERMINATION_THIS_TIME_MANAGING
- CASE-N3JJN7TM / A2026050013 / POST_TERMINATED_EXECUTION

### terminated 视图

- CASE-L3NBE2V4 / A2026050012 / POST_TERMINATION_THIS_TIME_MANAGING
- CASE-N3JJN7TM / A2026050013 / POST_TERMINATED_EXECUTION

### 非执行排除样本

- CASE-MX3ACG3S / A2026050014 未进入 execution 或 terminated

## DTO 根字段状态

部署后再次直接查询 test API，固定样本上的以下根字段已恢复：

- assistantLawyerNames
- relatedCaseNo
- executionBasisNo
- closedAt

其中：

- 首执多承办样本 CASE-XFEQ8RV9 已返回协办人数组 “赵章军、卢晓曼”。
- 两条终本样本 CASE-L3NBE2V4 与 CASE-N3JJN7TM 已返回 closedAt=2026-05-19。

因此，在本轮固定样本验收范围内，DTO 根字段缺口已经不存在，不应再把“assistantLawyerNames / relatedCaseNo / executionBasisNo / closedAt 缺失”继续归因到当前 test live 版本。

## 最终判断

- test live 部署前并未运行当前本地版本。
- execution 透镜实际包含的 mainStatusCode 在远端旧版本里已经有 6 个，但 execution 分支仍额外排除了 terminatedClause，这才是终本样本未进入 execution 的直接原因。
- 本轮没有改业务代码，只做了 test live 最小 bundle 部署与 reload。
- 需要部署 / 重启：已执行，且已完成。
- 固定样本验收：已重跑，execution / terminated 归属已通过。
- DTO 根字段缺口：在本轮固定样本范围内已不存在。

## 下一步建议

当前不应立即进入 live DTO 根字段收口。

更合理的下一步是：

- 基于当前 test live 已对齐版本，补做一轮更广的非样本 live spot-check，确认普通列表数据也没有回退。
- 若该轮 spot-check 仍发现 DTO 根字段缺口，再单独进入 DTO 根字段收口；不要再与 execution 透镜问题混做一轮大改。

## 相关依据

- 本地当前透镜规则：[legalcoop-api-node/vite-config-bundle.mjs](../../legalcoop-api-node/vite-config-bundle.mjs#L370-L391)
- 固定样本脚本：[legalcoop-api-node/scripts/run-case-list-semantics-fixture-acceptance.mjs](../../legalcoop-api-node/scripts/run-case-list-semantics-fixture-acceptance.mjs)
- 部署前失败验收记录：[reports/case-list-semantics/2026-05-20-execution-terminated-fixed-fixture-acceptance.md](2026-05-20-execution-terminated-fixed-fixture-acceptance.md)
- 本轮重验收报告：[legalcoop-api-node/temp/case-list-semantics-fixtures/latest-report.json](../../legalcoop-api-node/temp/case-list-semantics-fixtures/latest-report.json)