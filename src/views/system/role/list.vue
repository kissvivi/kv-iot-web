<template>
  <section class="system-page">
    <PageHeader
      title="角色与权限"
      description="维护角色状态，并按模块资源分配权限"
    >
      <template #actions>
        <el-button type="primary" @click="openCreateDialog">添加角色</el-button>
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
          <el-button link type="primary" @click="loadRoles">重新加载</el-button>
        </template>
      </el-alert>
      <div class="toolbar">
        <el-input
          v-model="keyword"
          clearable
          placeholder="搜索角色名称或描述"
          class="search-input"
        />
        <el-button @click="loadRoles">刷新</el-button>
      </div>

      <el-table v-loading="loading" :data="filteredRoles" stripe>
        <el-table-column prop="name" label="角色名称" min-width="160" />
        <el-table-column prop="desc" label="描述" min-width="240" show-overflow-tooltip />
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-switch
              v-model="row.enable"
              :active-value="1"
              :inactive-value="0"
              @change="updateRoleStatus(row)"
            />
          </template>
        </el-table-column>
        <el-table-column label="创建时间" min-width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="230" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEditDialog(row)">编辑</el-button>
            <el-button link type="primary" @click="openPermissionDialog(row)">分配权限</el-button>
            <el-button link type="danger" @click="deleteRole(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '编辑角色' : '添加角色'"
      width="min(520px, 94vw)"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="92px">
        <el-form-item label="角色名称" prop="name">
          <el-input v-model.trim="form.name" />
        </el-form-item>
        <el-form-item label="描述" prop="desc">
          <el-input v-model="form.desc" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="启用状态">
          <el-switch v-model="form.enable" :active-value="1" :inactive-value="0" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitForm">确定</el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="permissionDialogVisible"
      :title="`分配权限 · ${currentRoleName}`"
      width="min(680px, 94vw)"
    >
      <el-alert
        v-if="permissionLoading"
        title="正在加载模块与角色权限"
        type="info"
        :closable="false"
        show-icon
      />
      <el-tree
        v-else
        ref="permissionTreeRef"
        :data="moduleTree"
        node-key="id"
        show-checkbox
        default-expand-all
        empty-text="暂无模块资源"
        :props="{ label: 'name', children: 'children' }"
      />
      <template #footer>
        <el-button @click="permissionDialogVisible = false">取消</el-button>
        <el-button
          type="primary"
          :loading="permissionSaving"
          @click="submitPermissions"
        >
          保存权限
        </el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import roleApi from '../../../services/api/system/role'
import moduleApi from '../../../services/api/system/module'
import permissionApi from '../../../services/api/system/permission'
import type { Module, Role, RoleInput } from '../../../services/api/system/types'
import PageHeader from '../../../components/PageHeader.vue'

interface ModuleTreeNode extends Module {
  children?: ModuleTreeNode[]
}

interface RoleForm {
  name: string
  desc: string
  enable: number
}

const roles = ref<Role[]>([])
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const keyword = ref('')
const dialogVisible = ref(false)
const editingId = ref<number | null>(null)
const formRef = ref<FormInstance>()
const form = ref<RoleForm>(createEmptyForm())

const permissionDialogVisible = ref(false)
const permissionLoading = ref(false)
const permissionSaving = ref(false)
const permissionTreeRef = ref<any>(null)
const moduleTree = ref<ModuleTreeNode[]>([])
const checkedModuleIds = ref<number[]>([])
const currentRoleId = ref<number | null>(null)
const currentRoleName = ref('')

const rules: FormRules = {
  name: [{ required: true, message: '请输入角色名称', trigger: 'blur' }],
  desc: [{ required: true, message: '请输入角色描述', trigger: 'blur' }]
}

const filteredRoles = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  if (!query) return roles.value
  return roles.value.filter((role) =>
    `${role.name} ${role.desc}`.toLowerCase().includes(query)
  )
})

function createEmptyForm(): RoleForm {
  return {
    name: '',
    desc: '',
    enable: 1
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

function buildModuleTree(modules: Module[]): ModuleTreeNode[] {
  const nodes = new Map<number, ModuleTreeNode>()
  modules.forEach((module) => {
    nodes.set(module.id, { ...module, children: [] })
  })

  const roots: ModuleTreeNode[] = []
  nodes.forEach((node) => {
    const parent = nodes.get(node.parent_id)
    if (node.parent_id && parent) {
      parent.children?.push(node)
    } else {
      roots.push(node)
    }
  })

  const prune = (items: ModuleTreeNode[]): void => {
    items.forEach((item) => {
      if (!item.children?.length) {
        delete item.children
        return
      }
      prune(item.children)
    })
  }
  prune(roots)
  return roots
}

async function loadRoles(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const response = await roleApi.getAllRoles()
    if (response.code !== 0) {
      throw new Error(response.msg || '获取角色列表失败')
    }
    roles.value = response.data || []
  } catch (error) {
    loadError.value = errorMessage(error)
  } finally {
    loading.value = false
  }
}

function openCreateDialog(): void {
  editingId.value = null
  form.value = createEmptyForm()
  dialogVisible.value = true
}

function openEditDialog(role: Role): void {
  editingId.value = role.id
  form.value = {
    name: role.name,
    desc: role.desc,
    enable: role.enable
  }
  dialogVisible.value = true
}

async function submitForm(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  saving.value = true
  try {
    const response = editingId.value
      ? await roleApi.updateRole(editingId.value, form.value)
      : await roleApi.createRole(form.value as RoleInput)
    if (response.code !== 0) {
      throw new Error(response.msg || '保存角色失败')
    }
    ElMessage.success(editingId.value ? '角色已更新' : '角色已创建')
    dialogVisible.value = false
    await loadRoles()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

async function updateRoleStatus(role: Role): Promise<void> {
  const nextEnable = role.enable
  try {
    const response = await roleApi.updateRole(role.id, { enable: nextEnable })
    if (response.code !== 0) {
      throw new Error(response.msg || '更新角色状态失败')
    }
    ElMessage.success('角色状态已更新')
  } catch (error) {
    role.enable = nextEnable === 1 ? 0 : 1
    ElMessage.error(errorMessage(error))
  }
}

async function deleteRole(role: Role): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确定删除角色「${role.name}」吗？`,
      '删除角色',
      {
        type: 'warning',
        confirmButtonText: '删除',
        cancelButtonText: '取消'
      }
    )
    const response = await roleApi.deleteRole(role.id)
    if (response.code !== 0) {
      throw new Error(response.msg || '删除角色失败')
    }
    ElMessage.success('角色已删除')
    await loadRoles()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
  }
}

async function openPermissionDialog(role: Role): Promise<void> {
  currentRoleId.value = role.id
  currentRoleName.value = role.name
  checkedModuleIds.value = []
  moduleTree.value = []
  permissionDialogVisible.value = true
  permissionLoading.value = true

  try {
    const [modulesResponse, permissionsResponse] = await Promise.all([
      moduleApi.getAllModules(),
      permissionApi.getRolePermissions(role.id)
    ])
    if (modulesResponse.code !== 0) {
      throw new Error(modulesResponse.msg || '获取模块列表失败')
    }
    if (permissionsResponse.code !== 0) {
      throw new Error(permissionsResponse.msg || '获取角色权限失败')
    }

    moduleTree.value = buildModuleTree(modulesResponse.data || [])
    checkedModuleIds.value = (permissionsResponse.data || []).map(
      (permission) => permission.module_id
    )
    await nextTick()
    permissionTreeRef.value?.setCheckedKeys(checkedModuleIds.value, false)
  } catch (error) {
    ElMessage.error(errorMessage(error))
    permissionDialogVisible.value = false
  } finally {
    permissionLoading.value = false
  }
}

async function submitPermissions(): Promise<void> {
  if (!currentRoleId.value) return
  const checked = permissionTreeRef.value?.getCheckedKeys(false) || []
  const halfChecked = permissionTreeRef.value?.getHalfCheckedKeys() || []
  const moduleIds = Array.from(
    new Set<number>([...checked, ...halfChecked].map((id: unknown) => Number(id)))
  ).filter((id) => Number.isFinite(id) && id > 0)

  permissionSaving.value = true
  try {
    const response = await permissionApi.assignPermissions(
      currentRoleId.value,
      moduleIds
    )
    if (response.code !== 0) {
      throw new Error(response.msg || '保存权限失败')
    }
    ElMessage.success('权限已保存')
    permissionDialogVisible.value = false
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    permissionSaving.value = false
  }
}

onMounted(() => {
  void loadRoles()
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
</style>
