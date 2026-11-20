<template>
  <div class="view-page">
    <PageHeader
      title="实时状态"
      description="查看设备点位的最新采样、数据质量和采集时间"
    >
      <template #actions>
        <span class="updated-at">最近更新：{{ lastUpdated || '-' }}</span>
        <el-button
          :icon="Refresh"
          :loading="loading"
          :disabled="!selectedDeviceId"
          @click="loadState()"
        >
          刷新
        </el-button>
      </template>
    </PageHeader>

    <section class="filter-bar">
      <el-form :inline="true" @submit.prevent>
        <el-form-item label="设备">
          <el-select
            v-model="selectedDeviceId"
            placeholder="选择设备"
            clearable
            filterable
            :loading="deviceLoading"
            @change="loadState()"
          >
            <el-option
              v-for="device in devices"
              :key="deviceId(device)"
              :label="`${device.name} (${device.device_no})`"
              :value="deviceId(device)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="点位">
          <el-input
            v-model="filters.keyword"
            placeholder="点位标识"
            clearable
            :prefix-icon="Search"
          />
        </el-form-item>
        <el-form-item label="质量">
          <el-select v-model="filters.quality" placeholder="全部质量" clearable>
            <el-option label="正常" value="good" />
            <el-option label="已过期" value="stale" />
            <el-option label="异常" value="bad" />
            <el-option label="超时" value="timeout" />
            <el-option label="协议错误" value="protocol_error" />
          </el-select>
        </el-form-item>
        <el-form-item label="自动刷新">
          <el-switch v-model="autoRefresh" />
        </el-form-item>
      </el-form>
    </section>

    <el-alert
      v-if="deviceError"
      class="page-alert"
      type="warning"
      :closable="false"
      show-icon
      :title="deviceError"
    />
    <el-alert
      v-if="error"
      class="page-alert"
      type="error"
      :closable="false"
      show-icon
      :title="error"
    />

    <el-skeleton v-if="!selectedDeviceId && deviceLoading" :rows="6" animated />
    <el-empty v-else-if="!selectedDeviceId" description="请选择设备查看最新状态" />

    <div v-else class="table-shell" v-loading="loading">
      <el-table :data="filteredStates" stripe>
        <el-table-column prop="point_identifier" label="点位" min-width="190" />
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
        <el-table-column label="采集时间" width="190">
          <template #default="{ row }">{{ formatDateTime(row.timestamp) }}</template>
        </el-table-column>
        <el-table-column label="说明" min-width="180">
          <template #default="{ row }">
            {{ row.quality === 'good' ? '数据正常' : '数据质量异常或已过期' }}
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="暂无最新状态" />
        </template>
      </el-table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'
import PageHeader from '../../../components/PageHeader.vue'
import deviceApi from '../../../services/api/device'
import stateApi from '../../../services/api/state'
import type { Device, PointSample } from '../../../services/api/types'
import {
  assertSuccess,
  extractArray,
  formatDateTime,
  formatValue,
  getErrorMessage,
  qualityMeta
} from '../status'

const deviceLoading = ref(false)
const loading = ref(false)
const deviceError = ref('')
const error = ref('')
const lastUpdated = ref('')
const devices = ref<Device[]>([])
const selectedDeviceId = ref<number>()
const states = ref<PointSample[]>([])
const autoRefresh = ref(false)
const filters = reactive({
  keyword: '',
  quality: ''
})
let refreshTimer: ReturnType<typeof setInterval> | undefined
const route = useRoute()

const filteredStates = computed(() => {
  const keyword = filters.keyword.trim().toLowerCase()
  return states.value.filter((sample) => {
    const matchesKeyword =
      !keyword || sample.point_identifier.toLowerCase().includes(keyword)
    const matchesQuality = !filters.quality || sample.quality === filters.quality
    return matchesKeyword && matchesQuality
  })
})

function deviceId(device: Device): number {
  return device.ID || device.id || 0
}

async function loadDevices(): Promise<void> {
  deviceLoading.value = true
  deviceError.value = ''
  try {
    devices.value = extractArray(assertSuccess(await deviceApi.getAllDevice()))
  } catch (loadError) {
    devices.value = []
    deviceError.value = getErrorMessage(loadError)
  } finally {
    deviceLoading.value = false
  }
}

async function loadState(background = false): Promise<void> {
  if (!selectedDeviceId.value) {
    states.value = []
    error.value = ''
    return
  }
  if (!background) {
    loading.value = true
  }
  error.value = ''
  try {
    states.value = extractArray(
      assertSuccess(await stateApi.getDeviceState(selectedDeviceId.value))
    )
    lastUpdated.value = new Date().toLocaleTimeString('zh-CN')
  } catch (loadError) {
    error.value = getErrorMessage(loadError)
  } finally {
    if (!background) {
      loading.value = false
    }
  }
}

function configureAutoRefresh(): void {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = undefined
  }
  if (autoRefresh.value && selectedDeviceId.value) {
    refreshTimer = setInterval(() => {
      void loadState(true)
    }, 10000)
  }
}

watch([autoRefresh, selectedDeviceId], configureAutoRefresh)

onMounted(async () => {
  await loadDevices()
  const requestedDevice = Number(route.query.device)
  if (
    Number.isInteger(requestedDevice) &&
    devices.value.some((device) => deviceId(device) === requestedDevice)
  ) {
    selectedDeviceId.value = requestedDevice
    await loadState()
  } else if (devices.value.length > 0) {
    selectedDeviceId.value = deviceId(devices.value[0])
    await loadState()
  }
})

onBeforeUnmount(() => {
  if (refreshTimer) {
    clearInterval(refreshTimer)
  }
})
</script>

<style scoped>
.view-page {
  min-width: 0;
  color: #1f2937;
}

.updated-at {
  color: #64748b;
  font-size: 12px;
}

.filter-bar,
.table-shell {
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
}

.filter-bar {
  padding: 16px 16px 0;
  margin-bottom: 16px;
}

.table-shell {
  overflow: hidden;
}

.page-alert {
  margin-bottom: 16px;
}

.value-cell {
  display: inline-block;
  max-width: 100%;
  overflow-wrap: anywhere;
  font-family: "JetBrains Mono", Consolas, Monaco, monospace;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 768px) {
  .filter-bar :deep(.el-form) {
    display: grid;
    grid-template-columns: 1fr;
  }
}
</style>
