<template>
  <el-menu
    :default-active="route.path"
    :collapse="collapsed"
    :router="true"
    class="platform-menu"
    @select="emit('navigate')"
  >
    <div v-if="!collapsed" class="nav-caption">平台导航</div>

    <el-menu-item index="/layout/dashboard">
      <el-icon><Odometer /></el-icon>
      <template #title>运行概览</template>
    </el-menu-item>

    <div v-if="!collapsed" class="nav-caption nav-caption-spaced">接入配置</div>
    <el-menu-item index="/layout/product">
      <el-icon><Box /></el-icon>
      <template #title>产品管理</template>
    </el-menu-item>
    <el-menu-item index="/layout/channel">
      <el-icon><Connection /></el-icon>
      <template #title>通道管理</template>
    </el-menu-item>

    <div v-if="!collapsed" class="nav-caption nav-caption-spaced">设备资产</div>
    <el-menu-item index="/layout/device">
      <el-icon><Cpu /></el-icon>
      <template #title>设备管理</template>
    </el-menu-item>
    <el-menu-item index="/layout/device/conn">
      <el-icon><Link /></el-icon>
      <template #title>设备连接</template>
    </el-menu-item>

    <div v-if="!collapsed" class="nav-caption nav-caption-spaced">运行监控</div>
    <el-menu-item index="/layout/runtime/state">
      <el-icon><Monitor /></el-icon>
      <template #title>实时状态</template>
    </el-menu-item>
    <el-menu-item index="/layout/telemetry">
      <el-icon><DataLine /></el-icon>
      <template #title>时序分析</template>
    </el-menu-item>
    <el-menu-item index="/layout/events">
      <el-icon><Bell /></el-icon>
      <template #title>事件中心</template>
    </el-menu-item>

    <div v-if="!collapsed" class="nav-caption nav-caption-spaced">数字孪生</div>
    <el-menu-item index="/layout/twin/scene">
      <el-icon><OfficeBuilding /></el-icon>
      <template #title>工厂场景建模</template>
    </el-menu-item>
    <el-menu-item index="/layout/twin/modeler">
      <el-icon><MagicStick /></el-icon>
      <template #title>PWM 模型工作台</template>
    </el-menu-item>

    <div v-if="!collapsed" class="nav-caption nav-caption-spaced">运维审计</div>
    <el-menu-item index="/layout/commands">
      <el-icon><Tickets /></el-icon>
      <template #title>指令记录</template>
    </el-menu-item>

    <template v-if="canManageSystem">
      <div v-if="!collapsed" class="nav-caption nav-caption-spaced">系统管理</div>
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
        <template #title>权限资源</template>
      </el-menu-item>
    </template>
  </el-menu>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'
import {
  Box,
  Bell,
  Connection,
  Cpu,
  DataLine,
  Grid,
  Link,
  Lock,
  MagicStick,
  Monitor,
  Odometer,
  OfficeBuilding,
  Tickets,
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
  background: transparent;
}

.platform-menu:not(.el-menu--collapse) {
  width: 100%;
}

.nav-caption {
  padding: 6px 20px 10px;
  color: #64748b;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0;
}

.nav-caption-spaced {
  margin-top: 14px;
}

.platform-menu :deep(.el-menu-item),
.platform-menu :deep(.el-sub-menu__title) {
  position: relative;
  height: 42px;
  margin: 3px 10px;
  border-radius: 6px;
  color: #526174;
  line-height: 42px;
}

.platform-menu :deep(.el-menu-item:hover),
.platform-menu :deep(.el-sub-menu__title:hover) {
  background: #f1f7f5;
  color: var(--color-text);
}

.platform-menu :deep(.el-menu-item.is-active) {
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-weight: 600;
}

.platform-menu :deep(.el-menu-item.is-active)::before {
  position: absolute;
  left: 0;
  width: 3px;
  height: 18px;
  border-radius: 0 3px 3px 0;
  background: var(--color-primary);
  content: '';
}

.platform-menu :deep(.el-sub-menu .el-menu-item) {
  min-width: 0;
  padding-left: 48px !important;
  background: transparent;
}

.platform-menu :deep(.el-sub-menu .el-menu-item:hover) {
  background: #f1f7f5;
}

.platform-menu :deep(.el-sub-menu .el-menu-item.is-active) {
  background: var(--color-primary-soft);
}

.platform-menu.el-menu--collapse :deep(.el-menu-item),
.platform-menu.el-menu--collapse :deep(.el-sub-menu__title) {
  justify-content: center;
  margin-right: 8px;
  margin-left: 8px;
  padding: 0 !important;
}
</style>
