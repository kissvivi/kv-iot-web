<template>
  <div class="pwm-workbench">
    <PageHeader
      title="PWM 模型工作台"
      description="用 JSONC 描述物理世界模型，后端严格校验编译，Three.js 实时生成三维预览"
    >
      <template #actions>
        <el-select
          v-model="selectedTemplateKey"
          class="template-select"
          placeholder="载入内置模板"
          :loading="catalogLoading"
          @change="handleTemplateChange"
        >
          <el-option
            v-for="template in catalog?.templates || []"
            :key="template.key"
            :label="template.title"
            :value="template.key"
          >
            <div class="template-option">
              <strong>{{ template.title }}</strong>
              <small>{{ template.description }}</small>
            </div>
          </el-option>
        </el-select>
        <el-button :icon="CircleCheck" :loading="validating" @click="validateModel">
          校验
        </el-button>
        <el-button
          type="primary"
          :icon="VideoPlay"
          :loading="compiling"
          @click="compileModel"
        >
          校验并编译
        </el-button>
        <el-button :icon="Upload" :disabled="!canSave" @click="saveDraft">
          保存草稿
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
    >
      <template #default>
        <el-button link type="primary" @click="initialize">重新加载</el-button>
      </template>
    </el-alert>

    <section class="metric-strip">
      <div class="metric-cell metric-cell-language">
        <span>语言</span>
        <strong>{{ resultLanguage }}</strong>
        <small>{{ documentLabel }}</small>
      </div>
      <div class="metric-cell">
        <span>三维包围盒</span>
        <strong>{{ boundingBoxLabel }}</strong>
        <small>长 × 宽 × 高</small>
      </div>
      <div class="metric-cell">
        <span>几何节点</span>
        <strong>{{ metrics?.node_count ?? '—' }}</strong>
        <small>三角面约 {{ metrics?.triangle_count ?? '—' }}</small>
      </div>
      <div class="metric-cell">
        <span>连接点</span>
        <strong>{{ metrics?.port_count ?? '—' }}</strong>
        <small>输入 / 输出 / 双向</small>
      </div>
      <div class="metric-cell">
        <span>编译耗时</span>
        <strong>{{ compileDurationLabel }}</strong>
        <small>{{ diagnostics.length }} 条诊断</small>
      </div>
    </section>

    <section class="workspace">
      <article class="editor-panel">
        <header class="panel-header">
          <div>
            <h2>JSONC 模型源文件</h2>
            <p>支持 //、/* */ 注释；保存到后端前自动转换为严格 JSON</p>
          </div>
          <div class="source-state">
            <el-tag :type="sourceState.type" size="small" effect="light">
              {{ sourceState.label }}
            </el-tag>
          </div>
        </header>

        <div class="editor-shell">
          <div ref="lineRailRef" class="line-rail" aria-hidden="true">
            <span v-for="line in lineCount" :key="line">{{ line }}</span>
          </div>
          <textarea
            v-model="source"
            class="code-editor"
            spellcheck="false"
            autocomplete="off"
            autocapitalize="off"
            aria-label="PWM JSONC 编辑器"
            @keydown.tab.prevent="insertIndent"
            @scroll="syncEditorScroll"
          />
        </div>

        <footer class="editor-footer">
          <span>{{ lineCount }} 行</span>
          <span>{{ source.length }} 字符</span>
          <span v-if="activeTemplate">{{ activeTemplate.title }} · {{ activeTemplate.version }}</span>
          <span v-else>自定义 / AI 生成模型</span>
        </footer>
      </article>

      <article class="preview-panel">
        <header class="panel-header">
          <div>
            <h2>Three.js 三维预览</h2>
            <p>{{ previewSubtitle }}</p>
          </div>
          <el-button
            text
            :icon="Refresh"
            :disabled="!compileResult?.manifest"
            @click="rebuildPreviewKey"
          >
            重置视角
          </el-button>
        </header>
        <div class="preview-shell">
          <PwmPreview
            :key="previewKey"
            :manifest="compileResult?.manifest"
            :loading="compiling"
            @select="handlePrimitiveSelect"
          />
        </div>
      </article>
    </section>

    <section class="bottom-grid">
      <article class="panel diagnostics-panel">
        <header class="panel-header">
          <div>
            <h2>编译诊断</h2>
            <p>错误包含稳定错误码和 JSON Pointer，可直接交给 AI 自动修复</p>
          </div>
          <div class="diagnostic-summary">
            <el-tag v-if="validCount" type="danger" size="small" effect="light">
              {{ validCount }} 个错误
            </el-tag>
            <el-tag v-if="warningCount" type="warning" size="small" effect="light">
              {{ warningCount }} 个警告
            </el-tag>
            <el-tag
              v-if="hasCompiled && !diagnostics.length"
              type="success"
              size="small"
              effect="light"
            >
              编译通过
            </el-tag>
          </div>
        </header>

        <div v-if="diagnostics.length" class="diagnostic-list">
          <div
            v-for="(diagnostic, index) in diagnostics"
            :key="`${diagnostic.code}-${diagnostic.path}-${index}`"
            class="diagnostic-item"
            :class="`diagnostic-${diagnostic.severity}`"
          >
            <el-tag
              :type="diagnosticTagType(diagnostic.severity)"
              size="small"
              effect="plain"
            >
              {{ diagnostic.severity }}
            </el-tag>
            <div class="diagnostic-copy">
              <div class="diagnostic-title">
                <code>{{ diagnostic.code }}</code>
                <span>{{ diagnostic.path }}</span>
              </div>
              <p>{{ diagnostic.message }}</p>
              <div v-if="diagnostic.suggestions?.length" class="suggestion-line">
                <span>建议：</span>
                <code
                  v-for="(suggestion, suggestionIndex) in diagnostic.suggestions"
                  :key="suggestionIndex"
                >
                  {{ suggestion.path }} = {{ formatSuggestion(suggestion.value) }}
                </code>
              </div>
            </div>
          </div>
        </div>

        <div v-else-if="hasCompiled" class="success-state">
          <el-icon><CircleCheck /></el-icon>
          <div>
            <strong>模型通过 Schema、语义和几何编译</strong>
            <span>可以保存为严格 JSON 草稿，或继续由 AI 根据预览修改。</span>
          </div>
        </div>

        <el-empty
          v-else
          description="点击“校验”或“校验并编译”查看诊断"
          :image-size="64"
        />
      </article>

      <article class="panel drafts-panel">
        <header class="panel-header">
          <div>
            <h2>模型列表</h2>
            <p>内置模板与自定义模型；AI 生成通过编译后自动持久化入库</p>
          </div>
          <div class="model-list-actions">
            <el-tag size="small" effect="plain">{{ modelCount }}</el-tag>
            <el-button
              type="primary"
              plain
              size="small"
              :icon="Plus"
              :loading="creatingModel"
              @click="createNewModel"
            >
              新增模型
            </el-button>
            <el-button text :icon="Refresh" :loading="draftsLoading" @click="loadDrafts">
              刷新
            </el-button>
          </div>
        </header>

        <div v-if="modelCount" class="draft-list">
          <button
            v-for="template in catalogTemplates"
            :key="`template-${template.key}`"
            type="button"
            class="draft-item"
            :class="{ active: activeTemplate?.key === template.key }"
            @click="applyTemplate(template)"
          >
            <span class="draft-icon">
              <el-icon><Document /></el-icon>
            </span>
            <span class="draft-copy">
              <strong>{{ template.title }}</strong>
              <small>{{ template.description }}</small>
            </span>
            <span class="draft-meta">
              <el-tag size="small" type="info" effect="plain">内置模板</el-tag>
              <small>{{ template.asset_ref }}</small>
            </span>
          </button>
          <button
            v-for="draft in customDrafts"
            :key="`draft-${draft.id}`"
            type="button"
            class="draft-item"
            :class="{ active: draft.document_key === currentDocumentKey }"
            @click="loadDraft(draft)"
          >
            <span class="draft-icon">
              <el-icon><Document /></el-icon>
            </span>
            <span class="draft-copy">
              <strong>{{ draft.display_name }}</strong>
              <small>{{ draft.document_key }} · {{ draft.version }}</small>
            </span>
            <span class="draft-meta">
              <el-tag size="small" type="success" effect="plain">自定义模型</el-tag>
              <small>{{ formatDateTime(draft.updated_at) }}</small>
            </span>
          </button>
        </div>
        <el-empty v-else description="暂无可用模型" :image-size="64" />
      </article>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useStore } from 'vuex'
import {
  CircleCheck,
  Document,
  Plus,
  Refresh,
  Upload,
  VideoPlay
} from '@element-plus/icons-vue'
import PageHeader from '../../components/PageHeader.vue'
import PwmPreview from '../../components/pwm/PwmPreview.vue'
import pwmApi from '../../services/api/pwm'
import type {
  PwmCatalog,
  PwmCompileResult,
  PwmDiagnostic,
  PwmDraft,
  PwmTemplateMetadata
} from '../../services/api/pwm'
import { isApiSuccess } from '../product/types'
import type { PwmArtifact } from '../../store'

const DEFAULT_SOURCE = `{
  "language": "pwm/1.0",
  "document_type": "asset_model"
}`

const source = ref(DEFAULT_SOURCE)
const store = useStore()
const lineRailRef = ref<HTMLDivElement>()
const catalog = ref<PwmCatalog | null>(null)
const selectedTemplateKey = ref('')
const activeTemplate = ref<PwmTemplateMetadata | null>(null)
const compileResult = ref<PwmCompileResult | null>(null)
const diagnostics = ref<PwmDiagnostic[]>([])
const drafts = ref<PwmDraft[]>([])
const compiledSource = ref('')
const validatedSource = ref('')
const previewKey = ref(0)
const selectedPrimitiveId = ref('')
const pageError = ref('')
const catalogLoading = ref(false)
const validating = ref(false)
const compiling = ref(false)
const draftsLoading = ref(false)
const saving = ref(false)
const creatingModel = ref(false)
let initialized = false

const lineCount = computed(() => Math.max(1, source.value.split(/\r?\n/).length))
const catalogTemplates = computed(() => catalog.value?.templates || [])
const customDrafts = computed(() => {
  const builtinKeys = new Set(
    catalogTemplates.value.map(
      (template) => `${template.asset_ref}@${template.asset_version}`
    )
  )
  return drafts.value.filter(
    (draft) => !builtinKeys.has(`${draft.document_key}@${draft.version}`)
  )
})
const modelCount = computed(() => catalogTemplates.value.length + customDrafts.value.length)
const currentDocumentKey = computed(() => {
  const canonical = compileResult.value?.canonical as Record<string, unknown> | undefined
  return String(canonical?.id || '')
})
const metrics = computed(() => compileResult.value?.metrics)
const validCount = computed(
  () => diagnostics.value.filter((item) => item.severity === 'error').length
)
const warningCount = computed(
  () => diagnostics.value.filter((item) => item.severity === 'warning').length
)
const hasCompiled = computed(
  () => Boolean(compileResult.value?.valid && compiledSource.value)
)
const sourceStale = computed(
  () => Boolean(compiledSource.value && compiledSource.value !== source.value)
)
const canSave = computed(
  () =>
    Boolean(
      compileResult.value?.valid &&
        compileResult.value.canonical &&
        compiledSource.value === source.value
    ) && !saving.value
)
const resultLanguage = computed(
  () => compileResult.value?.manifest?.language || 'pwm/1.0'
)
const documentLabel = computed(() => {
  const canonical = compileResult.value?.canonical as Record<string, unknown> | undefined
  return String(canonical?.display_name || activeTemplate.value?.title || 'asset_model')
})
const boundingBoxLabel = computed(() => {
  const box = metrics.value?.bounding_box_mm
  if (!box) return '—'
  return `${Math.round(box.length)} × ${Math.round(box.width)} × ${Math.round(box.height)} mm`
})
const compileDurationLabel = computed(() => {
  const duration = metrics.value?.compile_duration_ms
  return typeof duration === 'number' ? `${duration} ms` : '—'
})
const previewSubtitle = computed(() => {
  if (selectedPrimitiveId.value) return `当前选中几何节点：${selectedPrimitiveId.value}`
  if (!compileResult.value?.manifest) return '等轴测交互预览，支持旋转、缩放与模型拾取'
  return `${compileResult.value.manifest.primitives.length} 个程序化几何，坐标已从毫米转换为 Three.js 米制`
})
const sourceState = computed<{
  label: string
  type: 'success' | 'warning' | 'info' | 'danger'
}>(() => {
  if (validating.value || compiling.value) {
    return { label: '处理中', type: 'info' }
  }
  if (sourceStale.value) {
    return { label: '源码已修改', type: 'warning' }
  }
  if (compileResult.value?.valid && compiledSource.value === source.value) {
    return { label: '已编译', type: 'success' }
  }
  if (validatedSource.value && validatedSource.value === source.value && validCount.value) {
    return { label: '校验失败', type: 'danger' }
  }
  return { label: '待校验', type: 'info' }
})

onMounted(() => {
  void initialize()
})

watch(
  () => store.getters.getPwmArtifact as PwmArtifact | null,
  (artifact) => {
    if (!artifact || artifact.documentType !== 'asset_model' || !artifact.compile) {
      return
    }
    activeTemplate.value = null
    selectedTemplateKey.value = ''
    source.value = artifact.source
    compileResult.value = artifact.compile
    diagnostics.value = artifact.compile.diagnostics || []
    compiledSource.value = artifact.source
    validatedSource.value = artifact.source
    selectedPrimitiveId.value = ''
    previewKey.value += 1
    syncCurrentDocument(artifact.compile)
    void loadDrafts()
  }
)

watch([source, compiledSource], ([current, compiled]) => {
  if (current !== compiled) {
    store.commit('setPwmCurrentDocument', null)
  }
})

async function initialize(): Promise<void> {
  if (initialized) {
    await loadCatalog()
    await loadDrafts()
    return
  }
  pageError.value = ''
  await Promise.all([loadCatalog(), loadDrafts()])
  if (catalog.value?.templates.length) {
    initialized = true
    await applyTemplate(catalog.value.templates[0])
  }
}

async function loadCatalog(): Promise<void> {
  catalogLoading.value = true
  try {
    const response = await pwmApi.catalog()
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || 'PWM 目录加载失败')
    }
    catalog.value = response.data
  } catch (error) {
    pageError.value = error instanceof Error ? error.message : 'PWM 目录加载失败'
  } finally {
    catalogLoading.value = false
  }
}

async function loadDrafts(): Promise<void> {
  draftsLoading.value = true
  try {
    const response = await pwmApi.listDocuments()
    if (isApiSuccess(response)) {
      drafts.value = Array.isArray(response.data) ? response.data : []
    }
  } catch {
    drafts.value = []
  } finally {
    draftsLoading.value = false
  }
}

async function handleTemplateChange(key: string): Promise<void> {
  const template = catalog.value?.templates.find((item) => item.key === key)
  if (template) {
    await applyTemplate(template)
  }
}

async function applyTemplate(template: PwmTemplateMetadata): Promise<void> {
  activeTemplate.value = template
  selectedTemplateKey.value = template.key
  source.value = template.source
  compileResult.value = null
  diagnostics.value = []
  compiledSource.value = ''
  validatedSource.value = ''
  selectedPrimitiveId.value = ''
  await nextTick()
  await compileModel()
}

async function validateModel(): Promise<void> {
  if (!source.value.trim()) {
    ElMessage.warning('请输入 PWM JSONC 模型')
    return
  }
  validating.value = true
  try {
    const response = await pwmApi.validate(source.value)
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '模型校验失败')
    }
    diagnostics.value = response.data.diagnostics || []
    validatedSource.value = source.value
    if (response.data.valid) {
      ElMessage.success('模型校验通过')
    } else {
      ElMessage.error(`发现 ${validCount.value} 个错误`)
    }
  } catch (error) {
    diagnostics.value = [
      {
        severity: 'error',
        code: 'PWM_REQUEST_FAILED',
        path: '/',
        message: error instanceof Error ? error.message : '模型校验失败'
      }
    ]
    ElMessage.error(diagnostics.value[0].message)
  } finally {
    validating.value = false
  }
}

async function compileModel(announce = true): Promise<void> {
  if (!source.value.trim()) {
    ElMessage.warning('请输入 PWM JSONC 模型')
    return
  }
  compiling.value = true
  try {
    const response = await pwmApi.compile(source.value)
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '模型编译失败')
    }
    compileResult.value = response.data
    diagnostics.value = response.data.diagnostics || []
    compiledSource.value = source.value
    validatedSource.value = source.value
    selectedPrimitiveId.value = ''
    previewKey.value += 1
    syncCurrentDocument(response.data)
    if (announce) {
      if (response.data.valid) {
        ElMessage.success('模型编译完成')
      } else {
        ElMessage.error(`编译失败，共 ${validCount.value} 个错误`)
      }
    }
  } catch (error) {
    diagnostics.value = [
      {
        severity: 'error',
        code: 'PWM_REQUEST_FAILED',
        path: '/',
        message: error instanceof Error ? error.message : '模型编译失败'
      }
    ]
    ElMessage.error(diagnostics.value[0].message)
  } finally {
    compiling.value = false
  }
}

function syncCurrentDocument(result?: PwmCompileResult | null): void {
  const canonical = result?.canonical
  if (!result?.valid || !canonical || canonical.document_type !== 'asset_model') {
    store.commit('setPwmCurrentDocument', null)
    return
  }
  store.commit('setPwmCurrentDocument', {
    documentType: 'asset_model',
    document: JSON.parse(JSON.stringify(canonical)) as Record<string, unknown>,
    displayName: String(canonical.display_name || '')
  })
}

async function saveDraft(): Promise<void> {
  if (!canSave.value || !compileResult.value?.canonical) {
    ElMessage.warning('请先重新编译当前源码，通过后再保存草稿')
    return
  }
  saving.value = true
  try {
    const response = await pwmApi.saveDocument(compileResult.value.canonical)
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '保存草稿失败')
    }
    diagnostics.value = response.data.diagnostics || []
    if (!response.data.valid || !response.data.document) {
      ElMessage.error('后端拒绝了草稿模型')
      return
    }
    ElMessage.success('严格 JSON 草稿已保存')
    await loadDrafts()
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '保存草稿失败')
  } finally {
    saving.value = false
  }
}

async function loadDraft(draft: PwmDraft): Promise<void> {
  activeTemplate.value = null
  selectedTemplateKey.value = ''
  source.value = JSON.stringify(draft.canonical, null, 2)
  compileResult.value = null
  diagnostics.value = []
  compiledSource.value = ''
  validatedSource.value = ''
  selectedPrimitiveId.value = ''
  await compileModel()
}

async function createNewModel(): Promise<void> {
  if (creatingModel.value) return
  let modelName = ''
  try {
    const result = await ElMessageBox.prompt(
      '请输入新模型名称，创建后可继续编辑 JSONC 或交给 AI 完善。',
      '新增模型',
      {
        confirmButtonText: '创建',
        cancelButtonText: '取消',
        inputValue: '未命名模型',
        inputPlaceholder: '例如：六轴机械臂',
        inputValidator: (value: string) =>
          Boolean(value && value.trim()) || '模型名称不能为空'
      }
    )
    modelName = String(result.value || '').trim()
  } catch {
    return
  }
  creatingModel.value = true
  try {
    const suffix = Date.now().toString(36)
    activeTemplate.value = null
    selectedTemplateKey.value = ''
    source.value = JSON.stringify(
      createStarterModel(`kv.ai:custom_model.${suffix}`, modelName),
      null,
      2
    )
    compileResult.value = null
    diagnostics.value = []
    compiledSource.value = ''
    validatedSource.value = ''
    selectedPrimitiveId.value = ''
    await nextTick()
    await compileModel(false)
    if (!compileResult.value?.valid || !compileResult.value.canonical) {
      ElMessage.error('新模型基础结构编译失败，请检查诊断')
      return
    }
    const response = await pwmApi.saveDocument(compileResult.value.canonical)
    if (!isApiSuccess(response) || !response.data.valid || !response.data.document) {
      ElMessage.error('模型已生成，但保存到模型列表失败')
      return
    }
    await loadDrafts()
    ElMessage.success(`模型“${modelName}”已创建并加入模型列表`)
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '新增模型失败')
  } finally {
    creatingModel.value = false
  }
}

function createStarterModel(id: string, displayName: string): Record<string, unknown> {
  return {
    $schema: '/device/pwm/schema',
    language: 'pwm/1.0',
    document_type: 'asset_model',
    id,
    version: '1.0.0',
    display_name: displayName,
    physical_world: {
      schema_version: '1.0',
      domain: 'manufacturing',
      category: 'custom_model',
      summary: `${displayName}，可在模型工作台继续编辑或让 AI 完善`,
      tags: ['自定义模型'],
      form: {
        shape: 'custom_equipment',
        dimensions: {
          length_mm: 1200,
          width_mm: 800,
          height_mm: 1000
        },
        material: '钢及工业型材',
        color: '#64748b',
        mounting: 'floor',
        layout: {
          footprint: { shape: 'rectangle' },
          anchor: 'bottom_center',
          default_rotation_deg: { x: 0, y: 0, z: 0 },
          clearance_mm: {
            front: 500,
            back: 300,
            left: 300,
            right: 300,
            top: 300,
            bottom: 0
          }
        }
      },
      components: [
        {
          key: 'body',
          name: '主体',
          kind: 'structure',
          quantity: 1,
          visual_nodes: ['body']
        }
      ]
    },
    geometry: {
      mode: 'procedural',
      materials: {
        default: {
          color: '#64748b',
          metalness: 0.25,
          roughness: 0.55
        }
      },
      primitives: [
        {
          id: 'body',
          shape: 'box',
          size_mm: { x: 1200, y: 800, z: 1000 },
          transform: {
            translate_mm: { x: 0, y: 0, z: 500 },
            rotate_euler_deg: { x: 0, y: 0, z: 0 }
          },
          material_ref: 'default'
        }
      ]
    },
    capabilities: {
      properties: [],
      actions: [],
      events: []
    },
    render_bindings: [],
    extensions: {},
    annotations: []
  }
}

function rebuildPreviewKey(): void {
  previewKey.value += 1
}

function handlePrimitiveSelect(primitiveId: string): void {
  selectedPrimitiveId.value = primitiveId
}

function insertIndent(event: KeyboardEvent): void {
  const target = event.target as HTMLTextAreaElement
  const start = target.selectionStart
  const end = target.selectionEnd
  source.value = `${source.value.slice(0, start)}  ${source.value.slice(end)}`
  void nextTick(() => {
    target.selectionStart = target.selectionEnd = start + 2
  })
}

function syncEditorScroll(event: Event): void {
  const target = event.target as HTMLTextAreaElement
  if (lineRailRef.value) {
    lineRailRef.value.scrollTop = target.scrollTop
  }
}

function diagnosticTagType(
  severity: string
): 'danger' | 'warning' | 'info' | 'success' {
  if (severity === 'error') return 'danger'
  if (severity === 'warning') return 'warning'
  return 'info'
}

function formatSuggestion(value: unknown): string {
  if (typeof value === 'string') return `"${value}"`
  return JSON.stringify(value)
}

function formatDateTime(value?: string): string {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  })
}
</script>

<style scoped>
.pwm-workbench {
  min-width: 0;
  color: #1f2937;
  text-align: left;
}

.page-alert {
  margin-bottom: 14px;
}

.template-select {
  width: 190px;
}

.template-option {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px 0;
}

.template-option strong {
  color: #1f2937;
  font-size: 13px;
}

.template-option small {
  max-width: 360px;
  overflow: hidden;
  color: #64748b;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.metric-strip {
  display: grid;
  grid-template-columns: minmax(210px, 1.35fr) repeat(4, minmax(140px, 1fr));
  margin-bottom: 14px;
  overflow: hidden;
  border: 1px solid #dfe7ee;
  border-radius: 8px;
  background: #fff;
}

.metric-cell {
  min-width: 0;
  padding: 13px 16px;
  border-right: 1px solid #edf2f6;
}

.metric-cell:last-child {
  border-right: 0;
}

.metric-cell span,
.metric-cell small {
  display: block;
  color: #64748b;
  font-size: 11px;
}

.metric-cell strong {
  display: block;
  overflow: hidden;
  margin: 4px 0 3px;
  color: #172033;
  font-size: 16px;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.metric-cell-language {
  background: #f4fbf8;
}

.metric-cell-language strong {
  color: #0f766e;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 15px;
}

.workspace {
  display: grid;
  grid-template-columns: minmax(360px, 0.95fr) minmax(400px, 1.05fr);
  gap: 14px;
  margin-bottom: 14px;
}

.editor-panel,
.preview-panel,
.panel {
  min-width: 0;
  border: 1px solid #dfe7ee;
  border-radius: 8px;
  background: #fff;
}

.editor-panel,
.preview-panel {
  display: flex;
  height: 570px;
  min-height: 570px;
  flex-direction: column;
  overflow: hidden;
}

.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 15px 16px 12px;
}

.panel-header h2 {
  margin: 0;
  color: #172033;
  font-size: 14px;
  font-weight: 600;
}

.panel-header p {
  margin: 4px 0 0;
  color: #64748b;
  font-size: 11px;
  line-height: 1.5;
}

.editor-shell {
  display: flex;
  min-height: 0;
  flex: 1;
  border-top: 1px solid #e8eef3;
  border-bottom: 1px solid #e8eef3;
  background: #0f172a;
}

.line-rail {
  width: 42px;
  flex: none;
  overflow: hidden;
  padding: 13px 8px 13px 0;
  border-right: 1px solid rgba(148, 163, 184, 0.16);
  background: #111c31;
  color: #64748b;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 12px;
  line-height: 20px;
  text-align: right;
  user-select: none;
}

.line-rail span {
  display: block;
}

.code-editor {
  width: 100%;
  min-height: 420px;
  flex: 1;
  resize: none;
  padding: 13px 14px;
  border: 0;
  outline: 0;
  background: #0f172a;
  color: #dbe7f3;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 12px;
  line-height: 20px;
  tab-size: 2;
  white-space: pre;
}

.editor-footer {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 9px 14px;
  color: #64748b;
  font-size: 11px;
}

.editor-footer span:last-child {
  min-width: 0;
  margin-left: auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.preview-shell {
  height: 0;
  min-height: 0;
  flex: 1;
  overflow: hidden;
  padding: 0 1px 1px;
}

.preview-shell :deep(.pwm-preview) {
  height: 100%;
  min-height: 0;
  border-radius: 0 0 8px 8px;
}

.bottom-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(320px, 0.7fr);
  gap: 14px;
}

.diagnostics-panel,
.drafts-panel {
  min-height: 220px;
  padding-bottom: 10px;
}

.diagnostic-summary {
  display: flex;
  align-items: center;
  gap: 6px;
}

.diagnostic-list {
  max-height: 260px;
  overflow: auto;
  padding: 0 16px 6px;
}

.diagnostic-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 0;
  border-top: 1px solid #eef2f6;
}

.diagnostic-copy {
  min-width: 0;
  flex: 1;
}

.diagnostic-title {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.diagnostic-title code {
  color: #172033;
  font-size: 12px;
  font-weight: 600;
}

.diagnostic-title span {
  color: #64748b;
  font-family: "JetBrains Mono", Consolas, monospace;
  font-size: 11px;
}

.diagnostic-copy p {
  margin: 4px 0 0;
  color: #475569;
  font-size: 12px;
  line-height: 1.55;
}

.suggestion-line {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
  color: #64748b;
  font-size: 11px;
}

.suggestion-line code {
  padding: 2px 5px;
  border-radius: 4px;
  background: #f1f5f9;
  color: #0f766e;
}

.success-state {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 0 16px 8px;
  padding: 18px;
  border: 1px solid #bbf7d0;
  border-radius: 6px;
  background: #f0fdf4;
  color: #166534;
}

.success-state .el-icon {
  flex: none;
  font-size: 24px;
}

.success-state div {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.success-state strong {
  font-size: 13px;
}

.success-state span {
  color: #4d7c5c;
  font-size: 11px;
}

.draft-list {
  max-height: 260px;
  overflow: auto;
  padding: 0 10px 4px;
}

.model-list-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: none;
}

.draft-item {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 10px;
  padding: 10px 6px;
  border: 0;
  border-top: 1px solid #eef2f6;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.draft-item:hover,
.draft-item.active {
  background: #f7fbfa;
}

.draft-item.active {
  box-shadow: inset 3px 0 0 #0f766e;
}

.draft-icon {
  display: grid;
  width: 30px;
  height: 30px;
  flex: none;
  place-items: center;
  border-radius: 6px;
  background: #ecfdf5;
  color: #0f766e;
}

.draft-copy,
.draft-meta {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.draft-copy {
  flex: 1;
}

.draft-copy strong,
.draft-copy small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.draft-copy strong {
  font-size: 12px;
  font-weight: 600;
}

.draft-copy small,
.draft-meta small {
  color: #64748b;
  font-size: 10px;
}

.draft-meta {
  align-items: flex-end;
}

@media (max-width: 1180px) {
  .metric-strip {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .metric-cell {
    border-bottom: 1px solid #edf2f6;
  }

  .bottom-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 900px) {
  .workspace {
    grid-template-columns: 1fr;
  }

  .editor-panel,
  .preview-panel {
    height: 520px;
    min-height: 520px;
  }
}

@media (max-width: 720px) {
  .template-select {
    width: 100%;
  }

  .metric-strip {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .metric-cell {
    border-right: 0;
  }

  .editor-panel,
  .preview-panel {
    height: 450px;
    min-height: 450px;
  }

  .code-editor {
    font-size: 11px;
  }
}
</style>
