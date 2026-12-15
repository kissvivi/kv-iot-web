<template>
  <section class="system-page">
    <PageHeader
      title="权限资源"
      description="以资源树维护权限码、资源路径和上下级关系"
    >
      <template #actions>
        <el-button type="primary" :icon="Plus" @click="openCreateDialog">
          添加资源
        </el-button>
      </template>
    </PageHeader>

    <el-card shadow="never" class="resource-card">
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
            @click="loadModules"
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
          placeholder="搜索资源名称、权限码或路径"
          class="search-input"
          aria-label="搜索权限资源"
        />
        <div class="toolbar-actions">
          <span class="resource-count">{{ toolbarSummary }}</span>
          <el-button :icon="Refresh" :loading="loading" @click="loadModules">
            刷新
          </el-button>
        </div>
      </div>

      <el-table
        v-loading="loading"
        :data="filteredModules"
        row-key="id"
        default-expand-all
        :tree-props="{ children: 'children' }"
        class="resource-table"
      >
        <el-table-column label="资源名称" min-width="220">
          <template #default="{ row }">
            <div class="resource-name">
              <span class="resource-title">{{ row.name }}</span>
              <el-tag
                v-if="row.parent_id === 0"
                size="small"
                type="info"
                effect="plain"
              >
                顶级
              </el-tag>
              <el-tag
                v-if="row.code === 'system:manage'"
                size="small"
                type="warning"
                effect="plain"
              >
                系统保留
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="code" label="权限码" min-width="180">
          <template #default="{ row }">
            <span class="code-text">{{ row.code || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column
          prop="uri"
          label="资源路径"
          min-width="220"
          show-overflow-tooltip
        >
          <template #default="{ row }">
            <span class="path-text">{{ row.uri || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="上级资源" min-width="150">
          <template #default="{ row }">
            <span
              class="parent-cell"
              :class="{ 'missing-parent': row.parent_id !== 0 && !findModule(row.parent_id) }"
            >
              {{ parentLabel(row.parent_id) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.enable === 1 ? 'success' : 'info'" effect="plain">
              {{ row.enable === 1 ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="154" fixed="right" align="right">
          <template #default="{ row }">
            <div class="operation-actions">
              <el-button
                link
                type="primary"
                :icon="EditPen"
                :disabled="saving || deletingId !== null"
                aria-label="编辑权限资源"
                @click="openEditDialog(row)"
              >
                编辑
              </el-button>
              <el-button
                link
                type="danger"
                :icon="Delete"
                :loading="deletingId === row.id"
                :disabled="
                  saving ||
                  row.code === 'system:manage' ||
                  (deletingId !== null && deletingId !== row.id)
                "
                aria-label="删除权限资源"
                @click="deleteModule(row)"
              >
                删除
              </el-button>
            </div>
          </template>
        </el-table-column>

        <template #empty>
          <el-empty :description="emptyDescription" :image-size="72">
            <el-button
              v-if="hasNoSearchMatch && !loadError"
              link
              type="primary"
              :icon="Close"
              @click="clearSearch"
            >
              清空搜索
            </el-button>
            <el-button
              v-else-if="!loadError"
              type="primary"
              plain
              :icon="Plus"
              @click="openCreateDialog"
            >
              添加资源
            </el-button>
          </el-empty>
        </template>
      </el-table>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '编辑权限资源' : '添加权限资源'"
      width="min(620px, 94vw)"
      destroy-on-close
      :close-on-click-modal="!saving"
      :close-on-press-escape="!saving"
      :show-close="!saving"
      @closed="resetDialog"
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
        label-position="top"
      >
        <el-form-item label="资源名称" prop="name">
          <el-input
            v-model.trim="form.name"
            maxlength="100"
            clearable
            placeholder="例如 设备管理"
          />
        </el-form-item>
        <el-form-item label="权限码" prop="code">
          <el-input
            v-model.trim="form.code"
            maxlength="128"
            clearable
            placeholder="例如 device:read"
          />
        </el-form-item>
        <el-form-item label="资源路径" prop="uri">
          <el-input
            v-model.trim="form.uri"
            maxlength="255"
            clearable
            placeholder="例如 /layout/device"
          />
        </el-form-item>
        <el-form-item label="上级资源" prop="parent_id">
          <el-select
            v-model="form.parent_id"
            filterable
            class="full-width"
            placeholder="选择上级资源"
          >
            <el-option label="顶级资源（无父级）" :value="0" />
            <el-option
              v-for="option in parentOptions"
              :key="option.id"
              :label="option.label"
              :value="option.id"
            >
              <div class="parent-option">
                <span
                  class="parent-option-name"
                  :style="{ paddingLeft: `${option.depth * 16}px` }"
                >
                  {{ option.name }}
                </span>
                <span class="parent-option-code">{{ option.code }}</span>
              </div>
            </el-option>
          </el-select>
          <div class="form-hint">{{ parentSelectionHint }}</div>
        </el-form-item>
        <el-form-item label="启停状态">
          <el-switch
            v-model="form.enable"
            :active-value="1"
            :inactive-value="0"
            active-text="启用"
            inactive-text="停用"
          />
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
          保存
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
  Check,
  Close,
  Delete,
  EditPen,
  Plus,
  Refresh,
  Search
} from '@element-plus/icons-vue'
import moduleApi from '../../../services/api/system/module'
import type { Module } from '../../../services/api/system/types'
import PageHeader from '../../../components/PageHeader.vue'

interface ModuleTreeNode extends Module {
  children?: ModuleTreeNode[]
}

interface ParentOption {
  id: number
  name: string
  code: string
  depth: number
  label: string
}

interface ModuleForm {
  name: string
  uri: string
  code: string
  parent_id: number
  enable: number
}

const modules = ref<Module[]>([])
const loading = ref(false)
const saving = ref(false)
const deletingId = ref<number | null>(null)
const loadError = ref('')
const formError = ref('')
const keyword = ref('')
const dialogVisible = ref(false)
const editingId = ref<number | null>(null)
const formRef = ref<FormInstance>()
const form = ref<ModuleForm>(createEmptyForm())

const rules: FormRules = {
  name: [
    {
      validator: (_rule, value: string, callback) => {
        if (!value?.trim()) {
          callback(new Error('请输入资源名称'))
          return
        }
        callback()
      },
      trigger: ['blur', 'change']
    }
  ],
  code: [
    {
      validator: (_rule, value: string, callback) => {
        if (!value?.trim()) {
          callback(new Error('请输入权限码'))
          return
        }
        callback()
      },
      trigger: ['blur', 'change']
    }
  ],
  uri: [
    {
      validator: (_rule, value: string, callback) => {
        if (!value?.trim()) {
          callback(new Error('请输入资源路径'))
          return
        }
        callback()
      },
      trigger: ['blur', 'change']
    }
  ]
}

const moduleTree = computed(() => buildModuleTree(modules.value))

const filteredModules = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  if (!query) return moduleTree.value
  return filterModuleTree(moduleTree.value, query)
})

const parentOptions = computed(() => {
  const excludedIds = getExcludedParentIds(editingId.value)
  return flattenParentOptions(moduleTree.value, excludedIds)
})

const parentSelectionHint = computed(() => {
  if (form.value.parent_id === 0) {
    return '当前为顶级资源，不归属于其他资源'
  }
  const path = parentPath(form.value.parent_id)
  return path ? `上级路径：${path}` : '所选上级资源不存在，请重新选择'
})

const disabledCount = computed(
  () => modules.value.filter((module) => module.enable !== 1).length
)

const toolbarSummary = computed(() => {
  const base = `${modules.value.length} 个资源`
  return disabledCount.value ? `${base} · ${disabledCount.value} 个停用` : base
})

const hasNoSearchMatch = computed(
  () =>
    Boolean(keyword.value.trim()) &&
    filteredModules.value.length === 0 &&
    modules.value.length > 0
)

const emptyDescription = computed(() => {
  if (loadError.value && modules.value.length === 0) return '权限资源加载失败'
  if (keyword.value.trim()) return '没有匹配的权限资源'
  return '暂无权限资源'
})

function createEmptyForm(): ModuleForm {
  return {
    name: '',
    uri: '',
    code: '',
    parent_id: 0,
    enable: 1
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '请求失败，请稍后重试'
}

function findModule(id: number): Module | undefined {
  return modules.value.find((module) => module.id === id)
}

function parentLabel(parentId: number): string {
  if (parentId === 0) return '顶级资源'
  return findModule(parentId)?.name || '上级资源不存在'
}

function parentPath(parentId: number): string {
  const byId = new Map(modules.value.map((module) => [module.id, module]))
  const path: string[] = []
  const visited = new Set<number>()
  let currentId = parentId

  while (currentId > 0 && !visited.has(currentId)) {
    visited.add(currentId)
    const current = byId.get(currentId)
    if (!current) break
    path.unshift(current.name)
    currentId = current.parent_id || 0
  }

  return path.join(' / ')
}

function sortModules(items: Module[]): Module[] {
  return [...items].sort(
    (left, right) =>
      left.name.localeCompare(right.name, 'zh-CN') || left.id - right.id
  )
}

function buildModuleTree(source: Module[]): ModuleTreeNode[] {
  const byId = new Map(source.map((module) => [module.id, module]))
  const childrenByParent = new Map<number, Module[]>()

  source.forEach((module) => {
    const parentId = module.parent_id || 0
    if (
      parentId > 0 &&
      parentId !== module.id &&
      byId.has(parentId)
    ) {
      const children = childrenByParent.get(parentId) || []
      children.push(module)
      childrenByParent.set(parentId, children)
    }
  })

  const visited = new Set<number>()
  const createNode = (module: Module): ModuleTreeNode | null => {
    if (visited.has(module.id)) return null
    visited.add(module.id)

    const children = sortModules(childrenByParent.get(module.id) || [])
      .map(createNode)
      .filter((node): node is ModuleTreeNode => node !== null)
    const node: ModuleTreeNode = { ...module }
    if (children.length) node.children = children
    return node
  }

  const rootModules = sortModules(
    source.filter((module) => {
      const parentId = module.parent_id || 0
      return (
        parentId === 0 ||
        parentId === module.id ||
        !byId.has(parentId)
      )
    })
  )
  const roots = rootModules
    .map(createNode)
    .filter((node): node is ModuleTreeNode => node !== null)

  sortModules(source).forEach((module) => {
    if (visited.has(module.id)) return
    const node = createNode(module)
    if (node) roots.push(node)
  })

  return roots
}

function filterModuleTree(
  nodes: ModuleTreeNode[],
  query: string
): ModuleTreeNode[] {
  return nodes.reduce<ModuleTreeNode[]>((result, node) => {
    const selfMatched = `${node.name} ${node.code} ${node.uri}`
      .toLowerCase()
      .includes(query)
    if (selfMatched) {
      result.push({ ...node })
      return result
    }

    const matchedChildren = filterModuleTree(node.children || [], query)
    if (matchedChildren.length) {
      result.push({ ...node, children: matchedChildren })
    }
    return result
  }, [])
}

function getExcludedParentIds(currentId: number | null): Set<number> {
  const excluded = new Set<number>()
  if (!currentId) return excluded

  excluded.add(currentId)
  const childrenByParent = new Map<number, Module[]>()
  modules.value.forEach((module) => {
    const parentId = module.parent_id || 0
    if (!parentId) return
    const children = childrenByParent.get(parentId) || []
    children.push(module)
    childrenByParent.set(parentId, children)
  })

  const queue = [currentId]
  while (queue.length) {
    const parentId = queue.shift() as number
    const children = childrenByParent.get(parentId) || []
    children.forEach((child) => {
      if (excluded.has(child.id)) return
      excluded.add(child.id)
      queue.push(child.id)
    })
  }

  return excluded
}

function flattenParentOptions(
  nodes: ModuleTreeNode[],
  excludedIds: Set<number>,
  depth = 0,
  result: ParentOption[] = []
): ParentOption[] {
  nodes.forEach((node) => {
    if (excludedIds.has(node.id)) return
    result.push({
      id: node.id,
      name: node.name,
      code: node.code,
      depth,
      label: `${'　'.repeat(depth)}${node.name}`
    })
    if (node.children?.length) {
      flattenParentOptions(node.children, excludedIds, depth + 1, result)
    }
  })
  return result
}

async function loadModules(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const response = await moduleApi.getAllModules()
    if (response.code !== 0) {
      throw new Error(response.msg || '获取模块列表失败')
    }
    modules.value = Array.isArray(response.data) ? response.data : []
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

function openEditDialog(module: Module): void {
  editingId.value = module.id
  const excludedIds = getExcludedParentIds(module.id)
  const parentId =
    module.parent_id &&
    findModule(module.parent_id) &&
    !excludedIds.has(module.parent_id)
      ? module.parent_id
      : 0
  form.value = {
    name: module.name,
    uri: module.uri,
    code: module.code,
    parent_id: parentId,
    enable: module.enable === 1 ? 1 : 0
  }
  formError.value = ''
  dialogVisible.value = true
  void nextTick(() => formRef.value?.clearValidate())
}

async function submitForm(): Promise<void> {
  formError.value = ''
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  const parentId = form.value.parent_id || 0
  const excludedIds = getExcludedParentIds(editingId.value)
  if (parentId > 0 && excludedIds.has(parentId)) {
    formError.value = '上级资源不能是当前资源或其下级资源'
    return
  }

  const parent = parentId ? findModule(parentId) : undefined
  if (parentId > 0 && !parent) {
    formError.value = '所选上级资源不存在，请重新选择'
    return
  }

  const payload = {
    name: form.value.name.trim(),
    uri: form.value.uri.trim(),
    code: form.value.code.trim(),
    parent_id: parentId,
    parent_code: parent?.parent_code ?? 0,
    enable: form.value.enable
  }

  saving.value = true
  try {
    const response = editingId.value
      ? await moduleApi.updateModule(editingId.value, payload)
      : await moduleApi.createModule(payload)
    if (response.code !== 0) {
      throw new Error(response.msg || '保存权限资源失败')
    }
    ElMessage.success(editingId.value ? '权限资源已更新' : '权限资源已创建')
    dialogVisible.value = false
    await loadModules()
  } catch (error) {
    formError.value = errorMessage(error)
  } finally {
    saving.value = false
  }
}

async function deleteModule(module: Module): Promise<void> {
  const childCount = modules.value.filter(
    (item) => item.parent_id === module.id
  ).length
  if (childCount > 0) {
    ElMessage.warning(`该资源还有 ${childCount} 个直接下级资源，请先迁移或删除下级资源`)
    return
  }

  try {
    await ElMessageBox.confirm(
      `确定删除权限资源「${module.name}」吗？相关角色权限也会被清理。`,
      '删除权限资源',
      {
        type: 'warning',
        confirmButtonText: '删除',
        cancelButtonText: '取消'
      }
    )
  } catch {
    return
  }

  deletingId.value = module.id
  try {
    const response = await moduleApi.deleteModule(module.id)
    if (response.code !== 0) {
      throw new Error(response.msg || '删除权限资源失败')
    }
    ElMessage.success('权限资源已删除')
    await loadModules()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    deletingId.value = null
  }
}

function clearSearch(): void {
  keyword.value = ''
}

function resetDialog(): void {
  formRef.value?.clearValidate()
  formError.value = ''
  editingId.value = null
  form.value = createEmptyForm()
}

onMounted(() => {
  void loadModules()
})
</script>

<style scoped>
.system-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.resource-card :deep(.el-card__body) {
  padding: 20px;
}

.page-alert {
  margin-bottom: 16px;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
}

.search-input {
  flex: 1 1 320px;
  width: min(380px, 100%);
  max-width: 380px;
}

.toolbar-actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 12px;
}

.resource-count {
  color: #64748b;
  font-size: 13px;
  white-space: nowrap;
}

.resource-table {
  width: 100%;
}

.resource-name {
  display: flex;
  min-width: 0;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.resource-title {
  min-width: 0;
  color: #172033;
  font-weight: 500;
  overflow-wrap: anywhere;
}

.code-text {
  color: #334155;
  font-family: Consolas, Monaco, 'Courier New', monospace;
  font-size: 12px;
  overflow-wrap: anywhere;
}

.path-text {
  color: #475569;
  overflow-wrap: anywhere;
}

.parent-cell {
  color: #475569;
  overflow-wrap: anywhere;
}

.parent-cell.missing-parent {
  color: #d97706;
}

.operation-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  white-space: nowrap;
}

.operation-actions :deep(.el-button + .el-button) {
  margin-left: 8px;
}

.dialog-alert {
  margin-bottom: 16px;
}

.full-width {
  width: 100%;
}

.parent-option {
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.parent-option-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.parent-option-code {
  flex: none;
  color: #94a3b8;
  font-family: Consolas, Monaco, 'Courier New', monospace;
  font-size: 12px;
}

.form-hint {
  width: 100%;
  margin-top: 4px;
  color: #64748b;
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}

@media (max-width: 680px) {
  .resource-card :deep(.el-card__body) {
    padding: 14px;
  }

  .toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .search-input {
    flex-basis: auto;
    width: 100%;
    max-width: none;
  }

  .toolbar-actions {
    justify-content: space-between;
  }

  .operation-actions :deep(.el-button) {
    padding: 4px 2px;
  }

  .operation-actions :deep(.el-button + .el-button) {
    margin-left: 4px;
  }
}
</style>
