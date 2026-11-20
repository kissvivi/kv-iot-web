<template>
  <el-drawer
    v-model="visible"
    :title="editing ? '编辑产品' : '新建产品'"
    size="min(520px, 94vw)"
    destroy-on-close
    @closed="handleClosed"
  >
    <el-form
      ref="formRef"
      :model="form"
      :rules="rules"
      label-position="top"
      class="product-form"
    >
      <el-form-item label="产品名称" prop="name">
        <el-input
          v-model="form.name"
          maxlength="64"
          show-word-limit
          placeholder="请输入产品名称"
        />
      </el-form-item>

      <el-form-item label="产品标识" prop="product_key">
        <el-input
          v-model="form.product_key"
          :disabled="editing"
          maxlength="64"
          placeholder="例如 sensor_gateway_v1"
        />
      </el-form-item>

      <el-form-item label="默认通道 ID" prop="channel_id">
        <el-input
          v-model="form.channel_id"
          maxlength="64"
          placeholder="可选，设备接入时也可单独指定"
        />
      </el-form-item>

      <el-form-item label="产品描述" prop="desc">
        <el-input
          v-model="form.desc"
          type="textarea"
          :rows="4"
          maxlength="500"
          show-word-limit
          placeholder="请输入产品描述"
        />
      </el-form-item>

      <el-alert
        v-if="errorMessage"
        :title="errorMessage"
        type="error"
        :closable="false"
        show-icon
      />
    </el-form>

    <div class="drawer-actions">
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="submit">
        {{ editing ? '保存修改' : '创建产品' }}
      </el-button>
    </div>
  </el-drawer>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import productApi from '../../../services/api/product'
import { getErrorMessage, getProductId, isApiSuccess } from '../types'
import type { ProductFormState, ProductRecord } from '../types'

const props = defineProps<{
  modelValue: boolean
  product?: ProductRecord | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  saved: [product: ProductRecord]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const editing = computed(() => getProductId(props.product) > 0)
const formRef = ref<FormInstance>()
const saving = ref(false)
const errorMessage = ref('')

const form = reactive<ProductFormState>({
  name: '',
  product_key: '',
  channel_id: '',
  desc: ''
})

const rules: FormRules = {
  name: [{ required: true, message: '请输入产品名称', trigger: 'blur' }],
  product_key: [
    { required: true, message: '请输入产品标识', trigger: 'blur' },
    {
      pattern: /^[A-Za-z0-9][A-Za-z0-9_-]*$/,
      message: '仅支持字母、数字、下划线和短横线',
      trigger: 'blur'
    }
  ]
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return
    errorMessage.value = ''
    form.name = props.product?.name ?? ''
    form.product_key = props.product?.product_key ?? ''
    form.channel_id = props.product?.channel_id ?? ''
    form.desc = props.product?.desc ?? ''
  }
)

async function submit() {
  errorMessage.value = ''
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  saving.value = true
  try {
    const payload = {
      name: form.name.trim(),
      product_key: form.product_key.trim(),
      channel_id: form.channel_id.trim(),
      desc: form.desc.trim()
    }

    if (editing.value && props.product) {
      const productId = getProductId(props.product)
      const response = await productApi.updateProduct(productId, {
        name: payload.name,
        channel_id: payload.channel_id,
        desc: payload.desc
      })
      if (!isApiSuccess(response)) {
        throw new Error(response?.msg || '更新产品失败')
      }
      ElMessage.success('产品已更新')
      emit('saved', {
        ...props.product,
        ...payload
      })
    } else {
      const response = await productApi.createProduct(payload)
      if (!isApiSuccess(response)) {
        throw new Error(response?.msg || '创建产品失败')
      }
      ElMessage.success('产品已创建')
      emit('saved', response.data)
    }

    visible.value = false
  } catch (error) {
    errorMessage.value = getErrorMessage(error, '保存产品失败')
  } finally {
    saving.value = false
  }
}

function handleClosed() {
  formRef.value?.clearValidate()
  errorMessage.value = ''
}
</script>

<style scoped>
.product-form {
  padding-right: 4px;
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
</style>
