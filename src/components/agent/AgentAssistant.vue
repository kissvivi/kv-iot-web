<template>
  <button
    v-if="canUseAgent"
    type="button"
    class="agent-trigger"
    aria-label="打开 Agent 配置助手"
    @click="open"
  >
    <el-icon><MagicStick /></el-icon>
    <span>配置助手</span>
    <span v-if="plan" class="agent-status-dot" />
  </button>

  <el-dialog
    v-model="visible"
    :modal="false"
    :show-close="false"
    :close-on-click-modal="false"
    :close-on-press-escape="true"
    width="min(680px, 96vw)"
    append-to-body
    class="agent-floating-dialog"
    modal-class="agent-dialog-overlay"
    draggable
    destroy-on-close
  >
    <template #header>
      <header class="agent-header">
        <div>
          <div class="agent-title">
            <span class="agent-mark">AI</span>
            <strong>配置助手</strong>
          </div>
          <p>{{ assistantDescription }}</p>
        </div>
        <div class="agent-header-actions" @pointerdown.stop @mousedown.stop>
          <el-tooltip v-if="canManage" content="API 与模型设置" placement="bottom">
            <el-button
              circle
              :icon="Setting"
              aria-label="打开 Agent 设置"
              @click="openSettings"
            />
          </el-tooltip>
          <el-tooltip content="新建任务" placement="bottom">
            <el-button
              circle
              :icon="Plus"
              aria-label="新建 Agent 任务"
              @click="newSession"
            />
          </el-tooltip>
          <el-tooltip content="关闭" placement="bottom">
            <el-button
              circle
              :icon="Close"
              aria-label="关闭 Agent 助手"
              @click="visible = false"
            />
          </el-tooltip>
        </div>
      </header>
    </template>

    <div class="agent-shell">
      <div class="context-row">
        <span class="context-label">当前页面</span>
        <span class="context-value">{{ contextLabel }}</span>
        <el-tag v-if="isPwmContext" size="small" effect="plain" type="success">
          PWM
        </el-tag>
        <el-tag v-else-if="plan" size="small" effect="plain" type="success">
          草案 v{{ plan.version }}
        </el-tag>
      </div>

      <el-tabs v-if="plan && !isPwmContext" v-model="activeTab" class="agent-tabs" stretch>
        <el-tab-pane label="对话" name="chat" />
        <el-tab-pane label="配置草案" name="plan" />
      </el-tabs>

      <section v-show="activeTab === 'chat'" class="agent-body">
        <el-scrollbar ref="scrollRef" class="message-scroll">
          <div v-if="messages.length === 0 && documents.length === 0" class="agent-empty">
            <div class="empty-icon">
              <el-icon><MagicStick /></el-icon>
            </div>
            <strong>{{ isPwmContext ? '描述要生成的模型或工厂布局' : '描述要创建的产品或设备' }}</strong>
            <p>
              {{
                isPwmContext
                  ? '生成结果会自动应用到当前 PWM 工作台并执行编译预览。'
                  : '也可以先上传寄存器表、设备清单或协议文档。'
              }}
            </p>
            <div class="prompt-list">
              <button
                v-for="prompt in quickPrompts"
                :key="prompt"
                type="button"
                @click="usePrompt(prompt)"
              >
                {{ prompt }}
              </button>
            </div>
          </div>

          <div v-if="documents.length" class="document-list">
            <article
              v-for="document in documents"
              :key="documentId(document)"
              class="document-card"
            >
              <el-icon class="document-icon"><Document /></el-icon>
              <div class="document-copy">
                <strong>{{ document.original_name }}</strong>
                <span>{{ formatSize(document.size_bytes) }} · {{ documentStatus(document) }}</span>
              </div>
              <el-tooltip
                v-if="document.error_message"
                :content="document.error_message"
                placement="top"
              >
                <el-tag type="danger" size="small">解析失败</el-tag>
              </el-tooltip>
              <el-tag v-else-if="document.status === 'ready'" type="success" size="small">
                已解析
              </el-tag>
            </article>
          </div>

          <div
            v-for="(message, index) in messages"
            :key="messageKey(message, index)"
            class="message-row"
            :class="message.role"
          >
            <div class="message-avatar">{{ message.role === 'user' ? userInitial : 'AI' }}</div>
            <div class="message-bubble">
              <details
                v-if="message.role === 'assistant' && message.thinking?.length"
                class="thinking-block"
                open
              >
                <summary>
                  <span>思考记录</span>
                  <small>{{ message.thinking.length }} 步</small>
                </summary>
                <ol>
                  <li v-for="step in message.thinking" :key="step">{{ step }}</li>
                </ol>
              </details>
              <div class="message-text">{{ message.content }}</div>
            </div>
          </div>

          <div v-if="busy" class="message-row assistant">
            <div class="message-avatar">AI</div>
            <div class="message-bubble typing">
              <span class="typing-label">
                {{ isPwmContext ? '正在生成并编译 PWM 内容' : '正在分析配置要求' }}
              </span>
              <span class="typing-dot" />
              <span class="typing-dot" />
              <span class="typing-dot" />
            </div>
          </div>
        </el-scrollbar>

        <div v-if="errorMessage" class="agent-error">
          <el-icon><Warning /></el-icon>
          <span>{{ errorMessage }}</span>
        </div>

        <footer class="composer">
          <div class="composer-toolbar">
            <input
              ref="fileInputRef"
              type="file"
              class="hidden-file"
              accept=".pdf,.docx,.xlsx,.csv,.md,.markdown,.txt,.json"
              @change="handleFileChange"
            />
            <el-button
              text
              :icon="UploadFilled"
              :loading="uploading"
              @click="chooseFile"
            >
              {{ uploading ? '正在解析' : '上传资料' }}
            </el-button>
            <span class="composer-hint">支持 PDF / DOCX / XLSX / CSV / 文本</span>
          </div>
          <div class="composer-input">
            <el-input
              v-model="draftMessage"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 6 }"
              resize="none"
              maxlength="4000"
              :placeholder="composerPlaceholder"
              @keydown.enter.exact.prevent="sendMessage"
            />
            <el-button
              type="primary"
              :icon="Promotion"
              :loading="sending"
              :disabled="!draftMessage.trim() || busy"
              @click="sendMessage"
            >
              {{
                isPwmContext
                  ? pwmDocumentType === 'scene_layout'
                    ? '生成布局'
                    : '生成模型'
                  : '生成草案'
              }}
            </el-button>
          </div>
        </footer>
      </section>

      <section v-if="plan && !isPwmContext" v-show="activeTab === 'plan'" class="plan-body">
        <el-scrollbar class="plan-scroll">
          <div class="plan-summary">
            <div>
              <span class="eyebrow">配置草案</span>
              <h3>{{ plan.plan.product.name }}</h3>
              <code>{{ plan.plan.product.product_key }}</code>
            </div>
            <el-tag :type="planStatusType" effect="light">{{ planStatusLabel }}</el-tag>
          </div>

          <div class="plan-metrics">
            <span><strong>{{ pointCount }}</strong> 点位</span>
            <span><strong>{{ plan.plan.profile.bindings.length }}</strong> 绑定</span>
            <span><strong>{{ plan.plan.devices.length }}</strong> 设备</span>
            <span><strong>{{ protocolLabel }}</strong> 协议</span>
          </div>

          <el-alert
            v-if="plan.plan.questions?.length"
            type="warning"
            :closable="false"
            show-icon
            title="还需要补充信息"
          >
            <template #default>
              <ul class="plan-list">
                <li v-for="question in plan.plan.questions" :key="question">{{ question }}</li>
              </ul>
            </template>
          </el-alert>

          <el-alert
            v-if="plan.validation.errors?.length"
            type="error"
            :closable="false"
            show-icon
            title="存在阻塞问题"
          >
            <template #default>
              <ul class="plan-list">
                <li v-for="item in plan.validation.errors" :key="item">{{ item }}</li>
              </ul>
            </template>
          </el-alert>

          <el-alert
            v-if="plan.validation.warnings?.length || plan.plan.warnings?.length"
            type="warning"
            :closable="false"
            show-icon
            title="请确认以下提示"
          >
            <template #default>
              <ul class="plan-list">
                <li v-for="item in warnings" :key="item">{{ item }}</li>
              </ul>
            </template>
          </el-alert>

          <section class="plan-section">
            <h4>产品信息</h4>
            <el-descriptions :column="1" border size="small">
              <el-descriptions-item label="产品名称">
                {{ plan.plan.product.name }}
              </el-descriptions-item>
              <el-descriptions-item label="产品标识">
                {{ plan.plan.product.product_key }}
              </el-descriptions-item>
              <el-descriptions-item label="产品描述">
                {{ plan.plan.product.desc || '-' }}
              </el-descriptions-item>
            </el-descriptions>
          </section>

          <section class="plan-section">
            <h4>物模型与协议点位</h4>
            <el-table :data="plan.plan.model.properties" size="small">
              <el-table-column prop="name" label="属性" min-width="110" />
              <el-table-column prop="identifier" label="标识符" min-width="140">
                <template #default="{ row }">
                  <code>{{ row.identifier }}</code>
                </template>
              </el-table-column>
              <el-table-column prop="dataType" label="类型" width="90" />
              <el-table-column prop="unit" label="单位" width="80" />
              <el-table-column label="协议绑定" min-width="150">
                <template #default="{ row }">
                  <span class="binding-summary">{{ bindingFor(row.identifier) }}</span>
                </template>
              </el-table-column>
            </el-table>
          </section>

          <section v-if="plan.plan.devices.length" class="plan-section">
            <h4>设备</h4>
            <el-table :data="plan.plan.devices" size="small">
              <el-table-column prop="name" label="设备名称" min-width="130" />
              <el-table-column prop="device_no" label="设备编号" min-width="150" />
              <el-table-column label="覆盖配置" min-width="160">
                <template #default="{ row }">
                  {{ Object.keys(row.binding_overrides || {}).length }} 项
                </template>
              </el-table-column>
            </el-table>
          </section>

          <section v-if="applyResult" class="apply-result">
            <el-icon><CircleCheck /></el-icon>
            <div>
              <strong>配置已创建</strong>
              <p>
                产品 ID {{ applyResult.product_id }}，协议版本 ID
                {{ applyResult.profile_id }}，设备 {{ applyResult.device_ids?.length || 0 }} 台。
              </p>
            </div>
          </section>
        </el-scrollbar>

        <footer class="plan-footer">
          <el-button @click="activeTab = 'chat'">继续对话</el-button>
          <el-button
            type="primary"
            :loading="applying"
            :disabled="!canApply"
            @click="confirmApply"
          >
            {{ applyResult ? '已创建' : '确认并创建' }}
          </el-button>
        </footer>
      </section>
    </div>
  </el-dialog>

  <el-dialog
    v-model="settingsVisible"
    title="Agent 模型配置"
    width="min(560px, 94vw)"
    append-to-body
    destroy-on-close
  >
    <div v-loading="settingsLoading" class="settings-shell">
      <div class="settings-status">
        <div>
          <span>当前 API Key</span>
          <strong>{{ settings?.api_key_masked || '未配置' }}</strong>
        </div>
        <el-tag :type="settings?.has_api_key ? 'success' : 'warning'" effect="light">
          {{ settings?.has_api_key ? '已配置' : '待配置' }}
        </el-tag>
      </div>

      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="密钥由服务端使用 AES-256-GCM 加密保存，保存后前端无法读取明文。"
      />

      <el-form label-position="top" class="settings-form" @submit.prevent>
        <el-form-item label="大模型供应商">
          <el-input :model-value="settingsForm.provider" disabled />
        </el-form-item>
        <el-form-item label="Base URL">
          <el-input
            v-model="settingsForm.base_url"
            placeholder="https://api.deepseek.com"
          />
        </el-form-item>
        <div class="settings-grid">
          <el-form-item label="默认模型">
            <el-input v-model="settingsForm.model" placeholder="deepseek-flash" />
          </el-form-item>
          <el-form-item label="复杂任务模型">
            <el-input
              v-model="settingsForm.escalation_model"
              placeholder="deepseek-v4-pro"
            />
          </el-form-item>
        </div>
        <el-form-item label="DeepSeek API Key">
          <el-input
            v-model="settingsForm.api_key"
            type="password"
            show-password
            autocomplete="new-password"
            :placeholder="settings?.has_api_key ? '已配置，输入新 Key 可替换' : '请输入 DeepSeek API Key'"
          />
        </el-form-item>
        <el-checkbox v-model="settingsForm.clear_api_key">
          清空已保存的 API Key
        </el-checkbox>
      </el-form>
    </div>
    <template #footer>
      <el-button @click="settingsVisible = false">取消</el-button>
      <el-button type="primary" :loading="settingsSaving" @click="saveSettings">
        保存设置
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  CircleCheck,
  Close,
  Document,
  MagicStick,
  Plus,
  Promotion,
  Setting,
  UploadFilled,
  Warning
} from '@element-plus/icons-vue'
import agentApi from '../../services/api/agent'
import pwmApi from '../../services/api/pwm'
import type {
  AgentDocument,
  AgentMessage,
  AgentPlan,
  AgentSettings,
  AgentSession,
  PwmGenerationResponse
} from '../../services/api/agent'
import { useStore } from 'vuex'
import type { PwmCurrentDocument } from '../../store'

const route = useRoute()
const store = useStore()
const visible = ref(false)
const activeTab = ref<'chat' | 'plan'>('chat')
const sessionId = ref(0)
const activeStorageKey = ref('')
const messages = ref<AgentMessage[]>([])
const documents = ref<AgentDocument[]>([])
const plan = ref<AgentPlan>()
const draftMessage = ref('')
const sending = ref(false)
const uploading = ref(false)
const applying = ref(false)
const settingsVisible = ref(false)
const settingsLoading = ref(false)
const settingsSaving = ref(false)
const settings = ref<AgentSettings>()
const errorMessage = ref('')
const fileInputRef = ref<HTMLInputElement>()
const scrollRef = ref<{ setScrollTop: (value: number) => void }>()
const settingsForm = reactive({
  provider: 'deepseek',
  base_url: 'https://api.deepseek.com',
  model: 'deepseek-flash',
  escalation_model: 'deepseek-v4-pro',
  api_key: '',
  clear_api_key: false
})

const userInitial = computed(() => (store.getters.getUsername || 'U').slice(0, 1).toUpperCase())
const canManage = computed(() => store.getters.can('agent:admin'))
const canUseAgent = computed(
  () => store.getters.can('agent:read') || store.getters.can('agent:write')
)
const isPwmContext = computed(
  () =>
    route.path.startsWith('/layout/twin/modeler') ||
    route.path.startsWith('/layout/twin/scene')
)
const pwmDocumentType = computed<'asset_model' | 'scene_layout'>(() =>
  route.path.startsWith('/layout/twin/scene') ? 'scene_layout' : 'asset_model'
)
const sessionStorageKey = computed(() =>
  isPwmContext.value
    ? `kv-agent-pwm-session-${pwmDocumentType.value}`
    : 'kv-agent-session-id'
)
const quickPrompts = computed(() =>
  isPwmContext.value
    ? pwmDocumentType.value === 'scene_layout'
      ? [
          '布置一个机加工车间，包含加工中心、输送线和冷水机组',
          '创建一条生产线，放置加工中心、输送线和仓储货架'
        ]
      : [
          '生成一台 3000×2400×2900 的加工中心，带 Modbus TCP 接口和主轴运行',
          '生成一台自动平移门，包含门控器接口和门状态监听',
          '生成一台 1100×900×2100 的乘客电梯，包含楼层和门状态监听'
        ]
    : [
        '创建一个 Modbus TCP 温湿度传感器产品',
        '创建一个 MQTT 设备并配置温度上报',
        '根据协议资料生成产品配置草案'
      ]
)
const assistantDescription = computed(() =>
  isPwmContext.value
    ? pwmDocumentType.value === 'scene_layout'
      ? '用自然语言生成工厂三维布局并应用到场景建模页'
      : '用自然语言生成物理世界模型并应用到 PWM 工作台'
    : '通过自然语言或设备资料生成配置草案'
)
const composerPlaceholder = computed(() =>
  isPwmContext.value
    ? pwmDocumentType.value === 'scene_layout'
      ? '例如：布置一个机加工车间，包含加工中心、输送线和冷水机组'
      : '例如：生成一台 2600×2200×2800 的加工中心，带 Modbus TCP 接口'
    : '例如：按寄存器表创建一个 Modbus TCP 温湿度传感器产品'
)
const context = computed(() => {
  const productMatch = route.path.match(/^\/layout\/product\/(\d+)/)
  if (productMatch) {
    return {
      route: route.path,
      entity_type: 'product',
      entity_id: Number(productMatch[1]),
      entity_name: String(route.meta.title || '产品'),
      selected_tab: ''
    }
  }
  const deviceMatch = route.path.match(/^\/layout\/device\/(\d+)/)
  if (deviceMatch) {
    return {
      route: route.path,
      entity_type: 'device',
      entity_id: Number(deviceMatch[1]),
      entity_name: String(route.meta.title || '设备'),
      selected_tab: ''
    }
  }
  return {
    route: route.path,
    entity_type: 'page',
    entity_id: 0,
    entity_name: String(route.meta.title || '物联网平台'),
    selected_tab: ''
  }
})
const contextLabel = computed(() => {
  if (context.value.entity_type === 'product') return `产品 #${context.value.entity_id}`
  if (context.value.entity_type === 'device') return `设备 #${context.value.entity_id}`
  return String(route.meta.title || '物联网平台')
})
const busy = computed(() => sending.value || uploading.value)
const pointCount = computed(() => {
  if (!plan.value) return 0
  return (
    plan.value.plan.model.properties.length +
    plan.value.plan.model.actions.length +
    plan.value.plan.model.events.length
  )
})
const protocolLabel = computed(() => {
  const value = plan.value?.plan.profile.protocol_type
  if (value === 'modbus_tcp') return 'Modbus TCP'
  if (value === 'mqtt') return 'MQTT'
  return value || '-'
})
const warnings = computed(() => {
  return Array.from(new Set([
    ...(plan.value?.plan.warnings || []),
    ...(plan.value?.validation.warnings || [])
  ]))
})
const planStatusLabel = computed(() => {
  switch (plan.value?.status) {
    case 'ready':
      return '待确认'
    case 'applying':
      return '正在创建'
    case 'succeeded':
      return '已创建'
    case 'failed':
      return '创建失败'
    default:
      return '需要补充'
  }
})
const planStatusType = computed(() => {
  switch (plan.value?.status) {
    case 'ready':
      return 'success'
    case 'applying':
      return 'warning'
    case 'succeeded':
      return 'success'
    case 'failed':
      return 'danger'
    default:
      return 'warning'
  }
})
const applyResult = computed(() => {
  return (plan.value?.result || undefined) as
    | { product_id?: number; profile_id?: number; device_ids?: number[] }
    | undefined
})
const canApply = computed(() => {
  return Boolean(
    plan.value &&
      plan.value.status === 'ready' &&
      plan.value.validation.valid &&
      !(plan.value.plan.questions || []).length &&
      !applying.value &&
      !applyResult.value
  )
})

watch([visible, sessionStorageKey], async ([open, key]) => {
  if (!open) return
  activeTab.value = 'chat'
  if (activeStorageKey.value === key) return
  await restoreContextSession(key)
})

function open(): void {
  visible.value = true
  activeTab.value = 'chat'
}

function newSession(): void {
  const key = sessionStorageKey.value
  sessionId.value = 0
  activeStorageKey.value = key
  messages.value = []
  documents.value = []
  plan.value = undefined
  errorMessage.value = ''
  draftMessage.value = ''
  activeTab.value = 'chat'
  localStorage.removeItem(key)
  store.commit('clearPwmArtifact')
}

async function ensureSession(): Promise<number> {
  if (sessionId.value > 0) return sessionId.value
  const key = sessionStorageKey.value
  const title = isPwmContext.value
    ? pwmDocumentType.value === 'scene_layout'
      ? '新的场景任务'
      : '新的模型任务'
    : '新的配置任务'
  const response = await agentApi.createSession({
    title,
    context: context.value
  })
  assertSuccess(response.code, response.msg)
  const session = response.data as AgentSession
  sessionId.value = sessionIdOf(session)
  activeStorageKey.value = key
  localStorage.setItem(key, String(sessionId.value))
  return sessionId.value
}

async function restoreContextSession(key: string): Promise<void> {
  activeStorageKey.value = key
  sessionId.value = 0
  messages.value = []
  documents.value = []
  plan.value = undefined
  errorMessage.value = ''
  const saved = Number(localStorage.getItem(key) || 0)
  if (saved > 0) {
    await loadSession(saved, key)
  }
}

async function loadSession(
  id: number,
  key = sessionStorageKey.value
): Promise<void> {
  try {
    const response = await agentApi.getSession(id)
    assertSuccess(response.code, response.msg)
    sessionId.value = id
    activeStorageKey.value = key
    localStorage.setItem(key, String(id))
    const loadedMessages = response.data.messages || []
    const lastAssistantIndex = [...loadedMessages]
      .map((message, index) => ({ message, index }))
      .filter((item) => item.message.role === 'assistant')
      .map((item) => item.index)
      .pop()
    messages.value = loadedMessages.map((message, index) => {
      if (
        index === lastAssistantIndex &&
        message.role === 'assistant' &&
        !message.thinking?.length &&
        response.data.plan
      ) {
        return { ...message, thinking: buildPlanThinking(response.data.plan) }
      }
      return message
    })
    documents.value = response.data.documents || []
    plan.value = response.data.plan
    if (isPwmContext.value) {
      await restorePwmDocument(loadedMessages)
    }
    if (plan.value) activeTab.value = 'plan'
    await scrollToBottom()
  } catch {
    localStorage.removeItem(key)
    sessionId.value = 0
  }
}

async function restorePwmDocument(loadedMessages: AgentMessage[]): Promise<void> {
  for (let index = loadedMessages.length - 1; index >= 0; index -= 1) {
    const message = loadedMessages[index]
    if (message.role !== 'assistant' || !message.metadata_json) continue
    let metadata: Record<string, unknown>
    try {
      metadata = JSON.parse(message.metadata_json) as Record<string, unknown>
    } catch {
      continue
    }
    const documentType = String(metadata.pwm_document_type || '')
    const document = metadata.pwm_document as Record<string, unknown> | undefined
    if (
      documentType !== pwmDocumentType.value ||
      !document ||
      document.document_type !== documentType
    ) {
      continue
    }
    try {
      const compiled = await pwmApi.compile(JSON.stringify(document, null, 2))
      if (!compiled.data?.valid || !compiled.data.canonical) return
      const source = JSON.stringify(compiled.data.canonical, null, 2)
      store.commit('setPwmArtifact', {
        nonce: Date.now(),
        documentType: documentType as 'asset_model' | 'scene_layout',
        provider: String(metadata.provider || 'history'),
        model: metadata.model ? String(metadata.model) : undefined,
        summary: String(
          compiled.data.canonical.display_name || document.display_name || '已恢复的 PWM 文档'
        ),
        source,
        assumptions: [],
        questions: [],
        compile: compiled.data,
        createdAt: Date.now()
      })
      store.commit('setPwmCurrentDocument', {
        documentType: documentType as 'asset_model' | 'scene_layout',
        document: JSON.parse(JSON.stringify(compiled.data.canonical)) as Record<
          string,
          unknown
        >,
        displayName: String(compiled.data.canonical.display_name || '')
      })
    } catch {
      return
    }
    return
  }
}

async function sendMessage(): Promise<void> {
  const message = draftMessage.value.trim()
  if (!message || busy.value) return
  errorMessage.value = ''
  sending.value = true
  const optimistic: AgentMessage = { role: 'user', content: message }
  messages.value.push(optimistic)
  draftMessage.value = ''
  await scrollToBottom()
  try {
    if (isPwmContext.value) {
      await sendPwmMessage(message)
      return
    }
    const id = await ensureSession()
    const response = await agentApi.chat(id, message)
    assertSuccess(response.code, response.msg)
    messages.value.push({
      role: 'assistant',
      content: response.data.message,
      thinking:
        response.data.thinking?.length
          ? response.data.thinking
          : response.data.plan
            ? buildPlanThinking(response.data.plan)
            : []
    })
    plan.value = response.data.plan
    if (plan.value) {
      activeTab.value = 'plan'
    }
  } catch (error) {
    errorMessage.value = errorMessageOf(error)
    messages.value.push({
      role: 'assistant',
      content: `生成失败：${errorMessage.value}`
    })
  } finally {
    sending.value = false
    await scrollToBottom()
  }
}

async function sendPwmMessage(message: string): Promise<void> {
  const id = await ensureSession()
  const current = store.getters.getPwmCurrentDocument as PwmCurrentDocument | null
  const hasConversation = messages.value.some(
    (item) => item.role === 'assistant'
  )
  const currentDocument =
    current?.documentType === pwmDocumentType.value &&
    !isExplicitNewPrompt(message) &&
    (hasConversation || isEditPrompt(message))
      ? current.document
      : undefined
  const response = await agentApi.generatePWM(message, pwmDocumentType.value, {
    sessionId: id,
    currentDocument
  })
  assertSuccess(response.code, response.msg)
  const generated = response.data
  if (generated.session_id && generated.session_id !== sessionId.value) {
    sessionId.value = generated.session_id
    localStorage.setItem(sessionStorageKey.value, String(generated.session_id))
  }
  const persistedModels = await persistGeneratedPwmModels(generated)
  const diagnostics = generated.compile?.diagnostics || []
  const contentParts = [
    generated.summary || 'PWM 内容已生成',
    generated.valid
      ? '已应用到当前页面并通过编译预览。'
      : `已应用到当前页面，仍有 ${diagnostics.length} 条诊断需要处理。`
  ]
  if (persistedModels > 0) {
    contentParts.push(`已将 ${persistedModels} 个模型持久化同步到模型列表。`)
  }
  if (generated.assumptions?.length) {
    contentParts.push(`假设：${generated.assumptions.join('；')}`)
  }
  if (generated.questions?.length) {
    contentParts.push(`待确认：${generated.questions.join('；')}`)
  }
  messages.value.push({
    role: 'assistant',
    content: contentParts.join('\n\n'),
    thinking:
      generated.thinking?.length
        ? generated.thinking
        : [
            `生成方式：${generated.provider}${generated.model ? ` / ${generated.model}` : ''}`,
            `编译尝试 ${generated.attempts} 次`
          ]
  })
  store.commit('setPwmArtifact', {
    nonce: Date.now(),
    documentType: generated.document_type as 'asset_model' | 'scene_layout',
    provider: generated.provider,
    model: generated.model,
    summary: generated.summary,
    source: generated.source,
    assumptions: generated.assumptions || [],
    questions: generated.questions || [],
    compile: generated.compile,
    createdAt: Date.now()
  })
  if (generated.compile?.canonical) {
    store.commit('setPwmCurrentDocument', {
      documentType: generated.document_type as 'asset_model' | 'scene_layout',
      document: JSON.parse(
        JSON.stringify(generated.compile.canonical)
      ) as Record<string, unknown>,
      displayName: String(generated.compile.canonical.display_name || '')
    })
  }
  ElMessage.success(
    generated.valid
      ? persistedModels > 0
        ? '已生成、应用并同步到模型列表'
        : '已生成并应用到当前页面'
      : '已应用，请查看编译诊断'
  )
}

async function persistGeneratedPwmModels(
  generated: PwmGenerationResponse
): Promise<number> {
  const canonical = generated.compile?.canonical
  if (!generated.valid || !canonical) return 0
  const documents: Record<string, unknown>[] = []
  if (generated.document_type === 'asset_model') {
    documents.push(canonical)
  } else if (generated.document_type === 'scene_layout') {
    const definitions = Array.isArray(canonical.asset_definitions)
      ? canonical.asset_definitions
      : []
    for (const definition of definitions) {
      if (
        definition &&
        typeof definition === 'object' &&
        definition.document_type === 'asset_model'
      ) {
        documents.push(definition as Record<string, unknown>)
      }
    }
  }
  let saved = 0
  for (const document of documents) {
    try {
      const response = await pwmApi.saveDocument(document)
      if (response.code === 0 && response.data?.valid) {
        saved += 1
      }
    } catch {
      // Generation remains applied even if draft persistence is unavailable.
    }
  }
  return saved
}

function isEditPrompt(message: string): boolean {
  const text = message.trim()
  return (
    /(当前|这个|这台|它|上述|刚才|继续|光滑|美化|细化|圆角|修改|调整|优化|不要变|保留)/.test(
      text
    ) ||
    /^(再|请)?\s*(增加|新增|添加|删除|移除|去掉|改成|改为|把|将|移动|旋转|缩放)/.test(
      text
    )
  )
}

function isExplicitNewPrompt(message: string): boolean {
  return /^(请)?\s*(重新)?(生成|设计|创建|做)\s*(一台|一个|一种|一套|新的)|新建|重新生成|重新设计|从头|从零|换成|另一台|全新的/.test(
    message.trim()
  )
}

function usePrompt(prompt: string): void {
  draftMessage.value = prompt
}

function chooseFile(): void {
  if (uploading.value) return
  fileInputRef.value?.click()
}

async function handleFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  uploading.value = true
  errorMessage.value = ''
  try {
    const id = await ensureSession()
    const response = await agentApi.upload(id, file)
    assertSuccess(response.code, response.msg)
    documents.value.push(response.data)
    if (response.data.status !== 'ready') {
      errorMessage.value = response.data.error_message || '文档解析失败'
    } else {
      ElMessage.success('文档已解析，可以继续描述配置要求')
    }
    await scrollToBottom()
  } catch (error) {
    errorMessage.value = errorMessageOf(error)
  } finally {
    uploading.value = false
  }
}

async function confirmApply(): Promise<void> {
  if (!plan.value || !canApply.value) return
  const current = plan.value
  try {
    await ElMessageBox.confirm(
      `将创建 1 个产品、${pointCount.value} 个点位、` +
        `${current.plan.profile.bindings.length} 个协议绑定、` +
        `${current.plan.devices.length} 台设备。提交后会立即写入平台。`,
      '确认创建配置',
      {
        confirmButtonText: '确认并创建',
        cancelButtonText: '返回检查',
        type: 'warning'
      }
    )
  } catch {
    return
  }
  applying.value = true
  errorMessage.value = ''
  try {
    const response = await agentApi.applyPlan(
      current.id,
      current.version,
      current.content_hash
    )
    assertSuccess(response.code, response.msg)
    plan.value = response.data
    ElMessage.success('配置已创建')
  } catch (error) {
    errorMessage.value = errorMessageOf(error)
  } finally {
    applying.value = false
  }
}

async function openSettings(): Promise<void> {
  settingsVisible.value = true
  settingsLoading.value = true
  settingsForm.api_key = ''
  settingsForm.clear_api_key = false
  try {
    const response = await agentApi.getSettings()
    assertSuccess(response.code, response.msg)
    settings.value = response.data
    settingsForm.provider = response.data.provider || 'deepseek'
    settingsForm.base_url = response.data.base_url || 'https://api.deepseek.com'
    settingsForm.model = response.data.model || 'deepseek-flash'
    settingsForm.escalation_model =
      response.data.escalation_model || 'deepseek-v4-pro'
  } catch (error) {
    ElMessage.error(errorMessageOf(error))
  } finally {
    settingsLoading.value = false
  }
}

async function saveSettings(): Promise<void> {
  if (!settingsForm.base_url.trim() || !settingsForm.model.trim()) {
    ElMessage.warning('请填写 Base URL 和默认模型')
    return
  }
  if (settingsForm.clear_api_key && settingsForm.api_key.trim()) {
    ElMessage.warning('不能同时替换和清空 API Key')
    return
  }
  settingsSaving.value = true
  try {
    const response = await agentApi.updateSettings({
      provider: settingsForm.provider,
      base_url: settingsForm.base_url.trim(),
      model: settingsForm.model.trim(),
      escalation_model: settingsForm.escalation_model.trim(),
      api_key: settingsForm.api_key.trim() || undefined,
      clear_api_key: settingsForm.clear_api_key
    })
    assertSuccess(response.code, response.msg)
    settings.value = response.data
    settingsForm.api_key = ''
    settingsForm.clear_api_key = false
    settingsVisible.value = false
    ElMessage.success('Agent 模型配置已保存')
  } catch (error) {
    ElMessage.error(errorMessageOf(error))
  } finally {
    settingsSaving.value = false
  }
}

function bindingFor(identifier: string): string {
  const binding = plan.value?.plan.profile.bindings.find(
    (item) => item.point_identifier === identifier
  )
  if (!binding) return '未绑定'
  const config = binding.binding_config || {}
  if (plan.value?.plan.profile.protocol_type === 'modbus_tcp') {
    return `${String(config.area || '-')} ${String(config.address ?? '-')} · ${String(config.dataType || '-')}`
  }
  return String(config.topicTemplate || '已配置')
}

function buildPlanThinking(plan: AgentPlan): string[] {
  const payload = plan.plan
  const steps = [
    `识别配置意图：${payload.product.name || '产品配置'}`,
    `整理产品标识：${payload.product.product_key}`
  ]
  const pointCount =
    payload.model.properties.length +
    payload.model.actions.length +
    payload.model.events.length
  if (pointCount > 0) {
    steps.push(
      `生成物模型：${payload.model.properties.length} 个属性、` +
        `${payload.model.actions.length} 个动作、${payload.model.events.length} 个事件`
    )
  }
  if (payload.profile.protocol_type) {
    steps.push(
      `映射 ${protocolLabel.value} ${payload.profile.profile_version} 协议，` +
        `生成 ${payload.profile.bindings.length} 个点位绑定`
    )
  }
  if (payload.channel) {
    steps.push(
      payload.channel.mode === 'reuse'
        ? `复用现有通道 #${payload.channel.existing_id}`
        : `规划通信通道：${payload.channel.instance_name}`
    )
  }
  if (payload.devices.length > 0) {
    steps.push(`规划创建 ${payload.devices.length} 台设备实例`)
  }
  steps.push(
    plan.validation.valid
      ? '完整性、唯一性和协议配置校验通过'
      : `校验发现 ${plan.validation.errors?.length || 0} 个阻塞问题`
  )
  if (payload.questions?.length) {
    steps.push(`需要用户补充 ${payload.questions.length} 项信息`)
  }
  steps.push('已生成可审阅草案，尚未写入平台')
  return steps
}

function messageKey(message: AgentMessage, index: number): string {
  return `${message.ID || message.id || 'local'}-${index}`
}

function documentId(document: AgentDocument): number {
  return Number(document.ID || document.id || 0)
}

function sessionIdOf(session: AgentSession): number {
  return Number(session.ID || session.id || 0)
}

function documentStatus(document: AgentDocument): string {
  if (document.status === 'ready') return '已解析'
  if (document.status === 'failed') return document.error_message || '解析失败'
  return '处理中'
}

function formatSize(size: number): string {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / 1024 / 1024).toFixed(1)} MB`
}

function assertSuccess(code: number, message?: string): void {
  if (code !== 0) {
    throw new Error(message || '请求失败')
  }
}

function errorMessageOf(error: unknown): string {
  return error instanceof Error ? error.message : '请求失败'
}

async function scrollToBottom(): Promise<void> {
  await nextTick()
  scrollRef.value?.setScrollTop(Number.MAX_SAFE_INTEGER)
}
</script>

<style scoped>
.agent-trigger {
  display: inline-flex;
  height: 34px;
  align-items: center;
  gap: 7px;
  padding: 0 12px;
  border: 1px solid #cfe8dc;
  border-radius: 7px;
  background: #f1faf5;
  color: #0f766e;
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.agent-trigger:hover {
  border-color: #8dd3b4;
  background: #e8f7ef;
}

.agent-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #18a058;
}

.agent-shell {
  display: flex;
  height: 100%;
  min-height: 0;
  flex-direction: column;
  background: #f7fafc;
}

:global(.agent-dialog-overlay) {
  pointer-events: none;
  background: transparent;
}

:global(.agent-dialog-overlay .el-overlay-dialog) {
  pointer-events: none;
}

:global(.agent-floating-dialog) {
  margin: 76px 24px 24px auto !important;
  padding: 0;
  overflow: hidden;
  border: 1px solid #dce6ee;
  border-radius: 8px;
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.18);
  pointer-events: auto;
}

:global(.agent-floating-dialog .el-dialog__header) {
  margin: 0;
  padding: 0;
  cursor: move;
  user-select: none;
}

:global(.agent-floating-dialog .el-dialog__body) {
  height: min(640px, calc(100dvh - 200px));
  padding: 0;
  overflow: hidden;
}

.agent-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 20px 14px;
  border-bottom: 1px solid #e4ebf1;
  background: #fff;
  cursor: move;
}

.agent-title {
  display: flex;
  align-items: center;
  gap: 9px;
  color: #172033;
}

.agent-title strong {
  font-size: 17px;
  font-weight: 600;
}

.agent-mark {
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  border-radius: 7px;
  background: #0f766e;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
}

.agent-header p {
  margin: 5px 0 0 37px;
  color: #64748b;
  font-size: 12px;
}

.agent-header-actions {
  display: flex;
  gap: 6px;
  cursor: default;
}

.context-row {
  display: flex;
  min-height: 42px;
  align-items: center;
  gap: 8px;
  padding: 8px 20px;
  border-bottom: 1px solid #e8eef4;
  background: #fbfdfe;
  color: #475569;
  font-size: 12px;
}

.context-label {
  color: #94a3b8;
}

.context-value {
  overflow: hidden;
  flex: 1;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.agent-tabs {
  padding: 0 20px;
  background: #fff;
}

.agent-tabs :deep(.el-tabs__header) {
  margin: 0;
}

.agent-body,
.plan-body {
  display: flex;
  min-height: 0;
  flex: 1;
  flex-direction: column;
}

.message-scroll {
  flex: 1;
  padding: 18px 20px;
}

.agent-empty {
  display: flex;
  align-items: center;
  padding: 44px 20px 28px;
  flex-direction: column;
  text-align: center;
}

.empty-icon {
  display: grid;
  width: 44px;
  height: 44px;
  margin-bottom: 14px;
  place-items: center;
  border-radius: 9px;
  background: #eaf8f0;
  color: #18a058;
  font-size: 22px;
}

.agent-empty strong {
  color: #172033;
  font-size: 15px;
}

.agent-empty p {
  margin: 6px 0 18px;
  color: #64748b;
  font-size: 12px;
}

.prompt-list {
  display: grid;
  width: 100%;
  gap: 8px;
}

.prompt-list button {
  padding: 10px 12px;
  border: 1px solid #e1e9f0;
  border-radius: 7px;
  background: #fff;
  color: #475569;
  font: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}

.prompt-list button:hover {
  border-color: #a7dcc4;
  color: #0f766e;
}

.document-list {
  display: grid;
  gap: 8px;
  margin-bottom: 18px;
}

.document-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid #e1e9f0;
  border-radius: 7px;
  background: #fff;
}

.document-icon {
  color: #2563eb;
  font-size: 19px;
}

.document-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
}

.document-copy strong {
  overflow: hidden;
  color: #334155;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.document-copy span {
  margin-top: 2px;
  color: #94a3b8;
  font-size: 11px;
}

.message-row {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin-bottom: 16px;
}

.message-row.user {
  flex-direction: row-reverse;
}

.message-avatar {
  display: grid;
  width: 27px;
  height: 27px;
  flex: none;
  place-items: center;
  border-radius: 6px;
  background: #e8eef4;
  color: #475569;
  font-size: 10px;
  font-weight: 700;
}

.message-row.user .message-avatar {
  background: #eaf8f0;
  color: #18a058;
}

.message-bubble {
  max-width: calc(100% - 48px);
  padding: 10px 12px;
  border: 1px solid #e3eaf0;
  border-radius: 7px;
  background: #fff;
  color: #334155;
  font-size: 13px;
  line-height: 1.65;
}

.message-row.user .message-bubble {
  border-color: #cfe8dc;
  background: #f0faf5;
}

.message-text {
  white-space: pre-wrap;
}

.thinking-block {
  margin-bottom: 9px;
  padding: 8px 10px;
  border: 1px solid #e6edf3;
  border-radius: 6px;
  background: #f8fbfd;
  color: #526174;
}

.thinking-block summary {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #475569;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  user-select: none;
}

.thinking-block summary small {
  color: #94a3b8;
  font-size: 10px;
  font-weight: 400;
}

.thinking-block ol {
  display: grid;
  gap: 4px;
  margin: 8px 0 1px;
  padding-left: 19px;
  color: #64748b;
  font-size: 11px;
  line-height: 1.6;
}

.typing {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 13px 14px;
}

.typing-label {
  margin-right: 4px;
  color: #64748b;
  font-size: 12px;
  white-space: nowrap;
}

.typing-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #94a3b8;
  animation: typing 1s infinite ease-in-out;
}

.typing-dot:nth-child(3) {
  animation-delay: 0.12s;
}

.typing-dot:nth-child(4) {
  animation-delay: 0.24s;
}

@keyframes typing {
  0%,
  100% {
    opacity: 0.35;
    transform: translateY(0);
  }
  50% {
    opacity: 1;
    transform: translateY(-2px);
  }
}

.agent-error {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin: 0 20px 10px;
  padding: 9px 11px;
  border: 1px solid #fecaca;
  border-radius: 7px;
  background: #fff5f5;
  color: #b91c1c;
  font-size: 12px;
}

.composer {
  padding: 12px 16px 16px;
  border-top: 1px solid #e4ebf1;
  background: #fff;
}

.composer-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.composer-hint {
  color: #94a3b8;
  font-size: 10px;
}

.hidden-file {
  display: none;
}

.composer-input {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.composer-input :deep(.el-textarea) {
  flex: 1;
}

.composer-input :deep(.el-button) {
  height: 42px;
}

.plan-scroll {
  flex: 1;
  padding: 18px 20px;
}

.plan-summary {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.eyebrow {
  color: #0f766e;
  font-size: 11px;
  font-weight: 600;
}

.plan-summary h3 {
  margin: 4px 0 2px;
  color: #172033;
  font-size: 18px;
  font-weight: 600;
}

.plan-summary code {
  color: #64748b;
  font-size: 11px;
}

.plan-metrics {
  display: grid;
  margin: 16px 0;
  grid-template-columns: repeat(4, 1fr);
  border: 1px solid #e2e9ef;
  border-radius: 7px;
  background: #fff;
}

.plan-metrics span {
  display: flex;
  min-height: 58px;
  align-items: center;
  justify-content: center;
  gap: 4px;
  flex-direction: column;
  color: #64748b;
  font-size: 11px;
}

.plan-metrics strong {
  color: #172033;
  font-size: 15px;
}

.plan-body :deep(.el-alert) {
  margin-top: 10px;
}

.plan-list {
  margin: 7px 0 0;
  padding-left: 18px;
  font-size: 12px;
  line-height: 1.7;
}

.plan-section {
  margin-top: 18px;
}

.plan-section h4 {
  margin: 0 0 9px;
  color: #334155;
  font-size: 13px;
  font-weight: 600;
}

.binding-summary {
  color: #475569;
  font-size: 11px;
}

.apply-result {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 18px;
  padding: 13px;
  border: 1px solid #bbf7d0;
  border-radius: 7px;
  background: #f0fdf4;
  color: #166534;
}

.apply-result p {
  margin: 4px 0 0;
  font-size: 12px;
  line-height: 1.6;
}

.plan-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 16px 16px;
  border-top: 1px solid #e4ebf1;
  background: #fff;
}

.settings-shell {
  display: grid;
  gap: 16px;
}

.settings-status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 14px;
  border: 1px solid #e1e9f0;
  border-radius: 7px;
  background: #f8fbfd;
}

.settings-status div {
  display: flex;
  flex-direction: column;
}

.settings-status span {
  color: #64748b;
  font-size: 11px;
}

.settings-status strong {
  margin-top: 3px;
  color: #334155;
  font-family: Consolas, Monaco, monospace;
  font-size: 13px;
}

.settings-form {
  display: grid;
  gap: 2px;
}

.settings-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 12px;
}

@media (max-width: 900px) {
  .agent-trigger span:not(.agent-status-dot) {
    display: none;
  }
}

@media (max-width: 680px) {
  :global(.agent-floating-dialog) {
    width: calc(100vw - 20px) !important;
    height: calc(100dvh - 80px);
    margin: 70px 10px 10px !important;
  }

  :global(.agent-floating-dialog .el-dialog__body) {
    height: calc(100% - 87px);
  }

  .agent-header {
    padding: 16px;
  }

  .context-row {
    padding: 8px 16px;
  }

  .agent-tabs {
    padding: 0 16px;
  }

  .message-scroll,
  .plan-scroll {
    padding: 14px 16px;
  }

  .composer {
    padding: 10px 12px 12px;
  }

  .composer-input {
    align-items: stretch;
    flex-direction: column;
  }

  .composer-input :deep(.el-button) {
    width: 100%;
  }

  .plan-metrics {
    grid-template-columns: repeat(2, 1fr);
  }

  .settings-grid {
    grid-template-columns: 1fr;
  }
}
</style>
