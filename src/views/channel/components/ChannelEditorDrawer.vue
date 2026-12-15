<template>
  <el-drawer
    :model-value="modelValue"
    :title="channel ? '编辑通道' : '新建通道'"
    size="min(620px, 96vw)"
    destroy-on-close
    @close="close"
  >
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-position="top"
      @submit.prevent
    >
      <div class="form-grid">
        <el-form-item label="通道名称" prop="instance_name">
          <el-input v-model.trim="form.instance_name" placeholder="例如 1 号 Modbus 网关" />
        </el-form-item>
        <el-form-item label="通道标识" prop="channel_id">
          <el-input v-model.trim="form.channel_id" placeholder="例如 modbus-gateway-01" />
        </el-form-item>
      </div>

      <div class="form-grid">
        <el-form-item label="协议类型" prop="channel_type">
          <el-select v-model="form.channel_type" class="full-width" @change="applyProtocolTemplate">
            <el-option label="MQTT" value="mqtt" />
            <el-option label="Modbus TCP" value="modbus_tcp" />
            <el-option label="TCP Raw" value="tcp_raw" />
            <el-option label="TCP Frame" value="tcp_frame" />
          </el-select>
        </el-form-item>
        <el-form-item label="所属产品">
          <el-select
            v-model="form.product_id"
            class="full-width"
            clearable
            filterable
            placeholder="可选"
          >
            <el-option
              v-for="product in products"
              :key="productId(product)"
              :label="product.name"
              :value="productId(product)"
            />
          </el-select>
        </el-form-item>
      </div>

      <el-form-item label="最大连接数">
        <el-input-number
          v-model="form.max_conn"
          :min="0"
          :max="100000"
          controls-position="right"
        />
      </el-form-item>

      <el-form-item label="连接配置" prop="config">
        <div class="config-header">
          <span>JSON 配置</span>
          <el-button link type="primary" @click="applyProtocolTemplate">恢复协议模板</el-button>
        </div>
        <el-input
          v-model="form.config"
          type="textarea"
          :rows="14"
          class="code-input"
          spellcheck="false"
          placeholder="请输入有效的 JSON 配置"
        />
      </el-form-item>

      <el-alert
        v-if="configError"
        :title="configError"
        type="error"
        :closable="false"
        show-icon
      />
    </el-form>

    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button type="primary" :loading="saving" @click="save">
        {{ channel ? '保存修改' : '创建通道' }}
      </el-button>
    </template>
  </el-drawer>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import channelApi from '../../../services/api/channel'
import productApi from '../../../services/api/product'
import type {
  ChannelInstance,
  ChannelInstanceInput,
  Product
} from '../../../services/api/types'
import {
  assertSuccess,
  channelId,
  extractArray,
  formatJson,
  getErrorMessage
} from '../../runtime/status'

const props = defineProps<{
  modelValue: boolean
  channel?: ChannelInstance | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: [channel: ChannelInstance]
}>()

interface ChannelForm {
  channel_id: string
  instance_name: string
  channel_type: string
  product_id?: number
  max_conn: number
  config: string
}

const templates: Record<string, Record<string, unknown>> = {
  mqtt: {
    broker: 'tcp://127.0.0.1:1883',
    clientId: 'kv-iot-channel',
    username: '',
    password: '',
    defaultSubscribeQoS: 1,
    inboundQueueSize: 10000
  },
  modbus_tcp: {
    host: '127.0.0.1',
    port: 502,
    timeoutMs: 3000,
    pollIntervalMs: 3000,
    pollGroups: {
      fast: 1000,
      slow: 5000
    }
  },
  tcp_raw: {
    host: '127.0.0.1',
    port: 9000,
    timeoutMs: 3000,
    responseMode: 'chunk',
    pollIntervalMs: 3000
  },
  tcp_frame: {
    host: '127.0.0.1',
    port: 9001,
    timeoutMs: 3000,
    pollIntervalMs: 3000,
    framing: {
      type: 'fixed',
      size: 8
    }
  }
}

const formRef = ref<FormInstance>()
const saving = ref(false)
const configError = ref('')
const products = ref<Product[]>([])
const form = reactive<ChannelForm>(emptyForm())

const rules: FormRules = {
  channel_id: [{ required: true, message: '请输入通道标识', trigger: 'blur' }],
  instance_name: [{ required: true, message: '请输入通道名称', trigger: 'blur' }],
  channel_type: [{ required: true, message: '请选择协议类型', trigger: 'change' }],
  config: [{ required: true, message: '请输入连接配置', trigger: 'blur' }]
}

function emptyForm(): ChannelForm {
  return {
    channel_id: '',
    instance_name: '',
    channel_type: 'modbus_tcp',
    product_id: undefined,
    max_conn: 100,
    config: JSON.stringify(templates.modbus_tcp, null, 2)
  }
}

function productId(product: Product): number {
  return product.ID || product.id || 0
}

function resetForm(): void {
  const channel = props.channel
  Object.assign(
    form,
    channel
      ? {
          channel_id: channel.channel_id || '',
          instance_name: channel.instance_name || '',
          channel_type: channel.channel_type || 'modbus_tcp',
          product_id: channel.product_id,
          max_conn: channel.max_conn ?? 100,
          config: formatJson(channel.config)
        }
      : emptyForm()
  )
  configError.value = ''
  formRef.value?.clearValidate()
}

function applyProtocolTemplate(): void {
  const template = templates[form.channel_type] || templates.modbus_tcp
  form.config = JSON.stringify(template, null, 2)
  configError.value = ''
}

function parseConfig(): Record<string, unknown> | null {
  try {
    const value = JSON.parse(form.config) as unknown
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      configError.value = '连接配置必须是 JSON 对象'
      return null
    }
    configError.value = ''
    return value as Record<string, unknown>
  } catch (error) {
    configError.value = error instanceof Error ? error.message : '连接配置不是有效 JSON'
    return null
  }
}

async function loadProducts(): Promise<void> {
  try {
    products.value = extractArray(assertSuccess(await productApi.getAllProduct()))
  } catch {
    products.value = []
  }
}

async function save(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  const config = parseConfig()
  if (!valid || !config) return

  saving.value = true
  try {
    const payload: ChannelInstanceInput = {
      channel_id: form.channel_id,
      instance_name: form.instance_name,
      channel_type: form.channel_type,
      product_id: form.product_id,
      config: JSON.stringify(config),
      status: props.channel?.status ?? 0,
      max_conn: form.max_conn,
      running_port: props.channel?.running_port || '',
      current_conn: props.channel?.current_conn || 0
    }
    const response = props.channel
      ? await channelApi.update(channelId(props.channel), payload)
      : await channelApi.create(payload)
    const saved = assertSuccess(response)
    ElMessage.success(props.channel ? '通道已更新' : '通道已创建')
    emit('saved', saved)
    close()
  } catch (error) {
    ElMessage.error(getErrorMessage(error))
  } finally {
    saving.value = false
  }
}

function close(): void {
  if (saving.value) return
  emit('update:modelValue', false)
}

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    resetForm()
    void loadProducts()
  }
)
</script>

<style scoped>
.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}

.full-width {
  width: 100%;
}

.config-header {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  color: #64748b;
  font-size: 12px;
}

.code-input :deep(textarea) {
  font-family: Consolas, Monaco, 'Courier New', monospace;
  font-size: 12px;
  line-height: 1.65;
}

@media (max-width: 680px) {
  .form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
