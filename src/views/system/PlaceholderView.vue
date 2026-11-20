<template>
  <section class="placeholder-page">
    <div class="placeholder-panel">
      <el-icon :size="34"><Grid /></el-icon>
      <h2>{{ title }}</h2>
      <p>{{ description }}</p>
      <div class="status-row">
        <el-tag type="info" effect="plain">路由已就绪</el-tag>
        <el-tag type="warning" effect="plain">页面待实现</el-tag>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { Grid } from '@element-plus/icons-vue'

withDefaults(
  defineProps<{
    title: string
    description?: string
  }>(),
  {
    description: '该模块的页面与数据接入将在后续批次完成。'
  }
)
</script>

<style scoped>
.placeholder-page {
  min-height: calc(100vh - 112px);
  display: grid;
  place-items: center;
}

.placeholder-panel {
  width: min(520px, 100%);
  padding: 36px;
  border: 1px dashed #cbd5e1;
  border-radius: 8px;
  background: #fff;
  color: #334155;
  text-align: center;
}

.placeholder-panel h2 {
  margin: 14px 0 8px;
  font-size: 20px;
}

.placeholder-panel p {
  margin: 0;
  color: #64748b;
  line-height: 1.7;
}

.status-row {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-top: 20px;
}
</style>
