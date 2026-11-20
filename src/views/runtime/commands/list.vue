<template>
  <div class="view-page">
    <PageHeader
      title="指令记录"
      description="按请求 ID 查询通道指令执行结果和回读信息"
    >
      <template #actions>
        <el-button
          :icon="Refresh"
          :loading="loading"
          :disabled="!requestId.trim()"
          @click="queryCommand"
        >
          刷新
        </el-button>
      </template>
    </PageHeader>

    <section class="filter-bar">
      <el-form :inline="true" @submit.prevent>
        <el-form-item label="请求 ID">
          <el-input
            v-model="requestId"
            placeholder="输入请求 ID"
            clearable
            :prefix-icon="Search"
            @keyup.enter="queryCommand"
          />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="filters.status" placeholder="全部状态" clearable>
            <el-option label="待执行" value="pending" />
            <el-option label="执行中" value="running" />
            <el-option label="成功" value="succeeded" />
            <el-option label="失败" value="failed" />
            <el-option label="超时" value="timeout" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" :disabled="!requestId.trim()" @click="queryCommand">
            查询
          </el-button>
        </el-form-item>
      </el-form>
    </section>

    <el-alert
      v-if="error"
      class="page-alert"
      type="error"
      :closable="true"
      show-icon
      :title="error"
      @close="error = ''"
    />

    <el-skeleton v-if="loading && records.length === 0" :rows="5" animated />
    <el-result
      v-else-if="records.length === 0 && !loading"
      icon="info"
      title="暂无指令记录"
      sub-title="输入请求 ID 查询已提交的指令"
    />

    <div v-else class="table-shell" v-loading="loading">
      <el-table :data="filteredRecords" stripe>
        <el-table-column prop="request_id" label="请求 ID" min-width="230" />
        <el-table-column prop="device_id" label="设备 ID" width="110" />
        <el-table-column prop="point_identifier" label="动作点位" min-width="160" />
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <el-tag :type="commandStatusMeta(row.status).type" effect="light">
              {{ commandStatusMeta(row.status).label }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="提交时间" width="190">
          <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="完成时间" width="190">
          <template #default="{ row }">{{ formatDateTime(row.completed_at) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <el-button text type="primary" @click="showDetail(row)">详情</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty description="没有符合筛选条件的指令记录" />
        </template>
      </el-table>
    </div>

    <el-drawer
      v-model="detailVisible"
      title="指令详情"
      size="min(540px, 96vw)"
      destroy-on-close
    >
      <template v-if="selectedRecord">
        <el-descriptions :column="1" border>
          <el-descriptions-item label="请求 ID">{{ selectedRecord.request_id }}</el-descriptions-item>
          <el-descriptions-item label="设备 ID">{{ selectedRecord.device_id ?? '-' }}</el-descriptions-item>
          <el-descriptions-item label="动作点位">{{ selectedRecord.point_identifier || '-' }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="commandStatusMeta(selectedRecord.status).type" effect="light">
              {{ commandStatusMeta(selectedRecord.status).label }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="提交时间">{{ formatDateTime(selectedRecord.created_at) }}</el-descriptions-item>
          <el-descriptions-item label="开始时间">{{ formatDateTime(selectedRecord.started_at) }}</el-descriptions-item>
          <el-descriptions-item label="完成时间">{{ formatDateTime(selectedRecord.completed_at) }}</el-descriptions-item>
        </el-descriptions>

        <div class="detail-section">
          <h3>执行结果</h3>
          <pre class="detail-block">{{ formatValue(selectedRecord.result) }}</pre>
        </div>
        <div class="detail-section">
          <h3>错误信息</h3>
          <pre class="detail-block error-block">{{ selectedRecord.error || '-' }}</pre>
        </div>
        <div v-if="selectedRecord.device_id" class="detail-actions">
          <el-button @click="openDevice(selectedRecord.device_id)">查看设备</el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'
import PageHeader from '../../../components/PageHeader.vue'
import commandApi from '../../../services/api/command'
import type { CommandResult } from '../../../services/api/types'
import {
  assertSuccess,
  commandStatusMeta,
  formatDateTime,
  formatValue,
  getErrorMessage
} from '../status'

const route = useRoute()
const router = useRouter()
const requestId = ref(typeof route.query.requestId === 'string' ? route.query.requestId : '')
const loading = ref(false)
const error = ref('')
const records = ref<CommandResult[]>([])
const selectedRecord = ref<CommandResult>()
const detailVisible = ref(false)
const filters = reactive({
  status: ''
})

const filteredRecords = computed(() =>
  filters.status
    ? records.value.filter((record) => record.status === filters.status)
    : records.value
)

async function queryCommand(): Promise<void> {
  const id = requestId.value.trim()
  if (!id) {
    ElMessage.warning('请输入请求 ID')
    return
  }
  loading.value = true
  error.value = ''
  try {
    const result = assertSuccess(await commandApi.getResult(id))
    records.value = [result, ...records.value.filter((record) => record.request_id !== result.request_id)]
  } catch (queryError) {
    error.value = getErrorMessage(queryError)
  } finally {
    loading.value = false
  }
}

function showDetail(record: CommandResult): void {
  selectedRecord.value = record
  detailVisible.value = true
}

function openDevice(deviceId?: number): void {
  if (!deviceId) return
  detailVisible.value = false
  void router.push(`/layout/device/${deviceId}`)
}

onMounted(() => {
  if (requestId.value.trim()) {
    void queryCommand()
  }
})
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

.detail-section {
  margin-top: 20px;
}

.detail-section h3 {
  margin: 0 0 8px;
  font-size: 14px;
  font-weight: 500;
}

.detail-block {
  min-height: 80px;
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

.error-block {
  color: #b91c1c;
}

.detail-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
}

@media (max-width: 768px) {
  .filter-bar :deep(.el-form) {
    display: grid;
    grid-template-columns: 1fr;
  }
}
</style>
