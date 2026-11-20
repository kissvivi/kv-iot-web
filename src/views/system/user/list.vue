<template>
  <section class="system-page">
    <PageHeader
      title="用户管理"
      description="维护平台用户、管理员标记和角色归属"
    >
      <template #actions>
        <el-button type="primary" @click="openCreateDialog">添加用户</el-button>
      </template>
    </PageHeader>

    <el-card shadow="never">
      <el-alert
        v-if="loadError"
        class="page-alert"
        type="error"
        :closable="false"
        show-icon
        :title="loadError"
      >
        <template #default>
          <el-button link type="primary" @click="loadUsers">重新加载</el-button>
        </template>
      </el-alert>
      <div class="toolbar">
        <el-input
          v-model="keyword"
          clearable
          placeholder="搜索用户名或角色"
          class="search-input"
        />
        <el-button @click="loadUsers">刷新</el-button>
      </div>

      <el-table v-loading="loading" :data="filteredUsers" stripe>
        <el-table-column prop="userName" label="用户名" min-width="150" />
        <el-table-column label="管理员" width="100">
          <template #default="{ row }">
            <el-tag :type="row.isAdmin ? 'warning' : 'info'" effect="plain">
              {{ row.isAdmin ? '是' : '否' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="角色" min-width="200">
          <template #default="{ row }">
            <div v-if="row.roles?.length" class="tag-list">
              <el-tag v-for="role in row.roles" :key="role" size="small">
                {{ role }}
              </el-tag>
            </div>
            <span v-else class="muted">未分配角色</span>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" min-width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="更新时间" min-width="170">
          <template #default="{ row }">{{ formatTime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEditDialog(row)">编辑</el-button>
            <el-button link type="danger" @click="deleteUser(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '编辑用户' : '添加用户'"
      width="min(520px, 94vw)"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="96px">
        <el-form-item label="用户名" prop="userName">
          <el-input v-model.trim="form.userName" :disabled="Boolean(editingId)" />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input
            v-model="form.password"
            type="password"
            show-password
            :placeholder="editingId ? '不修改请留空' : '请输入密码'"
          />
        </el-form-item>
        <el-form-item label="管理员">
          <el-switch v-model="form.isAdmin" />
        </el-form-item>
        <el-form-item label="角色">
          <el-select v-model="form.roleIds" multiple clearable placeholder="选择角色" class="full-width">
            <el-option
              v-for="role in roles"
              :key="role.id"
              :label="role.name"
              :value="role.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import userApi from '../../../services/api/system/user'
import roleApi from '../../../services/api/system/role'
import type { Role, SystemUser, UserInput } from '../../../services/api/system/types'
import PageHeader from '../../../components/PageHeader.vue'

interface UserForm {
  userName: string
  password: string
  isAdmin: boolean
  roleIds: number[]
}

const users = ref<SystemUser[]>([])
const roles = ref<Role[]>([])
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const keyword = ref('')
const dialogVisible = ref(false)
const editingId = ref<number | null>(null)
const formRef = ref<FormInstance>()
const form = ref<UserForm>(createEmptyForm())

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

function createEmptyForm(): UserForm {
  return {
    userName: '',
    password: '',
    isAdmin: false,
    roleIds: []
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '请求失败，请稍后重试'
}

function formatTime(value?: string): string {
  if (!value) return '-'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString('zh-CN')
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
  try {
    const response = await roleApi.getAllRoles()
    if (response.code !== 0) {
      throw new Error(response.msg || '获取角色列表失败')
    }
    roles.value = response.data || []
  } catch (error) {
    ElMessage.error(errorMessage(error))
  }
}

function openCreateDialog(): void {
  editingId.value = null
  form.value = createEmptyForm()
  dialogVisible.value = true
}

function openEditDialog(user: SystemUser): void {
  editingId.value = user.id
  form.value = {
    userName: user.userName,
    password: '',
    isAdmin: user.isAdmin,
    roleIds: [...(user.roleIds || [])]
  }
  dialogVisible.value = true
}

async function submitForm(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  saving.value = true
  try {
    const payload: Partial<UserInput> = {
      userName: form.value.userName,
      isAdmin: form.value.isAdmin,
      roleIds: form.value.roleIds
    }
    if (form.value.password) {
      payload.password = form.value.password
    }

    const response = editingId.value
      ? await userApi.updateUser(editingId.value, payload)
      : await userApi.createUser(payload as UserInput)
    if (response.code !== 0) {
      throw new Error(response.msg || '保存用户失败')
    }

    ElMessage.success(editingId.value ? '用户已更新' : '用户已创建')
    dialogVisible.value = false
    await loadUsers()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

async function deleteUser(user: SystemUser): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确定删除用户「${user.userName}」吗？`,
      '删除用户',
      {
        type: 'warning',
        confirmButtonText: '删除',
        cancelButtonText: '取消'
      }
    )
    const response = await userApi.deleteUser(user.id)
    if (response.code !== 0) {
      throw new Error(response.msg || '删除用户失败')
    }
    ElMessage.success('用户已删除')
    await loadUsers()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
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

.page-alert {
  margin-bottom: 16px;
}

.toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.search-input {
  width: 280px;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.muted {
  color: #9ca3af;
}

.full-width {
  width: 100%;
}
</style>
