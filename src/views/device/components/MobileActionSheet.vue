<template>
  <el-drawer
    :model-value="modelValue"
    direction="btt"
    size="92dvh"
    :with-header="false"
    class="mobile-action-drawer"
    @update:model-value="emit('update:modelValue', $event)"
    @closed="reset"
  >
    <div v-if="action" class="action-sheet">
      <header class="sheet-header">
        <div>
          <span class="sheet-kicker">执行动作</span>
          <h2>{{ action.name || action.identifier }}</h2>
          <code>{{ action.identifier }}</code>
        </div>
        <button class="icon-button" type="button" aria-label="关闭" @click="close">
          <el-icon><Close /></el-icon>
        </button>
      </header>

      <main class="sheet-body">
        <div v-if="!online" class="offline-notice">
          <el-icon><Warning /></el-icon>
          <span>设备当前离线，指令可能无法送达。</span>
        </div>

        <div v-if="fields.length" class="field-list">
          <label v-for="field in fields" :key="field.name" class="field">
            <span class="field-label">
              {{ field.title }}
              <em v-if="field.required">必填</em>
            </span>
            <span v-if="field.description" class="field-description">
              {{ field.description }}
            </span>

            <el-select
              v-if="field.enumValues.length"
              v-model="formValues[field.name]"
              class="control"
              placeholder="请选择"
            >
              <el-option
                v-for="option in field.enumValues"
                :key="String(option)"
                :label="String(option)"
                :value="option"
              />
            </el-select>

            <el-switch
              v-else-if="field.kind === 'boolean'"
              v-model="formValues[field.name]"
              inline-prompt
              active-text="开"
              inactive-text="关"
            />

            <el-input-number
              v-else-if="field.kind === 'number'"
              v-model="formValues[field.name]"
              class="control"
              :min="field.minimum"
              :max="field.maximum"
              :step="field.step || 1"
              controls-position="right"
            />

            <el-input
              v-else-if="field.kind === 'json'"
              v-model="formValues[field.name]"
              class="control json-input"
              type="textarea"
              :rows="4"
              spellcheck="false"
              placeholder="JSON"
            />

            <el-input
              v-else
              v-model="formValues[field.name]"
              class="control"
              :placeholder="field.placeholder || '请输入'"
            />
          </label>
        </div>
        <div v-else class="empty-form">
          <el-icon><Select /></el-icon>
          <span>该动作无需输入参数</span>
        </div>

        <div v-if="formError" class="result-panel result-error">
          <strong>提交失败</strong>
          <span>{{ formError }}</span>
        </div>

        <div v-if="commandResult" class="result-panel" :class="resultClass">
          <div class="result-heading">
            <strong>{{ commandStatusMeta(commandResult.status).label }}</strong>
            <span v-if="commandResult.request_id">{{ shortRequestId }}</span>
          </div>
          <span v-if="isPending">正在等待设备回执，请保持页面打开。</span>
          <span v-else>{{ resultMessage }}</span>
          <code v-if="resultDetail">{{ resultDetail }}</code>
        </div>
      </main>

      <footer class="sheet-footer">
        <button class="secondary-button" type="button" @click="close">取消</button>
        <button
          class="primary-button"
          type="button"
          :disabled="submitting || !online"
          @click="submit"
        >
          <el-icon v-if="submitting" class="is-loading"><Loading /></el-icon>
          <el-icon v-else><Promotion /></el-icon>
          {{ submitting ? '正在执行' : '确认执行' }}
        </button>
      </footer>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  Close,
  Loading,
  Promotion,
  Select,
  Warning
} from '@element-plus/icons-vue'
import deviceShareApi from '../../../services/api/deviceShare'
import type {
  CommandResult,
  PublicDeviceAction
} from '../../../services/api/types'
import {
  assertSuccess,
  commandStatusMeta,
  formatValue,
  getErrorMessage
} from '../../runtime/status'

interface SchemaField {
  name: string
  title: string
  description: string
  kind: 'string' | 'number' | 'boolean' | 'json'
  required: boolean
  minimum?: number
  maximum?: number
  step?: number
  placeholder?: string
  enumValues: unknown[]
}

const props = defineProps<{
  modelValue: boolean
  action: PublicDeviceAction | null
  deviceId: number
  token: string
  online: boolean
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: boolean): void
  (event: 'completed', result: CommandResult): void
}>()

const fields = ref<SchemaField[]>([])
const formValues = reactive<Record<string, any>>({})
const formError = ref('')
const submitting = ref(false)
const commandResult = ref<CommandResult | null>(null)

const isPending = computed(() => {
  const status = commandResult.value?.status
  return status === 'pending' || status === 'running'
})
const shortRequestId = computed(() => {
  const value = commandResult.value?.request_id || ''
  return value.length > 18 ? `${value.slice(0, 18)}...` : value
})
const resultMessage = computed(() => {
  const result = commandResult.value
  if (!result) return ''
  if (result.error || result.error_message) return result.error || result.error_message || ''
  if (result.result !== undefined && result.result !== null) {
    return formatValue(result.result)
  }
  return result.status === 'succeeded' ? '设备已确认执行。' : '动作执行未完成。'
})
const resultDetail = computed(() => {
  const result = commandResult.value?.result
  if (!result || typeof result !== 'object') return ''
  const record = result as Record<string, unknown>
  const point = record.point_identifier
  const channel = record.channel_id
  if (!point && !channel) return ''
  return [point, channel ? `通道 ${channel}` : ''].filter(Boolean).join(' · ')
})
const resultClass = computed(() => {
  const status = commandResult.value?.status
  if (status === 'succeeded') return 'result-success'
  if (status === 'failed' || status === 'timeout') return 'result-error'
  return 'result-pending'
})

watch(
  () => [props.action, props.modelValue] as const,
  ([action, visible]) => {
    if (visible && action) {
      prepareForm(action)
    }
  },
  { immediate: true }
)

function prepareForm(action: PublicDeviceAction): void {
  formError.value = ''
  commandResult.value = null
  fields.value = parseFields(action.input_schema)
  for (const key of Object.keys(formValues)) {
    delete formValues[key]
  }
  for (const field of fields.value) {
    formValues[field.name] = field.enumValues.length
      ? field.enumValues[0]
      : field.kind === 'boolean'
        ? false
        : field.kind === 'json'
          ? '{}'
          : undefined
  }
}

function parseFields(raw?: string): SchemaField[] {
  if (!raw) return []
  try {
    const schema = JSON.parse(raw) as Record<string, unknown>
    const properties = recordValue(schema.properties)
    const required = new Set(
      Array.isArray(schema.required)
        ? schema.required.filter((value): value is string => typeof value === 'string')
        : []
    )
    return Object.entries(properties).map(([name, rawProperty]) => {
      const property = recordValue(rawProperty)
      const type = typeof property.type === 'string' ? property.type : 'string'
      const enumValues = Array.isArray(property.enum) ? property.enum : []
      const hasDefault = property.default !== undefined
      const hasConst = property.const !== undefined
      const field: SchemaField = {
        name,
        title:
          typeof property.title === 'string' && property.title
            ? property.title
            : name,
        description:
          typeof property.description === 'string' ? property.description : '',
        kind:
          type === 'boolean'
            ? 'boolean'
            : type === 'number' || type === 'integer'
              ? 'number'
              : type === 'object' || type === 'array'
                ? 'json'
                : 'string',
        required: required.has(name),
        enumValues
      }
      if (typeof property.minimum === 'number') field.minimum = property.minimum
      if (typeof property.maximum === 'number') field.maximum = property.maximum
      if (typeof property.multipleOf === 'number') field.step = property.multipleOf
      if (typeof property.placeholder === 'string') {
        field.placeholder = property.placeholder
      }
      if (hasConst || hasDefault) {
        const initial = hasConst ? property.const : property.default
        queueMicrotask(() => {
          formValues[name] =
            field.kind === 'json' ? JSON.stringify(initial ?? {}) : initial
        })
      }
      return field
    })
  } catch {
    return []
  }
}

function recordValue(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function buildInput(): Record<string, unknown> | null {
  const input: Record<string, unknown> = {}
  for (const field of fields.value) {
    const value = formValues[field.name]
    if (
      field.required &&
      (value === undefined || value === null || value === '')
    ) {
      formError.value = `请填写「${field.title}」`
      return null
    }
    if (value === undefined || value === '') continue
    if (field.kind === 'json') {
      try {
        input[field.name] = JSON.parse(String(value))
      } catch {
        formError.value = `「${field.title}」必须是合法 JSON`
        return null
      }
      continue
    }
    if (field.kind === 'number') {
      const numeric = Number(value)
      if (!Number.isFinite(numeric)) {
        formError.value = `「${field.title}」必须是数字`
        return null
      }
      input[field.name] = numeric
      continue
    }
    input[field.name] = value
  }
  formError.value = ''
  return input
}

async function submit(): Promise<void> {
  if (!props.action || !props.token || submitting.value) return
  const input = buildInput()
  if (!input) return
  submitting.value = true
  formError.value = ''
  commandResult.value = null
  try {
    const accepted = assertSuccess(
      await deviceShareApi.execute(
        props.deviceId,
        props.token,
        props.action.identifier,
        input
      )
    )
    commandResult.value = accepted
    const completed = await waitForCompletion(accepted)
    commandResult.value = completed
    emit('completed', completed)
  } catch (error) {
    formError.value = getErrorMessage(error)
  } finally {
    submitting.value = false
  }
}

async function waitForCompletion(initial: CommandResult): Promise<CommandResult> {
  let current = initial
  const timeoutMs = Math.max(props.action?.timeout_ms || 3000, 3000)
  const deadline = Date.now() + timeoutMs + 10000
  while (
    props.modelValue &&
    (current.status === 'pending' || current.status === 'running') &&
    Date.now() < deadline
  ) {
    await delay(650)
    current = assertSuccess(
      await deviceShareApi.getCommand(
        props.deviceId,
        props.token,
        current.request_id
      )
    )
    commandResult.value = current
  }
  return current
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function close(): void {
  emit('update:modelValue', false)
}

function reset(): void {
  formError.value = ''
  commandResult.value = null
  submitting.value = false
}
</script>

<style scoped>
.action-sheet {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  color: #172033;
}

.sheet-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 2px 4px 18px;
  border-bottom: 1px solid #e7ebf0;
}

.sheet-kicker {
  color: #64748b;
  font-size: 12px;
}

.sheet-header h2 {
  margin: 4px 0 5px;
  font-size: 21px;
  line-height: 1.3;
  font-weight: 650;
}

.sheet-header code {
  color: #64748b;
  font-size: 12px;
}

.icon-button {
  display: grid;
  flex: none;
  width: 36px;
  height: 36px;
  padding: 0;
  place-items: center;
  border: 1px solid #dbe2ea;
  border-radius: 50%;
  color: #475569;
  background: #fff;
  cursor: pointer;
}

.sheet-body {
  flex: 1;
  padding: 20px 4px;
  overflow-y: auto;
}

.offline-notice {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  margin-bottom: 18px;
  border: 1px solid #f2d3a7;
  border-radius: 8px;
  color: #8a4b00;
  background: #fff9ef;
  font-size: 13px;
}

.field-list {
  display: grid;
  gap: 18px;
}

.field {
  display: grid;
  gap: 8px;
}

.field-label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 550;
}

.field-label em {
  padding: 1px 6px;
  border-radius: 999px;
  color: #a34d00;
  background: #fff2df;
  font-size: 10px;
  font-style: normal;
  font-weight: 500;
}

.field-description {
  color: #64748b;
  font-size: 12px;
  line-height: 1.5;
}

.control {
  width: 100%;
}

.json-input :deep(textarea) {
  font-family: "JetBrains Mono", Consolas, Monaco, monospace;
  font-size: 12px;
  line-height: 1.6;
}

.empty-form {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 150px;
  color: #64748b;
  font-size: 13px;
}

.result-panel {
  display: grid;
  gap: 6px;
  padding: 13px 14px;
  margin-top: 18px;
  border: 1px solid #dbe2ea;
  border-radius: 8px;
  color: #334155;
  background: #f8fafc;
  font-size: 13px;
  line-height: 1.5;
}

.result-panel code {
  overflow-wrap: anywhere;
  color: #475569;
  font-size: 11px;
}

.result-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.result-heading span {
  color: #64748b;
  font: 11px/1.4 Consolas, Monaco, monospace;
}

.result-success {
  border-color: #b9e5cc;
  background: #f0fbf5;
}

.result-error {
  border-color: #f1c4c4;
  background: #fff5f5;
}

.result-pending {
  border-color: #c7d8f4;
  background: #f4f8ff;
}

.sheet-footer {
  display: grid;
  grid-template-columns: 1fr 1.5fr;
  gap: 10px;
  padding: 14px 4px calc(14px + env(safe-area-inset-bottom));
  border-top: 1px solid #e7ebf0;
  background: #fff;
}

.primary-button,
.secondary-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  min-height: 46px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.primary-button {
  border: 1px solid #166534;
  color: #fff;
  background: #166534;
}

.primary-button:disabled {
  border-color: #94a3b8;
  background: #94a3b8;
  cursor: not-allowed;
}

.secondary-button {
  border: 1px solid #d6dde6;
  color: #334155;
  background: #fff;
}
</style>

<style>
.mobile-action-drawer {
  max-width: 560px;
  margin: 0 auto;
  border-radius: 16px 16px 0 0;
}

.mobile-action-drawer .el-drawer__body {
  padding: 19px 20px 0;
}
</style>
