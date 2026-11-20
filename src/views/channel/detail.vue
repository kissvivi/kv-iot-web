<template>
  <div class="view-page">
    <el-skeleton v-if="loading && !channel" :rows="8" animated />

    <el-result
      v-else-if="error && !channel"
      icon="error"
      title="通道详情加载失败"
      :sub-title="error"
    >
      <template #extra>
        <el-button type="primary" @click="loadData">重新加载</el-button>
        <el-button @click="goBack">返回列表</el-button>
      </template>
    </el-result>

    <template v-else-if="channel">
      <header class="detail-header">
        <div class="title-area">
          <el-button text :icon="ArrowLeft" @click="goBack">返回</el-button>
          <div>
            <h1>{{ channel.instance_name || '未命名通道' }}</h1>
            <div class="meta-line">
              <el-tag effect="plain">{{ protocolLabel(channel.channel_type) }}</el-tag>
              <span>{{ channelAddress(channel) }}</span>
              <el-tag :type="statusMeta.type" effect="light">{{ statusMeta.label }}</el-tag>
              <span>最近心跳：{{ formatDateTime(lastHeartbeat) }}</span>
            </div>
          </div>
        </div>
        <div class="action-row">
          <el-button :icon="Refresh" :loading="loading" @click="loadData">刷新</el-button>
          <el-button :icon="Edit" @click="editorVisible = true">编辑配置</el-button>
          <el-button :icon="Connection" :loading="acting === 'test'" @click="runAction('test')">
            连接测试
          </el-button>
          <el-button :loading="acting === 'restart'" @click="runAction('restart')">重启</el-button>
          <el-button
            v-if="isChannelRunning(runtime)"
            type="warning"
            :loading="acting === 'stop'"
            @click="stopChannel"
          >
            停止
          </el-button>
          <el-button
            v-else
            type="success"
            :loading="acting === 'start'"
            @click="runAction('start')"
          >
            启动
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
      <el-alert
        v-if="runtimeWarning"
        class="page-alert"
        type="warning"
        :closable="false"
        show-icon
        :title="runtimeWarning"
      />

      <div class="content-shell">
        <el-tabs v-model="activeTab">
          <el-tab-pane label="连接配置" name="connection">
            <el-descriptions :column="2" border>
              <el-descriptions-item label="实例 ID">{{ channelId(channel) }}</el-descriptions-item>
              <el-descriptions-item label="通道标识">{{ channel.channel_id || '-' }}</el-descriptions-item>
              <el-descriptions-item label="协议">{{ protocolLabel(channel.channel_type) }}</el-descriptions-item>
              <el-descriptions-item label="地址">{{ channelAddress(channel) }}</el-descriptions-item>
              <el-descriptions-item label="最大连接数">{{ channel.max_conn ?? '-' }}</el-descriptions-item>
              <el-descriptions-item label="当前连接数">{{ channel.current_conn ?? '-' }}</el-descriptions-item>
              <el-descriptions-item label="创建时间">{{ formatDateTime(channel.CreatedAt) }}</el-descriptions-item>
              <el-descriptions-item label="更新时间">{{ formatDateTime(channel.UpdatedAt) }}</el-descriptions-item>
            </el-descriptions>
            <div class="section-title">原始配置</div>
            <pre class="config-block">{{ prettyConfig }}</pre>
          </el-tab-pane>

          <el-tab-pane label="运行状态" name="health">
            <el-descriptions :column="2" border>
              <el-descriptions-item label="连接状态">
                <el-tag :type="statusMeta.type" effect="light">{{ statusMeta.label }}</el-tag>
              </el-descriptions-item>
              <el-descriptions-item label="启动时间">{{ formatDateTime(channel.start_up_time) }}</el-descriptions-item>
              <el-descriptions-item label="最近心跳">{{ formatDateTime(lastHeartbeat) }}</el-descriptions-item>
              <el-descriptions-item label="重连次数">{{ runtime?.reconnect_count ?? '-' }}</el-descriptions-item>
              <el-descriptions-item label="工作单元">{{ runtime?.worker_count ?? '-' }}</el-descriptions-item>
              <el-descriptions-item label="状态更新时间">{{ formatDateTime(runtime?.updated_at) }}</el-descriptions-item>
              <el-descriptions-item label="当前错误" :span="2">
                <span :class="{ 'error-text': Boolean(currentError) }">{{ currentError || '-' }}</span>
              </el-descriptions-item>
            </el-descriptions>
          </el-tab-pane>

          <el-tab-pane label="订阅 / 采集组" name="groups">
            <el-table :data="runtime?.poll_groups || []" stripe>
              <el-table-column prop="name" label="采集组" min-width="180" />
              <el-table-column label="周期" width="140">
                <template #default="{ row }">{{ row.interval_ms }} ms</template>
              </el-table-column>
              <el-table-column prop="point_count" label="点位数" width="120" />
              <template #empty>
                <el-empty description="暂无采集组数据" />
              </template>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="最近日志" name="logs">
            <el-empty v-if="!currentError" description="暂无通道日志" />
            <el-alert
              v-else
              type="error"
              :closable="false"
              show-icon
              title="最近错误"
              :description="currentError"
            />
          </el-tab-pane>
        </el-tabs>
      </div>
    </template>

    <ChannelEditorDrawer
      v-model="editorVisible"
      :channel="channel"
      @saved="handleEditorSaved"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft, Connection, Edit, Refresh } from '@element-plus/icons-vue'
import channelApi from '../../services/api/channel'
import runtimeApi from '../../services/api/runtime'
import type { ChannelInstance, ChannelStatus } from '../../services/api/types'
import ChannelEditorDrawer from './components/ChannelEditorDrawer.vue'
import {
  assertSuccess,
  channelAddress,
  channelId,
  channelStatusMeta,
  formatDateTime,
  formatJson,
  getErrorMessage,
  isCancelError,
  isChannelRunning,
  protocolLabel
} from '../runtime/status'

type ChannelAction = 'start' | 'stop' | 'restart' | 'test'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const error = ref('')
const runtimeWarning = ref('')
const channel = ref<ChannelInstance | null>(null)
const runtime = ref<ChannelStatus>()
const activeTab = ref('connection')
const acting = ref<ChannelAction | ''>('')
const editorVisible = ref(false)

const instanceId = computed(() => Number(route.params.id))
const statusMeta = computed(() => channelStatusMeta(channel.value || undefined, runtime.value))
const lastHeartbeat = computed(
  () => runtime.value?.last_connected_at || channel.value?.last_heartbeat
)
const currentError = computed(() => runtime.value?.last_error || channel.value?.error_msg || '')
const prettyConfig = computed(() => formatJson(channel.value?.config))

async function loadData(): Promise<void> {
  if (!Number.isFinite(instanceId.value) || instanceId.value <= 0) {
    error.value = '通道实例 ID 无效'
    return
  }
  loading.value = true
  error.value = ''
  runtimeWarning.value = ''
  try {
    const [channelResult, runtimeResult] = await Promise.allSettled([
      channelApi.getById(instanceId.value),
      runtimeApi.getChannelStatus(instanceId.value)
    ])

    if (channelResult.status === 'rejected') {
      throw channelResult.reason
    }
    channel.value = assertSuccess(channelResult.value)

    if (runtimeResult.status === 'fulfilled' && runtimeResult.value.code === 0) {
      runtime.value = assertSuccess(runtimeResult.value)
    } else {
      runtime.value = undefined
      runtimeWarning.value = '运行状态暂不可用，当前仅显示通道配置状态。'
    }
  } catch (loadError) {
    channel.value = null
    error.value = getErrorMessage(loadError)
  } finally {
    loading.value = false
  }
}

async function runAction(action: Exclude<ChannelAction, 'stop'>): Promise<void> {
  if (!instanceId.value) {
    ElMessage.warning('通道实例 ID 无效')
    return
  }
  acting.value = action
  try {
    const response =
      action === 'start'
        ? await channelApi.start(instanceId.value)
        : action === 'restart'
          ? await channelApi.restart(instanceId.value)
          : await runtimeApi.testChannel(instanceId.value)
    assertSuccess(response)
    ElMessage.success(action === 'test' ? '连接测试已完成' : '通道操作已提交')
    await loadData()
  } catch (actionError) {
    ElMessage.error(getErrorMessage(actionError))
  } finally {
    acting.value = ''
  }
}

async function stopChannel(): Promise<void> {
  try {
    await ElMessageBox.confirm(
      '停止通道后将中断采集和指令下发，是否继续？',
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

  acting.value = 'stop'
  try {
    assertSuccess(await channelApi.stop(instanceId.value))
    ElMessage.success('通道已停止')
    await loadData()
  } catch (actionError) {
    ElMessage.error(getErrorMessage(actionError))
  } finally {
    acting.value = ''
  }
}

function goBack(): void {
  router.push('/layout/channel')
}

async function handleEditorSaved(saved: ChannelInstance): Promise<void> {
  const wasRunning = isChannelRunning(runtime.value)
  channel.value = saved
  if (wasRunning) {
    try {
      assertSuccess(await channelApi.restart(instanceId.value))
      ElMessage.success('通道配置已保存并重新加载')
    } catch (error) {
      ElMessage.warning(`配置已保存，但运行通道重新加载失败：${getErrorMessage(error)}`)
    }
  }
  await loadData()
}

onMounted(loadData)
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
.action-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.meta-line {
  color: #64748b;
  font-size: 12px;
}

.action-row {
  justify-content: flex-end;
}

.page-alert {
  margin-bottom: 16px;
}

.content-shell {
  padding: 16px 20px 20px;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  background: #fff;
}

.section-title {
  margin: 20px 0 8px;
  font-size: 14px;
  font-weight: 500;
}

.config-block {
  min-height: 120px;
  max-height: 420px;
  margin: 0;
  padding: 16px;
  overflow: auto;
  border-radius: 4px;
  background: #0f172a;
  color: #e2e8f0;
  font: 12px/1.7 Consolas, Monaco, monospace;
}

.error-text {
  color: #dc2626;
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
