<template>
  <div class="view-page">
    <PageHeader
      title="事件中心"
      description="查询设备上报事件、严重级别和事件数据"
    >
      <template #actions>
        <el-button :icon="Refresh" :loading="loading" @click="queryEvents">刷新</el-button>
      </template>
    </PageHeader>

    <section class="filter-panel">
      <el-form label-position="top" @submit.prevent>
        <div class="filter-grid">
          <el-form-item label="设备">
            <el-select
              v-model="filters.deviceId"
              placeholder="全部设备"
              clearable
              filterable
              :loading="deviceLoading"
            >
              <el-option
                v-for="device in devices"
                :key="deviceId(device)"
                :label="deviceLabel(device)"
                :value="deviceId(device)"
              />
            </el-select>
          </el-form-item>

          <el-form-item label="点位">
            <el-input
              v-model="filters.pointIdentifier"
              placeholder="输入点位标识"
              clearable
              :prefix-icon="Search"
              @keyup.enter="queryEvents"
            />
          </el-form-item>

          <el-form-item label="时间范围" class="time-field">
            <el-date-picker
              v-model="timeRange"
              type="datetimerange"
              value-format="YYYY-MM-DDTHH:mm:ss"
              range-separator="至"
              start-placeholder="开始时间"
              end-placeholder="结束时间"
              :clearable="true"
            />
          </el-form-item>

          <el-form-item label="事件级别">
            <el-select v-model="filters.severity" placeholder="全部级别" clearable>
              <el-option
                v-for="option in severityOptions"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              />
            </el-select>
          </el-form-item>
        </div>

        <div class="filter-actions">
          <el-button @click="resetFilters">重置</el-button>
          <el-button type="primary" :icon="Search" :loading="loading" @click="queryEvents">
            查询
          </el-button>
        </div>
      </el-form>
    </section>

    <el-alert
      v-if="deviceError"
      class="page-alert"
      type="warning"
      :closable="true"
      show-icon
      :title="deviceError"
      @close="deviceError = ''"
    />

    <el-skeleton v-if="loading && !hasSearched" :rows="8" animated />

    <el-result
      v-else-if="error"
      icon="error"
      title="事件加载失败"
      :sub-title="error"
    >
      <template #extra>
        <el-button type="primary" :loading="loading" @click="queryEvents">重试</el-button>
      </template>
    </el-result>

    <el-empty v-else-if="!hasSearched" description="点击查询加载事件记录" />

    <template v-else>
      <div class="result-summary">
        <span>
          当前展示 {{ filteredEvents.length }} 条事件
          <template v-if="events.length >= MAX_EVENT_RESULTS">
            ，最多加载最近 {{ MAX_EVENT_RESULTS }} 条
          </template>
        </span>
        <span v-if="filters.severity">级别：{{ severityMeta(filters.severity).label }}</span>
      </div>

      <section class="table-shell" v-loading="loading">
        <el-table :data="filteredEvents">
          <el-table-column label="发生时间" width="190">
            <template #default="{ row }">{{ formatDateTime(row.occurred_at) }}</template>
          </el-table-column>
          <el-table-column label="级别" width="110">
            <template #default="{ row }">
              <el-tag :type="severityMeta(row.severity).type" effect="light">
                {{ severityMeta(row.severity).label }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="设备" min-width="150">
            <template #default="{ row }">
              <el-button
                v-if="row.device_id"
                text
                type="primary"
                @click="openDevice(row)"
              >
                {{ eventDeviceLabel(row) }}
              </el-button>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="点位" min-width="170">
            <template #default="{ row }">{{ row.point_identifier || '-' }}</template>
          </el-table-column>
          <el-table-column label="事件" min-width="180">
            <template #default="{ row }">
              <div class="event-identity">
                <strong>{{ row.name || row.event_identifier || '-' }}</strong>
                <small v-if="row.name && row.event_identifier">{{ row.event_identifier }}</small>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="事件数据" min-width="240">
            <template #default="{ row }">
              <span class="payload-preview">{{ formatValue(row.data) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="88" fixed="right">
            <template #default="{ row }">
              <el-button text type="primary" @click="showDetail(row)">详情</el-button>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="所选条件下没有事件记录" />
          </template>
        </el-table>
      </section>
    </template>

    <el-drawer
      v-model="detailVisible"
      title="事件详情"
      size="min(560px, 92vw)"
      destroy-on-close
    >
      <template v-if="selectedEvent">
        <el-descriptions :column="1" border>
          <el-descriptions-item label="发生时间">
            {{ formatDateTime(selectedEvent.occurred_at) }}
          </el-descriptions-item>
          <el-descriptions-item label="事件级别">
            <el-tag :type="severityMeta(selectedEvent.severity).type" effect="light">
              {{ severityMeta(selectedEvent.severity).label }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="设备">
            {{ eventDeviceLabel(selectedEvent) }}
          </el-descriptions-item>
          <el-descriptions-item label="点位">
            {{ selectedEvent.point_identifier || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="事件名称">
            {{ selectedEvent.name || '-' }}
          </el-descriptions-item>
          <el-descriptions-item label="事件标识">
            {{ selectedEvent.event_identifier || '-' }}
          </el-descriptions-item>
        </el-descriptions>

        <div class="detail-section">
          <h3>事件数据</h3>
          <pre class="detail-block">{{ formatDetail(selectedEvent.data) }}</pre>
        </div>

        <div class="detail-actions">
          <el-button @click="openDevice(selectedEvent)">查看设备</el-button>
          <el-button type="primary" @click="openLiveState(selectedEvent)">
            查看实时状态
          </el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Refresh, Search } from '@element-plus/icons-vue'
import PageHeader from '../../components/PageHeader.vue'
import deviceApi from '../../services/api/device'
import eventApi from '../../services/api/event'
import type {
  Device,
  RuntimeEvent,
  RuntimeEventQuery
} from '../../services/api/types'
import {
  assertSuccess,
  extractArray,
  formatDateTime,
  formatValue,
  getErrorMessage
} from '../runtime/status'

type TagType = '' | 'success' | 'warning' | 'danger' | 'info'

interface SeverityMeta {
  label: string
  type: TagType
}

const severityOptions = [
  { label: '严重', value: 'critical' },
  { label: '错误', value: 'error' },
  { label: '警告', value: 'warning' },
  { label: '提示', value: 'info' },
  { label: '调试', value: 'debug' }
]

const MAX_EVENT_RESULTS = 1000
const router = useRouter()
const route = useRoute()
const deviceLoading = ref(false)
const loading = ref(false)
const deviceError = ref('')
const error = ref('')
const hasSearched = ref(false)
const devices = ref<Device[]>([])
const events = ref<RuntimeEvent[]>([])
const timeRange = ref<[string, string] | null>(createTimeRange(24))
const selectedEvent = ref<RuntimeEvent>()
const detailVisible = ref(false)
const filters = reactive({
  deviceId: undefined as number | undefined,
  pointIdentifier: '',
  severity: typeof route.query.severity === 'string' ? route.query.severity : ''
})

const filteredEvents = computed(() => {
  const identifier = filters.pointIdentifier.trim().toLowerCase()
  return events.value.filter((event) => {
    const matchesIdentifier =
      !identifier ||
      (event.point_identifier || '').toLowerCase().includes(identifier)
    const matchesSeverity =
      !filters.severity || event.severity === filters.severity
    const matchesDevice =
      !filters.deviceId || event.device_id === filters.deviceId
    return matchesIdentifier && matchesSeverity && matchesDevice
  })
})

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function formatDateValue(date: Date): string {
  return [
    date.getFullYear(),
    '-',
    pad(date.getMonth() + 1),
    '-',
    pad(date.getDate()),
    'T',
    pad(date.getHours()),
    ':',
    pad(date.getMinutes()),
    ':',
    pad(date.getSeconds())
  ].join('')
}

function createTimeRange(hours: number): [string, string] {
  const end = new Date()
  const start = new Date(end.getTime() - hours * 60 * 60 * 1000)
  return [formatDateValue(start), formatDateValue(end)]
}

function deviceId(device: Device): number {
  return device.ID || device.id || 0
}

function deviceLabel(device: Device): string {
  return device.device_no
    ? `${device.name || device.device_no} (${device.device_no})`
    : device.name || `设备 #${deviceId(device)}`
}

function eventDeviceLabel(event: RuntimeEvent): string {
  if (event.device_no) {
    return event.device_no
  }
  return event.device_id ? `#${event.device_id}` : '-'
}

function severityMeta(severity?: string): SeverityMeta {
  const map: Record<string, SeverityMeta> = {
    critical: { label: '严重', type: 'danger' },
    fatal: { label: '严重', type: 'danger' },
    error: { label: '错误', type: 'danger' },
    high: { label: '高', type: 'danger' },
    warning: { label: '警告', type: 'warning' },
    warn: { label: '警告', type: 'warning' },
    medium: { label: '中', type: 'warning' },
    info: { label: '提示', type: 'info' },
    low: { label: '低', type: 'info' },
    debug: { label: '调试', type: 'info' },
    normal: { label: '正常', type: 'success' }
  }
  return map[severity || ''] || {
    label: severity || '未知',
    type: 'info'
  }
}

function formatDetail(value: unknown): string {
  if (typeof value === 'string') {
    try {
      return JSON.stringify(JSON.parse(value), null, 2)
    } catch {
      return value || '-'
    }
  }
  if (value === null || value === undefined) {
    return '-'
  }
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

async function loadDevices(): Promise<void> {
  deviceLoading.value = true
  deviceError.value = ''
  try {
    devices.value = extractArray(assertSuccess(await deviceApi.getAllDevice()))
      .filter((device) => deviceId(device) > 0)
  } catch (loadError) {
    devices.value = []
    deviceError.value = getErrorMessage(loadError)
  } finally {
    deviceLoading.value = false
  }
}

function buildQuery(): RuntimeEventQuery {
  const query: RuntimeEventQuery = {
    page: 1,
    pageSize: MAX_EVENT_RESULTS
  }
  if (filters.deviceId) {
    query.device_id = filters.deviceId
  }
  const identifier = filters.pointIdentifier.trim()
  if (identifier) {
    query.point_identifier = identifier
  }
  if (filters.severity) {
    query.severity = filters.severity
  }
  if (timeRange.value?.[0]) {
    query.from = timeRange.value[0]
  }
  if (timeRange.value?.[1]) {
    query.to = timeRange.value[1]
  }
  return query
}

async function queryEvents(): Promise<void> {
  if (
    timeRange.value?.[0] &&
    timeRange.value?.[1] &&
    timeRange.value[1] < timeRange.value[0]
  ) {
    error.value = '结束时间不能早于开始时间'
    return
  }

  loading.value = true
  error.value = ''
  try {
    events.value = extractArray(assertSuccess(await eventApi.list(buildQuery())))
    hasSearched.value = true
  } catch (queryError) {
    events.value = []
    error.value = getErrorMessage(queryError)
    hasSearched.value = true
  } finally {
    loading.value = false
  }
}

function resetFilters(): void {
  filters.deviceId = undefined
  filters.pointIdentifier = ''
  filters.severity = ''
  timeRange.value = createTimeRange(24)
  events.value = []
  error.value = ''
  hasSearched.value = false
}

function showDetail(event: RuntimeEvent): void {
  selectedEvent.value = event
  detailVisible.value = true
}

function openDevice(event: RuntimeEvent): void {
  if (!event.device_id) return
  detailVisible.value = false
  void router.push(`/layout/device/${event.device_id}`)
}

function openLiveState(event: RuntimeEvent): void {
  if (!event.device_id) return
  detailVisible.value = false
  void router.push({
    path: '/layout/runtime/state',
    query: { device: String(event.device_id) }
  })
}

onMounted(async () => {
  await loadDevices()
  await queryEvents()
})
</script>

<style scoped>
.view-page {
  min-width: 0;
  color: #1f2937;
}

.filter-panel,
.table-shell {
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
}

.filter-panel {
  margin-bottom: 16px;
  padding: 16px 16px 0;
}

.filter-grid {
  display: grid;
  grid-template-columns: minmax(190px, 1fr) minmax(180px, 1fr) minmax(360px, 1.5fr) minmax(150px, 0.8fr);
  gap: 0 16px;
}

.filter-grid :deep(.el-form-item) {
  min-width: 0;
}

.filter-grid :deep(.el-select),
.filter-grid :deep(.el-input),
.time-field :deep(.el-date-editor) {
  width: 100%;
}

.filter-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 0 0 16px;
}

.page-alert {
  margin-bottom: 16px;
}

.result-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
  color: #64748b;
  font-size: 12px;
}

.table-shell {
  overflow: hidden;
}

.event-identity {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.event-identity strong {
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.event-identity small {
  overflow: hidden;
  color: #64748b;
  font-family: "JetBrains Mono", Consolas, Monaco, monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.payload-preview {
  display: block;
  max-width: 100%;
  overflow: hidden;
  color: #475569;
  font-family: "JetBrains Mono", Consolas, Monaco, monospace;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail-section {
  margin-top: 20px;
}

.detail-section h3 {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 500;
}

.detail-block {
  min-height: 100px;
  margin: 0;
  padding: 12px;
  overflow: auto;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  background: #f8fafc;
  color: #1f2937;
  font: 12px/1.7 Consolas, Monaco, monospace;
  white-space: pre-wrap;
  word-break: break-all;
}

.detail-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}

@media (max-width: 1180px) {
  .filter-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 680px) {
  .filter-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .filter-actions {
    justify-content: stretch;
  }

  .filter-actions :deep(.el-button) {
    flex: 1;
    margin-left: 0;
  }

  .result-summary {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
  }
}
</style>
