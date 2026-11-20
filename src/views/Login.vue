<script setup lang="ts">
import { NInput, NButton, NCard, NGradientText, NIcon } from 'naive-ui'
import { GlassesOutline, Glasses } from '@vicons/ionicons5'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { ref } from 'vue'
import { ElMessage } from 'element-plus'

import authApi from '../services/api/auth'

const routAndPassword = ref({ name: '', password: '' })
const isLoading = ref(false)
const router = useRouter()
const route = useRoute()
const store = useStore()

const login = async () => {
  if (isLoading.value) return
  if (!routAndPassword.value.name.trim() || !routAndPassword.value.password) {
    ElMessage.warning('请输入用户名和密码')
    return
  }

  isLoading.value = true
  try {
    const response = await authApi.login({
      username: routAndPassword.value.name.trim(),
      password: routAndPassword.value.password
    })

    if (response.code === 2000 || response.code === 0 || response.code === 200) {
      const token =
        typeof response.data === 'string'
          ? response.data
          : ''
      if (!token) {
        throw new Error('登录响应缺少有效凭证')
      }
      localStorage.setItem('token', token.replace(/^Bearer\s+/i, ''))
      localStorage.setItem('username', routAndPassword.value.name.trim())

      store.commit('setToken', token)
      store.commit('setUsername', routAndPassword.value.name.trim())
      store.commit('setIsLoggedIn', true)

      ElMessage.success('登录成功')
      const redirect =
        typeof route.query.redirect === 'string' &&
        route.query.redirect.startsWith('/layout')
          ? route.query.redirect
          : '/layout/dashboard'
      await router.replace(redirect)
    } else {
      ElMessage.error(response.msg || '登录失败')
    }
  } catch (error) {
    ElMessage.error(
      error instanceof Error ? error.message : '网络错误，请稍后重试'
    )
  } finally {
    isLoading.value = false
  }
}
</script>
<template>
  <main class="main">
    <section class="brand-panel" aria-label="平台介绍">
      <h2>KV-IOT 云边物联网平台</h2>
      <p>统一管理产品、设备、通道与运行数据</p>
      <svg width="800" height="359" viewBox="0 0 967 595" aria-hidden="true">
    <g fill-rule="nonzero" fill="none">
      <path id="shape_1" d="M221.101537 249.120871c26.405346 53.573775 26.105285 107.848516 8.501721 147.402986-17.703584 39.454332-52.710671 64.088255-91.618548 84.416249-39.007897 20.227855-82.016604 36.249919-125.1253314 25.73544-43.1087273-10.51448-86.31747479-47.465364-94.41911496-90.324385-8.10164016-42.85902 19.10386756-91.626177 53.31079266-147.102573C6.0580017 213.87233 47.566405 151.886971 94.675942 147.280628c47.209558-4.606343 100.120269 48.266467 126.425595 101.840243z" fill="#8857BF"/>
      <path id="shape_2" d="M203.14275153 141.5672134C248.32686559 68.49632184 314.74427343 27.5036269 376.4142264 18.85911236c61.62415864-8.44606319 118.3787435 15.53236238 172.85884618 47.55564878 54.43430614 32.22173798 106.7925733 72.53417278 126.86565957 133.19046472 20.07308574 60.65629108 7.9831095 141.58013092-38.10154436 184.13373965-46.08465334 42.55360958-126.31663125 46.49270186-220.0732424 46.99439793-93.71081681.3032447-200.97679476-3.1515038-242.54278566-57.17098087-41.64231455-54.14162064-17.53884653-159.04642197 27.7215918-231.99516917z" fill="#6A4495" opacity=".7952939"/>
      <path id="shape_3" d="M674.1432899.37496108c44.77109071-.22025805 81.22510008 17.81019281 102.0705012 42.6815596 20.7450406 24.90596631 25.81403283 56.61995357 26.69927113 89.55174707.78488003 32.966393-2.57947148 67.25097633-23.84847972 92.88642258-21.26900824 25.63544626-60.37523398 42.65464775-91.90615413 34.04334947-31.53092058-8.61129738-55.42069925-42.98808124-81.52471861-84.2931556-26.00366065-41.33967474-54.08828315-89.70973276-41.68606472-123.01170824C576.3827812 18.86370914 629.40511737.52772688 674.1432899.37496108z" fill="#5780BF"/>
      <path id="shape_4" d="M671.87878892 219.95253056c34.36766966-51.45824202 83.20985764-79.29801887 127.81857265-83.97550003 44.57074238-4.53580365 84.81818917 14.14255906 123.22545101 38.55390194 38.36929172 24.55302471 75.04008598 54.87698953 87.95839346 99.03421643 12.91830748 44.1572269 2.17395717 102.09585427-32.07191423 131.56809906-34.2458709 29.47224566-92.09697414 30.29847156-159.59650028 28.3121708-67.46155503-2.12798087-144.5854171-7.29998846-173.1419754-47.21878033-28.60841431-40.0086091-8.61155186-114.90568134 25.8079728-166.27410787z" fill="#FFB4BC"/>
    </g>
      </svg>
    </section>

    <n-card class="login-card">
      <n-gradient-text>
        <h1>登录 KV-IOT</h1>
      </n-gradient-text>
      <p class="login-copy">使用平台账号进入管理控制台</p>

      <form class="login-form" @submit.prevent="login">
        <label class="field">
          <span>用户名</span>
          <n-input
            v-model:value="routAndPassword.name"
            placeholder="请输入用户名"
            size="large"
            type="text"
            aria-label="用户名"
            autocomplete="username"
            @keyup.enter="login"
          />
        </label>

        <label class="field">
          <span>密码</span>
          <n-input
            v-model:value="routAndPassword.password"
            type="password"
            show-password-on="click"
            placeholder="请输入密码"
            size="large"
            :maxlength="128"
            aria-label="密码"
            autocomplete="current-password"
            @keyup.enter="login"
          >
            <template #password-visible-icon>
              <n-icon :size="16" :component="GlassesOutline" />
            </template>
            <template #password-invisible-icon>
              <n-icon :size="16" :component="Glasses" />
            </template>
          </n-input>
        </label>

        <n-button
          size="large"
          type="success"
          attr-type="submit"
          block
          :loading="isLoading"
        >
          登录
        </n-button>
      </form>
    </n-card>
  </main>
</template>

<style scoped>
.main {
  display: grid;
  height: 100dvh;
  min-height: 100dvh;
  overflow-y: auto;
  grid-template-columns: minmax(0, 1fr) minmax(320px, 420px);
  align-items: center;
  gap: clamp(32px, 8vw, 120px);
  padding: 40px clamp(24px, 7vw, 112px);
  background:
    radial-gradient(circle at 12% 18%, rgba(87, 128, 191, 0.14), transparent 28%),
    linear-gradient(135deg, #f8fafc 0%, #eef4ff 100%);
}

.brand-panel {
  min-width: 0;
}

.brand-panel h2 {
  margin: 0 0 10px;
  color: #172033;
  font-size: clamp(28px, 3vw, 42px);
  line-height: 1.25;
  letter-spacing: 0;
}

.brand-panel p {
  margin: 0;
  color: #64748b;
  font-size: 15px;
}

.brand-panel svg {
  display: block;
  width: min(100%, 760px);
  height: auto;
  margin-top: 24px;
}

.login-card {
  width: 100%;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.92);
  box-shadow: 0 18px 50px rgba(30, 41, 59, 0.12);
}

.login-card h1 {
  margin: 0;
  font-size: 26px;
  line-height: 1.3;
}

.login-copy {
  margin: 8px 0 24px;
  color: #64748b;
  font-size: 13px;
}

.login-form {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  color: #334155;
  font-size: 13px;
  font-weight: 500;
}

@media (max-width: 900px) {
  .main {
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    padding: 28px 16px;
  }

  .brand-panel {
    justify-self: stretch;
  }

  .brand-panel p,
  .brand-panel svg {
    display: none;
  }

  .brand-panel h2 {
    margin-bottom: 20px;
    font-size: 24px;
    text-align: center;
  }

  .login-card {
    max-width: 420px;
  }
}
</style>
