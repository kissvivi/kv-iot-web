<template>
  <section class="system-page">
    <PageHeader
      title="模块资源"
      description="维护权限模块、资源路径和父级关系"
    >
      <template #actions>
        <el-button type="primary" @click="openCreateDialog">添加模块</el-button>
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
          <el-button link type="primary" @click="loadModules">重新加载</el-button>
        </template>
      </el-alert>
      <div class="toolbar">
        <el-input
          v-model="keyword"
          clearable
          placeholder="搜索模块名称、编码或路径"
          class="search-input"
        />
        <el-button @click="loadModules">刷新</el-button>
      </div>

      <el-table v-loading="loading" :data="filteredModules" stripe>
        <el-table-column prop="name" label="模块名称" min-width="160" />
        <el-table-column prop="code" label="权限编码" min-width="180" />
        <el-table-column prop="uri" label="资源路径" min-width="220" show-overflow-tooltip />
        <el-table-column label="父级模块" min-width="150">
          <template #default="{ row }">{{ parentName(row.parent_id) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.enable === 1 ? 'success' : 'info'" effect="plain">
              {{ row.enable === 1 ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="150" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEditDialog(row)">编辑</el-button>
            <el-button link type="danger" @click="deleteModule(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog
      v-model="dialogVisible"
      :title="editingId ? '编辑模块' : '添加模块'"
      width="min(560px, 94vw)"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="模块名称" prop="name">
          <el-input v-model.trim="form.name" />
        </el-form-item>
        <el-form-item label="权限编码" prop="code">
          <el-input v-model.trim="form.code" placeholder="例如 product:read" />
        </el-form-item>
        <el-form-item label="资源路径" prop="uri">
          <el-input v-model.trim="form.uri" placeholder="/layout/product" />
        </el-form-item>
        <el-form-item label="父级模块">
          <el-select v-model="form.parent_id" clearable placeholder="顶级模块" class="full-width">
            <el-option
              v-for="module in parentOptions"
              :key="module.id"
              :label="module.name"
              :value="module.id"
            />
          </el-select>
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
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import moduleApi from '../../../services/api/system/module'
import type { Module } from '../../../services/api/system/types'
import PageHeader from '../../../components/PageHeader.vue'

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
const loadError = ref('')
const keyword = ref('')
const dialogVisible = ref(false)
const editingId = ref<number | null>(null)
const formRef = ref<FormInstance>()
const form = ref<ModuleForm>(createEmptyForm())

const rules: FormRules = {
  name: [{ required: true, message: '请输入模块名称', trigger: 'blur' }],
  code: [{ required: true, message: '请输入权限编码', trigger: 'blur' }],
  uri: [{ required: true, message: '请输入资源路径', trigger: 'blur' }]
}

const filteredModules = computed(() => {
  const query = keyword.value.trim().toLowerCase()
  if (!query) return modules.value
  return modules.value.filter((module) =>
    `${module.name} ${module.code} ${module.uri}`.toLowerCase().includes(query)
  )
})

const parentOptions = computed(() =>
  modules.value.filter((module) => module.id !== editingId.value)
)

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

function parentName(parentId: number): string {
  if (!parentId) return '顶级模块'
  return modules.value.find((module) => module.id === parentId)?.name || '-'
}

async function loadModules(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    const response = await moduleApi.getAllModules()
    if (response.code !== 0) {
      throw new Error(response.msg || '获取模块列表失败')
    }
    modules.value = response.data || []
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

function openEditDialog(module: Module): void {
  editingId.value = module.id
  form.value = {
    name: module.name,
    uri: module.uri,
    code: module.code,
    parent_id: module.parent_id || 0,
    enable: module.enable
  }
  dialogVisible.value = true
}

async function submitForm(): Promise<void> {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  const parent = modules.value.find((module) => module.id === form.value.parent_id)
  const payload = {
    name: form.value.name,
    uri: form.value.uri,
    code: form.value.code,
    parent_id: parent?.id || 0,
    parent_code: parent?.parent_code || 0,
    enable: form.value.enable
  }

  saving.value = true
  try {
    const response = editingId.value
      ? await moduleApi.updateModule(editingId.value, payload)
      : await moduleApi.createModule(payload)
    if (response.code !== 0) {
      throw new Error(response.msg || '保存模块失败')
    }
    ElMessage.success(editingId.value ? '模块已更新' : '模块已创建')
    dialogVisible.value = false
    await loadModules()
  } catch (error) {
    ElMessage.error(errorMessage(error))
  } finally {
    saving.value = false
  }
}

async function deleteModule(module: Module): Promise<void> {
  try {
    await ElMessageBox.confirm(
      `确定删除模块「${module.name}」吗？相关角色权限也会被清理。`,
      '删除模块',
      {
        type: 'warning',
        confirmButtonText: '删除',
        cancelButtonText: '取消'
      }
    )
    const response = await moduleApi.deleteModule(module.id)
    if (response.code !== 0) {
      throw new Error(response.msg || '删除模块失败')
    }
    ElMessage.success('模块已删除')
    await loadModules()
  } catch (error) {
    if (error === 'cancel' || error === 'close') return
    ElMessage.error(errorMessage(error))
  }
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

.page-alert {
  margin-bottom: 16px;
}

.toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}

.search-input {
  width: 320px;
}

.full-width {
  width: 100%;
}
</style>
