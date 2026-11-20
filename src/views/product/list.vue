<template>
  <ProductDetail
    v-if="detailProductId"
    :product-id="detailProductId"
    :initial-product="detailSeed"
    @back="closeDetail"
    @changed="handleDetailChanged"
  />

  <div v-else class="product-page">
    <PageHeader
      title="产品中心"
      :description="`共 ${filteredProducts.length} 个产品`"
    >
      <template #actions>
        <el-button type="primary" :icon="Plus" @click="openCreate">
          新建产品
        </el-button>
      </template>
    </PageHeader>

    <el-alert
      v-if="loadError"
      :title="loadError"
      type="error"
      :closable="false"
      show-icon
      class="page-alert"
    >
      <template #default>
        <el-button link type="primary" @click="loadProducts">重新加载</el-button>
      </template>
    </el-alert>

    <section class="filter-panel">
      <el-input
        v-model="filters.keyword"
        clearable
        placeholder="产品名称或标识"
        @keyup.enter="applyFilter"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
      <el-select v-model="filters.status" placeholder="全部状态">
        <el-option label="全部状态" value="all" />
        <el-option label="启用" value="enabled" />
        <el-option label="停用" value="disabled" />
      </el-select>
      <div class="filter-actions">
        <el-button type="primary" @click="applyFilter">查询</el-button>
        <el-button @click="resetFilter">重置</el-button>
      </div>
    </section>

    <section class="table-panel">
      <el-table
        v-loading="loading"
        :data="pagedProducts"
        row-key="product_key"
        class="product-table"
      >
        <el-table-column min-width="220" label="产品">
          <template #default="{ row }">
            <button type="button" class="product-link" @click="viewProduct(row)">
              {{ row.name || '未命名产品' }}
            </button>
            <code class="product-key">{{ row.product_key || '-' }}</code>
          </template>
        </el-table-column>

        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="statusTagType(row.status)" size="small">
              {{ statusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column label="协议版本" width="105" align="center">
          <template #default="{ row }">
            {{ optionalCount(row.protocol_profile_count) }}
          </template>
        </el-table-column>

        <el-table-column label="点位" width="125" align="center">
          <template #default="{ row }">
            {{ pointSummary(row) }}
          </template>
        </el-table-column>

        <el-table-column
          label="设备数"
          width="90"
          align="center"
          class-name="hide-sm"
          label-class-name="hide-sm"
        >
          <template #default="{ row }">
            {{ optionalCount(row.device_count) }}
          </template>
        </el-table-column>

        <el-table-column
          label="默认通道"
          min-width="130"
          class-name="hide-sm"
          label-class-name="hide-sm"
        >
          <template #default="{ row }">{{ row.channel_id || '—' }}</template>
        </el-table-column>

        <el-table-column
          label="更新时间"
          width="170"
          class-name="hide-sm"
          label-class-name="hide-sm"
        >
          <template #default="{ row }">
            {{ formatDateTime(row.UpdatedAt) }}
          </template>
        </el-table-column>

        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <el-tooltip content="查看详情" placement="top">
              <el-button
                link
                type="primary"
                :icon="View"
                aria-label="查看产品详情"
                @click="viewProduct(row)"
              />
            </el-tooltip>
            <el-tooltip content="编辑" placement="top">
              <el-button
                link
                type="primary"
                :icon="Edit"
                aria-label="编辑产品"
                @click="openEdit(row)"
              />
            </el-tooltip>
            <el-tooltip content="删除" placement="top">
              <el-button
                link
                type="danger"
                :icon="Delete"
                aria-label="删除产品"
                @click="removeProduct(row)"
              />
            </el-tooltip>
          </template>
        </el-table-column>

        <template #empty>
          <el-empty
            :description="loadError ? '产品数据加载失败' : '暂无产品'"
            :image-size="80"
          >
            <el-button v-if="!loadError" type="primary" @click="openCreate">
              新建产品
            </el-button>
          </el-empty>
        </template>
      </el-table>

      <div class="pagination">
        <el-pagination
          v-model:current-page="pagination.currentPage"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[10, 20, 50]"
          :total="filteredProducts.length"
          layout="total, sizes, prev, pager, next"
          @size-change="handleSizeChange"
        />
      </div>
    </section>

    <ProductEditorDrawer
      v-model="editorVisible"
      :product="editingProduct"
      @saved="handleSaved"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Delete, Edit, Plus, Search, View } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import PageHeader from '../../components/PageHeader.vue'
import productApi from '../../services/api/product'
import ProductDetail from './detail.vue'
import ProductEditorDrawer from './components/ProductEditorDrawer.vue'
import {
  formatDateTime,
  getErrorMessage,
  getProductId,
  isApiSuccess,
  normalizeProduct,
  statusLabel,
  statusTagType
} from './types'
import type { ProductRecord } from './types'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const loadError = ref('')
const editorVisible = ref(false)
const editingProduct = ref<ProductRecord | null>(null)
const products = ref<ProductRecord[]>([])

const filters = reactive({
  keyword: '',
  status: 'all'
})

const appliedFilters = reactive({
  keyword: '',
  status: 'all'
})

const pagination = reactive({
  currentPage: 1,
  pageSize: 10
})

const detailProductId = computed(() => {
  const value = Number(route.query.id)
  return Number.isInteger(value) && value > 0 ? value : 0
})

const detailSeed = computed(() => {
  return products.value.find((product) => getProductId(product) === detailProductId.value)
})

const filteredProducts = computed(() => {
  const keyword = appliedFilters.keyword.trim().toLowerCase()
  return products.value.filter((product) => {
    const keywordMatched =
      !keyword ||
      product.name.toLowerCase().includes(keyword) ||
      product.product_key.toLowerCase().includes(keyword)
    const status = product.status || 'enabled'
    const statusMatched =
      appliedFilters.status === 'all' || status === appliedFilters.status
    return keywordMatched && statusMatched
  })
})

const pagedProducts = computed(() => {
  const start = (pagination.currentPage - 1) * pagination.pageSize
  return filteredProducts.value.slice(start, start + pagination.pageSize)
})

watch(
  () => filteredProducts.value.length,
  (total) => {
    const maxPage = Math.max(1, Math.ceil(total / pagination.pageSize))
    if (pagination.currentPage > maxPage) {
      pagination.currentPage = maxPage
    }
  }
)

async function loadProducts() {
  loading.value = true
  loadError.value = ''
  try {
    const response = await productApi.getAllProduct()
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '产品列表加载失败')
    }
    products.value = Array.isArray(response.data)
      ? response.data.map(normalizeProduct)
      : []
  } catch (error) {
    loadError.value = getErrorMessage(error, '产品列表加载失败')
  } finally {
    loading.value = false
  }
}

function applyFilter() {
  appliedFilters.keyword = filters.keyword
  appliedFilters.status = filters.status
  pagination.currentPage = 1
}

function resetFilter() {
  filters.keyword = ''
  filters.status = 'all'
  applyFilter()
}

function openCreate() {
  editingProduct.value = null
  editorVisible.value = true
}

function openEdit(product: ProductRecord) {
  editingProduct.value = product
  editorVisible.value = true
}

async function handleSaved() {
  await loadProducts()
}

async function removeProduct(product: ProductRecord) {
  const productId = getProductId(product)
  if (!productId) return

  try {
    await ElMessageBox.confirm(
      `确定删除产品“${product.name || product.product_key}”吗？`,
      '删除产品',
      {
        confirmButtonText: '删除',
        cancelButtonText: '取消',
        type: 'warning'
      }
    )
  } catch {
    return
  }

  try {
    const response = await productApi.deleteProduct(productId)
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '删除产品失败')
    }
    ElMessage.success('产品已删除')
    await loadProducts()
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '删除产品失败'))
  }
}

function viewProduct(product: ProductRecord) {
  const productId = getProductId(product)
  if (!productId) return
  void router.push({
    name: 'product',
    query: { id: String(productId) }
  })
}

function closeDetail() {
  void router.push({ name: 'product' })
}

async function handleDetailChanged() {
  await loadProducts()
}

function handleSizeChange() {
  pagination.currentPage = 1
}

function optionalCount(value?: number): string {
  return typeof value === 'number' ? String(value) : '—'
}

function pointSummary(product: ProductRecord): string {
  const values = [product.property_count, product.action_count, product.event_count]
  if (values.every((value) => typeof value !== 'number')) return '—'
  return values.map((value) => (typeof value === 'number' ? value : 0)).join('/')
}

onMounted(() => {
  void loadProducts()
})
</script>

<style scoped>
.product-page {
  min-width: 0;
  color: #1f2937;
  text-align: left;
}

.page-alert {
  margin-bottom: 14px;
}

.filter-panel {
  display: grid;
  grid-template-columns: minmax(220px, 1fr) 160px auto;
  gap: 10px;
  margin-bottom: 14px;
  padding: 14px;
  border: 1px solid #e4e9f0;
  border-radius: 8px;
  background: #fbfcfe;
}

.filter-actions {
  display: flex;
  gap: 8px;
}

.table-panel {
  overflow: hidden;
  border: 1px solid #e4e9f0;
  border-radius: 8px;
  background: #fff;
}

.product-table {
  width: 100%;
}

.product-link {
  display: block;
  overflow: hidden;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: transparent;
  color: #1f2937;
  font: inherit;
  font-weight: 500;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}

.product-link:hover {
  color: #409eff;
}

.product-key {
  display: block;
  overflow: hidden;
  margin-top: 3px;
  color: #64748b;
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pagination {
  display: flex;
  justify-content: flex-end;
  padding: 14px 16px;
  border-top: 1px solid #eef1f5;
}

@media (max-width: 760px) {
  .filter-panel {
    grid-template-columns: 1fr;
  }

  .filter-actions {
    justify-content: flex-end;
  }

  .pagination {
    overflow-x: auto;
  }

  :deep(.hide-sm) {
    display: none;
  }
}
</style>
