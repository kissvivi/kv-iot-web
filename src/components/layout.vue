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
        <strong class="brand" aria-label="KV-IOT">
          <span class="brand-mark">KV</span>
          <span class="brand-word">IOT</span>
        </strong>
        <span class="divider" />
        <span class="context-title">{{ sectionTitle }}</span>
      </div>

      <div class="header-right">
        <AgentAssistant />
        <el-dropdown trigger="click">
          <button class="user-menu" type="button" aria-label="打开用户菜单">
            <span class="user-avatar">{{ userInitial }}</span>
            <span class="username">{{ username }}</span>
            <el-icon class="user-arrow"><ArrowDown /></el-icon>
          </button>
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
      <div class="mobile-brand">
        <span class="brand-mark">KV</span>
        <span class="brand-word">IOT</span>
      </div>
      <Lefter @navigate="mobileNavigationOpen = false" />
    </el-drawer>
  </el-container>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { ArrowDown, Expand, Fold, Menu as MenuIcon } from '@element-plus/icons-vue'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'
import Lefter from './lefter.vue'
import AgentAssistant from './agent/AgentAssistant.vue'

const route = useRoute()
const router = useRouter()
const store = useStore()
const isMobile = ref(window.innerWidth < 768)
const sidebarCollapsed = ref(window.innerWidth < 1280)
const mobileNavigationOpen = ref(false)

const username = computed(() => store.getters.getUsername || '用户')
const userInitial = computed(() => username.value.slice(0, 1).toUpperCase())
const asideWidth = computed(() => (sidebarCollapsed.value ? '64px' : '224px'))
const sectionTitle = computed(() => {
  return typeof route.meta.section === 'string' ? route.meta.section : '物联网平台'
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
  background:
    linear-gradient(180deg, #f8fbfd 0%, var(--color-bg) 240px);
}

.platform-header {
  height: 60px;
  padding: 0 24px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text);
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(10px);
}

.header-left,
.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}

.nav-toggle {
  color: #475569;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  letter-spacing: 0;
}

.brand-mark {
  color: var(--color-primary);
  font-size: 17px;
  font-weight: 800;
}

.brand-word {
  color: var(--color-text);
  font-size: 17px;
  font-weight: 700;
}

.divider {
  width: 1px;
  height: 16px;
  background: var(--color-border);
}

.context-title {
  color: var(--color-text-secondary);
  font-size: 13px;
  font-weight: 500;
}

.user-menu {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px 4px 4px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--color-text);
  cursor: pointer;
}

.user-menu:hover {
  border-color: var(--color-border);
  background: var(--color-surface-muted);
}

.user-avatar {
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  border-radius: 50%;
  background: var(--color-primary-soft);
  color: var(--color-primary);
  font-size: 12px;
  font-weight: 700;
}

.username {
  max-width: 120px;
  overflow: hidden;
  font-size: 13px;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-arrow {
  color: var(--color-text-secondary);
  font-size: 12px;
}

.body {
  min-height: 0;
  height: calc(100dvh - 60px);
}

.sidebar {
  flex: none;
  overflow-y: auto;
  border-right: 1px solid var(--color-border);
  background: rgba(255, 255, 255, 0.78);
  transition: width 0.18s ease;
}

.main {
  min-width: 0;
  overflow: auto;
  padding: 24px;
  background: transparent;
}

.mobile-brand {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px 20px 18px;
  border-bottom: 1px solid var(--color-border);
  margin-bottom: 10px;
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
    padding: 0 16px;
  }

  .main {
    padding: 16px;
  }
}

@media (max-width: 680px) {
  .context-title,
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
  padding: 16px 0;
  overflow: hidden;
  background: #f8fbfc;
}
</style>
