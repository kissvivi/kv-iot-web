<template>
  <div class="scene-workbench">
    <PageHeader
      title="工厂场景建模"
      description="三维布局、对象编辑与场景编译"
    >
      <template #actions>
        <el-button :icon="Plus" @click="createScene">新建场景</el-button>
        <el-select
          v-model="selectedSceneDraftId"
          class="scene-open-select"
          placeholder="打开已保存场景"
          clearable
          :loading="loading"
          @change="handleOpenSavedScene"
        >
          <el-option
            v-for="draft in sceneDrafts"
            :key="draft.id"
            :label="draft.display_name"
            :value="draft.id"
          />
        </el-select>
        <el-button :icon="Refresh" :loading="loading" @click="reloadScene">
          刷新
        </el-button>
        <el-button
          type="primary"
          :icon="Upload"
          :loading="saving"
          :disabled="!compileResult?.valid || !compileResult?.canonical"
          @click="saveScene"
        >
          保存场景
        </el-button>
      </template>
    </PageHeader>

    <el-alert
      v-if="pageError"
      :title="pageError"
      type="error"
      :closable="false"
      show-icon
      class="page-alert"
    />

    <section
      class="editor-shell"
      :class="{
        'left-collapsed': !leftDockOpen,
        'inspector-collapsed': !inspectorOpen
      }"
    >
      <aside class="left-dock" aria-label="模型资产与场景对象">
        <header class="dock-header">
          <div class="dock-heading">
            <strong>场景资源</strong>
            <small>{{ templates.length }} 个模型 · {{ sceneDoc.instances.length }} 个对象 · {{ sceneDoc.routes.length }} 条路线</small>
          </div>
          <button
            type="button"
            class="dock-close"
            aria-label="收起资源面板"
            @click="leftDockOpen = false"
          >
            <el-icon><Close /></el-icon>
          </button>
        </header>

        <div class="dock-tabs" role="tablist" aria-label="场景资源类型">
          <button
            type="button"
            role="tab"
            :aria-selected="libraryTab === 'assets'"
            :class="{ active: libraryTab === 'assets' }"
            @click="libraryTab = 'assets'"
          >
            模型资产
            <span>{{ templates.length }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="libraryTab === 'objects'"
            :class="{ active: libraryTab === 'objects' }"
            @click="libraryTab = 'objects'"
          >
            场景结构
            <span>{{ sceneDoc.instances.length + sceneDoc.routes.length }}</span>
          </button>
        </div>

        <template v-if="libraryTab === 'assets'">
          <div class="asset-filters">
            <el-input
              v-model="assetSearch"
              size="small"
              clearable
              :prefix-icon="Search"
              placeholder="搜索模型名称、类别或标识"
            />
            <div class="kind-filter" aria-label="模型来源筛选">
              <button
                v-for="option in assetKindOptions"
                :key="option.value"
                type="button"
                :class="{ active: assetKind === option.value }"
                @click="assetKind = option.value"
              >
                {{ option.label }}
                <span>{{ option.count }}</span>
              </button>
            </div>
          </div>

          <div v-loading="loading" class="asset-list">
            <button
              v-for="asset in filteredAssets"
              :key="asset.key"
              type="button"
              class="asset-item"
              draggable="true"
              :aria-label="`添加 ${asset.title}`"
              @click="addAsset(asset)"
              @dragstart="handleAssetDragStart($event, asset)"
              @dragend="draggedAssetKey = ''"
            >
              <span class="asset-symbol">{{ assetSymbol(asset.category) }}</span>
              <span class="asset-copy">
                <strong>{{ asset.title }}</strong>
                <small>{{ asset.description }}</small>
              </span>
              <span class="asset-kind" :class="asset.source">
                {{ assetSourceLabel(asset.source) }}
              </span>
              <el-icon class="asset-add"><Plus /></el-icon>
            </button>
            <el-empty
              v-if="!filteredAssets.length"
              description="没有匹配的模型"
              :image-size="52"
            />
          </div>
        </template>

        <template v-else>
          <div class="outliner-toolbar">
            <span>{{
              selectedRoute
                ? `已选择路线 ${selectedRoute.id}`
                : selectedId
                  ? `已选择 ${selectedId}`
                  : '选择对象或路线后可编辑属性'
            }}</span>
            <button v-if="selectedId || selectedRoute" type="button" @click="clearSelection">
              取消选择
            </button>
          </div>
          <div class="object-list">
            <button
              v-for="(instance, index) in sceneDoc.instances"
              :key="instance.id"
              type="button"
              class="object-item"
              :class="{ active: selectedId === instance.id }"
              @click="selectInstance(instance.id)"
            >
              <span class="object-index">{{ index + 1 }}</span>
              <span class="object-copy">
                <strong>{{ instanceTitle(instance) }}</strong>
                <small>{{ instance.id }}</small>
              </span>
              <span
                class="layer-dot"
                :class="instance.layer_key"
                :title="layerLabel(instance.layer_key)"
              />
            </button>
            <template v-if="sceneDoc.routes.length">
              <div class="outliner-section-title">
                <span>路线网络</span>
                <small>{{ sceneDoc.routes.length }}</small>
              </div>
              <button
                v-for="route in sceneDoc.routes"
                :key="route.id"
                type="button"
                class="object-item route-object"
                :class="{ active: selectedRouteId === route.id }"
                @click="selectRoute(route.id)"
              >
                <span class="route-swatch" :style="{ background: route.color }" />
                <span class="object-copy">
                  <strong>{{ route.name || route.id }}</strong>
                  <small>{{ routeKindLabel(route.kind) }} · {{ route.path_mm.length }} 个路径点 · {{ Math.round(route.width_mm) }} mm</small>
                </span>
                <span class="route-direction">
                  {{ route.direction === 'bidirectional' ? '双向' : '单向' }}
                </span>
              </button>
            </template>
            <el-empty
              v-if="!sceneDoc.instances.length && !sceneDoc.routes.length"
              description="场景中暂无对象或路线"
              :image-size="52"
            />
          </div>
        </template>
      </aside>

      <main class="viewport-column">
        <header class="viewport-toolbar">
          <div class="scene-title-area">
            <span class="scene-mark">
              <el-icon><Operation /></el-icon>
            </span>
            <span class="scene-title-copy">
              <strong>{{ sceneDoc.display_name || '未命名场景' }}</strong>
              <small>{{ sceneDoc.space_ref }} · {{ sceneDoc.instances.length }} 个对象 · {{ sceneDoc.routes.length }} 条路线</small>
            </span>
          </div>

          <div class="view-mode-switch" role="group" aria-label="场景视图">
            <button
              type="button"
              :class="{ active: viewMode === '2d' }"
              @click="viewMode = '2d'"
            >
              2D
            </button>
            <button
              type="button"
              :class="{ active: viewMode === 'split' }"
              @click="viewMode = 'split'"
            >
              分屏
            </button>
            <button
              type="button"
              :class="{ active: viewMode === '3d' }"
              @click="viewMode = '3d'"
            >
              3D
            </button>
          </div>

          <div class="tool-group" aria-label="变换工具">
            <el-tooltip content="移动 (W)" placement="bottom">
              <button
                type="button"
                class="tool-button"
                :class="{ active: transformMode === 'translate' }"
                aria-label="移动工具"
                @click="transformMode = 'translate'"
              >
                <el-icon><Rank /></el-icon>
              </button>
            </el-tooltip>
            <el-tooltip content="旋转 (E)" placement="bottom">
              <button
                type="button"
                class="tool-button"
                :class="{ active: transformMode === 'rotate' }"
                aria-label="旋转工具"
                @click="transformMode = 'rotate'"
              >
                <el-icon><RefreshRight /></el-icon>
              </button>
            </el-tooltip>
            <el-tooltip content="缩放 (R)" placement="bottom">
              <button
                type="button"
                class="tool-button"
                :class="{ active: transformMode === 'scale' }"
                aria-label="缩放工具"
                @click="transformMode = 'scale'"
              >
                <el-icon><FullScreen /></el-icon>
              </button>
            </el-tooltip>
          </div>

          <div class="tool-group" aria-label="布局与路线工具">
            <el-tooltip content="绘制路线 (L)" placement="bottom">
              <button
                type="button"
                class="tool-button route-tool"
                :class="{ active: drawingRoute }"
                :disabled="!sceneDoc.instances.length"
                aria-label="绘制路线"
                @click="toggleRouteDrawing"
              >
                <el-icon><Connection /></el-icon>
              </button>
            </el-tooltip>
            <el-dropdown trigger="click" @command="applyAutoLayout">
              <span class="tool-trigger">
                <el-tooltip content="自动布局" placement="bottom">
                  <button
                    type="button"
                    class="tool-button"
                    aria-label="自动布局"
                    :disabled="!sceneDoc.instances.length"
                  >
                    <el-icon><SetUp /></el-icon>
                  </button>
                </el-tooltip>
              </span>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item command="line">线形布局</el-dropdown-item>
                  <el-dropdown-item command="grid">网格布局</el-dropdown-item>
                  <el-dropdown-item command="u_shape">U 形产线</el-dropdown-item>
                  <el-dropdown-item command="cell">单元环形布局</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </div>

          <span class="toolbar-separator" />

          <div class="tool-group" aria-label="视口工具">
            <el-tooltip
              :content="snapEnabled ? '关闭吸附 (G)' : '开启吸附 (G)'"
              placement="bottom"
            >
              <button
                type="button"
                class="tool-button"
                :class="{ active: snapEnabled }"
                aria-label="切换吸附"
                @click="snapEnabled = !snapEnabled"
              >
                <el-icon><Grid /></el-icon>
              </button>
            </el-tooltip>
            <el-tooltip content="聚焦选中 (F)" placement="bottom">
              <button
                type="button"
                class="tool-button"
                :disabled="!selectedId && !selectedRouteId"
                aria-label="聚焦选中对象"
                @click="focusSelection"
              >
                <el-icon><Aim /></el-icon>
              </button>
            </el-tooltip>
            <el-tooltip content="重置视角" placement="bottom">
              <button
                type="button"
                class="tool-button"
                aria-label="重置视角"
                @click="resetView"
              >
                <el-icon><Refresh /></el-icon>
              </button>
            </el-tooltip>
          </div>

          <span class="toolbar-spacer" />

          <div class="tool-group" aria-label="面板开关">
            <el-tooltip content="模型资产与场景对象" placement="bottom">
              <button
                type="button"
                class="tool-button"
                :class="{ active: leftDockOpen }"
                aria-label="切换资源面板"
                @click="leftDockOpen = !leftDockOpen"
              >
                <el-icon><FolderOpened /></el-icon>
              </button>
            </el-tooltip>
            <el-tooltip content="属性检查器" placement="bottom">
              <button
                type="button"
                class="tool-button"
                :class="{ active: inspectorOpen }"
                aria-label="切换属性检查器"
                @click="inspectorOpen = !inspectorOpen"
              >
                <el-icon><Tools /></el-icon>
              </button>
            </el-tooltip>
          </div>
        </header>

        <div
          class="viewport-wrap"
          :class="`view-${viewMode}`"
          @dragover.prevent
          @drop.prevent="handleStageDrop"
        >
          <div class="viewport-pane plan-pane">
            <ScenePlan2D
              ref="planRef"
              :instances="planInstances"
              :routes="sceneDoc.routes"
              :selected-id="selectedId"
              :selected-route-id="selectedRouteId"
              :snap-enabled="snapEnabled"
              :drawing-route="drawingRoute"
              :draft-route="draftRoute"
              @select-instance="selectInstance"
              @select-route="selectRoute"
              @clear-selection="clearSelection"
              @ground-click="appendRoutePoint"
              @move-instance="handlePlanMoveInstance"
              @move-route-point="handlePlanMoveRoutePoint"
              @move-draft-route-point="handlePlanMoveDraftRoutePoint"
            />
          </div>

          <div class="viewport-pane three-pane">
            <PwmPreview
              ref="previewRef"
              :layout="compileResult?.layout"
              :loading="compiling"
              editable
              :transform-mode="transformMode"
              :selected-node-id="selectedId"
              :snap-enabled="snapEnabled"
              :hide-empty="!sceneDoc.instances.length"
              :show-hud="false"
              :drawing-route="drawingRoute"
              :draft-route="draftRoute"
              @select="handleSelectInstance"
              @ground-click="appendRoutePoint"
              @transform="handleTransform"
            />
          </div>

          <div v-if="drawingRoute && draftRoute" class="route-draw-bar">
            <span
              class="route-swatch"
              :style="{ background: draftRoute.color }"
            />
            <el-select
              v-model="routeDrawKind"
              size="small"
              class="route-kind-select"
              @change="updateDraftRouteKind"
            >
              <el-option
                v-for="option in ROUTE_KIND_OPTIONS"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              />
            </el-select>
            <span class="route-point-count">{{ draftRoute.path_mm.length }} 个点</span>
            <button
              type="button"
              :disabled="!draftRoute.path_mm.length"
              @click="undoDraftRoutePoint"
            >
              撤销点
            </button>
            <button
              type="button"
              class="route-finish"
              :disabled="draftRoute.path_mm.length < 2"
              @click="finishRouteDrawing"
            >
              完成
            </button>
            <button type="button" @click="cancelRouteDrawing()">取消</button>
          </div>

          <div
            v-if="!sceneDoc.instances.length && !compiling"
            class="viewport-empty"
          >
            <span class="viewport-empty-icon">
              <el-icon><Box /></el-icon>
            </span>
            <strong>场景为空</strong>
            <span>从资产库拖入模型，或点击模型快速添加</span>
            <el-button type="primary" :icon="FolderOpened" @click="openAssetDock">
              打开资产库
            </el-button>
          </div>

          <transition name="diagnostics-drawer">
            <section v-if="diagnosticsOpen" class="diagnostics-drawer">
              <header class="drawer-header">
                <div>
                  <strong>场景编译诊断</strong>
                  <small>{{ diagnostics.length }} 条诊断</small>
                </div>
                <button
                  type="button"
                  class="dock-close"
                  aria-label="关闭编译诊断"
                  @click="diagnosticsOpen = false"
                >
                  <el-icon><Close /></el-icon>
                </button>
              </header>
              <div v-if="diagnostics.length" class="diagnostic-list">
                <div
                  v-for="(diagnostic, index) in diagnostics"
                  :key="`${diagnostic.code}-${diagnostic.path}-${index}`"
                  class="diagnostic-item"
                >
                  <el-tag
                    :type="diagnostic.severity === 'error' ? 'danger' : 'warning'"
                    size="small"
                    effect="plain"
                  >
                    {{ diagnostic.severity }}
                  </el-tag>
                  <div class="diagnostic-copy">
                    <div>
                      <code>{{ diagnostic.code }}</code>
                      <span>{{ diagnostic.path }}</span>
                    </div>
                    <p>{{ diagnostic.message }}</p>
                  </div>
                </div>
              </div>
              <div v-else-if="compileResult?.valid" class="diagnostic-success">
                <el-icon><CircleCheck /></el-icon>
                <div>
                  <strong>场景编译通过</strong>
                  <span>Schema、资产引用、布局和端口检查均未发现问题。</span>
                </div>
              </div>
              <div v-else class="diagnostic-empty">添加模型后会自动执行场景编译。</div>
            </section>
          </transition>
        </div>

        <footer class="status-bar">
          <div class="status-left">
            <span
              class="compile-dot"
              :class="{
                success: compileResult?.valid,
                danger: errorCount > 0,
                working: compiling
              }"
            />
            <strong>{{ compileStatusLabel }}</strong>
            <span class="status-divider" />
            <span>{{ metrics?.node_count ?? sceneDoc.instances.length }} 节点</span>
            <span>{{ metrics?.route_count ?? sceneDoc.routes.length }} 路线</span>
            <span>{{ metrics?.port_count ?? 0 }} 端口</span>
            <span>{{ metrics?.triangle_count ?? 0 }} 三角面</span>
          </div>
          <div class="status-right">
            <span v-if="selectedRoute" class="selected-status">选中路线 {{ selectedRoute.id }}</span>
            <span v-else-if="selectedId" class="selected-status">选中 {{ selectedId }}</span>
            <button
              type="button"
              class="diagnostic-toggle"
              :class="{ danger: errorCount > 0 }"
              @click="diagnosticsOpen = !diagnosticsOpen"
            >
              <el-icon>
                <WarningFilled v-if="diagnostics.length" />
                <CircleCheck v-else />
              </el-icon>
              <span>
                {{
                  diagnostics.length
                    ? `${errorCount} 个错误 · ${diagnostics.length} 条诊断`
                    : '无诊断'
                }}
              </span>
            </button>
          </div>
        </footer>
      </main>

      <aside class="scene-inspector" aria-label="场景属性检查器">
        <header class="dock-header">
          <div class="dock-heading">
            <strong>{{
              selectedRoute ? '路线属性' : selectedInstance ? '对象属性' : '场景设置'
            }}</strong>
            <small>{{
              selectedRoute
                ? selectedRoute.id
                : selectedInstance
                  ? selectedInstance.id
                  : '未选择对象'
            }}</small>
          </div>
          <button
            type="button"
            class="dock-close"
            aria-label="收起属性检查器"
            @click="inspectorOpen = false"
          >
            <el-icon><Close /></el-icon>
          </button>
        </header>

        <div class="inspector-scroll">
          <template v-if="selectedRoute">
            <section class="inspector-section">
              <h3>路线网络</h3>
              <label class="field-label">名称</label>
              <el-input
                v-model="selectedRoute.name"
                size="small"
                @change="scheduleCompile"
              />
              <label class="field-label">路线类型</label>
              <el-select
                v-model="selectedRoute.kind"
                size="small"
                class="full-width"
                @change="handleSelectedRouteKindChange"
              >
                <el-option
                  v-for="option in ROUTE_KIND_OPTIONS"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </el-select>
              <label class="field-label">方向</label>
              <el-select
                v-model="selectedRoute.direction"
                size="small"
                class="full-width"
                @change="scheduleCompile"
              >
                <el-option label="单向 forward" value="forward" />
                <el-option label="双向 bidirectional" value="bidirectional" />
              </el-select>
              <div class="route-param-grid">
                <div>
                  <label class="field-label">宽度 <small>mm</small></label>
                  <el-input-number
                    v-model="selectedRoute.width_mm"
                    size="small"
                    :controls="false"
                    :min="50"
                    :max="20000"
                    :step="100"
                    @change="scheduleCompile"
                  />
                </div>
                <div>
                  <label class="field-label">速度 <small>m/s</small></label>
                  <el-input-number
                    v-model="selectedRoute.speed_mps"
                    size="small"
                    :controls="false"
                    :min="0.05"
                    :max="20"
                    :step="0.1"
                    @change="scheduleCompile"
                  />
                </div>
              </div>
              <label class="field-label">颜色</label>
              <div class="route-color-field">
                <input
                  v-model="selectedRoute.color"
                  type="color"
                  aria-label="路线颜色"
                  @input="scheduleCompile"
                />
                <code>{{ selectedRoute.color }}</code>
              </div>
              <label class="field-label">所属图层</label>
              <el-select
                v-model="selectedRoute.layer_key"
                size="small"
                class="full-width"
                @change="scheduleCompile"
              >
                <el-option label="生产设备 production" value="production" />
                <el-option label="物流仓储 logistics" value="logistics" />
                <el-option label="动力公用 utilities" value="utilities" />
              </el-select>
            </section>

            <section class="inspector-section">
              <div class="section-heading">
                <h3>路径点 ({{ selectedRoute.path_mm.length }})</h3>
                <button type="button" @click="addSelectedRoutePoint">添加点</button>
              </div>
              <div class="waypoint-list">
                <div
                  v-for="(point, index) in selectedRoute.path_mm"
                  :key="index"
                  class="waypoint-row"
                >
                  <span class="waypoint-index">{{ index + 1 }}</span>
                  <div class="waypoint-coords">
                    <label>
                      <span class="axis axis-x">X</span>
                      <el-input-number
                        v-model="point.x"
                        size="small"
                        :controls="false"
                        :step="500"
                        @change="scheduleCompile"
                      />
                    </label>
                    <label>
                      <span class="axis axis-y">Y</span>
                      <el-input-number
                        v-model="point.y"
                        size="small"
                        :controls="false"
                        :step="500"
                        @change="scheduleCompile"
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    class="waypoint-remove"
                    :disabled="selectedRoute.path_mm.length <= 2"
                    aria-label="删除路径点"
                    @click="removeSelectedRoutePoint(index)"
                  >
                    <el-icon><Close /></el-icon>
                  </button>
                </div>
              </div>
              <div class="route-actions">
                <button type="button" @click="redrawSelectedRoute">重新绘制</button>
                <button type="button" @click="reverseSelectedRoute">反向</button>
                <button type="button" @click="toggleSelectedRouteClosed">
                  {{ selectedRoute.closed ? '设为开放' : '设为闭合' }}
                </button>
                <button type="button" class="danger" @click="removeSelectedRoute">
                  删除路线
                </button>
              </div>
            </section>
          </template>

          <template v-else-if="selectedInstance">
            <section class="inspector-section">
              <h3>模型</h3>
              <div class="asset-summary">
                <span class="asset-symbol">
                  {{ assetSymbol(assetCategory(selectedInstance.asset_ref)) }}
                </span>
                <span>
                  <strong>{{ instanceTitle(selectedInstance) }}</strong>
                  <small>{{ selectedInstance.asset_ref }}</small>
                  <small>v{{ selectedInstance.asset_version }}</small>
                </span>
              </div>
            </section>

            <section class="inspector-section">
              <div class="section-heading">
                <h3>变换</h3>
                <button type="button" @click="resetSelectedTransform">
                  重置
                </button>
              </div>

              <label class="field-label">位置 <small>mm</small></label>
              <div class="vector-grid">
                <div class="vector-field">
                  <span class="axis axis-x">X</span>
                  <el-input-number
                    v-model="selectedInstance.position_mm.x"
                    size="small"
                    :controls="false"
                    :step="500"
                    @change="scheduleCompile"
                  />
                </div>
                <div class="vector-field">
                  <span class="axis axis-y">Y</span>
                  <el-input-number
                    v-model="selectedInstance.position_mm.y"
                    size="small"
                    :controls="false"
                    :step="500"
                    @change="scheduleCompile"
                  />
                </div>
                <div class="vector-field">
                  <span class="axis axis-z">Z</span>
                  <el-input-number
                    v-model="selectedInstance.position_mm.z"
                    size="small"
                    :controls="false"
                    :step="100"
                    @change="scheduleCompile"
                  />
                </div>
              </div>

              <label class="field-label">旋转 <small>deg</small></label>
              <div class="vector-grid">
                <div class="vector-field">
                  <span class="axis axis-x">X</span>
                  <el-input-number
                    v-model="selectedInstance.rotation_euler_deg.x"
                    size="small"
                    :controls="false"
                    :min="-180"
                    :max="180"
                    :step="15"
                    @change="scheduleCompile"
                  />
                </div>
                <div class="vector-field">
                  <span class="axis axis-y">Y</span>
                  <el-input-number
                    v-model="selectedInstance.rotation_euler_deg.y"
                    size="small"
                    :controls="false"
                    :min="-180"
                    :max="180"
                    :step="15"
                    @change="scheduleCompile"
                  />
                </div>
                <div class="vector-field">
                  <span class="axis axis-z">Z</span>
                  <el-input-number
                    v-model="selectedInstance.rotation_euler_deg.z"
                    size="small"
                    :controls="false"
                    :min="-180"
                    :max="180"
                    :step="15"
                    @change="scheduleCompile"
                  />
                </div>
              </div>
              <div class="quick-actions">
                <button type="button" @click="rotateSelected(-90)">Z -90°</button>
                <button type="button" @click="rotateSelected(90)">Z +90°</button>
              </div>

              <label class="field-label">缩放</label>
              <div class="vector-grid">
                <div class="vector-field">
                  <span class="axis axis-x">X</span>
                  <el-input-number
                    v-model="selectedInstance.scale.x"
                    size="small"
                    :controls="false"
                    :min="0.1"
                    :max="10"
                    :step="0.05"
                    @change="scheduleCompile"
                  />
                </div>
                <div class="vector-field">
                  <span class="axis axis-y">Y</span>
                  <el-input-number
                    v-model="selectedInstance.scale.y"
                    size="small"
                    :controls="false"
                    :min="0.1"
                    :max="10"
                    :step="0.05"
                    @change="scheduleCompile"
                  />
                </div>
                <div class="vector-field">
                  <span class="axis axis-z">Z</span>
                  <el-input-number
                    v-model="selectedInstance.scale.z"
                    size="small"
                    :controls="false"
                    :min="0.1"
                    :max="10"
                    :step="0.05"
                    @change="scheduleCompile"
                  />
                </div>
              </div>
            </section>

            <section class="inspector-section">
              <h3>对象</h3>
              <label class="field-label">所属图层</label>
              <el-select
                v-model="selectedInstance.layer_key"
                size="small"
                class="full-width"
                @change="scheduleCompile"
              >
                <el-option label="生产设备 production" value="production" />
                <el-option label="物流仓储 logistics" value="logistics" />
                <el-option label="动力公用 utilities" value="utilities" />
              </el-select>
              <div class="inspector-actions">
                <el-button :icon="CopyDocument" @click="duplicateSelected">
                  复制
                </el-button>
                <el-button type="danger" plain :icon="Delete" @click="removeSelected">
                  删除
                </el-button>
              </div>
            </section>
          </template>

          <template v-else>
            <section class="inspector-section">
              <h3>场景信息</h3>
              <label class="field-label">场景名称</label>
              <el-input
                v-model="sceneDoc.display_name"
                size="small"
                @change="scheduleCompile"
              />
              <label class="field-label">空间编码</label>
              <el-input
                v-model="sceneDoc.space_ref"
                size="small"
                @change="scheduleCompile"
              />
            </section>

            <section class="inspector-section">
              <h3>场景统计</h3>
              <div class="scene-stats">
                <div>
                  <span>实例</span>
                  <strong>{{ sceneDoc.instances.length }}</strong>
                </div>
                <div>
                  <span>节点</span>
                  <strong>{{ compileResult?.metrics.node_count ?? '—' }}</strong>
                </div>
                <div>
                  <span>路线</span>
                  <strong>{{ compileResult?.metrics.route_count ?? sceneDoc.routes.length }}</strong>
                </div>
                <div>
                  <span>连接点</span>
                  <strong>{{ compileResult?.metrics.port_count ?? '—' }}</strong>
                </div>
                <div>
                  <span>三角面</span>
                  <strong>{{ compileResult?.metrics.triangle_count ?? '—' }}</strong>
                </div>
              </div>
            </section>
          </template>
        </div>
      </aside>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useStore } from 'vuex'
import {
  Aim,
  Box,
  CircleCheck,
  Close,
  Connection,
  CopyDocument,
  Delete,
  FolderOpened,
  FullScreen,
  Grid,
  Operation,
  Plus,
  Rank,
  Refresh,
  RefreshRight,
  Search,
  SetUp,
  Tools,
  Upload,
  WarningFilled
} from '@element-plus/icons-vue'
import PageHeader from '../../components/PageHeader.vue'
import PwmPreview from '../../components/pwm/PwmPreview.vue'
import ScenePlan2D from '../../components/pwm/ScenePlan2D.vue'
import pwmApi from '../../services/api/pwm'
import type {
  PwmCatalog,
  PwmCompileResult,
  PwmDiagnostic,
  PwmDraft,
  PwmPrimitive,
  PwmVec3
} from '../../services/api/pwm'
import { isApiSuccess } from '../product/types'
import type { PwmArtifact } from '../../store'

interface SceneInstance {
  id: string
  asset_ref: string
  asset_version: string
  layer_key: string
  position_mm: PwmVec3
  rotation_euler_deg: PwmVec3
  scale: PwmVec3
}

interface SceneDocument {
  $schema: string
  language: string
  document_type: 'scene_layout'
  id: string
  version: string
  display_name: string
  coordinate_system: string
  space_ref: string
  asset_definitions: Array<Record<string, unknown>>
  floors: Array<Record<string, unknown>>
  layers: Array<Record<string, unknown>>
  instances: SceneInstance[]
  routes: SceneRoute[]
  connections: Array<Record<string, unknown>>
  extensions: Record<string, unknown>
  annotations: Array<Record<string, unknown>>
}

type SceneRouteKind =
  | 'agv'
  | 'forklift'
  | 'material_flow'
  | 'conveyor'
  | 'walkway'
  | 'pipe'
  | 'cable'
  | 'safety'

interface SceneRoute {
  id: string
  name: string
  kind: SceneRouteKind
  layer_key: string
  width_mm: number
  path_mm: PwmVec3[]
  direction: 'forward' | 'bidirectional'
  speed_mps: number
  color: string
  closed: boolean
}

type AssetSource = 'builtin' | 'custom' | 'embedded'

interface LibraryAsset {
  key: string
  title: string
  category: string
  domain: string
  description: string
  asset_ref: string
  asset_version: string
  source: AssetSource
  definition?: Record<string, unknown>
}

type LibraryTab = 'assets' | 'objects'
type AssetKindFilter = 'all' | 'builtin' | 'custom'

const DEFAULT_SCENE_ID = 'kv.industrial:factory.scene'
const DEFAULT_SCENE_NAME = '工厂三维场景'
const ROUTE_KIND_OPTIONS: Array<{
  value: SceneRouteKind
  label: string
  color: string
  width: number
  layer: string
  speed: number
}> = [
  { value: 'agv', label: 'AGV / AMR 通道', color: '#0f766e', width: 1800, layer: 'logistics', speed: 1.2 },
  { value: 'forklift', label: '叉车通道', color: '#2563eb', width: 2200, layer: 'logistics', speed: 1 },
  { value: 'material_flow', label: '主物流路线', color: '#0f766e', width: 1200, layer: 'production', speed: 1 },
  { value: 'conveyor', label: '输送线路径', color: '#d97706', width: 1400, layer: 'logistics', speed: 0.5 },
  { value: 'walkway', label: '人员通道', color: '#64748b', width: 2000, layer: 'production', speed: 1 },
  { value: 'pipe', label: '管道', color: '#0284c7', width: 300, layer: 'utilities', speed: 1 },
  { value: 'cable', label: '电缆桥架', color: '#dc2626', width: 160, layer: 'utilities', speed: 1 },
  { value: 'safety', label: '安全疏散路线', color: '#dc2626', width: 800, layer: 'production', speed: 1 }
]

const loading = ref(false)
const compiling = ref(false)
const saving = ref(false)
const pageError = ref('')
const store = useStore()
const catalog = ref<PwmCatalog | null>(null)
const assetDrafts = ref<PwmDraft[]>([])
const sceneDrafts = ref<PwmDraft[]>([])
const compileResult = ref<PwmCompileResult | null>(null)
const diagnostics = ref<PwmDiagnostic[]>([])
const selectedId = ref('')
const selectedRouteId = ref('')
const selectedSceneDraftId = ref<number>()
const transformMode = ref<'translate' | 'rotate' | 'scale'>('translate')
const sceneDoc = ref<SceneDocument>(createDefaultScene())
const previewRef = ref<InstanceType<typeof PwmPreview> | null>(null)
const planRef = ref<InstanceType<typeof ScenePlan2D> | null>(null)
const viewMode = ref<'2d' | 'split' | '3d'>('split')
const compactLayout = ref(
  typeof window !== 'undefined' && window.innerWidth <= 1280
)
const leftDockOpen = ref(!compactLayout.value)
const inspectorOpen = ref(!compactLayout.value)
const libraryTab = ref<LibraryTab>('assets')
const assetSearch = ref('')
const assetKind = ref<AssetKindFilter>('all')
const diagnosticsOpen = ref(false)
const snapEnabled = ref(true)
const draggedAssetKey = ref('')
const drawingRoute = ref(false)
const draftRoute = ref<SceneRoute | null>(null)
const routeEditBackup = ref<SceneRoute | null>(null)
const routeDrawKind = ref<SceneRouteKind>('agv')
let compileTimer = 0
let initialized = false

const templates = computed<LibraryAsset[]>(() => {
  const assets: LibraryAsset[] = []
  const known = new Set<string>()
  const append = (asset: LibraryAsset) => {
    const key = `${asset.asset_ref}@${asset.asset_version}`
    if (known.has(key)) return
    known.add(key)
    assets.push(asset)
  }

  for (const template of catalog.value?.templates || []) {
    append({
      key: template.key,
      title: template.title,
      category: template.category,
      domain: template.domain,
      description: template.description,
      asset_ref: template.asset_ref,
      asset_version: template.asset_version,
      source: 'builtin'
    })
  }
  for (const draft of assetDrafts.value) {
    const asset = assetFromCanonical(draft.canonical, '已保存模型', 'custom')
    if (asset) append(asset)
  }
  const generated = store.getters.getPwmArtifact as PwmArtifact | null
  if (generated?.documentType === 'asset_model' && generated.compile?.canonical) {
    const asset = assetFromCanonical(
      generated.compile.canonical as Record<string, unknown>,
      'AI 新模型',
      'custom'
    )
    if (asset) append(asset)
  }
  for (const definition of sceneDoc.value.asset_definitions) {
    const asset = assetFromCanonical(definition, '场景内嵌模型', 'embedded')
    if (asset) append(asset)
  }
  return assets
})

const builtinAssetCount = computed(
  () => templates.value.filter((item) => item.source === 'builtin').length
)
const customAssetCount = computed(
  () => templates.value.filter((item) => item.source !== 'builtin').length
)
const assetKindOptions = computed<
  Array<{ value: AssetKindFilter; label: string; count: number }>
>(() => [
  { value: 'all', label: '全部', count: templates.value.length },
  { value: 'builtin', label: '内置', count: builtinAssetCount.value },
  { value: 'custom', label: '自定义', count: customAssetCount.value }
])
const filteredAssets = computed(() => {
  const query = assetSearch.value.trim().toLowerCase()
  return templates.value.filter((asset) => {
    if (assetKind.value === 'builtin' && asset.source !== 'builtin') return false
    if (assetKind.value === 'custom' && asset.source === 'builtin') return false
    if (!query) return true
    return [
      asset.title,
      asset.category,
      asset.domain,
      asset.asset_ref,
      asset.description
    ].some((value) => value.toLowerCase().includes(query))
  })
})
const selectedInstance = computed(() =>
  sceneDoc.value.instances.find((item) => item.id === selectedId.value)
)
const selectedRoute = computed(() =>
  sceneDoc.value.routes.find((item) => item.id === selectedRouteId.value)
)
const planInstances = computed(() =>
  sceneDoc.value.instances.map((instance) => {
    const footprint = instanceFootprint(instance)
    return {
      id: instance.id,
      title: instanceTitle(instance),
      symbol: assetSymbol(assetCategory(instance.asset_ref)),
      layer_key: instance.layer_key,
      position_mm: instance.position_mm,
      rotation_euler_deg: instance.rotation_euler_deg,
      scale: instance.scale,
      length_mm: footprint.length,
      width_mm: footprint.width
    }
  })
)
const metrics = computed(() => compileResult.value?.metrics)
const errorCount = computed(
  () => diagnostics.value.filter((item) => item.severity === 'error').length
)
const compileStatusLabel = computed(() => {
  if (compiling.value) return '正在编译'
  if (!sceneDoc.value.instances.length) return '场景为空'
  if (compileResult.value?.valid) return '场景有效'
  if (diagnostics.value.length) return '存在诊断'
  return '等待编译'
})

onMounted(() => {
  window.addEventListener('resize', handleViewportResize)
  window.addEventListener('keydown', handleKeydown)
  void initialize()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', handleViewportResize)
  window.removeEventListener('keydown', handleKeydown)
  window.clearTimeout(compileTimer)
})

watch(
  () => store.getters.getPwmArtifact as PwmArtifact | null,
  (artifact) => {
    if (
      !artifact ||
      artifact.documentType !== 'scene_layout' ||
      !artifact.compile
    ) {
      return
    }
    const canonical = artifact.compile.canonical as unknown as
      | SceneDocument
      | undefined
    if (!canonical) return
    sceneDoc.value = normalizeSceneDocument(canonical)
    selectedId.value = ''
    selectedRouteId.value = ''
    cancelRouteDrawing(false)
    selectedSceneDraftId.value = undefined
    compileResult.value = artifact.compile
    diagnostics.value = artifact.compile.diagnostics || []
    diagnosticsOpen.value = !artifact.compile.valid
    syncCurrentDocument(artifact.compile)
    void refreshDrafts()
  }
)

function createDefaultScene(): SceneDocument {
  return {
    $schema: '/device/pwm/schema',
    language: 'pwm/1.0',
    document_type: 'scene_layout',
    id: DEFAULT_SCENE_ID,
    version: '1.0.0',
    display_name: DEFAULT_SCENE_NAME,
    coordinate_system: 'factory_z_up_mm',
    space_ref: 'FACTORY/F1',
    asset_definitions: [],
    floors: [
      {
        key: 'F1',
        elevation_mm: 0,
        height_mm: 8000,
        bounds_mm: {
          min: { x: -20000, y: -20000, z: 0 },
          max: { x: 100000, y: 50000, z: 8000 }
        }
      }
    ],
    layers: [
      { key: 'production', visible: true },
      { key: 'logistics', visible: true },
      { key: 'utilities', visible: true }
    ],
    instances: [],
    routes: [],
    connections: [],
    extensions: {},
    annotations: []
  }
}

function normalizeSceneDocument(canonical: SceneDocument): SceneDocument {
  return {
    ...createDefaultScene(),
    ...canonical,
    asset_definitions: Array.isArray(canonical.asset_definitions)
      ? canonical.asset_definitions.map((item) => JSON.parse(JSON.stringify(item)))
      : [],
    routes: Array.isArray(canonical.routes)
      ? canonical.routes.map((item) => normalizeSceneRoute(item))
      : [],
    instances: Array.isArray(canonical.instances)
      ? canonical.instances.map((item) => ({
          ...item,
          position_mm: { ...item.position_mm },
          rotation_euler_deg: { ...item.rotation_euler_deg },
          scale: {
            x: item.scale?.x ?? 1,
            y: item.scale?.y ?? 1,
            z: item.scale?.z ?? 1
          }
        }))
      : []
  }
}

function normalizeSceneRoute(input: unknown): SceneRoute {
  const route = (input || {}) as Record<string, unknown>
  const kind = ROUTE_KIND_OPTIONS.some((item) => item.value === route.kind)
    ? (route.kind as SceneRouteKind)
    : 'material_flow'
  const defaults = routeOption(kind)
  return {
    id: String(route.id || 'route'),
    name: String(route.name || route.id || '场景路线'),
    kind,
    layer_key: String(route.layer_key || defaults.layer),
    width_mm: Number(route.width_mm || defaults.width),
    path_mm: Array.isArray(route.path_mm)
      ? route.path_mm.map((point) => {
          const value = (point || {}) as Record<string, unknown>
          return {
            x: Number(value.x || 0),
            y: Number(value.y || 0),
            z: Number(value.z || 0)
          }
        })
      : [],
    direction:
      route.direction === 'bidirectional' ? 'bidirectional' : 'forward',
    speed_mps: Number(route.speed_mps || defaults.speed),
    color: String(route.color || defaults.color),
    closed: Boolean(route.closed)
  }
}

function routeOption(kind: SceneRouteKind) {
  return (
    ROUTE_KIND_OPTIONS.find((item) => item.value === kind) ||
    ROUTE_KIND_OPTIONS[0]
  )
}

async function initialize(): Promise<void> {
  if (initialized) {
    await reloadScene()
    return
  }
  pageError.value = ''
  await Promise.all([loadCatalog(), refreshDrafts()])
  if (sceneDrafts.value.length) {
    await loadSavedScene(sceneDrafts.value[0])
  }
  initialized = true
}

async function loadCatalog(): Promise<void> {
  loading.value = true
  try {
    const response = await pwmApi.catalog()
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || 'PWM 资产目录加载失败')
    }
    catalog.value = response.data
  } catch (error) {
    pageError.value =
      error instanceof Error ? error.message : 'PWM 资产目录加载失败'
  } finally {
    loading.value = false
  }
}

async function refreshDrafts(): Promise<void> {
  try {
    const [sceneResponse, assetResponse] = await Promise.all([
      pwmApi.listDocuments('scene_layout'),
      pwmApi.listDocuments('asset_model')
    ])
    if (isApiSuccess(sceneResponse)) {
      sceneDrafts.value = Array.isArray(sceneResponse.data)
        ? sceneResponse.data
        : []
    }
    if (isApiSuccess(assetResponse)) {
      assetDrafts.value = Array.isArray(assetResponse.data)
        ? assetResponse.data
        : []
    }
  } catch {
    sceneDrafts.value = []
    assetDrafts.value = []
  }
}

async function reloadScene(): Promise<void> {
  await Promise.all([loadCatalog(), refreshDrafts()])
  if (sceneDoc.value.instances.length) {
    await compileScene()
  }
}

async function createScene(): Promise<void> {
  if (sceneDoc.value.instances.length) {
    try {
      await ElMessageBox.confirm(
        '新建场景会清空当前布局，尚未保存的修改将丢失。',
        '新建场景',
        {
          confirmButtonText: '新建',
          cancelButtonText: '取消',
          type: 'warning'
        }
      )
    } catch {
      return
    }
  }
  sceneDoc.value = createDefaultScene()
  selectedId.value = ''
  selectedRouteId.value = ''
  cancelRouteDrawing(false)
  selectedSceneDraftId.value = undefined
  compileResult.value = null
  diagnostics.value = []
  diagnosticsOpen.value = false
  store.commit('clearPwmArtifact')
  store.commit('setPwmCurrentDocument', null)
}

async function handleOpenSavedScene(id?: number | string): Promise<void> {
  if (id === undefined || id === null || id === '') return
  const draft = sceneDrafts.value.find((item) => item.id === Number(id))
  if (draft) {
    await loadSavedScene(draft)
  }
}

function addAsset(template: LibraryAsset, position?: PwmVec3): void {
  if (template.definition) {
    ensureEmbeddedAsset(template.definition)
  }
  const index = sceneDoc.value.instances.length
  const baseId = `${sanitizeId(template.category)}_${String(index + 1).padStart(2, '0')}`
  const instance: SceneInstance = {
    id: uniqueInstanceId(baseId),
    asset_ref: template.asset_ref,
    asset_version: template.asset_version,
    layer_key: layerForDomain(template.domain),
    position_mm: position ? snapGroundPosition(position) : nextAutoPosition(),
    rotation_euler_deg: { x: 0, y: 0, z: 0 },
    scale: { x: 1, y: 1, z: 1 }
  }
  sceneDoc.value.instances.push(instance)
  selectedRouteId.value = ''
  selectedId.value = instance.id
  if (compactLayout.value) {
    leftDockOpen.value = false
    inspectorOpen.value = false
  }
  void compileScene()
}

function nextAutoPosition(): PwmVec3 {
  if (!sceneDoc.value.instances.length) return { x: 0, y: 0, z: 0 }
  const maxX = Math.max(
    ...sceneDoc.value.instances.map((item) => item.position_mm.x)
  )
  return { x: maxX + 8000, y: 0, z: 0 }
}

function snapGroundPosition(position: PwmVec3): PwmVec3 {
  return {
    x: Math.round(position.x / 500) * 500,
    y: Math.round(position.y / 500) * 500,
    z: 0
  }
}

function handleAssetDragStart(event: DragEvent, asset: LibraryAsset): void {
  draggedAssetKey.value = asset.key
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'copy'
    event.dataTransfer.setData('application/x-pwm-asset', asset.key)
    event.dataTransfer.setData('text/plain', asset.title)
  }
}

function handleStageDrop(event: DragEvent): void {
  const key =
    event.dataTransfer?.getData('application/x-pwm-asset') || draggedAssetKey.value
  const asset = templates.value.find((item) => item.key === key)
  draggedAssetKey.value = ''
  if (!asset) return
  const target = event.target as HTMLElement | null
  const position = target?.closest('.plan-pane')
    ? planRef.value?.projectClientToWorld(event.clientX, event.clientY)
    : previewRef.value?.projectScreenToFloor(event.clientX, event.clientY)
  addAsset(asset, position || undefined)
}

function openAssetDock(): void {
  libraryTab.value = 'assets'
  leftDockOpen.value = true
  if (compactLayout.value) inspectorOpen.value = false
}

function toggleRouteDrawing(): void {
  if (drawingRoute.value) {
    if ((draftRoute.value?.path_mm.length || 0) >= 2) {
      finishRouteDrawing()
    } else {
      cancelRouteDrawing()
    }
    return
  }
  startRouteDrawing()
}

function startRouteDrawing(backup?: SceneRoute): void {
  if (!backup && !sceneDoc.value.instances.length) return
  selectedId.value = ''
  selectedRouteId.value = ''
  diagnosticsOpen.value = false
  const kind = backup?.kind || routeDrawKind.value
  routeDrawKind.value = kind
  const defaults = routeOption(kind)
  const base = backup || {
    id: uniqueRouteId(kind),
    name: `${routeKindLabel(kind)} ${sceneDoc.value.routes.length + 1}`,
    kind,
    layer_key: defaults.layer,
    width_mm: defaults.width,
    path_mm: [],
    direction: 'forward' as const,
    speed_mps: defaults.speed,
    color: defaults.color,
    closed: false
  }
  routeEditBackup.value = backup ? JSON.parse(JSON.stringify(backup)) : null
  draftRoute.value = {
    ...JSON.parse(JSON.stringify(base)),
    path_mm: []
  } as SceneRoute
  drawingRoute.value = true
  if (compactLayout.value) {
    leftDockOpen.value = false
    inspectorOpen.value = false
  }
}

function appendRoutePoint(position: PwmVec3): void {
  if (!drawingRoute.value || !draftRoute.value) return
  const point = snapEnabled.value
    ? {
        x: Math.round(position.x / 500) * 500,
        y: Math.round(position.y / 500) * 500,
        z: 0
      }
    : { x: Math.round(position.x), y: Math.round(position.y), z: 0 }
  draftRoute.value = {
    ...draftRoute.value,
    path_mm: [...draftRoute.value.path_mm, point]
  }
}

function undoDraftRoutePoint(): void {
  if (!draftRoute.value?.path_mm.length) return
  draftRoute.value = {
    ...draftRoute.value,
    path_mm: draftRoute.value.path_mm.slice(0, -1)
  }
}

function updateDraftRouteKind(kind: SceneRouteKind): void {
  if (!draftRoute.value) return
  const defaults = routeOption(kind)
  draftRoute.value = {
    ...draftRoute.value,
    kind,
    layer_key: defaults.layer,
    width_mm: defaults.width,
    speed_mps: defaults.speed,
    color: defaults.color
  }
}

function finishRouteDrawing(): void {
  if (!draftRoute.value || draftRoute.value.path_mm.length < 2) return
  const route = JSON.parse(JSON.stringify(draftRoute.value)) as SceneRoute
  const existingIndex = sceneDoc.value.routes.findIndex(
    (item) => item.id === route.id
  )
  if (existingIndex >= 0) {
    sceneDoc.value.routes.splice(existingIndex, 1, route)
  } else {
    sceneDoc.value.routes.push(route)
  }
  draftRoute.value = null
  routeEditBackup.value = null
  drawingRoute.value = false
  selectedRouteId.value = route.id
  if (compactLayout.value) inspectorOpen.value = true
  scheduleCompile()
}

function cancelRouteDrawing(restore = true): void {
  const backup = routeEditBackup.value
  draftRoute.value = null
  routeEditBackup.value = null
  drawingRoute.value = false
  if (!restore || !backup) return
  const exists = sceneDoc.value.routes.some((item) => item.id === backup.id)
  if (!exists) {
    sceneDoc.value.routes.push(backup)
  }
  selectedRouteId.value = backup.id
  scheduleCompile()
}

function selectRoute(routeId: string): void {
  selectedId.value = ''
  selectedRouteId.value = routeId
  if (compactLayout.value) inspectorOpen.value = true
}

function clearSelection(): void {
  selectedId.value = ''
  selectedRouteId.value = ''
}

function handleSelectedRouteKindChange(kind: SceneRouteKind): void {
  if (!selectedRoute.value) return
  const defaults = routeOption(kind)
  selectedRoute.value.layer_key = defaults.layer
  selectedRoute.value.width_mm = defaults.width
  selectedRoute.value.speed_mps = defaults.speed
  selectedRoute.value.color = defaults.color
  scheduleCompile()
}

function addSelectedRoutePoint(): void {
  if (!selectedRoute.value) return
  const points = selectedRoute.value.path_mm
  const last = points[points.length - 1] || { x: 0, y: 0, z: 0 }
  points.push({
    x: Math.round((last.x + 2000) / 500) * 500,
    y: last.y,
    z: 0
  })
  scheduleCompile()
}

function removeSelectedRoutePoint(index: number): void {
  if (!selectedRoute.value || selectedRoute.value.path_mm.length <= 2) return
  selectedRoute.value.path_mm.splice(index, 1)
  scheduleCompile()
}

function reverseSelectedRoute(): void {
  if (!selectedRoute.value) return
  selectedRoute.value.path_mm.reverse()
  scheduleCompile()
}

function toggleSelectedRouteClosed(): void {
  if (!selectedRoute.value) return
  selectedRoute.value.closed = !selectedRoute.value.closed
  scheduleCompile()
}

async function removeSelectedRoute(): Promise<void> {
  if (!selectedRoute.value) return
  const route = selectedRoute.value
  try {
    await ElMessageBox.confirm(
      `确定删除路线“${route.name || route.id}”吗？`,
      '删除路线',
      {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
  } catch {
    return
  }
  sceneDoc.value.routes = sceneDoc.value.routes.filter(
    (item) => item.id !== route.id
  )
  selectedRouteId.value = ''
  scheduleCompile()
}

function redrawSelectedRoute(): void {
  if (!selectedRoute.value) return
  const backup = JSON.parse(JSON.stringify(selectedRoute.value)) as SceneRoute
  sceneDoc.value.routes = sceneDoc.value.routes.filter(
    (item) => item.id !== backup.id
  )
  selectedRouteId.value = ''
  scheduleCompile()
  startRouteDrawing(backup)
}

function routeKindLabel(kind: SceneRouteKind): string {
  return routeOption(kind).label
}

function uniqueRouteId(kind: SceneRouteKind): string {
  const existing = new Set(sceneDoc.value.routes.map((item) => item.id))
  const base = `${kind}_route`
  if (!existing.has(base)) return base
  let suffix = 2
  while (existing.has(`${base}_${suffix}`)) suffix += 1
  return `${base}_${suffix}`
}

function applyAutoLayout(strategy: string): void {
  const instances = sceneDoc.value.instances
  if (!instances.length) return
  const footprints = instances.map((instance) => instanceFootprint(instance))
  const maxLength = Math.max(...footprints.map((item) => item.length), 1000)
  const maxWidth = Math.max(...footprints.map((item) => item.width), 1000)
  const spacing = 4000
  const stepX = maxLength + spacing
  const stepY = maxWidth + spacing
  const total = instances.length
  if (strategy === 'line') {
    instances.forEach((instance, index) => {
      instance.position_mm = snapGroundPosition({
        x: index * stepX,
        y: 0,
        z: 0
      })
    })
  } else if (strategy === 'grid') {
    const columns = Math.max(1, Math.ceil(Math.sqrt(total)))
    instances.forEach((instance, index) => {
      instance.position_mm = snapGroundPosition({
        x: (index % columns) * stepX,
        y: Math.floor(index / columns) * stepY,
        z: 0
      })
    })
  } else if (strategy === 'u_shape') {
    const columns = Math.max(1, Math.ceil(total / 2))
    instances.forEach((instance, index) => {
      if (index < columns) {
        instance.position_mm = snapGroundPosition({ x: index * stepX, y: 0, z: 0 })
      } else {
        const column = Math.max(columns - 1 - (index - columns), 0)
        instance.position_mm = snapGroundPosition({
          x: column * stepX,
          y: stepY,
          z: 0
        })
      }
    })
  } else {
    const radius =
      (Math.max(stepX, stepY) * Math.max(total, 2)) / (2 * Math.PI)
    instances.forEach((instance, index) => {
      const angle = (2 * Math.PI * index) / Math.max(total, 1)
      instance.position_mm = snapGroundPosition({
        x: radius + radius * Math.cos(angle),
        y: radius + radius * Math.sin(angle),
        z: 0
      })
    })
  }
  scheduleCompile()
  ElMessage.success('已应用自动布局，可继续拖动微调')
}

function instanceFootprint(instance: SceneInstance): {
  length: number
  width: number
} {
  const node = compileResult.value?.layout?.nodes.find(
    (item) => item.id === instance.id
  )
  let maxX = 0
  let maxY = 0
  const visit = (primitive: PwmPrimitive) => {
    if (primitive.children?.length) {
      primitive.children.forEach(visit)
      return
    }
    if (primitive.size_mm) {
      maxX = Math.max(maxX, primitive.size_mm.x)
      maxY = Math.max(maxY, primitive.size_mm.y)
    }
    if (primitive.radius_mm) {
      maxX = Math.max(maxX, primitive.radius_mm * 2)
      maxY = Math.max(maxY, primitive.radius_mm * 2)
    }
    if (primitive.profile_mm?.length) {
      const xs = primitive.profile_mm.map((point) => point.x)
      const ys = primitive.profile_mm.map((point) => point.y)
      maxX = Math.max(maxX, Math.max(...xs) - Math.min(...xs))
      maxY = Math.max(maxY, Math.max(...ys) - Math.min(...ys))
    }
  }
  node?.manifest.primitives.forEach(visit)
  return {
    length: Math.max(maxX, 500),
    width: Math.max(maxY, 500)
  }
}

function ensureEmbeddedAsset(definition: Record<string, unknown>): void {
  const id = String(definition.id || '')
  const version = String(definition.version || '1.0.0')
  const exists = sceneDoc.value.asset_definitions.some(
    (item) => String(item.id || '') === id && String(item.version || '') === version
  )
  if (!exists) {
    sceneDoc.value.asset_definitions.push(JSON.parse(JSON.stringify(definition)))
  }
}

async function compileScene(): Promise<void> {
  window.clearTimeout(compileTimer)
  if (!sceneDoc.value.instances.length) {
    compileResult.value = null
    diagnostics.value = []
    diagnosticsOpen.value = false
    return
  }
  compiling.value = true
  try {
    const response = await pwmApi.compile(JSON.stringify(sceneDoc.value, null, 2))
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '场景编译失败')
    }
    compileResult.value = response.data
    diagnostics.value = response.data.diagnostics || []
    diagnosticsOpen.value = !response.data.valid
    syncCurrentDocument(response.data)
  } catch (error) {
    const message = error instanceof Error ? error.message : '场景编译失败'
    compileResult.value = null
    store.commit('setPwmCurrentDocument', null)
    diagnostics.value = [
      {
        severity: 'error',
        code: 'PWM_SCENE_COMPILE_FAILED',
        path: '/',
        message
      }
    ]
    diagnosticsOpen.value = true
  } finally {
    compiling.value = false
  }
}

function syncCurrentDocument(result?: PwmCompileResult | null): void {
  const canonical = result?.canonical
  if (!result?.valid || !canonical || canonical.document_type !== 'scene_layout') {
    store.commit('setPwmCurrentDocument', null)
    return
  }
  store.commit('setPwmCurrentDocument', {
    documentType: 'scene_layout',
    document: JSON.parse(JSON.stringify(canonical)) as Record<string, unknown>,
    displayName: String(canonical.display_name || '')
  })
}

function scheduleCompile(): void {
  window.clearTimeout(compileTimer)
  compileTimer = window.setTimeout(() => {
    void compileScene()
  }, 350)
}

function selectInstance(instanceId: string): void {
  selectedRouteId.value = ''
  selectedId.value = instanceId
  if (instanceId && compactLayout.value) {
    inspectorOpen.value = true
  }
}

function handleSelectInstance(instanceId: string): void {
  selectInstance(instanceId)
}

function handleTransform(payload: {
  instanceId: string
  positionMM: PwmVec3
  rotationEulerDeg: PwmVec3
  scale: PwmVec3
}): void {
  const instance = sceneDoc.value.instances.find(
    (item) => item.id === payload.instanceId
  )
  if (!instance) return
  instance.position_mm = { ...payload.positionMM }
  instance.rotation_euler_deg = { ...payload.rotationEulerDeg }
  instance.scale = { ...payload.scale }
  selectedRouteId.value = ''
  selectedId.value = payload.instanceId
  scheduleCompile()
}

function handlePlanMoveInstance(payload: { id: string; x: number; y: number }): void {
  const instance = sceneDoc.value.instances.find((item) => item.id === payload.id)
  if (!instance) return
  instance.position_mm = { x: payload.x, y: payload.y, z: 0 }
  selectedRouteId.value = ''
  selectedId.value = payload.id
  scheduleCompile()
}

function handlePlanMoveRoutePoint(payload: {
  routeId: string
  index: number
  x: number
  y: number
}): void {
  const route = sceneDoc.value.routes.find((item) => item.id === payload.routeId)
  const point = route?.path_mm[payload.index]
  if (!route || !point) return
  point.x = payload.x
  point.y = payload.y
  point.z = 0
  selectedId.value = ''
  selectedRouteId.value = route.id
  scheduleCompile()
}

function handlePlanMoveDraftRoutePoint(payload: {
  index: number
  x: number
  y: number
}): void {
  if (!draftRoute.value) return
  draftRoute.value = {
    ...draftRoute.value,
    path_mm: draftRoute.value.path_mm.map((point, index) =>
      index === payload.index
        ? { x: payload.x, y: payload.y, z: 0 }
        : point
    )
  }
}

function rotateSelected(delta: number): void {
  if (!selectedInstance.value) return
  selectedInstance.value.rotation_euler_deg.z += delta
  if (selectedInstance.value.rotation_euler_deg.z > 180) {
    selectedInstance.value.rotation_euler_deg.z -= 360
  }
  if (selectedInstance.value.rotation_euler_deg.z < -180) {
    selectedInstance.value.rotation_euler_deg.z += 360
  }
  scheduleCompile()
}

function resetSelectedTransform(): void {
  if (!selectedInstance.value) return
  selectedInstance.value.position_mm = { x: 0, y: 0, z: 0 }
  selectedInstance.value.rotation_euler_deg = { x: 0, y: 0, z: 0 }
  selectedInstance.value.scale = { x: 1, y: 1, z: 1 }
  scheduleCompile()
}

function duplicateSelected(): void {
  if (!selectedInstance.value) return
  const copy = JSON.parse(JSON.stringify(selectedInstance.value)) as SceneInstance
  copy.id = uniqueInstanceId(`${copy.id}_copy`)
  copy.position_mm.x += 5000
  sceneDoc.value.instances.push(copy)
  selectedId.value = copy.id
  scheduleCompile()
}

async function removeSelected(): Promise<void> {
  if (!selectedInstance.value) return
  try {
    await ElMessageBox.confirm(
      `确定从场景移除“${selectedInstance.value.id}”吗？`,
      '移除实例',
      {
        confirmButtonText: '移除',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
  } catch {
    return
  }
  const id = selectedInstance.value.id
  sceneDoc.value.instances = sceneDoc.value.instances.filter(
    (item) => item.id !== id
  )
  selectedId.value = ''
  scheduleCompile()
}

async function saveScene(): Promise<void> {
  if (!compileResult.value?.valid || !compileResult.value.canonical) {
    ElMessage.warning('请先修正场景诊断，再保存')
    return
  }
  saving.value = true
  try {
    const response = await pwmApi.saveDocument(compileResult.value.canonical)
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '场景保存失败')
    }
    if (!response.data.valid || !response.data.document) {
      diagnostics.value = response.data.diagnostics || []
      ElMessage.error('后端拒绝了场景草稿')
      return
    }
    selectedSceneDraftId.value = response.data.document.id
    ElMessage.success('工厂场景已保存为 scene_layout 严格 JSON')
    await refreshDrafts()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '场景保存失败')
  } finally {
    saving.value = false
  }
}

async function loadSavedScene(draft: PwmDraft): Promise<void> {
  const canonical = draft.canonical as unknown as SceneDocument
  if (!canonical || canonical.document_type !== 'scene_layout') return
  sceneDoc.value = normalizeSceneDocument(canonical)
  selectedId.value = ''
  selectedRouteId.value = ''
  cancelRouteDrawing(false)
  selectedSceneDraftId.value = draft.id
  await compileScene()
}

function focusSelection(): void {
  if (viewMode.value !== '3d') {
    planRef.value?.focusSelection()
  }
  if (viewMode.value !== '2d') {
    previewRef.value?.focusSelected()
  }
}

function resetView(): void {
  if (viewMode.value !== '3d') {
    planRef.value?.fitView()
  }
  if (viewMode.value !== '2d') {
    previewRef.value?.resetView()
  }
}

function handleViewportResize(): void {
  const compact = window.innerWidth <= 1280
  if (compact === compactLayout.value) return
  compactLayout.value = compact
  if (compact) {
    leftDockOpen.value = false
    inspectorOpen.value = false
  } else {
    leftDockOpen.value = true
    inspectorOpen.value = true
  }
}

function handleKeydown(event: KeyboardEvent): void {
  if (isEditableTarget(event.target)) return
  const key = event.key.toLowerCase()
  if (drawingRoute.value) {
    if (key === 'l' || key === 'enter') {
      event.preventDefault()
      toggleRouteDrawing()
    } else if (key === 'escape') {
      cancelRouteDrawing()
    } else if (key === 'g') {
      snapEnabled.value = !snapEnabled.value
    } else if (key === 'backspace' || (event.ctrlKey && key === 'z')) {
      event.preventDefault()
      undoDraftRoutePoint()
    }
    return
  }
  if (event.ctrlKey || event.metaKey) {
    if (key === 'd' && selectedId.value) {
      event.preventDefault()
      duplicateSelected()
    }
    return
  }
  if (key === 'w') {
    transformMode.value = 'translate'
  } else if (key === 'e') {
    transformMode.value = 'rotate'
  } else if (key === 'r') {
    transformMode.value = 'scale'
  } else if (key === 'g') {
    snapEnabled.value = !snapEnabled.value
  } else if (key === 'l') {
    startRouteDrawing()
  } else if (key === 'f') {
    focusSelection()
  } else if (key === 'delete' || key === 'backspace') {
    if (selectedRouteId.value) {
      event.preventDefault()
      void removeSelectedRoute()
    } else if (selectedId.value) {
      event.preventDefault()
      void removeSelected()
    }
  } else if (key === 'escape') {
    if (diagnosticsOpen.value) {
      diagnosticsOpen.value = false
    } else if (selectedId.value) {
      selectedId.value = ''
    } else if (selectedRouteId.value) {
      selectedRouteId.value = ''
    } else if (compactLayout.value && inspectorOpen.value) {
      inspectorOpen.value = false
    }
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  if (!element) return false
  const tag = element.tagName.toLowerCase()
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    element.isContentEditable
  )
}

function uniqueInstanceId(base: string): string {
  const existing = new Set(sceneDoc.value.instances.map((item) => item.id))
  if (!existing.has(base)) return base
  let suffix = 2
  while (existing.has(`${base}_${suffix}`)) {
    suffix += 1
  }
  return `${base}_${suffix}`
}

function sanitizeId(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9_]+/g, '_') || 'asset'
}

function layerForDomain(domain: string): string {
  if (domain === 'logistics') return 'logistics'
  if (domain === 'utilities') return 'utilities'
  return 'production'
}

function layerLabel(layer: string): string {
  if (layer === 'logistics') return '物流仓储'
  if (layer === 'utilities') return '动力公用'
  return '生产设备'
}

function instanceTitle(instance: SceneInstance): string {
  const asset = templates.value.find(
    (item) =>
      item.asset_ref === instance.asset_ref &&
      item.asset_version === instance.asset_version
  )
  return asset?.title || assetCategory(instance.asset_ref)
}

function assetCategory(assetRef: string): string {
  const asset = templates.value.find((item) => item.asset_ref === assetRef)
  if (asset) return asset.category
  const value = assetRef.split(':').pop() || 'asset'
  return value.split('.')[0] || 'asset'
}

function assetSourceLabel(source: AssetSource): string {
  if (source === 'builtin') return '内置'
  if (source === 'embedded') return '内嵌'
  return '自定义'
}

function assetFromCanonical(
  canonical: Record<string, unknown> | undefined,
  descriptionPrefix: string,
  source: AssetSource
): LibraryAsset | null {
  if (!canonical || canonical.document_type !== 'asset_model') return null
  const assetRef = String(canonical.id || '')
  if (!assetRef) return null
  const version = String(canonical.version || '1.0.0')
  const physicalWorld = (canonical.physical_world || {}) as Record<string, unknown>
  const form = (physicalWorld.form || {}) as Record<string, unknown>
  const dimensions = (form.dimensions || {}) as Record<string, unknown>
  const geometry = (canonical.geometry || {}) as Record<string, unknown>
  const primitives = Array.isArray(geometry.primitives)
    ? geometry.primitives.length
    : 0
  const length = Number(dimensions.length_mm || 0)
  const width = Number(dimensions.width_mm || 0)
  const height = Number(dimensions.height_mm || 0)
  const dimensionText =
    length > 0 && width > 0 && height > 0
      ? ` · ${Math.round(length)}×${Math.round(width)}×${Math.round(height)} mm`
      : ''
  const category = String(physicalWorld.category || 'custom_equipment')
  return {
    key: `custom:${assetRef}@${version}`,
    title: String(canonical.display_name || assetRef),
    category,
    domain: String(physicalWorld.domain || 'manufacturing'),
    description: `${descriptionPrefix} · ${primitives} 个图元${dimensionText}`,
    asset_ref: assetRef,
    asset_version: version,
    source,
    definition: canonical
  }
}

function assetSymbol(category: string): string {
  const symbols: Record<string, string> = {
    cnc_machine: 'CN',
    elevator: 'EL',
    automatic_door: 'DR',
    conveyor: 'CV',
    storage_rack: 'RK',
    chiller: 'CH'
  }
  if (symbols[category]) return symbols[category]
  const initials = category
    .split('_')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return initials || '3D'
}
</script>

<style scoped>
.scene-workbench {
  min-width: 0;
  color: #1f2937;
  text-align: left;
}

.page-alert {
  margin-bottom: 12px;
}

.scene-open-select {
  width: 210px;
}

.editor-shell {
  position: relative;
  display: grid;
  height: calc(100vh - 180px);
  min-height: 600px;
  max-height: 980px;
  grid-template-columns: 252px minmax(0, 1fr) 304px;
  overflow: hidden;
  border: 1px solid #d8e2ea;
  border-radius: 8px;
  background: #f4f7fa;
  transition: grid-template-columns 0.18s ease;
}

.editor-shell.left-collapsed {
  grid-template-columns: 0 minmax(0, 1fr) 304px;
}

.editor-shell.inspector-collapsed {
  grid-template-columns: 252px minmax(0, 1fr) 0;
}

.editor-shell.left-collapsed.inspector-collapsed {
  grid-template-columns: 0 minmax(0, 1fr) 0;
}

.left-dock,
.scene-inspector {
  z-index: 2;
  display: flex;
  min-width: 0;
  flex-direction: column;
  overflow: hidden;
  background: #fff;
  transition:
    opacity 0.15s ease,
    transform 0.18s ease;
}

.left-dock {
  border-right: 1px solid #dfe7ee;
}

.scene-inspector {
  border-left: 1px solid #dfe7ee;
}

.left-collapsed .left-dock,
.inspector-collapsed .scene-inspector {
  opacity: 0;
  pointer-events: none;
}

.dock-header,
.drawer-header {
  display: flex;
  min-height: 52px;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 14px;
  border-bottom: 1px solid #e6edf3;
}

.dock-heading {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.drawer-header > div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.dock-heading strong,
.drawer-header strong {
  color: #172033;
  font-size: 13px;
  font-weight: 650;
}

.dock-heading small,
.drawer-header small {
  overflow: hidden;
  color: #7b8a9b;
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dock-close {
  display: grid;
  width: 28px;
  height: 28px;
  flex: none;
  place-items: center;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: #64748b;
  cursor: pointer;
}

.dock-close:hover {
  background: #eef3f7;
  color: #172033;
}

.dock-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 7px 8px;
  border-bottom: 1px solid #e9eff4;
  background: #f8fafc;
}

.dock-tabs button,
.kind-filter button {
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: #64748b;
  font-size: 11px;
  cursor: pointer;
}

.dock-tabs button {
  display: flex;
  height: 29px;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.dock-tabs button span,
.kind-filter button span {
  min-width: 17px;
  padding: 1px 5px;
  border-radius: 9px;
  background: #e8eef3;
  color: #64748b;
  font-size: 9px;
  text-align: center;
}

.dock-tabs button.active,
.kind-filter button.active {
  background: #e5f4ef;
  color: #0f766e;
  font-weight: 600;
}

.dock-tabs button.active span,
.kind-filter button.active span {
  background: #cce9df;
  color: #0f766e;
}

.asset-filters {
  display: grid;
  gap: 7px;
  padding: 9px 10px 7px;
  border-bottom: 1px solid #edf2f6;
}

.kind-filter {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 3px;
}

.kind-filter button {
  display: flex;
  height: 25px;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 10px;
}

.asset-list,
.object-list {
  min-height: 0;
  flex: 1;
  overflow: auto;
  padding: 8px;
}

.asset-item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 9px;
  margin-bottom: 5px;
  padding: 8px;
  border: 1px solid #e4ebf1;
  border-radius: 6px;
  background: #fff;
  color: inherit;
  text-align: left;
  cursor: grab;
  transition:
    border-color 0.12s ease,
    background 0.12s ease;
}

.asset-item:hover {
  border-color: #9fd3c4;
  background: #f5fbf9;
}

.asset-item:active {
  cursor: grabbing;
}

.asset-symbol {
  display: grid;
  width: 32px;
  height: 32px;
  flex: none;
  place-items: center;
  border-radius: 6px;
  background: #e7f5f1;
  color: #0f766e;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.03em;
}

.asset-copy,
.object-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}

.asset-copy strong,
.object-copy strong {
  overflow: hidden;
  color: #1f2937;
  font-size: 11px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.asset-copy small,
.object-copy small {
  display: -webkit-box;
  overflow: hidden;
  color: #7b8a9b;
  font-size: 9px;
  line-height: 1.4;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.asset-kind {
  flex: none;
  padding: 2px 5px;
  border-radius: 4px;
  background: #eef3f7;
  color: #64748b;
  font-size: 9px;
}

.asset-kind.custom {
  background: #e6f4ef;
  color: #0f766e;
}

.asset-kind.embedded {
  background: #fff2df;
  color: #b45309;
}

.asset-add {
  flex: none;
  color: #91a1b2;
  font-size: 13px;
}

.asset-item:hover .asset-add {
  color: #0f766e;
}

.outliner-toolbar {
  display: flex;
  height: 34px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 10px;
  border-bottom: 1px solid #edf2f6;
  color: #7b8a9b;
  font-size: 10px;
}

.outliner-toolbar button,
.section-heading button,
.quick-actions button {
  border: 0;
  background: transparent;
  color: #0f766e;
  font-size: 10px;
  cursor: pointer;
}

.object-item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  margin-bottom: 3px;
  padding: 8px 7px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.object-item:hover {
  background: #f3f7fa;
}

.object-item.active {
  background: #e8f5f0;
  box-shadow: inset 2px 0 0 #0f766e;
}

.object-index {
  display: grid;
  width: 22px;
  height: 22px;
  flex: none;
  place-items: center;
  border-radius: 5px;
  background: #edf2f6;
  color: #64748b;
  font-size: 9px;
  font-variant-numeric: tabular-nums;
}

.object-item.active .object-index {
  background: #cfe9df;
  color: #0f766e;
}

.object-copy small {
  display: block;
  white-space: nowrap;
}

.layer-dot {
  width: 8px;
  height: 8px;
  flex: none;
  border-radius: 50%;
  background: #0f766e;
}

.layer-dot.logistics {
  background: #2563eb;
}

.layer-dot.utilities {
  background: #d97706;
}

.outliner-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 12px 5px 5px;
  padding-top: 10px;
  border-top: 1px solid #e8eef3;
  color: #7b8a9b;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.outliner-section-title small {
  padding: 1px 5px;
  border-radius: 8px;
  background: #edf2f6;
  font-size: 9px;
}

.route-object {
  align-items: center;
}

.route-swatch {
  width: 9px;
  height: 30px;
  flex: none;
  border-radius: 4px;
  box-shadow: inset 0 0 0 1px rgba(15, 23, 42, 0.12);
}

.route-direction {
  flex: none;
  color: #7b8a9b;
  font-size: 9px;
}

.viewport-column {
  display: flex;
  min-width: 0;
  min-height: 0;
  flex-direction: column;
  background: #eef2f6;
}

.viewport-toolbar {
  display: flex;
  height: 48px;
  flex: none;
  align-items: center;
  gap: 8px;
  padding: 0 10px;
  border-bottom: 1px solid #dce5ec;
  background: #fff;
}

.scene-title-area {
  display: flex;
  min-width: 0;
  max-width: 220px;
  align-items: center;
  gap: 8px;
  margin-right: 4px;
}

.scene-mark {
  display: grid;
  width: 28px;
  height: 28px;
  flex: none;
  place-items: center;
  border-radius: 6px;
  background: #172033;
  color: #fff;
  font-size: 14px;
}

.scene-title-copy {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 1px;
}

.scene-title-copy strong,
.scene-title-copy small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scene-title-copy strong {
  color: #172033;
  font-size: 12px;
  font-weight: 650;
}

.scene-title-copy small {
  color: #7b8a9b;
  font-size: 9px;
}

.tool-group {
  display: flex;
  flex: none;
  align-items: center;
  gap: 2px;
}

.view-mode-switch {
  display: flex;
  flex: none;
  overflow: hidden;
  border: 1px solid #d7e2ea;
  border-radius: 6px;
  background: #f5f8fa;
}

.view-mode-switch button {
  min-width: 34px;
  height: 28px;
  padding: 0 7px;
  border: 0;
  border-right: 1px solid #dfe7ee;
  background: transparent;
  color: #64748b;
  font-size: 10px;
  font-weight: 600;
  cursor: pointer;
}

.view-mode-switch button:last-child {
  border-right: 0;
}

.view-mode-switch button:hover {
  color: #0f766e;
}

.view-mode-switch button.active {
  background: #0f766e;
  color: #fff;
}

.tool-button {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: #526174;
  cursor: pointer;
}

.tool-button:hover:not(:disabled) {
  background: #edf3f7;
  color: #172033;
}

.tool-button.active {
  background: #e3f3ee;
  color: #0f766e;
}

.tool-button:disabled {
  opacity: 0.35;
  cursor: default;
}

.tool-trigger {
  display: inline-flex;
}

.route-tool.active {
  background: #0f766e;
  color: #fff;
}

.toolbar-separator {
  width: 1px;
  height: 20px;
  flex: none;
  background: #e0e8ee;
}

.toolbar-spacer {
  flex: 1;
}

.viewport-wrap {
  position: relative;
  display: grid;
  min-height: 0;
  flex: 1;
  grid-template-columns: minmax(0, 1fr);
  overflow: hidden;
}

.viewport-wrap.view-split {
  grid-template-columns: minmax(0, 1.15fr) minmax(300px, 0.85fr);
}

.viewport-wrap.view-2d .three-pane,
.viewport-wrap.view-3d .plan-pane {
  display: none;
}

.viewport-pane {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.viewport-wrap.view-split .plan-pane {
  border-right: 1px solid #d5e0e9;
}

.viewport-wrap :deep(.pwm-preview) {
  min-height: 0;
  border-radius: 0;
}

.viewport-empty {
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  align-items: center;
  flex-direction: column;
  gap: 7px;
  transform: translate(-50%, -50%);
  color: #64748b;
  text-align: center;
  pointer-events: none;
}

.viewport-empty-icon {
  display: grid;
  width: 54px;
  height: 54px;
  place-items: center;
  border: 1px solid #cfdbe5;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.86);
  color: #526174;
  font-size: 25px;
}

.viewport-empty strong {
  color: #334155;
  font-size: 14px;
}

.viewport-empty span:not(.viewport-empty-icon) {
  font-size: 11px;
}

.viewport-empty :deep(.el-button) {
  margin-top: 4px;
  pointer-events: auto;
}

.route-draw-bar {
  position: absolute;
  z-index: 8;
  top: 12px;
  left: 50%;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  border: 1px solid #cbd9e4;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.97);
  box-shadow: 0 8px 24px rgba(28, 43, 58, 0.16);
  transform: translateX(-50%);
}

.route-kind-select {
  width: 142px;
}

.route-point-count {
  color: #526174;
  font-size: 10px;
  white-space: nowrap;
}

.route-draw-bar button {
  height: 27px;
  padding: 0 8px;
  border: 1px solid #d7e2ea;
  border-radius: 5px;
  background: #fff;
  color: #526174;
  font-size: 10px;
  white-space: nowrap;
  cursor: pointer;
}

.route-draw-bar button:hover:not(:disabled) {
  border-color: #9fd3c4;
  color: #0f766e;
}

.route-draw-bar button.route-finish {
  border-color: #0f766e;
  background: #0f766e;
  color: #fff;
}

.route-draw-bar button:disabled {
  opacity: 0.4;
  cursor: default;
}

.diagnostics-drawer {
  position: absolute;
  z-index: 6;
  right: 12px;
  bottom: 12px;
  left: 12px;
  max-height: 235px;
  overflow: hidden;
  border: 1px solid #d5e0e9;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.98);
  box-shadow: 0 12px 32px rgba(28, 43, 58, 0.16);
}

.diagnostic-list {
  max-height: 180px;
  overflow: auto;
  padding: 4px 12px 10px;
}

.diagnostic-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 0;
  border-top: 1px solid #edf2f6;
}

.diagnostic-copy {
  min-width: 0;
  flex: 1;
}

.diagnostic-copy div {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.diagnostic-copy code {
  color: #172033;
  font-size: 11px;
  font-weight: 600;
}

.diagnostic-copy span {
  color: #7b8a9b;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 10px;
}

.diagnostic-copy p {
  margin: 3px 0 0;
  color: #526174;
  font-size: 11px;
  line-height: 1.5;
}

.diagnostic-success {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 10px 12px 12px;
  padding: 11px 12px;
  border-radius: 6px;
  background: #eef9f4;
  color: #166534;
}

.diagnostic-success .el-icon {
  font-size: 20px;
}

.diagnostic-success div {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.diagnostic-success strong {
  font-size: 11px;
}

.diagnostic-success span,
.diagnostic-empty {
  color: #64748b;
  font-size: 10px;
}

.diagnostic-empty {
  padding: 16px;
}

.diagnostics-drawer-enter-active,
.diagnostics-drawer-leave-active {
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
}

.diagnostics-drawer-enter-from,
.diagnostics-drawer-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

.status-bar {
  display: flex;
  height: 32px;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 0 11px;
  border-top: 1px solid #dce5ec;
  background: #fff;
  color: #64748b;
  font-size: 10px;
}

.status-left,
.status-right {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 9px;
  white-space: nowrap;
}

.status-left strong {
  color: #334155;
  font-size: 10px;
}

.compile-dot {
  width: 7px;
  height: 7px;
  flex: none;
  border-radius: 50%;
  background: #94a3b8;
}

.compile-dot.success {
  background: #16a34a;
}

.compile-dot.danger {
  background: #dc2626;
}

.compile-dot.working {
  background: #d97706;
  animation: status-pulse 1s infinite ease-in-out;
}

.status-divider {
  width: 1px;
  height: 13px;
  background: #dfe7ee;
}

.selected-status {
  overflow: hidden;
  max-width: 180px;
  text-overflow: ellipsis;
}

.diagnostic-toggle {
  display: flex;
  height: 24px;
  align-items: center;
  gap: 5px;
  padding: 0 7px;
  border: 0;
  border-radius: 5px;
  background: #eef7f3;
  color: #0f766e;
  font-size: 10px;
  cursor: pointer;
}

.diagnostic-toggle.danger {
  background: #fef2f2;
  color: #b91c1c;
}

.inspector-scroll {
  min-height: 0;
  flex: 1;
  overflow: auto;
  padding: 4px 14px 18px;
}

.inspector-section {
  padding: 14px 0 16px;
  border-bottom: 1px solid #edf2f6;
}

.inspector-section:last-child {
  border-bottom: 0;
}

.inspector-section h3 {
  margin: 0 0 11px;
  color: #334155;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.asset-summary {
  display: flex;
  align-items: center;
  gap: 9px;
}

.asset-summary > span:last-child {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.asset-summary strong,
.asset-summary small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.asset-summary strong {
  color: #1f2937;
  font-size: 12px;
}

.asset-summary small {
  color: #7b8a9b;
  font-size: 9px;
}

.field-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 11px 0 5px;
  color: #526174;
  font-size: 10px;
  font-weight: 600;
}

.field-label small {
  color: #94a3b8;
  font-size: 9px;
  font-weight: 400;
}

.vector-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
}

.vector-field {
  display: flex;
  min-width: 0;
  align-items: center;
  overflow: hidden;
  border: 1px solid #d9e3eb;
  border-radius: 5px;
  background: #fff;
}

.axis {
  display: grid;
  width: 20px;
  height: 28px;
  flex: none;
  place-items: center;
  background: #f3f6f9;
  font-size: 9px;
  font-weight: 700;
}

.axis-x {
  color: #dc2626;
}

.axis-y {
  color: #16a34a;
}

.axis-z {
  color: #2563eb;
}

.vector-field :deep(.el-input-number) {
  width: calc(100% - 20px);
}

.vector-field :deep(.el-input__wrapper) {
  padding: 0 5px;
  box-shadow: none;
}

.vector-field :deep(.el-input__inner) {
  font-size: 10px;
  text-align: left;
}

.quick-actions {
  display: flex;
  gap: 6px;
  margin-top: 6px;
}

.quick-actions button {
  flex: 1;
  height: 25px;
  border: 1px solid #dbe5ed;
  border-radius: 4px;
  background: #f8fafc;
}

.quick-actions button:hover {
  border-color: #9fd3c4;
  background: #f1faf7;
}

.full-width {
  width: 100%;
}

.inspector-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 16px;
}

.scene-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
}

.scene-stats div {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 9px 10px;
  border: 1px solid #e3eaf0;
  border-radius: 6px;
  background: #f8fafc;
}

.scene-stats span {
  color: #7b8a9b;
  font-size: 9px;
}

.scene-stats strong {
  color: #263445;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.route-param-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
}

.route-param-grid :deep(.el-input-number) {
  width: 100%;
}

.route-color-field {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 5px 7px;
  border: 1px solid #d9e3eb;
  border-radius: 5px;
}

.route-color-field input {
  width: 30px;
  height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
}

.route-color-field code {
  color: #526174;
  font-size: 10px;
}

.waypoint-list {
  display: grid;
  gap: 5px;
}

.waypoint-row {
  display: flex;
  align-items: center;
  gap: 5px;
}

.waypoint-index {
  display: grid;
  width: 21px;
  height: 25px;
  flex: none;
  place-items: center;
  border-radius: 4px;
  background: #edf3f7;
  color: #64748b;
  font-size: 9px;
}

.waypoint-coords {
  display: grid;
  min-width: 0;
  flex: 1;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
}

.waypoint-coords label {
  display: flex;
  min-width: 0;
  align-items: center;
  overflow: hidden;
  border: 1px solid #d9e3eb;
  border-radius: 4px;
}

.waypoint-coords .axis {
  width: 18px;
  height: 25px;
}

.waypoint-coords :deep(.el-input-number) {
  width: calc(100% - 18px);
}

.waypoint-coords :deep(.el-input__wrapper) {
  padding: 0 4px;
  box-shadow: none;
}

.waypoint-remove {
  display: grid;
  width: 24px;
  height: 25px;
  flex: none;
  place-items: center;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: #94a3b8;
  cursor: pointer;
}

.waypoint-remove:hover:not(:disabled) {
  background: #fef2f2;
  color: #dc2626;
}

.waypoint-remove:disabled {
  opacity: 0.35;
  cursor: default;
}

.route-actions {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  margin-top: 10px;
}

.route-actions button {
  height: 27px;
  border: 1px solid #d7e2ea;
  border-radius: 5px;
  background: #fff;
  color: #526174;
  font-size: 9px;
  cursor: pointer;
}

.route-actions button:hover {
  border-color: #9fd3c4;
  color: #0f766e;
}

.route-actions button.danger {
  border-color: #fecaca;
  color: #b91c1c;
}

@keyframes status-pulse {
  0%,
  100% {
    opacity: 0.45;
  }

  50% {
    opacity: 1;
  }
}

@media (max-width: 1280px) {
  .editor-shell,
  .editor-shell.left-collapsed,
  .editor-shell.inspector-collapsed,
  .editor-shell.left-collapsed.inspector-collapsed {
    grid-template-columns: minmax(0, 1fr);
  }

  .left-dock,
  .scene-inspector {
    position: absolute;
    z-index: 20;
    top: 48px;
    bottom: 32px;
    opacity: 1;
    box-shadow: 0 12px 34px rgba(24, 39, 56, 0.18);
    pointer-events: auto;
  }

  .left-dock {
    left: 0;
    width: 264px;
    transform: translateX(0);
  }

  .scene-inspector {
    right: 0;
    width: 304px;
    transform: translateX(0);
  }

  .left-collapsed .left-dock {
    opacity: 1;
    transform: translateX(-105%);
    pointer-events: none;
  }

  .inspector-collapsed .scene-inspector {
    opacity: 1;
    transform: translateX(105%);
    pointer-events: none;
  }
}

@media (max-width: 900px) {
  .editor-shell {
    height: calc(100vh - 170px);
    min-height: 540px;
  }

  .scene-open-select {
    width: 160px;
  }

  .scene-title-area {
    max-width: 160px;
  }

  .status-left span:not(.compile-dot):not(.status-divider) {
    display: none;
  }
}

@media (max-width: 680px) {
  .scene-title-area {
    display: none;
  }

  .scene-open-select {
    width: 140px;
  }

  .left-dock,
  .scene-inspector {
    width: min(320px, 88vw);
  }

  .status-right .selected-status {
    display: none;
  }

  .viewport-wrap.view-split {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
  }

  .viewport-wrap.view-split .plan-pane {
    border-right: 0;
    border-bottom: 1px solid #d5e0e9;
  }
}
</style>
