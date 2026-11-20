<template>
  <div class="dashboard-page">
    <PageHeader
      title="运行概览"
      description="产品、设备、通道和运行服务的当前状态"
    >
      <template #actions>
        <el-button :icon="Refresh" :loading="loading" @click="loadOverview">刷新</el-button>
      </template>
    </PageHeader>

    <el-skeleton v-if="loading && !hasLoaded" :rows="9" animated />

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
        type="warning"
        :closable="false"
        show-icon
        :title="error"
        class="page-alert"
      />

      <div class="metric-grid">
        <button class="metric" type="button" @click="router.push('/layout/product')">
          <span>产品模型</span>
          <strong>{{ metrics.products }}</strong>
          <small>维护物模型、协议和点位</small>
        </button>
        <button class="metric" type="button" @click="router.push('/layout/device')">
          <span>设备总数</span>
          <strong>{{ metrics.devices }}</strong>
          <small>{{ metrics.onlineDevices }} 台在线，{{ metrics.staleDevices }} 台需关注</small>
        </button>
        <button class="metric" type="button" @click="router.push('/layout/channel')">
          <span>通道运行</span>
          <strong>{{ metrics.runningChannels }} / {{ metrics.channels }}</strong>
          <small>{{ metrics.problemChannels }} 个通道存在异常</small>
        </button>
        <button class="metric" type="button" @click="router.push('/layout/events')">
          <span>待关注事件</span>
          <strong>{{ metrics.attentionEvents }}</strong>
          <small>最近 24 小时警告及以上事件</small>
        </button>
      </div>

      <section class="health-grid">
        <article class="panel">
          <div class="panel-header">
            <div>
              <h2>设备在线率</h2>
              <p>基于设备实例的当前在线状态</p>
            </div>
            <el-tag :type="healthTagType" effect="light">{{ healthLabel }}</el-tag>
          </div>
          <div class="health-content">
            <el-progress
              type="dashboard"
              :percentage="metrics.onlineRate"
              :width="136"
              :stroke-width="9"
              :color="progressColor"
            >
              <template #default="{ percentage }">
                <strong class="progress-value">{{ percentage }}%</strong>
                <span class="progress-label">设备在线</span>
              </template>
            </el-progress>
            <div class="health-stats">
              <span><strong>{{ metrics.onlineDevices }}</strong> 在线</span>
              <span><strong>{{ metrics.offlineDevices }}</strong> 离线</span>
              <span><strong>{{ metrics.unknownDevices }}</strong> 未知</span>
              <small>最近刷新：{{ lastUpdated || '-' }}</small>
            </div>
          </div>
        </article>

        <article class="panel">
          <div class="panel-header">
            <div>
              <h2>需要关注</h2>
              <p>优先展示异常通道和最近告警</p>
            </div>
            <el-button text type="primary" @click="router.push('/layout/events')">
              事件中心
            </el-button>
          </div>
          <div v-if="attentionItems.length" class="attention-list">
            <button
              v-for="item in attentionItems"
              :key="item.id"
              type="button"
              @click="router.push(item.to)"
            >
              <span class="attention-dot" :class="item.level" />
              <span>
                <strong>{{ item.title }}</strong>
                <small>{{ item.description }}</small>
              </span>
              <el-icon><ArrowRight /></el-icon>
            </button>
          </div>
          <el-empty v-else description="当前没有需要立即处理的异常" :image-size="70" />
        </article>
      </section>

      <section class="panel">
        <div class="panel-header">
          <div>
            <h2>通道状态</h2>
            <p>来自运行服务的实时健康状态</p>
          </div>
          <el-button text :icon="ArrowRight" @click="router.push('/layout/channel')">
            通道中心
          </el-button>
        </div>
        <el-table v-loading="loading" :data="channelRows">
          <el-table-column prop="name" label="通道" min-width="180" />
          <el-table-column prop="protocol" label="协议" width="140" />
          <el-table-column label="状态" width="120">
            <template #default="{ row }">
              <el-tag :type="row.health === 'healthy' ? 'success' : 'warning'" effect="light">
                {{ row.health === 'healthy' ? '健康' : row.health }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="pointCount" label="点位数" width="100" />
          <el-table-column label="最近采样" width="190">
            <template #default="{ row }">{{ formatDateTime(row.lastSampleAt) }}</template>
          </el-table-column>
          <el-table-column prop="lastError" label="最近错误" min-width="200" />
          <template #empty>
            <el-empty description="暂无运行中的通道" />
          </template>
        </el-table>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowRight, Refresh } from '@element-plus/icons-vue'
import PageHeader from '../../components/PageHeader.vue'
import productApi from '../../services/api/product'
import deviceApi from '../../services/api/device'
import channelApi from '../../services/api/channel'
import runtimeApi from '../../services/api/runtime'
import eventApi from '../../services/api/event'
import type { Device, RuntimeEvent } from '../../services/api/types'
import { extractArray, formatDateTime } from '../runtime/status'

interface ChannelRow {
  id: number
  name: string
  protocol: string
  health: string
  pointCount: number
  lastSampleAt?: string
  lastError?: string
}

interface RuntimeChannel {
  channel_id: string | number
  instance_id?: number
  name?: string
  protocol_type?: string
  endpoint_key?: string
  status?: string
  point_count?: number
  last_sample_at?: string
  last_error?: string
  health?: {
    status?: string
    last_error?: string
  }
}

interface AttentionItem {
  id: string
  title: string
  description: string
  to: string
  level: 'warning' | 'danger'
}

const router = useRouter()
const loading = ref(false)
const error = ref('')
const hasLoaded = ref(false)
const lastUpdated = ref('')
const devices = ref<Device[]>([])
const events = ref<RuntimeEvent[]>([])
const metrics = reactive({
  products: 0,
  devices: 0,
  channels: 0,
  runningChannels: 0,
  onlineDevices: 0,
  offlineDevices: 0,
  unknownDevices: 0,
  staleDevices: 0,
  problemChannels: 0,
  attentionEvents: 0,
  onlineRate: 0
})
const channelRows = ref<ChannelRow[]>([])

const attentionItems = computed<AttentionItem[]>(() => {
  const items: AttentionItem[] = []
  channelRows.value
    .filter((row) => row.health !== 'healthy' && row.health !== 'running')
    .slice(0, 3)
    .forEach((row) => {
      items.push({
        id: `channel-${row.id}`,
        title: `通道 ${row.name} 状态 ${row.health}`,
        description: row.lastError || '通道健康状态需要检查',
        to: `/layout/channel/${row.id}`,
        level: 'warning'
      })
    })
  events.value
    .filter((event) =>
      ['critical', 'fatal', 'error', 'high', 'warning', 'warn'].includes(event.severity || '')
    )
    .slice(0, 3)
    .forEach((event) => {
      items.push({
        id: `event-${event.ID || event.id || event.occurred_at}`,
        title: event.name || event.event_identifier || '设备事件',
        description: `${event.device_no || `设备 #${event.device_id}`} · ${formatDateTime(event.occurred_at)}`,
        to: '/layout/events',
        level: event.severity === 'warning' ? 'warning' : 'danger'
      })
    })
  return items.slice(0, 5)
})

const healthLabel = computed(() => {
  if (metrics.problemChannels || metrics.staleDevices) return '需要关注'
  if (!metrics.devices && !metrics.channels) return '暂无数据'
  return '运行正常'
})

const healthTagType = computed<'success' | 'warning' | 'info'>(() => {
  if (metrics.problemChannels || metrics.staleDevices) return 'warning'
  if (!metrics.devices && !metrics.channels) return 'info'
  return 'success'
})

const progressColor = computed(() => {
  if (metrics.onlineRate >= 90) return '#16a34a'
  if (metrics.onlineRate >= 70) return '#d97706'
  return '#dc2626'
})

async function loadOverview(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const [products, deviceResult, channels, runtime, eventResult] = await Promise.allSettled([
      productApi.getAllProduct(),
      deviceApi.getAllDevice(),
      channelApi.list(),
      runtimeApi.listChannels(),
      eventApi.list({ page: 1, pageSize: 50 })
    ])
    metrics.products =
      products.status === 'fulfilled' && products.value.code === 0
        ? extractArray(products.value.data).length
        : 0
    devices.value =
      deviceResult.status === 'fulfilled' && deviceResult.value.code === 0
        ? extractArray(deviceResult.value.data)
        : []
    metrics.devices = devices.value.length
    metrics.channels =
      channels.status === 'fulfilled' && channels.value.code === 0
        ? extractArray(channels.value.data).length
        : 0

    const runtimeChannels =
      runtime.status === 'fulfilled' && runtime.value.code === 0
        ? (extractArray(runtime.value.data) as RuntimeChannel[])
        : []
    metrics.runningChannels = runtimeChannels.filter(
      (item) => item.health?.status === 'healthy' || item.status === 'running'
    ).length
    channelRows.value = runtimeChannels.map((item) => ({
      id: Number(item.instance_id || item.channel_id) || 0,
      name: item.name || item.endpoint_key || String(item.channel_id),
      protocol: item.protocol_type || '-',
      health: item.health?.status || item.status || 'unknown',
      pointCount: item.point_count || 0,
      lastSampleAt: item.last_sample_at,
      lastError: item.last_error || item.health?.last_error || '-'
    }))
    metrics.problemChannels = channelRows.value.filter(
      (item) => item.health !== 'healthy' && item.health !== 'running'
    ).length
    metrics.onlineDevices = devices.value.filter((device) => device.status === 1).length
    metrics.offlineDevices = devices.value.filter((device) => device.status === 0).length
    metrics.unknownDevices = Math.max(
      metrics.devices - metrics.onlineDevices - metrics.offlineDevices,
      0
    )
    metrics.onlineRate = metrics.devices
      ? Math.round((metrics.onlineDevices / metrics.devices) * 100)
      : 0
    const staleThreshold = Date.now() - 24 * 60 * 60 * 1000
    metrics.staleDevices = devices.value.filter((device) => {
      if (device.status !== 1) return false
      const lastSeen = device.last_seen_at || device.last_time
      return !lastSeen || new Date(lastSeen).getTime() < staleThreshold
    }).length

    events.value =
      eventResult.status === 'fulfilled' && eventResult.value.code === 0
        ? extractArray(eventResult.value.data)
        : []
    metrics.attentionEvents = events.value.filter((event) =>
      ['critical', 'fatal', 'error', 'high', 'warning', 'warn'].includes(event.severity || '')
    ).length
    const failures = [
      products.status === 'rejected' ? '产品' : '',
      deviceResult.status === 'rejected' ? '设备' : '',
      channels.status === 'rejected' ? '通道' : '',
      runtime.status === 'rejected' ? '运行状态' : '',
      eventResult.status === 'rejected' ? '事件' : ''
    ].filter(Boolean)
    if (failures.length) {
      error.value = `${failures.join('、')}数据暂不可用，已展示其余可用信息。`
    }
    hasLoaded.value = true
    lastUpdated.value = new Date().toLocaleString('zh-CN')
  } catch (loadError) {
    error.value = loadError instanceof Error ? loadError.message : '运行概览加载失败'
  } finally {
    loading.value = false
  }
}

onMounted(loadOverview)
</script>

<style scoped>
.dashboard-page {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.page-header,
.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.page-header h1,
.panel-header h2 {
  margin: 0;
  color: var(--color-text);
}

.page-header p,
.panel-header p {
  margin: 4px 0 0;
  color: var(--color-text-secondary);
  font-size: 13px;
}

.metric-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.metric {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
  min-height: 104px;
  padding: 18px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
  color: var(--color-text-secondary);
  cursor: pointer;
  text-align: left;
}

.metric strong {
  color: var(--color-text);
  font-size: 30px;
  font-weight: 500;
}

.metric small {
  color: var(--color-text-secondary);
  font-size: 11px;
}

.health-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(320px, 1fr);
  gap: 16px;
}

.health-content {
  display: flex;
  align-items: center;
  gap: 28px;
}

.progress-value {
  display: block;
  color: var(--color-text);
  font-size: 22px;
}

.progress-label {
  display: block;
  margin-top: 3px;
  color: var(--color-text-secondary);
  font-size: 11px;
}

.health-stats {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.health-stats span {
  padding: 12px;
  border-radius: 8px;
  background: #f8fafc;
  color: var(--color-text-secondary);
  font-size: 12px;
}

.health-stats strong {
  display: block;
  margin-bottom: 3px;
  color: var(--color-text);
  font-size: 19px;
}

.health-stats small {
  grid-column: 1 / -1;
  color: var(--color-text-secondary);
  font-size: 11px;
}

.attention-list {
  display: flex;
  flex-direction: column;
}

.attention-list button {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 10px;
  padding: 11px 4px;
  border: 0;
  border-bottom: 1px solid #eef2f7;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}

.attention-list button:last-child {
  border-bottom: 0;
}

.attention-list button:hover {
  background: #f8fafc;
}

.attention-list button > span:nth-child(2) {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 3px;
}

.attention-list strong {
  overflow: hidden;
  font-size: 13px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attention-list small {
  overflow: hidden;
  color: var(--color-text-secondary);
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attention-dot {
  width: 7px;
  height: 7px;
  flex: none;
  border-radius: 50%;
  background: #d97706;
}

.attention-dot.danger {
  background: #dc2626;
}

.panel {
  padding: 20px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}

.panel-header {
  margin-bottom: 16px;
}

@media (max-width: 980px) {
  .metric-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .health-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 560px) {
  .metric-grid {
    grid-template-columns: 1fr;
  }

  .health-content {
    align-items: stretch;
    flex-direction: column;
  }

  .health-content :deep(.el-progress) {
    align-self: center;
  }

  .health-stats {
    grid-template-columns: 1fr;
  }
}
</style>
