<template>
  <div class="profiles-tab">
    <div class="tab-toolbar">
      <div class="toolbar-copy">
        <strong>协议版本</strong>
        <span>{{ profiles.length }} 个版本</span>
      </div>
      <el-button type="primary" :icon="Plus" @click="openCreate">
        新建协议版本
      </el-button>
    </div>

    <el-alert
      v-if="error"
      :title="error"
      type="error"
      :closable="false"
      show-icon
      class="section-alert"
    />

    <el-table v-loading="loading" :data="profiles" row-key="profile_version">
      <el-table-column min-width="180" label="版本">
        <template #default="{ row }">
          <div class="profile-name">{{ row.profile_version || '未命名版本' }}</div>
          <span class="profile-driver">{{ row.driver_name || '未指定驱动' }}</span>
        </template>
      </el-table-column>

      <el-table-column label="协议类型" width="140">
        <template #default="{ row }">
          <el-tag :type="protocolTagType(row.protocol_type)" effect="plain">
            {{ protocolLabel(row.protocol_type) }}
          </el-tag>
        </template>
      </el-table-column>

      <el-table-column label="绑定完成度" min-width="190">
        <template #default="{ row }">
          <div class="progress-cell">
            <template v-if="bindingCount(row) >= 0 && pointTotal > 0">
              <el-progress
                :percentage="completion(row)"
                :stroke-width="6"
                :show-text="false"
                class="progress-bar"
              />
              <span>{{ bindingCount(row) }}/{{ pointTotal }}</span>
            </template>
            <span v-else class="muted">—</span>
          </div>
        </template>
      </el-table-column>

      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="statusTagType(row.status)" size="small">
            {{ statusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>

      <el-table-column label="更新时间" width="170">
        <template #default="{ row }">
          {{ formatDateTime(row.UpdatedAt || row.updated_at) }}
        </template>
      </el-table-column>

      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <el-tooltip content="编辑" placement="top">
            <el-button
              link
              type="primary"
              :icon="Edit"
              aria-label="编辑协议版本"
              @click="openEdit(row)"
            />
          </el-tooltip>
          <el-tooltip
            :content="row.status === 'enabled' ? '停用' : '启用'"
            placement="top"
          >
            <el-button
              link
              :type="row.status === 'enabled' ? 'warning' : 'success'"
              :icon="row.status === 'enabled' ? VideoPause : VideoPlay"
              :aria-label="row.status === 'enabled' ? '停用协议版本' : '启用协议版本'"
              @click="toggleStatus(row)"
            />
          </el-tooltip>
          <el-tooltip content="删除" placement="top">
            <el-button
              link
              type="danger"
              :icon="Delete"
              aria-label="删除协议版本"
              @click="removeProfile(row)"
            />
          </el-tooltip>
        </template>
      </el-table-column>

      <template #empty>
        <el-empty description="暂无协议版本" :image-size="72" />
      </template>
    </el-table>

    <el-drawer
      v-model="drawerVisible"
      :title="editing ? '编辑协议版本' : '新建协议版本'"
      size="min(620px, 96vw)"
      destroy-on-close
      @closed="resetDrawer"
    >
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-position="top"
      >
        <div class="form-grid">
          <el-form-item label="协议类型" prop="protocol_type">
            <el-select
              v-model="form.protocol_type"
              class="full-width"
              @change="handleProtocolChange"
            >
              <el-option
                v-for="option in PROTOCOL_OPTIONS"
                :key="option.value"
                :label="option.label"
                :value="option.value"
              >
                <div class="protocol-option">
                  <span>{{ option.label }}</span>
                  <small>{{ option.description }}</small>
                </div>
              </el-option>
            </el-select>
          </el-form-item>
          <el-form-item label="版本名称" prop="profile_version">
            <el-input
              v-model="form.profile_version"
              maxlength="64"
              placeholder="例如 modbus-tcp-v1"
            />
          </el-form-item>
        </div>

        <div class="form-grid">
          <el-form-item label="驱动名称" prop="driver_name">
            <el-input v-model="form.driver_name" maxlength="64" />
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="form.status" class="full-width">
              <el-option label="草稿" value="draft" />
              <el-option label="启用" value="enabled" />
              <el-option label="停用" value="disabled" />
            </el-select>
          </el-form-item>
        </div>

        <el-form-item label="连接配置 Schema" prop="config_schema">
          <div class="schema-toolbar">
            <span>JSON Schema</span>
            <el-button
              link
              type="primary"
              :icon="MagicStick"
              aria-label="恢复协议模板"
              @click="restoreSchema"
            >
              恢复模板
            </el-button>
          </div>
          <el-input
            v-model="form.config_schema"
            type="textarea"
            :rows="16"
            class="code-input"
            spellcheck="false"
          />
        </el-form-item>

        <el-alert
          v-if="formError"
          :title="formError"
          type="error"
          :closable="false"
          show-icon
        />
      </el-form>

      <div class="drawer-actions">
        <el-button @click="drawerVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">
          保存
        </el-button>
      </div>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  Delete,
  Edit,
  MagicStick,
  Plus,
  VideoPause,
  VideoPlay
} from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import pointBindingApi from '../../../services/api/pointBinding'
import protocolProfileApi from '../../../services/api/protocolProfile'
import type { ProductProtocolProfile } from '../../../services/api/types'
import {
  PROTOCOL_OPTIONS,
  defaultProtocolSchema,
  formatDateTime,
  getErrorMessage,
  getProfileId,
  isApiSuccess,
  protocolLabel,
  protocolTagType,
  statusLabel,
  statusTagType,
  validateJsonText
} from '../types'

const props = defineProps<{
  productId: number
  profiles: ProductProtocolProfile[]
  loading: boolean
  error?: string
  pointTotal: number
}>()

const emit = defineEmits<{
  changed: []
}>()

interface ProfileFormState {
  id?: number
  protocol_type: string
  driver_name: string
  profile_version: string
  config_schema: string
  status: string
}

const drawerVisible = ref(false)
const editing = ref(false)
const formRef = ref<FormInstance>()
const saving = ref(false)
const formError = ref('')
const bindingCounts = reactive<Record<string, number>>({})

const form = reactive<ProfileFormState>({
  protocol_type: 'modbus_tcp',
  driver_name: 'modbus_tcp',
  profile_version: '',
  config_schema: defaultProtocolSchema('modbus_tcp'),
  status: 'draft'
})

const rules: FormRules = {
  protocol_type: [
    { required: true, message: '请选择协议类型', trigger: 'change' }
  ],
  driver_name: [{ required: true, message: '请输入驱动名称', trigger: 'blur' }],
  profile_version: [
    { required: true, message: '请输入版本名称', trigger: 'blur' },
    {
      pattern: /^[A-Za-z0-9][A-Za-z0-9._-]*$/,
      message: '仅支持字母、数字、点、下划线和短横线',
      trigger: 'blur'
    }
  ],
  config_schema: [
    {
      validator: (_rule, value: string, callback) => {
        const error = validateJsonText(value, true)
        if (error) callback(new Error(error))
        else callback()
      },
      trigger: 'blur'
    }
  ]
}

watch(
  () => props.profiles,
  () => {
    void loadBindingCounts()
  },
  { immediate: true, deep: true }
)

function openCreate() {
  editing.value = false
  Object.assign(form, {
    id: undefined,
    protocol_type: 'modbus_tcp',
    driver_name: 'modbus_tcp',
    profile_version: '',
    config_schema: defaultProtocolSchema('modbus_tcp'),
    status: 'draft'
  })
  formError.value = ''
  drawerVisible.value = true
}

function openEdit(profile: ProductProtocolProfile) {
  editing.value = true
  Object.assign(form, {
    id: getProfileId(profile),
    protocol_type: profile.protocol_type,
    driver_name: profile.driver_name,
    profile_version: profile.profile_version,
    config_schema: profile.config_schema || defaultProtocolSchema(profile.protocol_type),
    status: profile.status || 'draft'
  })
  formError.value = ''
  drawerVisible.value = true
}

function handleProtocolChange(value: string) {
  const option = PROTOCOL_OPTIONS.find((item) => item.value === value)
  if (option) form.driver_name = option.driver
  form.config_schema = defaultProtocolSchema(value)
}

function restoreSchema() {
  form.config_schema = defaultProtocolSchema(form.protocol_type)
}

async function submit() {
  formError.value = ''
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  saving.value = true
  try {
    const payload = {
      product_id: props.productId,
      protocol_type: form.protocol_type,
      driver_name: form.driver_name.trim(),
      profile_version: form.profile_version.trim(),
      config_schema: form.config_schema.trim(),
      status: form.status
    }

    const response =
      editing.value && form.id
        ? await protocolProfileApi.update(form.id, payload)
        : await protocolProfileApi.create(props.productId, payload)

    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '保存协议版本失败')
    }

    ElMessage.success(editing.value ? '协议版本已更新' : '协议版本已创建')
    drawerVisible.value = false
    emit('changed')
  } catch (error) {
    formError.value = getErrorMessage(error, '保存协议版本失败')
  } finally {
    saving.value = false
  }
}

async function toggleStatus(profile: ProductProtocolProfile) {
  const id = getProfileId(profile)
  if (!id) return
  const nextStatus = profile.status === 'enabled' ? 'disabled' : 'enabled'
  try {
    const response = await protocolProfileApi.update(id, {
      status: nextStatus
    })
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '更新协议状态失败')
    }
    ElMessage.success(nextStatus === 'enabled' ? '协议版本已启用' : '协议版本已停用')
    emit('changed')
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '更新协议状态失败'))
  }
}

async function removeProfile(profile: ProductProtocolProfile) {
  const id = getProfileId(profile)
  if (!id) return
  try {
    await ElMessageBox.confirm(
      `确定删除协议版本“${profile.profile_version}”吗？已绑定的点位会同时删除。`,
      '删除协议版本',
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
    const response = await protocolProfileApi.remove(id)
    if (!isApiSuccess(response)) {
      throw new Error(response?.msg || '删除协议版本失败')
    }
    ElMessage.success('协议版本已删除')
    emit('changed')
  } catch (error) {
    ElMessage.error(getErrorMessage(error, '删除协议版本失败'))
  }
}

async function loadBindingCounts() {
  for (const key of Object.keys(bindingCounts)) {
    delete bindingCounts[key]
  }

  await Promise.allSettled(
    props.profiles.map(async (profile) => {
      const id = getProfileId(profile)
      if (!id) return
      try {
        const response = await pointBindingApi.listByProfile(id)
        if (isApiSuccess(response)) {
          bindingCounts[String(id)] = Array.isArray(response.data)
            ? response.data.length
            : 0
        }
      } catch {
        bindingCounts[String(id)] = -1
      }
    })
  )
}

function bindingCount(profile: ProductProtocolProfile): number {
  const id = getProfileId(profile)
  const count = bindingCounts[String(id)]
  return typeof count === 'number' ? count : -1
}

function completion(profile: ProductProtocolProfile): number {
  const count = bindingCount(profile)
  if (count < 0 || props.pointTotal <= 0) return 0
  return Math.min(100, Math.round((count / props.pointTotal) * 100))
}

function resetDrawer() {
  formRef.value?.clearValidate()
  formError.value = ''
}
</script>

<style scoped>
.profiles-tab {
  min-width: 0;
}

.tab-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 14px;
}

.toolbar-copy {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.toolbar-copy strong {
  color: #1f2937;
  font-size: 15px;
}

.toolbar-copy span {
  color: #64748b;
  font-size: 13px;
}

.section-alert {
  margin-bottom: 14px;
}

.profile-name {
  color: #1f2937;
  font-weight: 500;
}

.profile-driver {
  color: #64748b;
  font-size: 12px;
}

.progress-cell {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #667085;
  font-size: 12px;
}

.progress-bar {
  flex: 1;
  min-width: 72px;
}

.muted {
  color: #64748b;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 16px;
}

.full-width {
  width: 100%;
}

.protocol-option {
  display: flex;
  flex-direction: column;
}

.protocol-option small {
  color: #64748b;
  font-size: 11px;
}

.schema-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  margin-bottom: 6px;
  color: #667085;
  font-size: 12px;
}

.code-input :deep(textarea) {
  font-family: Consolas, Monaco, 'Courier New', monospace;
  font-size: 12px;
  line-height: 1.6;
}

.drawer-actions {
  position: sticky;
  bottom: 0;
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin: 24px -20px -20px;
  padding: 16px 20px;
  border-top: 1px solid #e8ecf2;
  background: #fff;
}

@media (max-width: 760px) {
  .tab-toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
