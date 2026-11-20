<template>
  <section class="forbidden-page">
    <el-result
      icon="warning"
      title="没有访问权限"
      sub-title="当前账号没有该模块的权限，请联系管理员分配角色或模块权限。"
    >
      <template #extra>
        <el-button @click="router.back()">返回上一页</el-button>
        <el-button type="primary" @click="router.push('/layout/dashboard')">
          返回运行概览
        </el-button>
      </template>
    </el-result>
  </section>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'

const router = useRouter()
</script>

<style scoped>
.forbidden-page {
  display: grid;
  min-height: calc(100dvh - 104px);
  place-items: center;
}
</style>
