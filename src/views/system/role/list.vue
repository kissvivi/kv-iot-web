<template>
  <section class="system-page">
    <PageHeader
      title="角色与权限"
      description="维护角色状态，并按模块资源分配权限"
    >
      <template #actions>
        <el-button type="primary" :icon="Plus" @click="openCreateDialog">
          添加角色
        </el-button>
      </template>
    </PageHeader>

    <el-card shadow="never" class="role-card">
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
            type="primary"
            plain
            :icon="Refresh"
            :loading="loading"
            @click="loadRoles"
          >
            重新加载
          </el-button>
        </template>
      </el-alert>
      <div class="toolbar">
        <el-input
          v-model="keyword"
          clearable
          :prefix-icon="Search"
          placeholder="搜索角色名称或描述"
          class="search-input"
          aria-label="搜索角色名称或描述"
        />
        <el-button :icon="Refresh" :loading="loading" @click="loadRoles">
          刷新
        </el-button>
      </div>

      <el-table
        v-loading="loading"
        :data="filteredRoles"
        :empty-text="tableEmptyText"
        row-key="id"
        class="role-table"
      >
        <el-table-column
          prop="name"
          label="角色名称"
          min-width="160"
          show-overflow-tooltip
        />
        <el-table-column prop="desc" label="描述" min-width="240" show-overflow-tooltip />
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <div class="status-cell">
              <el-switch
                v-model="row.enable"
                :active-value="1"
                :inactive-value="0"
                :loading="statusUpdatingId === row.id"
                :disabled="loading || statusUpdatingId !== null"
                :aria-label="`${row.name}启用状态`"
                @change="updateRoleStatus(row)"
              />
              <span
                class="status-text"
                :class="{ 'is-disabled': row.enable !== 1 }"
              >
                {{ row.enable === 1 ? '启用' : '停用' }}
              </span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" min-width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="250" fixed="right">
          <template #default="{ row }">
            <div class="row-actions">
              <el-button
                link
                type="primary"
                :icon="Edit"
                :disabled="deletingRoleId !== null"
                @click="openEditDialog(row)"
              >
                编辑
              </el-button>
              <el-button
                link
                type="primary"
                :icon="Key"
                :disabled="deletingRoleId !== null"
                @click="openPermissionDialog(row)"
              >
                分配权限
              </el-button>
              <el-button
                link
                type="danger"
                :icon="Delete"
                :loading="deletingRoleId === row.id"
                :disabled="deletingRoleId !== null"
                @click="deleteRole(row)"
              >
                删除
              </el-button>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '编辑角色' : '添加角色'"
      width="min(520px, 94vw)"
      top="8vh"
      class="role-dialog"
      :close-on-click-modal="false"
      :close-on-press-escape="!saving"
      :show-close="!saving"
    >
      <el-alert
        v-if="formError"
        class="dialog-alert"
        type="error"
        :closable="false"
        show-icon
        :title="formError"
      />
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="92px"
        class="role-form"
      >
        <el-form-item label="角色名称" prop="name">
          <el-input v-model.trim="form.name" :disabled="saving" />
        </el-form-item>
        <el-form-item label="描述" prop="desc">
          <el-input
            v-model="form.desc"
            type="textarea"
            :rows="3"
            :disabled="saving"
          />
        </el-form-item>
        <el-form-item label="启用状态">
          <el-switch
            v-model="form.enable"
            :active-value="1"
            :inactive-value="0"
            :disabled="saving"
            active-text="启用"
            inactive-text="停用"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button :disabled="saving" @click="dialogVisible = false">取消</el-button>
        <el-button
          type="primary"
          :icon="CircleCheck"
          :loading="saving"
          @click="submitForm"
        >
          保存
        </el-button>
      </template>
    </el-dialog>

    <el-dialog
      v-model="permissionDialogVisible"
      :title="`分配权限 · ${currentRoleName}`"
      width="min(760px, 96vw)"
      top="6vh"
      class="permission-dialog"
      :close-on-click-modal="false"
      :close-on-press-escape="!permissionSaving"
      :show-close="!permissionSaving"
      :before-close="handlePermissionDialogClose"
      @closed="resetPermissionDialogState"
    >
      <div class="permission-panel">
        <div v-if="permissionLoading" class="permission-loading">
          <el-skeleton :rows="6" animated />
        </div>
        <el-alert
          v-if="permissionLoadError"
          type="error"
          :closable="false"
          show-icon
          :title="permissionLoadError"
        >
          <template #default>
            <el-button
              type="primary"
              plain
              :icon="Refresh"
              @click="retryPermissionLoad"
            >
              重试
            </el-button>
          </template>
        </el-alert>

        <div
          v-show="!permissionLoading && !permissionLoadError"
          class="permission-content"
          :class="{ 'is-locked': permissionSaving }"
          :aria-busy="permissionSaving"
        >
          <el-alert
            v-if="assignedDisabledModules.length"
            class="permission-alert"
            type="warning"
            :closable="false"
            show-icon
          >
            <template #title>
              <div class="disabled-summary-title">
                <span>已分配 {{ assignedDisabledModules.length }} 个停用资源</span>
                <span v-if="pendingDisabledModules.length" class="pending-count">
                  {{ pendingDisabledModules.length }} 个待移除
                </span>
              </div>
            </template>
            <div class="disabled-summary">
              <span class="disabled-summary-text" :title="disabledAssignedSummary">
                {{ disabledAssignedSummary }}
              </span>
              <div class="summary-actions">
                <el-button
                  v-if="pendingDisabledModules.length < assignedDisabledModules.length"
                  link
                  type="warning"
                  :icon="CircleClose"
                  @click="clearAllDisabledAssignments"
                >
                  全部移除
                </el-button>
                <el-button
                  v-if="pendingDisabledModules.length"
                  link
                  type="primary"
                  @click="restoreAllDisabledAssignments"
                >
                  恢复
                </el-button>
              </div>
            </div>
          </el-alert>

          <el-alert
            v-if="permissionSaveError"
            class="permission-alert"
            type="error"
            :closable="false"
            show-icon
            :title="permissionSaveError"
          />

          <div class="permission-tree-wrap">
            <el-tree
              ref="permissionTreeRef"
              :data="moduleTree"
              node-key="id"
              show-checkbox
              default-expand-all
              :expand-on-click-node="false"
              :check-on-click-node="false"
              empty-text="暂无模块资源"
              :props="permissionTreeProps"
            >
              <template #default="{ data }">
                <div
                  class="tree-node"
                  :class="{
                    'is-disabled': isModuleDisabled(data),
                    'is-pending-removal': isPendingDisabledRemoval(data)
                  }"
                >
                  <div class="tree-node-main">
                    <span class="tree-node-name" :title="data.name">
                      {{ data.name || '未命名模块' }}
                    </span>
                    <el-tag
                      v-if="isModuleDisabled(data)"
                      type="info"
                      size="small"
                      effect="plain"
                    >
                      停用
                    </el-tag>
                    <el-tag
                      v-if="isDisabledAssignment(data)"
                      :type="isPendingDisabledRemoval(data) ? 'danger' : 'warning'"
                      size="small"
                      effect="plain"
                    >
                      {{ isPendingDisabledRemoval(data) ? '待移除' : '已分配' }}
                    </el-tag>
                    <el-button
                      v-if="isDisabledAssignment(data)"
                      link
                      :type="isPendingDisabledRemoval(data) ? 'primary' : 'warning'"
                      class="node-remove-button"
                      @click.stop="toggleDisabledModuleRemoval(data)"
                    >
                      {{ isPendingDisabledRemoval(data) ? '恢复' : '移除' }}
                    </el-button>
                  </div>
                  <div class="tree-node-meta">
                    <span
                      v-if="data.code"
                      class="tree-node-code"
                      :title="data.code"
                    >
                      {{ data.code }}
                    </span>
                    <span v-else class="tree-node-code is-empty">未设置权限码</span>
                    <span
                      v-if="data.uri"
                      class="tree-node-path"
                      :title="data.uri"
                    >
                      {{ data.uri }}
                    </span>
                  </div>
                </div>
              </template>
            </el-tree>
          </div>
        </div>
      </div>
      <template #footer>
        <el-button
          :disabled="permissionSaving"
          @click="permissionDialogVisible = false"
        >
          取消
        </el-button>
        <el-button
          type="primary"
          :icon="CircleCheck"
          :loading="permissionSaving"
          :disabled="
            permissionLoading ||
            Boolean(permissionLoadError) ||
            !currentRoleId
          "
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
import {
  CircleCheck,
  CircleClose,
  Delete,
  Edit,
  Key,
  Plus,
  Refresh,
  Search
} from '@element-plus/icons-vue'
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

interface PermissionTreeExpose {
  getCheckedKeys(leafOnly?: boolean): Array<string | number>
  getHalfCheckedKeys(): Array<string | number>
  setCheckedKeys(keys: Array<string | number>, leafOnly?: boolean): void
  setChecked(key: string | number, checked: boolean, deep?: boolean): void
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
const formError = ref('')
const statusUpdatingId = ref<number | null>(null)
const deletingRoleId = ref<number | null>(null)

const permissionDialogVisible = ref(false)
const permissionLoading = ref(false)
const permissionSaving = ref(false)
const permissionTreeRef = ref<PermissionTreeExpose>()
const moduleTree = ref<ModuleTreeNode[]>([])
const permissionModules = ref<Module[]>([])
const assignedModuleIds = ref<number[]>([])
const removedAssignedModuleIds = ref<number[]>([])
const currentRoleId = ref<number | null>(null)
const currentRoleName = ref('')
const permissionLoadError = ref('')
const permissionSaveError = ref('')
let permissionRequestSequence = 0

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

const tableEmptyText = computed(() => {
  if (loadError.value && roles.value.length === 0) return '角色数据加载失败'
  if (keyword.value.trim()) return '没有匹配的角色'
  return '暂无角色'
})

const assignedModuleIdSet = computed(
  () => new Set(assignedModuleIds.value)
)
const removedAssignedModuleIdSet = computed(
  () => new Set(removedAssignedModuleIds.value)
)
const assignedDisabledModules = computed(() =>
  permissionModules.value.filter(
    (module) =>
      module.enable !== 1 && assignedModuleIdSet.value.has(module.id)
  )
)
const pendingDisabledModules = computed(() =>
  assignedDisabledModules.value.filter((module) =>
    removedAssignedModuleIdSet.value.has(module.id)
  )
)
const disabledAssignedSummary = computed(() => {
  const names = assignedDisabledModules.value
    .slice(0, 3)
    .map((module) => `${module.name}（${module.code || '无权限码'}）`)
  const remaining = assignedDisabledModules.value.length - names.length
  return `${names.join('、')}${remaining > 0 ? ` 等 ${remaining} 项` : ''}`
})

const permissionTreeProps = {
  label: 'name',
  children: 'children',
  disabled: (module: ModuleTreeNode): string =>
    module.enable !== 1 || permissionSaving.value ? 'disabled' : ''
}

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

function uniqueModuleIds(values: unknown[]): number[] {
  return Array.from(
    new Set(
      values
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value) && value > 0)
    )
  )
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
  if (loading.value) return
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
  formError.value = ''
  dialogVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

function openEditDialog(role: Role): void {
  editingId.value = role.id
  form.value = {
    name: role.name,
    desc: role.desc,
    enable: role.enable
  }
  formError.value = ''
  dialogVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function submitForm(): Promise<void> {
  if (saving.value) return
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  const payload: RoleInput = {
    name: form.value.name.trim(),
    desc: form.value.desc.trim(),
    enable: form.value.enable
  }
  formError.value = ''
  saving.value = true
  try {
    const response = editingId.value
      ? await roleApi.updateRole(editingId.value, payload)
      : await roleApi.createRole(payload)
    if (response.code !== 0) {
      throw new Error(response.msg || '保存角色失败')
    }
    ElMessage.success(editingId.value ? '角色已更新' : '角色已创建')
    dialogVisible.value = false
    await loadRoles()
  } catch (error) {
    formError.value = errorMessage(error)
  } finally {
    saving.value = false
  }
}

async function updateRoleStatus(role: Role): Promise<void> {
  if (statusUpdatingId.value !== null) return
  const nextEnable = role.enable
  statusUpdatingId.value = role.id
  try {
    const response = await roleApi.updateRole(role.id, { enable: nextEnable })
    if (response.code !== 0) {
      throw new Error(response.msg || '更新角色状态失败')
    }
    ElMessage.success('角色状态已更新')
  } catch (error) {
    role.enable = nextEnable === 1 ? 0 : 1
    ElMessage.error(errorMessage(error))
  } finally {
    statusUpdatingId.value = null
  }
}

async function deleteRole(role: Role): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `删除角色「${role.name}」后不可恢复。若角色仍绑定用户，服务端会拒绝删除。`,
      '删除角色',
      {
        type: 'warning',
        confirmButtonText: '删除',
        cancelButtonText: '取消'
      }
    )
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
    return
  }

  deletingRoleId.value = role.id
  try {
    const response = await roleApi.deleteRole(role.id)
    if (response.code !== 0) {
      throw new Error(response.msg || '删除角色失败')
    }
    ElMessage.success('角色已删除')
    await loadRoles()
  } catch (error) {
    const detail = errorMessage(error)
    await ElMessageBox.alert(
      `角色「${role.name}」未删除。${detail}`,
      '角色删除失败',
      {
        type: 'error',
        confirmButtonText: '知道了'
      }
    ).catch(() => undefined)
  } finally {
    deletingRoleId.value = null
  }
}

async function openPermissionDialog(role: Role): Promise<void> {
  currentRoleId.value = role.id
  currentRoleName.value = role.name
  permissionModules.value = []
  moduleTree.value = []
  assignedModuleIds.value = []
  removedAssignedModuleIds.value = []
  permissionLoadError.value = ''
  permissionSaveError.value = ''
  permissionDialogVisible.value = true
  await loadPermissionResources(role.id)
}

async function retryPermissionLoad(): Promise<void> {
  if (currentRoleId.value) {
    await loadPermissionResources(currentRoleId.value)
  }
}

async function loadPermissionResources(roleId: number): Promise<void> {
  const requestId = ++permissionRequestSequence
  permissionLoading.value = true
  permissionLoadError.value = ''
  permissionSaveError.value = ''

  try {
    const [modulesResponse, permissionsResponse] = await Promise.all([
      moduleApi.getAllModules(),
      permissionApi.getRolePermissions(roleId)
    ])
    if (
      requestId !== permissionRequestSequence ||
      !permissionDialogVisible.value
    ) {
      return
    }
    if (modulesResponse.code !== 0) {
      throw new Error(modulesResponse.msg || '获取模块列表失败')
    }
    if (permissionsResponse.code !== 0) {
      throw new Error(permissionsResponse.msg || '获取角色权限失败')
    }

    const modules = modulesResponse.data || []
    permissionModules.value = modules
    moduleTree.value = buildModuleTree(modules)
    assignedModuleIds.value = uniqueModuleIds(
      (permissionsResponse.data || []).map(
        (permission) => permission.module_id
      )
    )
    removedAssignedModuleIds.value = []
    await nextTick()
    if (
      requestId !== permissionRequestSequence ||
      !permissionDialogVisible.value
    ) {
      return
    }
    permissionTreeRef.value?.setCheckedKeys(assignedModuleIds.value, false)
  } catch (error) {
    if (
      requestId === permissionRequestSequence &&
      permissionDialogVisible.value
    ) {
      permissionLoadError.value = errorMessage(error)
    }
  } finally {
    if (requestId === permissionRequestSequence) {
      permissionLoading.value = false
    }
  }
}

function isModuleDisabled(module: Module): boolean {
  return module.enable !== 1
}

function isDisabledAssignment(module: Module): boolean {
  return isModuleDisabled(module) && assignedModuleIdSet.value.has(module.id)
}

function isPendingDisabledRemoval(module: Module): boolean {
  return (
    isDisabledAssignment(module) &&
    removedAssignedModuleIdSet.value.has(module.id)
  )
}

function toggleDisabledModuleRemoval(module: Module): void {
  if (!isDisabledAssignment(module) || permissionSaving.value) return

  if (removedAssignedModuleIdSet.value.has(module.id)) {
    removedAssignedModuleIds.value = removedAssignedModuleIds.value.filter(
      (id) => id !== module.id
    )
    permissionTreeRef.value?.setChecked(module.id, true, false)
    return
  }

  removedAssignedModuleIds.value = [...removedAssignedModuleIds.value, module.id]
  permissionTreeRef.value?.setChecked(module.id, false, false)
}

function clearAllDisabledAssignments(): void {
  if (permissionSaving.value) return
  const ids = assignedDisabledModules.value.map((module) => module.id)
  removedAssignedModuleIds.value = uniqueModuleIds([
    ...removedAssignedModuleIds.value,
    ...ids
  ])
  ids.forEach((id) => permissionTreeRef.value?.setChecked(id, false, false))
}

function restoreAllDisabledAssignments(): void {
  if (permissionSaving.value) return
  removedAssignedModuleIds.value = []
  assignedDisabledModules.value.forEach((module) => {
    permissionTreeRef.value?.setChecked(module.id, true, false)
  })
}

function selectedModuleIds(): number[] {
  const checked = permissionTreeRef.value?.getCheckedKeys(false) || []
  const halfChecked = permissionTreeRef.value?.getHalfCheckedKeys() || []
  const removedIds = removedAssignedModuleIdSet.value

  // 半选父级也代表层级中的授权路径，必须与全选节点一起提交。
  return uniqueModuleIds([...checked, ...halfChecked]).filter(
    (id) => !removedIds.has(id)
  )
}

async function submitPermissions(): Promise<void> {
  if (
    currentRoleId.value === null ||
    permissionSaving.value ||
    permissionLoading.value ||
    permissionLoadError.value
  ) {
    return
  }
  const moduleIds = selectedModuleIds()

  permissionSaveError.value = ''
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
    permissionSaveError.value = errorMessage(error)
  } finally {
    permissionSaving.value = false
  }
}

function handlePermissionDialogClose(done: () => void): void {
  if (!permissionSaving.value) {
    done()
  }
}

function resetPermissionDialogState(): void {
  permissionRequestSequence += 1
  permissionLoading.value = false
  permissionSaving.value = false
  permissionLoadError.value = ''
  permissionSaveError.value = ''
  permissionModules.value = []
  moduleTree.value = []
  assignedModuleIds.value = []
  removedAssignedModuleIds.value = []
  currentRoleId.value = null
  currentRoleName.value = ''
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
  min-width: 0;
}

.page-alert {
  margin-bottom: 16px;
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.search-input {
  flex: 1 1 260px;
  width: min(320px, 100%);
  min-width: 0;
}

.status-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}

.status-text {
  color: var(--color-success);
  font-size: 13px;
}

.status-text.is-disabled {
  color: var(--color-text-secondary);
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  white-space: nowrap;
}

.dialog-alert,
.permission-alert {
  margin-bottom: 14px;
}

.permission-panel {
  min-height: 180px;
}

.permission-loading {
  padding: 8px 4px;
}

.permission-content {
  transition: opacity 0.15s ease;
}

.permission-content.is-locked {
  pointer-events: none;
  opacity: 0.68;
}

.disabled-summary-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.pending-count {
  color: var(--color-danger);
  font-size: 12px;
  font-weight: 500;
}

.disabled-summary {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-top: 6px;
}

.disabled-summary-text {
  min-width: 0;
  overflow: hidden;
  color: var(--color-text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.summary-actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;
}

.permission-tree-wrap {
  max-height: min(58vh, 540px);
  overflow: auto;
  padding: 4px 0;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-surface);
}

.tree-node {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  padding: 4px 8px 4px 0;
}

.tree-node-main {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.tree-node-name {
  min-width: 0;
  max-width: min(280px, 100%);
  overflow: hidden;
  color: var(--color-text);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree-node-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 3px 12px;
  min-width: 0;
  color: var(--color-text-secondary);
  font-size: 12px;
}

.tree-node-code,
.tree-node-path {
  display: block;
  max-width: min(360px, 64vw);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree-node-code {
  color: var(--color-info);
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
}

.tree-node-code.is-empty {
  color: var(--color-text-secondary);
  font-family: inherit;
}

.tree-node.is-disabled .tree-node-name {
  color: var(--color-text-secondary);
}

.tree-node.is-pending-removal .tree-node-name {
  text-decoration: line-through;
}

.node-remove-button {
  height: 22px;
  padding: 0 2px;
  font-size: 12px;
}

.permission-tree-wrap :deep(.el-tree-node__content) {
  min-height: 46px;
  height: auto;
  padding-top: 3px;
  padding-bottom: 3px;
}

.permission-tree-wrap :deep(.el-tree-node__label) {
  display: flex;
  flex: 1;
  min-width: 0;
}

.permission-tree-wrap :deep(.el-checkbox) {
  flex: none;
}

.permission-dialog :deep(.el-dialog__title),
.role-dialog :deep(.el-dialog__title) {
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.permission-dialog :deep(.el-dialog__header),
.role-dialog :deep(.el-dialog__header) {
  padding-right: 44px;
}

@media (max-width: 680px) {
  .toolbar {
    align-items: stretch;
  }

  .search-input {
    flex-basis: 100%;
    width: 100%;
  }

  .toolbar > .el-button {
    width: 100%;
  }

  .role-card :deep(.el-card__body) {
    padding: 14px;
  }

  .disabled-summary {
    flex-direction: column;
  }

  .disabled-summary-text {
    width: 100%;
    white-space: normal;
  }

  .permission-tree-wrap {
    max-height: calc(88vh - 250px);
  }

  .tree-node-code,
  .tree-node-path {
    max-width: 68vw;
  }

  .role-dialog :deep(.el-form-item__label) {
    width: 100% !important;
    justify-content: flex-start;
    text-align: left;
  }

  .role-dialog :deep(.el-form-item__content) {
    margin-left: 0 !important;
  }
}
</style>
