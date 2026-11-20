<template>
  <div class="bindings-tab">
    <div class="tab-toolbar">
      <div class="toolbar-copy">
        <strong>协议点位绑定</strong>
        <span v-if="selectedProfile">
          {{ protocolLabel(selectedProfile.protocol_type) }} ·
          {{ bindings.length }}/{{ points.length }}
        </span>
      </div>
      <div class="profile-actions">
        <el-select
          :model-value="selectedProfileId"
          class="profile-select"
          placeholder="选择协议版本"
          :disabled="profilesLoading || !profiles.length"
          @change="handleProfileChange"
        >
          <el-option
            v-for="profile in profiles"
            :key="getProfileId(profile)"
            :label="`${profile.profile_version} · ${protocolLabel(profile.protocol_type)}`"
            :value="getProfileId(profile)"
          />
        </el-select>
        <el-button
          :icon="Refresh"
          :loading="bindingsLoading"
          aria-label="刷新点位绑定"
          @click="loadBindings"
        />
      </div>
    </div>

    <el-alert
      v-if="profilesError"
      :title="profilesError"
      type="error"
      :closable="false"
      show-icon
      class="section-alert"
    />

    <el-empty
      v-if="!profilesLoading && !profiles.length"
      description="请先创建协议版本"
      :image-size="80"
    />

    <div v-else class="binding-layout">
      <section class="point-panel">
        <div class="point-panel-head">
          <el-radio-group v-model="filterKind" size="small">
            <el-radio-button label="all">全部</el-radio-button>
            <el-radio-button label="property">属性</el-radio-button>
            <el-radio-button label="action">动作</el-radio-button>
            <el-radio-button label="event">事件</el-radio-button>
          </el-radio-group>
          <el-input
            v-model="keyword"
            clearable
            placeholder="搜索点位"
            class="point-search"
          >
            <template #prefix>
              <el-icon><Search /></el-icon>
            </template>
          </el-input>
        </div>

        <el-alert
          v-if="bindingsError"
          :title="bindingsError"
          type="error"
          :closable="false"
          show-icon
          class="inline-alert"
        />

        <div v-loading="modelLoading || bindingsLoading" class="point-list-shell">
          <el-scrollbar class="point-list">
            <button
              v-for="point in filteredPoints"
              :key="point.key"
              type="button"
              class="point-row"
              :class="{ active: selectedPoint?.key === point.key }"
              @click="selectPoint(point)"
            >
              <span class="point-main">
                <span class="point-title">{{ point.name || point.identifier }}</span>
                <code>{{ point.identifier }}</code>
              </span>
              <span class="point-side">
                <el-tag size="small" effect="plain" type="info">
                  {{ POINT_KIND_LABELS[point.kind] }}
                </el-tag>
                <el-tag
                  v-if="bindingFor(point)"
                  size="small"
                  effect="plain"
                  :type="bindingFor(point)?.enabled ? 'success' : 'warning'"
                >
                  {{ bindingFor(point)?.enabled ? '已绑定' : '已停用' }}
                </el-tag>
                <span v-else class="unbound">未绑定</span>
              </span>
            </button>

            <el-empty
              v-if="!filteredPoints.length"
              :description="model ? '没有匹配的点位' : '物模型尚未加载'"
              :image-size="64"
            />
          </el-scrollbar>
        </div>
      </section>

      <section class="editor-panel">
        <template v-if="selectedPoint && bindingsLoaded && !bindingsLoading">
          <div class="editor-head">
            <div class="editor-title">
              <div>
                <h3>{{ selectedPoint.name || selectedPoint.identifier }}</h3>
                <code>{{ selectedPoint.identifier }}</code>
              </div>
              <el-tag effect="plain">
                {{ POINT_KIND_LABELS[selectedPoint.kind] }}
              </el-tag>
            </div>
            <div class="editor-status">
              <el-switch
                v-model="draft.enabled"
                active-text="启用"
                :disabled="!selectedPoint.id"
              />
              <span v-if="dirty" class="dirty-label">未保存</span>
            </div>
          </div>

          <el-alert
            v-if="!selectedPoint.id"
            title="该点位尚未写入服务端，请先保存物模型后重新加载。"
            type="warning"
            :closable="false"
            show-icon
            class="section-alert"
          />

          <el-form label-position="top" class="binding-form">
            <div class="form-grid">
              <el-form-item label="采集方式">
                <el-select v-model="draft.collection_mode" class="full-width">
                  <el-option label="周期轮询" value="poll" />
                  <el-option
                    label="持续上报"
                    value="stream"
                    :disabled="selectedProfile?.protocol_type === 'modbus_tcp'"
                  />
                  <el-option label="按需读取" value="on_demand" />
                </el-select>
              </el-form-item>
              <el-form-item label="轮询组">
                <el-input
                  v-model="draft.poll_group"
                  :disabled="draft.collection_mode !== 'poll'"
                  placeholder="例如 fast"
                />
              </el-form-item>
            </div>

            <div
              v-if="selectedProfile?.protocol_type === 'modbus_tcp'"
              class="modbus-editor"
            >
              <div class="mapping-summary">
                <strong>{{ modbusSummary }}</strong>
                <span>{{ selectedPoint.identifier }}</span>
              </div>
              <div class="form-grid modbus-grid">
                <el-form-item label="寄存器区">
                  <el-select v-model="modbusDraft.area" class="full-width" @change="handleModbusAreaChange">
                    <el-option label="线圈 Coil" value="coil" />
                    <el-option label="离散输入 Discrete Input" value="discrete_input" />
                    <el-option label="保持寄存器 Holding Register" value="holding_register" />
                    <el-option label="输入寄存器 Input Register" value="input_register" />
                  </el-select>
                </el-form-item>
                <el-form-item label="起始地址">
                  <el-input-number
                    v-model="modbusDraft.address"
                    class="full-width"
                    :min="0"
                    :max="65535"
                    controls-position="right"
                    @change="applyModbusConfig"
                  />
                </el-form-item>
                <el-form-item label="从站 Unit ID">
                  <el-input-number
                    v-model="modbusDraft.unitId"
                    class="full-width"
                    :min="0"
                    :max="255"
                    controls-position="right"
                    @change="applyModbusConfig"
                  />
                </el-form-item>
                <el-form-item label="数据类型">
                  <el-select
                    v-model="modbusDraft.dataType"
                    class="full-width"
                    @change="handleModbusDataTypeChange"
                  >
                    <el-option label="Bool" value="bool" />
                    <el-option label="Int16" value="int16" />
                    <el-option label="UInt16" value="uint16" />
                    <el-option label="Int32" value="int32" />
                    <el-option label="UInt32" value="uint32" />
                    <el-option label="Float32" value="float32" />
                    <el-option label="Float64" value="float64" />
                    <el-option label="String" value="string" />
                    <el-option label="Bytes" value="bytes" />
                  </el-select>
                </el-form-item>
                <el-form-item label="寄存器数量">
                  <el-input-number
                    v-model="modbusDraft.quantity"
                    class="full-width"
                    :min="1"
                    :max="125"
                    controls-position="right"
                    @change="applyModbusConfig"
                  />
                </el-form-item>
                <el-form-item label="字节序">
                  <el-select v-model="modbusDraft.byteOrder" class="full-width" @change="applyModbusConfig">
                    <el-option label="大端 Big Endian" value="big" />
                    <el-option label="小端 Little Endian" value="little" />
                  </el-select>
                </el-form-item>
                <el-form-item label="字序">
                  <el-select v-model="modbusDraft.wordOrder" class="full-width" @change="applyModbusConfig">
                    <el-option label="高字在前 Big" value="big" />
                    <el-option label="低字在前 Little" value="little" />
                  </el-select>
                </el-form-item>
                <el-form-item label="缩放 Scale">
                  <el-input-number
                    v-model="modbusDraft.scale"
                    class="full-width"
                    :step="0.1"
                    controls-position="right"
                    @change="applyModbusConfig"
                  />
                </el-form-item>
                <el-form-item label="偏移 Offset">
                  <el-input-number
                    v-model="modbusDraft.offset"
                    class="full-width"
                    :step="0.1"
                    controls-position="right"
                    @change="applyModbusConfig"
                  />
                </el-form-item>
              </div>
            </div>

            <el-form-item label="协议绑定配置">
              <div class="config-toolbar">
                <span>
                  {{ protocolLabel(selectedProfile?.protocol_type) }} /
                  {{ selectedProfile?.driver_name || '-' }}
                </span>
                <el-button
                  link
                  type="primary"
                  :icon="MagicStick"
                  @click="applyTemplate"
                >
                  填充协议模板
                </el-button>
              </div>
              <el-input
                v-model="draft.binding_config"
                type="textarea"
                :rows="14"
                class="code-input"
                spellcheck="false"
                @blur="syncModbusDraftFromJson"
              />
            </el-form-item>
          </el-form>

          <el-alert
            v-if="draftError"
            :title="draftError"
            type="error"
            :closable="false"
            show-icon
            class="section-alert"
          />
          <el-alert
            v-if="validationMessage"
            :title="validationMessage"
            :type="validationSuccess ? 'success' : 'warning'"
            :closable="false"
            show-icon
            class="section-alert"
          />

          <div class="editor-actions">
            <el-button
              :disabled="!selectedPoint.id"
              :loading="validating"
              @click="validateBinding"
            >
              校验配置
            </el-button>
            <el-button
              v-if="draft.id"
              type="danger"
              plain
              :loading="removing"
              @click="unbind"
            >
              解绑
            </el-button>
            <el-button
              type="primary"
              :disabled="!selectedPoint.id"
              :loading="saving"
              @click="saveBinding"
            >
              保存绑定
            </el-button>
          </div>
        </template>

        <el-skeleton
          v-else-if="bindingsLoading || !bindingsLoaded"
          :rows="8"
          animated
        />
        <el-empty
          v-else
          description="选择左侧点位开始配置"
          :image-size="80"
        />
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { MagicStick, Refresh, Search } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import pointBindingApi from '../../../services/api/pointBinding'
import type {
  CollectionMode,
  PointKind,
  ProductPointBinding,
  ProductProtocolProfile
} from '../../../services/api/types'
import type { ProductModel } from '../../../services/api/types'
import {
  POINT_KIND_LABELS,
  defaultBindingConfig,
  getBindingId,
  getErrorMessage,
  getProfileId,
  isApiSuccess,
  pointEntriesFromModel,
  prettyJsonText,
  protocolLabel,
  validateJsonText
} from '../types'
import type { PointEntry } from '../types'

const props = defineProps<{
  productId: number
  model: ProductModel | null
  modelLoading: boolean
  profiles: ProductProtocolProfile[]
  profilesLoading: boolean
  profilesError?: string
}>()

interface BindingDraft {
  id: number
  profile_id: number
  point_kind: PointKind
  point_id: number
  collection_mode: CollectionMode
  poll_group: string
  binding_config: string
  enabled: boolean
}

interface ModbusDraft {
  area: string
  address: number
  unitId: number
  dataType: string
  quantity: number
  byteOrder: string
  wordOrder: string
  scale: number
  offset: number
}

const MODBUS_AREA_LABELS: Record<string, string> = {
  coil: '线圈',
  discrete_input: '离散输入',
  holding_register: '保持寄存器',
  input_register: '输入寄存器'
}

const points = computed(() => pointEntriesFromModel(props.model))
const selectedProfileId = ref<number>()
const selectedPointKey = ref('')
const filterKind = ref<'all' | PointKind>('all')
const keyword = ref('')
const bindings = ref<ProductPointBinding[]>([])
const bindingsLoading = ref(false)
const bindingsLoaded = ref(false)
const bindingsError = ref('')
const saving = ref(false)
const validating = ref(false)
const removing = ref(false)
const draftError = ref('')
const validationMessage = ref('')
const validationSuccess = ref(false)
const initialSnapshot = ref('')
let bindingLoadSequence = 0

const draft = reactive<BindingDraft>({
  id: 0,
  profile_id: 0,
  point_kind: 'property',
  point_id: 0,
  collection_mode: 'poll',
  poll_group: '',
  binding_config: '{}',
  enabled: true
})
const modbusDraft = reactive<ModbusDraft>({
  area: 'holding_register',
  address: 0,
  unitId: 1,
  dataType: 'uint16',
  quantity: 1,
  byteOrder: 'big',
  wordOrder: 'big',
  scale: 1,
  offset: 0
})

const modbusSummary = computed(() => {
  const area = MODBUS_AREA_LABELS[modbusDraft.area] || modbusDraft.area
  return `${area} · 地址 ${modbusDraft.address} · Unit ${modbusDraft.unitId} · ${modbusDraft.dataType}`
})

const selectedProfile = computed(() => {
  return props.profiles.find(
    (profile) => getProfileId(profile) === selectedProfileId.value
  )
})

const filteredPoints = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  return points.value.filter((point) => {
    const kindMatched = filterKind.value === 'all' || point.kind === filterKind.value
    const queryMatched =
      !query ||
      point.identifier.toLowerCase().includes(query) ||
      point.name.toLowerCase().includes(query)
    return kindMatched && queryMatched
  })
})

const selectedPoint = computed(() => {
  return points.value.find((point) => point.key === selectedPointKey.value)
})

const bindingMap = computed(() => {
  const map = new Map<string, ProductPointBinding>()
  for (const binding of bindings.value) {
    map.set(`${binding.point_kind}:${binding.point_id}`, binding)
  }
  return map
})

const draftSnapshot = computed(() =>
  JSON.stringify({
    id: draft.id,
    profile_id: draft.profile_id,
    point_kind: draft.point_kind,
    point_id: draft.point_id,
    collection_mode: draft.collection_mode,
    poll_group: draft.poll_group,
    binding_config: draft.binding_config,
    enabled: draft.enabled
  })
)

const dirty = computed(
  () => Boolean(selectedPoint.value) && draftSnapshot.value !== initialSnapshot.value
)

watch(
  () => props.profiles.map((profile) => getProfileId(profile)).join(','),
  () => {
    const currentValid = props.profiles.some(
      (profile) => getProfileId(profile) === selectedProfileId.value
    )
    if (!currentValid) {
      selectedProfileId.value = getProfileId(props.profiles[0])
    }
  },
  { immediate: true }
)

watch(
  selectedProfileId,
  (profileId) => {
    if (profileId) {
      void loadBindings()
    }
  },
  { immediate: true }
)

watch(
  () => props.model,
  () => {
    if (!selectedPoint.value) {
      selectFirstPoint()
      return
    }
    syncDraft(selectedPoint.value)
  },
  { deep: true }
)

async function handleProfileChange(profileId: number) {
  if (profileId === selectedProfileId.value) return
  if (!(await confirmDiscard())) return
  selectedProfileId.value = profileId
}

async function selectPoint(point: PointEntry) {
  if (point.key === selectedPointKey.value) return
  if (!(await confirmDiscard())) return
  selectedPointKey.value = point.key
  syncDraft(point)
}

function selectFirstPoint() {
  const first = points.value.find((point) => point.id > 0) || points.value[0]
  if (!first) {
    selectedPointKey.value = ''
    return
  }
  selectedPointKey.value = first.key
  syncDraft(first)
}

function syncDraft(point: PointEntry) {
  const binding = bindingFor(point)
  const profileId = selectedProfileId.value ?? 0
  const protocolType = selectedProfile.value?.protocol_type
  const defaultMode: CollectionMode =
    protocolType === 'modbus_tcp'
      ? point.kind === 'property'
        ? 'poll'
        : 'on_demand'
      : point.kind === 'property'
        ? 'poll'
        : point.kind === 'action'
          ? 'on_demand'
          : 'stream'

  Object.assign(draft, {
    id: getBindingId(binding),
    profile_id: profileId,
    point_kind: point.kind,
    point_id: point.id,
    collection_mode: binding?.collection_mode ?? defaultMode,
    poll_group: binding?.poll_group ?? '',
    binding_config: prettyJsonText(
      binding?.binding_config,
      defaultBindingConfig(protocolType, point.kind)
    ),
    enabled: binding?.enabled ?? true
  })
  initialSnapshot.value = draftSnapshot.value
  draftError.value = ''
  validationMessage.value = ''
  validationSuccess.value = false
  syncModbusDraftFromJson()
}

function bindingFor(point: PointEntry): ProductPointBinding | undefined {
  if (!point.id) return undefined
  return bindingMap.value.get(`${point.kind}:${point.id}`)
}

async function loadBindings() {
  const sequence = ++bindingLoadSequence
  bindingsLoaded.value = false
  bindings.value = []
  bindingsError.value = ''
  const profileId = selectedProfileId.value
  if (!profileId) {
    selectedPointKey.value = ''
    bindingsLoaded.value = true
    return
  }

  if (draft.profile_id !== profileId) {
    selectedPointKey.value = ''
  }

  bindingsLoading.value = true
  try {
    const response = await pointBindingApi.listByProfile(profileId)
    if (sequence !== bindingLoadSequence) return
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '加载点位绑定失败')
    }
    bindings.value = Array.isArray(response.data) ? response.data : []
    bindingsLoaded.value = true
    if (!selectedPoint.value) {
      selectFirstPoint()
    } else {
      syncDraft(selectedPoint.value)
    }
  } catch (error) {
    if (sequence !== bindingLoadSequence) return
    bindingsError.value = getErrorMessage(error, '加载点位绑定失败')
    if (draft.profile_id !== profileId) {
      selectedPointKey.value = ''
    }
  } finally {
    if (sequence === bindingLoadSequence) {
      bindingsLoading.value = false
    }
  }
}

function applyTemplate() {
  const point = selectedPoint.value
  if (!point) return
  draft.binding_config = defaultBindingConfig(
    selectedProfile.value?.protocol_type,
    point.kind
  )
  syncModbusDraftFromJson()
  validationMessage.value = ''
}

async function validateBinding() {
  draftError.value = ''
  validationMessage.value = ''
  if (selectedProfile.value?.protocol_type === 'modbus_tcp') {
    applyModbusConfig()
  }
  const error = validateJsonText(draft.binding_config, true)
  if (error) {
    draftError.value = error
    return
  }

  validating.value = true
  try {
    const response = await pointBindingApi.validate({
      protocol_type: selectedProfile.value?.protocol_type ?? '',
      binding_config: draft.binding_config
    })
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '校验绑定失败')
    }
    validationSuccess.value = response.data?.valid !== false
    validationMessage.value = validationSuccess.value
      ? '配置格式与协议字段校验通过'
      : (response.data?.errors || []).join('；') || '配置校验未通过'
  } catch (error) {
    validationSuccess.value = false
    validationMessage.value = getErrorMessage(error, '校验绑定失败')
  } finally {
    validating.value = false
  }
}

async function saveBinding() {
  draftError.value = ''
  validationMessage.value = ''
  const point = selectedPoint.value
  const profileId = selectedProfileId.value
  if (!point?.id || !profileId) return
  if (selectedProfile.value?.protocol_type === 'modbus_tcp') {
    applyModbusConfig()
  }
  const jsonError = validateJsonText(draft.binding_config, true)
  if (jsonError) {
    draftError.value = jsonError
    return
  }

  saving.value = true
  try {
    const payload = {
      profile_id: profileId,
      point_kind: point.kind,
      point_id: point.id,
      collection_mode: draft.collection_mode,
      poll_group: draft.poll_group.trim(),
      binding_config: draft.binding_config.trim(),
      enabled: draft.enabled
    }

    const response = draft.id
      ? await pointBindingApi.update(draft.id, payload)
      : await pointBindingApi.create(profileId, payload)

    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '保存点位绑定失败')
    }
    ElMessage.success('点位绑定已保存')
    try {
      const reloadResponse = await pointBindingApi.reloadRuntime(profileId)
      if (!isApiSuccess(reloadResponse)) {
        throw new Error(reloadResponse?.msg || '重载运行通道失败')
      }
    } catch (reloadError) {
      ElMessage.warning(`绑定已保存，但运行通道重载失败：${getErrorMessage(reloadError, '重载失败')}`)
    }
    await loadBindings()
  } catch (error) {
    draftError.value = getErrorMessage(error, '保存点位绑定失败')
  } finally {
    saving.value = false
  }
}

function syncModbusDraftFromJson(): void {
  if (selectedProfile.value?.protocol_type !== 'modbus_tcp') return
  let config: Record<string, unknown>
  try {
    config = JSON.parse(draft.binding_config || '{}') as Record<string, unknown>
  } catch {
    return
  }
  modbusDraft.area = String(config.area || 'holding_register')
  modbusDraft.address = numberFromConfig(config.address, 0)
  modbusDraft.unitId = numberFromConfig(config.unitId ?? config.unit_id, 1)
  modbusDraft.dataType = normalizeModbusDataType(
    String(config.dataType ?? config.data_type ?? 'uint16')
  )
  modbusDraft.quantity = numberFromConfig(
    config.quantity ?? config.length,
    modbusRegisterCount(modbusDraft.dataType)
  )
  modbusDraft.byteOrder = String(config.byteOrder ?? config.byte_order ?? 'big')
  modbusDraft.wordOrder = String(config.wordOrder ?? config.word_order ?? 'big')
  modbusDraft.scale = numberFromConfig(config.scale, 1)
  modbusDraft.offset = numberFromConfig(config.offset, 0)
}

function applyModbusConfig(): void {
  if (selectedProfile.value?.protocol_type !== 'modbus_tcp') return
  draft.binding_config = JSON.stringify(
    {
      area: modbusDraft.area,
      address: modbusDraft.address,
      unitId: modbusDraft.unitId,
      dataType: modbusDraft.dataType,
      quantity: modbusDraft.quantity,
      byteOrder: modbusDraft.byteOrder,
      wordOrder: modbusDraft.wordOrder,
      scale: modbusDraft.scale,
      offset: modbusDraft.offset
    },
    null,
    2
  )
}

function handleModbusDataTypeChange(): void {
  modbusDraft.quantity = modbusRegisterCount(modbusDraft.dataType)
  if (modbusDraft.dataType === 'bool' && modbusDraft.area === 'holding_register') {
    modbusDraft.quantity = 1
  }
  applyModbusConfig()
}

function handleModbusAreaChange(): void {
  if (modbusDraft.area === 'coil' || modbusDraft.area === 'discrete_input') {
    modbusDraft.dataType = 'bool'
    modbusDraft.quantity = 1
  } else if (modbusDraft.dataType === 'bool') {
    modbusDraft.quantity = 1
  } else {
    modbusDraft.quantity = modbusRegisterCount(modbusDraft.dataType)
  }
  applyModbusConfig()
}

function normalizeModbusDataType(value: string): string {
  switch (value.toLowerCase()) {
    case 'float':
    case 'real':
      return 'float32'
    case 'double':
    case 'lreal':
      return 'float64'
    case 'int':
    case 'short':
      return 'int16'
    case 'uint':
    case 'ushort':
    case 'word':
      return 'uint16'
    case 'dint':
    case 'long':
      return 'int32'
    case 'udint':
    case 'dword':
      return 'uint32'
    default:
      return value
  }
}

function modbusRegisterCount(dataType: string): number {
  switch (dataType) {
    case 'int32':
    case 'uint32':
    case 'float32':
      return 2
    case 'int64':
    case 'uint64':
    case 'float64':
      return 4
    case 'string':
    case 'bytes':
      return 1
    default:
      return 1
  }
}

function numberFromConfig(value: unknown, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

async function unbind() {
  if (!draft.id) return
  try {
    await ElMessageBox.confirm('确定解除当前点位的协议绑定吗？', '解绑点位', {
      confirmButtonText: '解绑',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }

  removing.value = true
  try {
    const response = await pointBindingApi.remove(draft.id)
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '解除绑定失败')
    }
    ElMessage.success('点位绑定已解除')
    try {
      const reloadResponse = await pointBindingApi.reloadRuntime(draft.profile_id)
      if (!isApiSuccess(reloadResponse)) {
        throw new Error(reloadResponse?.msg || '重载运行通道失败')
      }
    } catch (reloadError) {
      ElMessage.warning(`绑定已解除，但运行通道重载失败：${getErrorMessage(reloadError, '重载失败')}`)
    }
    await loadBindings()
  } catch (error) {
    draftError.value = getErrorMessage(error, '解除绑定失败')
  } finally {
    removing.value = false
  }
}

async function confirmDiscard(): Promise<boolean> {
  if (!dirty.value) return true
  try {
    await ElMessageBox.confirm(
      '当前点位绑定有未保存修改，继续操作将丢失这些修改。',
      '未保存修改',
      {
        confirmButtonText: '继续',
        cancelButtonText: '返回编辑',
        type: 'warning'
      }
    )
    return true
  } catch {
    return false
  }
}

function handleBeforeUnload(event: BeforeUnloadEvent): void {
  if (!dirty.value) return
  event.preventDefault()
  event.returnValue = ''
}

onBeforeRouteLeave(async () => {
  return confirmDiscard()
})

onMounted(() => {
  window.addEventListener('beforeunload', handleBeforeUnload)
})

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
})

defineExpose({
  confirmDiscard
})
</script>

<style scoped>
.bindings-tab {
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
  overflow: hidden;
  color: #64748b;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.profile-select {
  width: min(360px, 45vw);
}

.profile-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.section-alert {
  margin-bottom: 12px;
}

.inline-alert {
  margin: 0 12px 12px;
}

.binding-layout {
  display: grid;
  grid-template-columns: minmax(270px, 0.8fr) minmax(420px, 1.6fr);
  min-height: 540px;
  overflow: hidden;
  border: 1px solid #e4e9f0;
  border-radius: 8px;
}

.point-panel {
  min-width: 0;
  border-right: 1px solid #e4e9f0;
  background: #fbfcfe;
}

.point-panel-head {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-bottom: 1px solid #e8ecf2;
}

.point-search {
  width: 100%;
}

.point-list-shell {
  min-height: 440px;
}

.point-list {
  height: 480px;
}

.point-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  padding: 12px 14px;
  border: 0;
  border-bottom: 1px solid #eef1f5;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.point-row:hover {
  background: #f4f7fb;
}

.point-row.active {
  background: #eef5ff;
  box-shadow: inset 3px 0 0 #409eff;
}

.point-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.point-title {
  overflow: hidden;
  color: #1f2937;
  font-size: 13px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.point-main code {
  overflow: hidden;
  margin-top: 3px;
  color: #64748b;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.point-side {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}

.unbound {
  color: #64748b;
  font-size: 11px;
}

.editor-panel {
  min-width: 0;
  padding: 18px 20px 20px;
  background: #fff;
}

.editor-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.editor-title {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.editor-title h3 {
  margin: 0 0 4px;
  color: #1f2937;
  font-size: 16px;
}

.editor-title code {
  color: #64748b;
  font-size: 12px;
}

.editor-status {
  display: flex;
  align-items: center;
  gap: 10px;
}

.dirty-label {
  color: #b76e00;
  font-size: 12px;
}

.binding-form {
  max-width: 900px;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}

.full-width {
  width: 100%;
}

.modbus-editor {
  margin: 4px 0 18px;
  padding: 14px 16px 0;
  border: 1px solid #dbe4ee;
  border-radius: 8px;
  background: #f8fafc;
}

.mapping-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.mapping-summary strong {
  color: #0f172a;
  font-size: 14px;
  font-weight: 600;
}

.mapping-summary span {
  color: #64748b;
  font: 12px/1.4 Consolas, Monaco, monospace;
}

.modbus-grid {
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0 14px;
}

.config-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  color: #667085;
  font-size: 12px;
}

.code-input :deep(textarea) {
  font-family: Consolas, Monaco, 'Courier New', monospace;
  font-size: 12px;
  line-height: 1.65;
}

.editor-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 4px;
}

@media (max-width: 960px) {
  .binding-layout {
    grid-template-columns: 1fr;
  }

  .point-panel {
    border-right: 0;
    border-bottom: 1px solid #e4e9f0;
  }

  .point-list {
    height: 280px;
  }

  .point-list-shell {
    min-height: 220px;
  }
}

@media (max-width: 680px) {
  .tab-toolbar,
  .editor-head {
    align-items: stretch;
    flex-direction: column;
  }

  .profile-select {
    width: 100%;
  }

  .profile-actions {
    width: 100%;
  }

  .form-grid {
    grid-template-columns: 1fr;
  }

  .modbus-grid {
    grid-template-columns: 1fr;
  }

  .editor-panel {
    padding: 16px 14px;
  }
}
</style>
