<template>
  <el-container class="platform-shell">
    <el-header class="platform-header">
      <div class="header-left">
        <el-button
          link
          class="nav-toggle"
          :icon="isMobile ? MenuIcon : sidebarCollapsed ? Expand : Fold"
          :aria-label="isMobile ? '打开导航菜单' : sidebarCollapsed ? '展开侧栏' : '收起侧栏'"
          @click="toggleNavigation"
        />
        <el-button
          v-if="showBackButton"
          link
          :icon="ArrowLeft"
          class="back-button"
          aria-label="返回上一页"
          @click="back"
        />
        <strong class="brand">KV-IOT</strong>
        <span class="divider" />
        <span class="page-title">{{ pageTitle }}</span>
      </div>

      <div class="header-right">
        <span class="username">{{ username }}</span>
        <el-dropdown trigger="click">
          <el-button link :icon="UserFilled" aria-label="用户菜单" />
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item @click="logout">退出登录</el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </el-header>

    <el-container class="body">
      <el-aside v-if="!isMobile" :width="asideWidth" class="sidebar">
        <Lefter :collapsed="sidebarCollapsed" />
      </el-aside>
      <el-main class="main">
        <router-view v-slot="{ Component }">
          <transition name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </el-main>
    </el-container>

    <el-drawer
      v-model="mobileNavigationOpen"
      direction="ltr"
      size="260px"
      :with-header="false"
      class="mobile-nav-drawer"
    >
      <div class="mobile-brand">KV-IOT</div>
      <Lefter @navigate="mobileNavigationOpen = false" />
    </el-drawer>
  </el-container>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import {
  ArrowLeft,
  Expand,
  Fold,
  Menu as MenuIcon,
  UserFilled
} from '@element-plus/icons-vue'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'
import Lefter from './lefter.vue'

const route = useRoute()
const router = useRouter()
const store = useStore()
const isMobile = ref(window.innerWidth < 768)
const sidebarCollapsed = ref(window.innerWidth < 1280)
const mobileNavigationOpen = ref(false)

const username = computed(() => store.getters.getUsername || '用户')
const asideWidth = computed(() => (sidebarCollapsed.value ? '64px' : '216px'))
const showBackButton = computed(() =>
  ['productDetail', 'deviceDetail', 'channelDetail'].includes(String(route.name))
)
const pageTitle = computed(() => {
  return typeof route.meta.title === 'string' ? route.meta.title : '物联网平台'
})

function syncViewport(): void {
  const width = window.innerWidth
  isMobile.value = width < 768
  sidebarCollapsed.value = width < 1280
  if (!isMobile.value) {
    mobileNavigationOpen.value = false
  }
}

function toggleNavigation(): void {
  if (isMobile.value) {
    mobileNavigationOpen.value = true
    return
  }
  sidebarCollapsed.value = !sidebarCollapsed.value
}

function back(): void {
  if (window.history.length > 1) {
    router.back()
  } else {
    void router.push('/layout/dashboard')
  }
}

async function logout(): Promise<void> {
  try {
    await store.dispatch('logout')
    await router.replace('/')
    ElMessage.success('已退出登录')
  } catch (error) {
    ElMessage.error(error instanceof Error ? error.message : '退出登录失败')
  }
}

function handleAuthError(event: Event): void {
  const detail = (event as CustomEvent<{ status?: number; message?: string }>).detail
  if (detail?.status === 401) {
    store.commit('logout')
    ElMessage.warning('登录状态已过期，请重新登录')
    return
  }
  if (detail?.status === 403) {
    ElMessage.error(detail.message || '当前账号没有执行该操作的权限')
  }
}

watch(
  () => route.path,
  () => {
    mobileNavigationOpen.value = false
  }
)

onMounted(() => {
  store.commit('hydrateAuth')
  syncViewport()
  window.addEventListener('resize', syncViewport)
  window.addEventListener('kv-auth-error', handleAuthError)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', syncViewport)
  window.removeEventListener('kv-auth-error', handleAuthError)
})
</script>

<style scoped>
.platform-shell {
  height: 100dvh;
  overflow: hidden;
  background: #f5f7fa;
}

.platform-header {
  height: 56px;
  padding: 0 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #fff;
  background: #1f2d3d;
}

.header-left,
.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.nav-toggle,
.back-button {
  color: #cbd5e1;
}

.brand {
  font-size: 16px;
  letter-spacing: 0.4px;
}

.divider {
  width: 1px;
  height: 18px;
  background: rgba(255, 255, 255, 0.22);
}

.page-title,
.username {
  color: #dbe4ee;
  font-size: 14px;
}

.body {
  min-height: 0;
  height: calc(100dvh - 56px);
}

.sidebar {
  flex: none;
  overflow-y: auto;
  background: #fff;
  transition: width 0.18s ease;
}

.main {
  min-width: 0;
  overflow: auto;
  padding: 24px;
  background: #f5f7fa;
}

.mobile-brand {
  padding: 4px 20px 20px;
  color: #1f2d3d;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.4px;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.16s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@media (max-width: 900px) {
  .platform-header {
    padding: 0 12px;
  }

  .main {
    padding: 16px;
  }
}

@media (max-width: 680px) {
  .page-title,
  .divider,
  .username {
    display: none;
  }

  .header-left,
  .header-right {
    gap: 8px;
  }
}
</style>

<style>
.mobile-nav-drawer .el-drawer__body {
  padding: 18px 0;
  overflow: hidden;
}
</style>
