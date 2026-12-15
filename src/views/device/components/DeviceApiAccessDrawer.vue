<template>
  <el-drawer
    :model-value="modelValue"
    title="外部 API"
    size="min(980px, 96vw)"
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
    @closed="handleClosed"
  >
    <div class="api-access-shell">
      <header class="drawer-toolbar">
        <div class="device-heading">
          <span class="heading-kicker">Open API</span>
          <h3>{{ deviceName || '设备开放接口' }}</h3>
          <code>设备 ID {{ deviceId || '-' }}</code>
        </div>
        <div class="toolbar-actions">
          <el-tooltip content="刷新访问项" placement="top">
            <el-button
              :icon="Refresh"
              circle
              :loading="loading"
              aria-label="刷新访问项"
              @click="loadData"
            />
          </el-tooltip>
          <el-button
            v-if="!credential"
            type="primary"
            :icon="Plus"
            :disabled="!canCreate"
            @click="startCreate"
          >
            创建 API 访问
          </el-button>
        </div>
      </header>

      <div v-if="loading" class="loading-state">
        <el-skeleton :rows="8" animated />
      </div>

      <el-result
        v-else-if="pageError"
        icon="error"
        title="开放 API 配置加载失败"
        :sub-title="pageError"
      >
        <template #extra>
          <el-button type="primary" :icon="Refresh" @click="loadData">
            重新加载
          </el-button>
        </template>
      </el-result>

      <section v-else-if="credential" class="credential-view">
        <div class="credential-heading">
          <el-icon class="credential-icon"><CircleCheck /></el-icon>
          <div>
            <span class="heading-kicker">{{ credential.kicker }}</span>
            <h2>{{ credential.accessName }}</h2>
          </div>
        </div>

        <el-alert
          type="warning"
          :closable="false"
          show-icon
          title="完整 Key 仅显示一次，关闭抽屉后无法再次查看。"
        />

        <div class="secret-box">
          <div class="secret-heading">
            <span>API Key</span>
            <el-tooltip content="复制 API Key" placement="top">
              <el-button
                text
                type="primary"
                :icon="CopyDocument"
                @click="copyKey"
              >
                复制 Key
              </el-button>
            </el-tooltip>
          </div>
          <code class="secret-value">{{ credential.apiKey }}</code>
        </div>

        <div class="endpoint-list">
          <div class="endpoint-row">
            <div class="endpoint-content">
              <span>状态读取</span>
              <code>{{ statusURL }}</code>
            </div>
            <el-tooltip content="复制状态接口 URL" placement="top">
              <el-button
                text
                :icon="CopyDocument"
                aria-label="复制状态接口 URL"
                @click="copyText(statusURL, '状态接口 URL')"
              />
            </el-tooltip>
          </div>
          <div class="endpoint-row">
            <div class="endpoint-content">
              <span>动作执行</span>
              <code>{{ actionURL }}</code>
            </div>
            <el-tooltip content="复制动作接口 URL" placement="top">
              <el-button
                text
                :icon="CopyDocument"
                aria-label="复制动作接口 URL"
                @click="copyText(actionURL, '动作接口 URL')"
              />
            </el-tooltip>
          </div>
          <div class="endpoint-row auth-row">
            <div class="endpoint-content">
              <span>Authorization</span>
              <code>{{ authorizationExample }}</code>
            </div>
            <el-tooltip content="复制鉴权示例" placement="top">
              <el-button
                text
                :icon="CopyDocument"
                aria-label="复制鉴权示例"
                @click="copyText(authorizationExample, '鉴权示例')"
              />
            </el-tooltip>
          </div>
        </div>

        <div class="credential-footer">
          <el-button type="primary" @click="finishCredential">完成</el-button>
        </div>
      </section>

      <template v-else>
        <el-alert
          v-if="!hasCapabilities"
          class="capability-alert"
          type="info"
          :closable="false"
          show-icon
          title="当前设备没有可授权的属性或动作，请先完成设备点位绑定。"
        />

        <section v-if="showCreateForm" class="create-panel">
          <div class="section-heading">
            <div>
              <span class="heading-kicker">新建访问项</span>
              <h3>授权范围</h3>
            </div>
            <el-button text :icon="Close" @click="cancelCreate">
              取消
            </el-button>
          </div>

          <el-form
            ref="createFormRef"
            :model="createForm"
            :rules="createRules"
            label-position="top"
            @submit.prevent
          >
            <div class="form-grid">
              <el-form-item label="访问名称" prop="name">
                <el-input
                  v-model="createForm.name"
                  maxlength="64"
                  show-word-limit
                  placeholder="例如：仓储系统"
                />
              </el-form-item>
              <el-form-item label="有效期">
                <el-select v-model="createForm.expiresInDays">
                  <el-option
                    v-for="option in expiryOptions"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                  />
                </el-select>
              </el-form-item>
            </div>

            <el-form-item label="属性范围">
              <el-select
                v-model="createForm.properties"
                multiple
                filterable
                collapse-tags
                collapse-tags-tooltip
                placeholder="选择允许读取的属性"
              >
                <el-option
                  v-for="property in capabilityOptions.properties"
                  :key="property.identifier"
                  :label="capabilityLabel(property)"
                  :value="property.identifier"
                  :disabled="!property.available"
                >
                  <div class="option-content">
                    <span>{{ property.name || property.identifier }}</span>
                    <small>
                      {{ property.identifier }}
                      <template v-if="!property.available"> · 未绑定</template>
                    </small>
                  </div>
                </el-option>
              </el-select>
            </el-form-item>

            <el-form-item label="动作范围">
              <el-select
                v-model="createForm.actions"
                multiple
                filterable
                collapse-tags
                collapse-tags-tooltip
                placeholder="动作默认不开放，按需选择"
              >
                <el-option
                  v-for="action in capabilityOptions.actions"
                  :key="action.identifier"
                  :label="capabilityLabel(action)"
                  :value="action.identifier"
                  :disabled="!action.available"
                >
                  <div class="option-content">
                    <span>{{ action.name || action.identifier }}</span>
                    <small>
                      {{ action.identifier }}
                      <template v-if="!action.available"> · 未绑定</template>
                    </small>
                  </div>
                </el-option>
              </el-select>
            </el-form-item>
          </el-form>

          <div class="scope-summary">
            <el-tag type="success" effect="plain">
              状态读取 {{ createForm.properties.length }} 个属性
            </el-tag>
            <el-tag
              :type="createForm.actions.length ? 'warning' : 'info'"
              effect="plain"
            >
              动作权限 {{ createForm.actions.length }} 个
            </el-tag>
            <span>默认开放全部可用属性读取，动作权限需手动选择。</span>
          </div>

          <el-alert
            v-if="createError"
            class="form-error"
            type="error"
            :closable="false"
            show-icon
            :title="createError"
          />

          <div class="form-footer">
            <el-button :disabled="creating" @click="cancelCreate">取消</el-button>
            <el-button
              type="primary"
              :icon="Key"
              :loading="creating"
              @click="submitCreate"
            >
              创建并生成 Key
            </el-button>
          </div>
        </section>

        <section class="access-section">
          <div class="section-heading">
            <div>
              <span class="heading-kicker">访问控制</span>
              <h3>API 访问项</h3>
            </div>
            <span class="access-count">{{ accesses.length }} 项</span>
          </div>

          <el-empty
            v-if="!accesses.length"
            :image-size="76"
            description="暂无外部 API 访问项"
          >
            <el-button
              type="primary"
              :icon="Plus"
              :disabled="!canCreate"
              @click="startCreate"
            >
              创建首个访问项
            </el-button>
          </el-empty>

          <div v-else class="access-list">
            <article
              v-for="access in accesses"
              :key="accessId(access)"
              class="access-item"
            >
              <div class="access-title-row">
                <div class="access-name">
                  <h4>{{ access.name }}</h4>
                  <code v-if="maskedKey(access)">{{ maskedKey(access) }}</code>
                </div>
                <el-tag :type="statusMeta(access).type" effect="light">
                  {{ statusMeta(access).label }}
                </el-tag>
              </div>

              <div class="access-metrics">
                <div>
                  <span>属性</span>
                  <strong>{{ propertyScope(access).length }}</strong>
                </div>
                <div>
                  <span>动作</span>
                  <strong>{{ actionScope(access).length }}</strong>
                </div>
                <div>
                  <span>最后使用</span>
                  <strong>{{ formatDateTime(access.last_used_at) }}</strong>
                </div>
                <div>
                  <span>过期时间</span>
                  <strong>{{ expiryLabel(access) }}</strong>
                </div>
              </div>

              <div class="access-footer">
                <span class="scope-text">{{ accessScopeText(access) }}</span>
                <div
                  v-if="effectiveStatus(access) === 'active'"
                  class="access-actions"
                >
                  <el-tooltip content="生成新 Key，旧 Key 立即失效" placement="top">
                    <el-button
                      text
                      type="primary"
                      :icon="RefreshRight"
                      :loading="
                        actionLoadingId === accessId(access) &&
                        actionName === 'rotate'
                      "
                      :disabled="
                        actionLoadingId !== null &&
                        actionLoadingId !== accessId(access)
                      "
                      @click="rotateAccess(access)"
                    >
                      轮换
                    </el-button>
                  </el-tooltip>
                  <el-tooltip content="永久停用该访问项" placement="top">
                    <el-button
                      text
                      type="danger"
                      :icon="Delete"
                      :loading="
                        actionLoadingId === accessId(access) &&
                        actionName === 'revoke'
                      "
                      :disabled="
                        actionLoadingId !== null &&
                        actionLoadingId !== accessId(access)
                      "
                      @click="revokeAccess(access)"
                    >
                      撤销
                    </el-button>
                  </el-tooltip>
                </div>
              </div>
            </article>
          </div>
        </section>
      </template>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  reactive,
  ref,
  watch
} from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import {
  CircleCheck,
  Close,
  CopyDocument,
  Delete,
  Key,
  Plus,
  Refresh,
  RefreshRight
} from '@element-plus/icons-vue'
import { extractArray } from '../../runtime/status'
import deviceApiAccessApi from '../../../services/api/deviceApiAccess'
import type {
  DeviceApiAccess,
  DeviceApiAccessCredential,
  DeviceApiCapabilities,
  DeviceApiCapabilityAction,
  DeviceApiCapabilityProperty
} from '../../../services/api/deviceApiAccess'
import {
  assertSuccess,
  formatDateTime,
  getErrorMessage
} from '../../runtime/status'

type TagType = 'success' | 'warning' | 'danger' | 'info'

interface OneTimeCredential {
  apiKey: string
  accessId: number
  accessName: string
  kicker: string
}

interface CapabilityOption {
  identifier: string
  name?: string
  available: boolean
}

const props = defineProps<{
  modelValue: boolean
  deviceId: number
  deviceName?: string
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: boolean): void
}>()

const createFormRef = ref<FormInstance>()
const loading = ref(false)
const pageError = ref('')
const createError = ref('')
const creating = ref(false)
const showCreateForm = ref(false)
const capabilities = ref<DeviceApiCapabilities>({
  properties: [],
  actions: []
})
const accesses = ref<DeviceApiAccess[]>([])
const credential = ref<OneTimeCredential | null>(null)
const actionLoadingId = ref<number | null>(null)
const actionName = ref<'revoke' | 'rotate' | ''>('')

const createForm = reactive({
  name: '',
  expiresInDays: 30,
  properties: [] as string[],
  actions: [] as string[]
})

const createRules: FormRules = {
  name: [
    { required: true, message: '请输入访问名称', trigger: 'blur' },
    { max: 64, message: '访问名称不能超过 64 个字符', trigger: 'blur' }
  ]
}

const expiryOptions = [
  { label: '7 天', value: 7 },
  { label: '30 天', value: 30 },
  { label: '90 天', value: 90 },
  { label: '1 年', value: 365 },
  { label: '永不过期', value: 0 }
]

const capabilityOptions = computed(() => ({
  properties: (capabilities.value.properties || []).map(normalizeCapability),
  actions: (capabilities.value.actions || []).map(normalizeCapability)
}))

const hasCapabilities = computed(() =>
  [...capabilityOptions.value.properties, ...capabilityOptions.value.actions].some(
    (item) => item.available
  )
)

const canCreate = computed(
  () => Boolean(props.deviceId) && hasCapabilities.value && !loading.value
)

const publicBaseURL = String(
  import.meta.env.VITE_OPEN_API_BASE_URL || ''
)
  .trim()
  .replace(/\/+$/, '')

const openAPIBaseURL = computed(() => {
  if (publicBaseURL) return publicBaseURL
  const hostname = window.location.hostname
  if (['localhost', '127.0.0.1', '::1'].includes(hostname)) {
    const protocol = window.location.protocol === 'https:' ? 'https' : 'http'
    return `${protocol}://${hostname}:8102/open/v1`
  }
  return `${window.location.origin}/api/open/v1`
})
const statusURL = computed(
  () => `${openAPIBaseURL.value}/devices/${props.deviceId}/state`
)
const actionURL = computed(
  () => `${openAPIBaseURL.value}/devices/${props.deviceId}/actions/{action}`
)
const authorizationExample = computed(() => {
  const apiKey = credential.value?.apiKey || ''
  return apiKey ? `Authorization: Bearer ${apiKey}` : 'Authorization: Bearer ...'
})

watch(
  () => [props.modelValue, props.deviceId] as const,
  async ([visible]) => {
    if (!visible) {
      clearSensitiveState()
      showCreateForm.value = false
      return
    }
    await loadData()
  },
  { immediate: true }
)

onBeforeUnmount(clearSensitiveState)

async function loadData(): Promise<void> {
  if (!props.deviceId) {
    pageError.value = '缺少设备编号，无法加载开放 API 配置。'
    return
  }
  loading.value = true
  pageError.value = ''
  createError.value = ''
  try {
    const [capabilityResponse, accessResponse] = await Promise.all([
      deviceApiAccessApi.getCapabilities(props.deviceId),
      deviceApiAccessApi.getAccesses(props.deviceId)
    ])
    capabilities.value = normalizeCapabilities(
      assertSuccess(capabilityResponse)
    )
    accesses.value = extractArray<DeviceApiAccess>(
      assertSuccess(accessResponse)
    )
    showCreateForm.value = false
    resetCreateForm()
  } catch (error) {
    pageError.value = getErrorMessage(error)
  } finally {
    loading.value = false
  }
}

function startCreate(): void {
  if (!canCreate.value) {
    ElMessage.warning('当前设备没有可授权的属性或动作')
    return
  }
  credential.value = null
  createError.value = ''
  resetCreateForm()
  showCreateForm.value = true
}

function cancelCreate(): void {
  if (creating.value) return
  showCreateForm.value = false
  createError.value = ''
  createFormRef.value?.clearValidate()
}

async function submitCreate(): Promise<void> {
  if (!props.deviceId) return
  const valid = await createFormRef.value?.validate().catch(() => false)
  if (valid === false) return
  if (!createForm.properties.length && !createForm.actions.length) {
    createError.value = '请至少选择一个属性或动作权限。'
    return
  }

  creating.value = true
  createError.value = ''
  try {
    const result = assertSuccess(
      await deviceApiAccessApi.create(props.deviceId, {
        name: createForm.name.trim(),
        expires_at: calculateExpiresAt(createForm.expiresInDays),
        properties: [...createForm.properties],
        actions: [...createForm.actions]
      })
    )
    showCredential(result, 'API 访问已创建')
    if (result.access) {
      upsertAccess(result.access)
    }
    showCreateForm.value = false
    ElMessage.success('API 访问已创建')
  } catch (error) {
    createError.value = getErrorMessage(error)
  } finally {
    creating.value = false
  }
}

async function revokeAccess(access: DeviceApiAccess): Promise<void> {
  const id = accessId(access)
  if (!id) return
  try {
    await ElMessageBox.confirm(
      `撤销“${access.name}”后，已签发的 Key 将立即失效且无法恢复。`,
      '撤销 API 访问',
      {
        type: 'warning',
        confirmButtonText: '确认撤销',
        cancelButtonText: '取消'
      }
    )
  } catch {
    return
  }

  actionLoadingId.value = id
  actionName.value = 'revoke'
  try {
    assertSuccess(await deviceApiAccessApi.revoke(id))
    accesses.value = accesses.value.map((item) =>
      accessId(item) === id ? { ...item, status: 'revoked' } : item
    )
    ElMessage.success('API 访问已撤销')
  } catch (error) {
    ElMessage.error(getErrorMessage(error))
  } finally {
    actionLoadingId.value = null
    actionName.value = ''
  }
}

async function rotateAccess(access: DeviceApiAccess): Promise<void> {
  const id = accessId(access)
  if (!id) return
  try {
    await ElMessageBox.confirm(
      `轮换“${access.name}”的 Key 后，旧 Key 将立即失效。`,
      '轮换 API Key',
      {
        type: 'warning',
        confirmButtonText: '确认轮换',
        cancelButtonText: '取消'
      }
    )
  } catch {
    return
  }

  actionLoadingId.value = id
  actionName.value = 'rotate'
  try {
    const result = assertSuccess(await deviceApiAccessApi.rotate(id))
    const rotatedAccess = result.access || access
    upsertAccess(rotatedAccess)
    showCredential(
      {
        access: rotatedAccess,
        api_key: result.api_key
      },
      'API Key 已轮换'
    )
    ElMessage.success('API Key 已轮换')
  } catch (error) {
    ElMessage.error(getErrorMessage(error))
  } finally {
    actionLoadingId.value = null
    actionName.value = ''
  }
}

async function finishCredential(): Promise<void> {
  clearSensitiveState()
  await loadData()
}

function showCredential(
  result: DeviceApiAccessCredential,
  kicker: string
): void {
  if (!result.api_key) {
    throw new Error('服务端未返回 API Key')
  }
  credential.value = {
    apiKey: result.api_key,
    accessId: accessId(result.access),
    accessName: result.access?.name || createForm.name.trim() || 'API 访问',
    kicker
  }
}

function upsertAccess(access: DeviceApiAccess): void {
  const id = accessId(access)
  if (!id) {
    accesses.value = [access, ...accesses.value]
    return
  }
  const index = accesses.value.findIndex((item) => accessId(item) === id)
  if (index === -1) {
    accesses.value = [access, ...accesses.value]
    return
  }
  accesses.value.splice(index, 1, access)
}

function resetCreateForm(): void {
  createForm.name = ''
  createForm.expiresInDays = 30
  createForm.properties = capabilityOptions.value.properties
    .filter((item) => item.available)
    .map((item) => item.identifier)
  createForm.actions = []
  createError.value = ''
  createFormRef.value?.clearValidate()
}

function calculateExpiresAt(days: number): string | null {
  if (!days) return null
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

function normalizeCapabilities(data: DeviceApiCapabilities): DeviceApiCapabilities {
  return {
    properties: Array.isArray(data?.properties) ? data.properties : [],
    actions: Array.isArray(data?.actions) ? data.actions : []
  }
}

function normalizeCapability(
  item: DeviceApiCapabilityProperty | DeviceApiCapabilityAction
): CapabilityOption {
  return {
    identifier: item.identifier,
    name: item.name,
    available: item.available === true
  }
}

function capabilityLabel(item: CapabilityOption): string {
  if (!item.name || item.name === item.identifier) {
    return item.available ? item.identifier : `${item.identifier}（未绑定）`
  }
  return item.available
    ? `${item.name} · ${item.identifier}`
    : `${item.name} · ${item.identifier}（未绑定）`
}

function accessId(access?: DeviceApiAccess): number {
  return Number(access?.id || access?.ID || 0)
}

function propertyScope(access: DeviceApiAccess): string[] {
  return parseScope(access.properties, access.property_scope_json)
}

function actionScope(access: DeviceApiAccess): string[] {
  return parseScope(access.actions, access.action_scope_json)
}

function parseScope(
  values?: string[],
  encoded?: string[] | string
): string[] {
  if (Array.isArray(values)) return values
  if (Array.isArray(encoded)) return encoded
  if (typeof encoded !== 'string' || !encoded) return []
  try {
    const parsed: unknown = JSON.parse(encoded)
    if (Array.isArray(parsed)) {
      return parsed.map(String)
    }
  } catch {
    return encoded
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return []
}

function maskedKey(access: DeviceApiAccess): string {
  if (access.key_masked || access.api_key_masked) {
    return access.key_masked || access.api_key_masked || ''
  }
  const activeKey = (access.keys || []).find((key) => key.status === 'active')
  return activeKey?.key_masked || access.keys?.[0]?.key_masked || ''
}

function effectiveStatus(access: DeviceApiAccess): string {
  if (access.status !== 'active') return access.status || 'unknown'
  const expiresAt = access.expires_at
    ? new Date(access.expires_at).getTime()
    : Number.NaN
  if (Number.isFinite(expiresAt) && expiresAt <= Date.now()) {
    return 'expired'
  }
  return 'active'
}

function statusMeta(access: DeviceApiAccess): {
  label: string
  type: TagType
} {
  const status = effectiveStatus(access)
  const map: Record<string, { label: string; type: TagType }> = {
    active: { label: '已启用', type: 'success' },
    revoked: { label: '已撤销', type: 'danger' },
    expired: { label: '已过期', type: 'warning' }
  }
  return map[status] || { label: status || '未知', type: 'info' }
}

function expiryLabel(access: DeviceApiAccess): string {
  if (!access.expires_at) return '永不过期'
  return formatDateTime(access.expires_at)
}

function accessScopeText(access: DeviceApiAccess): string {
  const properties = propertyScope(access)
  const actions = actionScope(access)
  const readText = properties.length
    ? `读取 ${properties.slice(0, 3).join('、')}${
        properties.length > 3 ? ` 等 ${properties.length} 项` : ''
      }`
    : '不可读取属性'
  const actionText = actions.length
    ? `动作 ${actions.slice(0, 2).join('、')}${
        actions.length > 2 ? ` 等 ${actions.length} 项` : ''
      }`
    : '无动作权限'
  return `${readText} · ${actionText}`
}

async function copyKey(): Promise<void> {
  await copyText(credential.value?.apiKey || '', 'API Key')
}

async function copyText(text: string, label: string): Promise<void> {
  if (!text) return
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else if (!legacyCopy(text)) {
      throw new Error('clipboard unavailable')
    }
    ElMessage.success(`${label}已复制`)
  } catch {
    ElMessage.error('复制失败，请手动选择文本')
  }
}

function legacyCopy(text: string): boolean {
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.select()
  const copied = document.execCommand('copy')
  textarea.remove()
  return copied
}

function clearSensitiveState(): void {
  credential.value = null
  createError.value = ''
  creating.value = false
  actionLoadingId.value = null
  actionName.value = ''
}

function handleClosed(): void {
  clearSensitiveState()
  showCreateForm.value = false
  resetCreateForm()
}
</script>

<style scoped>
.api-access-shell {
  min-height: 420px;
  color: #172033;
}

.drawer-toolbar,
.section-heading,
.access-title-row,
.access-footer,
.credential-heading,
.secret-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.drawer-toolbar {
  padding-bottom: 15px;
  border-bottom: 1px solid #e2e8f0;
}

.device-heading {
  min-width: 0;
}

.heading-kicker {
  display: block;
  color: #64748b;
  font-size: 11px;
  line-height: 1.4;
}

.device-heading h3,
.section-heading h3 {
  margin: 3px 0 0;
  overflow: hidden;
  color: #172033;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.35;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.device-heading code {
  display: block;
  margin-top: 3px;
  color: #94a3b8;
  font-size: 10px;
}

.toolbar-actions,
.access-actions,
.form-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.loading-state {
  padding: 26px 4px;
}

.credential-view {
  padding: 22px 0 4px;
}

.credential-heading {
  justify-content: flex-start;
  margin-bottom: 16px;
}

.credential-icon {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  color: #16865b;
  background: #eaf8f1;
  font-size: 21px;
}

.credential-heading h2 {
  margin: 2px 0 0;
  font-size: 18px;
  line-height: 1.35;
}

.secret-box {
  padding: 14px 15px;
  margin-top: 16px;
  border: 1px solid #dfe5ec;
  border-radius: 8px;
  background: #f8fafc;
}

.secret-heading {
  margin-bottom: 9px;
  color: #475569;
  font-size: 12px;
  font-weight: 600;
}

.secret-heading :deep(.el-button) {
  height: 24px;
  padding: 0;
}

.secret-value {
  display: block;
  overflow-wrap: anywhere;
  color: #172033;
  font: 12px/1.65 Consolas, Monaco, monospace;
  white-space: normal;
}

.endpoint-list {
  margin-top: 14px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
}

.endpoint-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 11px 13px;
}

.endpoint-row + .endpoint-row {
  border-top: 1px solid #edf1f5;
}

.endpoint-content {
  display: grid;
  flex: 1;
  grid-template-columns: 94px minmax(0, 1fr);
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.endpoint-content span {
  color: #64748b;
  font-size: 11px;
}

.endpoint-content code {
  overflow: hidden;
  color: #334155;
  font: 10px/1.5 Consolas, Monaco, monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.auth-row {
  background: #fbfcfe;
}

.credential-footer {
  display: flex;
  justify-content: flex-end;
  padding-top: 18px;
}

.capability-alert {
  margin-top: 16px;
}

.create-panel,
.access-section {
  padding-top: 20px;
}

.section-heading {
  margin-bottom: 14px;
}

.section-heading :deep(.el-button) {
  color: #64748b;
}

.form-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 210px;
  gap: 14px;
}

.create-panel :deep(.el-form-item) {
  margin-bottom: 15px;
}

.create-panel :deep(.el-select) {
  width: 100%;
}

.option-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.option-content small {
  overflow: hidden;
  color: #94a3b8;
  font-size: 10px;
  text-overflow: ellipsis;
}

.scope-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 11px 12px;
  border: 1px solid #e2e8f0;
  border-radius: 7px;
  background: #f8fafc;
}

.scope-summary span {
  color: #64748b;
  font-size: 11px;
}

.form-error {
  margin-top: 14px;
}

.form-footer {
  justify-content: flex-end;
  padding-top: 15px;
  margin-top: 4px;
  border-top: 1px solid #edf1f5;
}

.access-section {
  border-top: 1px solid #e2e8f0;
  margin-top: 20px;
}

.access-count {
  color: #94a3b8;
  font-size: 11px;
}

.access-list {
  display: grid;
  gap: 10px;
}

.access-item {
  padding: 13px 14px;
  border: 1px solid #dfe5ec;
  border-radius: 8px;
  background: #fff;
}

.access-title-row {
  align-items: flex-start;
}

.access-name {
  min-width: 0;
}

.access-name h4 {
  margin: 0;
  overflow: hidden;
  color: #172033;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.access-name code {
  display: block;
  margin-top: 3px;
  color: #94a3b8;
  font-size: 10px;
}

.access-metrics {
  display: grid;
  grid-template-columns: 70px 70px minmax(130px, 1fr) minmax(130px, 1fr);
  gap: 12px;
  padding: 12px 0;
}

.access-metrics div {
  min-width: 0;
}

.access-metrics span {
  display: block;
  color: #94a3b8;
  font-size: 10px;
}

.access-metrics strong {
  display: block;
  margin-top: 3px;
  overflow: hidden;
  color: #475569;
  font-size: 11px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.access-footer {
  align-items: flex-end;
  padding-top: 10px;
  border-top: 1px solid #edf1f5;
}

.scope-text {
  min-width: 0;
  overflow: hidden;
  color: #64748b;
  font-size: 10px;
  line-height: 1.5;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.access-actions :deep(.el-button) {
  height: 24px;
  padding: 0 2px;
}

@media (max-width: 720px) {
  .drawer-toolbar,
  .section-heading {
    align-items: flex-start;
  }

  .toolbar-actions {
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .form-grid {
    grid-template-columns: 1fr;
    gap: 0;
  }

  .endpoint-content {
    grid-template-columns: 1fr;
    gap: 3px;
  }

  .endpoint-content code {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .access-metrics {
    grid-template-columns: 1fr 1fr;
  }

  .access-footer {
    align-items: flex-start;
    flex-direction: column;
  }

  .scope-text {
    white-space: normal;
  }
}
</style>
