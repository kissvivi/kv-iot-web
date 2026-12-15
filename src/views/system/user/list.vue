<template>
  <section class="system-page">
    <PageHeader
      title="用户管理"
      description="维护平台用户、管理员标记和角色归属"
    >
      <template #actions>
        <el-button type="primary" :icon="Plus" @click="openCreateDialog">
          添加用户
        </el-button>
      </template>
    </PageHeader>

    <el-card shadow="never" class="user-card">
      <el-alert
        v-if="loadError"
        class="page-alert"
        type="error"
        :closable="false"
        show-icon
        :title="loadError"
      >
        <template #default>
          <el-button
            link
            type="primary"
            :icon="Refresh"
            :loading="loading"
            @click="loadUsers"
          >
            重新加载
          </el-button>
        </template>
      </el-alert>

      <el-alert
        v-if="rolesLoadError"
        class="page-alert"
        type="warning"
        :closable="false"
        show-icon
        :title="rolesLoadError"
      >
        <template #default>
          <span class="alert-detail">角色分配暂不可用。</span>
          <el-button
            link
            type="primary"
            :icon="Refresh"
            :loading="rolesLoading"
            @click="loadRoles"
          >
            重新加载角色
          </el-button>
        </template>
      </el-alert>

      <div class="toolbar" role="search">
        <el-input
          v-model="keyword"
          clearable
          :prefix-icon="Search"
          placeholder="搜索用户名或角色"
          class="search-input"
        />
        <div class="toolbar-actions">
          <el-button
            :icon="Refresh"
            :loading="loading"
            @click="loadUsers"
          >
            刷新
          </el-button>
        </div>
      </div>

      <div class="list-summary" aria-live="polite">
        <span>共 {{ filteredUsers.length }} 个用户</span>
        <span v-if="keyword.trim()" class="muted">
          已从 {{ users.length }} 个用户中筛选
        </span>
      </div>

      <div class="table-shell">
        <el-table
          v-loading="loading && users.length === 0"
          :data="filteredUsers"
          row-key="id"
        >
          <el-table-column label="用户名" min-width="190">
            <template #default="{ row }">
              <div class="user-identity">
                <span class="user-name" :title="row.userName">
                  {{ row.userName }}
                </span>
                <el-tag
                  v-if="isCurrentUser(row)"
                  size="small"
                  type="success"
                  effect="plain"
                  class="row-tag"
                >
                  当前账号
                </el-tag>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="管理员" width="100">
            <template #default="{ row }">
              <el-tag :type="row.isAdmin ? 'warning' : 'info'" effect="plain">
                {{ row.isAdmin ? '是' : '否' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="角色" min-width="220">
            <template #default="{ row }">
              <div v-if="row.roles?.length" class="tag-list">
                <el-tag
                  v-for="role in row.roles"
                  :key="role"
                  size="small"
                  class="role-tag"
                >
                  {{ role }}
                </el-tag>
              </div>
              <span v-else class="muted">未分配角色</span>
            </template>
          </el-table-column>
          <el-table-column label="创建时间" min-width="170">
            <template #default="{ row }">
              <span class="time-text">{{ formatTime(row.createdAt) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="更新时间" min-width="170">
            <template #default="{ row }">
              <span class="time-text">{{ formatTime(row.updatedAt) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="174" fixed="right">
            <template #default="{ row }">
              <div class="table-actions">
                <el-button
                  link
                  type="primary"
                  :icon="Edit"
                  :disabled="deletingId !== null && deletingId !== row.id"
                  @click="openEditDialog(row)"
                >
                  编辑
                </el-button>
                <span v-if="isCurrentUser(row)" class="protected-action">
                  <el-icon><Lock /></el-icon>
                  本人不可删除
                </span>
                <el-button
                  v-else
                  link
                  type="danger"
                  :icon="Delete"
                  :loading="deletingId === row.id"
                  :disabled="deletingId !== null && deletingId !== row.id"
                  @click="deleteUser(row)"
                >
                  删除
                </el-button>
              </div>
            </template>
          </el-table-column>

          <template #empty>
            <el-empty
              :description="emptyDescription"
              :image-size="92"
            >
              <el-button
                v-if="loadError"
                type="primary"
                :icon="Refresh"
                :loading="loading"
                @click="loadUsers"
              >
                重试
              </el-button>
              <el-button
                v-else-if="keyword.trim()"
                :icon="Close"
                @click="keyword = ''"
              >
                清除搜索
              </el-button>
              <el-button
                v-else
                type="primary"
                :icon="Plus"
                @click="openCreateDialog"
              >
                添加第一个用户
              </el-button>
            </el-empty>
          </template>
        </el-table>
      </div>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '编辑用户' : '添加用户'"
      width="min(520px, 94vw)"
      :close-on-click-modal="!saving"
      :close-on-press-escape="!saving"
      :show-close="!saving"
      @closed="resetDialogState"
    >
      <el-form
        ref="formRef"
        class="dialog-form"
        :model="form"
        :rules="rules"
        label-width="88px"
      >
        <el-alert
          v-if="rolesLoadError"
          class="form-alert"
          type="warning"
          :closable="false"
          show-icon
          title="角色列表加载失败，保存用户时无法确认角色归属"
        >
          <template #default>
            <el-button
              link
              type="primary"
              :icon="Refresh"
              :loading="rolesLoading"
              @click="loadRoles"
            >
              重新加载角色
            </el-button>
          </template>
        </el-alert>

        <el-form-item label="用户名" prop="userName">
          <el-input v-model.trim="form.userName" :disabled="Boolean(editingId)" />
          <div v-if="editingId" class="field-hint">
            用户名创建后不可修改
          </div>
        </el-form-item>

        <el-form-item label="密码" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            autocomplete="new-password"
            :placeholder="editingId ? '不修改请留空' : '请输入密码'"
          />
          <div class="field-hint">
            {{ editingId ? '留空表示保留原密码' : '创建用户时密码必填' }}
          </div>
        </el-form-item>

        <el-form-item label="管理员">
          <div class="admin-control">
            <el-switch
              v-model="form.isAdmin"
              :disabled="Boolean(adminToggleLockReason)"
            />
            <div
              v-if="adminToggleLockReason"
              class="field-hint field-warning"
            >
              <el-icon><Lock /></el-icon>
              {{ adminToggleLockReason }}
            </div>
          </div>
        </el-form-item>

        <el-form-item label="角色">
          <el-select
            v-model="form.roleIds"
            multiple
            clearable
            filterable
            collapse-tags
            placeholder="选择角色"
            class="full-width"
            :loading="rolesLoading"
            :no-data-text="rolesLoadError ? '角色加载失败' : '暂无可分配角色'"
          >
            <el-option
              v-for="role in roles"
              :key="role.id"
              :label="role.enable === 0 ? `${role.name}（已停用）` : role.name"
              :value="role.id"
            />
          </el-select>
          <div class="field-hint">
            已选择 {{ form.roleIds.length }} 个角色
          </div>
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button :icon="Close" :disabled="saving" @click="dialogVisible = false">
          取消
        </el-button>
        <el-button
          type="primary"
          :icon="Check"
          :loading="saving"
          @click="submitForm"
        >
          确定
        </el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useStore } from 'vuex'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import {
  Check,
  Close,
  Delete,
  Edit,
  Lock,
  Plus,
  Refresh,
  Search
} from '@element-plus/icons-vue'
import userApi from '../../../services/api/system/user'
import roleApi from '../../../services/api/system/role'
import type { Role, SystemUser, UserInput } from '../../../services/api/system/types'
import type { State } from '../../../store'
import PageHeader from '../../../components/PageHeader.vue'

interface UserForm {
  userName: string
  password: string
  isAdmin: boolean
  roleIds: number[]
}

const store = useStore<State>()
const users = ref<SystemUser[]>([])
const roles = ref<Role[]>([])
const loading = ref(false)
const rolesLoading = ref(false)
const saving = ref(false)
const deletingId = ref<number | null>(null)
const loadError = ref('')
const rolesLoadError = ref('')
const keyword = ref('')
const dialogVisible = ref(false)
const editingId = ref<number | null>(null)
const editingWasAdmin = ref(false)
const formRef = ref<FormInstance>()
const form = ref<UserForm>(createEmptyForm())

const currentClaims = computed(() => store.state.claims)
const currentUserId = computed<number | null>(() => {
  const subject = Number(currentClaims.value?.sub)
  return Number.isInteger(subject) && subject > 0 ? subject : null
})
const currentUsername = computed(() =>
  (currentClaims.value?.username || store.state.username || '').trim()
)

const editingCurrentUser = computed(() => {
  if (editingId.value === null) return false
  if (currentUserId.value !== null && editingId.value === currentUserId.value) {
    return true
  }
  const editingUser = users.value.find((user) => user.id === editingId.value)
  return editingUser ? isCurrentUser(editingUser) : false
})

const adminCount = computed(
  () => users.value.filter((user) => user.isAdmin).length
)

const adminToggleLockReason = computed(() => {
  if (editingCurrentUser.value) {
    return '当前登录账号不可修改管理员标记'
  }
  if (!editingWasAdmin.value) return ''
  if (adminCount.value <= 1) {
    return '系统至少保留一个管理员'
  }
  return ''
})

const rules: FormRules = {
  userName: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [
    {
      validator: (_rule, value: string, callback) => {
        if (!editingId.value && !value) {
          callback(new Error('请输入密码'))
          return
        }
        callback()
      },
      trigger: 'blur'
    }
  ]
}

const filteredUsers = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  if (!query) return users.value
  return users.value.filter((user) => {
    const rolesText = (user.roles || []).join(' ')
    return `${user.userName} ${rolesText}`.toLowerCase().includes(query)
  })
})

const emptyDescription = computed(() => {
  if (loadError.value) return '用户数据加载失败，请重试'
  if (keyword.value.trim()) {
    return `没有匹配“${keyword.value.trim()}”的用户`
  }
  return '暂无用户，创建账号后即可分配角色'
})

function createEmptyForm(): UserForm {
  return {
    userName: '',
    password: '',
    isAdmin: false,
    roleIds: []
  }
}

function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) {
    return '请求失败，请稍后重试'
  }
  const requestId =
    typeof (error as Error & { requestId?: unknown }).requestId === 'string'
      ? (error as Error & { requestId: string }).requestId
      : ''
  return requestId ? `${error.message}（请求 ID：${requestId}）` : error.message
}

function formatTime(value?: string): string {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN')
}

function isCurrentUser(user: SystemUser): boolean {
  const subjectMatches =
    currentUserId.value !== null && Number(user.id) === currentUserId.value
  const nameMatches =
    Boolean(currentUsername.value) &&
    user.userName.trim() === currentUsername.value
  return subjectMatches || nameMatches
}

async function loadUsers(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const response = await userApi.getAllUsers()
    if (response.code !== 0) {
      throw new Error(response.msg || '获取用户列表失败')
    }
    users.value = response.data || []
  } catch (error) {
    loadError.value = errorMessage(error)
  } finally {
    loading.value = false
  }
}

async function loadRoles(): Promise<void> {
  rolesLoading.value = true
  rolesLoadError.value = ''
  try {
    const response = await roleApi.getAllRoles()
    if (response.code !== 0) {
      throw new Error(response.msg || '获取角色列表失败')
    }
    roles.value = response.data || []
  } catch (error) {
    rolesLoadError.value = `获取角色列表失败：${errorMessage(error)}`
  } finally {
    rolesLoading.value = false
  }
}

function openCreateDialog(): void {
  editingId.value = null
  editingWasAdmin.value = false
  form.value = createEmptyForm()
  dialogVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

function openEditDialog(user: SystemUser): void {
  editingId.value = user.id
  editingWasAdmin.value = user.isAdmin
  form.value = {
    userName: user.userName,
    password: '',
    isAdmin: user.isAdmin,
    roleIds: [...(user.roleIds || [])]
  }
  dialogVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

function resetDialogState(): void {
  editingId.value = null
  editingWasAdmin.value = false
  form.value = createEmptyForm()
}

async function submitForm(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  if (adminToggleLockReason.value && !form.value.isAdmin) {
    form.value.isAdmin = true
    ElMessage.warning(adminToggleLockReason.value)
    return
  }

  const savedEditingId = editingId.value
  saving.value = true
  try {
    const payload: Partial<UserInput> = {
      userName: form.value.userName.trim(),
      isAdmin: form.value.isAdmin,
      roleIds: [...form.value.roleIds]
    }
    if (form.value.password) {
      payload.password = form.value.password
    }

    const response = savedEditingId
      ? await userApi.updateUser(savedEditingId, payload)
      : await userApi.createUser(payload as UserInput)
    if (response.code !== 0) {
      throw new Error(response.msg || '保存用户失败')
    }

    const savedUser = response.data as SystemUser
    if (savedEditingId) {
      users.value = users.value.map((user) =>
        user.id === savedEditingId ? savedUser : user
      )
    } else {
      users.value = [...users.value, savedUser]
    }
    ElMessage.success(savedEditingId ? '用户已更新' : '用户已创建')
    dialogVisible.value = false
    await loadUsers()
  } catch (error) {
    if (adminToggleLockReason.value) {
      form.value.isAdmin = editingWasAdmin.value
    }
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

async function deleteUser(user: SystemUser): Promise<void> {
  if (isCurrentUser(user)) {
    ElMessage.warning('不能删除当前登录账号')
    return
  }

  const rolesText = user.roles?.length
    ? `该用户拥有角色：${user.roles.join('、')}。`
    : '该用户未分配角色。'
  const adminText = user.isAdmin ? '该账号具有管理员权限。' : ''

  try {
    await ElMessageBox.confirm(
      `确定永久删除用户「${user.userName}」吗？${adminText}${rolesText}删除后不可恢复。`,
      '确认删除用户',
      {
        type: 'warning',
        confirmButtonText: '永久删除',
        cancelButtonText: '取消',
        confirmButtonClass: 'el-button--danger'
      }
    )
    deletingId.value = user.id
    const response = await userApi.deleteUser(user.id)
    if (response.code !== 0) {
      throw new Error(response.msg || '删除用户失败')
    }
    users.value = users.value.filter((item) => item.id !== user.id)
    ElMessage.success(`用户「${user.userName}」已删除`)
    await loadUsers()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
  } finally {
    deletingId.value = null
  }
}

onMounted(() => {
  void Promise.all([loadUsers(), loadRoles()])
})
</script>

<style scoped>
.system-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.user-card {
  min-width: 0;
}

.page-alert {
  margin-bottom: 16px;
}

.alert-detail {
  margin-right: 8px;
  color: var(--color-text-secondary);
}

.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 12px;
}

.toolbar-actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
}

.search-input {
  width: min(360px, 100%);
  min-width: 220px;
  flex: 1 1 260px;
}

.list-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-height: 22px;
  margin-bottom: 12px;
  color: var(--color-text-secondary);
  font-size: 12px;
}

.table-shell {
  width: 100%;
  min-width: 0;
}

.user-identity {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.user-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-tag {
  flex: none;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.role-tag {
  max-width: 100%;
  height: auto;
  padding: 2px 7px;
  line-height: 18px;
  white-space: normal;
  word-break: break-word;
}

.time-text {
  white-space: nowrap;
}

.muted {
  color: #9ca3af;
}

.table-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 24px;
  white-space: nowrap;
}

.table-actions :deep(.el-button + .el-button) {
  margin-left: 2px;
}

.protected-action {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-text-secondary);
  font-size: 12px;
}

.dialog-form {
  min-width: 0;
}

.dialog-form :deep(.el-form-item__content) {
  min-width: 0;
}

.form-alert {
  margin-bottom: 18px;
}

.admin-control {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}

.field-hint {
  width: 100%;
  margin-top: 4px;
  color: var(--color-text-secondary);
  font-size: 12px;
  line-height: 18px;
}

.field-warning {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--color-warning);
}

.field-warning .el-icon {
  flex: none;
}

.full-width {
  width: 100%;
}

@media (max-width: 768px) {
  .system-page {
    gap: 12px;
  }

  .user-card :deep(.el-card__body) {
    padding: 16px;
  }

  .toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .search-input {
    width: 100%;
    min-width: 0;
    flex-basis: auto;
  }

  .toolbar-actions,
  .toolbar-actions :deep(.el-button) {
    width: 100%;
  }

  .list-summary {
    align-items: flex-start;
    flex-direction: column;
    gap: 2px;
  }

  .table-actions {
    gap: 8px;
  }
}
</style>
