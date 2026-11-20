<template>
  <el-drawer
    :model-value="modelValue"
    title="移动端访问"
    size="min(1040px, 96vw)"
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="loading" class="access-loading">
      <el-skeleton :rows="7" animated />
    </div>

    <el-result
      v-else-if="error"
      icon="error"
      title="访问码生成失败"
      :sub-title="error"
    >
      <template #extra>
        <el-button type="primary" :icon="Refresh" @click="generateGrant">
          重新生成
        </el-button>
      </template>
    </el-result>

    <div v-else-if="grant && mobileUrl" class="access-layout">
      <section class="qr-panel">
        <div class="panel-heading">
          <div>
            <span class="panel-kicker">手机扫码</span>
            <h3>{{ deviceName || '设备控制页' }}</h3>
          </div>
          <el-button
            text
            :icon="Refresh"
            :loading="loading"
            aria-label="刷新访问码"
            @click="generateGrant"
          />
        </div>

        <div class="qr-frame">
          <QrcodeVue
            :value="mobileUrl"
            :size="232"
            level="M"
            render-as="canvas"
            foreground="#172033"
            background="#ffffff"
          />
        </div>

        <p class="qr-caption">使用手机相机或扫码工具打开</p>
        <div class="expiry-line">
          <el-icon><Clock /></el-icon>
          <span>有效期至 {{ formatDateTime(grant.expires_at) }}</span>
        </div>

        <div v-if="localhostWarning" class="localhost-warning">
          <el-icon><Warning /></el-icon>
          <span>
            当前访问地址无法被手机直接访问，请使用局域网 IP，或配置
            <code>VITE_MOBILE_PUBLIC_BASE_URL</code>。
          </span>
        </div>

        <div class="link-row">
          <span>{{ mobileUrl }}</span>
        </div>

        <div class="qr-actions">
          <el-button :icon="CopyDocument" @click="copyLink">复制链接</el-button>
          <el-button type="primary" :icon="TopRight" @click="openLink">
            新窗口打开
          </el-button>
        </div>
      </section>

      <section class="preview-panel">
        <div class="panel-heading preview-heading">
          <div>
            <span class="panel-kicker">页面预览</span>
            <h3>移动端操作界面</h3>
          </div>
          <el-button
            text
            :icon="Refresh"
            aria-label="刷新预览"
            @click="reloadPreview"
          />
        </div>
        <div class="phone-frame">
          <div class="phone-speaker" />
          <iframe
            ref="previewFrame"
            :key="previewKey"
            :src="mobileUrl"
            title="设备移动端页面预览"
            sandbox="allow-forms allow-scripts allow-same-origin"
          />
        </div>
      </section>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  Clock,
  CopyDocument,
  Refresh,
  TopRight,
  Warning
} from '@element-plus/icons-vue'
import QrcodeVue from 'qrcode.vue'
import deviceShareApi from '../../../services/api/deviceShare'
import type { DeviceShareGrant } from '../../../services/api/types'
import {
  assertSuccess,
  formatDateTime,
  getErrorMessage
} from '../../runtime/status'

const props = defineProps<{
  modelValue: boolean
  deviceId: number
  deviceName?: string
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: boolean): void
}>()

const loading = ref(false)
const error = ref('')
const grant = ref<DeviceShareGrant | null>(null)
const previewKey = ref(0)
const previewFrame = ref<HTMLIFrameElement>()

const publicBaseURL = String(import.meta.env.VITE_MOBILE_PUBLIC_BASE_URL || '').trim()
const mobileUrl = computed(() => {
  if (!grant.value?.token) return ''
  return `${appBaseURL()}#/mobile/device/${props.deviceId}?token=${encodeURIComponent(grant.value.token)}&preview=1`
})
const localhostWarning = computed(() => {
  if (publicBaseURL) return false
  return ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
})

watch(
  () => [props.modelValue, props.deviceId] as const,
  async ([visible, deviceId], previous) => {
    if (!visible || !deviceId) return
    const expiresAt = grant.value
      ? new Date(grant.value.expires_at).getTime()
      : 0
    if (
      grant.value &&
      previous?.[1] === deviceId &&
      Number.isFinite(expiresAt) &&
      expiresAt > Date.now() + 60_000
    ) {
      await nextTick()
      return
    }
    await generateGrant()
  },
  { immediate: true }
)

async function generateGrant(): Promise<void> {
  if (!props.deviceId) return
  loading.value = true
  error.value = ''
  try {
    grant.value = assertSuccess(await deviceShareApi.create(props.deviceId, 24))
    previewKey.value += 1
  } catch (generateError) {
    grant.value = null
    error.value = getErrorMessage(generateError)
  } finally {
    loading.value = false
  }
}

function appBaseURL(): string {
  if (publicBaseURL) {
    const base = publicBaseURL.replace(/#.*$/, '').replace(/\/+$/, '')
    return `${base}/`
  }
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  const pathname = url.pathname.endsWith('/')
    ? url.pathname
    : url.pathname.replace(/\/[^/]*\.[^/]*$/, '/')
  return `${url.origin}${pathname.endsWith('/') ? pathname : `${pathname}/`}`
}

async function copyLink(): Promise<void> {
  if (!mobileUrl.value) return
  try {
    await navigator.clipboard.writeText(mobileUrl.value)
    ElMessage.success('访问链接已复制')
  } catch {
    ElMessage.error('复制失败，请手动选择链接')
  }
}

function openLink(): void {
  if (!mobileUrl.value) return
  window.open(mobileUrl.value, '_blank', 'noopener,noreferrer')
}

function reloadPreview(): void {
  previewKey.value += 1
}
</script>

<style scoped>
.access-loading {
  padding: 8px 4px;
}

.access-layout {
  display: grid;
  grid-template-columns: minmax(320px, 0.82fr) minmax(390px, 1.18fr);
  gap: 28px;
  min-height: 640px;
}

.qr-panel,
.preview-panel {
  min-width: 0;
}

.panel-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.panel-kicker {
  color: #64748b;
  font-size: 11px;
}

.panel-heading h3 {
  margin: 4px 0 0;
  overflow: hidden;
  color: #172033;
  font-size: 17px;
  line-height: 1.35;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.qr-frame {
  display: grid;
  width: min(100%, 280px);
  aspect-ratio: 1;
  margin: 0 auto;
  place-items: center;
  border: 1px solid #dfe5ec;
  border-radius: 8px;
  background: #fff;
}

.qr-caption {
  margin: 12px 0 0;
  color: #64748b;
  font-size: 12px;
  text-align: center;
}

.expiry-line {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  margin-top: 7px;
  color: #94a3b8;
  font-size: 10px;
}

.localhost-warning {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 11px;
  margin-top: 18px;
  border: 1px solid #f0ce9d;
  border-radius: 8px;
  color: #8a4b00;
  background: #fff9ef;
  font-size: 11px;
  line-height: 1.55;
}

.localhost-warning code {
  font-size: 10px;
}

.link-row {
  padding: 10px 11px;
  margin-top: 16px;
  overflow: hidden;
  border: 1px solid #e2e8f0;
  border-radius: 7px;
  color: #64748b;
  background: #f8fafc;
  font: 10px/1.5 Consolas, Monaco, monospace;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.qr-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-top: 12px;
}

.preview-heading {
  padding: 0 8px;
}

.phone-frame {
  position: relative;
  width: min(100%, 410px);
  height: 720px;
  padding: 12px;
  margin: 0 auto;
  border: 1px solid #cbd5e1;
  border-radius: 26px;
  background: #172033;
  box-shadow: 0 18px 48px rgba(15, 23, 42, 0.16);
}

.phone-speaker {
  position: absolute;
  z-index: 2;
  top: 6px;
  left: 50%;
  width: 54px;
  height: 4px;
  border-radius: 999px;
  background: #475569;
  transform: translateX(-50%);
}

.phone-frame iframe {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  border-radius: 16px;
  background: #f2f5f7;
}

@media (max-width: 900px) {
  .access-layout {
    grid-template-columns: 1fr;
  }

  .phone-frame {
    height: min(720px, 72dvh);
  }
}
</style>
