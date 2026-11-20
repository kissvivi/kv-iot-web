<template>
  <div class="mobile-device-page">
    <header class="mobile-topbar">
      <div class="brand-line">
        <span class="brand-mark" />
        <strong>KV-IOT</strong>
        <span v-if="previewMode" class="preview-chip">预览</span>
      </div>
      <button
        class="refresh-button"
        type="button"
        :disabled="loading"
        aria-label="刷新设备数据"
        @click="loadSnapshot()"
      >
        <el-icon :class="{ 'is-loading': loading }"><Refresh /></el-icon>
      </button>
    </header>

    <main class="mobile-content">
      <div v-if="loading && !snapshot" class="skeleton-stack" aria-label="加载中">
        <div class="skeleton skeleton-title" />
        <div class="skeleton skeleton-meta" />
        <div class="property-skeleton-grid">
          <div v-for="index in 4" :key="index" class="skeleton skeleton-card" />
        </div>
      </div>

      <section v-else-if="error && !snapshot" class="state-panel">
        <div class="state-icon">
          <el-icon><Warning /></el-icon>
        </div>
        <h1>{{ errorTitle }}</h1>
        <p>{{ error }}</p>
        <button class="retry-button" type="button" @click="loadSnapshot()">
          <el-icon><Refresh /></el-icon>
          重新加载
        </button>
      </section>

      <template v-else-if="snapshot">
        <section class="device-summary">
          <div class="summary-status">
            <span class="status-dot" :class="{ online }" />
            <span>{{ online ? '设备在线' : '设备离线' }}</span>
            <span class="summary-separator" />
            <span>{{ snapshot.product_name || snapshot.product_key }}</span>
          </div>
          <h1>{{ snapshot.name || '未命名设备' }}</h1>
          <p class="device-number">{{ snapshot.device_no }}</p>
          <p v-if="snapshot.description" class="device-description">
            {{ snapshot.description }}
          </p>
          <div class="summary-grid">
            <div>
              <strong>{{ snapshot.properties.length }}</strong>
              <span>设备属性</span>
            </div>
            <div>
              <strong>{{ availableActions.length }}</strong>
              <span>可用动作</span>
            </div>
            <div>
              <strong>{{ lastReportLabel }}</strong>
              <span>最近上报</span>
            </div>
          </div>
        </section>

        <div v-if="error" class="inline-alert">
          <el-icon><Warning /></el-icon>
          <span>{{ error }}</span>
        </div>

        <section class="page-section">
          <header class="section-header">
            <div>
              <h2>设备属性</h2>
              <p>最新采样与运行值</p>
            </div>
            <span class="sync-time">{{ lastSyncedAt }}</span>
          </header>

          <div v-if="snapshot.properties.length" class="property-grid">
            <article
              v-for="property in snapshot.properties"
              :key="property.identifier"
              class="property-card"
              :class="{ unavailable: !property.has_value }"
            >
              <div class="property-heading">
                <span class="property-icon">
                  <el-icon>
                    <component :is="propertyIcon(property.data_type)" />
                  </el-icon>
                </span>
                <span class="property-name">{{ property.name || property.identifier }}</span>
                <span
                  v-if="property.has_value"
                  class="quality-dot"
                  :class="property.quality || 'good'"
                  :title="qualityMeta(property.quality).label"
                />
              </div>
              <div class="property-value-line">
                <strong>{{ propertyValue(property) }}</strong>
                <span v-if="property.has_value && property.unit">{{ property.unit }}</span>
              </div>
              <div class="property-footer">
                <span>{{ propertyColumnLabel(property) }}</span>
                <span>{{ propertyTime(property) }}</span>
              </div>
            </article>
          </div>
          <div v-else class="empty-section">
            <el-icon><Grid /></el-icon>
            <span>该产品尚未定义属性</span>
          </div>
        </section>

        <section class="page-section action-section">
          <header class="section-header">
            <div>
              <h2>设备控制</h2>
              <p>执行产品物模型中的动作</p>
            </div>
            <span class="action-count">{{ snapshot.actions.length }}</span>
          </header>

          <div v-if="snapshot.actions.length" class="action-list">
            <button
              v-for="action in snapshot.actions"
              :key="action.identifier"
              class="action-row"
              type="button"
              :disabled="!action.available"
              @click="openAction(action)"
            >
              <span class="action-icon">
                <el-icon><Promotion /></el-icon>
              </span>
              <span class="action-copy">
                <strong>{{ action.name || action.identifier }}</strong>
                <span>{{ action.identifier }}</span>
              </span>
              <span v-if="action.available" class="action-arrow">
                <el-icon><ArrowRight /></el-icon>
              </span>
              <span v-else class="unbound-label">未绑定</span>
            </button>
          </div>
          <div v-else class="empty-section">
            <el-icon><SetUp /></el-icon>
            <span>该产品尚未定义动作</span>
          </div>
        </section>

        <footer class="mobile-footer">
          <span>设备访问凭据仅用于当前设备</span>
          <span>{{ lastSyncedAt }}</span>
        </footer>
      </template>
    </main>

    <MobileActionSheet
      v-model="actionSheetVisible"
      :action="selectedAction"
      :device-id="deviceId"
      :token="token"
      :online="online"
      @completed="handleCommandCompleted"
    />
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref
} from 'vue'
import { useRoute } from 'vue-router'
import type { Component } from 'vue'
import {
  ArrowRight,
  EditPen,
  Grid,
  Odometer,
  Promotion,
  Refresh,
  SetUp,
  SwitchButton,
  Warning
} from '@element-plus/icons-vue'
import MobileActionSheet from './components/MobileActionSheet.vue'
import deviceShareApi from '../../services/api/deviceShare'
import { ApiError } from '../../services/http'
import type {
  CommandResult,
  PublicDeviceAction,
  PublicDeviceProperty,
  PublicDeviceSnapshot
} from '../../services/api/types'
import {
  assertSuccess,
  formatDateTime,
  formatValue,
  getErrorMessage,
  qualityMeta
} from '../runtime/status'

const route = useRoute()
const loading = ref(false)
const error = ref('')
const errorTitle = ref('无法访问设备')
const snapshot = ref<PublicDeviceSnapshot | null>(null)
const lastSyncedAt = ref('')
const actionSheetVisible = ref(false)
const selectedAction = ref<PublicDeviceAction | null>(null)
let refreshTimer: ReturnType<typeof setInterval> | undefined

const deviceId = computed(() => Number(route.params.id))
const token = computed(() => String(route.query.token || ''))
const previewMode = computed(() => route.query.preview === '1')
const online = computed(() => snapshot.value?.status === 1)
const availableActions = computed(
  () => snapshot.value?.actions.filter((action) => action.available) || []
)
const lastReportLabel = computed(() => {
  const value = snapshot.value?.last_seen_at
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000))
  if (minutes < 1) return '刚刚'
  if (minutes < 60) return `${minutes} 分钟前`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} 小时前`
  return `${Math.floor(minutes / 1440)} 天前`
})

async function loadSnapshot(background = false): Promise<void> {
  if (!Number.isFinite(deviceId.value) || deviceId.value <= 0) {
    errorTitle.value = '设备地址无效'
    error.value = '请返回设备页面重新生成访问二维码。'
    return
  }
  if (!token.value) {
    errorTitle.value = '缺少访问凭据'
    error.value = '请在设备页面重新生成手机访问二维码。'
    return
  }
  if (!background) loading.value = true
  error.value = ''
  try {
    snapshot.value = assertSuccess(
      await deviceShareApi.getSnapshot(deviceId.value, token.value)
    )
    lastSyncedAt.value = new Date().toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false
    })
  } catch (loadError) {
    const status = loadError instanceof ApiError ? loadError.status : undefined
    if (status === 401 || status === 403) {
      errorTitle.value = '访问链接已失效'
      error.value = '请在设备页面重新生成手机访问二维码。'
    } else if (status === 404) {
      errorTitle.value = '设备不存在'
      error.value = '该设备可能已被删除或移出当前平台。'
    } else {
      errorTitle.value = '设备数据加载失败'
      error.value = getErrorMessage(loadError)
    }
  } finally {
    if (!background) loading.value = false
  }
}

function propertyValue(property: PublicDeviceProperty): string {
  if (!property.has_value) return '--'
  if (typeof property.value === 'boolean') {
    return property.value ? '开启' : '关闭'
  }
  if (
    typeof property.value === 'number' &&
    property.precision &&
    property.precision > 0
  ) {
    return property.value.toFixed(property.precision)
  }
  const text = formatValue(property.value)
  return text.length > 28 ? `${text.slice(0, 28)}...` : text
}

function propertyTime(property: PublicDeviceProperty): string {
  if (!property.timestamp) return '暂无采样'
  return formatDateTime(property.timestamp).replace(/^\d{4}\//, '')
}

function propertyColumnLabel(property: PublicDeviceProperty): string {
  if (property.read_write === 'r') return '只读'
  if (property.read_write === 'w') return '只写'
  if (property.read_write === 'rw') return '读写'
  return property.data_type || '属性'
}

function propertyIcon(dataType: string): Component {
  const type = (dataType || '').toLowerCase()
  if (type.includes('bool')) return SwitchButton
  if (
    type.includes('int') ||
    type.includes('float') ||
    type.includes('double') ||
    type.includes('number')
  ) {
    return Odometer
  }
  if (type.includes('object') || type.includes('array')) return Grid
  return EditPen
}

function openAction(action: PublicDeviceAction): void {
  if (!action.available) return
  selectedAction.value = action
  actionSheetVisible.value = true
}

async function handleCommandCompleted(_result: CommandResult): Promise<void> {
  await loadSnapshot(true)
}

function configureRefresh(): void {
  if (refreshTimer) clearInterval(refreshTimer)
  refreshTimer = setInterval(() => {
    if (document.visibilityState === 'visible') {
      void loadSnapshot(true)
    }
  }, 10000)
}

onMounted(async () => {
  await loadSnapshot()
  configureRefresh()
})

onBeforeUnmount(() => {
  if (refreshTimer) clearInterval(refreshTimer)
})
</script>

<style scoped>
.mobile-device-page {
  width: 100%;
  height: 100dvh;
  overflow-y: auto;
  color: #172033;
  background: #f2f5f7;
  overscroll-behavior-y: contain;
}

.mobile-topbar {
  position: sticky;
  z-index: 10;
  top: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 54px;
  padding: max(10px, env(safe-area-inset-top)) 18px 10px;
  border-bottom: 1px solid rgba(219, 226, 234, 0.85);
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(12px);
}

.brand-line {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}

.brand-mark {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #15965b;
  box-shadow: 0 0 0 4px #e5f7ee;
}

.preview-chip {
  padding: 2px 7px;
  border: 1px solid #cbd5e1;
  border-radius: 999px;
  color: #64748b;
  font-size: 10px;
}

.refresh-button {
  display: grid;
  width: 36px;
  height: 36px;
  padding: 0;
  place-items: center;
  border: 1px solid #dbe2ea;
  border-radius: 50%;
  color: #475569;
  background: #fff;
  cursor: pointer;
}

.refresh-button:disabled {
  opacity: 0.55;
}

.mobile-content {
  width: min(100%, 680px);
  min-height: calc(100dvh - 54px);
  margin: 0 auto;
  padding-bottom: calc(28px + env(safe-area-inset-bottom));
}

.device-summary {
  padding: 28px 20px 0;
}

.summary-status {
  display: flex;
  align-items: center;
  gap: 7px;
  color: #64748b;
  font-size: 12px;
}

.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #94a3b8;
}

.status-dot.online {
  background: #15965b;
  box-shadow: 0 0 0 4px #e2f6ec;
}

.summary-separator {
  width: 1px;
  height: 12px;
  background: #cbd5e1;
}

.device-summary h1 {
  margin: 12px 0 5px;
  font-size: 28px;
  line-height: 1.25;
  font-weight: 680;
  overflow-wrap: anywhere;
}

.device-number {
  margin: 0;
  color: #64748b;
  font: 12px/1.5 "JetBrains Mono", Consolas, Monaco, monospace;
}

.device-description {
  margin: 14px 0 0;
  color: #475569;
  font-size: 13px;
  line-height: 1.7;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin-top: 24px;
  border-top: 1px solid #dbe2ea;
  border-bottom: 1px solid #dbe2ea;
}

.summary-grid > div {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 16px 0;
}

.summary-grid > div + div {
  padding-left: 16px;
  border-left: 1px solid #dbe2ea;
}

.summary-grid strong {
  overflow: hidden;
  font-size: 18px;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.summary-grid span {
  color: #64748b;
  font-size: 11px;
}

.inline-alert {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 16px 20px 0;
  padding: 10px 12px;
  border: 1px solid #f1cf9e;
  border-radius: 8px;
  color: #8a4b00;
  background: #fff9ef;
  font-size: 12px;
  line-height: 1.5;
}

.page-section {
  padding: 28px 20px 0;
}

.section-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 13px;
}

.section-header h2 {
  margin: 0;
  font-size: 17px;
  line-height: 1.35;
  font-weight: 650;
}

.section-header p {
  margin: 3px 0 0;
  color: #64748b;
  font-size: 11px;
}

.sync-time {
  color: #94a3b8;
  font: 10px/1.4 Consolas, Monaco, monospace;
}

.property-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 9px;
}

.property-card {
  min-width: 0;
  min-height: 132px;
  padding: 12px;
  border: 1px solid #dfe5ec;
  border-radius: 8px;
  background: #fff;
}

.property-card.unavailable {
  background: #f8fafb;
}

.property-heading {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.property-icon {
  display: grid;
  flex: none;
  width: 25px;
  height: 25px;
  place-items: center;
  border-radius: 6px;
  color: #256b4b;
  background: #ebf7f1;
  font-size: 14px;
}

.property-name {
  min-width: 0;
  overflow: hidden;
  color: #475569;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.quality-dot {
  flex: none;
  width: 6px;
  height: 6px;
  margin-left: auto;
  border-radius: 50%;
  background: #15965b;
}

.quality-dot.stale {
  background: #d97706;
}

.quality-dot.bad,
.quality-dot.timeout,
.quality-dot.protocol_error {
  background: #dc2626;
}

.property-value-line {
  display: flex;
  align-items: baseline;
  gap: 5px;
  min-height: 39px;
  margin-top: 12px;
}

.property-value-line strong {
  min-width: 0;
  overflow: hidden;
  font-size: 23px;
  line-height: 1.35;
  font-weight: 620;
  overflow-wrap: anywhere;
  word-break: break-word;
}

.property-value-line span {
  flex: none;
  color: #64748b;
  font-size: 11px;
}

.property-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 8px;
  color: #94a3b8;
  font-size: 9px;
}

.property-footer span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.action-section {
  padding-top: 30px;
}

.action-count {
  display: grid;
  min-width: 24px;
  height: 24px;
  padding: 0 7px;
  place-items: center;
  border-radius: 999px;
  color: #315d4b;
  background: #e8f3ed;
  font-size: 11px;
}

.action-list {
  overflow: hidden;
  border: 1px solid #dfe5ec;
  border-radius: 8px;
  background: #fff;
}

.action-row {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 68px;
  padding: 12px 14px;
  border: 0;
  color: #172033;
  background: #fff;
  text-align: left;
  cursor: pointer;
}

.action-row + .action-row {
  border-top: 1px solid #edf1f5;
}

.action-row:active:not(:disabled) {
  background: #f6f9f7;
}

.action-row:disabled {
  color: #94a3b8;
  background: #f8fafb;
  cursor: not-allowed;
}

.action-icon {
  display: grid;
  flex: none;
  width: 34px;
  height: 34px;
  margin-right: 11px;
  place-items: center;
  border-radius: 8px;
  color: #166534;
  background: #eaf6ef;
  font-size: 16px;
}

.action-row:disabled .action-icon {
  color: #94a3b8;
  background: #eef2f6;
}

.action-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.action-copy strong {
  overflow: hidden;
  font-size: 13px;
  font-weight: 580;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.action-copy span {
  color: #94a3b8;
  font: 10px/1.4 Consolas, Monaco, monospace;
}

.action-arrow {
  color: #94a3b8;
  font-size: 15px;
}

.unbound-label {
  color: #94a3b8;
  font-size: 10px;
}

.empty-section,
.state-panel {
  display: flex;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  min-height: 160px;
  color: #94a3b8;
  font-size: 12px;
}

.empty-section {
  border: 1px dashed #cfd8e3;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.55);
}

.empty-section .el-icon {
  font-size: 22px;
}

.mobile-footer {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 34px 20px 8px;
  color: #94a3b8;
  font-size: 9px;
}

.state-panel {
  min-height: calc(100dvh - 54px);
  padding: 24px;
  text-align: center;
}

.state-icon {
  display: grid;
  width: 48px;
  height: 48px;
  place-items: center;
  border-radius: 50%;
  color: #b45309;
  background: #fff2df;
  font-size: 22px;
}

.state-panel h1 {
  margin: 8px 0 0;
  color: #172033;
  font-size: 19px;
}

.state-panel p {
  max-width: 320px;
  margin: 0;
  color: #64748b;
  font-size: 13px;
  line-height: 1.6;
}

.retry-button {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 40px;
  padding: 0 16px;
  margin-top: 8px;
  border: 1px solid #166534;
  border-radius: 8px;
  color: #fff;
  background: #166534;
  cursor: pointer;
}

.skeleton-stack {
  padding: 32px 20px;
}

.skeleton {
  border-radius: 7px;
  background: linear-gradient(90deg, #e9eef3 25%, #f5f7f9 37%, #e9eef3 63%);
  background-size: 400% 100%;
  animation: shimmer 1.3s ease infinite;
}

.skeleton-title {
  width: 68%;
  height: 30px;
}

.skeleton-meta {
  width: 42%;
  height: 13px;
  margin-top: 10px;
}

.property-skeleton-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 9px;
  margin-top: 90px;
}

.skeleton-card {
  height: 132px;
}

.is-loading {
  animation: spin 0.8s linear infinite;
}

@keyframes shimmer {
  0% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0 50%;
  }
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

@media (min-width: 681px) {
  .mobile-device-page {
    border-right: 1px solid #e1e7ee;
    border-left: 1px solid #e1e7ee;
  }
}

@media (max-width: 370px) {
  .property-grid {
    grid-template-columns: 1fr;
  }

  .summary-grid > div + div {
    padding-left: 10px;
  }
}
</style>
