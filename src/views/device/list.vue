<template>
  <div class="view-page">
    <PageHeader
      title="设备管理"
      description="查看设备实例、所属产品与通道连接"
    >
      <template #actions>
        <el-button :icon="Refresh" :loading="loading" @click="loadData">刷新</el-button>
        <el-button type="primary" :icon="Plus" @click="openCreateDrawer">新增设备</el-button>
      </template>
    </PageHeader>

    <section class="filter-bar">
      <el-form :inline="true" @submit.prevent>
        <el-form-item label="设备">
          <el-input
            v-model="filters.keyword"
            placeholder="名称或编号"
            clearable
            :prefix-icon="Search"
          />
        </el-form-item>
        <el-form-item label="产品">
          <el-select v-model="filters.productId" placeholder="全部产品" clearable filterable>
            <el-option
              v-for="product in productOptions"
              :key="productValue(product)"
              :label="product.name"
              :value="productValue(product)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="通道">
          <el-select v-model="filters.channelId" placeholder="全部通道" clearable filterable>
            <el-option
              v-for="channel in channelOptions"
              :key="channelId(channel)"
              :label="channel.instance_name"
              :value="channelId(channel)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="在线状态">
          <el-select v-model="filters.status" placeholder="全部状态" clearable>
            <el-option label="在线" :value="1" />
            <el-option label="离线" :value="0" />
            <el-option label="未知" :value="-1" />
          </el-select>
        </el-form-item>
      </el-form>
    </section>

    <el-alert
      v-if="auxWarning"
      class="page-alert"
      type="warning"
      :closable="false"
      show-icon
      :title="auxWarning"
    />

    <el-skeleton v-if="loading && devices.length === 0" :rows="6" animated />

    <el-result
      v-else-if="error"
      icon="error"
      title="设备数据加载失败"
      :sub-title="error"
    >
      <template #extra>
        <el-button type="primary" @click="loadData">重新加载</el-button>
      </template>
    </el-result>

    <template v-else>
      <div class="table-shell" v-loading="loading">
        <el-table :data="pagedDevices">
          <el-table-column label="设备" min-width="210">
            <template #default="{ row }">
              <div class="primary-cell">
                <span class="primary-text">{{ row.name || '未命名设备' }}</span>
                <span class="secondary-text">{{ row.device_no || '-' }}</span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="产品" min-width="160">
            <template #default="{ row }">
              <el-button
                v-if="row.product_id"
                text
                type="primary"
                @click="openProduct(row.product_id)"
              >
                {{ productName(row.product_id) }}
              </el-button>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="协议版本" width="130">
            <template #default="{ row }">{{ row.profile_id || '-' }}</template>
          </el-table-column>
          <el-table-column label="通道" min-width="160">
            <template #default="{ row }">
              <el-button
                v-if="row.channel_instance_id"
                text
                type="primary"
                @click="openChannel(row.channel_instance_id)"
              >
                {{ channelName(row.channel_instance_id) }}
              </el-button>
              <span v-else>-</span>
            </template>
          </el-table-column>
          <el-table-column label="在线状态" width="110">
            <template #default="{ row }">
              <el-tag :type="deviceStatusMeta(row.status).type" effect="light">
                {{ deviceStatusMeta(row.status).label }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="最近上报" width="190">
            <template #default="{ row }">{{ formatDateTime(row.last_seen_at || row.last_time) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="150" fixed="right">
            <template #default="{ row }">
              <el-button text type="primary" @click="openDetail(row)">查看</el-button>
              <el-dropdown trigger="click">
                <el-button text aria-label="更多设备操作">
                  更多
                  <el-icon class="el-icon--right"><MoreFilled /></el-icon>
                </el-button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item @click="openEditDrawer(row)">编辑设备</el-dropdown-item>
                    <el-dropdown-item divided @click="removeDevice(row)">删除设备</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="暂无设备" />
          </template>
        </el-table>
      </div>

      <div v-if="filteredDevices.length > 0" class="pagination-row">
        <el-pagination
          v-model:current-page="pagination.page"
          v-model:page-size="pagination.pageSize"
          :page-sizes="[20, 50, 100]"
          layout="total, sizes, prev, pager, next"
          :total="filteredDevices.length"
          @size-change="pagination.page = 1"
        />
      </div>
    </template>

    <el-drawer
      v-model="drawerVisible"
      :title="editingId ? '编辑设备' : '新增设备'"
      size="min(480px, 96vw)"
      destroy-on-close
    >
      <el-form
        ref="formRef"
        :model="deviceForm"
        :rules="formRules"
        label-position="top"
        @submit.prevent
      >
        <el-form-item label="设备名称" prop="name">
          <el-input v-model="deviceForm.name" placeholder="请输入设备名称" />
        </el-form-item>
        <el-form-item label="设备编号" prop="device_no">
          <el-input v-model="deviceForm.device_no" placeholder="请输入唯一设备编号" />
        </el-form-item>
        <el-form-item label="产品">
          <el-select
            v-model="deviceForm.product_id"
            placeholder="选择产品"
            clearable
            filterable
            @change="handleProductChange"
          >
            <el-option
              v-for="product in productOptions"
              :key="productValue(product)"
              :label="product.name"
              :value="productValue(product)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="协议版本">
          <el-select
            v-model="deviceForm.profile_id"
            class="full-width"
            clearable
            filterable
            :loading="profileLoading"
            placeholder="请选择产品协议版本"
          >
            <el-option
              v-for="profile in profileOptions"
              :key="profileId(profile)"
              :label="`${profile.profile_version} · ${profile.protocol_type}`"
              :value="profileId(profile)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="通道">
          <el-select
            v-model="deviceForm.channel_instance_id"
            placeholder="选择通信通道"
            clearable
            filterable
          >
            <el-option
              v-for="channel in channelOptions"
              :key="channelId(channel)"
              :label="channel.instance_name"
              :value="channelId(channel)"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="设备描述">
          <el-input v-model="deviceForm.desc" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="drawerVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveDevice">保存</el-button>
      </template>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox, type FormInstance, type FormRules } from 'element-plus'
import { MoreFilled, Plus, Refresh, Search } from '@element-plus/icons-vue'
import PageHeader from '../../components/PageHeader.vue'
import deviceApi from '../../services/api/device'
import productApi from '../../services/api/product'
import channelApi from '../../services/api/channel'
import protocolProfileApi from '../../services/api/protocolProfile'
import type {
  ChannelInstance,
  Device,
  DeviceInput,
  Product,
  ProductProtocolProfile
} from '../../services/api/types'
import {
  assertSuccess,
  channelId,
  deviceStatusMeta,
  extractArray,
  formatDateTime,
  getErrorMessage,
  isCancelError
} from '../runtime/status'

const router = useRouter()
const route = useRoute()
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const auxWarning = ref('')
const devices = ref<Device[]>([])
const productOptions = ref<Product[]>([])
const channelOptions = ref<ChannelInstance[]>([])
const profileOptions = ref<ProductProtocolProfile[]>([])
const profileLoading = ref(false)
const queryProductId = Number(route.query.productId)
const queryStatus = Number(route.query.status)
const filters = reactive<{
  keyword: string
  productId?: number
  channelId?: number
  status?: number
}>({
  keyword: '',
  productId:
    Number.isInteger(queryProductId) && queryProductId > 0
      ? queryProductId
      : undefined,
  channelId: undefined,
  status:
    Number.isInteger(queryStatus) && [-1, 0, 1].includes(queryStatus)
      ? queryStatus
      : undefined
})
const pagination = reactive({
  page: 1,
  pageSize: 20
})
const drawerVisible = ref(false)
const editingId = ref(0)
const formRef = ref<FormInstance>()
const deviceForm = reactive<DeviceInput>({
  name: '',
  device_no: '',
  desc: '',
  product_id: undefined,
  profile_id: undefined,
  channel_instance_id: undefined
})
const formRules: FormRules = {
  name: [{ required: true, message: '请输入设备名称', trigger: 'blur' }],
  device_no: [{ required: true, message: '请输入设备编号', trigger: 'blur' }]
}

const filteredDevices = computed(() => {
  const keyword = filters.keyword.trim().toLowerCase()
  return devices.value.filter((device) => {
    const matchesKeyword =
      !keyword ||
      device.name?.toLowerCase().includes(keyword) ||
      device.device_no?.toLowerCase().includes(keyword)
    const matchesProduct =
      filters.productId === undefined || device.product_id === filters.productId
    const matchesChannel =
      filters.channelId === undefined ||
      device.channel_instance_id === filters.channelId
    const matchesStatus =
      filters.status === undefined ||
      (filters.status === -1
        ? device.status !== 0 && device.status !== 1
        : device.status === filters.status)
    return matchesKeyword && matchesProduct && matchesChannel && matchesStatus
  })
})

const pagedDevices = computed(() => {
  const start = (pagination.page - 1) * pagination.pageSize
  return filteredDevices.value.slice(start, start + pagination.pageSize)
})

watch(
  () => [filters.keyword, filters.productId, filters.channelId, filters.status],
  () => {
    pagination.page = 1
  }
)

async function loadData(): Promise<void> {
  loading.value = true
  error.value = ''
  auxWarning.value = ''
  try {
    const [deviceResult, productResult, channelResult] = await Promise.allSettled([
      deviceApi.getAllDevice(),
      productApi.getAllProduct(),
      channelApi.list()
    ])
    if (deviceResult.status === 'rejected') {
      throw deviceResult.reason
    }
    devices.value = extractArray(assertSuccess(deviceResult.value))

    if (productResult.status === 'fulfilled' && productResult.value.code === 0) {
      productOptions.value = extractArray(assertSuccess(productResult.value))
    }
    if (channelResult.status === 'fulfilled' && channelResult.value.code === 0) {
      channelOptions.value = extractArray(assertSuccess(channelResult.value))
    }
    if (
      productResult.status === 'rejected' ||
      channelResult.status === 'rejected' ||
      productResult.value?.code !== 0 ||
      channelResult.value?.code !== 0
    ) {
      auxWarning.value = '部分产品或通道选项加载失败，设备列表仍可正常查看。'
    }
  } catch (loadError) {
    devices.value = []
    error.value = getErrorMessage(loadError)
  } finally {
    loading.value = false
  }
}

function productValue(product: Product): number {
  return product.ID || product.id || 0
}

function profileId(profile: ProductProtocolProfile): number {
  return profile.ID || profile.id || 0
}

async function loadProfiles(productId?: number): Promise<void> {
  profileOptions.value = []
  if (!productId) return
  profileLoading.value = true
  try {
    profileOptions.value = extractArray(
      assertSuccess(await protocolProfileApi.listByProduct(productId))
    )
  } catch (error) {
    ElMessage.warning(`协议版本加载失败：${getErrorMessage(error)}`)
  } finally {
    profileLoading.value = false
  }
}

function handleProductChange(productId?: number): void {
  deviceForm.profile_id = undefined
  void loadProfiles(productId)
}

function productName(productId?: number): string {
  if (!productId) {
    return '-'
  }
  return productOptions.value.find((product) => productValue(product) === productId)?.name || `产品 ${productId}`
}

function channelName(channelInstanceId?: number): string {
  if (!channelInstanceId) {
    return '-'
  }
  return (
    channelOptions.value.find((channel) => channelId(channel) === channelInstanceId)?.instance_name ||
    `通道 ${channelInstanceId}`
  )
}

function resetForm(): void {
  editingId.value = 0
  Object.assign(deviceForm, {
    name: '',
    device_no: '',
    desc: '',
    product_id: undefined,
    profile_id: undefined,
    channel_instance_id: undefined
  })
  profileOptions.value = []
  formRef.value?.clearValidate()
}

function openCreateDrawer(): void {
  resetForm()
  drawerVisible.value = true
}

function openEditDrawer(device: Device): void {
  editingId.value = device.ID || device.id || 0
  Object.assign(deviceForm, {
    name: device.name || '',
    device_no: device.device_no || '',
    desc: device.desc || '',
    product_id: device.product_id,
    profile_id: device.profile_id,
    channel_instance_id: device.channel_instance_id
  })
  void loadProfiles(device.product_id)
  drawerVisible.value = true
}

async function saveDevice(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) {
    return
  }
  saving.value = true
  try {
    if (editingId.value) {
      assertSuccess(
        await deviceApi.updateDevice(editingId.value, {
          ...deviceForm
        })
      )
      ElMessage.success('设备已更新')
    } else {
      assertSuccess(await deviceApi.createDevice({ ...deviceForm }))
      ElMessage.success('设备已创建')
    }
    drawerVisible.value = false
    await loadData()
  } catch (saveError) {
    ElMessage.error(getErrorMessage(saveError))
  } finally {
    saving.value = false
  }
}

async function removeDevice(device: Device): Promise<void> {
  const id = device.ID || device.id || 0
  if (!id) {
    ElMessage.warning('设备 ID 无效')
    return
  }
  try {
    await ElMessageBox.confirm(
      `确定删除设备「${device.name || device.device_no}」吗？此操作不可撤销。`,
      '删除设备',
      {
        type: 'warning',
        confirmButtonText: '删除',
        cancelButtonText: '取消'
      }
    )
  } catch (confirmError) {
    if (!isCancelError(confirmError)) {
      ElMessage.error(getErrorMessage(confirmError))
    }
    return
  }

  try {
    assertSuccess(await deviceApi.deleteDevice(id))
    ElMessage.success('设备已删除')
    await loadData()
  } catch (deleteError) {
    ElMessage.error(getErrorMessage(deleteError))
  }
}

function openDetail(device: Device): void {
  const id = device.ID || device.id || 0
  if (!id) {
    ElMessage.warning('设备 ID 无效')
    return
  }
  router.push(`/layout/device/${id}`)
}

function openProduct(productId?: number): void {
  if (!productId) return
  void router.push({ name: 'productDetail', params: { id: productId } })
}

function openChannel(channelInstanceId?: number): void {
  if (!channelInstanceId) return
  void router.push(`/layout/channel/${channelInstanceId}`)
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

.secondary-text {
  color: #64748b;
  font-size: 12px;
}

.full-width {
  width: 100%;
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
