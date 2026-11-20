<template>
  <div class="view-page">
    <PageHeader
      title="时序分析"
      description="按设备、点位和时间范围查询采集数据与数据质量"
    >
      <template #actions>
        <el-button
          :icon="Refresh"
          :loading="loading"
          :disabled="!selectedDeviceId"
          @click="queryTelemetry"
        >
          刷新
        </el-button>
      </template>
    </PageHeader>

    <section class="filter-panel">
      <el-form label-position="top" @submit.prevent>
        <div class="filter-grid">
          <el-form-item label="设备">
            <el-select
              v-model="selectedDeviceId"
              placeholder="选择设备"
              clearable
              filterable
              :loading="deviceLoading"
              @change="handleDeviceChange"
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
              @keyup.enter="queryTelemetry"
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

          <el-form-item label="数据质量">
            <el-select v-model="filters.quality" placeholder="全部质量" clearable>
              <el-option label="正常" value="good" />
              <el-option label="已过期" value="stale" />
              <el-option label="异常" value="bad" />
              <el-option label="超时" value="timeout" />
              <el-option label="协议错误" value="protocol_error" />
            </el-select>
          </el-form-item>
        </div>

        <div class="filter-actions">
          <el-button @click="resetFilters">重置</el-button>
          <el-button
            type="primary"
            :icon="Search"
            :loading="loading"
            :disabled="!selectedDeviceId"
            @click="queryTelemetry"
          >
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

    <el-skeleton v-if="deviceLoading && devices.length === 0" :rows="6" animated />

    <el-result
      v-else-if="!selectedDeviceId && devices.length === 0"
      icon="info"
      title="暂无可查询设备"
      sub-title="请先在设备管理中接入设备"
    >
      <template #extra>
        <el-button :loading="deviceLoading" @click="loadDevices">重新加载</el-button>
      </template>
    </el-result>

    <el-result
      v-else-if="!selectedDeviceId"
      icon="info"
      title="请选择设备"
      sub-title="选择设备后可查询点位时序数据"
    />

    <el-result
      v-else-if="error"
      icon="error"
      title="时序数据加载失败"
      :sub-title="error"
    >
      <template #extra>
        <el-button type="primary" :loading="loading" @click="queryTelemetry">重试</el-button>
      </template>
    </el-result>

    <el-skeleton v-else-if="loading && !hasSearched" :rows="8" animated />

    <template v-else-if="hasSearched">
      <section class="chart-panel">
        <header class="section-header">
          <div>
            <h2>趋势预览</h2>
            <p>{{ chartSummary }}</p>
          </div>
          <span class="result-count">{{ filteredSamples.length }} 条采样</span>
        </header>
        <TelemetryTrend :samples="filteredSamples" />
      </section>

      <section class="table-shell" v-loading="loading">
        <div class="section-header table-header">
          <div>
            <h2>采样明细</h2>
            <p>时间按当前浏览器时区显示</p>
          </div>
        </div>
        <el-table :data="filteredSamples">
          <el-table-column label="采集时间" width="190">
            <template #default="{ row }">{{ formatDateTime(row.timestamp) }}</template>
          </el-table-column>
          <el-table-column prop="point_identifier" label="点位" min-width="180" />
          <el-table-column label="值" min-width="220">
            <template #default="{ row }">
              <span class="value-cell">{{ formatValue(row.value) }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="data_type" label="类型" width="110" />
          <el-table-column label="质量" width="120">
            <template #default="{ row }">
              <el-tag :type="qualityMeta(row.quality).type" effect="light">
                {{ qualityMeta(row.quality).label }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="设备" min-width="160">
            <template #default="{ row }">{{ row.device_no || `#${row.device_id}` }}</template>
          </el-table-column>
          <el-table-column prop="sequence" label="序号" width="100" />
          <template #empty>
            <el-empty description="所选时间范围内没有符合筛选条件的采样" />
          </template>
        </el-table>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'
import PageHeader from '../../components/PageHeader.vue'
import TelemetryTrend from '../../components/TelemetryTrend.vue'
import deviceApi from '../../services/api/device'
import telemetryApi from '../../services/api/telemetry'
import type {
  Device,
  PointSample,
  TelemetryQuery
} from '../../services/api/types'
import {
  assertSuccess,
  extractArray,
  formatDateTime,
  formatValue,
  getErrorMessage,
  qualityMeta
} from '../runtime/status'

const route = useRoute()
const deviceLoading = ref(false)
const loading = ref(false)
const deviceError = ref('')
const error = ref('')
const hasSearched = ref(false)
const devices = ref<Device[]>([])
const samples = ref<PointSample[]>([])
const selectedDeviceId = ref<number>()
const timeRange = ref<[string, string] | null>(createTimeRange(60))
const filters = reactive({
  pointIdentifier: '',
  quality: ''
})

const filteredSamples = computed(() => {
  const identifier = filters.pointIdentifier.trim().toLowerCase()
  return samples.value.filter((sample) => {
    const matchesIdentifier =
      !identifier || sample.point_identifier.toLowerCase().includes(identifier)
    const matchesQuality = !filters.quality || sample.quality === filters.quality
    return matchesIdentifier && matchesQuality
  })
})

const chartSummary = computed(() => {
  if (filteredSamples.value.length === 0) {
    return '筛选范围内暂无数据'
  }
  const pointCount = new Set(
    filteredSamples.value.map((sample) => sample.point_identifier)
  ).size
  return `${pointCount} 个点位，按采集时间展示`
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

function createTimeRange(minutes: number): [string, string] {
  const end = new Date()
  const start = new Date(end.getTime() - minutes * 60 * 1000)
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

function buildQuery(): TelemetryQuery {
  const query: TelemetryQuery = { limit: 2000 }
  const identifier = filters.pointIdentifier.trim()
  if (identifier) {
    query.point_identifier = identifier
  }
  if (timeRange.value?.[0]) {
    query.from = timeRange.value[0]
  }
  if (timeRange.value?.[1]) {
    query.to = timeRange.value[1]
  }
  return query
}

async function queryTelemetry(): Promise<void> {
  if (!selectedDeviceId.value) {
    ElMessage.warning('请选择设备')
    return
  }
  if (
    timeRange.value?.[0] &&
    timeRange.value?.[1] &&
    timeRange.value[1] < timeRange.value[0]
  ) {
    ElMessage.warning('结束时间不能早于开始时间')
    return
  }

  loading.value = true
  error.value = ''
  try {
    samples.value = extractArray(
      assertSuccess(await telemetryApi.query(selectedDeviceId.value, buildQuery()))
    )
    hasSearched.value = true
  } catch (queryError) {
    samples.value = []
    error.value = getErrorMessage(queryError)
    hasSearched.value = true
  } finally {
    loading.value = false
  }
}

function handleDeviceChange(): void {
  samples.value = []
  error.value = ''
  hasSearched.value = false
}

function resetFilters(): void {
  filters.pointIdentifier = ''
  filters.quality = ''
  timeRange.value = createTimeRange(60)
  samples.value = []
  error.value = ''
  hasSearched.value = false
}

onMounted(async () => {
  await loadDevices()
  const requestedDevice = Number(route.query.device)
  if (
    Number.isInteger(requestedDevice) &&
    devices.value.some((device) => deviceId(device) === requestedDevice)
  ) {
    selectedDeviceId.value = requestedDevice
    await queryTelemetry()
  }
})
</script>

<style scoped>
.view-page {
  min-width: 0;
  color: #1f2937;
}

.section-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

.section-header > div {
  min-width: 0;
}

.section-header h2 {
  margin: 0;
  font-weight: 500;
}

.section-header h2 {
  font-size: 15px;
  line-height: 24px;
}

.section-header p {
  margin: 4px 0 0;
  color: #64748b;
  font-size: 12px;
  line-height: 20px;
}

.filter-panel,
.chart-panel,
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

.chart-panel {
  margin-bottom: 16px;
  padding: 16px;
}

.result-count {
  flex: none;
  padding: 3px 10px;
  border: 1px solid #dbeafe;
  border-radius: 999px;
  background: #eff6ff;
  color: #1d4ed8;
  font-size: 12px;
  line-height: 20px;
}

.table-shell {
  overflow: hidden;
}

.table-header {
  padding: 16px 16px 8px;
}

.value-cell {
  display: inline-block;
  max-width: 100%;
  overflow-wrap: anywhere;
  font-family: "JetBrains Mono", Consolas, Monaco, monospace;
  font-variant-numeric: tabular-nums;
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

  .section-header {
    align-items: flex-start;
  }

}
</style>
