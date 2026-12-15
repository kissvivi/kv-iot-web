<template>
  <div class="view-page">
    <el-skeleton v-if="loading && !device" :rows="8" animated />

    <el-result
      v-else-if="error && !device"
      icon="error"
      title="设备详情加载失败"
      :sub-title="error"
    >
      <template #extra>
        <el-button type="primary" @click="loadDevice">重新加载</el-button>
        <el-button @click="goBack">返回列表</el-button>
      </template>
    </el-result>

    <template v-else-if="device">
      <header class="detail-header">
        <div class="title-area">
          <el-button text :icon="ArrowLeft" @click="goBack">返回</el-button>
          <div>
            <h1>{{ device.name || '未命名设备' }}</h1>
            <div class="meta-line">
              <span>{{ device.device_no || '-' }}</span>
              <button
                v-if="device.product_id"
                type="button"
                class="entity-link"
                @click="openProduct(device.product_id)"
              >
                产品 {{ productName }}
              </button>
              <span v-else>产品 -</span>
              <span>协议版本 {{ device.profile_id || '-' }}</span>
              <button
                v-if="device.channel_instance_id"
                type="button"
                class="entity-link"
                @click="openChannel(device.channel_instance_id)"
              >
                通道 {{ channelName }}
              </button>
              <span v-else>通道 -</span>
              <el-tag :type="deviceStatusMeta(device.status).type" effect="light">
                {{ deviceStatusMeta(device.status).label }}
              </el-tag>
            </div>
          </div>
        </div>
        <div class="action-row">
          <el-button :icon="Refresh" :loading="loading" @click="loadDevice">刷新</el-button>
          <el-button :icon="Iphone" @click="mobileAccessVisible = true">
            手机访问
          </el-button>
          <el-button :icon="Key" @click="apiAccessVisible = true">
            外部 API
          </el-button>
          <el-button type="primary" :icon="Promotion" @click="commandVisible = true">
            执行动作
          </el-button>
        </div>
      </header>

      <el-alert
        v-if="error"
        class="page-alert"
        type="warning"
        :closable="false"
        show-icon
        :title="error"
      />

      <div class="content-shell">
        <el-tabs v-model="activeTab">
          <el-tab-pane label="基础信息" name="basic">
            <el-descriptions :column="2" border>
              <el-descriptions-item label="设备名称">{{ device.name || '-' }}</el-descriptions-item>
              <el-descriptions-item label="设备编号">{{ device.device_no || '-' }}</el-descriptions-item>
              <el-descriptions-item label="产品">
                <el-button
                  v-if="device.product_id"
                  link
                  type="primary"
                  @click="openProduct(device.product_id)"
                >
                  {{ productName }}
                </el-button>
                <span v-else>-</span>
              </el-descriptions-item>
              <el-descriptions-item label="产品标识">{{ device.product_key || '-' }}</el-descriptions-item>
              <el-descriptions-item label="协议版本">{{ device.profile_id || '-' }}</el-descriptions-item>
              <el-descriptions-item label="通信通道">
                <el-button
                  v-if="device.channel_instance_id"
                  link
                  type="primary"
                  @click="openChannel(device.channel_instance_id)"
                >
                  {{ channelName }}
                </el-button>
                <span v-else>-</span>
              </el-descriptions-item>
              <el-descriptions-item label="最近上报">
                {{ formatDateTime(device.last_seen_at || device.last_time) }}
              </el-descriptions-item>
              <el-descriptions-item label="更新时间">{{ formatDateTime(device.UpdatedAt) }}</el-descriptions-item>
              <el-descriptions-item label="设备描述" :span="2">
                {{ device.desc || '-' }}
              </el-descriptions-item>
            </el-descriptions>
          </el-tab-pane>

          <el-tab-pane label="点位绑定" name="bindings">
            <el-alert
              v-if="bindingError"
              class="tab-alert"
              type="error"
              :closable="false"
              show-icon
              :title="bindingError"
            />
            <div class="tab-toolbar">
              <span class="tab-caption">设备级协议点位绑定</span>
              <div class="toolbar-actions">
                <el-button :icon="Refresh" :loading="bindingLoading" @click="loadBindings">
                  刷新
                </el-button>
                <el-button :icon="RefreshRight" :loading="bindingSyncing" @click="syncBindings">
                  同步产品点位
                </el-button>
                <el-button type="primary" :icon="Plus" @click="openCreateBinding">
                  新增绑定
                </el-button>
              </div>
            </div>
            <el-table v-loading="bindingLoading" :data="bindings">
              <el-table-column prop="product_point_binding_id" label="产品点位绑定" width="150" />
              <el-table-column label="属性 / 点位" min-width="180">
                <template #default="{ row }">
                  <div class="binding-point">
                    <strong>{{ productBindingLabel(row.product_point_binding_id) }}</strong>
                    <span>{{ productBindingIdentifier(row.product_point_binding_id) }}</span>
                  </div>
                </template>
              </el-table-column>
              <el-table-column label="Modbus 映射" min-width="220">
                <template #default="{ row }">
                  <span class="mono-text">{{ bindingMappingSummary(row) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="通道" min-width="150">
                <template #default="{ row }">{{ channelById(row.channel_instance_id) }}</template>
              </el-table-column>
              <el-table-column label="覆盖配置" min-width="240">
                <template #default="{ row }">
                  <span class="mono-text">{{ row.binding_override || '无覆盖' }}</span>
                </template>
              </el-table-column>
              <el-table-column label="启用" width="100">
                <template #default="{ row }">
                  <el-switch
                    v-model="row.enabled"
                    :loading="bindingUpdatingId === bindingId(row)"
                    @change="toggleBinding(row)"
                  />
                </template>
              </el-table-column>
              <el-table-column label="操作" width="190" fixed="right">
                <template #default="{ row }">
                  <el-tooltip content="实际读取测试" placement="top">
                    <el-button
                      link
                      type="success"
                      :icon="Connection"
                      :loading="bindingTestingId === bindingId(row)"
                      aria-label="实际读取测试"
                      @click="testBinding(row)"
                    />
                  </el-tooltip>
                  <el-tooltip content="编辑覆盖配置" placement="top">
                    <el-button
                      link
                      type="primary"
                      :icon="Edit"
                      aria-label="编辑点位绑定"
                      @click="openEditBinding(row)"
                    />
                  </el-tooltip>
                  <el-tooltip content="删除绑定" placement="top">
                    <el-button
                      link
                      type="danger"
                      :icon="Delete"
                      aria-label="删除点位绑定"
                      @click="removeBinding(row)"
                    />
                  </el-tooltip>
                </template>
              </el-table-column>
              <template #empty>
                <el-empty description="暂无设备点位绑定" />
              </template>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="最新状态" name="state">
            <el-alert
              v-if="stateError"
              class="tab-alert"
              type="error"
              :closable="false"
              show-icon
              :title="stateError"
            />
            <div class="tab-toolbar">
              <span class="tab-caption">来自运行服务的最近一次点位采样</span>
              <el-button :icon="Refresh" :loading="stateLoading" @click="loadState">刷新</el-button>
            </div>
            <el-table v-loading="stateLoading" :data="states">
              <el-table-column prop="point_identifier" label="点位" min-width="180" />
              <el-table-column label="值" min-width="180">
                <template #default="{ row }">{{ formatValue(row.value) }}</template>
              </el-table-column>
              <el-table-column prop="data_type" label="类型" width="110" />
              <el-table-column label="质量" width="120">
                <template #default="{ row }">
                  <el-tag :type="qualityMeta(row.quality).type" effect="light">
                    {{ qualityMeta(row.quality).label }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="采集时间" width="190">
                <template #default="{ row }">{{ formatDateTime(row.timestamp) }}</template>
              </el-table-column>
              <el-table-column label="说明" min-width="160">
                <template #default="{ row }">{{ row.quality === 'good' ? '-' : '数据质量异常' }}</template>
              </el-table-column>
              <template #empty>
                <el-empty description="暂无最新状态" />
              </template>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="历史时序" name="telemetry">
            <div class="tab-toolbar">
              <span class="tab-caption">最近 24 小时采样，折线图支持多属性对比</span>
              <el-button :icon="Refresh" :loading="historyLoading" @click="loadHistory">
                刷新
              </el-button>
            </div>
            <el-alert
              v-if="historyError"
              class="tab-alert"
              type="error"
              :closable="false"
              show-icon
              :title="historyError"
            />
            <TelemetryTrend :samples="historySamples" />
            <el-table v-loading="historyLoading" :data="historySamples">
              <el-table-column label="采集时间" width="190">
                <template #default="{ row }">{{ formatDateTime(row.timestamp) }}</template>
              </el-table-column>
              <el-table-column prop="point_identifier" label="点位" min-width="180" />
              <el-table-column label="值" min-width="180">
                <template #default="{ row }">{{ formatValue(row.value) }}</template>
              </el-table-column>
              <el-table-column label="质量" width="120">
                <template #default="{ row }">
                  <el-tag :type="qualityMeta(row.quality).type" effect="light">
                    {{ qualityMeta(row.quality).label }}
                  </el-tag>
                </template>
              </el-table-column>
              <template #empty>
                <el-empty description="暂无历史时序数据" />
              </template>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="指令记录" name="commands">
            <div class="tab-toolbar">
              <span class="tab-caption">当前页面展示本次会话提交的指令结果</span>
              <el-button type="primary" :icon="Promotion" @click="commandVisible = true">
                执行动作
              </el-button>
            </div>
            <el-table :data="recentCommands">
              <el-table-column prop="request_id" label="请求 ID" min-width="220" />
              <el-table-column label="状态" width="120">
                <template #default="{ row }">
                  <el-tag :type="commandStatusMeta(row.status).type" effect="light">
                    {{ commandStatusMeta(row.status).label }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="结果" min-width="220">
                <template #default="{ row }">{{ formatValue(row.result) }}</template>
              </el-table-column>
              <el-table-column label="完成时间" width="190">
                <template #default="{ row }">{{ formatDateTime(row.completed_at) }}</template>
              </el-table-column>
              <el-table-column label="操作" width="90" fixed="right">
                <template #default="{ row }">
                  <el-button text type="primary" @click="openCommandRecord(row)">
                    详情
                  </el-button>
                </template>
              </el-table-column>
              <template #empty>
                <el-empty description="暂无指令记录" />
              </template>
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </div>
    </template>

    <el-drawer
      v-model="commandVisible"
      title="执行动作"
      size="min(480px, 96vw)"
      destroy-on-close
    >
      <el-alert
        type="info"
        :closable="false"
        show-icon
        title="动作参数由产品物模型定义，当前提供通用提交入口。"
      />
      <el-form class="command-form" label-position="top" @submit.prevent>
        <el-form-item label="动作点位">
          <el-select
            v-model="commandForm.pointIdentifier"
            placeholder="请选择当前产品定义的动作"
            filterable
            style="width: 100%"
            @change="handleActionChange"
          >
            <el-option
              v-for="action in productActions"
              :key="action.identifier"
              :label="`${action.name || action.identifier} (${action.identifier})`"
              :value="action.identifier"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="输入参数 JSON">
          <el-input
            v-model="commandForm.inputJson"
            type="textarea"
            :rows="6"
            placeholder='{"parameter": "value"}'
          />
        </el-form-item>
        <el-form-item label="超时时间（毫秒）">
          <el-input-number v-model="commandForm.timeoutMs" :min="100" :step="500" />
        </el-form-item>
      </el-form>

      <el-alert
        v-if="commandError"
        class="tab-alert"
        type="error"
        :closable="false"
        show-icon
        :title="commandError"
      />

      <el-descriptions v-if="commandResult" :column="1" border>
        <el-descriptions-item label="请求 ID">{{ commandResult.request_id }}</el-descriptions-item>
        <el-descriptions-item label="状态">
          <el-tag :type="commandStatusMeta(commandResult.status).type" effect="light">
            {{ commandStatusMeta(commandResult.status).label }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="结果">{{ formatValue(commandResult.result) }}</el-descriptions-item>
        <el-descriptions-item label="错误">{{ commandResult.error || '-' }}</el-descriptions-item>
      </el-descriptions>

      <template #footer>
        <el-button @click="commandVisible = false">关闭</el-button>
        <el-button type="primary" :loading="commandSubmitting" @click="executeCommand">
          提交
        </el-button>
      </template>
    </el-drawer>

    <el-drawer
      v-model="bindingDrawerVisible"
      :title="bindingEditing ? '编辑设备点位绑定' : '新增设备点位绑定'"
      size="min(560px, 96vw)"
      destroy-on-close
      @closed="resetBindingForm"
    >
      <el-form label-position="top" @submit.prevent>
        <el-form-item label="产品点位">
          <el-select
            v-model="bindingForm.product_point_binding_id"
            class="full-width"
            filterable
            :disabled="bindingEditing"
            placeholder="请选择产品协议点位"
          >
            <el-option
              v-for="item in availableProductBindings"
              :key="item.ID || item.id"
              :label="productBindingOptionLabel(item)"
              :value="item.ID || item.id || 0"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="通信通道">
          <el-select
            v-model="bindingForm.channel_instance_id"
            class="full-width"
            filterable
            placeholder="请选择通信通道"
          >
            <el-option
              v-for="channel in channels"
              :key="channelId(channel)"
              :label="channel.instance_name"
              :value="channelId(channel)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="设备级覆盖 JSON">
          <el-input
            v-model="bindingForm.binding_override"
            type="textarea"
            :rows="8"
            class="mono-input"
            spellcheck="false"
          />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="bindingForm.enabled" />
        </el-form-item>
      </el-form>
      <el-alert
        v-if="bindingFormError"
        type="error"
        :closable="false"
        show-icon
        :title="bindingFormError"
      />
      <el-alert
        v-if="bindingTestMessage"
        type="success"
        :closable="false"
        show-icon
        :title="bindingTestMessage"
      />
      <template #footer>
        <el-button @click="bindingDrawerVisible = false">取消</el-button>
        <el-button
          v-if="bindingEditing"
          :icon="Connection"
          :loading="bindingTestingId === bindingForm.id"
          @click="testDraftBinding"
        >
          读取测试
        </el-button>
        <el-button type="primary" :loading="bindingSaving" @click="saveBinding">
          保存
        </el-button>
      </template>
    </el-drawer>

    <DeviceMobileAccessDrawer
      v-model="mobileAccessVisible"
      :device-id="deviceId"
      :device-name="device?.name"
    />
    <DeviceApiAccessDrawer
      v-model="apiAccessVisible"
      :device-id="deviceId"
      :device-name="device?.name"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
  ArrowLeft,
  Connection,
  Delete,
  Edit,
  Iphone,
  Key,
  Plus,
  Promotion,
  Refresh,
  RefreshRight
} from '@element-plus/icons-vue'
import deviceApi from '../../services/api/device'
import devicePointBindingApi from '../../services/api/devicePointBinding'
import stateApi from '../../services/api/state'
import commandApi from '../../services/api/command'
import channelApi from '../../services/api/channel'
import productApi from '../../services/api/product'
import pointBindingApi from '../../services/api/pointBinding'
import runtimeApi from '../../services/api/runtime'
import telemetryApi from '../../services/api/telemetry'
import TelemetryTrend from '../../components/TelemetryTrend.vue'
import DeviceMobileAccessDrawer from './components/DeviceMobileAccessDrawer.vue'
import DeviceApiAccessDrawer from './components/DeviceApiAccessDrawer.vue'
import type {
  ChannelInstance,
  CommandResult,
  Device,
  DevicePointBinding,
  PointSample,
  Product,
  ProductModel,
  ProductPointBinding
} from '../../services/api/types'
import {
  assertSuccess,
  channelId,
  commandStatusMeta,
  deviceStatusMeta,
  extractArray,
  formatDateTime,
  formatValue,
  getErrorMessage,
  qualityMeta
} from '../runtime/status'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const error = ref('')
const device = ref<Device | null>(null)
const product = ref<Product>()
const productModel = ref<ProductModel>()
const channels = ref<ChannelInstance[]>([])
const activeTab = ref('basic')
const mobileAccessVisible = ref(false)
const apiAccessVisible = ref(false)

const bindingLoading = ref(false)
const bindingError = ref('')
const bindings = ref<DevicePointBinding[]>([])
const bindingUpdatingId = ref(0)
const bindingSyncing = ref(false)
const bindingTestingId = ref(0)
const productBindings = ref<ProductPointBinding[]>([])

const bindingDrawerVisible = ref(false)
const bindingEditing = ref(false)
const bindingSaving = ref(false)
const bindingFormError = ref('')
const bindingTestMessage = ref('')
const bindingForm = reactive({
  id: 0,
  product_point_binding_id: 0,
  channel_instance_id: 0,
  binding_override: '{}',
  enabled: true
})

const stateLoading = ref(false)
const stateError = ref('')
const states = ref<PointSample[]>([])
const historyLoading = ref(false)
const historyError = ref('')
const historySamples = ref<PointSample[]>([])

const commandVisible = ref(false)
const commandSubmitting = ref(false)
const commandError = ref('')
const commandResult = ref<CommandResult>()
const recentCommands = ref<CommandResult[]>([])
const commandForm = reactive({
  pointIdentifier: '',
  inputJson: '{}',
  timeoutMs: 3000
})

const deviceId = computed(() => Number(route.params.id))
const productName = computed(
  () => product.value?.name || device.value?.product_key || device.value?.product_id || '-'
)
const channelName = computed(() => channelById(device.value?.channel_instance_id))
const productActions = computed(() => productModel.value?.actions || [])
const boundProductBindingIds = computed(
  () =>
    new Set(
      bindings.value.map((binding) => Number(binding.product_point_binding_id || 0))
    )
)
const availableProductBindings = computed(() => {
  if (bindingEditing.value) return productBindings.value
  return productBindings.value.filter(
    (binding) =>
      binding.enabled !== false &&
      !boundProductBindingIds.value.has(bindingIdOfProduct(binding))
  )
})

async function loadDevice(): Promise<void> {
  if (!Number.isFinite(deviceId.value) || deviceId.value <= 0) {
    error.value = '设备 ID 无效'
    return
  }
  loading.value = true
  error.value = ''
  try {
    const deviceResult = assertSuccess(
      await deviceApi.getDevice({ id: deviceId.value })
    )
    if (Array.isArray(deviceResult)) {
      throw new Error('设备详情返回格式异常')
    }
    device.value = deviceResult
    await Promise.all([
      loadRelatedDeviceOptions(),
      loadBindings(),
      loadState(),
      loadHistory()
    ])
  } catch (loadError) {
    device.value = null
    error.value = getErrorMessage(loadError)
  } finally {
    loading.value = false
  }
}

async function loadRelatedDeviceOptions(): Promise<void> {
  const current = device.value
  if (!current) {
    return
  }
  const tasks: Promise<unknown>[] = [
    channelApi.list().then((response) => {
      if (response.code === 0) {
        channels.value = extractArray(response.data)
      }
    })
  ]
  if (current.product_id) {
    tasks.push(
      productApi.getProductById(current.product_id).then((response) => {
        if (response.code === 0) {
          product.value = response.data
        }
      }),
      productApi.getProductModel(current.product_id).then((response) => {
        if (response.code === 0) {
          productModel.value = response.data
          if (!commandForm.pointIdentifier && productActions.value.length > 0) {
            commandForm.pointIdentifier = productActions.value[0].identifier
            handleActionChange(commandForm.pointIdentifier)
          }
        }
      })
    )
  }
  await Promise.allSettled(tasks)
}

async function loadBindings(): Promise<void> {
  if (!deviceId.value) {
    return
  }
  bindingLoading.value = true
  bindingError.value = ''
  try {
    const profileId = Number(device.value?.profile_id || 0)
    const [bindingResult, productResult] = await Promise.allSettled([
      devicePointBindingApi.listByDevice(deviceId.value),
      profileId > 0 ? pointBindingApi.listByProfile(profileId) : Promise.resolve(null)
    ])
    if (bindingResult.status === 'fulfilled') {
      bindings.value = extractArray(assertSuccess(bindingResult.value))
    } else {
      throw bindingResult.reason
    }
    if (productResult.status === 'fulfilled' && productResult.value) {
      productBindings.value = extractArray(assertSuccess(productResult.value))
    } else if (profileId <= 0) {
      productBindings.value = []
    }
  } catch (loadError) {
    bindings.value = []
    bindingError.value = getErrorMessage(loadError)
  } finally {
    bindingLoading.value = false
  }
}

async function loadState(): Promise<void> {
  if (!deviceId.value) {
    return
  }
  stateLoading.value = true
  stateError.value = ''
  try {
    states.value = extractArray(assertSuccess(await stateApi.getDeviceState(deviceId.value)))
  } catch (loadError) {
    states.value = []
    stateError.value = getErrorMessage(loadError)
  } finally {
    stateLoading.value = false
  }
}

async function loadHistory(): Promise<void> {
  if (!deviceId.value) return
  historyLoading.value = true
  historyError.value = ''
  try {
    const to = new Date()
    const from = new Date(to.getTime() - 24 * 60 * 60 * 1000)
    historySamples.value = extractArray(
      assertSuccess(
        await telemetryApi.query(deviceId.value, {
          from: toLocalDateTime(from),
          to: toLocalDateTime(to),
          limit: 2000
        })
      )
    )
  } catch (loadError) {
    historySamples.value = []
    historyError.value = getErrorMessage(loadError)
  } finally {
    historyLoading.value = false
  }
}

function toLocalDateTime(value: Date): string {
  const pad = (part: number) => String(part).padStart(2, '0')
  return [
    value.getFullYear(),
    '-',
    pad(value.getMonth() + 1),
    '-',
    pad(value.getDate()),
    'T',
    pad(value.getHours()),
    ':',
    pad(value.getMinutes()),
    ':',
    pad(value.getSeconds())
  ].join('')
}

function bindingId(binding: DevicePointBinding): number {
  return binding.ID || binding.id || 0
}

function bindingIdOfProduct(binding: ProductPointBinding): number {
  return binding.ID || binding.id || 0
}

function channelId(channel: ChannelInstance): number {
  return channel.ID || channel.id || 0
}

function pointForProductBinding(productBindingId: number) {
  const binding = productBindings.value.find(
    (item) => bindingIdOfProduct(item) === productBindingId
  )
  if (!binding || !productModel.value) return null
  const pointId = Number(binding.point_id)
  if (binding.point_kind === 'property') {
    return (
      productModel.value.properties.find(
        (item) => Number(item.ID || item.id || 0) === pointId
      ) || null
    )
  }
  if (binding.point_kind === 'action') {
    return (
      productModel.value.actions.find(
        (item) => Number(item.ID || item.id || 0) === pointId
      ) || null
    )
  }
  return (
    productModel.value.events.find(
      (item) => Number(item.ID || item.id || 0) === pointId
    ) || null
  )
}

function productBindingLabel(productBindingId: number): string {
  const binding = productBindings.value.find(
    (item) => bindingIdOfProduct(item) === productBindingId
  )
  const point = pointForProductBinding(productBindingId)
  if (!binding) return `产品绑定 #${productBindingId}`
  const kind =
    binding.point_kind === 'property'
      ? '属性'
      : binding.point_kind === 'action'
        ? '动作'
        : '事件'
  return `${kind} · ${point?.name || point?.identifier || `#${binding.point_id}`}`
}

function productBindingIdentifier(productBindingId: number): string {
  return pointForProductBinding(productBindingId)?.identifier || ''
}

function bindingMappingSummary(binding: DevicePointBinding): string {
  const productBinding = productBindings.value.find(
    (item) => bindingIdOfProduct(item) === Number(binding.product_point_binding_id)
  )
  if (!productBinding) return '-'
  try {
    const base = JSON.parse(productBinding.binding_config || '{}') as Record<string, unknown>
    const override = JSON.parse(binding.binding_override || '{}') as Record<string, unknown>
    const config = { ...base, ...override }
    const area = String(config.area || '-')
    const address = config.address ?? '-'
    const unitId = config.unitId ?? config.unit_id ?? '-'
    const dataType = config.dataType ?? config.data_type ?? '-'
    return `${area} · 地址 ${address} · Unit ${unitId} · ${dataType}`
  } catch {
    return '配置 JSON 无法解析'
  }
}

function productBindingOptionLabel(binding: ProductPointBinding): string {
  const id = bindingIdOfProduct(binding)
  const identifier = productBindingIdentifier(id)
  return identifier ? `${productBindingLabel(id)} (${identifier})` : productBindingLabel(id)
}

function openCreateBinding(): void {
  if (!productBindings.value.length) {
    ElMessage.warning('当前协议版本没有可绑定的产品点位')
    return
  }
  bindingEditing.value = false
  Object.assign(bindingForm, {
    id: 0,
    product_point_binding_id: 0,
    channel_instance_id: Number(device.value?.channel_instance_id || 0),
    binding_override: '{}',
    enabled: true
  })
  bindingFormError.value = ''
  bindingTestMessage.value = ''
  bindingDrawerVisible.value = true
}

function openEditBinding(binding: DevicePointBinding): void {
  bindingEditing.value = true
  Object.assign(bindingForm, {
    id: bindingId(binding),
    product_point_binding_id: Number(binding.product_point_binding_id || 0),
    channel_instance_id: Number(binding.channel_instance_id || device.value?.channel_instance_id || 0),
    binding_override: binding.binding_override || '{}',
    enabled: Boolean(binding.enabled)
  })
  bindingFormError.value = ''
  bindingTestMessage.value = ''
  bindingDrawerVisible.value = true
}

function resetBindingForm(): void {
  bindingFormError.value = ''
  bindingTestMessage.value = ''
}

function parseBindingOverride(): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(bindingForm.binding_override || '{}') as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      bindingFormError.value = '覆盖配置必须是 JSON 对象'
      return null
    }
    bindingFormError.value = ''
    return parsed as Record<string, unknown>
  } catch (error) {
    bindingFormError.value =
      error instanceof Error ? `覆盖配置 JSON 错误：${error.message}` : '覆盖配置 JSON 错误'
    return null
  }
}

async function saveBinding(): Promise<void> {
  if (!deviceId.value) return
  if (!bindingForm.product_point_binding_id) {
    bindingFormError.value = '请选择产品点位'
    return
  }
  if (!bindingForm.channel_instance_id) {
    bindingFormError.value = '请选择通信通道'
    return
  }
  const override = parseBindingOverride()
  if (!override) return
  bindingSaving.value = true
  try {
    const payload = {
      device_id: deviceId.value,
      channel_instance_id: bindingForm.channel_instance_id,
      product_point_binding_id: bindingForm.product_point_binding_id,
      binding_override: JSON.stringify(override),
      enabled: bindingForm.enabled
    }
    if (bindingForm.id) {
      assertSuccess(await devicePointBindingApi.update(bindingForm.id, payload))
    } else {
      assertSuccess(await devicePointBindingApi.create(deviceId.value, payload))
    }
    ElMessage.success(bindingForm.id ? '设备点位绑定已更新' : '设备点位绑定已创建')
    await reloadBindingChannel(bindingForm.channel_instance_id)
    bindingDrawerVisible.value = false
    await loadBindings()
  } catch (error) {
    bindingFormError.value = getErrorMessage(error)
  } finally {
    bindingSaving.value = false
  }
}

async function syncBindings(): Promise<void> {
  if (!deviceId.value) return
  bindingSyncing.value = true
  try {
    const created = extractArray(
      assertSuccess(await devicePointBindingApi.syncFromProfile(deviceId.value))
    )
    ElMessage.success(created.length ? `已同步 ${created.length} 个点位` : '点位绑定已是最新')
    await reloadBindingChannel(Number(device.value?.channel_instance_id || 0))
    await loadBindings()
  } catch (error) {
    ElMessage.error(getErrorMessage(error))
  } finally {
    bindingSyncing.value = false
  }
}

async function removeBinding(binding: DevicePointBinding): Promise<void> {
  const id = bindingId(binding)
  if (!id) return
  try {
    await ElMessageBox.confirm('确定删除该设备点位绑定吗？', '删除点位绑定', {
      type: 'warning',
      confirmButtonText: '删除',
      cancelButtonText: '取消'
    })
  } catch {
    return
  }
  try {
    assertSuccess(await devicePointBindingApi.remove(id))
    ElMessage.success('设备点位绑定已删除')
    await reloadBindingChannel(Number(binding.channel_instance_id || 0))
    await loadBindings()
  } catch (error) {
    ElMessage.error(getErrorMessage(error))
  }
}

async function testBinding(binding: DevicePointBinding): Promise<void> {
  const id = bindingId(binding)
  if (!id || !deviceId.value) return
  bindingTestingId.value = id
  try {
    const result = assertSuccess(await runtimeApi.testPointBinding(deviceId.value, id))
    const sample = result.samples?.[0]
    ElMessage.success(
      sample
        ? `读取成功：${sample.point_identifier} = ${formatValue(sample.value)}`
        : `读取成功，耗时 ${result.duration_ms} ms`
    )
  } catch (error) {
    ElMessage.error(getErrorMessage(error))
  } finally {
    bindingTestingId.value = 0
  }
}

async function testDraftBinding(): Promise<void> {
  if (!bindingForm.id) {
    bindingFormError.value = '请先保存绑定后再执行读取测试'
    return
  }
  if (!deviceId.value) return
  bindingTestingId.value = bindingForm.id
  bindingTestMessage.value = ''
  try {
    const result = assertSuccess(
      await runtimeApi.testPointBinding(deviceId.value, bindingForm.id)
    )
    const sample = result.samples?.[0]
    bindingTestMessage.value = sample
      ? `${sample.point_identifier} = ${formatValue(sample.value)}，耗时 ${result.duration_ms} ms`
      : `读取成功，耗时 ${result.duration_ms} ms`
  } catch (error) {
    bindingFormError.value = getErrorMessage(error)
  } finally {
    bindingTestingId.value = 0
  }
}

async function toggleBinding(binding: DevicePointBinding): Promise<void> {
  const id = bindingId(binding)
  if (!id) {
    ElMessage.warning('点位绑定 ID 无效')
    return
  }
  bindingUpdatingId.value = id
  try {
    assertSuccess(await devicePointBindingApi.update(id, { enabled: binding.enabled }))
    ElMessage.success(binding.enabled ? '点位绑定已启用' : '点位绑定已停用')
    await reloadBindingChannel(Number(binding.channel_instance_id || 0))
  } catch (updateError) {
    binding.enabled = !binding.enabled
    ElMessage.error(getErrorMessage(updateError))
  } finally {
    bindingUpdatingId.value = 0
  }
}

async function reloadBindingChannel(channelInstanceId: number): Promise<void> {
  if (!channelInstanceId) return
  try {
    assertSuccess(await runtimeApi.getChannelStatus(channelInstanceId))
    assertSuccess(await runtimeApi.restartChannel(channelInstanceId))
  } catch {
    // A stopped channel has nothing to reload; the next start reads fresh bindings.
  }
}

function channelById(id?: number): string {
  if (!id) {
    return '-'
  }
  return (
    channels.value.find((channel) => channelId(channel) === id)?.instance_name ||
    String(id)
  )
}

async function executeCommand(): Promise<void> {
  if (!deviceId.value) {
    commandError.value = '设备 ID 无效'
    return
  }
  if (!commandForm.pointIdentifier.trim()) {
    commandError.value = '请输入动作点位标识'
    return
  }
  let input: unknown
  try {
    input = JSON.parse(commandForm.inputJson || '{}')
  } catch {
    commandError.value = '输入参数必须是合法 JSON'
    return
  }
  commandSubmitting.value = true
  commandError.value = ''
  commandResult.value = undefined
  try {
    const result = assertSuccess(
      await commandApi.execute(deviceId.value, {
        point_kind: 'action',
        point_identifier: commandForm.pointIdentifier.trim(),
        input,
        timeout_ms: commandForm.timeoutMs
      })
    )
    commandResult.value = result
    recentCommands.value = [result, ...recentCommands.value]
    ElMessage.success('指令已提交')
  } catch (submitError) {
    commandError.value = getErrorMessage(submitError)
  } finally {
    commandSubmitting.value = false
  }
}

function handleActionChange(identifier: string): void {
  const action = productActions.value.find((item) => item.identifier === identifier)
  if (action?.timeout_ms) {
    commandForm.timeoutMs = action.timeout_ms
  }
  commandForm.inputJson = actionInputTemplate(action?.input_schema)
}

function actionInputTemplate(schemaText?: string): string {
  if (!schemaText) {
    return '{}'
  }
  try {
    const schema = JSON.parse(schemaText) as {
      properties?: Record<string, { const?: unknown; default?: unknown }>
    }
    const input: Record<string, unknown> = {}
    for (const [name, property] of Object.entries(schema.properties || {})) {
      if (property.const !== undefined) {
        input[name] = property.const
      } else if (property.default !== undefined) {
        input[name] = property.default
      }
    }
    return JSON.stringify(input)
  } catch {
    return '{}'
  }
}

function goBack(): void {
  router.push('/layout/device')
}

function openProduct(id?: number): void {
  if (!id) return
  void router.push({ name: 'productDetail', params: { id } })
}

function openChannel(id?: number): void {
  if (!id) return
  void router.push(`/layout/channel/${id}`)
}

function openCommandRecord(command: { request_id: string }): void {
  if (!command.request_id) return
  void router.push({
    path: '/layout/commands',
    query: { requestId: command.request_id }
  })
}

onMounted(loadDevice)
</script>

<style scoped>
.view-page {
  min-width: 0;
  color: #1f2937;
}

.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 24px;
  margin-bottom: 16px;
}

.title-area {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.title-area h1 {
  margin: 4px 0 8px;
  font-size: 20px;
  line-height: 28px;
  font-weight: 500;
}

.meta-line,
.action-row,
.tab-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.meta-line {
  color: #64748b;
  font-size: 12px;
}

.entity-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-primary);
  font: inherit;
  cursor: pointer;
}

.action-row {
  justify-content: flex-end;
}

.page-alert,
.tab-alert {
  margin-bottom: 16px;
}

.content-shell {
  padding: 16px 20px 20px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
}

.tab-toolbar {
  justify-content: space-between;
  margin-bottom: 12px;
}

.tab-caption {
  color: #64748b;
  font-size: 12px;
}

.mono-text {
  font: 12px/1.6 Consolas, Monaco, monospace;
  word-break: break-all;
}

.toolbar-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.binding-point {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.binding-point strong {
  overflow: hidden;
  font-size: 13px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.binding-point span {
  color: #64748b;
  font: 12px/1.4 Consolas, Monaco, monospace;
}

.full-width {
  width: 100%;
}

.mono-input :deep(textarea) {
  font-family: Consolas, Monaco, 'Courier New', monospace;
  font-size: 12px;
  line-height: 1.6;
}

.command-form {
  margin-top: 20px;
}

@media (max-width: 1100px) {
  .detail-header {
    flex-direction: column;
  }

  .action-row {
    justify-content: flex-start;
  }
}

@media (max-width: 768px) {
  .title-area {
    width: 100%;
  }
}
</style>
