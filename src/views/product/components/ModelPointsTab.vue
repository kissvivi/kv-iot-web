<template>
  <div class="model-tab">
    <div class="tab-toolbar">
      <div class="toolbar-copy">
        <strong>{{ kindLabel }}</strong>
        <span>{{ rows.length }} 个{{ kindLabel }}</span>
      </div>
      <div class="toolbar-actions">
        <el-input
          v-model="keyword"
          class="toolbar-search"
          clearable
          placeholder="搜索标识符或名称"
        >
          <template #prefix>
            <el-icon><Search /></el-icon>
          </template>
        </el-input>
        <el-button type="primary" :icon="Plus" @click="openCreate">
          新增{{ kindLabel }}
        </el-button>
      </div>
    </div>

    <el-alert
      v-if="error"
      :title="error"
      type="error"
      :closable="false"
      show-icon
      class="section-alert"
    />

    <el-table
      v-loading="loading"
      :data="filteredRows"
      row-key="identifier"
      class="model-table"
    >
      <el-table-column min-width="180" label="点位">
        <template #default="{ row }">
          <div class="point-name">{{ row.name || '-' }}</div>
          <code class="point-code">{{ row.identifier }}</code>
        </template>
      </el-table-column>

      <el-table-column
        v-if="kind === 'property'"
        prop="dataType"
        label="数据类型"
        width="120"
      />
      <el-table-column v-if="kind === 'property'" label="访问权限" width="110">
        <template #default="{ row }">
          {{ READ_WRITE_LABELS[row.is_rw] || row.is_rw || '-' }}
        </template>
      </el-table-column>
      <el-table-column v-if="kind === 'property'" prop="unit" label="单位" width="90">
        <template #default="{ row }">{{ row.unit || '-' }}</template>
      </el-table-column>
      <el-table-column v-if="kind === 'property'" label="上报方式" width="120">
        <template #default="{ row }">
          {{ REPORT_MODE_LABELS[row.report_mode] || row.report_mode || '-' }}
        </template>
      </el-table-column>

      <el-table-column v-if="kind === 'action'" label="输入参数" min-width="180">
        <template #default="{ row }">
          <span class="schema-summary">{{ schemaSummary(row.input_schema) }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="kind === 'action'" prop="timeout_ms" label="超时" width="100">
        <template #default="{ row }">{{ row.timeout_ms || 3000 }} ms</template>
      </el-table-column>
      <el-table-column v-if="kind === 'action'" label="回读" width="80">
        <template #default="{ row }">
          <el-tag :type="row.readback_required ? 'success' : 'info'" size="small">
            {{ row.readback_required ? '是' : '否' }}
          </el-tag>
        </template>
      </el-table-column>

      <el-table-column v-if="kind === 'event'" label="严重级别" width="110">
        <template #default="{ row }">
          <el-tag :type="severityTagType(row.severity)" size="small">
            {{ SEVERITY_LABELS[row.severity] || row.severity || '提示' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="kind === 'event'" label="数据字段" min-width="180">
        <template #default="{ row }">
          <span class="schema-summary">{{ schemaSummary(row.data_schema) }}</span>
        </template>
      </el-table-column>

      <el-table-column label="更新时间" width="170">
        <template #default="{ row }">{{ formatDateTime(getUpdatedAt(row)) }}</template>
      </el-table-column>

      <el-table-column label="操作" width="112" fixed="right">
        <template #default="{ row, $index }">
          <el-tooltip content="编辑" placement="top">
            <el-button
              link
              type="primary"
              :icon="Edit"
              aria-label="编辑点位"
              @click="openEdit(row, $index)"
            />
          </el-tooltip>
          <el-tooltip content="删除" placement="top">
            <el-button
              link
              type="danger"
              :icon="Delete"
              aria-label="删除点位"
              @click="removePoint(row, $index)"
            />
          </el-tooltip>
        </template>
      </el-table-column>

      <template #empty>
        <el-empty
          :description="keyword ? '没有匹配的点位' : `暂无${kindLabel}`"
          :image-size="72"
        />
      </template>
    </el-table>

    <el-drawer
      v-model="drawerVisible"
      :title="drawerTitle"
      size="min(600px, 96vw)"
      destroy-on-close
      @closed="resetDrawer"
    >
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-position="top"
      >
        <div class="form-grid">
          <el-form-item label="名称" prop="name">
            <el-input v-model="form.name" maxlength="64" placeholder="请输入名称" />
          </el-form-item>
          <el-form-item label="标识符" prop="identifier">
            <el-input
              v-model="form.identifier"
              maxlength="64"
              placeholder="例如 temperature"
            />
          </el-form-item>
        </div>

        <template v-if="kind === 'property'">
          <div class="form-grid">
            <el-form-item label="数据类型" prop="dataType">
              <el-select v-model="form.dataType" class="full-width">
                <el-option label="布尔值" value="bool" />
                <el-option label="整数" value="int" />
                <el-option label="浮点数" value="float" />
                <el-option label="双精度" value="double" />
                <el-option label="字符串" value="string" />
                <el-option label="枚举" value="enum" />
                <el-option label="对象" value="object" />
              </el-select>
            </el-form-item>
            <el-form-item label="访问权限">
              <el-select v-model="form.is_rw" class="full-width">
                <el-option label="只读" value="r" />
                <el-option label="只写" value="w" />
                <el-option label="读写" value="rw" />
              </el-select>
            </el-form-item>
          </div>

          <div class="form-grid">
            <el-form-item label="单位">
              <el-input v-model="form.unit" maxlength="20" placeholder="例如 °C" />
            </el-form-item>
            <el-form-item label="上报方式">
              <el-select v-model="form.report_mode" class="full-width">
                <el-option label="变化上报" value="change" />
                <el-option label="周期上报" value="period" />
                <el-option label="事件上报" value="event" />
                <el-option label="按需读取" value="on_demand" />
              </el-select>
            </el-form-item>
          </div>

          <el-form-item label="约束">
            <div class="constraint-grid">
              <el-input-number
                v-model="form.min_value"
                :controls="false"
                placeholder="最小值"
              />
              <el-input-number
                v-model="form.max_value"
                :controls="false"
                placeholder="最大值"
              />
              <el-input-number
                v-model="form.precision"
                :min="0"
                :max="12"
                controls-position="right"
                placeholder="精度"
              />
            </div>
          </el-form-item>

          <div class="switch-row">
            <el-checkbox v-model="form.required">必填</el-checkbox>
            <el-checkbox v-model="form.nullable">允许空值</el-checkbox>
          </div>

          <el-form-item label="枚举值">
            <el-input
              v-model="form.enum_values"
              type="textarea"
              :rows="2"
              placeholder='例如 ["open","closed"]'
            />
          </el-form-item>
          <el-form-item label="默认值">
            <el-input v-model="form.default_value" placeholder="可选" />
          </el-form-item>
        </template>

        <template v-else-if="kind === 'action'">
          <div class="form-grid">
            <el-form-item label="超时时间">
              <el-input-number
                v-model="form.timeout_ms"
                :min="100"
                :step="100"
                controls-position="right"
                class="full-width"
              />
            </el-form-item>
            <el-form-item label="执行后回读">
              <el-switch v-model="form.readback_required" active-text="启用" />
            </el-form-item>
          </div>
          <el-form-item label="输入 Schema">
            <el-input
              v-model="form.input_schema"
              type="textarea"
              :rows="7"
              class="code-input"
              placeholder='{"type":"object","properties":{}}'
            />
          </el-form-item>
          <el-form-item label="输出 Schema">
            <el-input
              v-model="form.output_schema"
              type="textarea"
              :rows="5"
              class="code-input"
              placeholder='{"type":"object","properties":{}}'
            />
          </el-form-item>
        </template>

        <template v-else>
          <el-form-item label="严重级别">
            <el-select v-model="form.severity" class="full-width">
              <el-option label="提示" value="info" />
              <el-option label="警告" value="warning" />
              <el-option label="严重" value="critical" />
            </el-select>
          </el-form-item>
          <el-form-item label="事件数据 Schema">
            <el-input
              v-model="form.data_schema"
              type="textarea"
              :rows="8"
              class="code-input"
              placeholder='{"type":"object","properties":{}}'
            />
          </el-form-item>
        </template>

        <el-alert
          v-if="formError"
          :title="formError"
          type="error"
          :closable="false"
          show-icon
        />
      </el-form>

      <div class="drawer-actions">
        <el-button @click="drawerVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">
          保存
        </el-button>
      </div>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { Delete, Edit, Plus, Search } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import productApi from '../../../services/api/product'
import type {
  KvAction,
  KvEvent,
  KvProperty,
  ProductModel
} from '../../../services/api/types'
import {
  POINT_KIND_LABELS,
  READ_WRITE_LABELS,
  REPORT_MODE_LABELS,
  SEVERITY_LABELS,
  cloneProductModel,
  formatDateTime,
  getErrorMessage,
  getKvId,
  getUpdatedAt,
  isApiSuccess,
  validateJsonText
} from '../types'
import type { PointKind } from '../types'

const props = defineProps<{
  kind: PointKind
  productId: number
  model: ProductModel | null
  loading: boolean
  error?: string
}>()

const emit = defineEmits<{
  changed: []
}>()

interface PointFormState {
  ID?: number
  id?: number
  name: string
  identifier: string
  dataType: string
  unit: string
  is_rw: string
  required: boolean
  nullable: boolean
  min_value: number | null
  max_value: number | null
  precision: number
  enum_values: string
  default_value: string
  report_mode: string
  input_schema: string
  output_schema: string
  timeout_ms: number
  readback_required: boolean
  severity: string
  data_schema: string
}

const keyword = ref('')
const drawerVisible = ref(false)
const drawerTitle = ref('')
const editingIndex = ref(-1)
const editingOriginal = ref<Record<string, unknown> | null>(null)
const formRef = ref<FormInstance>()
const formError = ref('')
const saving = ref(false)

const form = reactive<PointFormState>(emptyForm())

const kindLabel = computed(() => POINT_KIND_LABELS[props.kind])
const rows = computed<Array<KvProperty | KvAction | KvEvent>>(() => {
  if (!props.model) return []
  if (props.kind === 'property') return props.model.properties
  if (props.kind === 'action') return props.model.actions
  return props.model.events
})

const filteredRows = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  if (!query) return rows.value
  return rows.value.filter((row) => {
    return (
      String(row.name ?? '').toLowerCase().includes(query) ||
      String(row.identifier ?? '').toLowerCase().includes(query)
    )
  })
})

const rules: FormRules = {
  name: [{ required: true, message: '请输入名称', trigger: 'blur' }],
  identifier: [
    { required: true, message: '请输入标识符', trigger: 'blur' },
    {
      pattern: /^[A-Za-z_][A-Za-z0-9_]*$/,
      message: '仅支持字母、数字和下划线，且不能以数字开头',
      trigger: 'blur'
    }
  ],
  dataType: [{ required: true, message: '请选择数据类型', trigger: 'change' }]
}

function emptyForm(): PointFormState {
  return {
    ID: undefined,
    id: undefined,
    name: '',
    identifier: '',
    dataType: 'float',
    unit: '',
    is_rw: 'r',
    required: false,
    nullable: true,
    min_value: null,
    max_value: null,
    precision: 0,
    enum_values: '',
    default_value: '',
    report_mode: 'change',
    input_schema: '',
    output_schema: '',
    timeout_ms: 3000,
    readback_required: false,
    severity: 'info',
    data_schema: ''
  }
}

function openCreate() {
  drawerTitle.value = `新增${kindLabel.value}`
  editingIndex.value = -1
  editingOriginal.value = null
  formError.value = ''
  Object.assign(form, emptyForm())
  drawerVisible.value = true
}

function openEdit(row: KvProperty | KvAction | KvEvent, index: number) {
  drawerTitle.value = `编辑${kindLabel.value}`
  const sourceIndex = rows.value.findIndex((item) => item === row)
  editingIndex.value = sourceIndex >= 0 ? sourceIndex : index
  editingOriginal.value = { ...(row as unknown as Record<string, unknown>) }
  formError.value = ''
  Object.assign(form, emptyForm(), {
    ID: row.ID,
    id: row.id,
    name: row.name ?? '',
    identifier: row.identifier ?? ''
  })

  if (props.kind === 'property') {
    const point = row as KvProperty
    Object.assign(form, {
      dataType: point.dataType || 'float',
      unit: point.unit ?? '',
      is_rw: point.is_rw ?? 'r',
      required: Boolean(point.required),
      nullable: point.nullable !== false,
      min_value: point.min_value ?? null,
      max_value: point.max_value ?? null,
      precision: point.precision ?? 0,
      enum_values: point.enum_values ?? '',
      default_value: point.default_value ?? '',
      report_mode: point.report_mode ?? 'change'
    })
  } else if (props.kind === 'action') {
    const action = row as KvAction
    Object.assign(form, {
      input_schema: action.input_schema ?? '',
      output_schema: action.output_schema ?? '',
      timeout_ms: action.timeout_ms ?? 3000,
      readback_required: Boolean(action.readback_required)
    })
  } else {
    const event = row as KvEvent
    Object.assign(form, {
      severity: event.severity ?? 'info',
      data_schema: event.data_schema ?? ''
    })
  }

  drawerVisible.value = true
}

async function submit() {
  formError.value = ''
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid || !props.model) return

  const jsonError =
    props.kind === 'action'
      ? validateJsonText(form.input_schema) || validateJsonText(form.output_schema)
      : props.kind === 'event'
        ? validateJsonText(form.data_schema)
        : ''
  if (jsonError) {
    formError.value = jsonError
    return
  }

  const next = cloneProductModel(props.model)
  const point = buildPoint()

  if (props.kind === 'property') {
    if (editingIndex.value >= 0) {
      next.properties.splice(editingIndex.value, 1, point as KvProperty)
    } else {
      next.properties.push(point as KvProperty)
    }
  } else if (props.kind === 'action') {
    if (editingIndex.value >= 0) {
      next.actions.splice(editingIndex.value, 1, point as KvAction)
    } else {
      next.actions.push(point as KvAction)
    }
  } else if (editingIndex.value >= 0) {
    next.events.splice(editingIndex.value, 1, point as KvEvent)
  } else {
    next.events.push(point as KvEvent)
  }

  await persistModel(next, `${kindLabel.value}已保存`)
}

function buildPoint(): KvProperty | KvAction | KvEvent {
  const base = {
    ...(editingOriginal.value ?? {}),
    ID: form.ID,
    id: form.id,
    name: form.name.trim(),
    identifier: form.identifier.trim()
  }

  if (props.kind === 'property') {
    return {
      ...base,
      dataType: form.dataType,
      unit: form.unit.trim(),
      is_rw: form.is_rw,
      required: form.required,
      nullable: form.nullable,
      min_value: form.min_value,
      max_value: form.max_value,
      precision: form.precision,
      enum_values: form.enum_values.trim(),
      default_value: form.default_value.trim(),
      report_mode: form.report_mode
    } as KvProperty
  }

  if (props.kind === 'action') {
    return {
      ...base,
      input_schema: form.input_schema.trim(),
      output_schema: form.output_schema.trim(),
      timeout_ms: form.timeout_ms,
      readback_required: form.readback_required
    } as KvAction
  }

  return {
    ...base,
    severity: form.severity,
    data_schema: form.data_schema.trim()
  } as KvEvent
}

async function removePoint(
  row: KvProperty | KvAction | KvEvent,
  index: number
) {
  try {
    await ElMessageBox.confirm(
      `确定删除${kindLabel.value}“${row.name || row.identifier}”吗？`,
      '删除点位',
      {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
  } catch {
    return
  }

  if (!props.model) return
  const sourceIndex = rows.value.findIndex((item) => item === row)
  const removeIndex = sourceIndex >= 0 ? sourceIndex : index
  const next = cloneProductModel(props.model)
  if (props.kind === 'property') {
    next.properties.splice(removeIndex, 1)
  } else if (props.kind === 'action') {
    next.actions.splice(removeIndex, 1)
  } else {
    next.events.splice(removeIndex, 1)
  }
  await persistModel(next, `${kindLabel.value}已删除`)
}

async function persistModel(model: ProductModel, successMessage: string) {
  saving.value = true
  formError.value = ''
  try {
    const response = await productApi.updateProductModel(props.productId, model)
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '保存物模型失败')
    }
    ElMessage.success(successMessage)
    drawerVisible.value = false
    emit('changed')
  } catch (error) {
    formError.value = getErrorMessage(error, '保存物模型失败')
    if (!drawerVisible.value) {
      ElMessage.error(formError.value)
    }
  } finally {
    saving.value = false
  }
}

function schemaSummary(value?: string): string {
  if (!value?.trim()) return '-'
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>
    const properties = parsed.properties
    if (properties && typeof properties === 'object') {
      const keys = Object.keys(properties)
      return keys.length ? keys.slice(0, 3).join(', ') : '{}'
    }
    return '已配置'
  } catch {
    return '格式待校验'
  }
}

function severityTagType(
  severity?: string
): 'success' | 'warning' | 'danger' | 'info' {
  if (severity === 'critical') return 'danger'
  if (severity === 'warning') return 'warning'
  return 'info'
}

function resetDrawer() {
  formRef.value?.clearValidate()
  formError.value = ''
  editingIndex.value = -1
  editingOriginal.value = null
  Object.assign(form, emptyForm())
}
</script>

<style scoped>
.model-tab {
  min-width: 0;
}

.tab-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
}

.toolbar-copy {
  display: flex;
  align-items: baseline;
  gap: 10px;
  min-width: 0;
}

.toolbar-copy strong {
  color: #1f2937;
  font-size: 15px;
}

.toolbar-copy span {
  color: #64748b;
  font-size: 13px;
}

.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 10px;
}

.toolbar-search {
  width: 230px;
}

.section-alert {
  margin-bottom: 14px;
}

.model-table {
  width: 100%;
}

.point-name {
  margin-bottom: 3px;
  color: #1f2937;
  font-weight: 500;
}

.point-code {
  color: #667085;
  font-size: 12px;
}

.schema-summary {
  display: block;
  overflow: hidden;
  color: #667085;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}

.constraint-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  width: 100%;
}

.switch-row {
  display: flex;
  gap: 20px;
  margin: 2px 0 18px;
}

.full-width {
  width: 100%;
}

.code-input :deep(textarea) {
  font-family: Consolas, Monaco, 'Courier New', monospace;
  font-size: 12px;
  line-height: 1.6;
}

.drawer-actions {
  position: sticky;
  bottom: 0;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin: 24px -20px -20px;
  padding: 16px 20px;
  border-top: 1px solid #e8ecf2;
  background: #fff;
}

@media (max-width: 760px) {
  .tab-toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .toolbar-actions {
    align-items: stretch;
    flex-direction: column;
  }

  .toolbar-search {
    width: 100%;
  }

  .form-grid,
  .constraint-grid {
    grid-template-columns: 1fr;
  }
}
</style>
