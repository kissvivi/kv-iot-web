<template>
  <div class="overview-page">
    <PageHeader
      title="运行概览"
      description="聚合设备、通道与事件状态，快速定位当前运行风险"
    >
      <template #actions>
        <el-button :icon="Refresh" :loading="loading" @click="loadOverview">
          刷新
        </el-button>
      </template>
    </PageHeader>

    <el-skeleton v-if="loading && !hasLoaded" :rows="10" animated />

    <el-result
      v-else-if="error && !hasLoaded"
      icon="error"
      title="运行概览加载失败"
      :sub-title="error"
    >
      <template #extra>
        <el-button type="primary" @click="loadOverview">重新加载</el-button>
      </template>
    </el-result>

    <template v-else>
      <el-alert
        v-if="error"
        class="page-alert"
        type="warning"
        :closable="false"
        show-icon
        :title="`部分数据刷新失败：${error}`"
      />
      <el-alert
        v-if="warning"
        class="page-alert"
        type="warning"
        :closable="false"
        show-icon
        :title="warning"
      />

      <section class="metric-grid" aria-label="平台关键指标">
        <article class="metric-card">
          <div class="metric-icon device-icon"><el-icon><Cpu /></el-icon></div>
          <div>
            <span class="metric-label">设备总数</span>
            <strong class="metric-value">{{ devices.length }}</strong>
            <small>{{ onlineDevices }} 台在线，{{ staleDevices.length }} 台需关注</small>
          </div>
        </article>

        <article class="metric-card">
          <div class="metric-icon success-icon"><el-icon><Connection /></el-icon></div>
          <div>
            <span class="metric-label">通道运行</span>
            <strong class="metric-value">{{ runningChannels }} / {{ channels.length }}</strong>
            <small>{{ problemChannels.length }} 个通道存在异常</small>
          </div>
        </article>

        <article class="metric-card">
          <div class="metric-icon warning-icon"><el-icon><Bell /></el-icon></div>
          <div>
            <span class="metric-label">待关注事件</span>
            <strong class="metric-value">{{ attentionEvents.length }}</strong>
            <small>最近 24 小时警告及以上事件</small>
          </div>
        </article>

        <article class="metric-card">
          <div class="metric-icon product-icon"><el-icon><Box /></el-icon></div>
          <div>
            <span class="metric-label">产品模型</span>
            <strong class="metric-value">{{ products.length }}</strong>
            <small>共 {{ pointCount }} 个物模型点位</small>
          </div>
        </article>
      </section>

      <section class="dashboard-grid">
        <article class="panel health-panel">
          <header class="panel-header">
            <div>
              <h2>运行健康</h2>
              <p>设备与通道的实时健康分布</p>
            </div>
            <el-tag :type="healthTagType" effect="light">{{ healthLabel }}</el-tag>
          </header>

          <div class="health-content">
            <el-progress
              type="dashboard"
              :percentage="deviceOnlineRate"
              :width="150"
              :stroke-width="10"
              :color="progressColor"
            >
              <template #default="{ percentage }">
                <strong class="progress-value">{{ percentage }}%</strong>
                <span class="progress-label">设备在线率</span>
              </template>
            </el-progress>

            <div class="health-breakdown">
              <div v-for="item in deviceBreakdown" :key="item.label" class="breakdown-row">
                <span>{{ item.label }}</span>
                <div class="breakdown-track">
                  <span :style="{ width: item.percent + '%', background: item.color }" />
                </div>
                <strong>{{ item.value }}</strong>
              </div>
            </div>
          </div>

          <div class="heartbeat-line">
            最近刷新：{{ lastUpdated || '-' }}
          </div>
        </article>

        <article class="panel">
          <header class="panel-header">
            <div>
              <h2>通道状态</h2>
              <p>运行异常优先展示</p>
            </div>
            <el-button text type="primary" @click="router.push('/layout/channel')">
              查看全部
            </el-button>
          </header>

          <div v-if="channelRows.length" class="channel-list">
            <button
              v-for="row in channelRows"
              :key="row.id"
              type="button"
              class="channel-row"
              @click="router.push(`/layout/channel/${row.id}`)"
            >
              <span class="channel-name">
                <strong>{{ row.name }}</strong>
                <small>{{ row.protocol }} · {{ row.address }}</small>
              </span>
              <el-tag :type="row.status.type" effect="light">{{ row.status.label }}</el-tag>
            </button>
          </div>
          <el-empty v-else description="暂无通道实例" :image-size="72" />
        </article>

        <article class="panel attention-panel">
          <header class="panel-header">
            <div>
              <h2>需要关注</h2>
              <p>离线、超时和异常事件的优先入口</p>
            </div>
            <el-button text type="primary" @click="router.push('/layout/events')">
              事件中心
            </el-button>
          </header>

          <div v-if="attentionItems.length" class="attention-list">
            <button
              v-for="item in attentionItems"
              :key="item.id"
              type="button"
              class="attention-item"
              @click="router.push(item.to)"
            >
              <span class="attention-indicator" :class="item.level" />
              <span class="attention-copy">
                <strong>{{ item.title }}</strong>
                <small>{{ item.description }}</small>
              </span>
              <el-icon><ArrowRight /></el-icon>
            </button>
          </div>
          <el-empty v-else description="当前没有需要立即处理的异常" :image-size="72" />
        </article>

        <article class="panel quick-panel">
          <header class="panel-header">
            <div>
              <h2>快速入口</h2>
              <p>常用运维任务</p>
            </div>
          </header>
          <div class="quick-grid">
            <button type="button" @click="router.push('/layout/device')">
              <el-icon><Cpu /></el-icon>
              <span>设备管理</span>
              <small>新增、编辑与查看状态</small>
            </button>
            <button type="button" @click="router.push('/layout/telemetry')">
              <el-icon><DataLine /></el-icon>
              <span>时序分析</span>
              <small>查询采样与数据质量</small>
            </button>
            <button type="button" @click="router.push('/layout/device/conn')">
              <el-icon><Connection /></el-icon>
              <span>设备连接</span>
              <small>排查在线连接</small>
            </button>
            <button type="button" @click="router.push('/layout/product')">
              <el-icon><Box /></el-icon>
              <span>产品中心</span>
              <small>维护物模型与协议</small>
            </button>
          </div>
        </article>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  ArrowRight,
  Bell,
  Box,
  Connection,
  Cpu,
  DataLine,
  Refresh
} from '@element-plus/icons-vue'
import PageHeader from '../../components/PageHeader.vue'
import channelApi from '../../services/api/channel'
import deviceApi from '../../services/api/device'
import eventApi from '../../services/api/event'
import productApi from '../../services/api/product'
import runtimeApi from '../../services/api/runtime'
import type {
  ChannelInstance,
  ChannelStatus,
  Device,
  Product,
  RuntimeEvent
} from '../../services/api/types'
import {
  assertSuccess,
  channelAddress,
  channelId,
  channelStatusKey,
  channelStatusMeta,
  deviceStatusMeta,
  extractArray,
  formatDateTime,
  getErrorMessage,
  isChannelRunning,
  protocolLabel
} from '../runtime/status'

type TagType = '' | 'success' | 'warning' | 'danger' | 'info'
type OverviewProduct = Product & {
  property_count?: number
  action_count?: number
  event_count?: number
}

interface AttentionItem {
  id: string
  title: string
  description: string
  to: string
  level: 'danger' | 'warning' | 'info'
}

const router = useRouter()
const loading = ref(false)
const hasLoaded = ref(false)
const error = ref('')
const warning = ref('')
const devices = ref<Device[]>([])
const products = ref<OverviewProduct[]>([])
const channels = ref<ChannelInstance[]>([])
const runtimes = ref<ChannelStatus[]>([])
const events = ref<RuntimeEvent[]>([])
const lastUpdated = ref('')

const runtimeMap = computed(() => {
  const map = new Map<string, ChannelStatus>()
  runtimes.value.forEach((item) => {
    const runtime = item as ChannelStatus & { instance_id?: number }
    map.set(String(runtime.instance_id || runtime.channel_id), item)
  })
  return map
})

const onlineDevices = computed(
  () => devices.value.filter((device) => deviceStatusMeta(device.status).label === '在线').length
)

const staleDevices = computed(() => {
  const threshold = Date.now() - 24 * 60 * 60 * 1000
  return devices.value.filter((device) => {
    if (device.status !== 1) return false
    const value = device.last_seen_at || device.last_time
    if (!value) return true
    return new Date(value).getTime() < threshold
  })
})

const runningChannels = computed(
  () =>
    channels.value.filter((channel) =>
      isChannelRunning(runtimeMap.value.get(String(channelId(channel))))
    ).length
)

const problemChannels = computed(() =>
  channels.value.filter((channel) => {
    const key = channelStatusKey(channel, runtimeMap.value.get(String(channelId(channel))))
    return key === 'error' || key === 'degraded' || key === 'stopped'
  })
)

const deviceOnlineRate = computed(() =>
  devices.value.length
    ? Math.round((onlineDevices.value / devices.value.length) * 100)
    : 0
)

const deviceBreakdown = computed(() => {
  const online = onlineDevices.value
  const offline = devices.value.filter((device) => device.status === 0).length
  const unknown = Math.max(devices.value.length - online - offline, 0)
  const total = Math.max(devices.value.length, 1)
  return [
    { label: '在线', value: online, percent: (online / total) * 100, color: '#16a34a' },
    { label: '离线', value: offline, percent: (offline / total) * 100, color: '#dc2626' },
    { label: '未知', value: unknown, percent: (unknown / total) * 100, color: '#94a3b8' }
  ]
})

const channelRows = computed(() =>
  channels.value
    .map((channel) => {
      const id = channelId(channel)
      const runtime = runtimeMap.value.get(String(id))
      const status = channelStatusMeta(channel, runtime)
      return {
        id,
        name: channel.instance_name || channel.channel_id || `通道 ${id}`,
        protocol: protocolLabel(channel.channel_type),
        address: channelAddress(channel),
        status
      }
    })
    .sort((left, right) => {
      const rank: Record<string, number> = { error: 0, degraded: 1, stopped: 2, online: 3, unknown: 4 }
      const leftKey = channelStatusKey(
        channels.value.find((channel) => channelId(channel) === left.id),
        runtimeMap.value.get(String(left.id))
      )
      const rightKey = channelStatusKey(
        channels.value.find((channel) => channelId(channel) === right.id),
        runtimeMap.value.get(String(right.id))
      )
      return (rank[leftKey] ?? 5) - (rank[rightKey] ?? 5)
    })
    .slice(0, 5)
)

const attentionEvents = computed(() =>
  events.value
    .filter((event) => ['critical', 'fatal', 'error', 'high', 'warning', 'warn'].includes(event.severity || ''))
    .slice(0, 6)
)

const attentionItems = computed<AttentionItem[]>(() => {
  const items: AttentionItem[] = []
  problemChannels.value.slice(0, 3).forEach((channel) => {
    const id = channelId(channel)
    const status = channelStatusMeta(channel, runtimeMap.value.get(String(id)))
    items.push({
      id: `channel-${id}`,
      title: `${channel.instance_name || channel.channel_id || '通道'} ${status.label}`,
      description: channel.error_msg || '通道健康状态需要检查',
      to: `/layout/channel/${id}`,
      level: status.type === 'danger' ? 'danger' : 'warning'
    })
  })
  staleDevices.value.slice(0, 2).forEach((device) => {
    const id = device.ID || device.id || 0
    items.push({
      id: `device-${id}`,
      title: `${device.name || device.device_no} 长时间未上报`,
      description: `最近数据：${formatDateTime(device.last_seen_at || device.last_time)}`,
      to: `/layout/device/${id}`,
      level: 'warning'
    })
  })
  attentionEvents.value.slice(0, 3).forEach((event) => {
    items.push({
      id: `event-${event.ID || event.id || event.occurred_at}`,
      title: event.name || event.event_identifier || '设备事件',
      description: `${event.device_no || `设备 #${event.device_id}`} · ${formatDateTime(event.occurred_at)}`,
      to: '/layout/events',
      level: event.severity === 'warning' ? 'warning' : 'danger'
    })
  })
  return items.slice(0, 6)
})

const pointCount = computed(() =>
  products.value.reduce(
    (total, product) =>
      total +
      Number(product.property_count || 0) +
      Number(product.action_count || 0) +
      Number(product.event_count || 0),
    0
  )
)

const healthLabel = computed(() => {
  if (problemChannels.value.length || staleDevices.value.length) return '需要关注'
  if (!devices.value.length && !channels.value.length) return '暂无数据'
  return '运行正常'
})

const healthTagType = computed<TagType>(() => {
  if (problemChannels.value.length || staleDevices.value.length) return 'warning'
  if (!devices.value.length && !channels.value.length) return 'info'
  return 'success'
})

const progressColor = computed(() => {
  if (deviceOnlineRate.value >= 90) return '#16a34a'
  if (deviceOnlineRate.value >= 70) return '#d97706'
  return '#dc2626'
})

async function loadOverview(): Promise<void> {
  loading.value = true
  error.value = ''
  warning.value = ''
  try {
    const [deviceResult, productResult, channelResult, runtimeResult, eventResult] =
      await Promise.allSettled([
        deviceApi.getAllDevice(),
        productApi.getAllProduct(),
        channelApi.list(),
        runtimeApi.listChannels(),
        eventApi.list({ page: 1, pageSize: 50 })
      ])

    if (deviceResult.status === 'rejected') throw deviceResult.reason
    devices.value = extractArray(assertSuccess(deviceResult.value))

    const failures: string[] = []
    if (productResult.status === 'fulfilled') {
      products.value = extractArray(
        assertSuccess(productResult.value)
      ) as OverviewProduct[]
    } else {
      failures.push('产品')
    }
    if (channelResult.status === 'fulfilled') {
      channels.value = extractArray(assertSuccess(channelResult.value))
    } else {
      failures.push('通道')
    }
    if (runtimeResult.status === 'fulfilled') {
      runtimes.value = extractArray(assertSuccess(runtimeResult.value))
    } else {
      failures.push('运行状态')
    }
    if (eventResult.status === 'fulfilled') {
      events.value = extractArray(assertSuccess(eventResult.value))
    } else {
      failures.push('事件')
    }
    if (failures.length) {
      warning.value = `${failures.join('、')}数据暂不可用，已展示其余可用信息。`
    }
    hasLoaded.value = true
    lastUpdated.value = new Date().toLocaleString('zh-CN')
  } catch (loadError) {
    error.value = getErrorMessage(loadError)
  } finally {
    loading.value = false
  }
}

onMounted(loadOverview)
</script>

<style scoped>
.overview-page {
  min-width: 0;
  color: #1f2937;
}

.page-alert {
  margin-bottom: 16px;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 16px;
}

.metric-card {
  display: flex;
  min-width: 0;
  align-items: flex-start;
  gap: 14px;
  padding: 18px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
}

.metric-icon {
  display: grid;
  width: 38px;
  height: 38px;
  flex: none;
  place-items: center;
  border-radius: 8px;
  font-size: 19px;
}

.device-icon {
  background: #eff6ff;
  color: #2563eb;
}

.success-icon {
  background: #ecfdf5;
  color: #059669;
}

.warning-icon {
  background: #fff7ed;
  color: #d97706;
}

.product-icon {
  background: #f5f3ff;
  color: #7c3aed;
}

.metric-label {
  display: block;
  color: #64748b;
  font-size: 12px;
}

.metric-value {
  display: block;
  margin: 4px 0;
  color: #172033;
  font-size: 25px;
  line-height: 1.2;
}

.metric-card small {
  color: #64748b;
  font-size: 11px;
}

.dashboard-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(320px, 0.8fr);
  gap: 16px;
}

.panel {
  min-width: 0;
  padding: 18px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
}

.panel-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.panel-header h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.panel-header p {
  margin: 4px 0 0;
  color: #64748b;
  font-size: 12px;
}

.health-content {
  display: flex;
  align-items: center;
  gap: clamp(20px, 4vw, 48px);
}

.progress-value {
  display: block;
  color: #172033;
  font-size: 24px;
}

.progress-label {
  display: block;
  margin-top: 4px;
  color: #64748b;
  font-size: 11px;
}

.health-breakdown {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 14px;
}

.breakdown-row {
  display: grid;
  grid-template-columns: 36px minmax(80px, 1fr) 34px;
  align-items: center;
  gap: 10px;
  color: #475569;
  font-size: 12px;
}

.breakdown-track {
  height: 7px;
  overflow: hidden;
  border-radius: 999px;
  background: #eef2f7;
}

.breakdown-track span {
  display: block;
  height: 100%;
  min-width: 2px;
  border-radius: inherit;
}

.breakdown-row strong {
  text-align: right;
}

.heartbeat-line {
  margin-top: 18px;
  padding-top: 12px;
  border-top: 1px solid #eef2f7;
  color: #64748b;
  font-size: 11px;
}

.channel-list,
.attention-list {
  display: flex;
  flex-direction: column;
}

.channel-row,
.attention-item {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 4px;
  border: 0;
  border-bottom: 1px solid #eef2f7;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.channel-row:last-child,
.attention-item:last-child {
  border-bottom: 0;
}

.channel-row:hover,
.attention-item:hover {
  background: #f8fafc;
}

.channel-name,
.attention-copy {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 3px;
}

.channel-name strong,
.attention-copy strong {
  overflow: hidden;
  font-size: 13px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.channel-name small,
.attention-copy small {
  overflow: hidden;
  color: #64748b;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attention-indicator {
  width: 7px;
  height: 7px;
  flex: none;
  border-radius: 50%;
  background: #94a3b8;
}

.attention-indicator.danger {
  background: #dc2626;
}

.attention-indicator.warning {
  background: #d97706;
}

.quick-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.quick-grid button {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
  padding: 14px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fbfdff;
  color: #334155;
  text-align: left;
  cursor: pointer;
}

.quick-grid button:hover {
  border-color: #93c5fd;
  background: #eff6ff;
}

.quick-grid button .el-icon {
  margin-bottom: 4px;
  color: #2563eb;
  font-size: 18px;
}

.quick-grid button span {
  font-size: 13px;
  font-weight: 500;
}

.quick-grid button small {
  color: #64748b;
  font-size: 11px;
}

@media (max-width: 1180px) {
  .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .dashboard-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 680px) {
  .metric-grid,
  .quick-grid {
    grid-template-columns: 1fr;
  }

  .health-content {
    align-items: stretch;
    flex-direction: column;
  }

  .health-content :deep(.el-progress) {
    align-self: center;
  }
}
</style>
