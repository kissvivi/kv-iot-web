import { createRouter, createWebHashHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import Layout from '../components/layout.vue'
import {
  clearAuthStorage,
  decodeAuthClaims,
  hasPermission,
  isTokenExpired
} from '../utils/auth'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'login',
    component: () => import('../views/Login.vue'),
    meta: {
      title: '登录',
      requiresAuth: false
    }
  },
  {
    path: '/mobile/device/:id',
    alias: ['/m/device/:id'],
    name: 'deviceMobile',
    component: () => import('../views/device/mobile.vue'),
    meta: {
      title: '设备控制',
      requiresAuth: false
    }
  },
  {
    path: '/layout',
    component: Layout,
    redirect: '/layout/dashboard',
    meta: {
      requiresAuth: true
    },
    children: [
      {
        path: 'dashboard',
        alias: ['overview/index', 'data/list'],
        name: 'overview',
        component: () => import('../views/dashboard/index.vue'),
        meta: {
          title: '运行概览',
          section: '运行监控',
          requiresAuth: true
        }
      },
      {
        path: 'product',
        alias: ['product/list'],
        name: 'product',
        component: () => import('../views/product/list.vue'),
        meta: {
          title: '产品管理',
          section: '接入配置',
          requiresAuth: true
        }
      },
      {
        path: 'product/:id',
        name: 'productDetail',
        component: () => import('../views/product/detail.vue'),
        props: (route) => ({ productId: Number(route.params.id) }),
        meta: {
          title: '产品详情',
          section: '接入配置',
          requiresAuth: true
        }
      },
      {
        path: 'channel',
        name: 'channelCenter',
        component: () => import('../views/channel/list.vue'),
        meta: {
          title: '通道管理',
          section: '接入配置',
          requiresAuth: true
        }
      },
      {
        path: 'channel/:id',
        name: 'channelDetail',
        component: () => import('../views/channel/detail.vue'),
        meta: {
          title: '通道详情',
          section: '接入配置',
          requiresAuth: true
        }
      },
      {
        path: 'device',
        alias: ['device/list'],
        name: 'deviceCenter',
        component: () => import('../views/device/list.vue'),
        meta: {
          title: '设备管理',
          section: '设备资产',
          requiresAuth: true
        }
      },
      {
        path: 'device/conn',
        name: 'deviceConnection',
        component: () => import('../views/device/conn/list.vue'),
        meta: {
          title: '设备连接',
          section: '设备资产',
          requiresAuth: true
        }
      },
      {
        path: 'device/:id',
        name: 'deviceDetail',
        component: () => import('../views/device/detail.vue'),
        meta: {
          title: '设备详情',
          section: '设备资产',
          requiresAuth: true
        }
      },
      {
        path: 'telemetry',
        name: 'telemetry',
        component: () => import('../views/telemetry/list.vue'),
        meta: {
          title: '时序分析',
          section: '运行监控',
          requiresAuth: true
        }
      },
      {
        path: 'commands',
        name: 'commands',
        component: () => import('../views/runtime/commands/list.vue'),
        meta: {
          title: '指令记录',
          section: '运维审计',
          requiresAuth: true
        }
      },
      {
        path: 'runtime/state',
        name: 'runtimeState',
        component: () => import('../views/runtime/state/list.vue'),
        meta: {
          title: '实时状态',
          section: '运行监控',
          requiresAuth: true
        }
      },
      {
        path: 'events',
        name: 'events',
        component: () => import('../views/events/list.vue'),
        meta: {
          title: '事件中心',
          section: '运行监控',
          requiresAuth: true
        }
      },
      {
        path: 'twin/scene',
        name: 'factoryScene',
        component: () => import('../views/twin/scene.vue'),
        meta: {
          title: '工厂场景建模',
          section: '数字孪生',
          requiresAuth: true
        }
      },
      {
        path: 'twin/modeler',
        name: 'pwmModeler',
        component: () => import('../views/twin/modeler.vue'),
        meta: {
          title: 'PWM 模型工作台',
          section: '数字孪生',
          requiresAuth: true
        }
      },
      {
        path: 'system/user',
        name: 'systemUser',
        component: () => import('../views/system/user/list.vue'),
        meta: {
          title: '用户管理',
          section: '系统管理',
          requiresAuth: true,
          permission: 'system:manage'
        }
      },
      {
        path: 'system/role',
        name: 'systemRole',
        component: () => import('../views/system/role/list.vue'),
        meta: {
          title: '角色与权限',
          section: '系统管理',
          requiresAuth: true,
          permission: 'system:manage'
        }
      },
      {
        path: 'system/module',
        name: 'systemModule',
        component: () => import('../views/system/module/list.vue'),
        meta: {
          title: '权限资源',
          section: '系统管理',
          requiresAuth: true,
          permission: 'system:manage'
        }
      },
      {
        path: 'forbidden',
        name: 'forbidden',
        component: () => import('../views/system/ForbiddenView.vue'),
        meta: {
          title: '无访问权限',
          section: '系统管理',
          requiresAuth: true
        }
      }
    ]
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/',
    meta: {
      requiresAuth: false
    }
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

router.beforeEach((to) => {
  const token = localStorage.getItem('token')
  const claims = decodeAuthClaims(token)
  const authenticated = Boolean(claims && !isTokenExpired(claims))

  if (token && !authenticated) {
    clearAuthStorage()
  }

  if (to.path === '/' && authenticated) {
    return '/layout/dashboard'
  }
  if (to.meta.requiresAuth && !authenticated) {
    return {
      path: '/',
      query: { redirect: to.fullPath }
    }
  }
  const permission =
    typeof to.meta.permission === 'string' ? to.meta.permission : undefined
  if (permission && !hasPermission(claims, permission)) {
    return '/layout/forbidden'
  }
  return true
})

router.afterEach((to) => {
  const title = typeof to.meta.title === 'string' ? to.meta.title : 'KV-IOT'
  document.title = `${title} · KV-IOT`
})

export default router
