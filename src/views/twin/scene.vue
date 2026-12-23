<template>
  <div class="scene-workbench">
    <PageHeader
      title="工厂场景建模"
      description="把 PWM 物理世界模型实例化到工厂三维场景，完成布局、位置、朝向、图层和设备绑定"
    >
      <template #actions>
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

    <section class="ai-panel">
      <div class="ai-panel-copy">
        <span class="ai-mark">AI</span>
        <div>
          <strong>自然语言生成工厂布局</strong>
          <small>描述设备种类和数量，自动生成可编辑的 scene_layout 场景初稿</small>
        </div>
      </div>
      <div class="ai-panel-control">
        <el-input
          v-model="aiPrompt"
          placeholder="例如：布置一个机加工车间，包含加工中心、输送线和冷水机组"
          clearable
          @keydown.enter.prevent="generateScene"
        >
          <template #prefix>
            <el-icon><MagicStick /></el-icon>
          </template>
        </el-input>
        <el-button
          type="primary"
          :icon="MagicStick"
          :loading="aiGenerating"
          :disabled="!aiPrompt.trim()"
          @click="generateScene"
        >
          AI 生成布局
        </el-button>
      </div>
      <div class="ai-examples">
        <span>示例：</span>
        <button
          v-for="example in aiExamples"
          :key="example"
          type="button"
          @click="aiPrompt = example"
        >
          {{ example }}
        </button>
      </div>
      <div v-if="aiSummary" class="ai-result">
        <el-tag type="success" size="small" effect="light">已生成</el-tag>
        <span>{{ aiSummary }}</span>
      </div>
    </section>

    <el-alert
      v-if="pageError"
      :title="pageError"
      type="error"
      :closable="false"
      show-icon
      class="page-alert"
    />

    <section class="scene-workspace">
      <aside class="asset-library">
        <header class="panel-header">
          <div>
            <h2>物理模型资产库</h2>
            <p>点击添加到工厂场景</p>
          </div>
          <el-tag size="small" effect="plain">{{ templates.length }}</el-tag>
        </header>

        <div v-loading="loading" class="asset-list">
          <button
            v-for="template in templates"
            :key="template.key"
            type="button"
            class="asset-item"
            @click="addAsset(template)"
          >
            <span class="asset-symbol">{{ assetSymbol(template.category) }}</span>
            <span class="asset-copy">
              <strong>{{ template.title }}</strong>
              <small>{{ template.description }}</small>
            </span>
            <el-icon><Plus /></el-icon>
          </button>
        </div>

        <div class="saved-scenes">
          <div class="saved-title">
            <span>已保存场景</span>
            <button type="button" @click="refreshDrafts">刷新</button>
          </div>
          <button
            v-for="draft in sceneDrafts"
            :key="draft.id"
            type="button"
            class="saved-item"
            @click="loadSavedScene(draft)"
          >
            <span>{{ draft.display_name }}</span>
            <small>{{ draft.id }} · {{ draft.version }}</small>
          </button>
          <el-empty
            v-if="!sceneDrafts.length"
            description="暂无已保存场景"
            :image-size="50"
          />
        </div>
      </aside>

      <article class="scene-stage">
        <header class="panel-header scene-stage-header">
          <div>
            <h2>{{ sceneDoc.display_name }}</h2>
            <p>
              {{ sceneDoc.space_ref }} · {{ sceneDoc.instances.length }} 个实例 ·
              {{ compileStatusLabel }}
            </p>
          </div>
          <div class="stage-actions">
            <el-tag v-if="compileResult?.valid" type="success" size="small" effect="light">
              编译通过
            </el-tag>
            <el-tag v-else-if="compiling" type="info" size="small">编译中</el-tag>
            <el-tag v-else-if="diagnostics.length" type="danger" size="small">
              {{ errorCount }} 个错误
            </el-tag>
          </div>
        </header>
        <div class="stage-preview">
          <PwmPreview
            :layout="compileResult?.layout"
            :loading="compiling"
            @select="handleSelectInstance"
          />
        </div>
      </article>

      <aside class="scene-inspector">
        <header class="panel-header">
          <div>
            <h2>{{ selectedInstance ? '实例检查器' : '场景检查器' }}</h2>
            <p>{{ selectedInstance ? selectedInstance.id : '选择场景中的模型查看属性' }}</p>
          </div>
        </header>

        <template v-if="selectedInstance">
          <div class="inspector-section">
            <label>资产模型</label>
            <strong class="asset-ref">{{ selectedInstance.asset_ref }}</strong>
            <small>{{ selectedInstance.asset_version }}</small>
          </div>

          <div class="inspector-section">
            <label>位置（毫米）</label>
            <div class="field-grid">
              <el-input-number
                v-model="selectedInstance.position_mm.x"
                :step="500"
                controls-position="right"
                @change="scheduleCompile"
              >
                <template #prefix>X</template>
              </el-input-number>
              <el-input-number
                v-model="selectedInstance.position_mm.y"
                :step="500"
                controls-position="right"
                @change="scheduleCompile"
              >
                <template #prefix>Y</template>
              </el-input-number>
              <el-input-number
                v-model="selectedInstance.position_mm.z"
                :step="100"
                controls-position="right"
                @change="scheduleCompile"
              >
                <template #prefix>Z</template>
              </el-input-number>
            </div>
          </div>

          <div class="inspector-section">
            <label>水平朝向</label>
            <el-input-number
              v-model="selectedInstance.rotation_euler_deg.z"
              :min="-180"
              :max="180"
              :step="15"
              controls-position="right"
              @change="scheduleCompile"
            />
            <div class="quick-actions">
              <el-button size="small" @click="rotateSelected(-90)">-90°</el-button>
              <el-button size="small" @click="rotateSelected(90)">+90°</el-button>
            </div>
          </div>

          <div class="inspector-section">
            <label>所属图层</label>
            <el-select
              v-model="selectedInstance.layer_key"
              style="width: 100%"
              @change="scheduleCompile"
            >
              <el-option label="生产设备 production" value="production" />
              <el-option label="物流仓储 logistics" value="logistics" />
              <el-option label="动力公用 utilities" value="utilities" />
            </el-select>
          </div>

          <div class="inspector-actions">
            <el-button :icon="CopyDocument" @click="duplicateSelected">
              复制
            </el-button>
            <el-button type="danger" plain :icon="Delete" @click="removeSelected">
              删除
            </el-button>
          </div>
        </template>

        <template v-else>
          <div class="inspector-section">
            <label>场景名称</label>
            <el-input v-model="sceneDoc.display_name" @change="scheduleCompile" />
          </div>
          <div class="inspector-section">
            <label>空间编码</label>
            <el-input v-model="sceneDoc.space_ref" @change="scheduleCompile" />
          </div>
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
              <span>连接点</span>
              <strong>{{ compileResult?.metrics.port_count ?? '—' }}</strong>
            </div>
            <div>
              <span>三角面</span>
              <strong>{{ compileResult?.metrics.triangle_count ?? '—' }}</strong>
            </div>
          </div>
          <el-empty
            description="点击场景中的模型查看或调整位置"
            :image-size="64"
          />
        </template>
      </aside>
    </section>

    <section class="bottom-grid">
      <article class="panel diagnostics-panel">
        <header class="panel-header">
          <div>
            <h2>场景编译诊断</h2>
            <p>检查资产引用、位置约束、端口和布局问题</p>
          </div>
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
            <div>
              <code>{{ diagnostic.code }}</code>
              <span>{{ diagnostic.path }}</span>
              <p>{{ diagnostic.message }}</p>
            </div>
          </div>
        </div>
        <div v-else-if="compileResult?.valid" class="success-state">
          <el-icon><CircleCheck /></el-icon>
          <div>
            <strong>工厂场景编译通过</strong>
            <span>可以继续调整布局，或保存为 scene_layout 严格 JSON 草稿。</span>
          </div>
        </div>
        <el-empty v-else description="添加模型后自动执行场景编译" :image-size="64" />
      </article>

      <article class="panel guide-panel">
        <header class="panel-header">
          <div>
            <h2>建模方式</h2>
            <p>模型目录、AI 布局和实例编辑共用一份场景数据</p>
          </div>
        </header>
        <ol class="guide-list">
          <li>从左侧资产库点击一个物理世界模型加入场景。</li>
          <li>在三维视口中点击模型，在右侧调整坐标、标高和朝向。</li>
          <li>也可以直接输入自然语言，由 AI 生成工厂布局初稿。</li>
          <li>编译通过后保存，后续可继续接入设备绑定和实时状态。</li>
        </ol>
      </article>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  CircleCheck,
  CopyDocument,
  Delete,
  MagicStick,
  Plus,
  Refresh,
  Upload
} from '@element-plus/icons-vue'
import PageHeader from '../../components/PageHeader.vue'
import PwmPreview from '../../components/pwm/PwmPreview.vue'
import agentApi from '../../services/api/agent'
import pwmApi from '../../services/api/pwm'
import type {
  PwmCatalog,
  PwmCompileResult,
  PwmDiagnostic,
  PwmDraft,
  PwmTemplateMetadata,
  PwmVec3
} from '../../services/api/pwm'
import { isApiSuccess } from '../product/types'

interface SceneInstance {
  id: string
  asset_ref: string
  asset_version: string
  layer_key: string
  position_mm: PwmVec3
  rotation_euler_deg: PwmVec3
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
  floors: Array<Record<string, unknown>>
  layers: Array<Record<string, unknown>>
  instances: SceneInstance[]
  connections: Array<Record<string, unknown>>
  extensions: Record<string, unknown>
  annotations: Array<Record<string, unknown>>
}

const DEFAULT_SCENE_ID = 'kv.industrial:factory.scene'
const DEFAULT_SCENE_NAME = '工厂三维场景'

const loading = ref(false)
const compiling = ref(false)
const saving = ref(false)
const aiGenerating = ref(false)
const pageError = ref('')
const aiPrompt = ref('')
const aiSummary = ref('')
const aiExamples = [
  '布置一个机加工车间，包含加工中心、输送线和冷水机组',
  '创建一条生产线，放置加工中心、输送线和仓储货架'
]
const catalog = ref<PwmCatalog | null>(null)
const sceneDrafts = ref<PwmDraft[]>([])
const compileResult = ref<PwmCompileResult | null>(null)
const diagnostics = ref<PwmDiagnostic[]>([])
const selectedId = ref('')
const sceneDoc = ref<SceneDocument>(createDefaultScene())
let compileTimer = 0
let initialized = false

const templates = computed(() => catalog.value?.templates || [])
const selectedInstance = computed(() =>
  sceneDoc.value.instances.find((item) => item.id === selectedId.value)
)
const errorCount = computed(
  () => diagnostics.value.filter((item) => item.severity === 'error').length
)
const compileStatusLabel = computed(() => {
  if (compiling.value) return '正在编译'
  if (compileResult.value?.valid) return '场景有效'
  if (diagnostics.value.length) return '存在诊断'
  return '等待编译'
})

onMounted(() => {
  void initialize()
})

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
    connections: [],
    extensions: {},
    annotations: []
  }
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
    pageError.value = error instanceof Error ? error.message : 'PWM 资产目录加载失败'
  } finally {
    loading.value = false
  }
}

async function refreshDrafts(): Promise<void> {
  try {
    const response = await pwmApi.listDocuments('scene_layout')
    if (isApiSuccess(response)) {
      sceneDrafts.value = Array.isArray(response.data) ? response.data : []
    }
  } catch {
    sceneDrafts.value = []
  }
}

async function reloadScene(): Promise<void> {
  await Promise.all([loadCatalog(), refreshDrafts()])
  if (sceneDoc.value.instances.length) {
    await compileScene()
  }
}

function addAsset(template: PwmTemplateMetadata): void {
  const index = sceneDoc.value.instances.length
  const baseId = `${sanitizeId(template.category)}_${String(index + 1).padStart(2, '0')}`
  const instance: SceneInstance = {
    id: uniqueInstanceId(baseId),
    asset_ref: template.asset_ref,
    asset_version: template.asset_version,
    layer_key: layerForDomain(template.domain),
    position_mm: { x: index * 9000, y: 0, z: 0 },
    rotation_euler_deg: { x: 0, y: 0, z: 0 }
  }
  sceneDoc.value.instances.push(instance)
  selectedId.value = instance.id
  void compileScene()
}

async function compileScene(): Promise<void> {
  window.clearTimeout(compileTimer)
  if (!sceneDoc.value.instances.length) {
    compileResult.value = null
    diagnostics.value = []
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
  } catch (error) {
    const message = error instanceof Error ? error.message : '场景编译失败'
    compileResult.value = null
    diagnostics.value = [
      {
        severity: 'error',
        code: 'PWM_SCENE_COMPILE_FAILED',
        path: '/',
        message
      }
    ]
  } finally {
    compiling.value = false
  }
}

function scheduleCompile(): void {
  window.clearTimeout(compileTimer)
  compileTimer = window.setTimeout(() => {
    void compileScene()
  }, 350)
}

function handleSelectInstance(instanceId: string): void {
  selectedId.value = instanceId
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
  sceneDoc.value.instances = sceneDoc.value.instances.filter((item) => item.id !== id)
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
  sceneDoc.value = {
    ...createDefaultScene(),
    ...canonical,
    instances: Array.isArray(canonical.instances)
      ? canonical.instances.map((item) => ({
          ...item,
          position_mm: { ...item.position_mm },
          rotation_euler_deg: { ...item.rotation_euler_deg }
        }))
      : []
  }
  selectedId.value = ''
  await compileScene()
}

async function generateScene(): Promise<void> {
  const prompt = aiPrompt.value.trim()
  if (!prompt) return
  aiGenerating.value = true
  aiSummary.value = ''
  try {
    const response = await agentApi.generatePWM(prompt, 'scene_layout')
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || 'AI 场景生成失败')
    }
    const generated = response.data
    aiSummary.value = generated.summary
    const canonical = generated.compile?.canonical as unknown as SceneDocument | undefined
    if (canonical) {
      sceneDoc.value = canonical
      selectedId.value = ''
      compileResult.value = generated.compile
      diagnostics.value = generated.compile?.diagnostics || []
      if (!generated.valid) {
        ElMessage.warning('场景已生成，但仍有诊断需要处理')
      } else {
        ElMessage.success('AI 工厂布局已生成')
      }
    } else {
      diagnostics.value = generated.compile?.diagnostics || []
      throw new Error('AI 未返回可编译的场景')
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'AI 场景生成失败'
    ElMessage.error(message)
    diagnostics.value = [
      {
        severity: 'error',
        code: 'PWM_SCENE_AI_FAILED',
        path: '/',
        message
      }
    ]
  } finally {
    aiGenerating.value = false
  }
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

function assetSymbol(category: string): string {
  const symbols: Record<string, string> = {
    cnc_machine: 'CN',
    elevator: 'EL',
    automatic_door: 'DR',
    conveyor: 'CV',
    storage_rack: 'RK',
    chiller: 'CH'
  }
  return symbols[category] || '3D'
}
</script>

<style scoped>
.scene-workbench {
  min-width: 0;
  color: #1f2937;
  text-align: left;
}

.page-alert {
  margin-bottom: 14px;
}

.ai-panel {
  display: grid;
  grid-template-columns: minmax(230px, 0.7fr) minmax(360px, 1.3fr);
  align-items: center;
  gap: 10px 18px;
  margin-bottom: 14px;
  padding: 14px 16px;
  border: 1px solid #cfe9df;
  border-radius: 8px;
  background: linear-gradient(105deg, #f3fbf7 0%, #ffffff 58%);
}

.ai-panel-copy {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ai-mark {
  display: grid;
  width: 34px;
  height: 34px;
  flex: none;
  place-items: center;
  border-radius: 8px;
  background: #0f766e;
  color: #fff;
  font-size: 12px;
  font-weight: 700;
}

.ai-panel-copy div {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.ai-panel-copy strong {
  font-size: 13px;
}

.ai-panel-copy small,
.ai-examples,
.ai-result {
  color: #64748b;
  font-size: 10px;
}

.ai-panel-control {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
}

.ai-examples {
  grid-column: 2;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
}

.ai-examples button {
  max-width: 280px;
  overflow: hidden;
  padding: 2px 7px;
  border: 1px solid #dbe7e2;
  border-radius: 4px;
  background: #fff;
  color: #0f766e;
  font-size: 10px;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}

.ai-result {
  grid-column: 2;
  display: flex;
  align-items: center;
  gap: 8px;
}

.scene-workspace {
  display: grid;
  grid-template-columns: 230px minmax(420px, 1fr) 260px;
  gap: 12px;
  height: 610px;
  margin-bottom: 14px;
}

.asset-library,
.scene-stage,
.scene-inspector,
.panel {
  min-width: 0;
  overflow: hidden;
  border: 1px solid #dfe7ee;
  border-radius: 8px;
  background: #fff;
}

.asset-library,
.scene-stage,
.scene-inspector {
  display: flex;
  flex-direction: column;
}

.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 14px 15px 10px;
}

.panel-header h2 {
  margin: 0;
  color: #172033;
  font-size: 14px;
  font-weight: 600;
}

.panel-header p {
  margin: 3px 0 0;
  color: #64748b;
  font-size: 10px;
  line-height: 1.45;
}

.asset-list {
  min-height: 0;
  flex: 1;
  overflow: auto;
  padding: 0 8px 8px;
}

.asset-item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 9px;
  padding: 9px 7px;
  border: 0;
  border-top: 1px solid #eef2f6;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.asset-item:hover {
  background: #f5fbf8;
}

.asset-symbol {
  display: grid;
  width: 30px;
  height: 30px;
  flex: none;
  place-items: center;
  border-radius: 6px;
  background: #e6f6ef;
  color: #0f766e;
  font-size: 10px;
  font-weight: 700;
}

.asset-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
}

.asset-copy strong {
  overflow: hidden;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.asset-copy small {
  display: -webkit-box;
  overflow: hidden;
  color: #64748b;
  font-size: 10px;
  line-height: 1.35;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.saved-scenes {
  max-height: 190px;
  overflow: auto;
  padding: 9px 10px;
  border-top: 1px solid #e8eef3;
  background: #fbfdfd;
}

.saved-title {
  display: flex;
  justify-content: space-between;
  margin-bottom: 5px;
  color: #64748b;
  font-size: 10px;
}

.saved-title button {
  padding: 0;
  border: 0;
  background: transparent;
  color: #0f766e;
  font-size: 10px;
  cursor: pointer;
}

.saved-item {
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 2px;
  padding: 7px 5px;
  border: 0;
  border-top: 1px solid #eef2f6;
  background: transparent;
  text-align: left;
  cursor: pointer;
}

.saved-item:hover {
  background: #f0fdf4;
}

.saved-item span {
  overflow: hidden;
  font-size: 11px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.saved-item small {
  overflow: hidden;
  color: #64748b;
  font-size: 9px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scene-stage-header {
  border-bottom: 1px solid #e8eef3;
}

.stage-actions {
  flex: none;
}

.stage-preview {
  height: 0;
  min-height: 0;
  flex: 1;
  overflow: hidden;
}

.stage-preview :deep(.pwm-preview) {
  height: 100%;
  min-height: 0;
  border-radius: 0 0 8px 8px;
}

.scene-inspector {
  overflow-y: auto;
}

.inspector-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 15px;
  border-top: 1px solid #eef2f6;
}

.inspector-section label {
  color: #64748b;
  font-size: 11px;
  font-weight: 600;
}

.asset-ref {
  color: #0f766e;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 11px;
  word-break: break-all;
}

.inspector-section small {
  color: #64748b;
  font-size: 10px;
}

.field-grid {
  display: grid;
  gap: 6px;
}

.field-grid :deep(.el-input-number),
.inspector-section :deep(.el-input-number) {
  width: 100%;
}

.quick-actions {
  display: flex;
  gap: 6px;
}

.quick-actions .el-button {
  flex: 1;
  margin: 0;
}

.inspector-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 14px 15px;
  border-top: 1px solid #eef2f6;
}

.inspector-actions .el-button {
  margin: 0;
}

.scene-stats {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 10px 15px;
}

.scene-stats div {
  padding: 9px;
  border-radius: 6px;
  background: #f6faf9;
}

.scene-stats span,
.scene-stats strong {
  display: block;
}

.scene-stats span {
  color: #64748b;
  font-size: 10px;
}

.scene-stats strong {
  margin-top: 2px;
  color: #172033;
  font-size: 16px;
}

.bottom-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(300px, 0.75fr);
  gap: 14px;
}

.diagnostics-panel,
.guide-panel {
  min-height: 180px;
  padding-bottom: 10px;
}

.diagnostic-list {
  max-height: 220px;
  overflow: auto;
  padding: 0 15px 6px;
}

.diagnostic-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 0;
  border-top: 1px solid #eef2f6;
}

.diagnostic-item > div {
  min-width: 0;
}

.diagnostic-item code {
  color: #172033;
  font-size: 11px;
  font-weight: 600;
}

.diagnostic-item span {
  margin-left: 7px;
  color: #64748b;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 10px;
}

.diagnostic-item p {
  margin: 4px 0 0;
  color: #475569;
  font-size: 11px;
}

.success-state {
  display: flex;
  align-items: center;
  gap: 11px;
  margin: 0 15px 8px;
  padding: 15px;
  border: 1px solid #bbf7d0;
  border-radius: 6px;
  background: #f0fdf4;
  color: #166534;
}

.success-state .el-icon {
  font-size: 23px;
}

.success-state div {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.success-state strong {
  font-size: 12px;
}

.success-state span {
  color: #4d7c5c;
  font-size: 10px;
}

.guide-list {
  margin: 0;
  padding: 0 18px 0 34px;
  color: #475569;
  font-size: 11px;
  line-height: 1.9;
}

@media (max-width: 1180px) {
  .ai-panel {
    grid-template-columns: 1fr;
  }

  .ai-examples,
  .ai-result {
    grid-column: 1;
  }

  .scene-workspace {
    grid-template-columns: 210px minmax(380px, 1fr) 240px;
  }
}

@media (max-width: 980px) {
  .scene-workspace {
    height: auto;
    grid-template-columns: 1fr;
  }

  .asset-library {
    max-height: 360px;
  }

  .scene-stage {
    height: 520px;
  }

  .bottom-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 680px) {
  .ai-panel-control {
    grid-template-columns: 1fr;
  }

  .scene-stage {
    height: 430px;
  }
}
</style>
