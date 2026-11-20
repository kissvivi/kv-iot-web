<template>
  <div class="connection-page">
    <PageHeader
      title="设备连接"
      description="查看在线连接、客户端地址和最近心跳"
    >
      <template #actions>
        <el-button :icon="Refresh" :loading="loading" @click="loadConnections">
          刷新
        </el-button>
      </template>
    </PageHeader>

    <section class="filter-bar">
      <el-form :inline="true" :model="filters" @submit.prevent>
        <el-form-item label="设备编号">
          <el-input
            v-model="filters.deviceNo"
            clearable
            placeholder="输入设备编号"
            :prefix-icon="Search"
          />
        </el-form-item>
        <el-form-item label="产品标识">
          <el-input v-model="filters.productKey" clearable placeholder="输入产品标识" />
        </el-form-item>
        <el-form-item label="连接状态">
          <el-select v-model="filters.status" clearable placeholder="全部状态">
            <el-option label="在线" :value="1" />
            <el-option label="离线" :value="0" />
          </el-select>
        </el-form-item>
      </el-form>
    </section>

    <el-alert
      v-if="error"
      class="page-alert"
      type="error"
      :closable="false"
      show-icon
      :title="error"
    >
      <template #default>
        <el-button link type="primary" @click="loadConnections">重新加载</el-button>
      </template>
    </el-alert>

    <el-skeleton v-if="loading && !connections.length" :rows="7" animated />

    <template v-else>
      <div class="result-summary">
        <span>筛选结果 {{ filteredConnections.length }} 条</span>
        <span v-if="filters.status !== undefined">
          {{ filters.status === 1 ? '仅在线连接' : '仅离线连接' }}
        </span>
      </div>

      <div class="table-shell" v-loading="loading">
        <el-table :data="pagedConnections">
          <el-table-column label="设备" min-width="190">
            <template #default="{ row }">
              <div class="primary-cell">
                <strong>{{ row.device_no || '-' }}</strong>
                <small>{{ row.product_key || '未关联产品' }}</small>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="连接类型" width="120">
            <template #default="{ row }">
              <el-tag :type="connectionType(row.conn_type)" effect="plain">
                {{ row.conn_type?.toUpperCase() || '-' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="105">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : 'info'" effect="light">
                {{ row.status === 1 ? '在线' : '离线' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="地址" min-width="170">
            <template #default="{ row }">
              {{ row.ip ? `${row.ip}${row.port ? `:${row.port}` : ''}` : '-' }}
            </template>
          </el-table-column>
          <el-table-column prop="client_id" label="客户端 ID" min-width="180" show-overflow-tooltip />
          <el-table-column label="最后心跳" width="180">
            <template #default="{ row }">{{ formatDate(row.last_heartbeat) }}</template>
          </el-table-column>
          <el-table-column label="通道 ID" width="110">
            <template #default="{ row }">{{ row.channel_id || '-' }}</template>
          </el-table-column>
          <el-table-column label="操作" width="150" fixed="right">
            <template #default="{ row }">
              <el-button text type="primary" @click="showDetail(row)">详情</el-button>
              <el-button
                v-if="row.status === 1"
                text
                type="danger"
                @click="disconnectDevice(row)"
              >
                断开
              </el-button>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="没有符合筛选条件的设备连接" />
          </template>
        </el-table>
      </div>

      <div v-if="filteredConnections.length" class="pagination-row">
        <el-pagination
          v-model:current-page="pagination.currentPage"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50]"
          layout="total, sizes, prev, pager, next"
          :total="filteredConnections.length"
          @size-change="pagination.currentPage = 1"
        />
      </div>
    </template>

    <el-drawer
      v-model="detailDrawerVisible"
      title="设备连接详情"
      size="min(560px, 96vw)"
      destroy-on-close
    >
      <el-descriptions v-if="selectedConnection" :column="1" border>
        <el-descriptions-item label="设备编号">
          {{ selectedConnection.device_no || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="产品标识">
          {{ selectedConnection.product_key || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="连接 ID">
          {{ selectedConnection.conn_id || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="客户端 ID">
          {{ selectedConnection.client_id || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="连接类型">
          {{ selectedConnection.conn_type || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="连接状态">
          <el-tag :type="selectedConnection.status === 1 ? 'success' : 'info'">
            {{ selectedConnection.status === 1 ? '在线' : '离线' }}
          </el-tag>
        </el-descriptions-item>
        <el-descriptions-item label="设备地址">
          {{ selectedConnection.ip || '-' }}:{{ selectedConnection.port || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="通道 ID">
          {{ selectedConnection.channel_id || '-' }}
        </el-descriptions-item>
        <el-descriptions-item label="连接时间">
          {{ formatDate(selectedConnection.conn_time) }}
        </el-descriptions-item>
        <el-descriptions-item label="最后心跳">
          {{ formatDate(selectedConnection.last_heartbeat) }}
        </el-descriptions-item>
        <el-descriptions-item label="断开时间">
          {{ formatDate(selectedConnection.disconn_time) }}
        </el-descriptions-item>
      </el-descriptions>
      <div v-if="selectedConnection?.device_id" class="detail-actions">
        <el-button @click="openDevice(selectedConnection.device_id)">
          查看设备
        </el-button>
      </div>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'
import PageHeader from '../../../components/PageHeader.vue'
import deviceConnApi from '../../../services/api/deviceConn'
import { isCancelError } from '../../runtime/status'
import type { IDeviceConn } from './types'

const router = useRouter()
const loading = ref(false)
const error = ref('')
const connections = ref<IDeviceConn[]>([])
const selectedConnection = ref<IDeviceConn | null>(null)
const detailDrawerVisible = ref(false)
const filters = reactive({
  deviceNo: '',
  productKey: '',
  status: undefined as number | undefined
})
const pagination = reactive({
  currentPage: 1,
  pageSize: 10
})

const filteredConnections = computed(() => {
  const deviceNo = filters.deviceNo.trim().toLowerCase()
  const productKey = filters.productKey.trim().toLowerCase()
  return connections.value.filter((connection) => {
    const deviceMatched =
      !deviceNo || (connection.device_no || '').toLowerCase().includes(deviceNo)
    const productMatched =
      !productKey || (connection.product_key || '').toLowerCase().includes(productKey)
    const statusMatched =
      filters.status === undefined || connection.status === filters.status
    return deviceMatched && productMatched && statusMatched
  })
})

const pagedConnections = computed(() => {
  const start = (pagination.currentPage - 1) * pagination.pageSize
  return filteredConnections.value.slice(start, start + pagination.pageSize)
})

watch(
  () => [filters.deviceNo, filters.productKey, filters.status],
  () => {
    pagination.currentPage = 1
  }
)

watch(
  () => filteredConnections.value.length,
  (total) => {
    const maxPage = Math.max(1, Math.ceil(total / pagination.pageSize))
    if (pagination.currentPage > maxPage) {
      pagination.currentPage = maxPage
    }
  }
)

function connectionType(value?: string): 'success' | 'warning' | 'info' {
  if (value === 'mqtt') return 'success'
  if (value === 'tcp') return 'warning'
  return 'info'
}

function formatDate(value?: string): string {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN')
}

async function loadConnections(): Promise<void> {
  loading.value = true
  error.value = ''
  try {
    const response = await deviceConnApi.getAllDevicesConn()
    if (![0, 200, 2000].includes(response.code)) {
      throw new Error(response.msg || '获取设备连接失败')
    }
    connections.value = Array.isArray(response.data) ? response.data : []
  } catch (loadError) {
    error.value = loadError instanceof Error ? loadError.message : '获取设备连接失败'
  } finally {
    loading.value = false
  }
}

function showDetail(row: IDeviceConn): void {
  selectedConnection.value = { ...row }
  detailDrawerVisible.value = true
}

async function disconnectDevice(row: IDeviceConn): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确定断开设备「${row.device_no || row.client_id}」的连接吗？`,
      '断开连接',
      {
        type: 'warning',
        confirmButtonText: '断开',
        cancelButtonText: '取消'
      }
    )
    const response = await deviceConnApi.disconnectDevice({
      device_no: row.device_no
    })
    if (![0, 200, 2000].includes(response.code)) {
      throw new Error(response.msg || '断开连接失败')
    }
    ElMessage.success('设备连接已断开')
    await loadConnections()
  } catch (disconnectError) {
    if (!isCancelError(disconnectError)) {
      ElMessage.error(
        disconnectError instanceof Error ? disconnectError.message : '断开连接失败'
      )
    }
  }
}

function openDevice(deviceId: number): void {
  detailDrawerVisible.value = false
  void router.push(`/layout/device/${deviceId}`)
}

onMounted(loadConnections)
</script>

<style scoped>
.connection-page {
  min-width: 0;
  color: #1f2937;
}

.filter-bar,
.table-shell {
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
}

.filter-bar {
  margin-bottom: 16px;
  padding: 16px 16px 0;
}

.table-shell {
  overflow: hidden;
}

.page-alert {
  margin-bottom: 16px;
}

.result-summary,
.pagination-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
  color: #64748b;
  font-size: 12px;
}

.pagination-row {
  justify-content: flex-end;
  margin-top: 16px;
}

.primary-cell {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.primary-cell strong {
  overflow: hidden;
  font-size: 13px;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.primary-cell small {
  overflow: hidden;
  color: #64748b;
  font-size: 11px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
}

@media (max-width: 900px) {
  .filter-bar :deep(.el-form) {
    display: grid;
    grid-template-columns: 1fr;
  }
}
</style>
