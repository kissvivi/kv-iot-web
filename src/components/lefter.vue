<template>
  <el-menu
    :default-active="route.path"
    :collapse="collapsed"
    :router="true"
    class="platform-menu"
    @select="emit('navigate')"
  >
    <el-menu-item index="/layout/dashboard">
      <el-icon><Odometer /></el-icon>
      <template #title>运行概览</template>
    </el-menu-item>

    <el-sub-menu index="product-center">
      <template #title>
        <el-icon><Box /></el-icon>
        <span>产品中心</span>
      </template>
      <el-menu-item index="/layout/product">产品管理</el-menu-item>
    </el-sub-menu>

    <el-sub-menu index="channel-center">
      <template #title>
        <el-icon><Connection /></el-icon>
        <span>通道中心</span>
      </template>
      <el-menu-item index="/layout/channel">通道管理</el-menu-item>
    </el-sub-menu>

    <el-sub-menu index="device-center">
      <template #title>
        <el-icon><Cpu /></el-icon>
        <span>设备中心</span>
      </template>
      <el-menu-item index="/layout/device">设备管理</el-menu-item>
      <el-menu-item index="/layout/device/conn">设备连接</el-menu-item>
    </el-sub-menu>

    <el-sub-menu index="data-runtime">
      <template #title>
        <el-icon><DataLine /></el-icon>
        <span>数据与运行</span>
      </template>
      <el-menu-item index="/layout/runtime/state">实时状态</el-menu-item>
      <el-menu-item index="/layout/telemetry">时序分析</el-menu-item>
      <el-menu-item index="/layout/commands">指令记录</el-menu-item>
      <el-menu-item index="/layout/events">事件中心</el-menu-item>
    </el-sub-menu>

    <el-sub-menu v-if="canManageSystem" index="system-management">
      <template #title>
        <el-icon><Setting /></el-icon>
        <span>系统管理</span>
      </template>
      <el-menu-item index="/layout/system/user">
        <el-icon><User /></el-icon>
        <template #title>用户管理</template>
      </el-menu-item>
      <el-menu-item index="/layout/system/role">
        <el-icon><Lock /></el-icon>
        <template #title>角色与权限</template>
      </el-menu-item>
      <el-menu-item index="/layout/system/module">
        <el-icon><Grid /></el-icon>
        <template #title>模块资源</template>
      </el-menu-item>
    </el-sub-menu>
  </el-menu>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'
import {
  Box,
  Connection,
  Cpu,
  DataLine,
  Grid,
  Lock,
  Odometer,
  Setting,
  User
} from '@element-plus/icons-vue'

withDefaults(
  defineProps<{
    collapsed?: boolean
  }>(),
  {
    collapsed: false
  }
)

const emit = defineEmits<{
  navigate: []
}>()

const route = useRoute()
const store = useStore()
const canManageSystem = computed(() => store.getters.can('system:manage'))
</script>

<style scoped>
.platform-menu {
  width: 100%;
  min-height: 100%;
  border-right: 0;
}

.platform-menu:not(.el-menu--collapse) {
  width: 100%;
}
</style>
