<template>
  <div class="product-detail">
    <div class="detail-topbar">
      <el-button link :icon="ArrowLeft" @click="goBack">
        返回产品列表
      </el-button>
    </div>

    <el-skeleton v-if="productLoading && !product" :rows="4" animated />

    <el-result
      v-else-if="productError && !product"
      icon="error"
      title="产品加载失败"
      :sub-title="productError"
    >
      <template #extra>
        <el-button @click="loadProduct">重试</el-button>
        <el-button type="primary" @click="goBack">返回列表</el-button>
      </template>
    </el-result>

    <template v-else-if="product">
      <header class="detail-header">
        <div class="title-block">
          <div class="title-line">
            <h2>{{ product.name || '未命名产品' }}</h2>
            <el-tag :type="statusTagType(product.status)" effect="plain">
              {{ statusLabel(product.status) }}
            </el-tag>
          </div>
          <div class="meta-line">
            <code>{{ product.product_key || '-' }}</code>
            <button type="button" class="meta-link" @click="openDevices">
              设备 {{ product.device_count ?? '—' }}
            </button>
            <span>协议 {{ profiles.length }}</span>
            <span>点位 {{ pointTotal }}</span>
          </div>
        </div>
        <el-button :icon="Edit" @click="editorVisible = true">
          编辑基础信息
        </el-button>
      </header>

      <el-alert
        v-if="productError"
        :title="productError"
        type="error"
        :closable="false"
        show-icon
        class="page-alert"
      />

      <div class="content-surface">
        <el-tabs v-model="activeTab" class="detail-tabs" :before-leave="beforeTabLeave">
          <el-tab-pane label="基础信息" name="basic">
            <div v-loading="productLoading" class="basic-info">
              <el-descriptions :column="compact ? 1 : 2" border>
                <el-descriptions-item label="产品名称">
                  {{ product.name || '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="产品标识">
                  <code>{{ product.product_key || '-' }}</code>
                </el-descriptions-item>
                <el-descriptions-item label="默认通道 ID">
                  {{ product.channel_id || '-' }}
                </el-descriptions-item>
                <el-descriptions-item label="状态">
                  <el-tag :type="statusTagType(product.status)" size="small">
                    {{ statusLabel(product.status) }}
                  </el-tag>
                </el-descriptions-item>
                <el-descriptions-item label="设备数量">
                  <el-button link type="primary" @click="openDevices">
                    {{ product.device_count ?? '—' }}
                  </el-button>
                </el-descriptions-item>
                <el-descriptions-item label="协议版本">
                  {{ profiles.length }}
                </el-descriptions-item>
                <el-descriptions-item label="创建时间">
                  {{ formatDateTime(product.CreatedAt) }}
                </el-descriptions-item>
                <el-descriptions-item label="更新时间">
                  {{ formatDateTime(product.UpdatedAt) }}
                </el-descriptions-item>
                <el-descriptions-item label="产品描述" :span="compact ? 1 : 2">
                  {{ product.desc || '-' }}
                </el-descriptions-item>
              </el-descriptions>
            </div>
          </el-tab-pane>

          <el-tab-pane label="属性" name="properties" lazy>
            <ModelPointsTab
              kind="property"
              :product-id="productId"
              :model="model"
              :loading="modelLoading"
              :error="modelError"
              @changed="loadModel"
            />
          </el-tab-pane>

          <el-tab-pane label="动作" name="actions" lazy>
            <ModelPointsTab
              kind="action"
              :product-id="productId"
              :model="model"
              :loading="modelLoading"
              :error="modelError"
              @changed="loadModel"
            />
          </el-tab-pane>

          <el-tab-pane label="事件" name="events" lazy>
            <ModelPointsTab
              kind="event"
              :product-id="productId"
              :model="model"
              :loading="modelLoading"
              :error="modelError"
              @changed="loadModel"
            />
          </el-tab-pane>

          <el-tab-pane label="协议版本" name="profiles" lazy>
            <ProtocolProfilesTab
              :product-id="productId"
              :profiles="profiles"
              :loading="profilesLoading"
              :error="profilesError"
              :point-total="pointTotal"
              @changed="loadProfiles"
            />
          </el-tab-pane>

          <el-tab-pane label="点位绑定" name="bindings" lazy>
            <PointBindingsTab
              ref="bindingsTabRef"
              :product-id="productId"
              :model="model"
              :model-loading="modelLoading"
              :profiles="profiles"
              :profiles-loading="profilesLoading"
              :profiles-error="profilesError"
            />
          </el-tab-pane>
        </el-tabs>
      </div>
    </template>

    <ProductEditorDrawer
      v-model="editorVisible"
      :product="product"
      @saved="handleProductSaved"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ArrowLeft, Edit } from '@element-plus/icons-vue'
import productApi from '../../services/api/product'
import protocolProfileApi from '../../services/api/protocolProfile'
import type {
  ProductModel,
  ProductProtocolProfile
} from '../../services/api/types'
import ModelPointsTab from './components/ModelPointsTab.vue'
import PointBindingsTab from './components/PointBindingsTab.vue'
import ProductEditorDrawer from './components/ProductEditorDrawer.vue'
import ProtocolProfilesTab from './components/ProtocolProfilesTab.vue'
import {
  formatDateTime,
  getErrorMessage,
  isApiSuccess,
  modelPointTotal,
  normalizeProduct,
  normalizeProductModel,
  statusLabel,
  statusTagType
} from './types'
import type { ProductRecord } from './types'

const props = defineProps<{
  productId: number
  initialProduct?: ProductRecord | null
}>()

const router = useRouter()
const emit = defineEmits<{
  back: []
  changed: []
}>()

const activeTab = ref('basic')
const editorVisible = ref(false)
const product = ref<ProductRecord | null>(props.initialProduct ?? null)
const model = ref<ProductModel | null>(null)
const profiles = ref<ProductProtocolProfile[]>([])
const productLoading = ref(false)
const modelLoading = ref(false)
const profilesLoading = ref(false)
const productError = ref('')
const modelError = ref('')
const profilesError = ref('')
const compact = ref(false)
const bindingsTabRef = ref<{ confirmDiscard: () => Promise<boolean> }>()

const pointTotal = computed(() => modelPointTotal(model.value))

function syncViewport() {
  compact.value = window.innerWidth < 760
}

async function loadProduct() {
  productLoading.value = true
  productError.value = ''
  try {
    const response = await productApi.getProductById(props.productId)
    if (!isApiSuccess(response) || !response.data) {
      throw new Error(response?.msg || '产品不存在')
    }
    product.value = normalizeProduct(response.data)
  } catch (error) {
    if (!product.value) {
      productError.value = getErrorMessage(error, '产品加载失败')
    }
  } finally {
    productLoading.value = false
  }
}

async function loadModel() {
  modelLoading.value = true
  modelError.value = ''
  try {
    const response = await productApi.getProductModel(props.productId)
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '物模型加载失败')
    }
    model.value = normalizeProductModel(response.data, props.productId)
  } catch (error) {
    modelError.value = getErrorMessage(error, '物模型加载失败')
  } finally {
    modelLoading.value = false
  }
}

async function loadProfiles() {
  profilesLoading.value = true
  profilesError.value = ''
  try {
    const response = await protocolProfileApi.listByProduct(props.productId)
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '协议版本加载失败')
    }
    profiles.value = Array.isArray(response.data) ? response.data : []
  } catch (error) {
    profilesError.value = getErrorMessage(error, '协议版本加载失败')
  } finally {
    profilesLoading.value = false
  }
}

function handleProductSaved(saved: ProductRecord) {
  product.value = normalizeProduct(saved)
  emit('changed')
}

function goBack(): void {
  emit('back')
  void router.push('/layout/product')
}

function openDevices(): void {
  void router.push({
    path: '/layout/device',
    query: { productId: String(props.productId) }
  })
}

async function beforeTabLeave(activeName: string, oldName: string): Promise<boolean> {
  if (oldName === 'bindings' && activeName !== 'bindings') {
    return bindingsTabRef.value?.confirmDiscard() ?? true
  }
  return true
}

onMounted(() => {
  syncViewport()
  window.addEventListener('resize', syncViewport)
  void loadProduct()
  void loadModel()
  void loadProfiles()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncViewport)
})
</script>

<style scoped>
.product-detail {
  min-width: 0;
  color: #1f2937;
  text-align: left;
}

.detail-topbar {
  margin-bottom: 12px;
}

.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 18px;
}

.title-block {
  min-width: 0;
}

.title-line {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.title-line h2 {
  margin: 0;
  color: #172033;
  font-size: 20px;
  line-height: 1.3;
  font-weight: 600;
}

.meta-line {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  margin-top: 8px;
  color: #667085;
  font-size: 13px;
}

.meta-line code,
.basic-info code {
  color: #475467;
  font-size: 12px;
}

.meta-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--color-primary);
  font: inherit;
  cursor: pointer;
}

.page-alert {
  margin-bottom: 14px;
}

.content-surface {
  padding: 4px 18px 20px;
  border: 1px solid #e4e9f0;
  border-radius: 8px;
  background: #fff;
}

.detail-tabs :deep(.el-tabs__header) {
  margin-bottom: 18px;
}

.basic-info {
  min-height: 220px;
}

@media (max-width: 680px) {
  .detail-header {
    align-items: stretch;
    flex-direction: column;
  }

  .content-surface {
    padding: 2px 12px 16px;
  }

  .meta-line {
    gap: 8px 12px;
  }
}
</style>
