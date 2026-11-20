<template>
  <div class="view-page">
    <PageHeader
      title="通道管理"
      description="管理协议连接、运行健康和通道配置"
    >
      <template #actions>
        <el-button :icon="Refresh" :loading="loading" @click="loadData">刷新</el-button>
        <el-button type="primary" :icon="Plus" @click="openCreate">新建通道</el-button>
      </template>
    </PageHeader>

    <section class="filter-bar">
      <el-form :inline="true" :model="filters" @submit.prevent>
        <el-form-item label="通道名称">
          <el-input
            v-model="filters.keyword"
            placeholder="名称或实例 ID"
            clearable
            :prefix-icon="Search"
          />
        </el-form-item>
        <el-form-item label="协议">
          <el-select v-model="filters.protocol" placeholder="全部协议" clearable>
            <el-option label="MQTT" value="mqtt" />
            <el-option label="Modbus TCP" value="modbus_tcp" />
            <el-option label="TCP Raw" value="tcp_raw" />
            <el-option label="TCP Frame" value="tcp_frame" />
          </el-select>
        </el-form-item>
        <el-form-item label="运行状态">
          <el-select v-model="filters.health" placeholder="全部状态" clearable>
            <el-option label="运行" value="running" />
            <el-option label="连接中" value="connecting" />
            <el-option label="降级" value="degraded" />
            <el-option label="错误" value="error" />
            <el-option label="停止" value="stopped" />
          </el-select>
        </el-form-item>
      </el-form>
    </section>

    <el-alert
      v-if="runtimeWarning"
      class="page-alert"
      type="warning"
      :closable="false"
      show-icon
      :title="runtimeWarning"
    />

    <el-skeleton v-if="loading && rows.length === 0" :rows="6" animated />

    <el-result
      v-else-if="error"
      icon="error"
      title="通道数据加载失败"
      :sub-title="error"
    >
      <template #extra>
        <el-button type="primary" @click="loadData">重新加载</el-button>
      </template>
    </el-result>

    <template v-else>
      <div class="table-shell" v-loading="loading">
        <el-table :data="pagedRows">
          <el-table-column label="通道" min-width="210">
            <template #default="{ row }">
              <div class="primary-cell">
                <span class="primary-text">{{ row.channel.instance_name || '未命名通道' }}</span>
                <span class="secondary-text">{{ row.channel.channel_id || `ID ${channelId(row.channel)}` }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="协议" width="130">
            <template #default="{ row }">
              <el-tag effect="plain">{{ protocolLabel(row.channel.channel_type) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="地址" min-width="200">
            <template #default="{ row }">{{ channelAddress(row.channel) }}</template>
          </el-table-column>
          <el-table-column label="状态" width="110">
            <template #default="{ row }">
              <el-tag :type="channelStatusMeta(row.channel, row.runtime).type" effect="light">
                {{ channelStatusMeta(row.channel, row.runtime).label }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="最近心跳" width="190">
            <template #default="{ row }">
              {{ formatDateTime(row.runtime?.last_connected_at || row.channel.last_heartbeat) }}
            </template>
          </el-table-column>
          <el-table-column label="最近错误" min-width="220">
            <template #default="{ row }">
              <span :class="{ 'error-text': Boolean(row.runtime?.last_error || row.channel.error_msg) }">
                {{ row.runtime?.last_error || row.channel.error_msg || '-' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="156" fixed="right">
            <template #default="{ row }">
              <el-button text type="primary" @click="openDetail(row.channel)">查看</el-button>
              <el-dropdown trigger="click">
                <el-button text aria-label="更多通道操作">
                  更多
                  <el-icon class="el-icon--right"><MoreFilled /></el-icon>
                </el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item @click="openEdit(row.channel)">
                      编辑配置
                    </el-dropdown-item>
                    <el-dropdown-item @click="runAction(row, 'test')">
                      测试连接
                    </el-dropdown-item>
                    <el-dropdown-item v-if="isChannelRunning(row.runtime)" @click="stopChannel(row)">
                      停止通道
                    </el-dropdown-item>
                    <el-dropdown-item v-else @click="runAction(row, 'start')">
                      启动通道
                    </el-dropdown-item>
                    <el-dropdown-item @click="runAction(row, 'restart')">
                      重启通道
                    </el-dropdown-item>
                    <el-dropdown-item divided @click="deleteChannel(row)">
                      删除通道
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="暂无通道实例" />
          </template>
        </el-table>
      </div>

      <div v-if="filteredRows.length > 0" class="pagination-row">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          :total="filteredRows.length"
          @size-change="pagination.page = 1"
        />
      </div>
    </template>

    <ChannelEditorDrawer
      v-model="editorVisible"
      :channel="editingChannel"
      @saved="handleEditorSaved"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { MoreFilled, Plus, Refresh, Search } from '@element-plus/icons-vue'
import PageHeader from '../../components/PageHeader.vue'
import channelApi from '../../services/api/channel'
import runtimeApi from '../../services/api/runtime'
import type { ChannelInstance, ChannelStatus } from '../../services/api/types'
import ChannelEditorDrawer from './components/ChannelEditorDrawer.vue'
import {
  assertSuccess,
  channelAddress,
  channelId,
  channelStatusKey,
  channelStatusMeta,
  extractArray,
  formatDateTime,
  getErrorMessage,
  isCancelError,
  isChannelRunning,
  protocolLabel
} from '../runtime/status'

interface ChannelRow {
  channel: ChannelInstance
  runtime?: ChannelStatus
}

type ChannelAction = 'start' | 'stop' | 'restart' | 'test'

const router = useRouter()
const route = useRoute()
const loading = ref(false)
const error = ref('')
const runtimeWarning = ref('')
const rows = ref<ChannelRow[]>([])
const operatingId = ref(0)
const operatingAction = ref<ChannelAction | ''>('')
const editorVisible = ref(false)
const editingChannel = ref<ChannelInstance | null>(null)
const editingRuntimeRunning = ref(false)
const filters = reactive({
  keyword: '',
  protocol: '',
  health: typeof route.query.health === 'string' ? route.query.health : ''
})
const pagination = reactive({
  page: 1,
  pageSize: 20
})

const filteredRows = computed(() => {
  const keyword = filters.keyword.trim().toLowerCase()
  return rows.value.filter((row) => {
    const channel = row.channel
    const matchesKeyword =
      !keyword ||
      channel.instance_name?.toLowerCase().includes(keyword) ||
      channel.channel_id?.toLowerCase().includes(keyword) ||
      String(channelId(channel)).includes(keyword)
    const matchesProtocol = !filters.protocol || channel.channel_type === filters.protocol
    const matchesHealth =
      !filters.health || channelStatusKey(channel, row.runtime) === filters.health
    return matchesKeyword && matchesProtocol && matchesHealth
  })
})

const pagedRows = computed(() => {
  const start = (pagination.page - 1) * pagination.pageSize
  return filteredRows.value.slice(start, start + pagination.pageSize)
})

watch(
  () => [filters.keyword, filters.protocol, filters.health],
  () => {
    pagination.page = 1
  }
)

async function loadData(): Promise<void> {
  loading.value = true
  error.value = ''
  runtimeWarning.value = ''
  try {
    const [channelResult, runtimeResult] = await Promise.allSettled([
      channelApi.list(),
      runtimeApi.listChannels()
    ])

    if (channelResult.status === 'rejected') {
      throw channelResult.reason
    }
    const channels = extractArray(assertSuccess(channelResult.value))
    const runtimeMap = new Map<string, ChannelStatus>()

    if (runtimeResult.status === 'fulfilled' && runtimeResult.value.code === 0) {
      extractArray(runtimeResult.value.data).forEach((item) => {
        const runtimeItem = item as ChannelStatus & { instance_id?: number }
        const key = String(runtimeItem.instance_id || runtimeItem.channel_id)
        runtimeMap.set(key, item)
      })
    } else {
      runtimeWarning.value = '运行状态暂不可用，当前仅显示通道配置状态。'
    }

    rows.value = channels.map((channel) => ({
      channel,
      runtime: runtimeMap.get(String(channelId(channel)))
    }))
    if (pagination.page > 1 && pagedRows.value.length === 0) {
      pagination.page = 1
    }
  } catch (loadError) {
    rows.value = []
    error.value = getErrorMessage(loadError)
  } finally {
    loading.value = false
  }
}

function isOperating(row: ChannelRow, action: ChannelAction): boolean {
  return operatingId.value === channelId(row.channel) && operatingAction.value === action
}

async function runAction(row: ChannelRow, action: Exclude<ChannelAction, 'stop'>): Promise<void> {
  const id = channelId(row.channel)
  if (!id) {
    ElMessage.warning('通道实例 ID 无效')
    return
  }
  operatingId.value = id
  operatingAction.value = action
  try {
    const response =
      action === 'start'
        ? await channelApi.start(id)
        : action === 'restart'
          ? await channelApi.restart(id)
          : await runtimeApi.testChannel(id)
    assertSuccess(response)
    ElMessage.success(action === 'test' ? '连接测试已完成' : '通道操作已提交')
    await loadData()
  } catch (actionError) {
    ElMessage.error(getErrorMessage(actionError))
  } finally {
    operatingId.value = 0
    operatingAction.value = ''
  }
}

async function stopChannel(row: ChannelRow): Promise<void> {
  const id = channelId(row.channel)
  if (!id) {
    ElMessage.warning('通道实例 ID 无效')
    return
  }
  try {
    await ElMessageBox.confirm(
      `停止通道「${row.channel.instance_name || id}」后将中断采集和指令下发，是否继续？`,
      '停止通道',
      {
        type: 'warning',
        confirmButtonText: '停止',
        cancelButtonText: '取消'
      }
    )
  } catch (confirmError) {
    if (!isCancelError(confirmError)) {
      ElMessage.error(getErrorMessage(confirmError))
    }
    return
  }

  operatingId.value = id
  operatingAction.value = 'stop'
  try {
    assertSuccess(await channelApi.stop(id))
    ElMessage.success('通道已停止')
    await loadData()
  } catch (actionError) {
    ElMessage.error(getErrorMessage(actionError))
  } finally {
    operatingId.value = 0
    operatingAction.value = ''
  }
}

function openDetail(channel: ChannelInstance): void {
  const id = channelId(channel)
  if (!id) {
    ElMessage.warning('通道实例 ID 无效')
    return
  }
  router.push(`/layout/channel/${id}`)
}

function openCreate(): void {
  editingChannel.value = null
  editingRuntimeRunning.value = false
  editorVisible.value = true
}

function openEdit(channel: ChannelInstance): void {
  editingChannel.value = channel
  editingRuntimeRunning.value =
    rows.value.find((row) => channelId(row.channel) === channelId(channel))?.runtime
      ? isChannelRunning(
          rows.value.find((row) => channelId(row.channel) === channelId(channel))?.runtime
        )
      : false
  editorVisible.value = true
}

async function handleEditorSaved(saved?: ChannelInstance): Promise<void> {
  if (editingRuntimeRunning.value && saved && channelId(saved) > 0) {
    try {
      assertSuccess(await channelApi.restart(channelId(saved)))
      ElMessage.success('通道配置已保存并重新加载')
    } catch (error) {
      ElMessage.warning(`配置已保存，但运行通道重新加载失败：${getErrorMessage(error)}`)
    }
  }
  await loadData()
}

async function deleteChannel(row: ChannelRow): Promise<void> {
  const id = channelId(row.channel)
  if (!id) return
  try {
    await ElMessageBox.confirm(
      `删除通道「${row.channel.instance_name || id}」后不可恢复，相关设备连接也会受到影响。`,
      '删除通道',
      {
        type: 'warning',
        confirmButtonText: '删除',
        cancelButtonText: '取消'
      }
    )
    assertSuccess(await channelApi.remove(id))
    ElMessage.success('通道已删除')
    await loadData()
  } catch (error) {
    if (!isCancelError(error)) {
      ElMessage.error(getErrorMessage(error))
    }
  }
}

onMounted(loadData)
</script>

<style scoped>
.view-page {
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
  padding: 16px 16px 0;
  margin-bottom: 16px;
}

.table-shell {
  overflow: hidden;
}

.page-alert {
  margin-bottom: 16px;
}

.primary-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.primary-text {
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.secondary-text,
.page-subtitle {
  color: #64748b;
  font-size: 12px;
}

.error-text {
  color: #dc2626;
}

.pagination-row {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}

@media (max-width: 900px) {
  .filter-bar :deep(.el-form) {
    display: grid;
    grid-template-columns: 1fr;
  }
}
</style>
