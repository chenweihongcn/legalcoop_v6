<template>
<div class="dict-manage theme-ops-density">
  <header class="dm-page-header">
    <div class="dm-page-main">
      <p class="dm-page-eyebrow">平台真源治理</p>
      <h1>字典体系</h1>
      <p class="dm-page-desc">平台内置业务字典只读总览。业务页面与本页读取同一套平台字典真源，运营视图优先展示当前分册的可用项、检索入口和执行表面。</p>
    </div>
    <div class="dm-page-side">
      <span class="dm-side-label">当前查看目录</span>
      <strong class="dm-side-title">{{ activeTabMeta?.label || '字典目录' }}</strong>
      <p class="dm-side-note">{{ activeTabMeta?.description || '平台只读字典分册。' }}</p>
    </div>
  </header>

  <section class="dm-kpi-strip">
    <article v-for="item in dictKpiCards" :key="item.label" class="dm-kpi-card">
      <span class="dm-kpi-label">{{ item.label }}</span>
      <strong class="dm-kpi-value">{{ item.value }}</strong>
      <span class="dm-kpi-note">{{ item.note }}</span>
    </article>
  </section>

  <nav class="dm-tabs">
    <button
      v-for="tab in visiblePanelTabs" :key="tab.key"
      :class="['dm-tab', { active: activeTab === tab.key }]"
      @click="switchPanelTab(tab.key)"
    >
      <span class="tab-icon">{{ tab.icon }}</span>
      <span class="tab-copy">
        <span class="tab-label">{{ tab.label }}</span>
        <span class="tab-desc">{{ tab.description }}</span>
      </span>
      <span class="tab-metric">{{ getOverviewCount(tab.key) }}</span>
      <span class="tab-summary">{{ getOverviewSummary(tab.key) }}</span>
    </button>
  </nav>

  <section class="dm-filter-bar">
    <template v-if="isStagePanelActive">
      <label class="dm-filter-field">
        <span class="dm-filter-label">展示范围</span>
        <select v-model="stageDisplayMode" class="dm-filter-select">
          <option value="ALL">全部阶段</option>
          <option value="CONFIGURED">仅看有配置项</option>
        </select>
      </label>
      <label class="dm-filter-field">
        <span class="dm-filter-label">信息视角</span>
        <select v-model="stageInfoMode" class="dm-filter-select">
          <option value="BUSINESS">业务视角</option>
          <option value="TECHNICAL">技术视角</option>
        </select>
      </label>
      <label class="dm-filter-field dm-filter-search">
        <span class="dm-filter-label">阶段检索</span>
        <input v-model="stageStatusKeyword" class="dm-filter-input" placeholder="搜索阶段名称 / 说明" />
      </label>
      <div class="dm-filter-actions">
        <button class="dm-btn" @click="resetStageOpsFilters">重置</button>
      </div>
    </template>
    <template v-else>
      <div class="dm-filter-summary">
        <span class="meta-tag readonly">平台只读</span>
        <strong>{{ activeTabMeta?.label || '字典目录' }}</strong>
        <span>{{ getOverviewSummary(activeTab) }}</span>
      </div>
      <div class="dm-filter-actions">
        <button class="dm-btn" @click="switchPanelTab('STAGE')">回到阶段总览</button>
      </div>
    </template>
  </section>

  <section v-if="isStagePanelActive" class="dm-panel">
    <div class="panel-toolbar">
      <div>
        <h2>客观阶段字典</h2>
        <span class="panel-hint">阶段中文名、适用说明、业务字段、任务模板、阶段适用事项和流转规则由平台统一治理，本页仅用于只读查看。</span>
      </div>
      <div class="toolbar-actions">
        <span class="meta-tag builtin">平台内置</span>
        <span class="meta-tag readonly">只读</span>
      </div>
    </div>

    <div class="stage-config-shell">
      <aside class="stage-config-rail">
        <div class="rail-list">
          <button
            v-for="item in stageMainStatusItems"
            :key="item.code"
            :class="['rail-item', { active: currentMainStatusCode === item.code }]"
            @click="selectMainStatus(item.code)"
          >
            <div class="rail-item-head">
              <span class="rail-item-title">{{ item.displayLabel || item.name }}</span>
              <span :class="['status-badge', item.displayEnabled !== false ? 'enabled' : 'disabled']">{{ item.displayEnabled !== false ? '展示中' : '已隐藏' }}</span>
            </div>
            <div class="rail-item-desc">{{ item.helpText || item.description || '本阶段暂无适用说明。' }}</div>
            <div class="rail-item-meta">
              <span class="meta-tag">{{ item.fieldSchemaCount }} 个业务字段</span>
              <span class="meta-tag">{{ item.taskTemplateCount }} 个任务模板</span>
              <span class="meta-tag">{{ item.matterRuleCount }} 个适用事项规则</span>
              <span class="meta-tag">{{ item.transitionRuleCount }} 条流转规则</span>
            </div>
          </button>
          <div v-if="!stageMainStatusItems.length" class="rail-empty">未匹配到阶段。</div>
        </div>
      </aside>

      <div class="stage-config-main">
        <div class="stage-summary-card" v-if="selectedMainStatusMeta">
          <div class="summary-head">
            <div>
              <div class="summary-kicker">平台固定客观阶段</div>
              <h3>{{ selectedMainStatusMeta.displayLabel || selectedMainStatusMeta.name }}</h3>
            </div>
            <div class="summary-badges">
              <span class="meta-tag builtin">平台内置</span>
              <span class="meta-tag readonly">只读</span>
              <span :class="['status-badge', selectedMainStatusMeta.displayEnabled !== false ? 'enabled' : 'disabled']">{{ selectedMainStatusMeta.displayEnabled !== false ? '展示中' : '已隐藏' }}</span>
              <span :class="['status-badge', selectedMainStatusMeta.status.toLowerCase()]">{{ DICT_ITEM_STATUS_LABELS[selectedMainStatusMeta.status] }}</span>
            </div>
          </div>
          <p class="summary-desc">{{ selectedMainStatusMeta.description || '该阶段暂无业务说明。' }}</p>
          <p v-if="selectedMainStatusMeta.helpText" class="summary-help">{{ selectedMainStatusMeta.helpText }}</p>
          <div class="summary-meta">
            <span class="meta-tag">{{ selectedMainStatusStats?.fieldSchemaCount || 0 }} 个业务字段</span>
            <span class="meta-tag">{{ selectedMainStatusStats?.taskTemplateCount || 0 }} 个任务模板</span>
            <span class="meta-tag">{{ selectedMainStatusStats?.matterRuleCount || 0 }} 个阶段适用事项</span>
            <span class="meta-tag">{{ selectedMainStatusStats?.transitionRuleCount || 0 }} 条流转规则</span>
          </div>
          <div class="summary-basic-grid" v-if="selectedMainStatusStats">
            <div class="summary-basic-item">
              <span class="summary-tech-label">阶段名称</span>
              <strong>{{ selectedMainStatusMeta.displayLabel || selectedMainStatusMeta.name }}</strong>
            </div>
            <div class="summary-basic-item">
              <span class="summary-tech-label">适用说明</span>
              <span>{{ selectedMainStatusMeta.helpText || selectedMainStatusMeta.description || '本阶段暂无适用说明。' }}</span>
            </div>
            <div class="summary-basic-item">
              <span class="summary-tech-label">展示状态</span>
              <span>{{ selectedMainStatusMeta.displayEnabled !== false ? '当前对业务页面展示' : '当前未对业务页面展示' }}</span>
            </div>
            <div class="summary-basic-item">
              <span class="summary-tech-label">当前配置</span>
              <span>{{ selectedMainStatusStats.fieldSchemaCount }} 个字段、{{ selectedMainStatusStats.taskTemplateCount }} 个任务模板、{{ selectedMainStatusStats.matterRuleCount }} 个阶段适用事项、{{ selectedMainStatusStats.transitionRuleCount }} 条流转规则</span>
            </div>
          </div>
          <div v-if="showStageTechnicalInfo" class="summary-tech-grid">
            <div>
              <span class="summary-tech-label">稳定编码</span>
              <span class="code-cell">{{ selectedMainStatusMeta.code }}</span>
            </div>
            <div>
              <span class="summary-tech-label">排序号</span>
              <span>{{ selectedMainStatusMeta.sortOrder }}</span>
            </div>
            <div>
              <span class="summary-tech-label">图标标识</span>
              <span>{{ selectedMainStatusMeta.iconName || '未配置' }}</span>
            </div>
            <div>
              <span class="summary-tech-label">强调色</span>
              <span>{{ selectedMainStatusMeta.accentColor || '未配置' }}</span>
            </div>
          </div>
        </div>

        <div v-if="selectedMainStatusMeta" class="stage-detail-tabs">
          <button
            v-for="tab in stageSectionTabs"
            :key="tab.key"
            :class="['stage-detail-tab', { active: activeStageDetailTab === tab.key }]"
            @click="activeStageDetailTab = tab.key"
          >
            <span class="stage-detail-tab-label">{{ tab.label }}</span>
            <span class="stage-detail-tab-meta">{{ tab.count }} · {{ tab.hint }}</span>
          </button>
        </div>

        <div v-if="activeStageDetailTab === 'FIELDS'" class="dm-sub-section">
          <div class="sub-header">
            <div>
              <h3>业务字段</h3>
              <span class="panel-hint">本阶段的专属字段由平台统一维护，普通视图只展示字段摘要。</span>
            </div>
          </div>
          <table class="dm-table">
            <thead>
              <tr>
                <th style="width:48px">序号</th>
                <th>版本</th>
                <th>字段预览</th>
                <th style="width:90px">字段数</th>
                <th style="width:80px">状态</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, idx) in filteredStageFieldSchemas" :key="`${item.mainStatusCode}-${item.schemaVersion}`" :class="{ disabled: !item.enabled }">
                <td>{{ idx + 1 }}</td>
                <td>V{{ item.schemaVersion }}</td>
                <td class="desc-cell">
                  <div>{{ formatStageFieldPreview(item.fieldSchemaJson) }}</div>
                  <div v-if="showStageTechnicalInfo" class="cell-sub">{{ item.mainStatusCode }}</div>
                </td>
                <td>{{ stageFieldSummaryCount(item.fieldSchemaJson) }}</td>
                <td><span :class="['status-badge', item.enabled ? 'enabled' : 'disabled']">{{ item.enabled ? '启用' : '停用' }}</span></td>
              </tr>
              <tr v-if="!filteredStageFieldSchemas.length">
                <td colspan="5" class="desc-cell">本阶段暂无专属字段。</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="activeStageDetailTab === 'TASKS'" class="dm-sub-section">
          <div class="sub-header">
            <div>
              <h3>任务模板</h3>
              <span class="panel-hint">任务模板由平台统一治理，普通租户只查看模板名称、类型与责任归属。</span>
            </div>
          </div>
          <table class="dm-table">
            <thead>
              <tr>
                <th style="width:48px">序号</th>
                <th>模板名称</th>
                <th style="width:110px">类型</th>
                <th style="width:110px">负责人</th>
                <th style="width:70px">必做</th>
                <th style="width:90px">字段数</th>
                <th style="width:80px">状态</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, idx) in filteredStageTaskTemplates" :key="`${item.mainStatusCode}-${item.taskCode}`" :class="{ disabled: !item.enabled }">
                <td>{{ idx + 1 }}</td>
                <td>
                  <strong>{{ item.taskName }}</strong>
                  <div v-if="showStageTechnicalInfo" class="cell-sub">{{ item.taskCode }}</div>
                </td>
                <td>{{ getTaskTypeLabel(item.taskType) }}</td>
                <td>{{ getTaskOwnerRoleLabel(item.ownerRoleCode) }}</td>
                <td>{{ item.requiredFlag ? '是' : '否' }}</td>
                <td>{{ stageFieldSummaryCount(item.fieldSchemaJson as Record<string, unknown>) }}</td>
                <td><span :class="['status-badge', item.enabled ? 'enabled' : 'disabled']">{{ item.enabled ? '启用' : '停用' }}</span></td>
              </tr>
              <tr v-if="!filteredStageTaskTemplates.length">
                <td colspan="7" class="desc-cell">本阶段暂无任务模板。</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="activeStageDetailTab === 'MATTERS'" class="dm-sub-section">
          <div class="sub-header">
            <div>
              <h3>阶段适用事项</h3>
              <span class="panel-hint">阶段事项规则统一关联平台标准事项，普通视图仅展示标准事项中文名，不展示旧 matter code。</span>
            </div>
          </div>
          <table class="dm-table">
            <thead>
              <tr>
                <th style="width:48px">序号</th>
                <th>规则名称</th>
                <th>必须适用事项</th>
                <th>满足其一事项</th>
                <th style="width:80px">阻断模式</th>
                <th style="width:80px">状态</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, idx) in filteredStageMatterRules" :key="`${item.mainStatusCode}-${item.code}`" :class="{ disabled: !item.enabled }">
                <td>{{ idx + 1 }}</td>
                <td>
                  <strong>{{ item.name }}</strong>
                  <div v-if="showStageTechnicalInfo" class="cell-sub">{{ item.code }}</div>
                </td>
                <td class="desc-cell">{{ formatMatterCodes(item.requiredMatterCodes || item.requiredMainItemCodes || []) }}</td>
                <td class="desc-cell">{{ formatMatterCodes(item.requiredAnyOfMatterCodes || item.requiredAnyOfMainItemCodes || []) }}</td>
                <td><span class="meta-tag">{{ item.blockMode }}</span></td>
                <td><span :class="['status-badge', item.enabled ? 'enabled' : 'disabled']">{{ item.enabled ? '启用' : '停用' }}</span></td>
              </tr>
              <tr v-if="!filteredStageMatterRules.length">
                <td colspan="6" class="desc-cell">本阶段暂无阶段适用事项。</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="activeStageDetailTab === 'TRANSITIONS'" class="dm-sub-section">
          <div class="sub-header">
            <div>
              <h3>流转规则</h3>
              <span class="panel-hint">仅展示当前阶段作为源或目标时的业务流转要求，编辑和启停入口已移至平台治理页。</span>
            </div>
            <div class="rel-filter">
              <button
                :class="['dm-btn-sm', { active: transitionDirectionFilter === 'BOTH' }]"
                @click="transitionDirectionFilter = 'BOTH'"
              >全部 {{ transitionRuleSummary.fromCount + transitionRuleSummary.toCount }}</button>
              <button
                :class="['dm-btn-sm', { active: transitionDirectionFilter === 'FROM' }]"
                @click="transitionDirectionFilter = 'FROM'"
              >作为源 {{ transitionRuleSummary.fromCount }}</button>
              <button
                :class="['dm-btn-sm', { active: transitionDirectionFilter === 'TO' }]"
                @click="transitionDirectionFilter = 'TO'"
              >作为目标 {{ transitionRuleSummary.toCount }}</button>
              <button
                :class="['dm-btn-sm', { active: showOnlyEnabledTransitionRules }]"
                @click="showOnlyEnabledTransitionRules = !showOnlyEnabledTransitionRules"
              >仅看启用规则</button>
              <button class="dm-btn-sm" @click="resetTransitionFilter">重置筛选</button>
            </div>
          </div>
          <table class="dm-table">
            <thead>
              <tr>
                <th style="width:48px">序号</th>
                <th>源阶段</th>
                <th>目标阶段</th>
                <th style="width:80px">阻断模式</th>
                <th>必备事项</th>
                <th>必填字段</th>
                <th>提示语</th>
                <th style="width:80px">状态</th>
                <th style="width:120px">定位</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(rule, idx) in filteredTransitionRules" :key="`${rule.fromMainStatusCode}-${rule.toMainStatusCode}`" :class="{ disabled: !rule.enabled }">
                <td>{{ idx + 1 }}</td>
                <td>
                  {{ getMainStatusLabel(rule.fromMainStatusCode) }}
                  <div v-if="showStageTechnicalInfo" class="cell-sub">{{ rule.fromMainStatusCode }}</div>
                </td>
                <td>
                  {{ getMainStatusLabel(rule.toMainStatusCode) }}
                  <div v-if="showStageTechnicalInfo" class="cell-sub">{{ rule.toMainStatusCode }}</div>
                </td>
                <td><span class="meta-tag">{{ rule.blockMode }}</span></td>
                <td class="desc-cell">{{ formatTransitionTaskSummary(rule) }}</td>
                <td class="desc-cell">{{ formatTransitionFieldSummary(rule) }}</td>
                <td class="desc-cell">{{ rule.messageTemplate || '—' }}</td>
                <td><span :class="['status-badge', rule.enabled ? 'enabled' : 'disabled']">{{ rule.enabled ? '启用' : '停用' }}</span></td>
                <td>
                  <div class="rel-action-group">
                    <button class="dm-btn-sm" @click="focusTransitionFrom(rule)">看源</button>
                    <button class="dm-btn-sm" @click="focusTransitionTo(rule)">看目标</button>
                  </div>
                </td>
              </tr>
              <tr v-if="!filteredTransitionRules.length">
                <td colspan="8" class="desc-cell">本阶段暂无流转规则。</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>

  <!-- ═══ 案件状态字典面板 ═══ -->
  <section v-if="isCaseStatusPanelActive" class="dm-panel">
    <div class="panel-toolbar">
      <div>
        <h2>案件状态字典</h2>
        <span class="panel-hint">案件状态、办理口径、程序角色和关系标签统一读取平台治理结果，本页仅做只读查看。</span>
      </div>
      <div class="toolbar-actions">
        <span class="meta-tag builtin">平台内置</span>
        <span class="meta-tag readonly">只读</span>
      </div>
    </div>
    <div v-if="caseStatusLoadError" class="readonly-note">{{ caseStatusLoadError }}</div>

    <div class="dm-sub-section" v-if="caseStatusDerivedPreview.length">
      <div class="sub-header">
        <div>
          <h3>派生口径预览</h3>
          <span class="panel-hint">派生口径用于业务理解，技术编码默认隐藏。</span>
        </div>
      </div>
      <table class="dm-table">
        <thead>
          <tr>
            <th>派生口径</th>
            <th>来源客观阶段</th>
            <th style="width:80px">状态</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="item in caseStatusDerivedPreview" :key="item.derivedCode">
            <td>{{ item.derivedName }}</td>
            <td>{{ item.sourceName || item.sourceCode }}</td>
            <td><span :class="['status-badge', item.mapped ? 'enabled' : 'disabled']">{{ item.mapped ? '已映射' : '待检查' }}</span></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-for="section in caseStatusConfigSections" :key="section.layer" class="dm-sub-section">
      <div class="sub-header">
        <div>
          <h3>{{ section.label }}</h3>
          <span class="panel-hint">{{ section.hint }}</span>
        </div>
      </div>
      <div v-for="group in section.groups" :key="group.dictType" class="dm-sub-section inner-sub-section">
        <div class="sub-header">
          <h3>{{ CASE_STATUS_DICT_TYPE_LABELS[group.dictType] }}</h3>
        </div>
        <table class="dm-table">
          <thead>
            <tr>
              <th style="width:48px">序号</th>
              <th>名称</th>
              <th>映射 / 适用范围</th>
              <th>说明</th>
              <th style="width:80px">状态</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, idx) in group.items" :key="`${group.dictType}-${item.code}`" :class="{ disabled: item.status !== 'ENABLED' }">
              <td>{{ idx + 1 }}</td>
              <td><strong>{{ item.name }}</strong></td>
              <td class="desc-cell">{{ formatCaseStatusMapping(item) }}</td>
              <td class="desc-cell">{{ item.description || '—' }}</td>
              <td><span :class="['status-badge', item.status.toLowerCase()]">{{ DICT_ITEM_STATUS_LABELS[item.status as DictItemStatus] }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </section>

  <!-- ═══ 财产字典面板 ═══ -->
  <section v-if="isPropertyPanelActive" class="dm-panel">
    <div class="panel-toolbar">
      <h2>财产字典</h2>
      <span class="panel-hint">PAC 平台财产目录是真源；本页仅只读展示一级类与二级类型，租户不再维护核心骨架。</span>
      <div class="toolbar-actions">
        <span class="meta-tag builtin">平台内置</span>
        <span class="meta-tag readonly">只读</span>
      </div>
    </div>
    <div class="readonly-note">{{ PROPERTY_DICT_LOCK_MESSAGE }}</div>
    <div v-if="propertyLoadError" class="readonly-note">{{ propertyLoadError }}</div>

    <div class="dm-property-tree">
      <div v-for="l1 in propertyTree" :key="l1.code" class="prop-l1-group">
        <div :class="['prop-l1-row', { disabled: l1.status !== 'ENABLED' }]">
          <span class="prop-icon">{{ l1.icon }}</span>
          <span class="prop-name"><strong>{{ l1.name }}</strong></span>
          <span v-if="l1.isCommon" class="meta-tag common">常用</span>
          <span :class="['status-badge', l1.status.toLowerCase()]">{{ DICT_ITEM_STATUS_LABELS[l1.status] }}</span>
          <span class="prop-desc">{{ l1.description }}</span>
          <div class="prop-actions">
            <span class="meta-tag readonly">只读</span>
          </div>
        </div>
        <div class="prop-l2-list" v-if="l1.children && l1.children.length">
          <div
            v-for="l2 in l1.children" :key="l2.code"
            :class="['prop-l2-row', { disabled: l2.status !== 'ENABLED' }]"
          >
            <span class="prop-l2-indent">└</span>
            <span class="prop-name">{{ l2.name }}</span>
            <span v-if="l2.isCommon" class="meta-tag common">常用</span>
            <span :class="['status-badge', l2.status.toLowerCase()]">{{ DICT_ITEM_STATUS_LABELS[l2.status] }}</span>
            <span class="prop-desc">{{ l2.description }}</span>
            <div class="prop-actions">
              <span class="meta-tag readonly">只读</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <!-- ═══ 线索字典面板 ═══ -->
  <section v-if="isCluePanelActive" class="dm-panel">
    <div class="panel-toolbar">
      <h2>线索字典</h2>
      <span class="panel-hint">平台标准线索目录是唯一真源。扩展治理能力已迁移到平台规则治理页，本页仅保留只读展示。</span>
      <div class="toolbar-actions">
        <span class="meta-tag builtin">平台内置</span>
        <span class="meta-tag readonly">只读</span>
      </div>
    </div>

    <div class="governance-banner">
      <span class="meta-tag custom">锁定策略</span>
      <span class="banner-text">核心线索类型、内部编码、父子关系和转换规则均由平台治理，本页不再提供新增核心类型、改码、改层级、改规则或停用平台内置项的入口。</span>
    </div>

    <div v-if="clueLoadError" class="readonly-note">{{ clueLoadError }}</div>

    <div class="dm-sub-section">
      <div class="sub-header">
        <div>
          <h3>平台内置标准目录</h3>
          <div class="readonly-note">只读展示：租户不能编辑平台内置项，不能修改父子关系、转换规则或稳定编码。</div>
        </div>
      </div>

      <table class="dm-table">
        <thead>
          <tr>
            <th style="width:48px">序号</th>
            <th>业务边界</th>
            <th>标准类型</th>
            <th>转换治理规则</th>
            <th>说明</th>
          </tr>
        </thead>
        <tbody>
          <tr v-if="!clueStandardRows.length">
            <td colspan="5" class="desc-cell">当前未加载到平台线索标准目录。</td>
          </tr>
          <tr v-for="(row, idx) in clueStandardRows" :key="row.type.typeCode" :class="{ disabled: row.type.status !== 'ENABLED' }">
            <td>{{ idx + 1 }}</td>
            <td>
              <strong>{{ row.categoryName }}</strong>
              <div class="cell-sub">{{ row.type.categoryCode }}</div>
            </td>
            <td>
              <strong>{{ row.type.nameZh }}</strong>
              <div class="cell-sub">{{ row.type.typeKey }}</div>
            </td>
            <td class="desc-cell">{{ formatClueRuleSummary(row.rules) }}</td>
            <td class="desc-cell">{{ row.type.description || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="dm-sub-section">
      <div class="sub-header">
        <div>
          <h3>扩展治理入口</h3>
          <div class="readonly-note">来源、渠道、标签、展示别名和说明模板治理已迁移到平台规则治理页；普通字典页不再展示新增、编辑、停用或技术 JSON 工具。</div>
        </div>
      </div>
      <div class="readonly-note">当前租户已有 {{ clueExtensionItems.length }} 条扩展治理记录；如需调整，请由平台规则治理页面统一维护。</div>
    </div>

  </section>

  <!-- ═══ 身份与角色字典面板 ═══ -->
  <section v-if="isIdentityRolePanelActive" class="dm-panel">
    <div class="panel-toolbar">
      <h2>身份与角色字典</h2>
      <span class="panel-hint">主体归属、实体类型、程序角色与关系标签统一读取平台治理结果，本页不再提供租户写入口。</span>
      <div class="toolbar-actions">
        <span class="meta-tag builtin">平台内置</span>
        <span class="meta-tag readonly">只读</span>
      </div>
    </div>
    <div v-if="identityRoleLoadError" class="readonly-note">{{ identityRoleLoadError }}</div>

    <div class="governance-banner">
      <span class="meta-tag custom">治理规则</span>
      <span class="banner-text">程序角色必须映射到有效子程序；关系标签可配置适用主体类型（空值表示全部主体）。</span>
    </div>

    <div class="dm-sub-section">
      <div class="sub-header">
        <h3>人员类型</h3>
      </div>
      <table class="dm-table">
        <thead>
          <tr>
            <th style="width:48px">序号</th>
            <th>名称</th>
            <th>说明</th>
            <th style="width:80px">状态</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(item, idx) in personTypes"
            :key="item.code"
            :data-row-key="getPersonTypeRowKey(item.code)"
            :class="[{ disabled: item.status !== 'ENABLED' }, { 'row-highlight': highlightedIdentityRowKey === getPersonTypeRowKey(item.code) }]"
          >
            <td>{{ idx + 1 }}</td>
            <td><strong>{{ item.name }}</strong></td>
            <td class="desc-cell">{{ item.description || '—' }}</td>
            <td>
              <span :class="['status-badge', item.status.toLowerCase()]">{{ DICT_ITEM_STATUS_LABELS[item.status] }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="dm-sub-section">
      <div class="sub-header">
        <h3>主体归属（阵营层）</h3>
      </div>
      <table class="dm-table">
        <thead>
          <tr>
            <th style="width:48px">序号</th>
            <th>名称</th>
            <th>说明</th>
            <th style="width:80px">状态</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(item, idx) in identitySubjectBaseCategoryItems"
            :key="item.code"
            :data-row-key="getCaseStatusRowKey(item.dictType, item.code)"
            :class="[{ disabled: item.status !== 'ENABLED' }, { 'row-highlight': highlightedIdentityRowKey === getCaseStatusRowKey(item.dictType, item.code) }]"
          >
            <td>{{ idx + 1 }}</td>
            <td><strong>{{ item.name }}</strong></td>
            <td class="desc-cell">{{ item.description || '—' }}</td>
            <td>
              <span :class="['status-badge', item.status.toLowerCase()]">{{ DICT_ITEM_STATUS_LABELS[item.status] }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="dm-sub-section" v-for="group in identityProcedureRoleGroups" :key="group.code">
      <div class="sub-header">
        <h3>程序角色（{{ group.label }}）</h3>
      </div>
      <table class="dm-table">
        <thead>
          <tr>
            <th style="width:48px">序号</th>
            <th>名称</th>
            <th>适用程序</th>
            <th>说明</th>
            <th style="width:80px">状态</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(item, idx) in group.items"
            :key="item.code"
            :data-row-key="getCaseStatusRowKey(item.dictType, item.code)"
            :class="[{ disabled: item.status !== 'ENABLED' }, { 'row-highlight': highlightedIdentityRowKey === getCaseStatusRowKey(item.dictType, item.code) }]"
          >
            <td>{{ idx + 1 }}</td>
            <td><strong>{{ item.name }}</strong></td>
            <td>{{ formatCaseStatusMapping(item) }}</td>
            <td class="desc-cell">{{ item.description || '—' }}</td>
            <td>
              <span :class="['status-badge', item.status.toLowerCase()]">{{ DICT_ITEM_STATUS_LABELS[item.status] }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="dm-sub-section">
      <div class="sub-header">
        <h3>主体关系标签（增强层）</h3>
      </div>
      <table class="dm-table">
        <thead>
          <tr>
            <th style="width:48px">序号</th>
            <th>名称</th>
            <th>适用主体类型</th>
            <th>说明</th>
            <th style="width:80px">状态</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(item, idx) in identityRelationTagItems"
            :key="item.code"
            :data-row-key="getCaseStatusRowKey(item.dictType, item.code)"
            :class="[{ disabled: item.status !== 'ENABLED' }, { 'row-highlight': highlightedIdentityRowKey === getCaseStatusRowKey(item.dictType, item.code) }]"
          >
            <td>{{ idx + 1 }}</td>
            <td><strong>{{ item.name }}</strong></td>
            <td class="desc-cell">{{ formatRelationTagApplicableTypes(item.mappingCode) }}</td>
            <td class="desc-cell">{{ item.description || '—' }}</td>
            <td>
              <span :class="['status-badge', item.status.toLowerCase()]">{{ DICT_ITEM_STATUS_LABELS[item.status] }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

  </section>

  <!-- ═══ 变更日志面板 ═══ -->
  <div class="dm-changelog-section" v-if="changeLogs.length">
    <h3>📝 最近变更日志</h3>
    <div class="changelog-list">
      <div v-for="log in changeLogs" :key="log.id" class="changelog-item">
        <span class="cl-time">{{ formatTime(log.createdAt) }}</span>
        <span class="cl-action">{{ log.action }}</span>
        <span class="cl-category">{{ DICT_CATEGORY_LABELS[log.category] || log.category }}</span>
        <span class="cl-code">{{ log.itemCode }}</span>
        <span class="cl-operator">{{ log.operatorName }}</span>
      </div>
    </div>
  </div>
</div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, nextTick, watch } from 'vue'
import { dictApi } from '../api/dictionary'
import type {
  DictCategory,
  DictPanelTab,
  DictItemStatus,
  CaseStatusDictItem,
  CaseStatusDictType,
  CaseStatusDictLayer,
  MainMatterDictItem,
  SubMatterDictItem,
  PropertyDictItem,
  ClueStandardCatalog,
  ClueStandardRuleItem,
  ClueStandardTypeItem,
  ClueExtensionItem,
  ClueExtensionType,
  DictChangeLog,
  IdentityDictItem,
  StageFieldSchemaField,
  StageFieldSchemaDictItem,
  StageTaskTemplateDictItem,
  TransitionRuleDictItem,
  StageMatterRuleDictItem,
  MatterCategoryDictItem,
  StandardMatterDictItem,
} from '../types/dictionary'
import {
  DICT_PANEL_TABS,
  DICT_ITEM_STATUS_LABELS,
  DICT_CATEGORY_LABELS,
  CASE_STATUS_DICT_LAYER_LABELS,
  CASE_STATUS_DICT_LAYER_HINTS,
  CASE_STATUS_DICT_TYPE_LABELS,
  CASE_STATUS_DICT_TYPE_META,
  CASE_STATUS_READONLY_DICT_TYPES,
  CLUE_EXTENSION_TYPE_LABELS,
} from '../types/dictionary'

// ─── 状态 ───
const visiblePanelTabs = computed(() => DICT_PANEL_TABS.filter(tab => (tab.key as any) !== 'STAGE_GATE'))
const activeTab = ref<DictPanelTab>('STAGE')
const activeTabMeta = computed(() =>
  visiblePanelTabs.value.find(tab => tab.key === activeTab.value) || visiblePanelTabs.value[0]
)
const isStagePanelActive = computed(() => activeTab.value === 'STAGE')
const isCaseStatusPanelActive = computed(() => activeTab.value === 'CASE_STATUS')
const isMatterPanelActive = computed(() => activeTab.value === 'MATTER')
const isPropertyPanelActive = computed(() => activeTab.value === 'PROPERTY')
const isCluePanelActive = computed(() => activeTab.value === 'CLUE')
const isIdentityRolePanelActive = computed(() => activeTab.value === 'IDENTITY_ROLE')
const overview = ref<Record<string, { total: number; enabled: number; disabled: number }> | null>(null)
const changeLogs = ref<DictChangeLog[]>([])

// ─── 新字典：阶段字段 / 阶段事项模板 / 主状态流转规则 ───
const stageFieldSchemas = ref<StageFieldSchemaDictItem[]>([])
const stageTaskTemplates = ref<StageTaskTemplateDictItem[]>([])
const transitionRules = ref<TransitionRuleDictItem[]>([])
const stageMatterRules = ref<StageMatterRuleDictItem[]>([])

type StageFieldEditor = {
  uid: string
  fieldCode: string
  fieldName: string
  dataType: StageFieldSchemaField['dataType']
  required: boolean
  dictType: string
  readonly: boolean
  sortNo: number
  group: string
  description: string
}

type StageSelectionOption = {
  value: string
  label: string
  meta?: string
}

const STAGE_FIELD_DATA_TYPE_LABELS: Record<StageFieldSchemaField['dataType'], string> = {
  STRING: '单行文本',
  TEXT: '长文本',
  NUMBER: '整数',
  DECIMAL: '小数',
  BOOLEAN: '布尔值',
  DATE: '日期',
  DATETIME: '日期时间',
  ENUM: '枚举',
  JSON: 'JSON',
}

const TRANSITION_BUILTIN_FIELD_OPTIONS: StageSelectionOption[] = [
  { value: 'terminationReasonCode', label: '终结执行原因', meta: '系统字段' },
  { value: 'executionCloseTypeCode', label: '执行结案类型', meta: '系统字段' },
  { value: 'preProcedureTypeCode', label: '前置程序类型', meta: '系统字段' },
  { value: 'executionProgressStatusCode', label: '执行推进状态', meta: '系统字段' },
  { value: 'lawyerEntryStageCode', label: '律师介入阶段', meta: '系统字段' },
  { value: 'isRecoverable', label: '是否可恢复执行', meta: '系统字段' },
]

const mainStatusOptions = computed(() =>
  caseStatusItems.value
    .filter(item => item.dictType === 'MAIN_STATUS')
    .sort((a, b) => a.sortOrder - b.sortOrder)
)

type StageDetailTab = 'FIELDS' | 'TASKS' | 'MATTERS' | 'TRANSITIONS'

const stageStatusKeyword = ref('')
const selectedMainStatusCode = ref('')
const showOnlyConfiguredMainStatus = ref(false)
const showStageTechnicalInfo = ref(false)
const activeStageDetailTab = ref<StageDetailTab>('FIELDS')
const stageDisplayMode = computed({
  get: () => (showOnlyConfiguredMainStatus.value ? 'CONFIGURED' : 'ALL'),
  set: (value: string) => {
    showOnlyConfiguredMainStatus.value = value === 'CONFIGURED'
  },
})
const stageInfoMode = computed({
  get: () => (showStageTechnicalInfo.value ? 'TECHNICAL' : 'BUSINESS'),
  set: (value: string) => {
    showStageTechnicalInfo.value = value === 'TECHNICAL'
  },
})

function switchPanelTab(tab: DictPanelTab) {
  activeTab.value = tab
}

function resetStageOpsFilters() {
  stageStatusKeyword.value = ''
  showOnlyConfiguredMainStatus.value = false
  showStageTechnicalInfo.value = false
  activeStageDetailTab.value = 'FIELDS'
}

const filteredMainStatusOptions = computed(() => {
  const kw = stageStatusKeyword.value.trim().toLowerCase()
  if (!kw) return mainStatusOptions.value
  return mainStatusOptions.value.filter(item =>
    [item.code, item.name, item.displayLabel, item.description, item.helpText]
      .filter(Boolean)
      .some(text => String(text).toLowerCase().includes(kw))
  )
})

const currentMainStatusCode = computed(() => {
  if (selectedMainStatusCode.value && mainStatusOptions.value.some(x => x.code === selectedMainStatusCode.value)) {
    return selectedMainStatusCode.value
  }
  return mainStatusOptions.value[0]?.code || ''
})

const selectedMainStatusMeta = computed(() =>
  mainStatusOptions.value.find(item => item.code === currentMainStatusCode.value) || null
)

function createStageFieldEditor(field?: Partial<StageFieldSchemaField>): StageFieldEditor {
  return {
    uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    fieldCode: String(field?.fieldCode || '').trim(),
    fieldName: String(field?.fieldName || '').trim(),
    dataType: (field?.dataType || 'STRING') as StageFieldSchemaField['dataType'],
    required: !!field?.required,
    dictType: String(field?.dictType || '').trim(),
    readonly: !!field?.readonly,
    sortNo: Number(field?.sortNo || 0),
    group: String(field?.group || '').trim(),
    description: String(field?.description || '').trim(),
  }
}

function splitSchemaBase(schema?: StageFieldSchemaDictItem['fieldSchemaJson'] | Record<string, unknown> | null) {
  const source = schema && typeof schema === 'object' ? { ...(schema as Record<string, unknown>) } : {}
  delete (source as Record<string, unknown>).fields
  return source
}

function extractStageFieldEditors(schema?: StageFieldSchemaDictItem['fieldSchemaJson'] | Record<string, unknown> | null) {
  const fields = Array.isArray((schema as any)?.fields) ? ((schema as any).fields as StageFieldSchemaField[]) : []
  return fields
    .slice()
    .sort((a, b) => Number(a.sortNo || 0) - Number(b.sortNo || 0))
    .map(field => createStageFieldEditor(field))
}

function buildStageSchemaPayload(baseSchema: Record<string, unknown>, fields: StageFieldEditor[]) {
  return {
    ...baseSchema,
    fields: fields
      .slice()
      .sort((a, b) => Number(a.sortNo || 0) - Number(b.sortNo || 0))
      .map(field => ({
        ...(field.fieldCode ? { fieldCode: field.fieldCode.trim() } : {}),
        fieldName: field.fieldName.trim(),
        dataType: field.dataType,
        required: field.required,
        ...(field.dictType.trim() ? { dictType: field.dictType.trim() } : {}),
        ...(field.readonly ? { readonly: true } : {}),
        ...(field.sortNo ? { sortNo: Number(field.sortNo || 0) } : {}),
        ...(field.group.trim() ? { group: field.group.trim() } : {}),
        ...(field.description.trim() ? { description: field.description.trim() } : {}),
      })),
  }
}

const latestEnabledStageSchemaMap = computed(() => {
  const map = new Map<string, StageFieldSchemaDictItem>()
  const ordered = stageFieldSchemas.value
    .filter(item => item.enabled)
    .slice()
    .sort((a, b) => Number(b.schemaVersion || 0) - Number(a.schemaVersion || 0))
  for (const item of ordered) {
    if (!map.has(item.mainStatusCode)) {
      map.set(item.mainStatusCode, item)
    }
  }
  return map
})

const stageMainStatusItems = computed(() =>
  filteredMainStatusOptions.value
    .map(item => {
      const fieldSchemaCount = stageFieldSchemas.value.filter(s => s.mainStatusCode === item.code && s.enabled).length
      const taskTemplateCount = stageTaskTemplates.value.filter(s => s.mainStatusCode === item.code && s.enabled).length
      const matterRuleCount = stageMatterRules.value.filter(s => s.mainStatusCode === item.code && s.enabled).length
      const transitionRuleCount = transitionRules.value.filter(s =>
        (s.fromMainStatusCode === item.code || s.toMainStatusCode === item.code) && s.enabled
      ).length
      return {
        ...item,
        fieldSchemaCount,
        taskTemplateCount,
        matterRuleCount,
        transitionRuleCount,
        totalConfigCount: fieldSchemaCount + taskTemplateCount + matterRuleCount + transitionRuleCount,
      }
    })
    .filter(item => !showOnlyConfiguredMainStatus.value || item.totalConfigCount > 0)
)

const selectedMainStatusStats = computed(() =>
  stageMainStatusItems.value.find(item => item.code === currentMainStatusCode.value) || null
)

const stageSectionTabs = computed(() => [
  {
    key: 'FIELDS' as StageDetailTab,
    label: '业务字段',
    count: `${filteredStageFieldSchemas.value.length} 项`,
    hint: '字段清单',
  },
  {
    key: 'TASKS' as StageDetailTab,
    label: '任务模板',
    count: `${filteredStageTaskTemplates.value.length} 项`,
    hint: '执行模板',
  },
  {
    key: 'MATTERS' as StageDetailTab,
    label: '阶段适用事项',
    count: `${filteredStageMatterRules.value.length} 项`,
    hint: '适用范围',
  },
  {
    key: 'TRANSITIONS' as StageDetailTab,
    label: '流转规则',
    count: `${filteredTransitionRules.value.length} 条`,
    hint: transitionDirectionFilter.value === 'BOTH' ? '双向视图' : transitionDirectionFilter.value === 'FROM' ? '出站视图' : '入站视图',
  },
])

const dictKpiCards = computed(() => {
  const stats = resolveOverviewStats(activeTab.value)
  return [
    { label: '当前目录可用项', value: String(stats.enabled), note: getOverviewSummary(activeTab.value) },
    { label: '当前目录总量', value: String(stats.total), note: stats.disabled > 0 ? `停用 ${stats.disabled}` : '全部已纳入真源' },
    { label: '只读分册', value: String(visiblePanelTabs.value.length), note: '平台治理统一口径' },
    isStagePanelActive.value
      ? {
          label: '当前阶段配置点',
          value: String(selectedMainStatusStats.value?.totalConfigCount || 0),
          note: `字段 ${selectedMainStatusStats.value?.fieldSchemaCount || 0} · 模板 ${selectedMainStatusStats.value?.taskTemplateCount || 0}`,
        }
      : {
          label: '最近变更',
          value: String(changeLogs.value.length),
          note: '只读审计记录',
        },
  ]
})

const filteredStageFieldSchemas = computed(() =>
  stageFieldSchemas.value
    .filter(item => item.mainStatusCode === currentMainStatusCode.value)
    .slice()
    .sort((a, b) => Number(b.schemaVersion || 0) - Number(a.schemaVersion || 0))
)

const filteredStageTaskTemplates = computed(() =>
  stageTaskTemplates.value
    .filter(item => item.mainStatusCode === currentMainStatusCode.value)
    .slice()
    .sort((a, b) => Number(a.sortNo || 0) - Number(b.sortNo || 0) || String(a.taskName || '').localeCompare(String(b.taskName || '')))
)

const filteredStageMatterRules = computed(() =>
  stageMatterRules.value
    .filter(item => item.mainStatusCode === currentMainStatusCode.value)
    .slice()
    .sort((a, b) => Number(a.sortNo || 0) - Number(b.sortNo || 0) || String(a.name || '').localeCompare(String(b.name || '')))
)

const transitionDirectionFilter = ref<'BOTH' | 'FROM' | 'TO'>('BOTH')
const showOnlyEnabledTransitionRules = ref(false)

const mainStatusSortOrderMap = computed(() => {
  const out = new Map<string, number>()
  for (const [index, item] of mainStatusOptions.value.entries()) {
    out.set(item.code, Number(item.sortOrder || (index + 1) * 10))
  }
  return out
})

const transitionRuleSummary = computed(() => {
  const code = currentMainStatusCode.value
  return {
    fromCount: transitionRules.value.filter(item => item.fromMainStatusCode === code).length,
    toCount: transitionRules.value.filter(item => item.toMainStatusCode === code).length,
  }
})

const filteredTransitionRules = computed(() =>
  transitionRules.value
    .filter(item => {
      const asFrom = item.fromMainStatusCode === currentMainStatusCode.value
      const asTo = item.toMainStatusCode === currentMainStatusCode.value
      if (transitionDirectionFilter.value === 'FROM') return asFrom
      if (transitionDirectionFilter.value === 'TO') return asTo
      return asFrom || asTo
    })
    .filter(item => !showOnlyEnabledTransitionRules.value || item.enabled)
    .slice()
    .sort((a, b) => {
      if (!!a.enabled !== !!b.enabled) return a.enabled ? -1 : 1
      const fromDiff = (mainStatusSortOrderMap.value.get(a.fromMainStatusCode) || 9999) - (mainStatusSortOrderMap.value.get(b.fromMainStatusCode) || 9999)
      if (fromDiff !== 0) return fromDiff
      const toDiff = (mainStatusSortOrderMap.value.get(a.toMainStatusCode) || 9999) - (mainStatusSortOrderMap.value.get(b.toMainStatusCode) || 9999)
      if (toDiff !== 0) return toDiff
      return `${a.fromMainStatusCode}-${a.toMainStatusCode}`.localeCompare(`${b.fromMainStatusCode}-${b.toMainStatusCode}`)
    })
)

function selectMainStatus(code: string) {
  selectedMainStatusCode.value = code
}

function focusTransitionFrom(rule: TransitionRuleDictItem) {
  selectedMainStatusCode.value = rule.fromMainStatusCode
  transitionDirectionFilter.value = 'FROM'
}

function focusTransitionTo(rule: TransitionRuleDictItem) {
  selectedMainStatusCode.value = rule.toMainStatusCode
  transitionDirectionFilter.value = 'TO'
}

function resetTransitionFilter() {
  transitionDirectionFilter.value = 'BOTH'
  showOnlyEnabledTransitionRules.value = false
}

function getMainStatusLabel(code: string): string {
  const found = mainStatusOptions.value.find(item => item.code === code)
  return found?.displayLabel || found?.name || code
}

function formatMainStatusOption(item: CaseStatusDictItem): string {
  const label = item.displayLabel || item.name || item.code
  return showStageTechnicalInfo.value ? `${label} · ${item.code}` : label
}

function stageFieldSummaryCount(schemaJson?: StageFieldSchemaDictItem['fieldSchemaJson'] | Record<string, unknown> | null): number {
  return extractStageFieldEditors(schemaJson).length
}

function formatStageFieldPreview(schemaJson?: StageFieldSchemaDictItem['fieldSchemaJson'] | Record<string, unknown> | null): string {
  const fields = extractStageFieldEditors(schemaJson)
  if (!fields.length) return '未配置字段'
  const names = fields.map(field => field.fieldName || field.fieldCode).filter(Boolean)
  const preview = names.slice(0, 3).join(' / ')
  return names.length > 3 ? `${preview} 等 ${names.length} 项` : preview
}

function appendUnknownSelections(options: StageSelectionOption[], values: string[]) {
  const map = new Map(options.map(option => [option.value, option] as const))
  for (const value of values) {
    const normalized = String(value || '').trim()
    if (normalized && !map.has(normalized)) {
      map.set(normalized, { value: normalized, label: normalized, meta: '历史配置' })
    }
  }
  return Array.from(map.values())
}

function getStageTaskOptions(mainStatusCode: string, selectedValues: string[] = []): StageSelectionOption[] {
  const base = stageTaskTemplates.value
    .filter(item => item.mainStatusCode === mainStatusCode)
    .slice()
    .sort((a, b) => Number(a.sortNo || 0) - Number(b.sortNo || 0))
    .map(item => ({
      value: item.taskCode,
      label: item.taskName,
      meta: getTaskTypeLabel(item.taskType),
    }))
  return appendUnknownSelections(base, selectedValues)
}

function getStageFieldOptions(mainStatusCode: string, selectedValues: string[] = []): StageSelectionOption[] {
  const schema = latestEnabledStageSchemaMap.value.get(mainStatusCode)
  const schemaOptions = extractStageFieldEditors(schema?.fieldSchemaJson).map(field => ({
    value: field.fieldCode,
    label: field.fieldName || field.fieldCode,
    meta: STAGE_FIELD_DATA_TYPE_LABELS[field.dataType],
  }))
  const deduped = appendUnknownSelections([...schemaOptions, ...TRANSITION_BUILTIN_FIELD_OPTIONS], selectedValues)
  return deduped
}

function getTaskOptionLabel(taskCode: string, mainStatusCode = currentMainStatusCode.value): string {
  return getStageTaskOptions(mainStatusCode, [taskCode]).find(item => item.value === taskCode)?.label || taskCode
}

function extractRequiredFieldCodes(rule: TransitionRuleDictItem | { requiredFieldRules?: Array<Record<string, unknown>> }): string[] {
  return Array.from(new Set(
    (rule.requiredFieldRules || [])
      .map(item => String(item?.field || item?.fieldCode || '').trim())
      .filter(Boolean)
  ))
}

function getFieldOptionLabel(fieldCode: string, mainStatusCode = currentMainStatusCode.value): string {
  return getStageFieldOptions(mainStatusCode, [fieldCode]).find(item => item.value === fieldCode)?.label || fieldCode
}

function formatMatterCodes(codes: string[]): string {
  const names = (codes || []).map(code => mainMatters.value.find(item => item.code === code)?.name || code).filter(Boolean)
  return names.length ? names.join('、') : '—'
}

function formatTransitionTaskSummary(rule: TransitionRuleDictItem): string {
  const names = (rule.requiredTaskCodes || []).map(code => getTaskOptionLabel(code, rule.fromMainStatusCode))
  return names.length ? names.join('、') : '—'
}

function formatTransitionFieldSummary(rule: TransitionRuleDictItem): string {
  const codes = extractRequiredFieldCodes(rule)
  const names = codes.map(code => getFieldOptionLabel(code, rule.fromMainStatusCode))
  return names.length ? names.join('、') : '—'
}

function filterSelectedOptionValues(values: string[], options: StageSelectionOption[]) {
  const allowed = new Set(options.map(option => option.value))
  return Array.from(new Set(values.filter(value => allowed.has(value))))
}

const taskTypeOptions = computed(() => {
  const fromDictItems = caseStatusItems.value
    .filter(item => item.dictType === 'TASK_TYPE' && item.status === 'ENABLED')
    .sort((a, b) => a.sortOrder - b.sortOrder)
  const fromDict = fromDictItems.map(item => item.code)
  return fromDict.length ? fromDict : ['REVIEW', 'FOLLOW_UP', 'COURT_ACTION', 'MATERIAL']
})

const taskOwnerRoleOptions = computed(() => {
  const fromDictItems = caseStatusItems.value
    .filter(item => item.dictType === 'TASK_OWNER_ROLE' && item.status === 'ENABLED')
    .sort((a, b) => a.sortOrder - b.sortOrder)
  const fromDict = fromDictItems.map(item => item.code)
  return fromDict.length ? fromDict : ['LEAD_LAWYER', 'ASSOCIATE_LAWYER', 'ASSISTANT']
})

const taskTypeLabelMap = computed(() => {
  const out: Record<string, string> = {}
  caseStatusItems.value
    .filter(item => item.dictType === 'TASK_TYPE')
    .forEach(item => {
      out[item.code] = item.name
    })
  return out
})

const taskOwnerRoleLabelMap = computed(() => {
  const out: Record<string, string> = {}
  caseStatusItems.value
    .filter(item => item.dictType === 'TASK_OWNER_ROLE')
    .forEach(item => {
      out[item.code] = item.name
    })
  return out
})

function getTaskTypeLabel(code: string): string {
  return taskTypeLabelMap.value[code] || code
}

function getTaskOwnerRoleLabel(code: string): string {
  return taskOwnerRoleLabelMap.value[code] || code
}

const stageFieldDataTypeOptions = computed(() =>
  Object.entries(STAGE_FIELD_DATA_TYPE_LABELS).map(([value, label]) => ({
    value: value as StageFieldSchemaField['dataType'],
    label,
  }))
)

const stageMatterSelectionOptions = computed(() =>
  mainMatters.value
    .slice()
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0))
    .map(item => ({
      value: item.code,
      label: item.name,
      meta: item.groupLabel || item.groupCode,
    }))
)

const caseStatusConfigSections = computed(() =>
  caseStatusLayerSections.value
    .map(section => ({
      ...section,
      groups: section.groups.filter(group => group.dictType !== 'MAIN_STATUS'),
    }))
    .filter(section => section.groups.length > 0)
)

// ─── 案件状态字典 ───
const caseStatusItems = ref<CaseStatusDictItem[]>([])
const caseStatusLoadError = ref('')

const relationTagApplicableOptions = [
  { code: 'NATURAL_PERSON', label: '自然人' },
  { code: 'LEGAL_PERSON', label: '法人' },
  { code: 'UNINCORPORATED_ORG', label: '非法人组织' },
] as const

const relationTagApplicableLabelMap = relationTagApplicableOptions.reduce<Record<string, string>>((acc, item) => {
  acc[item.code] = item.label
  return acc
}, {})

const subProcedureTypeOptions = computed(() =>
  caseStatusItems.value
    .filter(item => item.dictType === 'SUB_PROCEDURE_TYPE')
    .sort((a, b) => a.sortOrder - b.sortOrder)
)

function parseRelationTagApplicableTypes(mappingCode?: string | null): string[] {
  const allowed = new Set<string>(relationTagApplicableOptions.map(item => item.code))
  const values = String(mappingCode || '')
    .split(',')
    .map(v => v.trim().toUpperCase())
    .filter(Boolean)
  return Array.from(new Set(values.filter(v => allowed.has(v))))
}

function formatRelationTagApplicableTypes(mappingCode?: string | null): string {
  const codes = parseRelationTagApplicableTypes(mappingCode)
  if (!codes.length) return '全部主体'
  return codes.map(code => relationTagApplicableLabelMap[code] || code).join(' / ')
}

function formatCaseStatusMapping(item: CaseStatusDictItem): string {
  if (item.dictType === 'CASE_PROCEDURE_ROLE') {
    return subProcedureTypeOptions.value.find(option => option.code === item.mappingCode)?.name || '—'
  }
  if (item.dictType === 'SUBJECT_RELATION_TAG') {
    return formatRelationTagApplicableTypes(item.mappingCode)
  }
  return item.mappingCode || '—'
}

const isCaseStatusReadonly = (dictType: CaseStatusDictType): boolean =>
  CASE_STATUS_READONLY_DICT_TYPES.includes(dictType)

const caseStatusGroups = computed(() => {
  const order = Object.keys(CASE_STATUS_DICT_TYPE_LABELS) as CaseStatusDictType[]
  return order.map(dictType => ({
    dictType,
    meta: CASE_STATUS_DICT_TYPE_META[dictType],
    items: caseStatusItems.value
      .filter(item => item.dictType === dictType)
      .sort((a, b) => a.sortOrder - b.sortOrder),
  })).filter(group => group.items.length > 0)
})

const caseStatusLayerSections = computed(() => {
  const layerOrder: CaseStatusDictLayer[] = ['RULE_SOURCE', 'COMMUNICATION', 'DERIVED', 'ENUM']
  return layerOrder.map(layer => ({
    layer,
    className: `layer-${String(layer).toLowerCase().replace(/_/g, '-')}`,
    label: CASE_STATUS_DICT_LAYER_LABELS[layer],
    hint: CASE_STATUS_DICT_LAYER_HINTS[layer],
    groups: caseStatusGroups.value.filter(group => group.meta?.layer === layer),
  })).filter(section => section.groups.length > 0)
})

const caseStatusDerivedPreview = computed(() => {
  const mainMap = new Map(
    caseStatusItems.value
      .filter(item => item.dictType === 'MAIN_STATUS')
      .map(item => [item.code, item])
  )
  return caseStatusItems.value
    .filter(item => item.dictType === 'LAWYER_ENTRY_STAGE')
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(item => {
      const sourceCode = String(item.mappingCode || '').trim()
      const source = sourceCode ? mainMap.get(sourceCode) : undefined
      return {
        derivedCode: item.code,
        derivedName: item.name,
        sourceCode: sourceCode || '—',
        sourceName: source?.name || '',
        mapped: !!source,
      }
    })
})

// ─── 事项 ───
const matterCategories = ref<MatterCategoryDictItem[]>([])
const standardMatters = ref<StandardMatterDictItem[]>([])
const mainMatters = ref<MainMatterDictItem[]>([])
const subMatters = ref<SubMatterDictItem[]>([])
const matterLoadError = ref('')

function mapStandardMatterToLegacyItem(item: StandardMatterDictItem): MainMatterDictItem {
  return {
    id: item.matterCode,
    code: item.matterCode,
    name: item.nameZh,
    description: item.description || '',
    icon: '',
    groupCode: item.categoryCode,
    groupLabel: item.categoryNameZh || item.categoryCode,
    sortOrder: Number(item.sortOrder || 0),
    defaultSubCodes: [],
    applicableCaseTypes: item.intakeEnabled ? ['MATTER_PROCESS'] : [],
    status: item.status,
    builtIn: item.builtIn,
    createdAt: String(item.createdAt || ''),
    updatedAt: String(item.updatedAt || ''),
  }
}

function getSubMatterName(code: string): string {
  return subMatters.value.find(s => s.code === code)?.name || code
}

function getMatterCategoryName(categoryCode?: string): string {
  const normalized = String(categoryCode || '').trim()
  if (!normalized) return '—'
  return matterCategories.value.find(item => item.categoryCode === normalized)?.nameZh || normalized
}

// ─── 财产 ───
const PROPERTY_DICT_LOCK_MESSAGE = 'PAC 平台财产核心目录已锁定；本页仅做只读展示，兼容 GET 入口继续保留，POST/PUT/PATCH 已受控拒绝。'
const propertyTree = ref<PropertyDictItem[]>([])
const propertyLoadError = ref('')

// ─── 线索 ───
const clueStandardCatalog = ref<ClueStandardCatalog>({ categories: [], types: [], rules: [] })
const clueExtensionItems = ref<ClueExtensionItem[]>([])
const clueLoadError = ref('')

const clueExtensionTypeOptions = Object.keys(CLUE_EXTENSION_TYPE_LABELS) as ClueExtensionType[]

const clueStandardCategoryNameMap = computed(() => new Map(
  clueStandardCatalog.value.categories.map(item => [item.categoryCode, item.nameZh] as const),
))

const clueStandardTypeNameMap = computed(() => new Map(
  clueStandardCatalog.value.types.map(item => [item.typeCode, item.nameZh] as const),
))

const clueStandardTypeOptions = computed(() =>
  clueStandardCatalog.value.types
    .filter(item => item.status === 'ENABLED')
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.typeCode.localeCompare(b.typeCode)),
)

const clueStandardRows = computed(() =>
  clueStandardCatalog.value.types
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.typeCode.localeCompare(b.typeCode))
    .map(type => ({
      type,
      categoryName: getClueStandardCategoryName(type.categoryCode),
      rules: clueStandardCatalog.value.rules
        .filter(rule => rule.clueTypeCode === type.typeCode)
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder || a.ruleCode.localeCompare(b.ruleCode)),
    })),
)

const clueGovernanceStats = computed(() => ({
  total: clueStandardCatalog.value.types.length + clueExtensionItems.value.length,
  enabled:
    clueStandardCatalog.value.types.filter(item => item.status === 'ENABLED').length +
    clueExtensionItems.value.filter(item => item.status === 'ENABLED').length,
}))

function getClueGovernanceApiErrorMessage(err: any, fallback = '保存失败，请稍后重试。'): string {
  const message = String(err?.response?.data?.message || '').trim()
  return message || fallback
}

function getClueStandardCategoryName(categoryCode?: string | null): string {
  const normalized = String(categoryCode || '').trim()
  if (!normalized) return '—'
  return clueStandardCategoryNameMap.value.get(normalized) || normalized
}

function getClueStandardTypeName(typeCode?: string | null): string {
  const normalized = String(typeCode || '').trim()
  if (!normalized) return ''
  return clueStandardTypeNameMap.value.get(normalized) || normalized
}

function formatClueRuleSummary(rules: ClueStandardRuleItem[]): string {
  if (!rules.length) return '无平台转换规则'
  return rules.map((rule) => {
    const target = [rule.targetObjectType, rule.targetRefCode].filter(Boolean).join(' / ')
    const governanceFlags = [
      rule.allowManual ? '允许手动' : '禁止手动',
      rule.allowAutoSync ? '允许自动同步' : '禁止自动同步',
      rule.requiresVerification ? '需核实' : '无需核实',
      rule.evidenceRequired ? '需证据' : null,
    ].filter(Boolean)
    return `${target || '未配置目标'} · ${governanceFlags.join(' · ')}`
  }).join('；')
}

// ─── 身份与角色字典 ───
const personTypes = ref<IdentityDictItem[]>([])
const identityRoleLoadError = ref('')

const identitySubjectBaseCategoryItems = computed(() =>
  caseStatusItems.value
    .filter(item => item.dictType === 'SUBJECT_BASE_CATEGORY')
    .sort((a, b) => a.sortOrder - b.sortOrder)
)

const identityRelationTagItems = computed(() =>
  caseStatusItems.value
    .filter(item => item.dictType === 'SUBJECT_RELATION_TAG')
    .sort((a, b) => a.sortOrder - b.sortOrder)
)

const identityProcedureRoleGroups = computed(() => {
  const subProcedureMap = new Map(
    caseStatusItems.value
      .filter(item => item.dictType === 'SUB_PROCEDURE_TYPE')
      .map(item => [item.code, item.name])
  )
  const groups = new Map<string, CaseStatusDictItem[]>()
  for (const item of caseStatusItems.value.filter(v => v.dictType === 'CASE_PROCEDURE_ROLE')) {
    const groupCode = String(item.mappingCode || 'UNGROUPED').trim() || 'UNGROUPED'
    if (!groups.has(groupCode)) groups.set(groupCode, [])
    groups.get(groupCode)!.push(item)
  }
  return Array.from(groups.entries())
    .map(([code, items]) => ({
      code,
      label: subProcedureMap.get(code) || code,
      items: items.sort((a, b) => a.sortOrder - b.sortOrder),
    }))
    .sort((a, b) => (a.items[0]?.sortOrder || 0) - (b.items[0]?.sortOrder || 0))
})

const highlightedIdentityRowKey = ref('')
let identityRowHighlightTimer: ReturnType<typeof setTimeout> | null = null

const IDENTITY_CASE_STATUS_DICT_TYPES = new Set<CaseStatusDictType>([
  'SUBJECT_BASE_CATEGORY',
  'CASE_PROCEDURE_ROLE',
  'SUBJECT_RELATION_TAG',
])

function normalizeCode(value?: string | null): string {
  return String(value || '').trim().toUpperCase()
}

function getPersonTypeRowKey(code?: string | null): string {
  return `identity-person-${normalizeCode(code)}`
}

function getCaseStatusRowKey(dictType?: CaseStatusDictType, code?: string | null): string {
  return `identity-cs-${String(dictType || '').trim()}-${normalizeCode(code)}`
}

function markIdentityRowHighlight(rowKey: string) {
  if (!rowKey) return
  highlightedIdentityRowKey.value = rowKey
  if (identityRowHighlightTimer) clearTimeout(identityRowHighlightTimer)
  identityRowHighlightTimer = setTimeout(() => {
    highlightedIdentityRowKey.value = ''
    identityRowHighlightTimer = null
  }, 3000)
}

async function focusIdentityRow(rowKey: string) {
  await nextTick()
  const row = document.querySelector(`[data-row-key="${rowKey}"]`) as HTMLElement | null
  if (!row) return
  row.scrollIntoView({ behavior: 'smooth', block: 'center' })
  markIdentityRowHighlight(rowKey)
}

// ─── 通用 ───
function resolveOverviewStats(tab: DictPanelTab) {
  const ov: any = overview.value || buildLocalOverview()
  const keyMap: Record<DictPanelTab, string[]> = {
    STAGE: ['STAGE', 'stages'],
    CASE_STATUS: ['CASE_STATUS', 'caseStatus'],
    MATTER: ['MATTER', 'matters'],
    PROPERTY: ['PROPERTY', 'properties'],
    CLUE: ['CLUE', 'clues'],
    IDENTITY_ROLE: ['IDENTITY_ROLE', 'identityRole'],
  }
  const stat = (keyMap[tab] || []).map(key => ov[key]).find(Boolean)
  const total = typeof stat?.total === 'number' ? Number(stat.total) : 0
  const enabled = typeof stat?.enabled === 'number' ? Number(stat.enabled) : total
  const disabled = typeof stat?.disabled === 'number' ? Number(stat.disabled) : Math.max(total - enabled, 0)
  return { total, enabled, disabled }
}

function getOverviewSummary(tab: DictPanelTab): string {
  if (!overview.value) return '平台字典加载中'
  if (tab === 'CLUE') {
    const total = clueGovernanceStats.value.total
    const enabled = clueGovernanceStats.value.enabled
    return total > 0 ? `${enabled} 类线索已治理` : '暂无线索目录'
  }
  if (tab === 'IDENTITY_ROLE') {
    const total = personTypes.value.length + identitySubjectBaseCategoryItems.value.length + identityProcedureRoleGroups.value.reduce((acc, g) => acc + g.items.length, 0) + identityRelationTagItems.value.length
    const enabled = personTypes.value.filter(x => x.status === 'ENABLED').length + identitySubjectBaseCategoryItems.value.filter(x => x.status === 'ENABLED').length + identityProcedureRoleGroups.value.reduce((acc, g) => acc + g.items.filter(x => x.status === 'ENABLED').length, 0) + identityRelationTagItems.value.filter(x => x.status === 'ENABLED').length
    return total > 0 ? `${enabled} 项身份角色规则可用` : '暂无身份角色规则'
  }
  const ov: any = overview.value
  const keyMap: Record<DictPanelTab, string[]> = {
    STAGE: ['STAGE', 'stages'],
    CASE_STATUS: ['CASE_STATUS', 'caseStatus'],
    MATTER: ['MATTER', 'matters'],
    PROPERTY: ['PROPERTY', 'properties'],
    CLUE: ['CLUE', 'clues'],
    IDENTITY_ROLE: ['IDENTITY_ROLE', 'identityRole'],
  }
  const stat = (keyMap[tab] || []).map(key => ov[key]).find(Boolean)
  const enabled = typeof stat?.enabled === 'number' ? Number(stat.enabled) : typeof stat?.total === 'number' ? Number(stat.total) : 0
  if (tab === 'STAGE') return enabled > 0 ? `${enabled} 个阶段已配置` : '暂无阶段配置'
  if (tab === 'CASE_STATUS') return enabled > 0 ? `${enabled} 个状态项已生效` : '暂无状态项'
  if (tab === 'MATTER') return enabled > 0 ? `${enabled} 项平台事项可用` : '暂无平台事项'
  if (tab === 'PROPERTY') return enabled > 0 ? `${enabled} 个财产分类可用` : '暂无财产目录'
  return enabled > 0 ? `${enabled} 项规则可用` : '暂无规则'
}

function getOverviewCount(tab: DictPanelTab): string {
  if (!overview.value) return '—'
  if (tab === 'CLUE') {
    return clueGovernanceStats.value.total > 0
      ? `${clueGovernanceStats.value.enabled}/${clueGovernanceStats.value.total}`
      : '—'
  }
  if (tab === 'IDENTITY_ROLE') {
    const total = personTypes.value.length + identitySubjectBaseCategoryItems.value.length + identityProcedureRoleGroups.value.reduce((acc, g) => acc + g.items.length, 0) + identityRelationTagItems.value.length
    const enabled = personTypes.value.filter(x => x.status === 'ENABLED').length + identitySubjectBaseCategoryItems.value.filter(x => x.status === 'ENABLED').length + identityProcedureRoleGroups.value.reduce((acc, g) => acc + g.items.filter(x => x.status === 'ENABLED').length, 0) + identityRelationTagItems.value.filter(x => x.status === 'ENABLED').length
    return total > 0 ? `${enabled}/${total}` : '—'
  }
  const cat = tab as DictCategory
  const ov: any = overview.value
  const keyMap: Record<DictPanelTab, string[]> = {
    STAGE: ['STAGE', 'stages'],
    CASE_STATUS: ['CASE_STATUS', 'caseStatus'],
    MATTER: ['MATTER', 'matters'],
    PROPERTY: ['PROPERTY', 'properties'],
    CLUE: ['CLUE', 'clues'],

    IDENTITY_ROLE: ['IDENTITY_ROLE', 'identityRole'],
  }
  const keys = keyMap[tab] || [cat]
  const o = keys.map(k => ov[k]).find(Boolean)
  if (o && typeof o.total === 'number' && typeof o.enabled === 'number') {
    return `${o.enabled}/${o.total}`
  }
  if (typeof o === 'number') {
    return `${o}/${o}`
  }
  return '—'
}

function formatTime(iso: string): string {
  if (!iso) return ''
  return iso.slice(0, 16).replace('T', ' ')
}

// ─── 数据加载 ───

async function loadCaseStatusDicts() {
  try {
    caseStatusLoadError.value = ''
    caseStatusItems.value = await dictApi.listCaseStatusDict()
  } catch (error: unknown) {
    caseStatusItems.value = []
    const message = String((error as any)?.response?.data?.message || (error as Error)?.message || '未知错误')
    caseStatusLoadError.value = `案件状态字典加载失败：${message}`
  }
  if (!selectedMainStatusCode.value || !mainStatusOptions.value.some(x => x.code === selectedMainStatusCode.value)) {
    selectedMainStatusCode.value = mainStatusOptions.value[0]?.code || ''
  }
}

async function loadNewStageDicts() {
  try {
    const [schemas, templates, rules, matterRules] = await Promise.all([
      dictApi.listStageFieldSchemas(),
      dictApi.listStageTaskTemplates(),
      dictApi.listTransitionRules(),
      dictApi.listStageMatterRules(),
    ])
    stageFieldSchemas.value = schemas
    stageTaskTemplates.value = templates
    transitionRules.value = rules
    stageMatterRules.value = matterRules
  } catch {
    stageFieldSchemas.value = []
    stageTaskTemplates.value = []
    transitionRules.value = []
    stageMatterRules.value = []
  }
}

async function loadMatters() {
  try {
    matterLoadError.value = ''
    const catalog = await dictApi.getStandardMatterCatalog()
    matterCategories.value = catalog.categories
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder || a.categoryCode.localeCompare(b.categoryCode))
    standardMatters.value = catalog.items
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder || a.matterCode.localeCompare(b.matterCode))
    mainMatters.value = standardMatters.value.map(mapStandardMatterToLegacyItem)
    subMatters.value = []
  } catch (error: unknown) {
    matterCategories.value = []
    standardMatters.value = []
    mainMatters.value = []
    subMatters.value = []
    const message = String((error as any)?.response?.data?.message || (error as Error)?.message || '未知错误')
    matterLoadError.value = `标准事项目录加载失败：${message}`
  }
}

async function loadProperties() {
  propertyLoadError.value = ''
  try {
    propertyTree.value = await dictApi.listPropertyTree()
  } catch (error: unknown) {
    propertyTree.value = []
    const message = String((error as any)?.response?.data?.message || (error as Error)?.message || '无可用 PAC 快照缓存')
    propertyLoadError.value = `PAC 财产目录加载失败：${message}`
  }
}

async function loadClues() {
  const [catalogResult, extensionResult] = await Promise.allSettled([
    dictApi.getClueStandardCatalog(),
    dictApi.listClueExtensions(),
  ])

  const errors: string[] = []

  if (catalogResult.status === 'fulfilled') {
    clueStandardCatalog.value = catalogResult.value
  } else {
    clueStandardCatalog.value = { categories: [], types: [], rules: [] }
    errors.push(getClueGovernanceApiErrorMessage(catalogResult.reason, '平台标准目录加载失败'))
  }

  if (extensionResult.status === 'fulfilled') {
    clueExtensionItems.value = extensionResult.value
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder || a.displayName.localeCompare(b.displayName))
  } else {
    clueExtensionItems.value = []
    errors.push(getClueGovernanceApiErrorMessage(extensionResult.reason, '租户扩展配置加载失败'))
  }

  clueLoadError.value = errors.join('；')
}

async function loadIdentityRoleDicts() {
  try {
    identityRoleLoadError.value = ''
    const [personTypeData] = await Promise.all([
      dictApi.listPersonTypes(),
    ])
    personTypes.value = personTypeData
  } catch (error: unknown) {
    personTypes.value = []
    const message = String((error as any)?.response?.data?.message || (error as Error)?.message || '未知错误')
    identityRoleLoadError.value = `身份与角色字典加载失败：${message}`
  }
}

async function loadChangeLogs() {
  try {
    const res = await dictApi.listChangeLogs({ pageNo: 1, pageSize: 20 })
    changeLogs.value = Array.isArray((res as any)?.items)
      ? (res as any).items
      : Array.isArray(res as any)
        ? (res as any)
        : []
  } catch {
    changeLogs.value = []
  }
}

function buildLocalOverview() {
  const visibleMainStatusCount = mainStatusOptions.value.filter(item => item.displayEnabled !== false).length
  return {
    STAGE: { total: mainStatusOptions.value.length, enabled: visibleMainStatusCount, disabled: Math.max(mainStatusOptions.value.length - visibleMainStatusCount, 0) },
    CASE_STATUS: { total: caseStatusItems.value.length, enabled: caseStatusItems.value.filter(x => x.status === 'ENABLED').length, disabled: caseStatusItems.value.filter(x => x.status !== 'ENABLED').length },
    MATTER: { total: matterCategories.value.length + standardMatters.value.length, enabled: matterCategories.value.filter(x => x.status === 'ENABLED').length + standardMatters.value.filter(x => x.status === 'ENABLED').length, disabled: matterCategories.value.filter(x => x.status !== 'ENABLED').length + standardMatters.value.filter(x => x.status !== 'ENABLED').length },
    PROPERTY: { total: propertyTree.value.length, enabled: propertyTree.value.filter(p => p.status === 'ENABLED').length, disabled: 0 },
    CLUE: { total: clueGovernanceStats.value.total, enabled: clueGovernanceStats.value.enabled, disabled: Math.max(clueGovernanceStats.value.total - clueGovernanceStats.value.enabled, 0) },
    IDENTITY_ROLE: {
      total: personTypes.value.length + identitySubjectBaseCategoryItems.value.length + identityProcedureRoleGroups.value.reduce((acc, g) => acc + g.items.length, 0) + identityRelationTagItems.value.length,
      enabled: personTypes.value.filter(x => x.status === 'ENABLED').length + identitySubjectBaseCategoryItems.value.filter(x => x.status === 'ENABLED').length + identityProcedureRoleGroups.value.reduce((acc, g) => acc + g.items.filter(x => x.status === 'ENABLED').length, 0) + identityRelationTagItems.value.filter(x => x.status === 'ENABLED').length,
      disabled: personTypes.value.filter(x => x.status !== 'ENABLED').length + identitySubjectBaseCategoryItems.value.filter(x => x.status !== 'ENABLED').length + identityProcedureRoleGroups.value.reduce((acc, g) => acc + g.items.filter(x => x.status !== 'ENABLED').length, 0) + identityRelationTagItems.value.filter(x => x.status !== 'ENABLED').length,
    },
  } as any
}

async function loadOverview() {
  const localOverview = buildLocalOverview()
  try {
    const remoteOverview = await dictApi.getDictOverview()
    overview.value = {
      ...localOverview,
      ...(remoteOverview || {}),
    }
  } catch {
    overview.value = localOverview
  }
}

onMounted(async () => {
  await Promise.all([
    loadCaseStatusDicts(),
    loadNewStageDicts(),
    loadMatters(),
    loadProperties(),
    loadClues(),
    loadIdentityRoleDicts(),
  ])
  if (!selectedMainStatusCode.value) {
    selectedMainStatusCode.value = mainStatusOptions.value[0]?.code || ''
  }
  await loadOverview()
  loadChangeLogs()
})
</script>

<style scoped>
/* ═══ Layout ═══ */
.dict-manage {
  --ops-surface: var(--ops-surface, #f5f8ff);
  --ops-surface-low: var(--ops-surface-container-low, #eaf1ff);
  --ops-surface-lowest: var(--ops-surface-container-lowest, #ffffff);
  --ops-surface-high: var(--ops-surface-container-high, #d6e6ff);
  --ops-primary: var(--ops-primary, #0a66ff);
  --ops-primary-container: var(--ops-primary-container, #39a7ff);
  --ops-primary-gradient: var(--ops-primary-gradient, linear-gradient(135deg, #0a66ff 0%, #39a7ff 100%));
  --ghost-border: rgba(196, 197, 217, 0.15);

  width: 100%;
  max-width: none;
  margin: 0;
  padding: 24px 0 60px;
  background: var(--ops-surface);
  color: #111c2d;
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

/* ═══ Header ═══ */
.dm-page-header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 280px;
  gap: 16px;
  align-items: stretch;
  margin-bottom: 16px;
}
.dm-page-main,
.dm-page-side {
  background: var(--ops-surface-lowest);
  border: 1px solid rgba(159, 182, 220, 0.2);
  border-radius: 10px;
  padding: 18px 20px;
}
.dm-page-eyebrow {
  margin: 0 0 8px;
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: #526179;
  text-transform: uppercase;
}
.dm-page-main h1 {
  margin: 0;
  font-size: 1.9rem;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  letter-spacing: 0.02em;
}
.dm-page-desc {
  margin: 10px 0 0;
  max-width: 820px;
  font-size: 0.9rem;
  line-height: 1.7;
  color: #526179;
}
.dm-side-label {
  display: block;
  margin-bottom: 10px;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  color: #64748b;
  text-transform: uppercase;
}
.dm-side-title {
  display: block;
  font-size: 1.05rem;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  color: #111c2d;
}
.dm-side-note {
  margin: 10px 0 0;
  font-size: 0.82rem;
  line-height: 1.6;
  color: #526179;
}

.dm-kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
.dm-kpi-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding: 14px 16px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.98) 0%, rgba(234, 241, 255, 0.9) 100%);
  border: 1px solid rgba(159, 182, 220, 0.24);
  border-radius: 10px;
}
.dm-kpi-label {
  font-size: 0.76rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #64748b;
  text-transform: uppercase;
}
.dm-kpi-value {
  font-size: 1.55rem;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  color: #111c2d;
}
.dm-kpi-note {
  font-size: 0.8rem;
  line-height: 1.5;
  color: #526179;
}

/* ═══ Tabs ═══ */
.dm-tabs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 10px;
  margin-bottom: 14px;
}
.dm-tab {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) auto;
  gap: 10px 12px;
  align-items: start;
  padding: 14px 16px;
  background: var(--ops-surface-low);
  border: 1px solid transparent;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.18s ease;
  text-align: left;
}
.dm-tab:hover { background: var(--ops-surface-high); }
.dm-tab.active {
  background: var(--ops-surface-lowest);
  border-color: rgba(10, 102, 255, 0.22);
  box-shadow: 0 0 0 1px rgba(10, 102, 255, 0.08), 0 8px 20px rgba(10, 102, 255, 0.06);
}
.tab-icon {
  grid-row: span 2;
  font-size: 1.15rem;
  line-height: 1.8rem;
}
.tab-copy {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.tab-label { font-weight: 700; font-size: 0.95rem; letter-spacing: 0.1px; font-family: 'Manrope', 'PingFang SC', sans-serif; }
.tab-desc {
  font-size: 0.76rem;
  line-height: 1.45;
  color: #526179;
}
.tab-metric {
  font-size: 1rem;
  font-weight: 700;
  color: #0037d0;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
}
.tab-summary {
  grid-column: 2 / 4;
  font-size: 0.8rem;
  color: #1c2b45;
  font-weight: 600;
}

.dm-filter-bar {
  display: flex;
  align-items: end;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 18px;
  padding: 14px 16px;
  background: var(--ops-surface-lowest);
  border: 1px solid rgba(159, 182, 220, 0.2);
  border-radius: 10px;
}
.dm-filter-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 140px;
}
.dm-filter-search {
  flex: 1;
  min-width: 220px;
}
.dm-filter-label {
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #64748b;
  text-transform: uppercase;
}
.dm-filter-select,
.dm-filter-input {
  height: 36px;
  padding: 0 12px;
  border: 1px solid rgba(159, 182, 220, 0.4);
  border-radius: 8px;
  background: #fff;
  font-size: 0.84rem;
  color: #111c2d;
}
.dm-filter-select:focus,
.dm-filter-input:focus {
  outline: none;
  border-color: rgba(10, 102, 255, 0.45);
  box-shadow: 0 0 0 3px rgba(10, 102, 255, 0.08);
}
.dm-filter-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}
.dm-filter-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 0.84rem;
  color: #475569;
}
.dm-filter-summary strong {
  font-family: 'Manrope', 'PingFang SC', sans-serif;
  color: #111c2d;
}

/* ═══ Panel ═══ */
.dm-panel { background: var(--ops-surface); border-radius: 6px; padding: 16px; margin-bottom: 20px; }
.panel-toolbar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
.panel-toolbar h2 { margin: 0; font-size: 1.2rem; font-family: 'Manrope', 'PingFang SC', sans-serif; letter-spacing: 0.1px; }
.panel-hint { font-size: 0.8rem; color: #526179; flex: 1; }

/* ═══ Buttons ═══ */
.dm-btn { height: 32px; padding: 0 12px; border: 1px solid var(--ghost-border); border-radius: 4px; background: var(--ops-surface-lowest); cursor: pointer; font-size: 0.85rem; transition: all 0.15s; }
.dm-btn:hover { background: var(--ops-surface-high); }
.dm-btn-primary { background: var(--ops-primary-gradient); color: #fff; border-color: transparent; }
.dm-btn-primary:hover { filter: brightness(1.03); }
.dm-btn-sm { height: 28px; padding: 0 10px; border: 1px solid var(--ghost-border); border-radius: 4px; background: var(--ops-surface-lowest); cursor: pointer; font-size: 0.78rem; }
.dm-btn-sm:hover { background: var(--ops-surface-high); }
.dm-btn-sm.warn { color: #dc2626; border-color: #fca5a5; }
.dm-btn-sm.warn:hover { background: #fef2f2; }

/* ═══ Status Badge ═══ */
.status-badge { display: inline-block; padding: 2px 8px; border-radius: 4px; font-size: 0.72rem; font-weight: 600; letter-spacing: 0.05px; }
.status-badge.enabled { background: #d1fae5; color: #065f46; }
.status-badge.disabled { background: #fee2e2; color: #991b1b; }
.status-badge.historical { background: #f3f4f6; color: #6b7280; }

/* ═══ Stage Master-Detail ═══ */
.stage-config-shell { display: grid; grid-template-columns: 248px minmax(0, 1fr); gap: 12px; align-items: start; }
.stage-config-rail { background: var(--ops-surface-low); border-radius: 6px; padding: 10px; position: sticky; top: 12px; }
.rail-toolbar { display: grid; grid-template-columns: 1fr; gap: 8px; margin-bottom: 8px; }
.rail-toggle { display: flex; align-items: center; gap: 6px; font-size: 0.8rem; color: #44546f; }
.rail-toggle input { margin: 0; }
.rail-search {
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--ghost-border);
  border-radius: 4px;
  background: var(--ops-surface-lowest);
  font-size: 0.82rem;
}
.rail-search:focus { outline: none; border: 2px solid var(--ops-primary); }
.rail-list { display: flex; flex-direction: column; gap: 6px; max-height: 70vh; overflow: auto; }
.rail-item {
  width: 100%;
  border: 1px solid transparent;
  border-radius: 4px;
  background: var(--ops-surface-lowest);
  text-align: left;
  padding: 8px;
  cursor: pointer;
}
.rail-item:hover { background: var(--ops-surface-high); }
.rail-item.active { border-color: rgba(10, 102, 255, 0.3); background: #edf4ff; }
.rail-item-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
.rail-item-title { font-size: 0.85rem; font-weight: 600; color: #1c2b45; }
.rail-item-desc { font-size: 0.78rem; color: #64748b; line-height: 1.45; }
.rail-item-meta { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 6px; }
.rail-empty { font-size: 0.82rem; color: #526179; padding: 8px 4px; }

.stage-config-main { min-width: 0; }
.toolbar-actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.stage-summary-card {
  background: var(--ops-surface-lowest);
  border-radius: 6px;
  padding: 12px;
  margin-bottom: 12px;
}
.summary-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.summary-head h3 { margin: 0; font-size: 1rem; font-family: 'Manrope', 'PingFang SC', sans-serif; letter-spacing: 0.1px; }
.summary-kicker { font-size: 0.74rem; font-weight: 700; letter-spacing: 0.08em; color: #64748b; text-transform: uppercase; }
.summary-desc { margin: 8px 0 0; font-size: 0.82rem; color: #526179; line-height: 1.5; }
.summary-help { margin: 8px 0 0; font-size: 0.78rem; color: #475569; background: #f8fafc; border-radius: 6px; padding: 8px 10px; }
.summary-badges { display: flex; align-items: center; gap: 6px; margin-left: auto; flex-wrap: wrap; }
.summary-meta { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
.summary-basic-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-top: 12px; }
.summary-actions { display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
.summary-tech-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-top: 10px; padding-top: 10px; border-top: 1px dashed var(--ghost-border); }
.summary-tech-label { display: block; font-size: 0.72rem; color: #64748b; margin-bottom: 4px; }
.summary-basic-item { background: var(--ops-surface-low); border-radius: 6px; padding: 10px; display: flex; flex-direction: column; gap: 6px; font-size: 0.82rem; color: #334155; }

.stage-detail-tabs { display: grid; grid-template-columns: repeat(auto-fit, minmax(168px, 1fr)); gap: 8px; margin: 0 0 12px; }
.stage-detail-tab {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-height: 64px;
  padding: 10px 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: var(--ops-surface-low);
  cursor: pointer;
  font-size: 0.82rem;
  color: #334155;
  text-align: left;
}
.stage-detail-tab:hover { background: var(--ops-surface-high); }
.stage-detail-tab.active { background: var(--ops-surface-lowest); border-color: rgba(10, 102, 255, 0.18); color: #0037d0; box-shadow: 0 0 0 1px rgba(10, 102, 255, 0.08); }
.stage-detail-tab-label {
  font-size: 0.86rem;
  font-weight: 700;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
}
.stage-detail-tab-meta {
  font-size: 0.74rem;
  color: #64748b;
  line-height: 1.45;
}

/* ═══ Stage Cards ═══ */
.dm-card-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
.dm-stage-card { background: #fafbfc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; transition: all 0.2s; }
.dm-stage-card:hover { border-color: #93c5fd; box-shadow: 0 2px 8px rgba(59,130,246,0.08); }
.dm-stage-card.status-disabled { opacity: 0.6; }
.dm-stage-card.status-historical { opacity: 0.5; border-style: dashed; }
.stage-card-header { display: flex; align-items: center; gap: 8px; margin-bottom: 6px; }
.stage-icon { font-size: 1.4rem; }
.stage-order { font-size: 0.72rem; color: #94a3b8; font-weight: 600; }
.stage-name { margin: 0 0 2px; font-size: 1.05rem; }
.stage-code { margin: 0 0 6px; font-size: 0.72rem; color: #94a3b8; font-family: monospace; }
.stage-desc { margin: 0 0 8px; font-size: 0.82rem; color: #475569; line-height: 1.4; }
.stage-meta { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
.meta-tag { display: inline-block; padding: 1px 7px; border-radius: 4px; font-size: 0.7rem; font-weight: 600; background: #e2e8f0; color: #475569; }
.meta-tag.entry { background: #dbeafe; color: #1d4ed8; }
.meta-tag.common { background: #fef3c7; color: #92400e; }
.meta-tag.group { background: #ede9fe; color: #6d28d9; }
.meta-tag.stats { background: #f0fdf4; color: #166534; }
.stage-templates { font-size: 0.75rem; color: #64748b; margin-bottom: 4px; }
.tpl-label { font-weight: 600; }
.tpl-code { display: inline-block; padding: 1px 5px; margin-left: 4px; background: #f1f5f9; border-radius: 3px; font-family: monospace; font-size: 0.7rem; }
.stage-focus { font-size: 0.75rem; color: #64748b; margin-bottom: 8px; }
.focus-label { font-weight: 600; }
.card-actions { display: flex; gap: 6px; }

/* ═══ Table ═══ */
.dm-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
.dm-table th { background: var(--ops-surface-low); padding: 8px 10px; text-align: left; font-size: 0.78rem; color: #526179; font-weight: 600; border-bottom: 1px solid var(--ghost-border); }
.dm-table td { padding: 8px 10px; border-bottom: 1px solid var(--ghost-border); vertical-align: middle; }
.dm-table thead th { position: sticky; top: 0; z-index: 2; }
.dm-table tr:hover td { background: #f4f8ff; }
.dm-table tr.disabled td { opacity: 0.55; }
.dm-table tr.row-highlight td { background: #e6efff; }
.code-cell { font-family: monospace; font-size: 0.75rem; color: #64748b; }
.cell-sub { margin-top: 4px; font-size: 0.72rem; color: #94a3b8; font-family: monospace; }
.desc-cell { font-size: 0.8rem; color: #475569; max-width: 220px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.group-badge { display: inline-block; padding: 1px 7px; background: #ede9fe; color: #6d28d9; border-radius: 4px; font-size: 0.72rem; font-weight: 600; }
.sub-tag { display: inline-block; padding: 1px 6px; margin: 1px 2px; background: #dbeafe; color: #1d4ed8; border-radius: 3px; font-size: 0.7rem; }

.dm-sub-section { margin-bottom: 12px; background: var(--ops-surface-lowest); border-radius: 6px; padding: 12px; }
.inner-sub-section { margin-top: 10px; background: var(--ops-surface-low); }
.sub-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.sub-header h3 { margin: 0; font-size: 1rem; }
.dm-layer-section {
  background: var(--ops-surface-low);
  border-radius: 8px;
  padding: 10px;
  margin-bottom: 12px;
}
.dm-layer-section.layer-derived {
  background: #eef3ff;
}
.layer-header {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 4px 2px 10px;
}
.layer-header h3 {
  margin: 0;
  font-size: 0.95rem;
  font-family: 'Manrope', 'PingFang SC', sans-serif;
}
.governance-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--ops-surface-lowest);
  margin: 8px 0 12px;
}
.banner-text {
  font-size: 0.8rem;
  color: #475569;
}
.group-meta { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.meta-tag.readonly { background: #e2e8f0; color: #334155; }
.readonly-text { font-size: 0.75rem; color: #64748b; }
.rel-filter { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.rel-filter .dm-btn-sm.active { background: #edf4ff; border-color: rgba(10, 102, 255, 0.3); color: #0037d0; font-weight: 700; }
.rel-action-group { display: flex; gap: 4px; flex-wrap: wrap; }

.io-section { border: 1px solid var(--ghost-border); border-radius: 6px; padding: 12px; background: var(--ops-surface-low); }
.io-row { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 8px; align-items: center; }
.io-row input, .io-row select { height: 32px; padding: 0 8px; border: 1px solid var(--ghost-border); border-radius: 4px; min-width: 220px; background: var(--ops-surface-lowest); }
.io-actions { display: flex; gap: 8px; margin-bottom: 8px; }
.io-meta { font-size: 0.78rem; color: #475569; margin-bottom: 8px; display: flex; flex-direction: column; gap: 4px; }
.io-label { display: block; font-size: 0.8rem; color: #475569; margin-bottom: 4px; }
.io-textarea { width: 100%; border: 1px solid var(--ghost-border); border-radius: 4px; padding: 8px; font-family: monospace; font-size: 0.78rem; margin-bottom: 8px; background: var(--ops-surface-lowest); }
.io-error-summary { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; margin-bottom: 8px; }
.io-error-title { font-size: 0.78rem; color: #334155; font-weight: 600; }
.io-error-tag { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 0.72rem; background: #fee2e2; color: #991b1b; }
.io-error-list { border: 1px solid #fecaca; background: #fff1f2; border-radius: 8px; padding: 8px; margin-bottom: 8px; max-height: 240px; overflow: auto; }
.io-error-item { padding: 6px 4px; border-bottom: 1px dashed #fda4af; }
.io-error-item:last-child { border-bottom: none; }
.io-error-msg { margin-top: 4px; font-size: 0.78rem; color: #7f1d1d; }
.io-error-suggestion { margin-top: 2px; font-size: 0.75rem; color: #9f1239; }

/* ═══ Property Tree ═══ */
.dm-property-tree { }
.prop-l1-group { margin-bottom: 8px; }
.prop-l1-row, .prop-l2-row { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-radius: 8px; flex-wrap: wrap; }
.prop-l1-row { background: #f8fafc; border: 1px solid #e2e8f0; }
.prop-l1-row.disabled { opacity: 0.55; }
.prop-l2-row { padding-left: 32px; background: #fff; border-bottom: 1px solid #f1f5f9; }
.prop-l2-row.disabled { opacity: 0.55; }
.prop-l2-indent { color: #94a3b8; font-family: monospace; }
.prop-icon { font-size: 1.1rem; }
.prop-name { font-size: 0.9rem; min-width: 80px; }
.prop-code { font-family: monospace; font-size: 0.72rem; color: #94a3b8; }
.prop-desc { font-size: 0.78rem; color: #64748b; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.prop-actions { display: flex; gap: 4px; margin-left: auto; }

/* ═══ Modal ═══ */
.dm-modal-overlay { position: fixed; left: 0; top: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.35); display: flex; justify-content: center; align-items: center; z-index: 1000; }
.dm-modal { background: var(--ops-surface-lowest); border-radius: 6px; padding: 20px; min-width: 420px; max-width: 560px; width: 90%; max-height: 80vh; overflow-y: auto; box-shadow: 0 0 8px rgba(10,85,255,0.02), 0 0 24px rgba(10,85,255,0.04), 0 4px 8px rgba(10,85,255,0.06); }
.dm-modal h3 { margin: 0 0 16px; font-size: 1.15rem; }
.dm-form { display: flex; flex-direction: column; gap: 8px; }
.dm-form label { font-size: 0.82rem; font-weight: 600; color: #475569; display: flex; align-items: center; gap: 4px; }
.dm-form .hint { font-size: 0.72rem; color: #94a3b8; font-weight: 400; }
.dm-form input, .dm-form textarea, .dm-form select { padding: 7px 10px; border: 1px solid var(--ghost-border); border-radius: 4px; font-size: 0.88rem; background: var(--ops-surface-lowest); }
.dm-form input:disabled { background: #f3f4f6; color: #9ca3af; }
.dm-form .checkbox-group { display: flex; flex-wrap: wrap; gap: 6px; }
.dm-form .checkbox-group label { font-weight: 400; font-size: 0.82rem; }
.dm-form .checkbox-group.selector-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 8px; }
.checkbox-meta { color: #94a3b8; font-size: 0.72rem; margin-left: 4px; }
.readonly-note { padding: 8px 10px; border-radius: 6px; background: #f8fafc; font-size: 0.76rem; color: #475569; }
.stage-field-editor-list { display: flex; flex-direction: column; gap: 10px; }
.stage-field-editor-card { border: 1px solid var(--ghost-border); border-radius: 8px; padding: 10px; background: #f8fbff; }
.stage-field-editor-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; align-items: center; margin-bottom: 8px; }
.dm-modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }

/* ═══ Changelog ═══ */
.dm-changelog-section { margin-top: 20px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; }

/* ═══ Stage Gate ═══ */
.sg-transition-group { margin-bottom: 20px; }
.sg-group-header { display: flex; align-items: center; gap: 10px; padding: 10px 14px; background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 10px 10px 0 0; font-size: 0.92rem; font-weight: 600; }
.sg-from { color: #0369a1; }
.sg-arrow { color: #94a3b8; font-size: 1.1rem; }
.sg-to { color: #0369a1; }
.sg-count { margin-left: auto; font-size: 0.78rem; color: #64748b; font-weight: 400; }
.gate-level-badge { display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 0.72rem; font-weight: 600; }
.gate-level-badge.hard { background: #fee2e2; color: #991b1b; }
.gate-level-badge.soft { background: #fef3c7; color: #92400e; }
.meta-tag.builtin { background: #dbeafe; color: #1d4ed8; }
.meta-tag.custom { background: #fef3c7; color: #92400e; }
.gate-level-toggle { display: flex; gap: 6px; }
.gate-level-toggle .dm-btn-sm.active { background: #eff6ff; border-color: #3b82f6; color: #1d4ed8; font-weight: 700; }
.dm-changelog-section h3 { margin: 0 0 10px; font-size: 1rem; }
.changelog-list { display: flex; flex-direction: column; gap: 6px; }
.changelog-item { display: flex; align-items: center; gap: 10px; font-size: 0.8rem; padding: 4px 0; border-bottom: 1px solid #f1f5f9; }
.cl-time { color: #94a3b8; min-width: 120px; font-family: monospace; font-size: 0.75rem; }
.cl-action { font-weight: 600; min-width: 60px; }
.cl-category { color: #6d28d9; min-width: 60px; }
.cl-code { font-family: monospace; color: #475569; }
.cl-operator { margin-left: auto; color: #64748b; }

@media (max-width: 960px) {
  .dm-page-header { grid-template-columns: 1fr; }
  .dm-kpi-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .dm-filter-actions {
    width: 100%;
    margin-left: 0;
    justify-content: flex-end;
  }
  .stage-config-shell { grid-template-columns: 1fr; }
  .stage-config-rail { position: static; }
  .dm-tabs { gap: 6px; }
}

@media (max-width: 640px) {
  .dict-manage { padding-top: 18px; }
  .dm-page-main,
  .dm-page-side,
  .dm-filter-bar,
  .dm-kpi-card { padding: 14px; }
  .dm-kpi-strip { grid-template-columns: 1fr; }
  .dm-tab { grid-template-columns: 20px minmax(0, 1fr); }
  .tab-metric {
    grid-column: 2;
    justify-self: start;
  }
  .tab-summary { grid-column: 1 / -1; }
}
</style>

